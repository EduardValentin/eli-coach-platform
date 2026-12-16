import type { CardioIntensity } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { EffortPill, type EffortTone } from "./effort-pill";

type IntensityWording = { word: string; talkTest: string; tone: EffortTone };

/** How each cardio intensity reads, on the same effort scale as RIR. */
export const CARDIO_INTENSITY_WORDING: Record<
  CardioIntensity,
  IntensityWording
> = {
  easy: { word: "Easy", talkTest: "You can hold a conversation.", tone: "low" },
  moderate: {
    word: "Moderate",
    talkTest: "You can talk, but not sing.",
    tone: "mid",
  },
  hard: { word: "Hard", talkTest: "Only a few words at a time.", tone: "high" },
};

type IntensitySize = "viewer" | "document";

const PILL_SIZE = { viewer: "word", document: "document" } as const;

type IntensityValueProps = {
  intensity: CardioIntensity;
  size?: IntensitySize;
};

export function IntensityValue({
  intensity,
  size = "viewer",
}: IntensityValueProps) {
  const { word, tone } = CARDIO_INTENSITY_WORDING[intensity];

  return (
    <EffortPill size={PILL_SIZE[size]} tone={tone}>
      {word}
    </EffortPill>
  );
}
