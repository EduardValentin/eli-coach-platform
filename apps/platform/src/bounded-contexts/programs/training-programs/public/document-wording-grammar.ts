/** English counts one thing in the singular and every other count, zero included, in the plural. */
export function countedInEnglish(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** How a language names one week, and several weeks given as their numbers and ranges; grouping the weeks into runs is the same in every language. */
export type WeekNames = {
  one: (week: number) => string;
  many: (weeks: string) => string;
};

type WeekRun = { start: number; end: number };

function runsOf(weeks: readonly number[]): WeekRun[] {
  const runs: WeekRun[] = [];
  for (const week of weeks) {
    const last = runs.at(-1);
    if (last && last.end === week - 1) last.end = week;
    else runs.push({ start: week, end: week });
  }

  return runs;
}

function runText({ start, end }: WeekRun): string {
  return start === end ? String(start) : `${start}–${end}`;
}

export function weekSpanIn(
  names: WeekNames,
  startWeek: number,
  endWeek: number,
): string {
  return startWeek === endWeek
    ? names.one(startWeek)
    : names.many(runText({ start: startWeek, end: endWeek }));
}

/** Neighbouring weeks read as one range, "Weeks 2, 4–6"; weeks that make one run read as a span. */
export function weekListIn(names: WeekNames, weeks: readonly number[]): string {
  const runs = runsOf(weeks);
  if (runs.length === 1) return weekSpanIn(names, runs[0].start, runs[0].end);

  return names.many(runs.map(runText).join(", "));
}
