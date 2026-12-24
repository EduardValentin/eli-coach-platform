/**
 * The wall-clock seam for the spawned application, injected by the integration
 * test rig alone (`platform-server.ts` passes this file to `node --import`).
 *
 * The application under test runs in its own process, so a suite cannot reach
 * its clock the way `vi.useFakeTimers({ toFake: ["Date"] })` reaches an
 * in-process one. This is that same seam, moved across the process boundary:
 * `Date` is replaced before a single application module is loaded, and the
 * suite drives it over the child's IPC channel.
 *
 * Only `Date` is controlled, exactly as `toFake: ["Date"]` does — timers,
 * sockets and every other real input keep running on real time, so the server
 * still answers requests, closes connections and shuts down normally while a
 * case holds its clock still.
 *
 * One kind of timer is the exception: the two that start the application's
 * scheduled work. Real time would start that work in the middle of some case,
 * at a clock the case never chose, so those timers are held and the work runs
 * when the suite asks for it instead.
 *
 * Nothing in production loads this file: no script, Dockerfile or build step
 * names it. Even so, it installs nothing unless it finds an IPC channel to be
 * driven from, so a stray load outside the rig leaves `Date` and the timers
 * untouched.
 */

/** The application function whose timers start its scheduled work. */
const SCHEDULED_WORK_STARTER = "startScheduledWork";

// A parent that did not ask for an IPC channel is not the rig, so there is
// nobody to take instructions from and nothing to install.
if (typeof process.send === "function") {
  installControllableDate();
  installScheduledWorkOnRequest();
}

function installControllableDate() {
  const RealDate = globalThis.Date;

  /** Milliseconds the application should read as "now", or `null` for real time. */
  let fixedTime = null;

  const currentInstant = () =>
    fixedTime === null ? new RealDate() : new RealDate(fixedTime);
  const now = () => (fixedTime === null ? RealDate.now() : fixedTime);

  // A proxy rather than a subclass: it keeps `Date.prototype`, `Date.parse`,
  // `Date.UTC`, `instanceof`, subclassing and the callable `Date()` form
  // exactly as they were, and changes only the two readings of "now".
  globalThis.Date = new Proxy(RealDate, {
    apply() {
      // `Date(...)` without `new` ignores its arguments and answers with the
      // current instant as a string.
      return currentInstant().toString();
    },
    construct(target, argumentsList, newTarget) {
      // Only the no-argument form asks for the current instant; every explicit
      // construction — a timestamp, an ISO string, a parsed row from the
      // database driver — is left alone.
      return Reflect.construct(
        target,
        argumentsList.length === 0 ? [now()] : argumentsList,
        newTarget,
      );
    },
    get(target, property, receiver) {
      return property === "now" ? now : Reflect.get(target, property, receiver);
    },
  });

  process.on("message", (message) => {
    if (typeof message !== "object" || message === null) {
      return;
    }

    if (message.type === "set-clock") {
      fixedTime = RealDate.parse(message.iso);
      acknowledge(message.id);

      return;
    }

    if (message.type === "reset-clock") {
      fixedTime = null;
      acknowledge(message.id);
    }
  });
}

function acknowledge(id) {
  process.send({ id, type: "clock-ack" });
}

function installScheduledWorkOnRequest() {
  const realSetTimeout = globalThis.setTimeout;
  const realSetInterval = globalThis.setInterval;

  /**
   * One entry per scheduled work: the function its first timer would have
   * called, and the one its interval would have repeated once that ran.
   */
  const heldWork = [];

  /** The entry whose first run is being called, while it sets its interval. */
  let startingWork = null;

  // Proxies for the reason `Date` is one: everything else about the two
  // functions, `util.promisify` support included, stays as it was.
  globalThis.setTimeout = new Proxy(realSetTimeout, {
    apply: function heldUnlessReal(target, thisArgument, argumentsList) {
      if (!isCalledByTheStarter(heldUnlessReal)) {
        return Reflect.apply(target, thisArgument, argumentsList);
      }

      heldWork.push({ firstRun: argumentsList[0], laterRun: null });

      return neverFiring(realSetTimeout(() => {}, 0));
    },
  });

  globalThis.setInterval = new Proxy(realSetInterval, {
    apply(target, thisArgument, argumentsList) {
      if (startingWork === null || startingWork.laterRun !== null) {
        return Reflect.apply(target, thisArgument, argumentsList);
      }

      startingWork.laterRun = argumentsList[0];

      return neverFiring(realSetInterval(() => {}, 0));
    },
  });

  /** Each held work once, as its timer would have: the first run, then the repeated one. */
  const runHeldWork = async () => {
    if (heldWork.length === 0) {
      throw new Error(
        `No timer was set by a function named ${SCHEDULED_WORK_STARTER}*, so there is no scheduled work to run. The build may no longer keep that name.`,
      );
    }

    await Promise.all(
      heldWork.map((work) => {
        if (work.laterRun !== null) {
          return awaitable(work.laterRun());
        }

        startingWork = work;

        try {
          return awaitable(work.firstRun());
        } finally {
          startingWork = null;
        }
      }),
    );
  };

  process.on("message", (message) => {
    if (message?.type !== "run-scheduled-work") {
      return;
    }

    runHeldWork().then(
      () => process.send({ id: message.id, type: "scheduled-work-ack" }),
      (error) =>
        process.send({
          failure: String(error?.stack ?? error),
          id: message.id,
          type: "scheduled-work-ack",
        }),
    );
  });
}

/**
 * Whether the function that called the replaced timer is the application's
 * starter. The build gives two functions that name, so the one that sets the
 * timers carries a suffix (`startScheduledWork$1`).
 */
function isCalledByTheStarter(replacedTimer) {
  const prepareStackTrace = Error.prepareStackTrace;
  const stackTraceLimit = Error.stackTraceLimit;
  const captured = {};

  Error.prepareStackTrace = (_error, callSites) => callSites;
  Error.stackTraceLimit = 1;

  try {
    // Leaves out the replaced timer's own frame, so the first one is its caller.
    Error.captureStackTrace(captured, replacedTimer);

    const [caller] = captured.stack;

    return (caller?.getFunctionName() ?? "").startsWith(SCHEDULED_WORK_STARTER);
  } finally {
    Error.prepareStackTrace = prepareStackTrace;
    Error.stackTraceLimit = stackTraceLimit;
  }
}

/** A real timer object for the caller to keep, already cancelled. */
function neverFiring(timer) {
  clearTimeout(timer);

  return timer;
}

/**
 * The application hands its timers functions that return the run's promise;
 * without one there is no telling when the run is done.
 */
function awaitable(run) {
  if (typeof run?.then !== "function") {
    throw new Error(
      "A scheduled work's timer function returned no promise, so its run cannot be waited for.",
    );
  }

  return run;
}
