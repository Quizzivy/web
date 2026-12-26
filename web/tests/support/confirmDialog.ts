import { screen, waitFor, type ByRoleOptions } from "@testing-library/react";
import { expect } from "vitest";

/**
 * confirmDialog waits for the alert dialog, and until its buttons can be
 * pressed. A modal first turns pointer events off on the whole page and only
 * then, in its next render, back on for itself. A dialog that a response opens
 * can be found between the two, where `user-event` refuses the press.
 */
export async function confirmDialog(options?: ByRoleOptions): Promise<HTMLElement> {
  const dialog = await screen.findByRole("alertdialog", options);
  await waitFor(() => expect(dialog.style.pointerEvents).toBe("auto"));
  return dialog;
}
