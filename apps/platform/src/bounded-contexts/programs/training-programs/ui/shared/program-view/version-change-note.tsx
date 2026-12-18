import type { ReactNode } from "react";

import { changeNoteLines } from "./change-note-lines";
import { Emphasised } from "./text-parts";

export function VersionChangeNote({
  changeNote,
}: {
  changeNote: string;
}): ReactNode {
  const lines = changeNoteLines(changeNote);

  if (lines.length === 0) return null;

  return (
    <div className="max-w-prose min-w-0 space-y-2 text-sm leading-relaxed wrap-anywhere text-text-secondary">
      {lines.map((line, index) => (
        <p key={index}>
          <Emphasised text={line} />
        </p>
      ))}
    </div>
  );
}
