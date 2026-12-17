import type { ProgramReading } from "./program-reading";
import type { PlacedTexts } from "./program-text-placement";
import type { WeekView } from "./week-view";

export type DayContext = {
  reading: Pick<
    ProgramReading,
    "language" | "guideTexts" | "exercisesById" | "content"
  >;
  week: Pick<WeekView, "weekOfPlan" | "calibration">;
  texts: PlacedTexts;
};
