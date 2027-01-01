import { randomInt, randomUUID } from "node:crypto";
import {
  createRandom,
  type Game,
  type GameEnv,
  type GameMeta,
  type Match,
  type PlayerId,
} from "@gaggle/game-kit";
import {
  MAX_PLAYERS,
  type MatchView,
  type NoticeReason,
  type RoomMessage,
  type RoomView,
  type ServerMessage,
} from "@gaggle/protocol";
import { recordNothing, type TotalsRecorder } from "./dailyTotals.ts";
import { logError } from "./log.ts";
import { matchesFinished, matchesStarted } from "./metrics.ts";
import type { NotifyTurn } from "./push.ts";
import type { SavedRoom } from "./savedRoom.ts";

/** How long a host may be away before someone else takes over. */
export const HOST_AWAY_MS = 60_000;

/** Lets a phone hand in what was on screen when its countdown reached zero. */
export const TIMER_GRACE_MS = 1_500;
/** After a restart, nothing times out until people have had a chance to reconnect. */
export const RESTART_GRACE_MS = 15_000;
/** How much streamed data a room keeps for people who arrive part way through. */
export const MAX_STREAM_LENGTH = 128 * 1024;

/** One open page. A player with two tabs open has two peers sharing a token. */
export interface Peer {
  send(message: ServerMessage): void;
}

/** Leaves space for people choosing a name, and stops one room flooding the server. */
export const MAX_PEERS = 40;

interface Player {
  readonly id: string;
  name: string;
  /** Secret. Must never appear in a view. */
  token: string;
  /** When the last of the player's peers disconnected, or null while connected. */
  awaySince: number | null;
  /** Where to send turn notifications, if the player wants them. Must never appear in a view. */
  pushEndpoint: string | null;
  /** A notification may be showing, as the player has not looked since it was sent. */
  hasPendingNotification: boolean;
}

interface CurrentMatch {
  readonly id: string;
  readonly game: Game;
  readonly players: readonly { readonly id: PlayerId; name: string }[];
  readonly match: Match;
  readonly streams: Streams;
  /** Null if the match was saved without its start time. */
  readonly startedAt: number | null;
  /** Set once the game's rules have ended the match, so that it is counted only once. */
  isFinished: boolean;
}

/** What players have streamed during the current phase. */
interface Streams {
  phaseKey: string;
  bySender: Map<PlayerId, { length: number; chunks: unknown[] }>;
}

const RANDOM_RANGE = 2 ** 32;
const env: GameEnv = {
  random: createRandom(() => randomInt(RANDOM_RANGE) / RANDOM_RANGE),
  now: () => Date.now(),
};

interface PeerState {
  readonly token: string;
  claim: { id: string; playerId: string } | null;
  /** Whether the page is on screen, as far as it has told us. */
  visible: boolean;
}

/** What to tell people after a change. */
interface RoomUpdate {
  views: [Peer, RoomView][];
  newlyAwaited: PlayerId[];
}

export class Room {
  readonly code: string;
  readonly #peers = new Map<Peer, PeerState>();
  /** In join order, which is also the order of succession for host. */
  #players: Player[] = [];
  #hostId: string | null = null;
  #hostTimer: NodeJS.Timeout | undefined;
  #matchTimer: NodeJS.Timeout | undefined;
  #noTimeoutBefore = 0;
  /** Kept after it ends, so everyone can see the result until the host moves on. */
  #current: CurrentMatch | null = null;

  /** What every match in this room plays. */
  readonly #game: Game;
  /** Called after every change that is worth saving. */
  readonly #onChange: () => void;
  readonly #notifyTurn: NotifyTurn;
  readonly #totals: TotalsRecorder;
  /** Who had to act when we last looked, so that each turn is announced once. */
  #awaited: { moment: string; players: readonly PlayerId[] } = { moment: "", players: [] };

  constructor(
    code: string,
    game: Game,
    onChange: () => void = () => {},
    notifyTurn: NotifyTurn = async () => "sent",
    totals: TotalsRecorder = recordNothing,
  ) {
    this.code = code;
    this.#game = game;
    this.#onChange = onChange;
    this.#notifyTurn = notifyTurn;
    this.#totals = totals;
  }

