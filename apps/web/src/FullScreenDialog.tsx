import { Button } from "@gaggle/game-kit/ui";
import type { ReactNode } from "react";
import { Screen } from "./Screen.tsx";

/** Covers the page, which stays as it is underneath. Render it only while it is open. */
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
      tabIndex={-1}
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-white text-navy outline-none"
    >
      <Screen>
        {children}
        <Button onClick={onClose}>Close</Button>
      </Screen>
    </dialog>
  );
}

function openDialog(dialog: HTMLDialogElement | null) {
  if (!dialog || dialog.open) return;
  dialog.showModal();
  // The browser focuses the first control and scrolls down to it, which may be the Close button
  // below a long text. Safari scrolls later, to whatever has the focus by then.
  dialog.focus();
  dialog.scrollTop = 0;
}
