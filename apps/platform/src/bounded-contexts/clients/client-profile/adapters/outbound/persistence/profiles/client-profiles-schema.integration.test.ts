import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";

const suite = new ApiIntegrationTestSuite();

const CALL_ID = "0b3a7f6e-6c2c-4a1e-9f47-2d0c1f6f9a01";
const CLIENT_ID = "8f9a2c41-3b7e-4d55-9c1a-6e2f0b7d4c02";

const insertCallSql = `
  with reservation as (
    insert into app.coach_time_reservations (starts_at, ends_at)
    values ('2026-09-01T08:00:00Z', '2026-09-01T09:00:00Z')
    returning id
  )
  insert into app.assessment_calls
    (id, first_name, last_name, visitor_email, visitor_notes, date_of_birth, gender, primary_goal, country, phone, starts_at, visitor_time_zone, coach_time_zone, booked_at, reservation_id)
  select
    $1, 'Ana', 'Regular', 'ana@example.com', null, '1994-03-14', 'female', 'build_strength', 'RO', null, '2026-09-01T08:00:00Z', 'Europe/Bucharest', 'Europe/Bucharest', '2026-08-25T08:00:00Z', id
  from reservation
`;

const insertClientSql = `
  insert into app.clients
    (id, assessment_call_id, first_name, last_name, email, date_of_birth, gender, primary_goal, country, phone, created_at, booking_time_zone)
  values
    ($1, $2, 'Ana', 'Regular', 'ana@example.com', '1994-03-14', 'female', 'build_strength', 'RO', null, '2026-09-01T09:00:00Z', 'Europe/Bucharest')
`;

const insertProfileSql = `
  insert into app.client_profiles (client_id, created_at, updated_at)
  values ($1, '2026-09-01T09:00:00Z', '2026-09-01T09:00:00Z')
`;

const updateAllergensSql = `
  update app.client_profiles
  set allergens = $2, allergens_in_own_words = $3
  where client_id = $1
`;

const selectAllergensSql = `
  select allergens, allergens_in_own_words as "allergensInOwnWords"
  from app.client_profiles
  where client_id = $1
`;

type RecordedAllergens = {
  allergens: string[] | null;
  allergensInOwnWords: string[] | null;
};

const NOT_RECORDED: RecordedAllergens = {
  allergens: null,
  allergensInOwnWords: null,
};

describe("client profiles schema", () => {
  beforeAll(async () => {
    await suite.start();
  });

  afterEach(async () => {
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
  });

  it("holds allergens of the list beside the client's own words", async () => {
    // arrange
    await insertClientWithProfile();

    // act
    await recordAllergens("{milk}", "{kiwi}");

    // assert
    expect(await recordedAllergens()).toEqual({
      allergens: ["milk"],
      allergensInOwnWords: ["kiwi"],
    });
  });

  it.each([
    [
      "an allergen outside the list",
      "{milk,kiwi}",
      "{}",
      /client_profiles_allergens_check/,
    ],
    [
      "allergens without the client's own words",
      "{milk}",
      null,
      /client_profiles_allergens_recorded_check/,
    ],
    [
      "the client's own words without allergens",
      null,
      "{kiwi}",
      /client_profiles_allergens_recorded_check/,
    ],
  ])("refuses %s", async (_case, allergens, ownWords, constraint) => {
    // arrange
    await insertClientWithProfile();

    // act
    const recording = recordAllergens(allergens, ownWords);

    // assert
    await expect(recording).rejects.toThrow(constraint);
    expect(await recordedAllergens()).toEqual(NOT_RECORDED);
  });
});

async function insertClientWithProfile(): Promise<void> {
  await suite.postgres.executeSql({ sql: insertCallSql, values: [CALL_ID] });
  await suite.postgres.executeSql({
    sql: insertClientSql,
    values: [CLIENT_ID, CALL_ID],
  });
  await suite.postgres.executeSql({
    sql: insertProfileSql,
    values: [CLIENT_ID],
  });
}

function recordAllergens(
  allergens: string | null,
  ownWords: string | null,
): Promise<unknown> {
  return suite.postgres.executeSql({
    sql: updateAllergensSql,
    values: [CLIENT_ID, allergens, ownWords],
  });
}

async function recordedAllergens(): Promise<RecordedAllergens | undefined> {
  const [profile] = await suite.postgres.queryRows<RecordedAllergens>({
    sql: selectAllergensSql,
    values: [CLIENT_ID],
  });

  return profile;
}