  /** Everyone starts out away, and gets their seat back by entering as usual. */
  static restore(
    saved: SavedRoom,
    games: readonly Game[],
    onChange?: () => void,
    notifyTurn?: NotifyTurn,
    totals?: TotalsRecorder,
  ): Room {
    const { match } = saved;
    const chosenId = saved.gameId ?? match?.gameId;
    // The game may have been withdrawn since.
    const chosen = games.find((g) => g.meta.id === chosenId) ?? games[0];
    if (!chosen) throw new Error("There are no games");
    const room = new Room(saved.code, chosen, onChange, notifyTurn, totals);
    room.#players = saved.players.map((player) => ({ ...player, awaySince: Date.now() }));
    room.#hostId = saved.hostId;
    const game = games.find((g) => g.meta.id === match?.gameId);
    if (match && game?.stateVersion === match.stateVersion) {
      room.#current = {
        id: match.id,
        game,
        players: match.players,
        match: game.restore({ playing: match.playing, state: match.state }, env),
        streams: noStreams(),
        startedAt: match.startedAt ?? null,
        isFinished: match.isFinished ?? false,
      };
      room.#noTimeoutBefore = Date.now() + RESTART_GRACE_MS;
      try {
        // A match that had already ended was counted before the restart.
        room.#current.isFinished = room.#current.match.isOver;
        room.#updateMatchTimer();
        // They heard about this turn before the restart.
        room.#takeNewlyAwaited();
      } catch (error) {
        room.#abandonMatch(error);
        // Saved again without the match, so that the next restart does not count it twice.
        onChange?.();
      }
    } else if (match && match.isFinished === false) {
      // Without the flag there is no telling whether it had ended, so it is not counted.
      room.#totals.matchAbandoned(match.gameId);
      onChange?.();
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
      gameId: this.#game.meta.id,
      players: this.#players.map((player) => ({
        id: player.id,
        name: player.name,
        token: player.token,
        pushEndpoint: player.pushEndpoint,
        hasPendingNotification: player.hasPendingNotification,
      })),
      match: current && {
        id: current.id,
        gameId: current.game.meta.id,
        stateVersion: current.game.stateVersion,
        players: [...current.players],
        ...current.match.save(),
        startedAt: current.startedAt ?? undefined,
        isFinished: current.isFinished,
      },
    };
  }

  /** The game this room plays, which anyone who knows the code may learn. */
  get gameMeta(): GameMeta {
    return this.#game.meta;
  }

  /** Identifies the room and its match in the logs. */
  get logContext(): { room: string; game: string; match: string | undefined } {
    return { room: this.code, game: this.#game.meta.id, match: this.#current?.id };
  }

  /** Does not run the game's rules, so it is safe to call at any time. */
  get hasActiveMatch(): boolean {
    return this.#current !== null && !this.#current.isFinished;
  }

  get isEmpty(): boolean {
    return this.#peers.size === 0;
  }

  /** Returns false if the room is too crowded. Players with a seat can always return. */
  enter(peer: Peer, token: string): boolean {
    if (this.#peers.size >= MAX_PEERS && !this.#playerWithToken(token)) return false;
    this.#peers.set(peer, { token, claim: null, visible: true });
    this.#changed();
    this.#sendStreams(peer);
    return true;
  }

  exit(peer: Peer): void {
    if (this.#peers.delete(peer)) this.#changed();
  }

  dispose(): void {
    clearTimeout(this.#hostTimer);
    clearTimeout(this.#matchTimer);
    this.#dropMatch();
  }

  /** Ignores anything the sender may not do: their page may simply be behind. */
  handle(peer: Peer, message: RoomMessage): void {
    const state = this.#peers.get(peer);
    if (!state) return;
    const player = this.#playerWithToken(state.token);

    // Streams are frequent and change nothing, so they skip the new views sent below.
    if (message.type === "stream") {
      if (player) this.#stream(peer, player.id, message);
      return;
    }
    if (message.type === "visible") {
      state.visible = message.visible;
      // Only this clears it: a page can connect while it is in the background.
      if (message.visible && player?.hasPendingNotification) {
        player.hasPendingNotification = false;
        this.#onChange();
      }
      return;
    }
    if (message.type === "notify") {
      if (player && player.pushEndpoint !== message.endpoint) {
        player.pushEndpoint = message.endpoint;
        player.hasPendingNotification = false;
        this.#onChange();
      }
      return;
    }

    switch (message.type) {
      case "join":
        if (!player) this.#join(peer, state.token, message.name);
        break;
      case "rename":
        if (player) this.#rename(peer, player, message.name);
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
    message: Exclude<
      RoomMessage,
      { type: "join" | "rename" | "leave" | "claim" | "act" | "stream" | "visible" | "notify" }
    >,
  ): void {
    if (message.type === "resolveClaim") {
      this.#resolveClaim(message.claimId, message.approve);
      return;
    }
    if (message.type === "startGame") {
      this.#startGame(message.playerIds);
      return;
    }
    if (message.type === "endGame") {
      this.#dropMatch();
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

  #startGame(playerIds: readonly PlayerId[]): void {
    // A second tap on "Play again" must not restart the match it just started.
    if (this.#current && !this.#current.match.isOver) return;

    const game = this.#game;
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
        env,
      ),
      streams: noStreams(),
      startedAt: Date.now(),
      isFinished: false,
    };
    matchesStarted.increment(game.meta.id);
    this.#totals.matchStarted(game.meta.id, players.length);
  }

  #join(peer: Peer, token: string, name: string): void {
    if (this.#players.length >= MAX_PLAYERS) {
      peer.send({ type: "notice", reason: "room-full" });
      return;
    }
    if (this.#isNameTaken(name)) {
      peer.send({ type: "notice", reason: "name-taken" });
      return;
    }
    this.#players.push({
      id: randomUUID(),
      name,
      token,
      awaySince: null,
      pushEndpoint: null,
      hasPendingNotification: false,
    });
    this.#dropClaims((_, state) => state.token === token);
    this.#sendStreamsTo(token);
  }

  #rename(peer: Peer, player: Player, name: string): void {
    if (this.#isNameTaken(name, player)) {
      peer.send({ type: "notice", reason: "name-taken" });
      return;
    }
    player.name = name;
    const inMatch = this.#current?.players.find((p) => p.id === player.id);
    if (inMatch) inMatch.name = name;
  }

  #isNameTaken(name: string, except?: Player): boolean {
    const key = name.toLowerCase();
    return this.#players.some((p) => p !== except && p.name.toLowerCase() === key);
  }

  #stream(
    sender: Peer,
    from: PlayerId,
    { matchId, phaseKey, reset, chunk }: Extract<RoomMessage, { type: "stream" }>,
  ): void {
    if (!this.#current || matchId !== this.#current.id) return;
    const { match, streams } = this.#current;
    const checked = match.checkChunk(from, phaseKey, chunk);
    if (!checked) return;

    if (streams.phaseKey !== phaseKey) Object.assign(streams, noStreams(), { phaseKey });
    if (reset) streams.bySender.delete(from);
    const sent = streams.bySender.get(from) ?? { length: 0, chunks: [] };
    const length = JSON.stringify(checked.chunk).length;
    const total = [...streams.bySender.values()].reduce((sum, s) => sum + s.length, length);
    if (total > MAX_STREAM_LENGTH) return;
    sent.length += length;
    sent.chunks.push(checked.chunk);
    streams.bySender.set(from, sent);

    for (const [peer, { token }] of this.#peers) {
      if (peer === sender || !this.#playerWithToken(token)) continue;
      peer.send({ type: "stream", matchId, phaseKey, from, reset, chunks: [checked.chunk] });
    }
  }

  /** Catches up someone who arrived part way through a phase, or who reloaded the page. */
  #sendStreams(peer: Peer): void {
    const token = this.#peers.get(peer)?.token;
    if (!this.#current || token === undefined || !this.#playerWithToken(token)) return;
    const { id: matchId, match, streams } = this.#current;
    if (match.isOver || streams.phaseKey !== match.phaseKey) return;
    for (const [from, { chunks }] of streams.bySender) {
      const { phaseKey } = streams;
      peer.send({ type: "stream", matchId, phaseKey, from, reset: true, chunks });
    }
  }

  #sendStreamsTo(token: string): void {
    for (const [peer, state] of this.#peers) if (state.token === token) this.#sendStreams(peer);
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
        target.pushEndpoint = null;
        target.hasPendingNotification = false;
        this.#dropClaims(
          (claim, other) => claim.playerId === target.id || other.token === state.token,
        );
        this.#sendStreamsTo(state.token);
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
    let update: RoomUpdate;
    try {
      update = this.#prepareUpdate();
    } catch (error) {
      // A bug in one game must not end every other room.
      this.#abandonMatch(error);
      update = this.#prepareUpdate();
    }
    for (const [peer, view] of update.views) peer.send({ type: "room", view });
    this.#notifyTurns(update.newlyAwaited);
  }

  /** Everything after a change that runs the game's rules, and so could throw. */
  #prepareUpdate(): RoomUpdate {
    this.#updateMatchTimer();
    const update: RoomUpdate = {
      views: [...this.#peers].map(([peer, state]) => [peer, this.#viewFor(state)]),
      newlyAwaited: this.#takeNewlyAwaited(),
    };
    // Last, so that a match whose rules throw above counts as failed and not as finished.
    this.#countIfFinished();
    return update;
  }

  #countIfFinished(): void {
    const current = this.#current;
    if (!current || current.isFinished || !current.match.isOver) return;
    current.isFinished = true;
    matchesFinished.increment(current.game.meta.id);
    const { startedAt } = current;
    this.#totals.matchFinished(
      current.game.meta.id,
      startedAt === null ? null : Date.now() - startedAt,
    );
  }

  /** The way to discard a match that may still be in progress, so that it is counted. */
  #dropMatch(): void {
    const current = this.#current;
    if (current && !current.isFinished) this.#totals.matchAbandoned(current.game.meta.id);
    this.#current = null;
  }

  /** Returns the room to its lobby, because the game's rules threw and would do so again. */
  #abandonMatch(error: unknown): void {
    logError("game-failed", error, this.logContext);
    clearTimeout(this.#matchTimer);
    this.#dropMatch();
  }

  /** Tells players that it is their turn, unless they are already looking at the room. */
  #notifyTurns(playerIds: readonly PlayerId[]): void {
    for (const id of playerIds) {
      const player = this.#players.find((p) => p.id === id);
      const endpoint = player?.pushEndpoint;
      if (!player || !endpoint || player.hasPendingNotification || this.#isLooking(player)) {
        continue;
      }
      player.hasPendingNotification = true;
      this.#onChange();
      this.#notifyTurn(endpoint).then((result) => {
        if (result === "sent" || player.pushEndpoint !== endpoint) return;
        // Nothing is showing, so the next turn may try again.
        player.hasPendingNotification = false;
        if (result === "gone") player.pushEndpoint = null;
        this.#onChange();
      });
    }
  }

  /** The players who have to act now and did not when this was last called. */
  #takeNewlyAwaited(): PlayerId[] {
    const current = this.#current;
    const moment = current ? `${current.id} ${current.match.phaseKey}` : "";
    const before = moment === this.#awaited.moment ? this.#awaited.players : [];
    const players = current?.match.awaiting ?? [];
    this.#awaited = { moment, players };
    return players.filter((id) => !before.includes(id));
  }

  /** When the current phase times out as players see it, or null if it is not timed. */
  #deadline(): number | null {
    const deadline = this.#current?.match.deadline ?? null;
    return deadline === null ? null : Math.max(deadline, this.#noTimeoutBefore);
  }

  #updateMatchTimer(): void {
    clearTimeout(this.#matchTimer);
    const deadline = this.#deadline();
    if (deadline === null) return;
    this.#matchTimer = setTimeout(
      () => {
        try {
          this.#current?.match.expire();
        } catch (error) {
          this.#abandonMatch(error);
        }
        this.#changed();
      },
      Math.max(0, deadline + TIMER_GRACE_MS - Date.now()),
    );
    this.#matchTimer.unref();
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
      gameId: this.#game.meta.id,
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
    const deadline = this.#deadline();
    return {
      id,
      gameId: game.meta.id,
      players: [...players],
      phaseKey: match.phaseKey,
      isOver: match.isOver,
      timeLeftMs: deadline === null ? null : Math.max(0, deadline - Date.now()),
      view: match.view(viewer),
    };
  }

  #playerWithToken(token: string): Player | undefined {
    return this.#players.find((p) => p.token === token);
  }

  #isLooking(player: Player): boolean {
    return [...this.#peers.values()].some((s) => s.token === player.token && s.visible);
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

const noStreams = (): Streams => ({ phaseKey: "", bySender: new Map() });
