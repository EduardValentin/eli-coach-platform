import { useEffect } from "react";

import {
  sendVisitorEvent,
  type VisitorEvent,
} from "~/shared/visitor-analytics/visitor-events";

import { createSectionStays, SECTION_HOLD_MS } from "./section-stays";

const SECTION_NAME_ATTRIBUTE = "data-visitor-section";

export function LandingSectionWatcher(): null {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      return;
    }

    const stays = createSectionStays();
    // Neighbouring sections can overlap, so more than one can sit on the line.
    const sectionsOnMiddleLine = new Set<Element>();
    let middleSection: string | null = null;
    let hold: ReturnType<typeof setTimeout> | undefined;

    const send = (events: VisitorEvent[]) => {
      for (const event of events) {
        sendVisitorEvent(event);
      }
    };
    const startHoldWhileVisible = () => {
      clearTimeout(hold);
      hold =
        document.visibilityState === "visible"
          ? setTimeout(
              () => send(stays.holdElapsed(performance.now())),
              SECTION_HOLD_MS,
            )
          : undefined;
    };
    const noteVisibility = () => {
      if (document.visibilityState === "visible") {
        stays.shown(performance.now());
      } else {
        send(stays.hidden(performance.now()));
      }

      startHoldWhileVisible();
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (isIntersecting) {
            sectionsOnMiddleLine.add(target);
          } else {
            sectionsOnMiddleLine.delete(target);
          }
        }

        const section =
          Array.from(sectionsOnMiddleLine)
            .at(-1)
            ?.getAttribute(SECTION_NAME_ATTRIBUTE) ?? null;

        if (section === middleSection) {
          return;
        }

        middleSection = section;
        stays.middleMovedTo({ section, at: performance.now() });
        startHoldWhileVisible();
      },
      { rootMargin: "-50% 0px -50% 0px", threshold: 0 },
    );

    document
      .querySelectorAll(`[${SECTION_NAME_ATTRIBUTE}]`)
      .forEach((section) => observer.observe(section));
    document.addEventListener("visibilitychange", noteVisibility);

    return () => {
      observer.disconnect();
      clearTimeout(hold);
      document.removeEventListener("visibilitychange", noteVisibility);
      send(stays.left(performance.now()));
    };
  }, []);

  return null;
}
