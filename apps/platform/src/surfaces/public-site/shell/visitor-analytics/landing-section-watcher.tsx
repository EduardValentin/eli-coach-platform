import { useEffect } from "react";

import {
  sendVisitorEvent,
  type VisitorEvent,
} from "~/shared/visitor-analytics/visitor-events";

import { createSectionStays, SECTION_HOLD_MS } from "./section-stays";

const SECTION_NAME_ATTRIBUTE = "data-visitor-section";
// Everything above the bottom edge counts as in view, so the last section is
// whole only at the end of the page. The pixel below absorbs scroll rounding.
const PAGE_END_MARGIN = "100000px 0px 1px 0px";

export function LandingSectionWatcher(): null {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      return;
    }

    const stays = createSectionStays();
    const sections = Array.from(
      document.querySelectorAll(`[${SECTION_NAME_ATTRIBUTE}]`),
    );
    const lastSection = sections.at(-1);
    // Neighbouring sections can overlap, so more than one can sit on the line.
    const sectionsOnMiddleLine = new Set<Element>();
    let isAtPageEnd = false;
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
    const noteMiddleSection = () => {
      // On a tall screen the page ends before its last section reaches the middle.
      const onMiddleLine = isAtPageEnd
        ? lastSection
        : Array.from(sectionsOnMiddleLine).at(-1);
      const section =
        onMiddleLine?.getAttribute(SECTION_NAME_ATTRIBUTE) ?? null;

      if (section === middleSection) {
        return;
      }

      middleSection = section;
      stays.middleMovedTo(section);
      startHoldWhileVisible();
    };
    const middleLineObserver = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (isIntersecting) {
            sectionsOnMiddleLine.add(target);
          } else {
            sectionsOnMiddleLine.delete(target);
          }
        }

        noteMiddleSection();
      },
      { rootMargin: "-50% 0px -50% 0px", threshold: 0 },
    );
    const pageEndObserver = new IntersectionObserver(
      (entries) => {
        isAtPageEnd = entries.at(-1)?.intersectionRatio === 1;
        noteMiddleSection();
      },
      { rootMargin: PAGE_END_MARGIN, threshold: 1 },
    );

    sections.forEach((section) => middleLineObserver.observe(section));

    if (lastSection !== undefined) {
      pageEndObserver.observe(lastSection);
    }

    document.addEventListener("visibilitychange", noteVisibility);

    return () => {
      middleLineObserver.disconnect();
      pageEndObserver.disconnect();
      clearTimeout(hold);
      document.removeEventListener("visibilitychange", noteVisibility);
      send(stays.left(performance.now()));
    };
  }, []);

  return null;
}
