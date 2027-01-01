import { cn } from "~/shared/design-system/lib";
import { Button, InlineWarning } from "~/shared/design-system/primitives";
import { RotateCcw } from "lucide-react";

import { coachClientFoodAllergensPath } from "~/bounded-contexts/clients/public/paths";
import {
  NutritionWarnings,
  PublishWarnings,
  weekdayAbbreviation,
  type Block,
  type MealSlot,
  type NutritionWarning,
  type PublishWarning,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { counted } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import { FindingLinkRow, FindingRow, FindingSection } from "./finding-list";
import { nutritionWarningText } from "./nutrition-warning-text";
import { isPlaceRefusal } from "./place-refusals";
import {
  PublishRefusalList,
  type ClientGender,
  type ListedRefusal,
} from "./publish-refusal-list";

export type DraftWarning = PublishWarning | NutritionWarning;

export type FindingTarget =
  | { kind: "block"; blockId: string; sessionId?: string }
  | { kind: "meal"; slot: MealSlot }
  | { kind: "day"; day: Weekday }
  | {
      kind: "meal-item";
      slot: MealSlot;
      itemId: string;
      ingredientPosition: number | null;
    }
  | { kind: "client-allergens" };

/** Who the findings are about. */
export type FindingsClient = {
  clientId: string;
  firstName: string;
  gender: ClientGender;
};

type RestoreLayout = "full-width" | "content-from-sm";

export type ListedFindings = {
  refusals: readonly ListedRefusal[];
  warnings: readonly DraftWarning[];
};

type DraftFindingsProps = ListedFindings & {
  refusalsHeading?: string;
  blocks: readonly Block[];
  client: FindingsClient;
  restoreLayout: RestoreLayout;
  onOpen: (target: FindingTarget) => void;
  /** Puts back what the client has already trained. */
  onRestore: () => void;
};

export function worthALookText(warnings: readonly DraftWarning[]): string {
  return `${counted(warnings.length, "thing")} worth a look`;
}

function warningText(warning: DraftWarning, clientFirstName: string): string {
  switch (warning.code) {
    case "loading-weeks-without-deload":
      return `More than ${warning.limit} loading weeks without a Deload.`;
    case "strength-for-beginner":
      return "Strength for a client whose level is beginner.";
    case "large-muscle-on-one-day":
      return `${warning.muscleGroup} is trained on fewer than 2 days.`;
    case "hard-days-in-a-row": {
      const [first, second] = warning.days;

      return `Two hard days in a row without rest or easy cardio (${weekdayAbbreviation(first)} and ${weekdayAbbreviation(second)}).`;
    }
    case "hard-rounds-before-heavy-legs":
      return `HIIT the day before ${warning.sessionName}.`;
    case "too-many-hard-rounds":
      return `More than ${warning.limit} HIIT sessions a week.`;
    case "superset-same-muscle":
      return `${warning.sessionName} supersets two exercises on the same muscle.`;
    case "session-over-target":
      return `${warning.sessionName}, ${warning.minutes} min runs over the target.`;
    default:
      return nutritionWarningText(warning, clientFirstName);
  }
}

function warningKey(warning: DraftWarning): string {
  switch (warning.code) {
    case "empty-meals":
    case "day-off-target":
    case "allergen-in-food":
    case "unchecked-food":
    case "own-word-allergens":
    case "allergens-not-asked":
      return NutritionWarnings.identityOf(warning);
    default:
      return PublishWarnings.identityOf(warning);
  }
}

function findingTargetOf(warning: DraftWarning): FindingTarget | null {
  switch (warning.code) {
    case "empty-meals":
      return { kind: "meal", slot: warning.first };
    case "day-off-target":
      return { kind: "day", day: warning.day };
    case "allergen-in-food":
    case "unchecked-food": {
      const { slot, itemId, ingredientPosition } = warning;

      return { kind: "meal-item", slot, itemId, ingredientPosition };
    }
    case "own-word-allergens":
    case "allergens-not-asked":
      return { kind: "client-allergens" };
    default:
      if (!("blockId" in warning)) return null;

      return {
        kind: "block",
        blockId: warning.blockId,
        sessionId: "sessionId" in warning ? warning.sessionId : undefined,
      };
  }
}

type WarningRowProps = {
  warning: DraftWarning;
  client: FindingsClient;
  onOpen: (target: FindingTarget) => void;
};

function WarningRow({ warning, client, onOpen }: WarningRowProps) {
  const target = findingTargetOf(warning);
  const sentence = (
    <span className="min-w-0 flex-1">
      <InlineWarning>
        <span className="min-w-0 wrap-anywhere underline-offset-4 group-hover/finding:underline">
          {warningText(warning, client.firstName)}
        </span>
      </InlineWarning>
    </span>
  );

  if (target?.kind === "client-allergens") {
    return (
      <FindingLinkRow
        onOpen={() => onOpen(target)}
        to={coachClientFoodAllergensPath(client.clientId)}
      >
        {sentence}
      </FindingLinkRow>
    );
  }

  return (
    <FindingRow onOpen={target ? () => onOpen(target) : undefined}>
      {sentence}
    </FindingRow>
  );
}

function WorthALook({
  warnings,
  client,
  onOpen,
}: Pick<DraftFindingsProps, "warnings" | "client" | "onOpen">) {
  return (
    <FindingSection heading={worthALookText(warnings)}>
      {warnings.map((warning) => (
        <li key={warningKey(warning)}>
          <WarningRow client={client} onOpen={onOpen} warning={warning} />
        </li>
      ))}
    </FindingSection>
  );
}

function RestoreAction({
  firstName,
  layout,
  onRestore,
}: {
  firstName: string;
  layout: RestoreLayout;
  onRestore: () => void;
}) {
  return (
    <div className="mt-3 grid gap-1.5">
      <Button
        className={cn("w-full", { "sm:w-fit": layout === "content-from-sm" })}
        onClick={onRestore}
        size="sm"
        type="button"
        variant="outline"
      >
        <RotateCcw aria-hidden="true" />
        Restore started blocks
      </Button>
      <p className="text-xs text-text-secondary">{`Puts back what ${firstName} has already trained. Your other changes stay.`}</p>
    </div>
  );
}

/** Where the draft would move her, with the one way back; then what stands between the draft and publishing, then what is worth a look. */
export function DraftFindings({
  refusals,
  warnings,
  refusalsHeading,
  blocks,
  client,
  restoreLayout,
  onOpen,
  onRestore,
}: DraftFindingsProps) {
  const placeRefusals = refusals.filter(isPlaceRefusal);
  const otherRefusals = refusals.filter((refusal) => !isPlaceRefusal(refusal));
  const openBlock = (blockId: string) => onOpen({ kind: "block", blockId });

  return (
    <div className="grid gap-6">
      {placeRefusals.length > 0 && (
        <PublishRefusalList
          blocks={blocks}
          footer={
            <RestoreAction
              firstName={client.firstName}
              layout={restoreLayout}
              onRestore={onRestore}
            />
          }
          gender={client.gender}
          heading={`${client.firstName}’s place in the plan`}
          onOpenBlock={openBlock}
          refusals={placeRefusals}
        />
      )}
      {otherRefusals.length > 0 && (
        <PublishRefusalList
          blocks={blocks}
          gender={client.gender}
          heading={refusalsHeading}
          onOpenBlock={openBlock}
          refusals={otherRefusals}
        />
      )}
      {warnings.length > 0 && (
        <WorthALook client={client} onOpen={onOpen} warnings={warnings} />
      )}
    </div>
  );
}
