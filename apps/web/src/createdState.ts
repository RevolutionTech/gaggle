import { useHistoryState } from "wouter/use-browser-location";

/** Kept with the history entry of a room that this tab created, so it survives a reload. */
export const CREATED_STATE = { created: true };

/** Whether this tab created the room it is showing. */
export function useCreatedHere(): boolean {
  return useHistoryState<Partial<typeof CREATED_STATE> | null>()?.created === true;
}
