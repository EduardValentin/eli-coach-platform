import { cn, EYEBROW_CLASS } from "~/shared/design-system/lib";
import { ArrowRight, CircleAlert } from "lucide-react";
import { useId } from "react";

import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  BLOCK_TYPE_LABELS,
  PlanSequence,
  type Block,
  type CalendarDay,
  type PublishRefusal,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { possessivePronoun } from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";

import { longDayMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";

type ClientGender = ProgramDraftView["client"]["gender"];

export type PublishHold =
  | { code: "start-date-not-reached"; opensOn: CalendarDay }
  | { code: "coaching-ended" };

export type ListedRefusal = PublishRefusal | PublishHold;

type PublishRefusalListProps = {
  refusals: readonly ListedRefusal[];
  blocks: readonly Block[];
  gender: ClientGender;
  onOpenBlock: (blockId: string) => void;
};

type RefusalRowContent = {
  message: string;
  secondLine: string | null;
  blockId: string | null;
};

const REFUSAL_ROW_CLASS =
  "flex min-h-12 w-full items-center gap-3 py-3 text-left";

export function publishHoldReason(
  hold: PublishHold,
  gender: ClientGender,
): string {
  return hold.code === "coaching-ended"
    ? `${possessivePronoun(gender).capitalised} coaching has ended, so this draft can’t be published.`
    : `Publishing opens on ${longDayMonthText(hold.opensOn)}`;
}

function blockPlace(blocks: readonly Block[], blockId: string): string | null {
  const index = blocks.findIndex((block) => block.id === blockId);
  if (index < 0) return null;

  return `${BLOCK_TYPE_LABELS[blocks[index].type]} block ${index + 1}`;
}

function rowContentOf(
  refusal: ListedRefusal,
  { blocks, gender }: Pick<PublishRefusalListProps, "blocks" | "gender">,
): RefusalRowContent | null {
  switch (refusal.code) {
    case "no-blocks":
      return {
        message: "The plan has no blocks",
        secondLine: "Add a block from the overview.",
        blockId: null,
      };
    case "start-date-not-reached":
    case "coaching-ended":
      return {
        message: publishHoldReason(refusal, gender),
        secondLine: null,
        blockId: null,
      };
    case "sessions-without-exercises":
    case "empty-cardio-day": {
      const place = blockPlace(blocks, refusal.blockId);
      if (!place) return null;

      return refusal.code === "empty-cardio-day"
        ? {
            message: `${place} has an empty cardio day before the next check-in form`,
            secondLine:
              "Build that cardio day, or make it a session or a rest day.",
            blockId: refusal.blockId,
          }
        : {
            message: `${place} has sessions without exercises before the next check-in form`,
            secondLine: null,
            blockId: refusal.blockId,
          };
    }
    case "foundation-not-first":
    case "starts-with-deload":
    case "consecutive-deloads":
      return {
        message: PlanSequence.messageOf({
          code: refusal.code,
          blockId: refusal.blockId,
        }),
        secondLine: null,
        blockId: refusal.blockId,
      };
  }
}

function RefusalText({
  content,
  hook,
}: {
  content: RefusalRowContent;
  hook: string;
}) {
  return (
    <span className="flex min-w-0 flex-1 items-start gap-1.5 text-sm leading-snug">
      <CircleAlert
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-feedback-danger"
        data-parity={`${hook}-icon`}
      />
      <span className="grid min-w-0 gap-0.5">
        <span
          className="font-medium text-feedback-danger underline-offset-4 group-hover/refusal:underline"
          data-parity={`${hook}-message`}
        >
          {content.message}
        </span>
        {content.secondLine && (
          <span
            className="text-text-secondary"
            data-parity={`${hook}-second-line`}
          >{` ${content.secondLine}`}</span>
        )}
      </span>
    </span>
  );
}

function RefusalRow({
  content,
  hook,
  onOpenBlock,
}: {
  content: RefusalRowContent;
  hook: string;
  onOpenBlock: (blockId: string) => void;
}) {
  const { blockId } = content;
  if (blockId === null) {
    return (
      <div className={REFUSAL_ROW_CLASS} data-parity={hook}>
        <RefusalText content={content} hook={hook} />
      </div>
    );
  }

  return (
    <button
      className={cn("group/refusal rounded-field", REFUSAL_ROW_CLASS)}
      data-parity={hook}
      onClick={() => onOpenBlock(blockId)}
      type="button"
    >
      <RefusalText content={content} hook={hook} />
      <ArrowRight
        aria-hidden="true"
        className="shrink-0 text-text-secondary group-hover/refusal:text-text-primary"
        data-parity={`${hook}-arrow`}
        size={16}
      />
    </button>
  );
}

export function PublishRefusalList({
  refusals,
  blocks,
  gender,
  onOpenBlock,
}: PublishRefusalListProps) {
  const headingId = useId();
  const rows = refusals.flatMap((refusal) => {
    const content = rowContentOf(refusal, { blocks, gender });

    return content ? [content] : [];
  });

  return (
    <div className="grid gap-6">
      <section aria-labelledby={headingId}>
        <h3 className={cn(EYEBROW_CLASS, "mb-2")} id={headingId}>
          Before you can publish
        </h3>
        <ul
          aria-labelledby={headingId}
          className="divide-y divide-border-subtle"
        >
          {rows.map((content, index) => (
            <li key={`${content.message}:${content.blockId ?? ""}`}>
              <RefusalRow
                content={content}
                hook={`refusal-${index + 1}`}
                onOpenBlock={onOpenBlock}
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
