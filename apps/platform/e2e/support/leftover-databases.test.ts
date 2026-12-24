import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { selectLeftoverDatabases } from "./leftover-databases";

const now = new Date("2026-12-25T12:00:00Z");
const needed = "eli_coach_platform_e2e_template_aaaaaaaaaaaa";

const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

beforeEach(() => {
  vi.stubEnv("DATABASE_NAME", "eli_coach_platform");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("selectLeftoverDatabases", () => {
  it("picks abandoned run and building databases and stale templates only", () => {
    const listed = [
      { name: "eli_coach_platform_e2e_run_old1_0", stampedAt: hoursAgo(3) },
      { name: "eli_coach_platform_e2e_run_new1_0", stampedAt: hoursAgo(1) },
      { name: "eli_coach_platform_e2e_run_nostamp_0", stampedAt: undefined },
      { name: "eli_coach_platform_e2e_building_old1", stampedAt: hoursAgo(3) },
      { name: "eli_coach_platform_e2e_building_new1", stampedAt: hoursAgo(1) },
      {
        name: "eli_coach_platform_e2e_template_bbbbbbbbbbbb",
        stampedAt: hoursAgo(24 * 8),
      },
      {
        name: "eli_coach_platform_e2e_template_cccccccccccc",
        stampedAt: hoursAgo(24 * 6),
      },
      { name: needed, stampedAt: hoursAgo(24 * 30) },
      { name: "eli_coach_platform", stampedAt: undefined },
      { name: "eli_coach_platform_e2e_0", stampedAt: undefined },
      { name: "eli_coach_platform_e2e_template", stampedAt: undefined },
      { name: "postgres", stampedAt: undefined },
    ];

    expect(
      selectLeftoverDatabases({ listed, now, neededTemplate: needed }),
    ).toEqual([
      "eli_coach_platform_e2e_run_old1_0",
      "eli_coach_platform_e2e_run_nostamp_0",
      "eli_coach_platform_e2e_building_old1",
      "eli_coach_platform_e2e_template_bbbbbbbbbbbb",
    ]);
  });

  it("keeps a template with no stamp", () => {
    const listed = [
      {
        name: "eli_coach_platform_e2e_template_dddddddddddd",
        stampedAt: undefined,
      },
    ];

    expect(
      selectLeftoverDatabases({ listed, now, neededTemplate: needed }),
    ).toEqual([]);
  });
});
