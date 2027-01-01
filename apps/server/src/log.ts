import { errors, type LoggedErrorEvent } from "./metrics.ts";

type Fields = Record<string, string | number | readonly string[] | undefined>;

/** Says which deploy wrote a line. CI sets it to the commit. */
export const release = process.env.RELEASE || undefined;

/** Writes one line of JSON. Never pass names, text, drawings, seat tokens or push addresses. */
export function logInfo(event: string, fields: Fields = {}): void {
  console.log(JSON.stringify({ level: "info", event, ...fields, release }));
}

/**
 * Logs what kind of error happened and where, but not its message, which could quote player text.
 * Pass `undefined` if nothing was thrown.
 */
export function logError(event: LoggedErrorEvent, error: unknown, fields: Fields = {}): void {
  errors.increment(event);
  writeError(event, error, fields);
}

/**
 * Stops the server after an error that nothing caught, because its state can no longer be
 * trusted. Node would do the same, but print the message too. Covers rejected promises.
 */
export function exitOnCrash(): void {
  process.on("uncaughtException", (error) => {
    // Not counted: the process ends before anything could read the count.
    writeError("crash", error);
    process.exit(1);
  });
}

function writeError(event: string, error: unknown, fields: Fields = {}): void {
  console.error(JSON.stringify({ level: "error", event, ...fields, ...describe(error), release }));
}

function describe(error: unknown): object {
  if (error === undefined) return {};
  if (!(error instanceof Error)) return { error: typeof error };
  return { error: error.name, code: codeOf(error) ?? codeOf(error.cause), stack: stackOf(error) };
}

/** Such as ENOSPC. Failed requests keep theirs in the cause. */
function codeOf(error: unknown): string | undefined {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  return typeof code === "string" ? code : undefined;
}

function stackOf({ stack = "", message }: Error): string[] {
  // The message comes first and can span lines, even ones that look like part of the stack.
  const start = stack.indexOf(message);
  const calls = start === -1 ? stack : stack.slice(start + message.length);
  return calls.split("\n").flatMap((line) => /^\s+at (.+)$/.exec(line)?.[1] ?? []);
}
