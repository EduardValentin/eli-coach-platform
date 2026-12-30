import {
  isCausedByDatabaseError,
  type DatabaseClient,
  type DatabaseExecutor,
} from "~/shared/database";
import {
  executorOf,
  inSavepoint,
  withoutQueryParameters,
} from "~/shared/database/index.server";
import {
  Program,
  type DraftAddition,
  type DraftProgramRemoval,
  type DraftPublishOutcome,
  type DraftSaveOutcome,
  type ProgramAddition,
  type DraftWrite,
  type ProgramStorePort,
  type ProgramVersionSnapshot,
  type PublishedProgramOfClient,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  TransactionRollbackError,
} from "drizzle-orm";

import {
  guideTextsSchema,
  programContentSchema,
} from "~/bounded-contexts/programs/training-programs/public/program-content-schema";
import {
  programsConstraints,
  programsTable,
  programVersionsTable,
} from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/schema.server";

const UNIQUE_VIOLATION_CODE = "23505";

const VERSION_NUMBER_PER_PROGRAM = "program_versions_program_id_number_pk";

const DRAFT_EXISTS_CONSTRAINTS: readonly string[] = [
  programsConstraints.draftPerProgram,
  VERSION_NUMBER_PER_PROGRAM,
];

type ProgramVersionRow = typeof programVersionsTable.$inferSelect;

export class PostgresProgramStoreRepository implements ProgramStorePort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async findByClientId(clientId: string): Promise<Program | null> {
    const [program] = await this.executor
      .select()
      .from(programsTable)
      .where(eq(programsTable.clientId, clientId))
      .limit(1);

    if (!program) {
      return null;
    }

    const versions = await withoutQueryParameters(
      this.executor
        .select()
        .from(programVersionsTable)
        .where(eq(programVersionsTable.programId, program.id))
        .orderBy(asc(programVersionsTable.number)),
    );

