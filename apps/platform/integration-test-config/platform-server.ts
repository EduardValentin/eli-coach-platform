import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, rmSync, type WriteStream } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const platformDirectory = resolve(currentDirectory, "..");

/** The command a deployed container runs — see docker/Dockerfile.react-router. */
const SERVER_ENTRY_PATH = "server.mjs";
const SERVER_BUILD_PATH = "build/server/index.js";
/**
 * The rig's seam for the wall clock and for scheduled work, loaded before a
 * single application module is. It is named here and nowhere else — no
 * production script, Dockerfile or build step passes it — so the deployed
 * command stays exactly what the container runs, plus a preload only a test
 * rig can ask for.
 */
const SERVER_CLOCK_PRELOAD_URL = pathToFileURL(
  join(currentDirectory, "server-clock-preload.mjs"),
).href;

const READINESS_TIMEOUT_MS = 60_000;
const READINESS_POLL_INTERVAL_MS = 100;
const SHUTDOWN_GRACE_MS = 5_000;
/** Bounds the SIGKILL fallback itself, so stop() cannot hang forever behind
 * an OS that never delivers the "exit" event for a killed process. */
const FORCE_KILL_GRACE_MS = 5_000;
/** Enough to carry a stack trace and the requests around it into a failure. */
const RETAINED_OUTPUT_LINES = 60;
/** One retry only: a port collision right after `reserveFreePort` is a race
 * with another process, not a systemic failure worth looping on. */
const PORT_COLLISION_RETRY_LIMIT = 1;
/** A clock instruction is a single IPC message the child answers immediately;
 * anything slower means the child is gone or never loaded the preload. */
const CLOCK_ACKNOWLEDGEMENT_TIMEOUT_MS = 5_000;
/** A run of the scheduled work is answered when the work is done, and one
 * email attempt alone may wait ten seconds for the email service. */
const SCHEDULED_WORK_ACKNOWLEDGEMENT_TIMEOUT_MS = 60_000;

type ProcessExit = {
  code: number | null;
  signal: NodeJS.Signals | null;
};

type Instruction =
  | { iso: string; type: "set-clock" }
  | { type: "reset-clock" }
  | { type: "run-scheduled-work" };

type Acknowledgement = {
  /** Why the child could not do as instructed, when it could not. */
  failure?: string;
  id: number;
  type: "clock-ack" | "scheduled-work-ack";
};

const ACKNOWLEDGEMENT_OF: Record<
  Instruction["type"],
  { type: Acknowledgement["type"]; withinMs: number }
> = {
  "reset-clock": {
    type: "clock-ack",
    withinMs: CLOCK_ACKNOWLEDGEMENT_TIMEOUT_MS,
  },
  "run-scheduled-work": {
    type: "scheduled-work-ack",
    withinMs: SCHEDULED_WORK_ACKNOWLEDGEMENT_TIMEOUT_MS,
  },
  "set-clock": {
    type: "clock-ack",
    withinMs: CLOCK_ACKNOWLEDGEMENT_TIMEOUT_MS,
  },
};

export type PlatformServerOptions = {
  /** Complete at spawn: a deployed instance never learns anything later. */
  environment: NodeJS.ProcessEnv;
};

/**
 * The application as it is deployed: the production build, served by the same
 * entry the container's CMD names, in its own process, reached over HTTP.
 * Nothing here imports the application, so nothing here can assemble a version
 * of it that no deployment would produce.
 */
export class PlatformServer {
  private child: ChildProcess | null = null;
  private exit: ProcessExit | null = null;
  private spawnError: Error | null = null;
  private logFilePath: string | null = null;
  private logStream: WriteStream | null = null;
  private port: number | null = null;
  private listening = false;
  private startupOutput = "";
  private readonly retainedOutput: string[] = [];
  private wholeOutput = "";
  private readonly exitGuard = (): void => this.forceCleanupOnProcessExit();
  /** Correlates each instruction with the acknowledgement it awaits. */
  private lastInstructionId = 0;

  constructor(private readonly options: PlatformServerOptions) {}

