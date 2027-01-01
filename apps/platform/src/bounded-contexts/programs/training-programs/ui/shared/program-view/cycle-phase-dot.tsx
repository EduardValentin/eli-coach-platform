import { cn } from "~/shared/design-system/lib";

import type { CyclePhase } from "~/bounded-contexts/programs/training-programs/public/program-editing";

const PHASE_FILL_CLASS: Record<CyclePhase, string> = {
  menstrual: "bg-cycle-menstrual",
  follicular: "bg-cycle-follicular",
  ovulatory: "bg-cycle-ovulatory",
  luteal: "bg-cycle-luteal",
};

export function CyclePhaseDot({ phase }: { phase: CyclePhase }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-2.5 shrink-0 rounded-full", PHASE_FILL_CLASS[phase])}
    />
  );
}
