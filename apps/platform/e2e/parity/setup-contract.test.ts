import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import type { ProgramContent } from "~/bounded-contexts/programs/training-programs/domain/program";

import { repoRootDirectory } from "../support/repo-paths";

import { readingExercisePicks, usedExerciseIdsOf } from "./reading-exercises";
import { PUBLISH_HAND_OFF, SETUP_HAND_OFF } from "./store-hand-off";

const SETUP_KEYS = ["prototype", "real", "params", "teardown"];
const PRODUCTS = [{ title: "Plan", slug: "plan-run1" }];
const SCRIPT_TIMEOUT_MS = 60_000;

describe("the store seed's setup contract", () => {
  it("prints only keys the capture accepts and asks for a teardown", () => {
    // arrange
    const run = { file: "/out/store-seed/run.json" };

    // act
    const published = SETUP_HAND_OFF.published(run, PRODUCTS);
    const pending = SETUP_HAND_OFF.cleanUpPending(run);

    // assert
    for (const output of [published, pending]) {
      expect(Object.keys(output).every((key) => SETUP_KEYS.includes(key))).toBe(
        true,
      );
      expect(output).toMatchObject({ teardown: true });
    }
  });

  it("signs the real side in nowhere, so the run stays signed out", () => {
    // arrange
    const run = { file: "/out/store-seed/run.json" };

    // act
    const output = SETUP_HAND_OFF.published(run, PRODUCTS);

    // assert
    expect(output).not.toHaveProperty("real");
  });

  it("keeps naming the record for clean-up when run as publish", () => {
    // arrange
    const run = { file: "/out/store-seed/run.json" };

    // act
    const output = PUBLISH_HAND_OFF.published(run, PRODUCTS);

    // assert
    expect(output).toEqual({ record: run.file, products: PRODUCTS });
  });
});

describe(".parity/parity-setup", () => {
  it("refuses a setup it does not know before starting anything", () => {
    // arrange
    const script = resolve(repoRootDirectory, ".parity/parity-setup");

    // act
    const result = spawnSync(script, ["start"], {
      encoding: "utf8",
      env: { ...process.env, PARITY_SETUP: "archived" },
    });

    // assert
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("use store or leave it unset");
    expect(result.stdout).toBe("");
  });

  it(
    "refuses a plan under way when the real app's clock file is not named",
    () => {
      // arrange
      const script = resolve(repoRootDirectory, ".parity/parity-setup");
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        PARITY_PROGRAM: "under-way",
      };
      delete env.E2E_SERVER_CLOCK_FILE;

      // act
      const result = spawnSync(script, ["start"], { encoding: "utf8", env });

      // assert
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        "PARITY_PROGRAM is set, so E2E_SERVER_CLOCK_FILE must name",
      );
      expect(result.stdout).toBe("");
    },
    SCRIPT_TIMEOUT_MS,
  );

  it(
    "refuses a plan fixture it does not know before starting anything",
    () => {
      // arrange
      const script = resolve(repoRootDirectory, ".parity/parity-setup");
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        PARITY_PROGRAM: "half-way",
        E2E_SERVER_CLOCK_FILE: "/tmp/parity-clock",
      };

      // act
      const result = spawnSync(script, ["start"], { encoding: "utf8", env });

      // assert
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        'PARITY_PROGRAM is "half-way"; use under-way, block-due, after-plan or leave it unset.',
      );
      expect(result.stdout).toBe("");
    },
    SCRIPT_TIMEOUT_MS,
  );
});

describe("the exercise pages the reading client's run captures", () => {
  it("lists every exercise the plan uses once, in stored order", () => {
    // arrange
    const content = readingContent();

    // act
    const used = usedExerciseIdsOf(content);

    // assert
    expect(used).toEqual(["warm", "squat", "lunge", "cool", "walk", "bike"]);
  });

  it("picks the first used exercise with a video, the first other one without, and the first unused one not archived", () => {
    // arrange
    const library = [
      { id: "warm" },
      { id: "squat", videoUrl: "/clip.mp4" },
      { id: "archived", archivedAt: "2026-09-28T10:00:00.000Z" },
      { id: "press" },
    ];

    // act
    const picks = readingExercisePicks(library, readingContent());

    // assert
    expect(picks).toEqual({ video: "squat", noVideo: "warm", unused: "press" });
  });

  it("picks the first used exercise for the video when none has one, and another for no video", () => {
    // arrange
    const library = [{ id: "warm" }, { id: "squat" }, { id: "press" }];

    // act
    const picks = readingExercisePicks(library, readingContent());

    // assert
    expect(picks).toEqual({ video: "warm", noVideo: "squat", unused: "press" });
  });

  it("refuses a library every exercise of which the plan uses", () => {
    // arrange
    const library = [{ id: "warm" }, { id: "squat" }];

    // act
    const picking = () => readingExercisePicks(library, readingContent());

    // assert
    expect(picking).toThrow(
      "The reading seed needs two exercises it uses and one library exercise it does not.",
    );
  });
});

function readingContent(): ProgramContent {
  const session = {
    warmUp: { items: [{ exerciseId: "warm" }] },
    rows: [
      { exerciseId: "squat", substitutions: ["lunge", "warm"] },
      { exerciseId: "lunge", substitutions: [] },
    ],
    coolDown: { items: [{ exerciseId: "cool" }] },
  };
  const cardioSessions = [
    {
      segments: [
        { kind: "steady", exerciseId: "walk" },
        {
          kind: "rounds",
          items: [{ exerciseId: "bike" }, { exerciseId: "walk" }],
        },
      ],
    },
  ];

  return {
    plan: { blocks: [{ sessions: [session], cardioSessions }] },
  } as unknown as ProgramContent;
}
