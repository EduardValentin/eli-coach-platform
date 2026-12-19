import { expect, it } from "vitest";

import type { ProgramLanguage } from "~/bounded-contexts/programs/training-programs/domain/program";
import { stringLeavesOf, wordingLeavesOf } from "~test-support/wording-leaves";

import { documentWordingOf } from "./document-wording";
import type { DocumentWording } from "./document-wording-sheet";

/** One call's values; a value that names a date or a block is read from the sheet, so each language's example reads whole. */
type ExampleValues = (sheet: DocumentWording) => readonly unknown[];

function values(...given: readonly unknown[]): ExampleValues {
  return () => given;
}

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

const COUNTS = [values(1), values(2), values(20)];

const EXAMPLES: Record<string, readonly ExampleValues[]> = {
  "title.standardFor": [values("Ana")],
  "title.version": [values(2)],
  "cover.documentLabel": [values("Ana Pop")],
  "cover.fromCoach": [values("Eli")],
  "cover.published": [({ dates }) => [`4 ${dates.months[11]} 2026`]],
  "cover.noteFrom": [values("Eli")],
  "glance.blockWeeksLabel": [({ blocks }) => [blocks.names.foundation]],
  "glance.weekOfPlan": [values(3, 12)],
  "glance.checkInFormOn": [
    ({ dates }) => [
      `${dates.weekdayAbbreviations.mon} 14 ${dates.shortMonths[11]}`,
    ],
  ],
  "glance.checkInKeyOn": WEEKDAYS.map((weekday) => values(weekday)),
  "dates.spokenRange": [
    ({ dates }) => [
      `7 ${dates.shortMonths[11]}`,
      `13 ${dates.shortMonths[11]}`,
    ],
  ],
  "numbers.whole": [values(8000), values(12500), values(950)],
  "numbers.decimal": [values(42.5), values(40)],
  "blocks.weekOfBlockLong": [
    values({ blockType: "foundation", blockWeeks: 4, weekOfBlock: 2 }),
    values({ blockType: "deload", blockWeeks: 1, weekOfBlock: 1 }),
    values({ blockType: "foundation", blockWeeks: 1, weekOfBlock: 1 }),
  ],
  "blocks.weekOfBlockHeading": [
    values({ blockType: "foundation", blockWeeks: 4, weekOfBlock: 2 }),
    values({ blockType: "deload", blockWeeks: 1, weekOfBlock: 1 }),
    values({ blockType: "foundation", blockWeeks: 1, weekOfBlock: 1 }),
  ],
  "weeks.repeatPages": [values([2]), values([2, 3, 4]), values([2, 4, 5, 6])],
  "weeks.repeatSessions": [
    values([2]),
    values([2, 3, 4]),
    values([2, 4, 5, 6]),
  ],
  "weeks.aboutMinutes": [...COUNTS, values(45)],
  "checkIn.sendFormWithLog": [values([1]), values([2, 3])],
  "counted.reps": COUNTS,
  "counted.weeks": COUNTS,
  "strengthDay.tableLabel": [values("Upper body A")],
  "strengthDay.sameSetsAs": [
    ({ dates }) => [`${dates.weekdays.mon} 21 ${dates.months[11]}`],
  ],
  "sets.setNumber": [values(1)],
  "sets.warmUpSetNumber": [values(1)],
  "superset.line": [
    values(["C1", "C2"], "1:15"),
    values(["B1", "B2", "B3"], "1:30"),
  ],
  "cardio.segmentCaption": [
    values(1, "Rowing machine"),
    ({ cardio }) => [2, cardio.kinds.rounds],
  ],
  "cardio.roundsLine": [
    values(1, "6 min"),
    values(2, "12 min"),
    values(20, "40 min"),
  ],
};

const LANGUAGE_NAMES: Record<ProgramLanguage, string> = {
  en: "English",
  ro: "Romanian",
};

type WordingRow = { entry: string; texts: readonly string[] };

type WordingTable = {
  languages: readonly ProgramLanguage[];
  rows: readonly WordingRow[];
};

type WordingCall = (...given: readonly unknown[]) => unknown;

function callOf(sheet: DocumentWording, path: string): WordingCall {
  return new Map(wordingLeavesOf(sheet)).get(path) as WordingCall;
}

/** A string as it is; the parts of an entry that returns parts by name, each with its exact spaces. */
function textOf(result: unknown): string {
  if (typeof result === "string") return result;

  return Object.entries(result as Record<string, string>)
    .map(([part, text]) => `${part} "${text}"`)
    .join(" + ");
}

function callRows(
  sheets: readonly DocumentWording[],
  path: string,
): WordingRow[] {
  return (EXAMPLES[path] ?? []).map((example) => ({
    entry: `${path}(${example(sheets[0])
      .map((value) => JSON.stringify(value))
      .join(", ")})`,
    texts: sheets.map((sheet) =>
      textOf(callOf(sheet, path)(...example(sheet))),
    ),
  }));
}

function wordingRows(...sheets: readonly DocumentWording[]): WordingTable {
  const strings = sheets.map(stringLeavesOf);
  const rows = wordingLeavesOf(sheets[0]).flatMap(([path, value]) =>
    typeof value === "string"
      ? [
          {
            entry: path,
            texts: strings.map((leaves) => leaves.get(path) ?? ""),
          },
        ]
      : callRows(sheets, path),
  );

  return { languages: sheets.map((sheet) => sheet.language), rows };
}

function cellOf(text: string): string {
  return text.replaceAll("|", "\\|").replaceAll("\n", " ");
}

function groupOf(row: WordingRow): string {
  return row.entry.split(/[.(]/)[0];
}

function tableOf({ languages, rows }: WordingTable): string {
  const groups = [...new Set(rows.map(groupOf))];
  const head = `| entry | ${languages.map((language) => LANGUAGE_NAMES[language]).join(" | ")} |`;
  const rule = `|${" --- |".repeat(languages.length + 1)}`;
  const tables = groups.map((group) => {
    const lines = rows
      .filter((row) => groupOf(row) === group)
      .map((row) => `| ${[row.entry, ...row.texts].map(cellOf).join(" | ")} |`);

    return [`## ${group}`, "", head, rule, ...lines].join("\n");
  });

  return `${tables.join("\n\n")}\n`;
}

function entriesWithoutExample(sheet: DocumentWording): string[] {
  return wordingLeavesOf(sheet)
    .filter(([path, value]) => typeof value === "function" && !EXAMPLES[path])
    .map(([path]) => path);
}

it("holds the wording table: every entry in English and in Romanian", async () => {
  // arrange
  const rows = wordingRows(documentWordingOf("en"), documentWordingOf("ro"));

  // act
  const table = tableOf(rows);

  // assert
  await expect(table).toMatchFileSnapshot("./document-wording-table.md");
});

it("gives every entry that takes values an example", () => {
  // arrange
  const english = documentWordingOf("en");

  // act
  const missing = entriesWithoutExample(english);

  // assert
  expect(missing).toEqual([]);
});
