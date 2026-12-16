import type { LibraryExercise } from "./library-exercise";
import type { PublishedPlan } from "./program";
import type { ProgramContent } from "./program-content";
import type { ClientLevel, ProgramLanguage, Weekday } from "./vocabulary";

export type VersionDocument = {
  plan: PublishedPlan;
  content: ProgramContent;
  level: ClientLevel;
  language: ProgramLanguage;
  libraryExercises: LibraryExercise[];
  checkInWeekday: Weekday | null;
  now: Date;
};
