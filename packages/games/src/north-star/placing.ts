import { SLOTS } from "./shared.ts";

/**
 * Moves one card to a slot, or adds it if it has none, and returns every card's slot. Cards in
 * the way make room by closing the nearest gap: towards where the card came from, so that it
 * passes them, or down the spectrum for a new card if there is a gap there.
 */
export function placeAt(slots: readonly number[], card: number, slot: number): number[] {
  const moved = [...slots];
  const from = slots[card];
  const taken = new Map(slots.map((s, i) => [s, i]));
  if (from !== undefined) taken.delete(from);

  const gap = (step: number) => {
    let s = slot;
    while (taken.has(s)) s += step;
    return s;
  };
  let step = from !== undefined && from < slot ? -1 : 1;
  if (gap(step) >= SLOTS) step = -1;
  for (let s = slot; taken.has(s); s += step) moved[taken.get(s) as number] = s + step;
  moved[card] = slot;
  return moved;
}
