import { randomUUID } from "node:crypto";

import { LibraryEquipment } from "~/bounded-contexts/programs/training-programs/domain/program/library-equipment";
import {
  BlockEditing,
  SessionEditing,
  type Block,
  type LibraryExercise,
  type ProgramContent,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { ExerciseFields } from "./exercise-requests";
import {
  PREFILLED_PROGRAM_SETUP,
  type ProgramRequests,
} from "./program-requests";
import type { ProgramRecords } from "./program-records";
import {
  FIRST_BLOCK_SESSIONS,
  SESSION_LIBRARY,
  WARM_UP_LIBRARY,
} from "./session-library";
import type { WallClock } from "./wall-clock";

export type PublishedSeed = { publishingFrom: number; publishedBy: number };

const MAIN_LIFT_SLOT = "A";
const HELD_RULE =
  "Same weight every week while you learn the lift; add 2.5 kg once all your sets move cleanly at the RIR shown.";
const CARDIO_DAYS = ["tue", "thu"] as const;

function firstBlockOf(content: ProgramContent): Block {
  const [block] = content.plan.blocks;

  if (!block) {
    throw new Error("The draft has no block.");
  }

  return block;
}

function withFirstBlock(content: ProgramContent, block: Block): ProgramContent {
  return {
    ...content,
    plan: { blocks: [block, ...content.plan.blocks.slice(1)] },
  };
}

function sessionEditingFor(
  block: Block,
  library: readonly LibraryExercise[],
): SessionEditing {
  return new SessionEditing({
    newId: randomUUID,
    blockType: block.type,
    libraryExercises: library,
    libraryEquipment: LibraryEquipment.coveredBy(
      PREFILLED_PROGRAM_SETUP.equipment,
    ),
  });
}

function mainLiftNamed(
  name: string,
  library: readonly LibraryExercise[],
): LibraryExercise {
  const exercise = library.find((candidate) => candidate.name === name);

  if (!exercise) {
    throw new Error(`The library has no exercise named "${name}".`);
  }

  return exercise;
}

export function withFirstBlockFilled(
  content: ProgramContent,
  library: readonly LibraryExercise[],
): ProgramContent {
  const block = firstBlockOf(content);
  const editing = sessionEditingFor(block, library);
  const sessions = FIRST_BLOCK_SESSIONS.reduce(
    (current, { name, mainLift }) => {
      const session = current.find((candidate) => candidate.name === name);
      const exercise = mainLiftNamed(mainLift, library);

      if (!session) {
        throw new Error(`The draft has no session named "${name}".`);
      }

      return current.map((candidate) =>
        candidate === session
          ? editing.add(session, exercise, { slot: MAIN_LIFT_SLOT })
          : candidate,
      );
    },
    block.sessions,
  );

  return withFirstBlock(content, { ...block, sessions });
}

function withEverySessionFilled(
  block: Block,
  library: readonly LibraryExercise[],
): Block {
  const editing = sessionEditingFor(block, library);
  const sessions = block.sessions.map((session, index) => {
    const { mainLift } =
      FIRST_BLOCK_SESSIONS[index % FIRST_BLOCK_SESSIONS.length];

    return editing.add(session, mainLiftNamed(mainLift, library), {
      slot: MAIN_LIFT_SLOT,
    });
  });

  return { ...block, sessions };
}

function withEveryCardioDayRested(block: Block): Block {
  const editing = new BlockEditing({ newId: randomUUID });
  const cardioDays = (
    Object.keys(block.calendar) as (keyof Block["calendar"])[]
  ).filter((day) => block.calendar[day].kind === "cardio");

  return cardioDays.reduce(
    (current, day) => editing.blockWithDay(current, day, { kind: "rest" }),
    block,
  );
}

/** Each block's sessions take the first block's main lifts by their place. */
export function withEveryBlockFilled(
  content: ProgramContent,
  library: readonly LibraryExercise[],
): ProgramContent {
  return {
    ...content,
    plan: {
      blocks: content.plan.blocks.map((block) =>
        withEveryCardioDayRested(withEverySessionFilled(block, library)),
      ),
    },
  };
}

/** The session's rows keep one custom rule, so its weeks print the same sets. */
export function withSessionHeld(
  content: ProgramContent,
  sessionName: string,
): ProgramContent {
  const block = firstBlockOf(content);

  if (!block.sessions.some(({ name }) => name === sessionName)) {
    throw new Error(`The draft has no session named "${sessionName}".`);
  }

  return withFirstBlock(content, {
    ...block,
    sessions: block.sessions.map((session) =>
      session.name === sessionName
        ? {
            ...session,
            rows: session.rows.map((row) => ({
              ...row,
              progression: { kind: "custom", text: HELD_RULE },
            })),
          }
        : session,
    ),
  });
}

export function withCardioDaysRested(content: ProgramContent): ProgramContent {
  const editing = new BlockEditing({ newId: randomUUID });
  const block = CARDIO_DAYS.reduce(
    (current, day) => editing.blockWithDay(current, day, { kind: "rest" }),
    firstBlockOf(content),
  );

  return withFirstBlock(content, block);
}

export function withWarmUpOnEverySession(
  content: ProgramContent,
  library: readonly LibraryExercise[],
): ProgramContent {
  const [{ name }] = WARM_UP_LIBRARY;
  const exercise = mainLiftNamed(name, library);
  const block = firstBlockOf(content);

  return withFirstBlock(content, {
    ...block,
    sessions: block.sessions.map((session) => ({
      ...session,
      warmUp: {
        items: [
          { id: randomUUID(), exerciseId: exercise.id, sets: 1, seconds: 30 },
        ],
      },
    })),
  });
}

function libraryExerciseOf(
  fields: ExerciseFields,
  id: string,
): LibraryExercise {
  return {
    id,
    name: fields.name,
    type: fields.type,
    unit: fields.unit,
    perSide: fields.perSide,
    pattern: fields.pattern,
    role: fields.role,
    primaryMuscles: [...fields.primaryMuscles],
    secondaryMuscles: [...fields.secondaryMuscles],
    equipment: [...fields.equipment],
    tags: [...fields.tags],
    cues: fields.cues,
    videoPath: null,
    archived: false,
  } as LibraryExercise;
}

type DraftFill = (
  content: ProgramContent,
  library: readonly LibraryExercise[],
) => ProgramContent;

type SeedOptions = {
  requests: ProgramRequests;
  records: ProgramRecords;
  wallClock: WallClock;
};

export class ProgramSeed {
  constructor(private readonly options: SeedOptions) {}

  async filledDraftFor(clientId: string): Promise<void> {
    await this.savedDraftFrom(clientId, (content, library) =>
      withFirstBlockFilled(content, library),
    );
  }

  // A draft with nothing left to refuse publishing, its texts as a new program has them.
  async readyDraftFor(clientId: string): Promise<void> {
    await this.savedDraftFrom(clientId, (content, library) =>
      withWarmUpOnEverySession(
        withCardioDaysRested(withFirstBlockFilled(content, library)),
        library,
      ),
    );
  }

  async publishedFor(clientId: string): Promise<PublishedSeed> {
    return this.publishedWith(clientId, (content, library) =>
      withCardioDaysRested(withFirstBlockFilled(content, library)),
    );
  }

  // As publishedFor, with the session's weeks holding the same sets, so a
  // later week's day reads as the same sets as an earlier one.
  async publishedWithSessionHeldFor(
    clientId: string,
    sessionName: string,
  ): Promise<PublishedSeed> {
    return this.publishedWith(clientId, (content, library) =>
      withSessionHeld(
        withCardioDaysRested(withFirstBlockFilled(content, library)),
        sessionName,
      ),
    );
  }

  // As publishedFor, with every block written, so the plan can be read and
  // started again from any of its blocks once the server clock moves on.
  async everyBlockPublishedFor(clientId: string): Promise<PublishedSeed> {
    return this.publishedWith(clientId, withEveryBlockFilled);
  }

  private async publishedWith(
    clientId: string,
    fill: DraftFill,
  ): Promise<PublishedSeed> {
    const { requests, wallClock } = this.options;
    const updatedAt = await this.savedDraftFrom(clientId, fill);
    const publishingFrom = wallClock.read().getTime();

    await requests.publishAccepted(clientId, {
      updatedAt,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });

    return { publishingFrom, publishedBy: wallClock.read().getTime() };
  }

  private async savedDraftFrom(
    clientId: string,
    fill: DraftFill,
  ): Promise<string> {
    const { requests, records } = this.options;
    const fields = [...SESSION_LIBRARY, ...WARM_UP_LIBRARY];
    const ids = await records.exerciseIdsByName(fields.map(({ name }) => name));

    await requests.startAccepted(clientId, PREFILLED_PROGRAM_SETUP);
    const draft = await records.draftOf(clientId);
    const library = fields.map((exercise) => {
      const id = ids.get(exercise.name);

      if (!id) {
        throw new Error(
          `The library has no exercise named "${exercise.name}".`,
        );
      }

      return libraryExerciseOf(exercise, id);
    });

    return requests.saveDraftAccepted(clientId, {
      content: fill(draft.content, library),
      guideTexts: draft.guideTexts,
      changeNote: draft.changeNote,
      level: PREFILLED_PROGRAM_SETUP.level,
      language: PREFILLED_PROGRAM_SETUP.language,
      updatedAt: draft.updatedAt,
    });
  }
}
