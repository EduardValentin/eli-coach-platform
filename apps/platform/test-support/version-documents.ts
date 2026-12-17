import type {
  Block,
  ExerciseRow,
  ProgramContent,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

type VersionStatus = "draft" | "published" | "superseded";

export const CREATED_AT = new Date("2026-11-20T09:00:00.000Z");
export const FIRST_PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
export const SECOND_PUBLISHED_AT = new Date("2026-12-09T12:00:00.000Z");

const PUBLISHED_AT_OF_VERSION: Record<number, Date> = {
  1: FIRST_PUBLISHED_AT,
  2: SECOND_PUBLISHED_AT,
};

export function rowOf(
  exerciseId: string,
  substitutions: string[] = [],
): ExerciseRow {
  return {
    id: `row-${exerciseId}`,
    exerciseId,
    slot: "A",
    startSets: [],
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions,
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

export function contentOf(title: string, rows: ExerciseRow[]): ProgramContent {
  const block = {
    id: "block-1",
    originId: "block-1",
    type: "foundation",
    weeks: 4,
    calendar: {
      mon: { kind: "session", sessionId: "session-1" },
      tue: { kind: "rest" },
      wed: { kind: "rest" },
      thu: { kind: "rest" },
      fri: { kind: "rest" },
      sat: { kind: "rest" },
      sun: { kind: "rest" },
    },
    sessions: [
      {
        id: "session-1",
        originId: "session-1",
        name: "Full body",
        warmUp: { items: [] },
        coolDown: { enabled: false, items: [] },
        rows,
      },
    ],
    cardioSessions: [],
  } as unknown as Block;

  return {
    header: { title, focus: "", personalNote: "" },
    plan: { blocks: [block] },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

export function snapshotOf(
  number: number,
  status: VersionStatus,
  content: ProgramContent,
) {
  return {
    number,
    status,
    content,
    guideTexts: {},
    changeNote: "",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    publishedAt: status === "draft" ? null : PUBLISHED_AT_OF_VERSION[number],
  };
}