    return Program.reconstitute({
      ...program,
      versions: versions.map((version) => this.versionOf(version)),
    });
  }

  async listPublished(): Promise<PublishedProgramOfClient[]> {
    const rows = await this.executor
      .select({
        clientId: programsTable.clientId,
        programId: programsTable.id,
        dayOne: programsTable.dayOne,
      })
      .from(programsTable)
      .innerJoin(
        programVersionsTable,
        eq(programVersionsTable.programId, programsTable.id),
      )
      .where(
        and(
          eq(programVersionsTable.status, "published"),
          isNotNull(programsTable.dayOne),
        ),
      );

    return rows.flatMap(({ dayOne, ...program }) =>
      dayOne ? [{ ...program, dayOne }] : [],
    );
  }

  async add(program: Program): Promise<ProgramAddition> {
    const { versions, ...row } = program.toSnapshot();

    try {
      await withoutQueryParameters(
        inSavepoint(this.executor, async (savepoint) => {
          await savepoint.insert(programsTable).values(row);

          if (versions.length > 0) {
            await savepoint
              .insert(programVersionsTable)
              .values(
                versions.map((version) => ({ programId: row.id, ...version })),
              );
          }
        }),
      );

      return "added";
    } catch (error) {
      return this.clientHasProgramOrRethrow(error);
    }
  }

  async addDraft(program: Program): Promise<DraftAddition> {
    const { id, updatedAt, versions } = program.toSnapshot();
    const draft = versions.find((version) => version.status === "draft");

    if (!draft) {
      throw new Error("A program without a draft has no draft to add.");
    }

    try {
      await withoutQueryParameters(
        inSavepoint(this.executor, async (savepoint) => {
          await savepoint
            .insert(programVersionsTable)
            .values({ programId: id, ...draft });
          await savepoint
            .update(programsTable)
            .set({ updatedAt })
            .where(eq(programsTable.id, id));
        }),
      );

      return "added";
    } catch (error) {
      return this.draftExistsOrRethrow(error);
    }
  }

  async saveDraft({
    program,
    expectedUpdatedAt,
  }: DraftWrite): Promise<DraftSaveOutcome> {
    const draft = program.draft();

    if (!draft) {
      throw new Error("A program without a draft has no draft to save.");
    }

    const { id, level, language, updatedAt } = program.toSnapshot();
    const savedVersions = await withoutQueryParameters(
      this.executor
        .update(programVersionsTable)
        .set({
          content: draft.content,
          guideTexts: draft.guideTexts,
          changeNote: draft.changeNote,
          updatedAt: draft.updatedAt,
        })
        .where(
          and(
            eq(programVersionsTable.programId, id),
            eq(programVersionsTable.number, draft.versionNumber),
            eq(programVersionsTable.status, "draft"),
            eq(programVersionsTable.updatedAt, expectedUpdatedAt),
          ),
        )
        .returning({ number: programVersionsTable.number }),
    );

    if (savedVersions.length === 0) {
      return "changed-elsewhere";
    }

    await this.executor
      .update(programsTable)
      .set({ level, language, updatedAt })
      .where(eq(programsTable.id, id));

    return "saved";
  }

  async publishDraft({
    program,
    expectedUpdatedAt,
  }: DraftWrite): Promise<DraftPublishOutcome> {
    const { id, dayOne, updatedAt, versions } = program.toSnapshot();
    const published = versions.find(
      (version) => version.status === "published",
    );

    if (!published) {
      throw new Error(
        "A program without a published version has none to write.",
      );
    }

    const supersededNumbers = versions
      .filter((version) => version.status === "superseded")
      .map((version) => version.number);

    try {
      await withoutQueryParameters(
        inSavepoint(this.executor, async (savepoint) => {
          await this.supersedeVersions(savepoint, id, supersededNumbers);
          const publishedVersions = await savepoint
            .update(programVersionsTable)
            .set({
              status: published.status,
              content: published.content,
              publishedAt: published.publishedAt,
              updatedAt: published.updatedAt,
            })
            .where(
              and(
                eq(programVersionsTable.programId, id),
                eq(programVersionsTable.number, published.number),
                eq(programVersionsTable.status, "draft"),
                eq(programVersionsTable.updatedAt, expectedUpdatedAt),
              ),
            )
            .returning({ number: programVersionsTable.number });

          if (publishedVersions.length === 0) {
            return savepoint.rollback();
          }

          await savepoint
            .update(programsTable)
            .set({ dayOne, updatedAt })
            .where(eq(programsTable.id, id));
        }),
      );

      return "published";
    } catch (error) {
      return this.changedElsewhereOrRethrow(error);
    }
  }

  async removeDraft(program: Program): Promise<DraftProgramRemoval> {
    const draft = program
      .toSnapshot()
      .versions.find((version) => version.status === "draft");

    if (!draft) {
      return "not-a-draft";
    }

    const removedDrafts = await this.executor
      .delete(programVersionsTable)
      .where(
        and(
          eq(programVersionsTable.programId, program.id),
          eq(programVersionsTable.number, draft.number),
          eq(programVersionsTable.status, "draft"),
        ),
      )
      .returning({ number: programVersionsTable.number });

    if (removedDrafts.length === 0) {
      return "not-a-draft";
    }

    if (program.draftDiscard() === "whole-program") {
      await this.executor
        .delete(programsTable)
        .where(eq(programsTable.id, program.id));
    }

    return "removed";
  }

  private async supersedeVersions(
    savepoint: DatabaseExecutor,
    programId: string,
    numbers: number[],
  ): Promise<void> {
    if (numbers.length === 0) return;

    await savepoint
      .update(programVersionsTable)
      .set({ status: "superseded" })
      .where(
        and(
          eq(programVersionsTable.programId, programId),
          eq(programVersionsTable.status, "published"),
          inArray(programVersionsTable.number, numbers),
        ),
      );
  }

  private versionOf({
    programId: _programId,
    content,
    guideTexts,
    ...version
  }: ProgramVersionRow): ProgramVersionSnapshot {
    return {
      ...version,
      content: programContentSchema.parse(content),
      guideTexts: guideTextsSchema.parse(guideTexts),
    };
  }

  private clientHasProgramOrRethrow(error: unknown): "client-has-program" {
    if (
      !this.violatesUniqueness(error, [programsConstraints.programPerClient])
    ) {
      throw error;
    }

    return "client-has-program";
  }

  private draftExistsOrRethrow(error: unknown): "draft-exists" {
    if (!this.violatesUniqueness(error, DRAFT_EXISTS_CONSTRAINTS)) {
      throw error;
    }

    return "draft-exists";
  }

  private changedElsewhereOrRethrow(error: unknown): "changed-elsewhere" {
    if (!(error instanceof TransactionRollbackError)) {
      throw error;
    }

    return "changed-elsewhere";
  }

  private violatesUniqueness(
    error: unknown,
    constraints: readonly string[],
  ): boolean {
    return isCausedByDatabaseError(
      error,
      ({ code, constraint }) =>
        code === UNIQUE_VIOLATION_CODE &&
        constraint !== null &&
        constraints.includes(constraint),
    );
  }
}
