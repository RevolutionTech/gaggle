import { Button } from "@gaggle/game-kit/ui";
import type { SeatedProps } from "./RoomScreen.tsx";

/** Shown to the host when someone asks for a seat back from another device. */
export function ClaimRequests({ view, online, send }: SeatedProps) {
  return view.claims.map((claim) => {
    const name = view.players.find((p) => p.id === claim.playerId)?.name;
    const resolve = (approve: boolean) =>
      send({ type: "resolveClaim", claimId: claim.id, approve });
    return (
      <section
        key={claim.id}
        aria-label={`Request from ${name}`}
        className="flex flex-col gap-3 rounded-xl border-2 border-teal bg-teal/20 p-4"
      >
        <p className="text-lg">
          Someone on another device says they're <strong>{name}</strong>. Is that right?
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={!online} onClick={() => resolve(false)}>
            No
          </Button>
          <Button disabled={!online} onClick={() => resolve(true)}>
            Let them in
          </Button>
        </div>
      </section>
    );
  });
}
