import { afterEach, describe, expect, it, vi } from "vitest";

import { generateRunId, resolveRunId } from "./run-id";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("run ids", () => {
  it("resolves to the id the launcher set", () => {
    // arrange
    vi.stubEnv("E2E_RUN_ID", "mabc12xy");

    // act
    const runId = resolveRunId();

    // assert
    expect(runId).toBe("mabc12xy");
  });

  it("generates a new id even when the environment holds one", () => {
    // arrange
    vi.stubEnv("E2E_RUN_ID", "mabc12xy");

    // act
    const runId = generateRunId();

    // assert
    expect(runId).not.toBe("mabc12xy");
    expect(process.env.E2E_RUN_ID).toBe("mabc12xy");
  });
});
