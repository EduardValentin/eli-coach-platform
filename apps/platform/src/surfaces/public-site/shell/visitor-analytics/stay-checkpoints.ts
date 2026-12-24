import { useEffect } from "react";

import { sendVisitorEvent } from "~/shared/visitor-analytics/visitor-events";

const CHECKPOINT_NAMES = new Map([
  [15, "Stayed 15 seconds"],
  [30, "Stayed 30 seconds"],
  [60, "Stayed 1 minute"],
  [120, "Stayed 2 minutes"],
  [300, "Stayed 5 minutes"],
]);

export function useStayCheckpoints(pathname: string): void {
  useEffect(() => {
    let visibleSeconds = 0;
    let interval: ReturnType<typeof setInterval> | undefined;

    const countSecond = () => {
      visibleSeconds += 1;
      const name = CHECKPOINT_NAMES.get(visibleSeconds);

      if (name !== undefined) {
        sendVisitorEvent({ name });
      }
    };
    const countWhileVisible = () => {
      clearInterval(interval);
      interval =
        document.visibilityState === "visible"
          ? setInterval(countSecond, 1000)
          : undefined;
    };

    countWhileVisible();
    document.addEventListener("visibilitychange", countWhileVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", countWhileVisible);
    };
  }, [pathname]);
}
