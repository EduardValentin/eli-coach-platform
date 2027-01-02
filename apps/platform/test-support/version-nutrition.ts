import type { VersionNutrition } from "~/bounded-contexts/programs/training-programs/public/program-editing";

/** The reading of a version whose only nutrition is its notes. */
export function notesOnlyNutrition(notes: string): VersionNutrition {
  return {
    targets: null,
    phaseCalorieChanges: {
      menstrual: 0,
      follicular: 0,
      ovulatory: 0,
      luteal: 0,
    },
    cycle: null,
    mealWeek: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    phaseExtras: { menstrual: [], follicular: [], ovulatory: [], luteal: [] },
    notes,
  };
}
