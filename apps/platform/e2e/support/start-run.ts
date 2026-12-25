import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createE2eAdminPool } from "./database";
import { DatabaseServer } from "./database-server";
import { loadE2eEnvironment } from "./env";
import { reserveFreePorts } from "./free-ports";
import { removeOldFolders } from "./leftover-folders";
import { platformDirectory } from "./repo-paths";
import { generateRunId } from "./run-id";
import {
  buildingDatabaseName,
  longestNameProblem,
  runDatabaseName,
  templateDatabaseNameFor,
} from "./suite-database-names";
import { templateFingerprint } from "./template-fingerprint";
import {
  lastRunFile,
  reportDirectoryOf,
  resultsDirectoryOf,
  runDirectoryOf,
  storageFoldersOf,
  workerSlots,
  type WorkerSlot,
} from "./worker-slots";

export type RunRequest = {
  playwrightArguments: readonly string[];
  devDatabaseName: string | undefined;
};

export type RunMachine = {
  newRunId(): string;
  reservePorts(count: number): Promise<number[]>;
  templateFingerprint(): string;
  databases: {
    checkConnection(): Promise<void>;
    dropLeftovers(neededTemplate: string): Promise<string[]>;
    ensureTemplate(names: {
      name: string;
      buildingName: string;
    }): Promise<"built" | "reused">;
    copyTemplate(
      templateName: string,
      copies: readonly string[],
    ): Promise<void>;
    drop(names: readonly string[]): Promise<void>;
  };
  folders: {
    removeOld(runId: string): string[];
    createRunFolders(slots: readonly WorkerSlot[]): void;
    removeRunFolder(runId: string): void;
  };
  runPlaywright(run: PlaywrightRun): Promise<number>;
  say(line: string): void;
};

type PlaywrightRun = {
  arguments: readonly string[];
  environment: Record<string, string>;
};

type WorkerCount = { workers: number; rest: string[] } | { problem: string };

type WorkersOption = { count: string | undefined; length: number };

type PlannedRun = {
  id: string;
  playwrightArguments: string[];
  databases: { template: string; building: string; workers: string[] };
};

const DEFAULT_WORKER_COUNT = 1;
const POSITIVE_WHOLE_NUMBER = /^[1-9][0-9]*$/;
const WORKERS_WITH_COUNT = /^(?:--workers=|-j)(.*)$/;
const WORKERS_PROBLEM = "--workers needs a positive whole number.";
const MISSING_DEV_DATABASE_NAME =
  "DATABASE_NAME is not set in the repo root .env. The e2e suite names its databases after the dev database.";
const INTERRUPTIONS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
const buildTemplateScriptPath = resolve(
  platformDirectory,
  "db/scripts/build-e2e-template.sh",
);

function workersOptionIn(
  argument: string,
  next: string | undefined,
): WorkersOption | undefined {
  if (argument === "--workers" || argument === "-j") {
    return { count: next, length: 2 };
  }

  const withCount = WORKERS_WITH_COUNT.exec(argument);

  return withCount ? { count: withCount[1], length: 1 } : undefined;
}

