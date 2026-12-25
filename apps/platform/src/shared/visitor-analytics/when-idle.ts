const LONGEST_WAIT_FOR_IDLE_MS = 2000;
const WAIT_WITHOUT_IDLE_CALLBACKS_MS = 200;

export function whenIdle(run: () => void): () => void {
  if ("requestIdleCallback" in window) {
    const idleCallback = window.requestIdleCallback(run, {
      timeout: LONGEST_WAIT_FOR_IDLE_MS,
    });

    return () => window.cancelIdleCallback(idleCallback);
  }

  const timer = setTimeout(run, WAIT_WITHOUT_IDLE_CALLBACKS_MS);

  return () => clearTimeout(timer);
}
