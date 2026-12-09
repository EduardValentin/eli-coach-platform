import { useEffect, useEffectEvent } from "react";

const isPageVisible = () => document.visibilityState === "visible";

export function useIntervalWhileVisible(
  callback: () => void,
  intervalMs: number | null,
): void {
  const callLatest = useEffectEvent(callback);

  useEffect(() => {
    if (intervalMs === null) {
      return;
    }

    let interval: ReturnType<typeof setInterval> | undefined;
    const restartWhileVisible = () => {
      clearInterval(interval);
      interval = isPageVisible()
        ? setInterval(callLatest, intervalMs)
        : undefined;
    };
    const followVisibility = () => {
      if (isPageVisible()) {
        callLatest();
      }
      restartWhileVisible();
    };

    restartWhileVisible();
    document.addEventListener("visibilitychange", followVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", followVisibility);
    };
  }, [intervalMs]);
}