export function workerCountFrom(
  playwrightArguments: readonly string[],
): WorkerCount {
  const rest: string[] = [];
  let workers = DEFAULT_WORKER_COUNT;
  let position = 0;

  while (position < playwrightArguments.length) {
    const [argument = "", next] = playwrightArguments.slice(position);
    const option = workersOptionIn(argument, next);

    if (option === undefined) {
      rest.push(argument);
      position += 1;
      continue;
    }

    if (!POSITIVE_WHOLE_NUMBER.test(option.count ?? "")) {
      return { problem: WORKERS_PROBLEM };
    }

    workers = Number(option.count);
    position += option.length;
  }

  return { workers, rest };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function refusal(machine: RunMachine, problem: string): number {
  machine.say(problem);

  return 1;
}

function sayRemoved(
  machine: RunMachine,
  removal: string,
  removed: readonly string[],
): void {
  if (removed.length > 0) {
    machine.say(`${removal} ${removed.join(", ")}.`);
  }
}

async function prepareAndRunPlaywright(
  run: PlannedRun,
  machine: RunMachine,
): Promise<number> {
  const { template, building, workers } = run.databases;

  sayRemoved(
    machine,
    "Dropped the leftover databases",
    await machine.databases.dropLeftovers(template),
  );
  sayRemoved(
    machine,
    "Removed the old folders",
    machine.folders.removeOld(run.id),
  );

  const templateOutcome = await machine.databases.ensureTemplate({
    name: template,
    buildingName: building,
  });
  await machine.databases.copyTemplate(template, workers);

  // Reserved last: a port is only held until its app server starts.
  const ports = await machine.reservePorts(workers.length + 1);
  const environment = {
    E2E_RUN_ID: run.id,
    E2E_APP_PORTS: ports.slice(0, -1).join(","),
    E2E_EMAIL_CAPTURE_PORT: String(ports.at(-1)),
    E2E_TEMPLATE_DATABASE: template,
    PLAYWRIGHT_LAST_RUN_OUTPUT_FILE: lastRunFile,
  };
  // The slots are read from the environment here exactly as Playwright reads them.
  Object.assign(process.env, environment);
  const slots = workerSlots();

  const workersNoun = slots.length === 1 ? "worker" : "workers";
  const addresses = slots.map((slot) => slot.appUrl).join(", ");

  machine.folders.createRunFolders(slots);
  machine.say(
    `Run ${run.id}: ${slots.length} ${workersNoun} at ${addresses}, template ${templateOutcome}, report in ${reportDirectoryOf(run.id)}.`,
  );

  return machine.runPlaywright({
    arguments: run.playwrightArguments,
    environment,
  });
}

async function cleanUp(run: PlannedRun, machine: RunMachine): Promise<void> {
  const removals = [
    () =>
      machine.databases.drop([
        ...run.databases.workers,
        run.databases.building,
      ]),
    async () => machine.folders.removeRunFolder(run.id),
  ];

  for (const remove of removals) {
    try {
      await remove();
    } catch (error) {
      machine.say(`The run left something behind. ${messageOf(error)}`);
    }
  }
}

export async function startRun(
  request: RunRequest,
  machine: RunMachine,
): Promise<number> {
  const workerCount = workerCountFrom(request.playwrightArguments);

  if ("problem" in workerCount) {
    return refusal(machine, workerCount.problem);
  }

  if (!request.devDatabaseName) {
    return refusal(machine, MISSING_DEV_DATABASE_NAME);
  }

  const runId = machine.newRunId();
  const run: PlannedRun = {
    id: runId,
    playwrightArguments: [
      ...workerCount.rest,
      `--workers=${workerCount.workers}`,
    ],
    databases: {
      template: templateDatabaseNameFor(machine.templateFingerprint()),
      building: buildingDatabaseName(runId),
      workers: Array.from({ length: workerCount.workers }, (_, index) =>
        runDatabaseName(runId, index),
      ),
    },
  };
  const nameProblem = longestNameProblem([
    run.databases.template,
    run.databases.building,
    ...run.databases.workers,
  ]);

  if (nameProblem) {
    return refusal(machine, nameProblem);
  }

  try {
    await machine.databases.checkConnection();
  } catch (error) {
    return refusal(
      machine,
      `Could not connect to the local Postgres: ${messageOf(error)}. If it is not running, start it with pnpm docker:local:up.`,
    );
  }

  try {
    return await prepareAndRunPlaywright(run, machine);
  } catch (error) {
    machine.say(`The run did not finish. ${messageOf(error)}`);

    return 1;
  } finally {
    await cleanUp(run, machine);
  }
}

async function buildTemplate(buildingName: string): Promise<void> {
  const build = spawnSync("bash", [buildTemplateScriptPath, buildingName], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

  if (build.status === 0) {
    return;
  }

  const problems = `${build.stderr ?? ""}${build.error?.message ?? ""}`
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const detail of problems.slice(0, -1)) console.error(detail);

  throw new Error(
    problems.at(-1) ?? `build-e2e-template.sh exited with ${build.status}.`,
  );
}

function runPlaywright(run: PlaywrightRun): Promise<number> {
  return new Promise((resolveExitCode, reject) => {
    const playwright = spawn(
      "playwright",
      ["test", "--config", "e2e/playwright.config.ts", ...run.arguments],
      {
        cwd: platformDirectory,
        stdio: "inherit",
        env: { ...process.env, ...run.environment },
      },
    );
    let interrupted = false;

    // The launcher outlives an interruption so that it still cleans up.
    // That is why package.json starts it with node: the tsx command kills it
    // when Ctrl-C and pnpm's own signal arrive together.
    // Playwright stops its app servers on SIGINT only, and only on the first.
    for (const signal of INTERRUPTIONS) {
      process.on(signal, () => {
        if (!interrupted) {
          interrupted = true;
          playwright.kill("SIGINT");
        }
      });
    }

    playwright.once("error", reject);
    playwright.once("exit", (exitCode) => resolveExitCode(exitCode ?? 1));
  });
}

function localMachine(server: DatabaseServer): RunMachine {
  return {
    newRunId: generateRunId,
    reservePorts: reserveFreePorts,
    templateFingerprint: () => templateFingerprint(platformDirectory),

    databases: {
      checkConnection: () => server.checkConnection(),
      dropLeftovers: (neededTemplate) => server.dropLeftovers(neededTemplate),
      ensureTemplate: (names) =>
        server.ensureTemplate({ ...names, build: buildTemplate }),
      copyTemplate: (templateName, copies) =>
        server.copyTemplate(templateName, copies),
      drop: (names) => server.drop(names),
    },

    folders: {
      removeOld(runId) {
        return removeOldFolders(
          [
            runDirectoryOf(runId),
            resultsDirectoryOf(runId),
            reportDirectoryOf(runId),
          ].map((runFolder) => dirname(runFolder)),
          new Date(),
        );
      },
      createRunFolders(slots) {
        for (const slot of slots) {
          const folders = [
            ...Object.values(storageFoldersOf(slot)),
            dirname(slot.serverClockFile),
          ];

          for (const folder of folders) mkdirSync(folder, { recursive: true });
        }
      },
      removeRunFolder(runId) {
        rmSync(runDirectoryOf(runId), { force: true, recursive: true });
      },
    },

    runPlaywright,
    say: (line) => console.log(`[e2e] ${line}`),
  };
}

async function startThisRun(): Promise<number> {
  loadE2eEnvironment();
  const server = new DatabaseServer(createE2eAdminPool());

  try {
    return await startRun(
      {
        playwrightArguments: process.argv.slice(2),
        devDatabaseName: process.env.DATABASE_NAME,
      },
      localMachine(server),
    );
  } finally {
    await server.close();
  }
}

const commandLineEntry = process.argv[1];

if (
  commandLineEntry &&
  resolve(commandLineEntry) === fileURLToPath(import.meta.url)
) {
  const exitCode = await startThisRun().catch((error: unknown) => {
    console.error(messageOf(error));

    return 1;
  });

  process.exit(exitCode);
}
