import { TriangleAlert } from "lucide-react";

import type {
  CyclePhase,
  TargetWarning,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

const PHASE_LIST = new Intl.ListFormat("en-GB", { type: "conjunction" });

function phasesText(phases: readonly CyclePhase[]): string {
  const noun = phases.length === 1 ? "phase" : "phases";

  return `${PHASE_LIST.format(phases)} ${noun}`;
}

export function targetWarningText(
  warning: TargetWarning,
  firstName: string,
): string {
  switch (warning.code) {
    case "chronic-condition":
      return "Chronic condition reported at onboarding.";
    case "chronic-medication":
      return "Chronic medication reported at onboarding.";
    case "pregnant":
      return "Pregnancy reported at onboarding.";
    case "postpartum":
      return "Postpartum period reported at onboarding.";
    case "breastfeeding":
      return "Breastfeeding reported at onboarding.";
    case "under-18":
      return `${firstName} is under 18.`;
    case "below-resting-rate":
      return `Daily calories are ${formatCalories(warning.kcal)} kcal below the resting rate.`;
    case "phases-below-resting-rate":
      return `Calories in the ${phasesText(warning.phases)} are below the resting rate.`;
  }
}

type TargetWarningListProps = {
  warnings: readonly TargetWarning[];
  firstName: string;
};

export function TargetWarningList({
  warnings,
  firstName,
}: TargetWarningListProps) {
  if (warnings.length === 0) return null;

  return (
    <ul
      aria-label="Warnings"
      className="mt-4 grid gap-3 rounded-control bg-surface-brand-soft p-4"
    >
      {warnings.map((warning) => (
        <li
          className="flex items-start gap-2 text-sm text-feedback-warning"
          key={warning.code}
        >
          <TriangleAlert
            aria-hidden="true"
            className="mt-0.5 shrink-0"
            size={16}
          />
          {targetWarningText(warning, firstName)}
        </li>
      ))}
    </ul>
  );
}
