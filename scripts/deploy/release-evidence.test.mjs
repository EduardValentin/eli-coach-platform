import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const creator = fileURLToPath(
  new URL("./release-evidence.mjs", import.meta.url),
);
const repository = "EduardValentin/eli-coach-platform";
const imagePrefix = "ghcr.io/eduardvalentin/eli-coach-platform";
const main = "refs/heads/main";

const images = {
  platform: `${imagePrefix}-platform@sha256:${"a".repeat(64)}`,
  migration: `${imagePrefix}-db-migrations@sha256:${"b".repeat(64)}`,
  designReference: `${imagePrefix}-design-reference@sha256:${"c".repeat(64)}`,
  postgresRuntime: `${imagePrefix}-postgres-runtime@sha256:${"d".repeat(64)}`,
};

const candidate = {
  GITHUB_EVENT_NAME: "push",
  GITHUB_REF: main,
  GITHUB_REPOSITORY: repository,
  GITHUB_REPOSITORY_ID: "1192635304",
  GITHUB_REPOSITORY_OWNER_ID: "14061064",
  GITHUB_RUN_ATTEMPT: "1",
  GITHUB_RUN_ID: "123456789",
  GITHUB_SHA: "a".repeat(40),
  GITHUB_WORKFLOW_REF: `${repository}/.github/workflows/ci.yml@${main}`,
  PLATFORM_IMAGE: images.platform,
  MIGRATION_IMAGE: images.migration,
  DESIGN_REFERENCE_IMAGE: images.designReference,
  POSTGRES_RUNTIME_IMAGE: images.postgresRuntime,
};

describe("Evoa release evidence", () => {
  it("binds the source run, all four image digests, and the required checks", () => {
    // arrange
    const options = { env: candidate, encoding: "utf8" };

    // act
    const result = spawnSync(process.execPath, [creator], options);

    // assert
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      schema_version: 1,
      app: "evoa",
      source_sha: candidate.GITHUB_SHA,
      repository_id: candidate.GITHUB_REPOSITORY_ID,
      run_id: candidate.GITHUB_RUN_ID,
      run_attempt: candidate.GITHUB_RUN_ATTEMPT,
      images,
      checks: {
        ci: "passed",
        image_scan: "passed",
        deployment_simulation: "passed",
        test_deployment: "passed",
      },
    });
  });

  it.each([
    ["GITHUB_EVENT_NAME", "pull_request"],
    ["GITHUB_REF", "refs/heads/review"],
    ["GITHUB_REPOSITORY", "Example/eli-coach-platform"],
    ["GITHUB_REPOSITORY_ID", "1192635305"],
    ["GITHUB_REPOSITORY_OWNER_ID", "14061065"],
    ["GITHUB_RUN_ATTEMPT", "2"],
    ["GITHUB_RUN_ID", "invalid"],
    ["GITHUB_SHA", "main"],
    [
      "GITHUB_WORKFLOW_REF",
      `${repository}/.github/workflows/other.yml@${main}`,
    ],
    ["PLATFORM_IMAGE", `${imagePrefix}-platform:latest`],
    ["MIGRATION_IMAGE", images.platform],
    ["DESIGN_REFERENCE_IMAGE", ""],
    ["POSTGRES_RUNTIME_IMAGE", `example.com/platform@sha256:${"d".repeat(64)}`],
  ])("rejects invalid %s without emitting evidence", (variable, value) => {
    // arrange
    const env = { ...candidate, [variable]: value };

    // act
    const result = spawnSync(process.execPath, [creator], {
      env,
      encoding: "utf8",
    });

    // assert
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
  });
});
