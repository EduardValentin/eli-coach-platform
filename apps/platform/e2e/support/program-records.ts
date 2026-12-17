import type pg from "pg";

import type { ProgramContent } from "~/bounded-contexts/programs/training-programs/public/program-editing";

const SELECT_DRAFT = `
  select version.content, version.guide_texts as "guideTexts",
    version.change_note as "changeNote", version.updated_at as "updatedAt"
  from app.program_versions version
  join app.programs program on program.id = version.program_id
  where program.client_id = $1 and version.status = 'draft'
`;
const SELECT_EXERCISE_IDS = `
  select id, name from app.exercises where name = any($1)
`;

type StoredDraft = {
  content: ProgramContent;
  guideTexts: Record<string, string>;
  changeNote: string;
  updatedAt: string;
};

export class ProgramRecords {
  constructor(private readonly pool: pg.Pool) {}

  async draftOf(clientId: string): Promise<StoredDraft> {
    const { rows } = await this.pool.query<
      Omit<StoredDraft, "updatedAt"> & { updatedAt: Date }
    >(SELECT_DRAFT, [clientId]);
    const [draft] = rows;

    if (!draft) {
      throw new Error(`Client ${clientId} has no program draft.`);
    }

    return { ...draft, updatedAt: draft.updatedAt.toISOString() };
  }

  async exerciseIdsByName(
    names: readonly string[],
  ): Promise<ReadonlyMap<string, string>> {
    const { rows } = await this.pool.query<{ id: string; name: string }>(
      SELECT_EXERCISE_IDS,
      [names],
    );

    return new Map(rows.map(({ id, name }) => [name, id]));
  }
}
