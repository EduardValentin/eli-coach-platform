import { Fragment } from "react";

import { COACH_DISPLAY_NAME } from "~/shared/brand";
import {
  DOCUMENT_META_CLASS,
  DOCUMENT_TITLE_CLASS,
} from "~/shared/design-system/lib";

import {
  hasChangeNote,
  type ProgramTextTarget,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { documentTitleOf } from "~/bounded-contexts/programs/training-programs/public/program-document";
import { ledBy } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/lead-ins";
import { parseTemplate } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text";
import { longDayMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";

import { DocumentHeading, type TextSlotLabel } from "./document-editing";
import { NoteFromCoach, Prose } from "./document-prose";
import type { DocumentReading } from "./document-reading";
import { DocumentTextSlot, useShowsText } from "./document-text-slot";

const FOCUS_CLASS =
  "max-w-measure font-heading text-document-card italic lining-nums text-text-primary";
const CHANGE_NOTE_LEAD = "What changed:";

const TITLE: ProgramTextTarget = { kind: "version", key: "title" };
const TITLE_LABEL: TextSlotLabel = { text: "Program title", level: 1 };
const FOCUS: ProgramTextTarget = { kind: "version", key: "focus" };
const PERSONAL_NOTE: ProgramTextTarget = {
  kind: "version",
  key: "personalNote",
};
const CHANGE_NOTE: ProgramTextTarget = { kind: "version", key: "changeNote" };

function metaPartsOf(reading: DocumentReading): string[] {
  const { year } = reading.today.parts();

  return [
    `From Coach ${COACH_DISPLAY_NAME}`,
    `Version ${reading.plan.versionNumber}`,
    reading.issue === "draft"
      ? "draft"
      : `published ${longDayMonthText(reading.today)} ${year}`,
  ];
}

/** An unwritten title prints the client's name in its place; while she edits, it is a slot like any other text. */
function CoverTitle({ reading }: { reading: DocumentReading }) {
  const heading = (title: string) => (
    <DocumentHeading className={DOCUMENT_TITLE_CLASS} level={1}>
      {documentTitleOf(title, reading.clientFirstName)}
    </DocumentHeading>
  );
  const showsSlot = useShowsText(reading, TITLE);

  return (
    <div>
      {showsSlot ? (
        <DocumentTextSlot
          label={TITLE_LABEL}
          reading={reading}
          target={TITLE}
          typography={{ body: DOCUMENT_TITLE_CLASS }}
        >
          {heading}
        </DocumentTextSlot>
      ) : (
        heading("")
      )}
    </div>
  );
}

export function DocumentCover({ reading }: { reading: DocumentReading }) {
  const carriesChangeNote = hasChangeNote(reading.plan.versionNumber);
  const showsFocus = useShowsText(reading, FOCUS);
  const showsNote = useShowsText(reading, PERSONAL_NOTE);
  const showsChange = useShowsText(reading, CHANGE_NOTE) && carriesChangeNote;

  return (
    <header className="relative space-y-document-gap pt-[7mm] print:break-inside-avoid print:pt-[5mm]">
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px] bg-brand-primary"
      />
      <div className="space-y-document-tight">
        <CoverTitle reading={reading} />
        <p className={DOCUMENT_META_CLASS}>
          {metaPartsOf(reading).map((part, index) => (
            <Fragment key={part}>
              {index > 0 && " · "}
              <span className="whitespace-nowrap">{part}</span>
            </Fragment>
          ))}
        </p>
      </div>
      {showsFocus && (
        <div>
          <DocumentTextSlot
            reading={reading}
            target={FOCUS}
            typography={{ body: FOCUS_CLASS }}
          >
            {(text) => <p className={FOCUS_CLASS}>{text}</p>}
          </DocumentTextSlot>
        </div>
      )}
      {(showsNote || showsChange) && (
        <NoteFromCoach reading={reading} target={PERSONAL_NOTE}>
          {carriesChangeNote && (
            <DocumentTextSlot reading={reading} target={CHANGE_NOTE}>
              {(text) => (
                <Prose
                  paragraphs={ledBy(
                    CHANGE_NOTE_LEAD,
                    parseTemplate(text).paragraphs,
                  )}
                />
              )}
            </DocumentTextSlot>
          )}
        </NoteFromCoach>
      )}
    </header>
  );
}
