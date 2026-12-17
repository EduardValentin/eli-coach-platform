import { Fragment } from "react";

import { COACH_DISPLAY_NAME } from "~/shared/brand";
import {
  DOCUMENT_META_CLASS,
  DOCUMENT_TITLE_CLASS,
} from "~/shared/design-system/lib";

import {
  hasChangeNote,
  isWritten,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { documentTitleOf } from "~/bounded-contexts/programs/training-programs/public/program-document";
import { longDayMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";

import { NoteFromCoach } from "./document-prose";
import type { DocumentReading } from "./document-reading";

const FOCUS_CLASS =
  "max-w-measure font-heading text-document-card italic lining-nums text-text-primary";

function metaPartsOf(reading: DocumentReading): string[] {
  const { year } = reading.today.parts();

  return [
    `From Coach ${COACH_DISPLAY_NAME}`,
    `Version ${reading.plan.versionNumber}`,
    `published ${longDayMonthText(reading.today)} ${year}`,
  ];
}

export function DocumentCover({ reading }: { reading: DocumentReading }) {
  const { title, focus, personalNote } = reading.content.header;

  return (
    <header className="relative space-y-document-gap pt-[7mm] print:break-inside-avoid print:pt-[5mm]">
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px] bg-brand-primary"
      />
      <div className="space-y-document-tight">
        <div>
          <h1 className={DOCUMENT_TITLE_CLASS}>
            {documentTitleOf(title, reading.clientFirstName)}
          </h1>
        </div>
        <p className={DOCUMENT_META_CLASS}>
          {metaPartsOf(reading).map((part, index) => (
            <Fragment key={part}>
              {index > 0 && " · "}
              <span className="whitespace-nowrap">{part}</span>
            </Fragment>
          ))}
        </p>
      </div>
      {isWritten(focus) && (
        <div>
          <p className={FOCUS_CLASS}>{focus}</p>
        </div>
      )}
      <NoteFromCoach
        changeNote={
          hasChangeNote(reading.plan.versionNumber) ? reading.changeNote : ""
        }
        text={personalNote}
      />
    </header>
  );
}