  async start(): Promise<void> {
    // A worker that dies (an uncaught rejection, a forced kill from the test
    // runner) must not leave the child process — or its mkdtemp log
    // directory — behind. `process.on("exit")` runs only synchronous work,
    // which is exactly what a best-effort SIGKILL and an `rmSync` are.
    process.on("exit", this.exitGuard);

    try {
      for (
        let attempt = 0;
        attempt <= PORT_COLLISION_RETRY_LIMIT;
        attempt += 1
      ) {
        const startedOnAPortThatWasStillFree =
          await this.spawnAndWaitUntilReady();

        if (startedOnAPortThatWasStillFree) {
          return;
        }
      }

      throw new Error(
        `The platform server could not bind a port after ${
          PORT_COLLISION_RETRY_LIMIT + 1
        } attempt(s).${this.describeOutput()}`,
      );
    } catch (error) {
      // start() failed, so stop() — the guard's usual removal point — will
      // never run. Drop the listener here instead of leaking one per failed
      // attempt across a test run.
      process.off("exit", this.exitGuard);
      throw error;
    }
  }

  /**
   * The same request, over the wire. Only the origin is replaced: a suite
   * addresses the application by the base path it is deployed under, and the
   * port it happened to be given is not part of what a test is describing.
   *
   * Redirects are not followed, so a redirect stays an assertable answer
   * rather than becoming whatever it points at.
   */
  async send(request: Request): Promise<Response> {
    const target = new URL(request.url);
    const carriesABody = request.method !== "GET" && request.method !== "HEAD";

    try {
      return await fetch(`${this.origin()}${target.pathname}${target.search}`, {
        body: carriesABody ? await request.arrayBuffer() : undefined,
        headers: request.headers,
        method: request.method,
        redirect: "manual",
      });
    } catch (error) {
      throw new Error(
        `The platform server did not answer ${request.method} ${target.pathname}.${this.describeOutput()}`,
        { cause: error },
      );
    }
  }

  /**
   * Holds the application's wall clock at `instant`. Only `Date` moves — the
   * instance keeps serving on real timers — which is the out-of-process form
   * of `vi.useFakeTimers({ toFake: ["Date"] })`.
   */
  async setClock(instant: Date): Promise<void> {
    if (Number.isNaN(instant.getTime())) {
      throw new Error("The platform server cannot be set to an invalid date.");
    }

    await this.instruct({ iso: instant.toISOString(), type: "set-clock" });
  }

  /**
   * Everything the application has written to stdout and stderr since it
   * started, as far as it has reached this process: what an operator's log
   * collector would hold.
   */
  output(): string {
    return this.wholeOutput;
  }

  /** Hands the application back the real wall clock. */
  async resetClock(): Promise<void> {
    await this.instruct({ type: "reset-clock" });
  }

  /**
   * Runs each of the application's scheduled works once, now, and answers when
   * all are done. Real time never starts them here: the instance sets the same
   * timers a deployed one does, and the preload holds them, so a case decides
   * at which clock a run happens.
   */
  async runScheduledWork(): Promise<void> {
    await this.instruct({ type: "run-scheduled-work" });
  }

  async stop(): Promise<void> {
    const child = this.child;

    this.child = null;

    if (child?.connected) {
      child.disconnect();
    }

    if (child && this.exit === null) {
      child.kill("SIGTERM");
      await this.waitUntilStopped(child);
    }

    process.off("exit", this.exitGuard);
    this.logStream?.end();
    this.logStream = null;
    this.exit = null;
    this.spawnError = null;
    this.port = null;
  }

