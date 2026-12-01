const REPOSITORY = "EduardValentin/eli-coach-platform";
const REPOSITORY_ID = "1192635304";
const OWNER_ID = "14061064";
const MAIN_REF = "refs/heads/main";
const IMAGE_PREFIX = "ghcr.io/eduardvalentin/eli-coach-platform";
const IMAGE_DIGEST = /^@sha256:[0-9a-f]{64}$/;

const IMAGE_INPUTS = {
  platform: { variable: "PLATFORM_IMAGE", suffix: "platform" },
  migration: { variable: "MIGRATION_IMAGE", suffix: "db-migrations" },
  designReference: {
    variable: "DESIGN_REFERENCE_IMAGE",
    suffix: "design-reference",
  },
  postgresRuntime: {
    variable: "POSTGRES_RUNTIME_IMAGE",
    suffix: "postgres-runtime",
  },
};

function releaseImages(environment) {
  return Object.fromEntries(
    Object.entries(IMAGE_INPUTS).map(([role, { variable, suffix }]) => {
      const repository = `${IMAGE_PREFIX}-${suffix}`;
      const reference = environment[variable] ?? "";
      if (
        !reference.startsWith(repository) ||
        !IMAGE_DIGEST.test(reference.slice(repository.length))
      ) {
        throw new Error(`Invalid Evoa ${role} image digest`);
      }
      return [role, reference];
    }),
  );
}

function releaseEvidence(environment) {
  const {
    GITHUB_EVENT_NAME: event,
    GITHUB_REF: ref,
    GITHUB_REPOSITORY: repository,
    GITHUB_REPOSITORY_ID: repositoryId,
    GITHUB_REPOSITORY_OWNER_ID: ownerId,
    GITHUB_RUN_ATTEMPT: attempt,
    GITHUB_RUN_ID: runId,
    GITHUB_SHA: sourceSha,
    GITHUB_WORKFLOW_REF: workflow,
  } = environment;
  if (
    event !== "push" ||
    ref !== MAIN_REF ||
    repository !== REPOSITORY ||
    repositoryId !== REPOSITORY_ID ||
    ownerId !== OWNER_ID ||
    attempt !== "1" ||
    workflow !== `${REPOSITORY}/.github/workflows/ci.yml@${MAIN_REF}`
  ) {
    throw new Error("Release evidence requires the original Evoa main CI run");
  }
  if (!/^[a-f0-9]{40}$/.test(sourceSha) || !/^[1-9][0-9]{0,19}$/.test(runId)) {
    throw new Error("Invalid source revision or workflow run ID");
  }

  return {
    schema_version: 1,
    app: "evoa",
    source_sha: sourceSha,
    repository_id: repositoryId,
    run_id: runId,
    run_attempt: attempt,
    images: releaseImages(environment),
    checks: {
      ci: "passed",
      image_scan: "passed",
      deployment_simulation: "passed",
      test_deployment: "passed",
    },
  };
}

process.stdout.write(`${JSON.stringify(releaseEvidence(process.env))}\n`);
