import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

export const HOVER_CARD_OPEN_DELAY_MS = 150;

/** What a screen reader reads of an element: its text without what is hidden from it. */
export function spokenText(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => {
    hidden.remove();
  });

  return copy.textContent ?? "";
}

/** Testing Library settles each action on a timer that it advances only when it sees Jest's fake timers. */
export function userOnFakeTimers() {
  const advanceTimers = (ms: number) => vi.advanceTimersByTime(ms);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("jest", { advanceTimersByTime: advanceTimers });

  return userEvent.setup({ advanceTimers });
}

export function weekSection(): HTMLElement {
  return screen.getByRole("region", { name: /^Plan week \d+ of \d+$/ });
}

export function weekHeading(): HTMLElement {
  return within(weekSection()).getByRole("heading", { level: 2 });
}

export function timelineWeek(weekOfPlan: number): HTMLElement {
  return within(screen.getByRole("toolbar", { name: "Plan weeks" })).getByRole(
    "button",
    { name: new RegExp(`Week ${weekOfPlan} of \\d+,`) },
  );
}

export function viewerIsIn(timeZone: string): void {
  const actual = new Intl.DateTimeFormat().resolvedOptions();

  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    ...actual,
    timeZone,
  });
}
