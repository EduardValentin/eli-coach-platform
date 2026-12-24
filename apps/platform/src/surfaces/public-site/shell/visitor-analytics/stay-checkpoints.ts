import { useEffect } from "react";

import { sendVisitorEvent } from "~/shared/visitor-analytics/visitor-events";

const CHECKPOINTS = [
  { name: "Stayed 15 seconds", visibleMs: 15_000 },
  { name: "Stayed 30 seconds", visibleMs: 30_000 },
  { name: "Stayed 1 minute", visibleMs: 60_000 },
  { name: "Stayed 2 minutes", visibleMs: 120_000 },
  { name: "Stayed 5 minutes", visibleMs: 300_000 },
];

export function useStayCheckpoints(pathname: string): void {
  useEffect(() => {
    const remainingCheckpoints = [...CHECKPOINTS];
    let visibleMs = 0;
    let stopCounting = () => {};

    const countToNextCheckpoint = () => {
      const [checkpoint] = remainingCheckpoints;

      if (checkpoint === undefined) {
        stopCounting = () => {};
        return;
      }

      const startedAt = performance.now();
      const timer = setTimeout(() => {
        visibleMs = checkpoint.visibleMs;
        remainingCheckpoints.shift();
        sendVisitorEvent({ name: checkpoint.name });
        countToNextCheckpoint();
      }, checkpoint.visibleMs - visibleMs);

      stopCounting = () => {
        clearTimeout(timer);
        visibleMs = Math.min(
          visibleMs + performance.now() - startedAt,
          checkpoint.visibleMs,
        );
        stopCounting = () => {};
      };
    };
    const countWhileVisible = () => {
      stopCounting();

      if (document.visibilityState === "visible") {
        countToNextCheckpoint();
      }
    };

    countWhileVisible();
    document.addEventListener("visibilitychange", countWhileVisible);

    return () => {
      stopCounting();
      document.removeEventListener("visibilitychange", countWhileVisible);
    };
  }, [pathname]);
}
