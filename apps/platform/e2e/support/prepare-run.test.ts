import { describe, expect, it, vi } from "vitest";

import { prepareRun, type RunMachine, type RunRequest } from "./prepare-run";

const SHELL_PROCESS_ID = 4242;
const EARLIER_PROCESS_ID = 3131;
const READY_REQUEST: RunRequest = {
  processIdArgument: String(SHELL_PROCESS_ID),
  devDatabaseName: "eli_coach_platform",
};

type MachineState = {
  activeRunProcessId?: number;
  liveProcessIds?: number[];
  answeringAppUrl?: string;
  setUpFailure?: string;
};

function machineWith(state: MachineState = {}) {
  const activeRun = { processId: state.activeRunProcessId };
  const machine = {
    activeRun: {
      read: vi.fn(() => activeRun.processId),
      write: vi.fn((processId: number) => {
        activeRun.processId = processId;
      }),
    },
    isProcessAlive: vi.fn((processId: number) =>
      (state.liveProcessIds ?? []).includes(processId),
    ),
    answeringAppUrl: vi.fn(async () => state.answeringAppUrl),
    setUpDatabases: vi.fn(async () =>
      state.setUpFailure
        ? { outcome: "failed" as const, cause: state.setUpFailure }
        : { outcome: "ready" as const },
    ),
    resetStorage: vi.fn(),
  } satisfies RunMachine;

  return { machine, activeRun };
}

function changesMadeBy(machine: ReturnType<typeof machineWith>["machine"]) {
  return [
    ...machine.activeRun.write.mock.calls,
    ...machine.setUpDatabases.mock.calls,
    ...machine.resetStorage.mock.calls,
  ];
}

describe("prepareRun", () => {
  it("refuses to start while an app server of another run answers", async () => {
    // arrange
    const { machine } = machineWith({
      answeringAppUrl: "http://localhost:3100",
    });

    // act
    const preparation = await prepareRun(READY_REQUEST, machine);

    // assert
    expect(preparation).toEqual({
      prepared: false,
      reason:
        "An e2e run is already active on this machine (http://localhost:3100 answers). Wait for it to finish, or stop the server left on that port.",
    });
    expect(changesMadeBy(machine)).toEqual([]);
  });

  it("refuses to start while the process of the recorded run is alive, and keeps its record", async () => {
    // arrange
    const { machine, activeRun } = machineWith({
      activeRunProcessId: EARLIER_PROCESS_ID,
      liveProcessIds: [EARLIER_PROCESS_ID],
    });

    // act
    const preparation = await prepareRun(READY_REQUEST, machine);

    // assert
    expect(preparation).toEqual({
      prepared: false,
      reason: `An e2e run is already active on this machine (process ${EARLIER_PROCESS_ID}). Wait for it to finish.`,
    });
    expect(machine.answeringAppUrl).not.toHaveBeenCalled();
    expect(changesMadeBy(machine)).toEqual([]);
    expect(activeRun.processId).toBe(EARLIER_PROCESS_ID);
  });

  it("takes over the record of a run whose process has ended and prepares the run", async () => {
    // arrange
    const { machine, activeRun } = machineWith({
      activeRunProcessId: EARLIER_PROCESS_ID,
    });

    // act
    const preparation = await prepareRun(READY_REQUEST, machine);

    // assert
    expect(preparation).toEqual({ prepared: true });
    expect(activeRun.processId).toBe(SHELL_PROCESS_ID);
    expect(machine.setUpDatabases).toHaveBeenCalledOnce();
    expect(machine.resetStorage).toHaveBeenCalledOnce();
  });

  it.each([undefined, "", "shell"])(
    "names the missing process id when it is given %j",
    async (processIdArgument) => {
      // arrange
      const { machine } = machineWith();

      // act
      const preparation = await prepareRun(
        { ...READY_REQUEST, processIdArgument },
        machine,
      );

      // assert
      expect(preparation).toEqual({
        prepared: false,
        reason:
          "prepare-run needs the process id of the shell that runs the e2e script as its first argument.",
      });
      expect(machine.activeRun.read).not.toHaveBeenCalled();
      expect(machine.answeringAppUrl).not.toHaveBeenCalled();
      expect(changesMadeBy(machine)).toEqual([]);
    },
  );

  it("names DATABASE_NAME when the dev database is not named", async () => {
    // arrange
    const { machine } = machineWith();

    // act
    const preparation = await prepareRun(
      { ...READY_REQUEST, devDatabaseName: undefined },
      machine,
    );

    // assert
    expect(preparation).toEqual({
      prepared: false,
      reason:
        "DATABASE_NAME is not set in the repo root .env. The e2e suite names its databases after the dev database.",
    });
    expect(machine.activeRun.read).not.toHaveBeenCalled();
    expect(machine.answeringAppUrl).not.toHaveBeenCalled();
    expect(changesMadeBy(machine)).toEqual([]);
  });

  it("names the cause when the databases cannot be set up, and leaves the storage alone", async () => {
    // arrange
    const { machine } = machineWith({
      setUpFailure: "Postgres is not reachable: the container is not running.",
    });

    // act
    const preparation = await prepareRun(READY_REQUEST, machine);

    // assert
    expect(preparation).toEqual({
      prepared: false,
      reason:
        "The e2e databases could not be prepared. Postgres is not reachable: the container is not running.",
    });
    expect(machine.resetStorage).not.toHaveBeenCalled();
  });
});
