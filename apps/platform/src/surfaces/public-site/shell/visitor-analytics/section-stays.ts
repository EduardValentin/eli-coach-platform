import type { VisitorEvent } from "~/shared/visitor-analytics/visitor-events";

export type SectionStays = {
  middleMovedTo(move: { section: string | null; at: number }): void;
  holdElapsed(at: number): VisitorEvent[];
  hidden(at: number): VisitorEvent[];
  shown(at: number): void;
  left(at: number): VisitorEvent[];
};

export const SECTION_HOLD_MS = 1000;

const OPENING_SECTION = "Hero";
const SHORTEST_REPORTED_STAY_SECONDS = 2;
const LONGEST_REPORTED_STAY_SECONDS = 600;
const MAX_TIME_SIGNALS = 20;

export function createSectionStays(): SectionStays {
  const reachedSections = new Set<string>();
  let currentSection: string | null = null;
  let stayStartedAt: number | null = null;
  let sectionHoldingTheMiddle: string | null = null;
  let timeSignalCount = 0;

  const endStay = (at: number): VisitorEvent[] => {
    if (currentSection === null || stayStartedAt === null) {
      return [];
    }

    const seconds = Math.min(
      Math.floor((at - stayStartedAt) / 1000),
      LONGEST_REPORTED_STAY_SECONDS,
    );
    stayStartedAt = null;

    if (
      seconds < SHORTEST_REPORTED_STAY_SECONDS ||
      timeSignalCount >= MAX_TIME_SIGNALS
    ) {
      return [];
    }

    timeSignalCount += 1;

    return [{ name: `Section time: ${currentSection}`, data: { seconds } }];
  };

  // Hero time is reported only when the visitor moves on, so opening the page
  // and closing it stays a bounce.
  const endStayWithoutMovingOn = (at: number): VisitorEvent[] => {
    if (currentSection === OPENING_SECTION) {
      stayStartedAt = null;
      return [];
    }

    return endStay(at);
  };

  return {
    middleMovedTo({ section }) {
      sectionHoldingTheMiddle = section === currentSection ? null : section;
    },

    holdElapsed(at) {
      if (sectionHoldingTheMiddle === null) {
        return [];
      }

      const events = endStay(at);
      currentSection = sectionHoldingTheMiddle;
      stayStartedAt = at;
      sectionHoldingTheMiddle = null;

      if (
        currentSection !== OPENING_SECTION &&
        !reachedSections.has(currentSection)
      ) {
        reachedSections.add(currentSection);
        events.push({ name: `Section reached: ${currentSection}` });
      }

      return events;
    },

    hidden: endStayWithoutMovingOn,

    shown(at) {
      if (currentSection !== null) {
        stayStartedAt = at;
      }
    },

    left: endStayWithoutMovingOn,
  };
}
