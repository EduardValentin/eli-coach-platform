import {
  isWritten,
  textOf,
  type ProgramTextTarget,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { useDocumentEditing, type TextSlotProps } from "./document-editing";
import type { DocumentReading } from "./document-reading";

/** While she edits, every text keeps its place, written or not; in print an unwritten one leaves nothing. */
export function useShowsText(
  reading: DocumentReading,
  target: ProgramTextTarget,
): boolean {
  return useShowsAnyText(reading, [target]);
}

/** A container that holds only these texts stands only while one of them shows. */
export function useShowsAnyText(
  reading: DocumentReading,
  targets: readonly ProgramTextTarget[],
): boolean {
  const editing = useDocumentEditing();

  return (
    editing !== null ||
    targets.some((target) => isWritten(textOf(reading, target)))
  );
}

export function DocumentTextSlot({
  reading,
  ...slot
}: TextSlotProps & { reading: DocumentReading }) {
  const editing = useDocumentEditing();
  if (editing) return <editing.Slot {...slot} />;
  const text = textOf(reading, slot.target);
  if (!isWritten(text)) return null;

  return slot.className ? (
    <div className={slot.className}>{slot.children(text)}</div>
  ) : (
    slot.children(text)
  );
}
