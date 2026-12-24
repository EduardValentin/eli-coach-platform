import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  startRun,
  workerCountFrom,
  type RunMachine,
  type RunRequest,
} from "./start-run";
import {
  lastRunFile,
  reportDirectoryOf,
  type WorkerSlot,
} from "./worker-slots";

const RUN_ID = "mabc12xy";
const DEV_DATABASE = "eli_coach_platform";
const TEMPLATE = `${DEV_DATABASE}_e2e_template_0123456789ab`;
const BUILDING = `${DEV_DATABASE}_e2e_building_${RUN_ID}`;
const SPEC = "journeys/a.spec.ts";
const RUN_VARIABLES = [
  "E2E_RUN_ID",
  "E2E_APP_PORTS",
  "E2E_EMAIL_CAPTURE_PORT",
  "E2E_TEMPLATE_DATABASE",
  "PLAYWRIGHT_LAST_RUN_OUTPUT_FILE",
];

type PlaywrightRun = Parameters<RunMachine["runPlaywright"]>[0];

type MachineBehaviour = {
  template?: "built" | "reused";
  playwright?: () => Promise<number>;
  copyTemplate?: () => Promise<void>;
  drop?: () => Promise<void>;
};

function workerDatabase(index: number): string {
  return `${DEV_DATABASE}_e2e_run_${RUN_ID}_${index}`;
}

function requestWith(
  playwrightArguments: readonly string[],
  devDatabaseName: string | undefined = DEV_DATABASE,
): RunRequest {
  vi.stubEnv("DATABASE_NAME", devDatabaseName);

  return { playwrightArguments, devDatabaseName };
}

function machineWith(behaviour: MachineBehaviour = {}) {
  const order: string[] = [];
  const said: string[] = [];
  const machine = {
    newRunId: vi.fn(() => RUN_ID),
    reservePorts: vi.fn(async (count: number) =>
      Array.from({ length: count }, (_, index) => 51_001 + index),
    ),
    templateFingerprint: vi.fn(() => "0123456789ab"),
    databases: {
      checkConnection: vi.fn(async () => {
        order.push("checkConnection");
      }),
      dropLeftovers: vi.fn(async (_neededTemplate: string) => {
        order.push("dropLeftovers");
        return [] as string[];
      }),
      ensureTemplate: vi.fn(
        async (_names: { name: string; buildingName: string }) => {
          order.push("ensureTemplate");
          return behaviour.template ?? "reused";
        },
      ),
      copyTemplate: vi.fn(
        async (_templateName: string, _copies: readonly string[]) => {
          order.push("copyTemplate");
          await behaviour.copyTemplate?.();
        },
      ),
      drop: vi.fn(async (_names: readonly string[]) => {
        order.push("drop");
        await behaviour.drop?.();
      }),
    },
    folders: {
      removeOld: vi.fn((_runId: string) => {
        order.push("removeOld");
        return [] as string[];
      }),
      createRunFolders: vi.fn((_slots: readonly WorkerSlot[]) => {
        order.push("createRunFolders");
      }),
      removeRunFolder: vi.fn((_runId: string) => {
        order.push("removeRunFolder");
      }),
    },
    runPlaywright: vi.fn(async (_run: PlaywrightRun) => {
      order.push("runPlaywright");
      return behaviour.playwright ? behaviour.playwright() : 0;
    }),
    say: vi.fn((line: string) => {
      said.push(line);
    }),
  } satisfies RunMachine;

  return { machine, order, said };
}

type FakeMachine = ReturnType<typeof machineWith>["machine"];
type Recorded = { mock: { calls: unknown[][] } };

function callsOf(operations: readonly Recorded[]): unknown[][] {
  return operations.flatMap((operation) => operation.mock.calls);
}

function databaseCalls(machine: FakeMachine): unknown[][] {
  return callsOf(Object.values(machine.databases));
}

function callsOtherThanSay(machine: FakeMachine): unknown[][] {
  return [
    ...callsOf([
      machine.newRunId,
      machine.reservePorts,
      machine.templateFingerprint,
      machine.runPlaywright,
    ]),
    ...databaseCalls(machine),
    ...callsOf(Object.values(machine.folders)),
  ];
}

function playwrightRunOf(machine: FakeMachine) {
  return machine.runPlaywright.mock.calls[0]?.[0];
}

