import { randomInt, randomUUID } from "node:crypto";
import { createRandom, type Game, type Match, type PlayerId } from "@gaggle/game-kit";
import {
  MAX_PLAYERS,
  type MatchView,
  type NoticeReason,
  type RoomMessage,
  type RoomView,
  type ServerMessage,
} from "@gaggle/protocol";
import type { SavedRoom } from "./savedRoom.ts";

/** How long a host may be away before someone else takes over. */
export const HOST_AWAY_MS = 60_000;

/** One open page. A player with two tabs open has two peers sharing a token. */
export interface Peer {
  send(message: ServerMessage): void;
}

/** Leaves space for people choosing a name, and stops one room flooding the server. */
export const MAX_PEERS = 40;

interface Player {
  readonly id: string;
  readonly name: string;
  /** Secret. Must never appear in a view. */
  token: string;
  /** When the last of the player's peers disconnected, or null while connected. */
  awaySince: number | null;
}

interface CurrentMatch {
  readonly id: string;
  readonly game: Game;
  readonly players: readonly { id: PlayerId; name: string }[];
  readonly match: Match;
}

const RANDOM_RANGE = 2 ** 32;
const random = createRandom(() => randomInt(RANDOM_RANGE) / RANDOM_RANGE);

interface PeerState {
  readonly token: string;
  claim: { id: string; playerId: string } | null;
}

export class Room {
  readonly code: string;
  readonly #peers = new Map<Peer, PeerState>();
  /** In join order, which is also the order of succession for host. */
  #players: Player[] = [];
  #hostId: string | null = null;
  #hostTimer: NodeJS.Timeout | undefined;
  readonly #games: readonly Game[];
  /** Kept after it ends, so everyone can see the result until the host moves on. */
  #current: CurrentMatch | null = null;

  /** Called after every change that is worth saving. */
  readonly #onChange: () => void;

  constructor(code: string, games: readonly Game[], onChange: () => void = () => {}) {
    this.code = code;
    this.#games = games;
    this.#onChange = onChange;
  }

