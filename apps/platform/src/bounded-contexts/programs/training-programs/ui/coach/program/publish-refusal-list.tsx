import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  BLOCK_TYPE_LABELS,
  PlanSequence,
  type Block,
  type CalendarDay,
  type PlaceRefusal,
  type PublishRefusal,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { possessivePronoun } from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";

import { longDayMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { weeksText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/plan-weeks";
import { FindingRow, FindingSection } from "./finding-list";

export type ClientGender = ProgramDraftView["client"]["gender"];

export type PublishHold =
  | { code: "start-date-not-reached"; opensOn: CalendarDay }
  | { code: "coaching-ended" };

export type ListedRefusal = PublishRefusal | PublishHold;

type PublishRefusalListProps = {
  refusals: readonly ListedRefusal[];
  heading?: string;
  hook?: string;
  blocks: readonly Block[];
  gender: ClientGender;
  onOpenBlock: (blockId: string) => void;
  footer?: ReactNode;
};

type RefusalRowContent = {
  message: string;
  secondLine: string | null;
  blockId: string | null;
};

export function publishHoldReason(
  hold: PublishHold,
  gender: ClientGender,
): string {
  return hold.code === "coaching-ended"
    ? `${possessivePronoun(gender).capitalised} coaching has ended, so this draft can’t be published.`
    : `Publishing opens on ${longDayMonthText(hold.opensOn)}`;
}

const PLACE_REFUSAL_CODES: readonly ListedRefusal["code"][] = [
  "started-block-missing",
  "started-block-out-of-place",
  "ended-block-length-changed",
  "block-shorter-than-weeks-run",
];

export function isPlaceRefusal(
  refusal: ListedRefusal,
): refusal is PlaceRefusal {
  return PLACE_REFUSAL_CODES.includes(refusal.code);
}

/** Names the block by its type: the draft block's, or the published one's when the draft no longer holds it. */
export function placeRefusalMessage(
  refusal: PlaceRefusal,
  blocks: readonly Block[],
): string | null {
  if (refusal.code === "started-block-missing") {
    return `${BLOCK_TYPE_LABELS[refusal.type]} has started and is missing from this draft`;
  }
  const block = blocks.find((other) => other.id === refusal.blockId);
  if (!block) return null;
  const name = BLOCK_TYPE_LABELS[block.type];

  switch (refusal.code) {
    case "started-block-out-of-place":
      return `${name} has started, so it stays block ${refusal.place}`;
    case "ended-block-length-changed":
      return `${name} ended at ${weeksText(refusal.weeks)}. Its length cannot change.`;
    case "block-shorter-than-weeks-run":
      return `${name} has already run ${weeksText(refusal.weeksRun)}`;
  }
}

export function placeRefusalMessages(
  refusals: readonly PlaceRefusal[],
  blocks: readonly Block[],
): string[] {
  return refusals.flatMap(
    (refusal) => placeRefusalMessage(refusal, blocks) ?? [],
  );
}

export function refusesLength(refusals: readonly PlaceRefusal[]): boolean {
  return refusals.some(
    (refusal) => refusal.code === "block-shorter-than-weeks-run",
  );
}

function placeRowContentOf(
  refusal: PlaceRefusal,
  blocks: readonly Block[],
): RefusalRowContent | null {
  const message = placeRefusalMessage(refusal, blocks);
  if (message === null) return null;

  return {
    message,
    secondLine: null,
    blockId: refusal.code === "started-block-missing" ? null : refusal.blockId,
  };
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
    case "started-block-missing":
    case "started-block-out-of-place":
    case "ended-block-length-changed":
    case "block-shorter-than-weeks-run":
      return placeRowContentOf(refusal, blocks);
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
          className="font-medium text-feedback-danger underline-offset-4 group-hover/finding:underline"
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

export function PublishRefusalList({
  refusals,
  heading = "Before you can publish",
  hook = "refusal",
  blocks,
  gender,
  onOpenBlock,
  footer,
}: PublishRefusalListProps) {
  const rows = refusals.flatMap((refusal) => {
    const content = rowContentOf(refusal, { blocks, gender });

    return content ? [content] : [];
  });

  return (
    <FindingSection footer={footer} heading={heading}>
      {rows.map((content, index) => {
        const rowHook = `${hook}-${index + 1}`;
        const { blockId } = content;

        return (
          <li key={`${content.message}:${content.blockId ?? ""}`}>
            <FindingRow
              arrowHook={`${rowHook}-arrow`}
              onOpen={blockId === null ? undefined : () => onOpenBlock(blockId)}
              rowHook={rowHook}
            >
              <RefusalText content={content} hook={rowHook} />
            </FindingRow>
          </li>
        );
      })}
    </FindingSection>
  );
}
