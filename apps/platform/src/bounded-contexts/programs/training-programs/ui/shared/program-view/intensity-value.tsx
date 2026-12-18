import type { CardioIntensity } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";

import { useDocumentWording } from "./document-wording";
import { EffortPill, type EffortTone } from "./effort-pill";

/** How each cardio intensity reads, on the same effort scale as RIR. */
export const CARDIO_INTENSITY_WORDING =
  ENGLISH_DOCUMENT_WORDING.cardio.intensities;

const INTENSITY_TONE: Record<CardioIntensity, EffortTone> = {
  easy: "low",
  moderate: "mid",
  hard: "high",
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
  const { cardio } = useDocumentWording();

  return (
    <EffortPill size={PILL_SIZE[size]} tone={INTENSITY_TONE[intensity]}>
      {cardio.intensities[intensity].word}
    </EffortPill>
  );
}
