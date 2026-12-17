import { DismissibleNotice } from "~/shared/design-system/primitives";
import { useState, type ReactNode } from "react";
import { useFetcher } from "react-router";

import { ownWhatChangedDismissalPath } from "~/bounded-contexts/programs/training-programs/public/paths";
import {
  changeNoteLines,
  WHAT_CHANGED_LEAD,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/change-note-lines";
import { Emphasised } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-parts";

const DISMISSAL_KEY = "what-changed-dismissal";

type WhatChangedNoticeProps = {
  whatChanged: { versionNumber: number; changeNote: string } | null;
  onDismissed: () => void;
};

export function WhatChangedNotice({
  whatChanged,
  onDismissed,
}: WhatChangedNoticeProps): ReactNode {
  const dismissal = useFetcher({ key: DISMISSAL_KEY });
  const [dismissedVersion, setDismissedVersion] = useState<number | null>(null);

  if (whatChanged === null) return null;

  const { versionNumber, changeNote } = whatChanged;
  const [firstLine, ...furtherLines] = changeNoteLines(changeNote);

  if (firstLine === undefined || versionNumber === dismissedVersion) {
    return null;
  }

  const dismiss = () => {
    setDismissedVersion(versionNumber);
    void dismissal.submit(null, {
      action: ownWhatChangedDismissalPath(versionNumber),
      method: "post",
    });
    onDismissed();
  };

  return (
    <DismissibleNotice
      body="paragraphs"
      className="break-words"
      onDismiss={dismiss}
    >
      <p>
        <strong className="font-semibold text-text-primary">
          {WHAT_CHANGED_LEAD}
        </strong>{" "}
        <Emphasised text={firstLine} />
      </p>
      {furtherLines.map((line, index) => (
        <p key={index}>
          <Emphasised text={line} />
        </p>
      ))}
    </DismissibleNotice>
  );
}
