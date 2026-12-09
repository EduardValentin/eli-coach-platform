import type pg from "pg";

const INSERT_ACCOUNT =
  "INSERT INTO app.accounts (id, auth_subject_id, role) VALUES (gen_random_uuid(), $1, $2)";
const DELETE_ACCOUNT = "delete from app.accounts where auth_subject_id = $1";

export async function insertAccount(
  pool: pg.Pool,
  authSubjectId: string,
  role: "COACH" | "CLIENT",
): Promise<void> {
  await pool.query(INSERT_ACCOUNT, [authSubjectId, role]);
}

export async function deleteAccount(
  pool: pg.Pool,
  authSubjectId: string,
): Promise<number> {
  const { rowCount } = await pool.query(DELETE_ACCOUNT, [authSubjectId]);

  return rowCount ?? 0;
}
