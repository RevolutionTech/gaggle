import { Button } from "@gaggle/game-kit/ui";
import type { ReactNode } from "react";
import { Screen } from "./Screen.tsx";

/** Covers a room, which stays connected underneath. Render it only while it is open. */
export function FullScreenDialog({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose(): void;
  children: ReactNode;
}) {
  return (
    <dialog
      ref={openDialog}
      aria-label={label}
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-white text-navy"
    >
      <Screen>
        {children}
        <Button onClick={onClose}>Close</Button>
      </Screen>
    </dialog>
  );
}

function openDialog(dialog: HTMLDialogElement | null) {
  if (dialog && !dialog.open) dialog.showModal();
}
