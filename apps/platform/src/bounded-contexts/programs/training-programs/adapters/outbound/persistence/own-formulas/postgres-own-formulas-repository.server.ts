import {
  isCausedByDatabaseError,
  type DatabaseClient,
} from "~/shared/database";
import { executorOf } from "~/shared/database/index.server";
import {
  OwnFormula,
  type OwnFormulaAddition,
  type OwnFormulaReference,
  type OwnFormulaRemoval,
  type OwnFormulaReplacement,
  type OwnFormulasPort,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import { and, asc, eq, sql } from "drizzle-orm";

import {
  ownFormulasConstraints,
  ownFormulasTable,
} from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/schema.server";

const UNIQUE_VIOLATION_CODE = "23505";

export class PostgresOwnFormulasRepository implements OwnFormulasPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async list(ownerAccountId: string): Promise<OwnFormula[]> {
    const rows = await this.executor
      .select()
      .from(ownFormulasTable)
      .where(eq(ownFormulasTable.ownerAccountId, ownerAccountId))
      .orderBy(asc(sql`lower(${ownFormulasTable.name})`));

    return rows.map((row) => OwnFormula.reconstitute(row));
  }

  async add(formula: OwnFormula): Promise<OwnFormulaAddition> {
    try {
      await this.executor.insert(ownFormulasTable).values(formula.toSnapshot());

      return "added";
    } catch (error) {
      return this.nameTakenOrRethrow(error);
    }
  }

  async replace(formula: OwnFormula): Promise<OwnFormulaReplacement> {
    const {
      id,
      ownerAccountId,
      createdAt: _createdAt,
      ...changes
    } = formula.toSnapshot();

    try {
      const updated = await this.executor
        .update(ownFormulasTable)
        .set(changes)
        .where(this.isOwned({ ownerAccountId, formulaId: id }))
        .returning({ id: ownFormulasTable.id });

      return updated.length === 0 ? "missing" : "replaced";
    } catch (error) {
      return this.nameTakenOrRethrow(error);
    }
  }

  async remove(reference: OwnFormulaReference): Promise<OwnFormulaRemoval> {
    const removed = await this.executor
      .delete(ownFormulasTable)
      .where(this.isOwned(reference))
      .returning({ id: ownFormulasTable.id });

    return removed.length === 0 ? "missing" : "removed";
  }

  private isOwned({ ownerAccountId, formulaId }: OwnFormulaReference) {
    return and(
      eq(ownFormulasTable.id, formulaId),
      eq(ownFormulasTable.ownerAccountId, ownerAccountId),
    );
  }

  private nameTakenOrRethrow(error: unknown): "name-taken" {
    const nameTaken = isCausedByDatabaseError(
      error,
      ({ code, constraint }) =>
        code === UNIQUE_VIOLATION_CODE &&
        constraint === ownFormulasConstraints.nameUnique,
    );

    if (!nameTaken) {
      throw error;
    }

    return "name-taken";
  }
}
