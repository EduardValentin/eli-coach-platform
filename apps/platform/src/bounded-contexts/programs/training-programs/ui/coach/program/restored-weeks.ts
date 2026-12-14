import { weekRuns } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";

function listText(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");

  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

export function restoredWeeksText(
  planWeeks: readonly number[],
  firstPlanWeek: number,
): string {
  if (planWeeks.length === 0) return "";
  const weeks = listText(weekRuns(planWeeks));
  const lead =
    planWeeks.length === 1 ? `Week ${weeks} is` : `Weeks ${weeks} are`;

  return `${lead} back to week ${firstPlanWeek}'s sets.`;
}

export function restoredExercisesText(count: number): string {
  if (count === 0) return "";
  if (count === 1)
    return "1 exercise has weeks back to the sets it starts from";

  return `${count} exercises have weeks back to the sets they start from`;
}