  /**
   * Spawns the child on a freshly reserved port and waits for readiness.
   * Returns `false` — instead of throwing — only for the one condition worth
   * retrying: the child exited immediately with output naming a port
   * collision, which means another process won the reservation race between
   * `reserveFreePort` returning and this process binding it.
   */
  private async spawnAndWaitUntilReady(): Promise<boolean> {
    this.port = await reserveFreePort();
    this.exit = null;
    this.spawnError = null;
    this.retainedOutput.length = 0;
    this.wholeOutput = "";
    this.listening = false;
    this.startupOutput = "";
    this.logFilePath = join(
      await mkdtemp(join(tmpdir(), "eli-coach-platform-integration-server-")),
      "server.log",
    );
    this.logStream = createWriteStream(this.logFilePath);

    this.child = spawn(
      process.execPath,
      [
        "--import",
        SERVER_CLOCK_PRELOAD_URL,
        SERVER_ENTRY_PATH,
        SERVER_BUILD_PATH,
      ],
      {
        cwd: platformDirectory,
        env: { ...this.options.environment, PORT: String(this.port) },
        // The fourth slot is the IPC channel the preload listens on; the
        // application itself neither opens nor reads it.
        stdio: ["ignore", "pipe", "pipe", "ipc"],
      },
    );
    this.child.stdout?.on("data", (chunk: Buffer) => {
      this.record(chunk);
      this.noticeListeningAnnouncement(chunk);
    });
    this.child.stderr?.on("data", (chunk: Buffer) => this.record(chunk));
    this.child.on("exit", (code, signal) => {
      this.exit = { code, signal };
    });
    // `spawn` itself never rejects — a bad binary path or a permissions
    // failure surfaces here instead, after the process has already been
    // handed back. Without this listener that failure is silent until the
    // 60s readiness timeout expires and reports a generic "not ready".
    this.child.on("error", (error) => {
      this.spawnError = error;
    });

    try {
      await this.waitUntilReady();

      return true;
    } catch (error) {
      if (this.isPortCollision()) {
        return false;
      }

      throw error;
    }
  }

  /**
   * Sends one instruction and waits for the child to say it has done it, so a
   * request made straight afterwards cannot race the change.
   */
  private async instruct(instruction: Instruction): Promise<void> {
    const child = this.child;

    if (!child?.connected) {
      throw new Error(
        `The platform server is not running, so it cannot be instructed (${instruction.type}).`,
      );
    }

    this.lastInstructionId += 1;

    const id = this.lastInstructionId;
    const awaited = ACKNOWLEDGEMENT_OF[instruction.type];

    await new Promise<void>((resolveAcknowledgement, rejectAcknowledgement) => {
      const timeout = setTimeout(() => {
        settle();
        rejectAcknowledgement(
          new Error(
            `The platform server did not acknowledge ${instruction.type} within ${awaited.withinMs}ms.${this.describeOutput()}`,
          ),
        );
      }, awaited.withinMs);
      const onAcknowledgement = (message: unknown): void => {
        const acknowledgement = message as Partial<Acknowledgement>;

        if (
          acknowledgement?.type !== awaited.type ||
          acknowledgement.id !== id
        ) {
          return;
        }

        settle();

        if (acknowledgement.failure === undefined) {
          resolveAcknowledgement();
        } else {
          rejectAcknowledgement(
            new Error(
              `The platform server could not ${instruction.type}: ${acknowledgement.failure}`,
            ),
          );
        }
      };
      const settle = (): void => {
        clearTimeout(timeout);
        child.off("message", onAcknowledgement);
      };

      child.on("message", onAcknowledgement);
      child.send({ ...instruction, id }, (error) => {
        if (error) {
          settle();
          rejectAcknowledgement(error);
        }
      });
    });
  }

  private isPortCollision(): boolean {
    if (this.exit === null || this.exit.code === 0) {
      return false;
    }

    return /EADDRINUSE/i.test(this.retainedOutput.join("\n"));
  }

  private origin(): string {
    if (this.port === null) {
      throw new Error("The platform server has not been started.");
    }

    return `http://127.0.0.1:${this.port}`;
  }

  private async waitUntilReady(): Promise<void> {
    const deadline = Date.now() + READINESS_TIMEOUT_MS;

    while (Date.now() < deadline) {
      if (this.spawnError) {
        throw new Error(
          `The platform server failed to start: ${this.spawnError.message}.${this.describeOutput()}`,
          { cause: this.spawnError },
        );
      }

      if (this.exit) {
        throw new Error(
          `The platform server exited before it was ready (${describeExit(this.exit)}).${this.describeOutput()}`,
        );
      }

      // Readiness is the application's own answer about its dependencies, so
      // waiting for it is waiting for the database to be reachable too. Until
      // this child says it is listening, a 200 on the port may come from
      // another suite's server that took the same port first.
      if (this.listening && (await this.probeReadiness()) === 200) {
        return;
      }

      await wait(READINESS_POLL_INTERVAL_MS);
    }

    throw new Error(
      `The platform server was still not ready after ${READINESS_TIMEOUT_MS}ms.${this.describeOutput()}`,
    );
  }