  /** Everyone starts out away, and gets their seat back by entering as usual. */
  static restore(saved: SavedRoom, games: readonly Game[], onChange?: () => void): Room {
    const room = new Room(saved.code, games, onChange);
    room.#players = saved.players.map((player) => ({ ...player, awaySince: Date.now() }));
    room.#hostId = saved.hostId;
    const { match } = saved;
    const game = games.find((g) => g.meta.id === match?.gameId);
    if (match && game?.stateVersion === match.stateVersion) {
      room.#current = {
        id: match.id,
        game,
        players: match.players,
        match: game.restore({ playing: match.playing, state: match.state }, random),
      };
    }
    return room;
  }

  /** Contains seat tokens and game secrets, so it must never be sent to a client. */
  save(): SavedRoom {
    const current = this.#current;
    return {
      version: 1,
      code: this.code,
      hostId: this.#hostId,
      players: this.#players.map(({ id, name, token }) => ({ id, name, token })),
      match: current && {
        id: current.id,
        gameId: current.game.meta.id,
        stateVersion: current.game.stateVersion,
        players: [...current.players],
        ...current.match.save(),
      },
    };
  }

  get isEmpty(): boolean {
    return this.#peers.size === 0;
  }

  /** Returns false if the room is too crowded. Players with a seat can always return. */
  enter(peer: Peer, token: string): boolean {
    if (this.#peers.size >= MAX_PEERS && !this.#playerWithToken(token)) return false;
    this.#peers.set(peer, { token, claim: null });
    this.#changed();
    return true;
  }

  exit(peer: Peer): void {
    if (this.#peers.delete(peer)) this.#changed();
  }

  dispose(): void {
    clearTimeout(this.#hostTimer);
  }

  /** Ignores anything the sender may not do: their page may simply be behind. */
  handle(peer: Peer, message: RoomMessage): void {
    const state = this.#peers.get(peer);
    if (!state) return;
    const player = this.#playerWithToken(state.token);

    switch (message.type) {
      case "join":
        if (!player) this.#join(peer, state.token, message.name);
        break;
      case "leave":
        if (player) this.#removePlayer(player);
        break;
      case "claim":
        if (!player) this.#claim(state, message.playerId);
        break;
      case "act":
        if (player && message.matchId === this.#current?.id) {
          this.#current.match.act(player.id, message.phaseKey, message.action);
        }
        break;
      default:
        if (player && player.id === this.#hostId) this.#handleHost(player, message);
    }
    this.#changed();
  }

  #handleHost(
    host: Player,
    message: Exclude<RoomMessage, { type: "join" | "leave" | "claim" | "act" }>,
  ): void {
    if (message.type === "resolveClaim") {
      this.#resolveClaim(message.claimId, message.approve);
      return;
    }
    if (message.type === "startGame") {
      this.#startGame(message.gameId, message.playerIds);
      return;
    }
    if (message.type === "endGame") {
      this.#current = null;
      return;
    }
    const target = this.#players.find((p) => p.id === message.playerId);
    if (!target || target === host) return;
    if (message.type === "makeHost") {
      if (this.#isConnected(target)) this.#hostId = target.id;
    } else {
      this.#notify(target.token, "removed");
      this.#removePlayer(target);
    }
  }

  #startGame(gameId: string, playerIds: readonly PlayerId[]): void {
    // A second tap on "Play again" must not restart the match it just started.
    if (this.#current && !this.#current.match.isOver) return;
    const game = this.#games.find((g) => g.meta.id === gameId);
    if (!game) return;

    const players = this.#players.filter((p) => playerIds.includes(p.id) && this.#isConnected(p));
    // Someone chosen may have just dropped off. The host can see that and choose again.
    if (players.length !== playerIds.length) return;
    if (players.length < game.meta.minPlayers || players.length > game.meta.maxPlayers) return;

    this.#current = {
      id: randomUUID(),
      game,
      players: players.map(({ id, name }) => ({ id, name })),
      match: game.start(
        players.map((p) => p.id),
        random,
      ),
    };
  }

  #join(peer: Peer, token: string, name: string): void {
    if (this.#players.length >= MAX_PLAYERS) {
      peer.send({ type: "notice", reason: "room-full" });
      return;
    }
    const key = name.toLowerCase();
    if (this.#players.some((p) => p.name.toLowerCase() === key)) {
      peer.send({ type: "notice", reason: "name-taken" });
      return;
    }
    this.#players.push({ id: randomUUID(), name, token, awaySince: null });
    this.#dropClaims((_, state) => state.token === token);
  }

  #claim(state: PeerState, playerId: string | null): void {
    const target = this.#players.find((p) => p.id === playerId);
    state.claim =
      target && this.#isClaimable(target) ? { id: randomUUID(), playerId: target.id } : null;
  }

  #resolveClaim(claimId: string, approve: boolean): void {
    for (const [peer, state] of this.#peers) {
      if (state.claim?.id !== claimId) continue;
      const target = this.#players.find((p) => p.id === state.claim?.playerId);
      state.claim = null;
      if (approve && target) {
        // The old device loses the seat, so only one person can ever hold it.
        target.token = state.token;
        this.#dropClaims(
          (claim, other) => claim.playerId === target.id || other.token === state.token,
        );
      } else {
        peer.send({ type: "notice", reason: "claim-denied" });
      }
      return;
    }
  }

  /** A host who is here would only be giving their own seat away. */
  #isClaimable(player: Player): boolean {
    return player.id !== this.#hostId || !this.#isConnected(player);
  }

  #removePlayer(player: Player): void {
    this.#players = this.#players.filter((p) => p !== player);
    this.#dropClaims((claim) => claim.playerId === player.id);
    this.#current?.match.removePlayer(player.id);
  }

  #dropClaims(
    matches: (claim: NonNullable<PeerState["claim"]>, state: PeerState) => boolean,
  ): void {
    for (const state of this.#peers.values()) {
      if (state.claim && matches(state.claim, state)) state.claim = null;
    }
  }

  #changed(): void {
    this.#onChange();
    for (const player of this.#players) {
      if (this.#isConnected(player)) player.awaySince = null;
      else player.awaySince ??= Date.now();
    }
    this.#updateHost();
    for (const [peer, state] of this.#peers) {
      peer.send({ type: "room", view: this.#viewFor(state) });
    }
  }

  #updateHost(): void {
    clearTimeout(this.#hostTimer);
    const host = this.#players.find((p) => p.id === this.#hostId);
    const awayFor = host?.awaySince == null ? 0 : Date.now() - host.awaySince;
    if (host && awayFor < HOST_AWAY_MS) {
      if (host.awaySince !== null) {
        this.#hostTimer = setTimeout(() => this.#changed(), HOST_AWAY_MS - awayFor);
        this.#hostTimer.unref();
      }
      return;
    }
    // With nobody else here, an absent host keeps the role until someone turns up.
    const successor = this.#players.find((p) => this.#isConnected(p)) ?? host;
    this.#hostId = successor?.id ?? null;
  }

  #viewFor(state: PeerState): RoomView {
    const you = this.#playerWithToken(state.token)?.id ?? null;
    const isHost = you !== null && you === this.#hostId;
    return {
      code: this.code,
      you,
      hostId: this.#hostId,
      players: this.#players.map((p) => ({
        id: p.id,
        name: p.name,
        connected: p.awaySince === null,
      })),
      pendingClaim: state.claim?.playerId ?? null,
      claims: isHost ? [...this.#peers.values()].flatMap((s) => (s.claim ? [s.claim] : [])) : [],
      match: this.#matchViewFor(you),
    };
  }

  #matchViewFor(viewer: PlayerId | null): MatchView | null {
    if (!this.#current || viewer === null) return null;
    const { id, game, players, match } = this.#current;
    return {
      id,
      gameId: game.meta.id,
      players: [...players],
      phaseKey: match.phaseKey,
      isOver: match.isOver,
      view: match.view(viewer),
    };
  }

  #playerWithToken(token: string): Player | undefined {
    return this.#players.find((p) => p.token === token);
  }

  #isConnected(player: Player): boolean {
    for (const state of this.#peers.values()) if (state.token === player.token) return true;
    return false;
  }

  #notify(token: string, reason: NoticeReason): void {
    for (const [peer, state] of this.#peers) {
      if (state.token === token) peer.send({ type: "notice", reason });
    }
  }
}
