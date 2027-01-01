import {
  type ClientError,
  clientErrorSchema,
  MAX_CLIENT_ERROR_POSITIONS,
  releaseSchema,
  roomCodeSchema,
  scriptPositionSchema,
} from "@gaggle/protocol";

const MAX_REPORTS_PER_PAGE_LOAD = 5;

/** A stack line ends with the script's address, line and column, in every browser. */
const STACK_LOCATION = /(?:^|[\s(@])([a-z-]+:\/\/[^\s()@]*:\d+:\d+)\)?$/;

interface Options {
  /** Where the browser announces errors that nothing caught. */
  target: Pick<EventTarget, "addEventListener">;
  /** The page's address, which changes as the player moves around. */
  location: { readonly origin: string; readonly pathname: string };
  /** The commit that the server says is deployed. */
  release: string | undefined;
  send(report: ClientError): Promise<unknown>;
}

/**
 * Tells the server what kind of error nothing caught, and where in our scripts. Messages and
 * page addresses are never sent, because they can quote what a player typed.
 */
export function reportErrors({ target, location, release, send }: Options): void {
  const sent = new Set<string>();

  /** The places in our own scripts that a list of full addresses names. */
  function ownPositions(addresses: string[]): string[] {
    return addresses
      .filter((address) => address.startsWith(`${location.origin}/assets/`))
      .map((address) => address.slice(location.origin.length))
      .filter((position) => scriptPositionSchema.safeParse(position).success)
      .slice(0, MAX_CLIENT_ERROR_POSITIONS);
  }

  function report(error: unknown, positions: string[]): void {
    const type = clientErrorSchema.shape.type.safeParse(
      error instanceof Error ? error.name : "NonError",
    );
    const room = roomCodeSchema.safeParse(location.pathname.split("/")[1]?.toUpperCase());
    const commit = releaseSchema.safeParse(release);
    const body: ClientError = { type: type.success ? type.data : "Error", positions };
    if (commit.success) body.release = commit.data;
    if (room.success) body.room = room.data;

    // An error in a loop must not flood the server.
    const key = `${body.type} ${positions.join(" ")}`;
    if (sent.has(key) || sent.size >= MAX_REPORTS_PER_PAGE_LOAD) return;
    sent.add(key);
    send(body).catch(() => {});
  }

  /** An error here would be reported too, and so on without end. */
  function listen<E extends Event>(type: string, handle: (event: E) => void): void {
    target.addEventListener(type, (event) => {
      try {
        handle(event as E);
      } catch {}
    });
  }

  listen<ErrorEvent>("error", ({ error, filename, lineno, colno }) => {
    let addresses = error instanceof Error ? stackAddresses(error) : [];
    if (addresses.length === 0) addresses = [`${filename}:${lineno}:${colno}`];
    const positions = ownPositions(addresses);
    // Extensions, other sites' scripts and the browser's own notices are not our errors.
    if (positions.length > 0) report(error, positions);
  });

  listen<PromiseRejectionEvent>("unhandledrejection", ({ reason }) => {
    if (!(reason instanceof Error)) return report(reason, []);
    const addresses = stackAddresses(reason);
    const positions = ownPositions(addresses);
    // Safari gives a failed request no stack, so an empty one does not mean a foreign error.
    if (positions.length > 0 || addresses.length === 0) report(reason, positions);
  });
}

function stackAddresses({ stack = "", message }: Error): string[] {
  return withoutMessage(stack, message)
    .split("\n")
    .flatMap((line) => STACK_LOCATION.exec(line)?.[1] ?? []);
}

/** Chrome starts a stack with the message, which could hold lines that look like calls. */
function withoutMessage(stack: string, message: string): string {
  if (!message) return stack;
  const header = `: ${message}`;
  const start = stack.indexOf(header);
  return start === -1 ? stack : stack.slice(start + header.length);
}
