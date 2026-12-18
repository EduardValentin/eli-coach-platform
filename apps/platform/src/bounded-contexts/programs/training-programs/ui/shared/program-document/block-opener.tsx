import { useId } from "react";

import {
  cn,
  DOCUMENT_CARD_TITLE_CLASS,
  DOCUMENT_CHAPTER_TITLE_CLASS,
  DOCUMENT_META_CLASS,
} from "~/shared/design-system/lib";

import type {
  Block,
  ProgramTextTarget,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  BLOCK_RULE,
  BlockNumber,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/block-number";
import { useDocumentWording } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import { dayRangeText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { blockName } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-wording";

import { DocumentHeading } from "./document-editing";
import { LedProse, NoteFromCoach, TitledProse } from "./document-prose";
import type { DocumentReading } from "./document-reading";
import { EDITED_TERM_ROWS_CLASS } from "./document-terms";
import {
  DocumentTextSlot,
  useShowsAnyText,
  useShowsText,
} from "./document-text-slot";

const EDITED_INTRO_TYPOGRAPHY = {
  body: EDITED_TERM_ROWS_CLASS,
  heading: DOCUMENT_CARD_TITLE_CLASS,
};
const EDITED_ROW_TYPOGRAPHY = { body: EDITED_TERM_ROWS_CLASS };
const STEPS: ProgramTextTarget = { kind: "guide", key: "steps" };

function blockText(
  block: Block,
  key: "intro" | "note" | "split" | "missedDay",
): ProgramTextTarget {
  return { kind: "block", blockId: block.id, key };
}

function BlockTexts({
  reading,
  block,
}: {
  reading: DocumentReading;
  block: Block;
}) {
  const note = blockText(block, "note");
  const rows = [
    blockText(block, "split"),
    blockText(block, "missedDay"),
    STEPS,
  ];
  const showsNote = useShowsText(reading, note);
  const showsAny = useShowsAnyText(reading, [
    blockText(block, "intro"),
    note,
    ...rows,
  ]);
  if (!showsAny) return null;

  return (
    <div
      className={cn(
        "space-y-document-gap border-t-2 pt-document-gap",
        BLOCK_RULE[block.type],
      )}
    >
      <DocumentTextSlot
        className="space-y-[0.5em]"
        label={{
          text: `${blockName(block)} block`,
          level: 3,
          className: DOCUMENT_CARD_TITLE_CLASS,
          lang: "en",
        }}
        reading={reading}
        target={blockText(block, "intro")}
        typography={EDITED_INTRO_TYPOGRAPHY}
      >
        {(text) => <TitledProse level={3} text={text} />}
      </DocumentTextSlot>
      {showsNote && <NoteFromCoach reading={reading} target={note} />}
      {rows.map((target) => (
        <DocumentTextSlot
          key={target.key}
          reading={reading}
          target={target}
          typography={EDITED_ROW_TYPOGRAPHY}
        >
          {(text, lang) => <LedProse lang={lang} text={text} />}
        </DocumentTextSlot>
      ))}
    </div>
  );
}

export function BlockOpener({
  reading,
  blockIndex,
}: {
  reading: DocumentReading;
  blockIndex: number;
}) {
  const wording = useDocumentWording();
  const headingId = useId();
  const block = reading.content.plan.blocks[blockIndex];
  const { firstDay, lastDay } = reading.calendar.blockSpan(blockIndex);

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-document-gap print:break-before-page"
    >
      <header className="print:break-after-avoid">
        <div
          className={cn(
            DOCUMENT_CHAPTER_TITLE_CLASS,
            "flex items-center gap-[0.35em]",
          )}
        >
          <BlockNumber block={block} index={blockIndex} size="document" />
          <DocumentHeading
            className={DOCUMENT_CHAPTER_TITLE_CLASS}
            id={headingId}
            level={2}
          >
            {blockName(block, wording)}
          </DocumentHeading>
        </div>
        <p className={cn(DOCUMENT_META_CLASS, "mt-[0.4em]")}>
          {dayRangeText(firstDay, lastDay, wording.dates)}
        </p>
      </header>
      <BlockTexts block={block} reading={reading} />
    </section>
  );
}