  private async probeReadiness(): Promise<number | null> {
    try {
      const response = await fetch(`${this.origin()}/readyz`);

      return response.status;
    } catch {
      // Not listening yet.
      return null;
    }
  }

  private async waitUntilStopped(child: ChildProcess): Promise<void> {
    const deadline = Date.now() + SHUTDOWN_GRACE_MS;

    while (this.exit === null && Date.now() < deadline) {
      await wait(READINESS_POLL_INTERVAL_MS);
    }

    if (this.exit === null) {
      child.kill("SIGKILL");
      await this.waitUntilForceKilled();
    }
  }

  /**
   * SIGKILL cannot be caught, but the "exit" event that reports it is still
   * asynchronous, so stop() must wait for it rather than assume the process
   * is already gone the instant `kill` returns. Bounded so a stuck kernel
   * cannot hang the caller forever.
   */
  private async waitUntilForceKilled(): Promise<void> {
    const deadline = Date.now() + FORCE_KILL_GRACE_MS;

    while (this.exit === null && Date.now() < deadline) {
      await wait(READINESS_POLL_INTERVAL_MS);
    }

    if (this.exit === null) {
      throw new Error(
        `The platform server did not exit within ${FORCE_KILL_GRACE_MS}ms of SIGKILL.${this.describeOutput()}`,
      );
    }
  }

  /**
   * The `process.on("exit")` handler. Synchronous only — Node does not run
   * async work queued from this event — so this is a best-effort SIGKILL plus
   * an `rmSync` of the log directory, not the graceful path `stop()` takes.
   */
  private forceCleanupOnProcessExit(): void {
    if (this.child && this.exit === null) {
      this.child.kill("SIGKILL");
    }

    if (this.logFilePath) {
      rmSync(dirname(this.logFilePath), { force: true, recursive: true });
    }
  }

  private record(chunk: Buffer): void {
    const output = chunk.toString();

    this.logStream?.write(output);
    this.wholeOutput += output;
    this.retainedOutput.push(...output.split("\n"));
    this.retainedOutput.splice(
      0,
      Math.max(this.retainedOutput.length - RETAINED_OUTPUT_LINES, 0),
    );
  }

  /**
   * Watches stdout until the child prints the line `server.mjs` writes once it
   * holds the port. Output is kept whole until then, so the line is found even
   * when it arrives split across chunks.
   */
  private noticeListeningAnnouncement(chunk: Buffer): void {
    if (this.listening) {
      return;
    }

    this.startupOutput += chunk.toString();
    this.listening = this.startupOutput
      .split("\n")
      .includes(`[platform] http://localhost:${this.port}`);
  }

  private describeOutput(): string {
    const tail = this.retainedOutput
      .filter((line) => line.trim().length > 0)
      .join("\n");

    return `\n\nLast lines of ${this.logFilePath}:\n${tail}`;
  }
}

function describeExit(exit: ProcessExit): string {
  return exit.signal ? `signal ${exit.signal}` : `code ${exit.code}`;
}

/**
 * Suites run in separate processes and must not collide on a port. The kernel
 * hands out a free one and it is released again immediately, so a suite in
 * another process can be handed the same port before this child binds it; the
 * child then exits on EADDRINUSE without announcing that it listens, and the
 * spawn is retried on a new port.
 */
async function reserveFreePort(): Promise<number> {
  return new Promise((resolvePort, rejectPort) => {
    const probe = createServer();

    probe.on("error", rejectPort);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();

      if (address === null || typeof address === "string") {
        probe.close(() => rejectPort(new Error("No port was assigned.")));

        return;
      }

      probe.close(() => resolvePort(address.port));
    });
  });
}
