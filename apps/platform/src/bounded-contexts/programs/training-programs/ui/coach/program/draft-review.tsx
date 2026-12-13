import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/shared/design-system/primitives";
import { AlertCircle, AlertTriangle, type LucideIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";

import type { Block } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { counted } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import {
  DraftFindings,
  type FindingTarget,
  type ListedFindings,
  type PlaceRepair,
} from "./draft-findings";
import { usePlaceHeading } from "./place-heading";
import type { ClientGender } from "./publish-refusal-list";

type DraftReviewProps = ListedFindings & {
  coachingEnded: boolean;
  blocks: readonly Block[];
  gender: ClientGender;
  placeRepair: PlaceRepair;
  onOpenFinding: (target: FindingTarget) => void;
};

type DraftCount = {
  number: number;
  name: string;
  Icon: LucideIcon;
  ink: string;
};

function draftCountOf({
  refusals,
  warnings,
  coachingEnded,
}: Pick<
  DraftReviewProps,
  "refusals" | "warnings" | "coachingEnded"
>): DraftCount {
  if (refusals.length === 0) {
    return {
      number: warnings.length,
      name: `${counted(warnings.length, "thing")} worth a look`,
      Icon: AlertTriangle,
      ink: "text-feedback-warning",
    };
  }
  const problems = counted(refusals.length, "problem");

  return {
    number: refusals.length,
    name: coachingEnded
      ? `${problems} in the draft`
      : `${problems} to fix before publishing`,
    Icon: AlertCircle,
    ink: "text-feedback-danger",
  };
}

function DraftReviewCount(props: DraftReviewProps) {
  const { coachingEnded, onOpenFinding, placeRepair } = props;
  const [open, setOpen] = useState(false);
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const placeHeading = usePlaceHeading();
  const placeChosen = useRef(false);
  const { number, name, Icon, ink } = draftCountOf(props);

  function openFinding(target: FindingTarget) {
    placeChosen.current = true;
    setOpen(false);
    onOpenFinding(target);
  }

  // The list goes with the last thing it listed; focus then moves to the
  // place heading.
  function restore() {
    flushSync(placeRepair.onRestore);
    if (heading.current?.isConnected) heading.current.focus();
    else placeHeading.current?.focus();
  }

  // Read once the list has closed, after the chosen place has rendered its
  // heading; otherwise focus returns to the count.
  function focusChosenPlace(event: Event) {
    if (!placeChosen.current) return;
    placeChosen.current = false;
    const heading = placeHeading.current;
    if (!heading?.isConnected) return;
    event.preventDefault();
    heading.focus();
  }

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-label={name}
          className={cn("tabular-nums", ink)}
          size="sm"
          variant="ghost"
        >
          <Icon aria-hidden="true" data-parity="checks-icon" size={16} />
          {number}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-labelledby={headingId}
        className="grid w-80 max-w-[calc(100vw-2rem)] gap-4 rounded-card p-4"
        collisionPadding={16}
        data-parity-root="DraftReview"
        onCloseAutoFocus={focusChosenPlace}
        sideOffset={8}
      >
        <h2
          className={cn(WIDGET_TITLE_CLASS, "outline-none")}
          id={headingId}
          ref={heading}
          tabIndex={-1}
        >
          Review the draft
        </h2>
        <DraftFindings
          blocks={props.blocks}
          gender={props.gender}
          onOpen={openFinding}
          placeRepair={{ ...placeRepair, onRestore: restore }}
          refusals={props.refusals}
          restoreLayout="full-width"
          refusalsHeading={coachingEnded ? "Problems in the draft" : undefined}
          warnings={props.warnings}
        />
      </PopoverContent>
    </Popover>
  );
}

export function DraftReview(props: DraftReviewProps) {
  if (props.refusals.length === 0 && props.warnings.length === 0) return null;

  return <DraftReviewCount {...props} />;
}