beforeEach(() => {
  for (const variable of RUN_VARIABLES) vi.stubEnv(variable, undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("workerCountFrom", () => {
  it("takes the last count when the workers are named twice", () => {
    // act
    const workerCount = workerCountFrom(["--workers=2", SPEC, "-j", "4"]);

    // assert
    expect(workerCount).toEqual({ workers: 4, rest: [SPEC] });
  });

  it.each([["--workers"], ["-j"]])(
    "refuses %s without a count",
    (...playwrightArguments) => {
      // act
      const workerCount = workerCountFrom([SPEC, ...playwrightArguments]);

      // assert
      expect(workerCount).toEqual({
        problem: "--workers needs a positive whole number.",
      });
    },
  );
});

describe("startRun", () => {
  it("runs one worker by default", async () => {
    // arrange
    const { machine } = machineWith();

    // act
    const exitCode = await startRun(requestWith([SPEC]), machine);

    // assert
    expect(exitCode).toBe(0);
    expect(machine.reservePorts).toHaveBeenCalledExactlyOnceWith(2);
    expect(playwrightRunOf(machine)).toEqual({
      arguments: [SPEC, "--workers=1"],
      environment: {
        E2E_RUN_ID: RUN_ID,
        E2E_APP_PORTS: "51001",
        E2E_EMAIL_CAPTURE_PORT: "51002",
        E2E_TEMPLATE_DATABASE: TEMPLATE,
        PLAYWRIGHT_LAST_RUN_OUTPUT_FILE: lastRunFile,
      },
    });
  });

  it("replaces a run id inherited from the shell with its own", async () => {
    // arrange
    const { machine } = machineWith();
    vi.stubEnv("E2E_RUN_ID", "inherited");

    // act
    await startRun(requestWith([SPEC]), machine);

    // assert
    expect(process.env.E2E_RUN_ID).toBe(RUN_ID);
    expect(playwrightRunOf(machine)?.environment.E2E_RUN_ID).toBe(RUN_ID);
  });

  it("starts as many workers as --workers names", async () => {
    // arrange
    const { machine } = machineWith();

    // act
    await startRun(requestWith(["--workers", "3", SPEC]), machine);

    // assert
    expect(machine.reservePorts).toHaveBeenCalledExactlyOnceWith(4);
    expect(machine.databases.copyTemplate).toHaveBeenCalledExactlyOnceWith(
      TEMPLATE,
      [workerDatabase(0), workerDatabase(1), workerDatabase(2)],
    );
    expect(machine.folders.createRunFolders).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ index: 0, appPort: 51_001 }),
      expect.objectContaining({ index: 1, appPort: 51_002 }),
      expect.objectContaining({ index: 2, appPort: 51_003 }),
    ]);
    expect(playwrightRunOf(machine)).toEqual({
      arguments: [SPEC, "--workers=3"],
      environment: expect.objectContaining({
        E2E_APP_PORTS: "51001,51002,51003",
        E2E_EMAIL_CAPTURE_PORT: "51004",
      }),
    });
  });

  it.each([[["--workers=3"]], [["-j", "3"]], [["-j3"]]])(
    "reads the count from %j",
    async (workersArguments) => {
      // arrange
      const { machine } = machineWith();

      // act
      await startRun(requestWith([...workersArguments, SPEC]), machine);

      // assert
      expect(playwrightRunOf(machine)?.arguments).toEqual([
        SPEC,
        "--workers=3",
      ]);
      expect(playwrightRunOf(machine)?.environment.E2E_APP_PORTS).toBe(
        "51001,51002,51003",
      );
    },
  );

  it.each(["50%", "0", "-1", "many", "1.5"])(
    "refuses --workers %s",
    async (count) => {
      // arrange
      const { machine, said } = machineWith();

      // act
      const exitCode = await startRun(
        requestWith(["--workers", count, SPEC]),
        machine,
      );

      // assert
      expect(exitCode).toBe(1);
      expect(said).toEqual(["--workers needs a positive whole number."]);
      expect(callsOtherThanSay(machine)).toEqual([]);
    },
  );

  it("refuses without DATABASE_NAME", async () => {
    // arrange
    const { machine, said } = machineWith();

    // act
    const exitCode = await startRun(
      { playwrightArguments: [SPEC], devDatabaseName: undefined },
      machine,
    );

    // assert
    expect(exitCode).toBe(1);
    expect(said).toEqual([
      "DATABASE_NAME is not set in the repo root .env. The e2e suite names its databases after the dev database.",
    ]);
    expect(callsOtherThanSay(machine)).toEqual([]);
  });

  it("refuses a database name that is too long before creating anything", async () => {
    // arrange
    const { machine, said } = machineWith();
    const longName = "a".repeat(50);

    // act
    const exitCode = await startRun(requestWith([SPEC], longName), machine);

    // assert
    expect(exitCode).toBe(1);
    expect(said).toEqual([
      `The database name ${longName}_e2e_template_0123456789ab is longer than the 63 characters Postgres allows. Use a shorter DATABASE_NAME.`,
    ]);
    expect(databaseCalls(machine)).toEqual([]);
    expect(machine.reservePorts).not.toHaveBeenCalled();
    expect(machine.folders.createRunFolders).not.toHaveBeenCalled();
    expect(machine.runPlaywright).not.toHaveBeenCalled();
  });

  it("refuses when Postgres cannot be reached, with nothing to clean up", async () => {
    // arrange
    const { machine, order, said } = machineWith();
    machine.databases.checkConnection.mockRejectedValue(
      new Error("connect ECONNREFUSED 127.0.0.1:55437"),
    );

    // act
    const exitCode = await startRun(requestWith([SPEC]), machine);

    // assert
    expect(exitCode).toBe(1);
    expect(said).toEqual([
      "Could not connect to the local Postgres: connect ECONNREFUSED 127.0.0.1:55437. If it is not running, start it with pnpm docker:local:up.",
    ]);
    expect(order).toEqual([]);
  });

  it("does things in this order", async () => {
    // arrange
    const { machine, order } = machineWith();

    // act
    await startRun(requestWith([SPEC]), machine);

    // assert
    expect(order).toEqual([
      "checkConnection",
      "dropLeftovers",
      "removeOld",
      "ensureTemplate",
      "copyTemplate",
      "createRunFolders",
      "runPlaywright",
      "drop",
      "removeRunFolder",
    ]);
    expect(machine.databases.dropLeftovers).toHaveBeenCalledExactlyOnceWith(
      TEMPLATE,
    );
    expect(machine.databases.ensureTemplate).toHaveBeenCalledExactlyOnceWith({
      name: TEMPLATE,
      buildingName: BUILDING,
    });
    expect(machine.databases.drop).toHaveBeenCalledExactlyOnceWith([
      workerDatabase(0),
      BUILDING,
    ]);
    expect(machine.folders.removeRunFolder).toHaveBeenCalledExactlyOnceWith(
      RUN_ID,
    );
  });

  it.each(["reused", "built"] as const)(
    "says what the run uses, with its template %s",
    async (template) => {
      // arrange
      const { machine, said } = machineWith({ template });

      // act
      await startRun(requestWith([SPEC]), machine);

      // assert
      expect(said).toEqual([
        `Run ${RUN_ID}: 1 worker at http://localhost:51001, template ${template}, report in ${reportDirectoryOf(RUN_ID)}.`,
      ]);
    },
  );

  it("says every worker's address", async () => {
    // arrange
    const { machine, said } = machineWith();

    // act
    await startRun(requestWith(["-j2", SPEC]), machine);

    // assert
    expect(said[0]).toContain(
      "2 workers at http://localhost:51001, http://localhost:51002,",
    );
  });

  it("says which leftovers of earlier runs it removed", async () => {
    // arrange
    const { machine, said } = machineWith();
    machine.databases.dropLeftovers.mockResolvedValue([
      `${DEV_DATABASE}_e2e_run_old_0`,
      `${DEV_DATABASE}_e2e_building_old`,
    ]);
    machine.folders.removeOld.mockReturnValue(["/e2e/test-results/old"]);

    // act
    await startRun(requestWith([SPEC]), machine);

    // assert
    expect(said.slice(0, 2)).toEqual([
      `Dropped the leftover databases ${DEV_DATABASE}_e2e_run_old_0, ${DEV_DATABASE}_e2e_building_old.`,
      "Removed the old folders /e2e/test-results/old.",
    ]);
  });

  it("returns Playwright's exit code and still cleans up", async () => {
    // arrange
    const { machine } = machineWith({ playwright: async () => 1 });

    // act
    const exitCode = await startRun(requestWith([SPEC]), machine);

    // assert
    expect(exitCode).toBe(1);
    expect(machine.databases.drop).toHaveBeenCalledOnce();
    expect(machine.folders.removeRunFolder).toHaveBeenCalledOnce();
  });

  it("cleans up when Playwright cannot be started", async () => {
    // arrange
    const { machine, said } = machineWith({
      playwright: async () => {
        throw new Error("spawn playwright ENOENT");
      },
    });

    // act
    const exitCode = await startRun(requestWith([SPEC]), machine);

    // assert
    expect(exitCode).toBe(1);
    expect(said.at(-1)).toBe("The run did not finish. spawn playwright ENOENT");
    expect(machine.databases.drop).toHaveBeenCalledOnce();
    expect(machine.folders.removeRunFolder).toHaveBeenCalledOnce();
  });

  it("cleans up what exists when the copies fail", async () => {
    // arrange
    const { machine, said } = machineWith({
      copyTemplate: async () => {
        throw new Error("The template stayed in use for 30 seconds.");
      },
    });

    // act
    const exitCode = await startRun(requestWith(["-j2", SPEC]), machine);

    // assert
    expect(exitCode).toBe(1);
    expect(said).toEqual([
      "The run did not finish. The template stayed in use for 30 seconds.",
    ]);
    expect(machine.runPlaywright).not.toHaveBeenCalled();
    expect(machine.databases.drop).toHaveBeenCalledExactlyOnceWith([
      workerDatabase(0),
      workerDatabase(1),
      BUILDING,
    ]);
    expect(machine.folders.removeRunFolder).toHaveBeenCalledExactlyOnceWith(
      RUN_ID,
    );
  });

  it("still returns Playwright's code when the clean-up fails", async () => {
    // arrange
    const { machine, said } = machineWith({
      playwright: async () => 0,
      drop: async () => {
        throw new Error(
          `Could not drop these databases: ${workerDatabase(0)}.`,
        );
      },
    });

    // act
    const exitCode = await startRun(requestWith([SPEC]), machine);

    // assert
    expect(exitCode).toBe(0);
    expect(said.at(-1)).toBe(
      `The run left something behind. Could not drop these databases: ${workerDatabase(0)}.`,
    );
    expect(machine.folders.removeRunFolder).toHaveBeenCalledExactlyOnceWith(
      RUN_ID,
    );
  });
});
