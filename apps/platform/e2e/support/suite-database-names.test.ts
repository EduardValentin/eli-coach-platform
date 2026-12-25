import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildingDatabaseName,
  longestNameProblem,
  runDatabaseName,
  suiteDatabaseKindOf,
  templateDatabaseNameFor,
} from "./suite-database-names";

beforeEach(() => {
  vi.stubEnv("DATABASE_NAME", "eli_coach_platform");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("suite database names", () => {
  it("names a run's database after the run and the worker", () => {
    expect(runDatabaseName("mabc12xy", 2)).toBe(
      "eli_coach_platform_e2e_run_mabc12xy_2",
    );
  });

  it("names a half-built template after the run building it", () => {
    expect(buildingDatabaseName("mabc12xy")).toBe(
      "eli_coach_platform_e2e_building_mabc12xy",
    );
  });

  it("names a finished template after its fingerprint", () => {
    expect(templateDatabaseNameFor("0123456789ab")).toBe(
      "eli_coach_platform_e2e_template_0123456789ab",
    );
  });
});

describe("suiteDatabaseKindOf", () => {
  it.each([
    { name: "eli_coach_platform_e2e_run_mabc12xy_2", kind: "run" },
    { name: "eli_coach_platform_e2e_building_mabc12xy", kind: "building" },
    { name: "eli_coach_platform_e2e_template_0123456789ab", kind: "template" },
  ])("recognises $name", ({ name, kind }) => {
    expect(suiteDatabaseKindOf(name)).toBe(kind);
  });

  it.each([
    "eli_coach_platform",
    "eli_coach_platform_e2e_0",
    "eli_coach_platform_e2e_template",
    "eli_coach_platform_dev_e2e_run_1a2b3c4d",
    "other_e2e_run_mabc12xy_2",
    "postgres",
  ])("does not recognise %s", (name) => {
    expect(suiteDatabaseKindOf(name)).toBeUndefined();
  });
});

describe("longestNameProblem", () => {
  it("accepts a name of 63 characters", () => {
    expect(longestNameProblem(["a".repeat(63)])).toBeUndefined();
  });

  it("names the database Postgres would refuse", () => {
    expect(longestNameProblem(["short", "a".repeat(64)])).toBe(
      `The database name ${"a".repeat(64)} is longer than the 63 characters Postgres allows. Use a shorter DATABASE_NAME.`,
    );
  });
});
