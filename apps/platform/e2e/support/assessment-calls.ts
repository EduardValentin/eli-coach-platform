import type pg from "pg";

const FIND_LATEST_CALL_BY_EMAIL = `
  select id from app.assessment_calls
  where visitor_email = $1
  order by booked_at desc
  limit 1
`;
const MOVE_CALL_TWO_HOURS_INTO_THE_PAST = `
  update app.assessment_calls
  set starts_at = now() - interval '2 hours'
  where id = $1
`;
const MOVE_RESERVATION_TWO_HOURS_INTO_THE_PAST = `
  update app.coach_time_reservations reservation
  set starts_at = now() - interval '2 hours',
      ends_at = now() - interval '2 hours'
        + (reservation.ends_at - reservation.starts_at)
  from app.assessment_calls call
  where call.reservation_id = reservation.id and call.id = $1
`;

export async function findCallIdByEmail(
  pool: pg.Pool,
  email: string,
): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(FIND_LATEST_CALL_BY_EMAIL, [
    email,
  ]);
  const [call] = rows;

  if (!call) {
    throw new Error(`No assessment call is booked for ${email}.`);
  }

  return call.id;
}

export async function endCall(pool: pg.Pool, callId: string): Promise<void> {
  await pool.query(MOVE_CALL_TWO_HOURS_INTO_THE_PAST, [callId]);
  await pool.query(MOVE_RESERVATION_TWO_HOURS_INTO_THE_PAST, [callId]);
}
