import { useEffect, useEffectEvent } from "react";

export function useIntervalWhileVisible(
  callback: () => void,
  intervalMs: number | null,
): void {
  const call = useEffectEvent(callback);

  useEffect(() => {
    if (intervalMs === null) {
      return;
    }

    let interval: ReturnType<typeof setInterval> | undefined;
    const keepCalling = () => {
      clearInterval(interval);
      interval =
        document.visibilityState === "visible"
          ? setInterval(call, intervalMs)
          : undefined;
    };
    const followVisibility = () => {
      if (document.visibilityState === "visible") {
        call();
      }
      keepCalling();
    };

    keepCalling();
    document.addEventListener("visibilitychange", followVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", followVisibility);
    };
  }, [intervalMs]);
}
