import {
  isCausedByDatabaseError,
  type DatabaseClient,
} from "~/shared/database";
import { executorOf } from "~/shared/database/index.server";
import {
  Exercise,
  type ExerciseAddition,
  type ExerciseLibraryPort,
  type ExerciseProgramCounts,
  type ExerciseReference,
  type ExerciseRemoval,
  type ExerciseReplacement,
  type ExerciseVideoSnapshot,
  type VersionExerciseUsage,
} from "~/bounded-contexts/programs/exercise-library/domain/exercise";
import { and, asc, countDistinct, eq, inArray, sql } from "drizzle-orm";

import {
  exerciseProgramUsagesTable,
  exercisesConstraints,
  exercisesTable,
} from "~/bounded-contexts/programs/exercise-library/adapters/outbound/persistence/schema.server";

type ExerciseRow = typeof exercisesTable.$inferSelect;

const UNIQUE_VIOLATION_CODE = "23505";

export class PostgresExerciseLibraryRepository implements ExerciseLibraryPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async list(ownerAccountId: string): Promise<Exercise[]> {
    const rows = await this.executor
      .select()
      .from(exercisesTable)
      .where(eq(exercisesTable.ownerAccountId, ownerAccountId))
      .orderBy(asc(sql`lower(${exercisesTable.name})`), asc(exercisesTable.id));

    return rows.map((row) => this.exerciseOf(row));
  }

  async find({
    ownerAccountId,
    exerciseId,
  }: ExerciseReference): Promise<Exercise | null> {
    const [row] = await this.executor
      .select()
      .from(exercisesTable)
      .where(
        and(
          eq(exercisesTable.id, exerciseId),
          eq(exercisesTable.ownerAccountId, ownerAccountId),
        ),
      )
      .limit(1);

    return row ? this.exerciseOf(row) : null;
  }

  async findById(exerciseId: string): Promise<Exercise | null> {
    const [row] = await this.executor
      .select()
      .from(exercisesTable)
      .where(eq(exercisesTable.id, exerciseId))
      .limit(1);

    return row ? this.exerciseOf(row) : null;
  }

  async listByIds(exerciseIds: readonly string[]): Promise<Exercise[]> {
    if (exerciseIds.length === 0) {
      return [];
    }

    const rows = await this.executor
      .select()
      .from(exercisesTable)
      .where(inArray(exercisesTable.id, [...exerciseIds]))
      .orderBy(asc(sql`lower(${exercisesTable.name})`), asc(exercisesTable.id));

    return rows.map((row) => this.exerciseOf(row));
  }

  async add(exercise: Exercise): Promise<ExerciseAddition> {
    try {
      await this.executor.insert(exercisesTable).values(this.rowOf(exercise));

      return "added";
    } catch (error) {
      return this.nameTakenOrRethrow(error);
    }
  }

  async replace(exercise: Exercise): Promise<ExerciseReplacement> {
    const {
      id,
      ownerAccountId,
      createdAt: _createdAt,
      ...columns
    } = this.rowOf(exercise);

    try {
      await this.executor
        .update(exercisesTable)
        .set(columns)
        .where(
          and(
            eq(exercisesTable.id, id),
            eq(exercisesTable.ownerAccountId, ownerAccountId),
          ),
        );

      return "replaced";
    } catch (error) {
      return this.nameTakenOrRethrow(error);
    }
  }

  async remove({
    ownerAccountId,
    exerciseId,
  }: ExerciseReference): Promise<ExerciseRemoval> {
    const removed = await this.executor
      .delete(exercisesTable)
      .where(
        and(
          eq(exercisesTable.id, exerciseId),
          eq(exercisesTable.ownerAccountId, ownerAccountId),
        ),
      )
      .returning({ id: exercisesTable.id });

    return removed.length > 0 ? "removed" : "missing";
  }

  async replaceVersionUsage({
    programId,
    versionNumber,
    exerciseIds,
  }: VersionExerciseUsage): Promise<void> {
    await this.executor
      .delete(exerciseProgramUsagesTable)
      .where(
        and(
          eq(exerciseProgramUsagesTable.programId, programId),
          eq(exerciseProgramUsagesTable.versionNumber, versionNumber),
        ),
      );

    if (exerciseIds.length === 0) {
      return;
    }

    await this.executor.insert(exerciseProgramUsagesTable).values(
      exerciseIds.map((exerciseId) => ({
        exerciseId,
        programId,
        versionNumber,
      })),
    );
  }

  async programCountsOf(
    ownerAccountId: string,
  ): Promise<ExerciseProgramCounts> {
    const rows = await this.executor
      .select({
        exerciseId: exerciseProgramUsagesTable.exerciseId,
        programCount: countDistinct(exerciseProgramUsagesTable.programId),
      })
      .from(exerciseProgramUsagesTable)
      .innerJoin(
        exercisesTable,
        eq(exercisesTable.id, exerciseProgramUsagesTable.exerciseId),
      )
      .where(eq(exercisesTable.ownerAccountId, ownerAccountId))
      .groupBy(exerciseProgramUsagesTable.exerciseId);

    return new Map(
      rows.map(({ exerciseId, programCount }) => [exerciseId, programCount]),
    );
  }

  private nameTakenOrRethrow(error: unknown): "name-taken" {
    const nameTaken = isCausedByDatabaseError(
      error,
      ({ code, constraint }) =>
        code === UNIQUE_VIOLATION_CODE &&
        constraint === exercisesConstraints.nameUnique,
    );

    if (!nameTaken) {
      throw error;
    }

    return "name-taken";
  }

  private rowOf(exercise: Exercise): ExerciseRow {
    const { cues, video, ...snapshot } = exercise.toSnapshot();

    return {
      ...snapshot,
      formCues: cues,
      videoId: video?.videoId ?? null,
      videoFormat: video?.format ?? null,
      videoSizeBytes: video?.sizeBytes ?? null,
    };
  }

  private exerciseOf({
    formCues,
    videoId,
    videoFormat,
    videoSizeBytes,
    ...row
  }: ExerciseRow): Exercise {
    return Exercise.reconstitute({
      ...row,
      cues: formCues,
      video: this.videoOf({ videoId, videoFormat, videoSizeBytes }),
    });
  }

  private videoOf(
    columns: Pick<ExerciseRow, "videoId" | "videoFormat" | "videoSizeBytes">,
  ): ExerciseVideoSnapshot | null {
    const { videoId, videoFormat, videoSizeBytes } = columns;

    if (videoId === null || videoFormat === null || videoSizeBytes === null) {
      return null;
    }

    return {
      videoId: videoId,
      format: videoFormat,
      sizeBytes: videoSizeBytes,
    };
  }
}
