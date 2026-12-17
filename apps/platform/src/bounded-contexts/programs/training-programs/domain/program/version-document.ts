import type { LibraryExercise } from "./library-exercise";
import type { PublishedPlan } from "./program";
import type { ProgramContent } from "./program-content";
import type { GuideTexts } from "./program-texts";
import type { ClientLevel, ProgramLanguage, Weekday } from "./vocabulary";

export type VersionDocument = {
  plan: PublishedPlan;
  content: ProgramContent;
  guideTexts: GuideTexts;
  changeNote: string;
  level: ClientLevel;
  language: ProgramLanguage;
  libraryExercises: LibraryExercise[];
  checkInWeekday: Weekday | null;
};
