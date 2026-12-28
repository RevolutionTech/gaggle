import { Button, TextField } from "@gaggle/game-kit/ui";
import { MAX_NAME_LENGTH, playerNameSchema } from "@gaggle/protocol";
import { useEffect, useState } from "react";
import { FullScreenDialog } from "./FullScreenDialog.tsx";
import { SettingsIcon } from "./icons.tsx";
import { saveName, useSavedName } from "./identity.ts";
import type { SeatedProps } from "./RoomScreen.tsx";
import { TurnNotifications } from "./TurnNotifications.tsx";
import { type TurnNotificationControls, useTurnNotifications } from "./useTurnNotifications.ts";

/** What the settings need to know in a room where the player has a seat. */
export interface RoomSettings extends SeatedProps {
  notifications: TurnNotificationControls;
}

/** Without `room`, the settings apply to this device and the next rooms it joins. */
export function SettingsButton({ room }: { room?: RoomSettings | undefined }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Settings"
        onClick={() => setOpen(true)}
        className="flex size-11 shrink-0 items-center justify-center rounded-lg"
      >
        <SettingsIcon />
      </button>
      {open && (
        <FullScreenDialog label="Settings" onClose={() => setOpen(false)}>
          <h1 className="font-extrabold text-3xl">Settings</h1>
          {room ? <SeatSettings {...room} /> : <DeviceSettings />}
        </FullScreenDialog>
      )}
    </>
  );
}

/** Holds the settings button in the top corner of a page with nothing else there. */
export function SettingsBar({ room }: { room?: RoomSettings | undefined }) {
  return (
    <div className="-mt-3 -mr-2 -mb-4 flex justify-end">
      <SettingsButton room={room} />
    </div>
  );
}

function SeatSettings({ view, you, online, notice, send, notifications }: RoomSettings) {
  return (
    <>
      <NameSetting
        current={view.players.find((p) => p.id === you)?.name ?? ""}
        canSave={online}
        taken={notice === "name-taken"}
        save={(name) => send({ type: "rename", name })}
      />
      <TurnNotifications {...notifications} />
    </>
  );
}

function DeviceSettings() {
  const notifications = useTurnNotifications(true);
  return (
    <>
      <NameSetting current={useSavedName()} canSave taken={false} save={saveName} />
      <TurnNotifications {...notifications} />
    </>
  );
}

interface NameSettingProps {
  current: string;
  canSave: boolean;
  /** The room refused the last name because someone else has it. */
  taken: boolean;
  /** Asks for a new name, which counts as saved once it becomes `current`. */
  save(name: string): void;
}

function NameSetting({ current, canSave, taken, save }: NameSettingProps) {
  const [name, setName] = useState(current);
  const [requested, setRequested] = useState<string | null>(null);
  const parsed = playerNameSchema.safeParse(name);
  const changed = parsed.success && parsed.data !== current;
  const accepted = requested === current;

  // Only a name that the room accepted is worth offering in the next one.
  useEffect(() => {
    if (accepted) saveName(current);
  }, [accepted, current]);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSave || !changed) return;
        setRequested(parsed.data);
        save(parsed.data);
      }}
    >
      <TextField
        label="Your name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={MAX_NAME_LENGTH}
        enterKeyHint="done"
      />
      <Button type="submit" variant="secondary" disabled={!canSave || !changed}>
        Save name
      </Button>
      {accepted && !changed && (
        <p role="status" className="text-center">
          Saved
        </p>
      )}
      {requested !== null && !accepted && taken && (
        <p role="alert" className="font-medium text-coral-deep">
          Someone here already has that name. Try another.
        </p>
      )}
    </form>
  );
}
