import type pg from "pg";

const ARCHIVE_FOOD_NAMED = `
  update app.foods set archived_at = now(), updated_at = now()
  where name = $1 and archived_at is null
`;

const ID_OF_FOOD_NAMED = `
  select id from app.foods where name = $1 and archived_at is null
`;

export class FoodRecords {
  constructor(private readonly pool: pg.Pool) {}

  async idOf(name: string): Promise<string> {
    const { rows } = await this.pool.query<{ id: string }>(ID_OF_FOOD_NAMED, [
      name,
    ]);
    const [food, ...others] = rows;

    if (!food || others.length > 0) {
      throw new Error(`${rows.length} foods are named ${name}.`);
    }

    return food.id;
  }

  async archive(name: string): Promise<void> {
    const { rowCount } = await this.pool.query(ARCHIVE_FOOD_NAMED, [name]);

    if (rowCount !== 1) {
      throw new Error(`Archiving ${name} touched ${rowCount ?? 0} foods.`);
    }
  }
}
