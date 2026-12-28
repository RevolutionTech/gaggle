import type { PlayerId } from "@gaggle/game-kit";
import type { GameUiProps } from "@gaggle/game-kit/client";
import {
  Button,
  Countdown,
  DrawingPad,
  DrawingView,
  TextField,
  useLiveDrawing,
  useStreamedDrawing,
  useTimeUp,
} from "@gaggle/game-kit/ui";
import { useState } from "react";
import { type Action, MAX_TITLE_LENGTH, type View } from "./shared.ts";

type Props = GameUiProps<View, Action>;

const TEAM_NAMES = ["Team Honk", "Team Waddle"];

export function Playground(props: Props) {
  const { view, endsAt } = props;
  const nameOf = nameFinder(props);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="font-medium">
          Round {view.round + 1} of {view.rounds}
        </span>
        {endsAt !== null && <Countdown endsAt={endsAt} />}
      </div>
      {/* A new phase starts with empty fields. */}
      <PhaseScreen key={`${view.round}-${view.phase}`} {...props} />
      <Teams view={view} you={props.you} nameOf={nameOf} />
    </div>
  );
}

function PhaseScreen(props: Props) {
  const { view, you } = props;
  switch (view.phase) {
    case "draw":
      return you === view.artist ? <Draw {...props} you={you} /> : <Watch {...props} />;
    case "write":
      return <Write {...props} />;
    case "vote":
      return <Vote {...props} />;
    default:
      return <Reveal {...props} />;
  }
}

function Draw({ view, you, online, endsAt, stream, act }: Props & { you: PlayerId }) {
  const { drawing, onChunk } = useLiveDrawing(stream, you, online);
  const finish = () => act({ type: "drawing", drawing });
  useTimeUp(endsAt, finish);
  return (
    <>
      <Headline>Draw “{view.word}”</Headline>
      <DrawingPad drawing={drawing} onChunk={onChunk} />
      <Button disabled={!online || drawing.length === 0} onClick={finish}>
        I'm done
      </Button>
    </>
  );
}

function Watch(props: Props) {
  const { view, stream } = props;
  const drawing = useStreamedDrawing(stream, view.artist);
  const artist = nameFinder(props)(view.artist);
  return (
    <>
      <Headline>{artist} is drawing…</Headline>
      <DrawingView drawing={drawing} label={`${artist}'s drawing so far`} />
    </>
  );
}

function Write(props: Props) {
  const { view, you, online, endsAt, act } = props;
  const [title, setTitle] = useState("");
  const yourTurn = you !== null && view.waiting.includes(you);
  const submit = () => {
    if (yourTurn && title.trim() !== "") act({ type: "title", title });
  };
  useTimeUp(endsAt, submit);
  return (
    <>
      <Headline>{yourTurn ? "Make up a title to fool people" : "Titles are coming in"}</Headline>
      <Finished {...props} />
      {yourTurn ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <TextField
            label="Your title"
            value={title}
            maxLength={MAX_TITLE_LENGTH}
            enterKeyHint="send"
            onChange={(event) => setTitle(event.target.value)}
          />
          <Button type="submit" disabled={!online || title.trim() === ""}>
            Send
          </Button>
        </form>
      ) : (
        <Waiting {...props} />
      )}
    </>
  );
}

function Vote(props: Props) {
  const { view, you, online, act } = props;
  const yourTurn = you !== null && view.waiting.includes(you);
  return (
    <>
      <Headline>{yourTurn ? "Which title is real?" : "Votes are coming in"}</Headline>
      <Finished {...props} />
      <ul aria-label="Titles" className="flex flex-col gap-2">
        {view.options?.map((title, option) => (
          <li key={title}>
            <Button
              variant="secondary"
              className={`w-full disabled:opacity-100 ${view.yourVote === option ? "bg-yellow!" : ""}`}
              disabled={!yourTurn || !online || view.yourOption === option}
              onClick={() => act({ type: "vote", option })}
            >
              {title}
              {view.yourOption === option && <Note>You wrote this</Note>}
              {view.yourVote === option && <Note>Your vote</Note>}
            </Button>
          </li>
        ))}
      </ul>
      {!yourTurn && <Waiting {...props} />}
    </>
  );
}

function Reveal(props: Props) {
  const { view, you, online, act } = props;
  const nameOf = nameFinder(props);
  const { reveal, options } = view;
  const over = view.phase === "over";
  return (
    <>
      <Headline>{over ? result(view.scores) : `It was “${view.word}”`}</Headline>
      {over && view.word && <p className="text-center">The last word was “{view.word}”.</p>}
      <Finished {...props} />
      {reveal && options && (
        <ul aria-label="Titles" className="flex flex-col gap-2">
          {options.map((title, option) => {
            const author = reveal.authors[option];
            const real = option === reveal.realOption;
            const voters = Object.keys(reveal.votes).filter((id) => reveal.votes[id] === option);
            return (
              <li
                key={title}
                className={`rounded-xl border-2 border-navy px-4 py-2 ${real ? "bg-yellow" : ""}`}
              >
                <p className="font-bold text-lg">{title}</p>
                <p>
                  {real ? "The real title" : `Made up by ${author ? nameOf(author) : "Gaggle"}`}
                  {voters.length > 0 && `. Picked by ${voters.map(nameOf).join(", ")}`}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {!over && you !== null && (
        <Button disabled={!online} onClick={() => act({ type: "continue" })}>
          {view.round + 1 < view.rounds ? "Next round" : "Final scores"}
        </Button>
      )}
    </>
  );
}

function Finished(props: Props) {
  const { drawing, artist } = props.view;
  if (!drawing) return null;
  const name = nameFinder(props)(artist);
  if (drawing.length === 0) return <p className="text-center">{name} ran out of time.</p>;
  return (
    <div className="mx-auto w-full max-w-72">
      <DrawingView drawing={drawing} label={`${name}'s drawing`} />
    </div>
  );
}

function Waiting(props: Props) {
  const names = props.view.waiting.map(nameFinder(props));
  return <p className="text-center">Waiting for {names.join(", ")}…</p>;
}

function Teams({
  view,
  you,
  nameOf,
}: {
  view: View;
  you: PlayerId | null;
  nameOf(id: PlayerId): string;
}) {
  return (
    <section aria-label="Teams" className="grid grid-cols-2 gap-2">
      {view.teams.map((members, i) => (
        <div key={TEAM_NAMES[i]} className="min-w-0 rounded-xl border-2 border-navy/20 px-3 py-2">
          <h3 className="flex justify-between gap-2 font-bold">
            {TEAM_NAMES[i]} <span>{view.scores[i]}</span>
          </h3>
          <ul>
            {members.map((id) => (
              <li key={id} className="truncate">
                {nameOf(id)}
                {id === you && " (you)"}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function Headline({ children }: { children: React.ReactNode }) {
  return (
    <h2 aria-live="polite" className="text-balance text-center font-extrabold text-2xl">
      {children}
    </h2>
  );
}

const Note = ({ children }: { children: string }) => (
  <span className="block font-medium text-sm">{children}</span>
);

const nameFinder = (props: Props) => (id: PlayerId) =>
  props.players.find((p) => p.id === id)?.name ?? "Someone";

function result([a = 0, b = 0]: readonly number[]): string {
  if (a === b) return "It's a tie!";
  return `${TEAM_NAMES[a > b ? 0 : 1]} wins!`;
}
