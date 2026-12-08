import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { loadE2eEnvironment } from "./env";
import { e2eDirectory, platformDirectory } from "./repo-paths";
import {
  SLOT_STORAGE_FOLDERS,
  templateDatabaseName,
  workerSlots,
} from "./worker-slots";

export type RunRequest = {
  processIdArgument: string | undefined;
  devDatabaseName: string | undefined;
};

type DatabaseSetUp =
  { outcome: "ready" } | { outcome: "failed"; cause: string };

export type RunMachine = {
  activeRun: {
    read(): number | undefined;
    write(processId: number): void;
  };
  isProcessAlive(processId: number): boolean;
  answeringAppUrl(): Promise<string | undefined>;
  setUpDatabases(): Promise<DatabaseSetUp>;
  resetStorage(): void;
};

type RunPreparation = { prepared: true } | { prepared: false; reason: string };

const READINESS_PROBE_TIMEOUT_MS = 2_000;
const activeRunPath = resolve(e2eDirectory, ".runtime/active-run");
const setUpScriptPath = resolve(platformDirectory, "db/scripts/setup-e2e.sh");

function refusal(reason: string): RunPreparation {
  return { prepared: false, reason };
}

function processIdFrom(argument: string | undefined): number | undefined {
  const processId = Number(argument);

  return argument && Number.isInteger(processId) && processId > 0
    ? processId
    : undefined;
}

export async function prepareRun(
  request: RunRequest,
  machine: RunMachine,
): Promise<RunPreparation> {
  const processId = processIdFrom(request.processIdArgument);

  if (processId === undefined) {
    return refusal(
      "prepare-run needs the process id of the shell that runs the e2e script as its first argument.",
    );
  }

  if (!request.devDatabaseName) {
    return refusal(
      "DATABASE_NAME is not set in the repo root .env. The e2e suite names its databases after the dev database.",
    );
  }

  const activeProcessId = machine.activeRun.read();

  if (
    activeProcessId !== undefined &&
    machine.isProcessAlive(activeProcessId)
  ) {
    return refusal(
      `An e2e run is already active on this machine (process ${activeProcessId}). Wait for it to finish.`,
    );
  }

  const answeringUrl = await machine.answeringAppUrl();

  if (answeringUrl) {
    return refusal(
      `An e2e run is already active on this machine (${answeringUrl} answers). Wait for it to finish, or stop the server left on that port.`,
    );
  }

  machine.activeRun.write(processId);
  const setUp = await machine.setUpDatabases();

  if (setUp.outcome === "failed") {
    return refusal(`The e2e databases could not be prepared. ${setUp.cause}`);
  }

  machine.resetStorage();

  return { prepared: true };
}

const localMachine: RunMachine = {
  activeRun: {
    read() {
      return existsSync(activeRunPath)
        ? processIdFrom(readFileSync(activeRunPath, "utf8").trim())
        : undefined;
    },
    write(processId) {
      mkdirSync(resolve(activeRunPath, ".."), { recursive: true });
      writeFileSync(activeRunPath, `${processId}\n`);
    },
  },

  isProcessAlive(processId) {
    try {
      process.kill(processId, 0);
      return true;
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === "EPERM";
    }
  },

  async answeringAppUrl() {
    for (const { appUrl } of workerSlots()) {
      try {
        await fetch(`${appUrl}/readyz`, {
          signal: AbortSignal.timeout(READINESS_PROBE_TIMEOUT_MS),
        });
        return appUrl;
      } catch {
        continue;
      }
    }

    return undefined;
  },

  async setUpDatabases() {
    const setUp = spawnSync(
      "bash",
      [
        setUpScriptPath,
        templateDatabaseName(),
        ...workerSlots().map((slot) => slot.databaseName),
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );

    if (setUp.status === 0) {
      return { outcome: "ready" };
    }

    const problems = `${setUp.stderr ?? ""}${setUp.error?.message ?? ""}`
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    for (const detail of problems.slice(0, -1)) console.error(detail);

    return {
      outcome: "failed",
      cause: problems.at(-1) ?? `setup-e2e.sh exited with ${setUp.status}.`,
    };
  },

  resetStorage() {
    for (const slot of workerSlots()) {
      rmSync(slot.storageRoot, { force: true, recursive: true });

      for (const folder of Object.values(SLOT_STORAGE_FOLDERS)) {
        mkdirSync(resolve(slot.storageRoot, folder), { recursive: true });
      }
    }
  },
};

function refuseToStart(reason: string): never {
  console.error(reason);
  process.exit(1);
}

async function prepareThisRun(): Promise<void> {
  try {
    loadE2eEnvironment();
  } catch (error) {
    refuseToStart(error instanceof Error ? error.message : String(error));
  }

  const preparation = await prepareRun(
    {
      processIdArgument: process.argv[2],
      devDatabaseName: process.env.DATABASE_NAME,
    },
    localMachine,
  );

  if (!preparation.prepared) {
    refuseToStart(preparation.reason);
  }

  console.log(
    `[e2e] Rebuilt ${workerSlots()
      .map((slot) => slot.databaseName)
      .join(", ")} from ${templateDatabaseName()}.`,
  );
}

const commandLineEntry = process.argv[1];

if (
  commandLineEntry &&
  resolve(commandLineEntry) === fileURLToPath(import.meta.url)
) {
  await prepareThisRun();
}
