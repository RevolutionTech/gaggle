/** Logs where an error happened but not its message, which could quote player text. */
export function logError(what: string, error: unknown): void {
  const stack = error instanceof Error ? error.stack?.split("\n").slice(1).join("\n") : "";
  console.error(`${what}\n${stack}`);
}
