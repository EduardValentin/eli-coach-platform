import { useId, type ReactNode } from "react";

import {
  cn,
  DOCUMENT_CHAPTER_TITLE_CLASS,
  DOCUMENT_META_CLASS,
} from "~/shared/design-system/lib";

import { templateText } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  BLOCK_RULE,
  BlockNumber,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/block-number";
import { dayRangeText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { isWritten } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text-placement";
import { blockName } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-wording";

import { LedProse, NoteFromCoach, TitledProse } from "./document-prose";
import type { DocumentReading } from "./document-reading";

function WrittenText({
  text,
  children,
}: {
  text: string;
  children: (text: string) => ReactNode;
}) {
  return isWritten(text) ? children(text) : null;
}

export function BlockOpener({
  reading,
  blockIndex,
}: {
  reading: DocumentReading;
  blockIndex: number;
}) {
  const headingId = useId();
  const block = reading.content.plan.blocks[blockIndex];
  const { firstDay, lastDay } = reading.calendar.blockSpan(blockIndex);

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-document-gap"
      data-parity-root="BlockOpener"
      data-print-page
    >
      <header data-print-heading>
        <div
          className={cn(
            DOCUMENT_CHAPTER_TITLE_CLASS,
            "flex items-center gap-[0.35em]",
          )}
        >
          <BlockNumber block={block} index={blockIndex} size="document" />
          <h2 className={DOCUMENT_CHAPTER_TITLE_CLASS} id={headingId}>
            {blockName(block)}
          </h2>
        </div>
        <p className={cn(DOCUMENT_META_CLASS, "mt-[0.4em]")}>
          {dayRangeText(firstDay, lastDay)}
        </p>
      </header>
      <div
        className={cn(
          "space-y-document-gap border-t-2 pt-document-gap",
          BLOCK_RULE[block.type],
        )}
      >
        <WrittenText text={block.introText}>
          {(text) => (
            <div className="space-y-[0.5em]">
              <TitledProse level={3} text={text} />
            </div>
          )}
        </WrittenText>
        <NoteFromCoach text={block.clientNote} />
        <WrittenText text={block.split.text}>
          {(text) => <LedProse text={text} />}
        </WrittenText>
        <WrittenText text={block.missedDayNote}>
          {(text) => <LedProse text={text} />}
        </WrittenText>
        <WrittenText text={templateText("steps", reading.language)}>
          {(text) => <LedProse text={text} />}
        </WrittenText>
      </div>
    </section>
  );
}
