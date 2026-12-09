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

export function withFirstBlockFilled(
  content: ProgramContent,
  library: readonly LibraryExercise[],
): ProgramContent {
  const block = firstBlockOf(content);
  const editing = new SessionEditing({
    newId: randomUUID,
    blockType: block.type,
    libraryExercises: library,
    libraryEquipment: LibraryEquipment.coveredBy(
      PREFILLED_PROGRAM_SETUP.equipment,
    ),
  });
  const sessions = FIRST_BLOCK_SESSIONS.reduce(
    (current, { name, mainLift }) => {
      const session = current.find((candidate) => candidate.name === name);
      const exercise = library.find((candidate) => candidate.name === mainLift);

      if (!session) {
        throw new Error(`The draft has no session named "${name}".`);
      }
      if (!exercise) {
        throw new Error(`The library has no exercise named "${mainLift}".`);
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

export function withCardioDaysRested(content: ProgramContent): ProgramContent {
  const editing = new BlockEditing({ newId: randomUUID });
  const block = CARDIO_DAYS.reduce(
    (current, day) => editing.blockWithDay(current, day, { kind: "rest" }),
    firstBlockOf(content),
  );

  return withFirstBlock(content, block);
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

  async publishedFor(clientId: string): Promise<PublishedSeed> {
    const { requests, wallClock } = this.options;
    const updatedAt = await this.savedDraftFrom(clientId, (content, library) =>
      withCardioDaysRested(withFirstBlockFilled(content, library)),
    );
    const publishingFrom = wallClock.read().getTime();

    await requests.publishAccepted(clientId, {
      updatedAt,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });

    return { publishingFrom, publishedBy: wallClock.read().getTime() };
  }

  private async savedDraftFrom(
    clientId: string,
    fill: (
      content: ProgramContent,
      library: readonly LibraryExercise[],
    ) => ProgramContent,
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
      level: PREFILLED_PROGRAM_SETUP.level,
      language: PREFILLED_PROGRAM_SETUP.language,
      updatedAt: draft.updatedAt,
    });
  }
}
