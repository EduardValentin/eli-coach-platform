import type pg from "pg";

const INSERT_ACCOUNT =
  "INSERT INTO app.accounts (id, auth_subject_id, role) VALUES (gen_random_uuid(), $1, $2)";

export async function insertAccount(
  pool: pg.Pool,
  authSubjectId: string,
  role: "COACH" | "CLIENT",
): Promise<void> {
  await pool.query(INSERT_ACCOUNT, [authSubjectId, role]);
}
