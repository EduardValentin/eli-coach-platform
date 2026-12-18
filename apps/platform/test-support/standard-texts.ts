import {
  guideText,
  type GuideTextKey,
  type ProgramLanguage,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

export function standardGuideLines(
  key: GuideTextKey,
  language: ProgramLanguage,
): string[] {
  return guideText({ guideTexts: {}, language }, key)
    .split("\n")
    .map((line) => line.replaceAll("**", ""))
    .filter((line) => line.trim() !== "");
}
