// @vitest-environment jsdom

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sendVisitorEvent } from "~/shared/visitor-analytics/visitor-events";

import { LandingSectionWatcher } from "./landing-section-watcher";

vi.mock("~/shared/visitor-analytics/visitor-events", () => ({
  sendVisitorEvent: vi.fn(),
}));

const SECTION_NAMES = ["Hero", "Workouts", "Nutrition"];

const sectionObservers: IntersectionObserverStub[] = [];

class IntersectionObserverStub {
  readonly observed: Element[] = [];
  disconnect = vi.fn();
  unobserve = vi.fn();

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options: IntersectionObserverInit = {},
  ) {
    sectionObservers.push(this);
  }

  observe = (target: Element) => {
    this.observed.push(target);
  };

  takeRecords = () => [];
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(sendVisitorEvent).mockReset();
  vi.stubGlobal("IntersectionObserver", IntersectionObserverStub);
});

afterEach(() => {
  cleanup();
  sectionObservers.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "visibilityState");
});

describe("landing section watcher", () => {
  it("observes every marked section with the middle-line margin", () => {
    // act
    openLanding();

    // assert
    expect(sectionObservers).toHaveLength(1);
    expect(sectionObservers[0].options).toEqual({
      rootMargin: "-50% 0px -50% 0px",
      threshold: 0,
    });
    expect(sectionObservers[0].observed.map(sectionName)).toEqual(
      SECTION_NAMES,
    );
  });

  it("sends reached after a section holds the middle for a second", () => {
    // arrange
    openLanding();
    moveMiddleLine({ onto: "Workouts" });

    // act
    passMs(999);
    const sentBeforeASecond = sentEvents();
    passMs(1);

    // assert
    expect(sentBeforeASecond).toEqual([]);
    expect(sentEvents()).toEqual([{ name: "Section reached: Workouts" }]);
  });

  it("sends nothing for a section crossed faster", () => {
    // arrange
    openLanding();
    moveMiddleLine({ onto: "Hero" });
    passMs(5000);

    // act
    moveMiddleLine({ off: "Hero", onto: "Workouts" });
    passMs(600);
    moveMiddleLine({ off: "Workouts", onto: "Nutrition" });
    passMs(1000);

    // assert
    expect(sentEvents()).toEqual([
      { name: "Section time: Hero", data: { seconds: 5 } },
      { name: "Section reached: Nutrition" },
    ]);
  });

  it("follows the middle line back up the page", () => {
    // arrange
    openLanding();
    moveMiddleLine({ onto: "Workouts" });
    passMs(5000);
    moveMiddleLine({ off: "Workouts", onto: "Nutrition" });
    passMs(5000);

    // act
    moveMiddleLine({ off: "Nutrition", onto: "Workouts" });
    passMs(1000);

    // assert
    expect(sentEvents()).toEqual([
      { name: "Section reached: Workouts" },
      { name: "Section time: Workouts", data: { seconds: 5 } },
      { name: "Section reached: Nutrition" },
      { name: "Section time: Nutrition", data: { seconds: 5 } },
    ]);
  });

  it("keeps a section's hold when the section it overlaps leaves the middle line", () => {
    // arrange
    openLanding();
    moveMiddleLine({ onto: "Hero" });
    passMs(1000);
    moveMiddleLine({ onto: "Workouts" });
    passMs(600);

    // act
    moveMiddleLine({ off: "Hero" });
    passMs(400);

    // assert
    expect(sentEvents()).toEqual([{ name: "Section reached: Workouts" }]);
  });

  it("keeps the current section while the middle line is between sections", () => {
    // arrange
    openLanding();
    moveMiddleLine({ onto: "Workouts" });
    passMs(1000);

    // act
    moveMiddleLine({ off: "Workouts" });
    passMs(3000);
    moveMiddleLine({ onto: "Nutrition" });
    passMs(1000);

    // assert
    expect(sentEvents()).toEqual([
      { name: "Section reached: Workouts" },
      { name: "Section time: Workouts", data: { seconds: 4 } },
      { name: "Section reached: Nutrition" },
    ]);
  });

  it("sends the section's time when the tab is hidden", () => {
    // arrange
    openLanding();
    moveMiddleLine({ onto: "Workouts" });
    passMs(6000);

    // act
    changeVisibility("hidden");

    // assert
    expect(sentEvents()).toEqual([
      { name: "Section reached: Workouts" },
      { name: "Section time: Workouts", data: { seconds: 5 } },
    ]);
  });

  it("sends nothing for Hero when the tab is hidden", () => {
    // arrange
    openLanding();
    moveMiddleLine({ onto: "Hero" });
    passMs(6000);

    // act
    changeVisibility("hidden");

    // assert
    expect(sentEvents()).toEqual([]);
  });

  it("does not count hidden time toward a section", () => {
    // arrange
    openLanding();
    moveMiddleLine({ onto: "Workouts" });
    passMs(4000);
    changeVisibility("hidden");
    passMs(60_000);
    changeVisibility("visible");
    passMs(2000);

    // act
    moveMiddleLine({ off: "Workouts", onto: "Nutrition" });
    passMs(1000);

    // assert
    expect(sentEvents()).toEqual([
      { name: "Section reached: Workouts" },
      { name: "Section time: Workouts", data: { seconds: 3 } },
      { name: "Section time: Workouts", data: { seconds: 3 } },
      { name: "Section reached: Nutrition" },
    ]);
  });

  it("starts the hold again when the tab is shown", () => {
    // arrange
    openLanding();
    moveMiddleLine({ onto: "Workouts" });
    passMs(600);
    changeVisibility("hidden");
    passMs(60_000);
    changeVisibility("visible");

    // act
    passMs(999);
    const sentBeforeAVisibleSecond = sentEvents();
    passMs(1);

    // assert
    expect(sentBeforeAVisibleSecond).toEqual([]);
    expect(sentEvents()).toEqual([{ name: "Section reached: Workouts" }]);
  });

  it("waits for a tab opened in the background to be shown", () => {
    // arrange
    changeVisibility("hidden");
    openLanding();
    moveMiddleLine({ onto: "Workouts" });
    passMs(60_000);
    const sentWhileHidden = sentEvents();
    changeVisibility("visible");

    // act
    passMs(1000);

    // assert
    expect(sentWhileHidden).toEqual([]);
    expect(sentEvents()).toEqual([{ name: "Section reached: Workouts" }]);
  });

  it("sends the current section's time on unmount", () => {
    // arrange
    const { unmount } = openLanding();
    moveMiddleLine({ onto: "Workouts" });
    passMs(5000);
    const [observer] = sectionObservers;

    // act
    unmount();
    changeVisibility("hidden");
    passMs(60_000);

    // assert
    expect(sentEvents()).toEqual([
      { name: "Section reached: Workouts" },
      { name: "Section time: Workouts", data: { seconds: 4 } },
    ]);
    expect(observer.disconnect).toHaveBeenCalledTimes(1);
  });

  it("drops a hold still pending on unmount", () => {
    // arrange
    const { unmount } = openLanding();
    moveMiddleLine({ onto: "Workouts" });
    passMs(600);

    // act
    unmount();
    passMs(60_000);

    // assert
    expect(sentEvents()).toEqual([]);
  });

  it("does nothing without IntersectionObserver", () => {
    // arrange
    vi.unstubAllGlobals();

    // act
    const { unmount } = openLanding();
    changeVisibility("hidden");
    changeVisibility("visible");
    passMs(60_000);
    unmount();

    // assert
    expect(sentEvents()).toEqual([]);
  });
});

function openLanding() {
  return render(
    <>
      {SECTION_NAMES.map((name) => (
        <section data-visitor-section={name} key={name} />
      ))}
      <LandingSectionWatcher />
    </>,
  );
}

function moveMiddleLine(move: { off?: string; onto?: string }) {
  const [observer] = sectionObservers;
  const moved = [move.off, move.onto];
  const entries = observer.observed
    .filter((section) => moved.some((name) => name === sectionName(section)))
    .map(
      (section) =>
        ({
          isIntersecting: sectionName(section) === move.onto,
          target: section,
        }) as IntersectionObserverEntry,
    );

  act(() => {
    observer.callback(entries, observer as unknown as IntersectionObserver);
  });
}

function sectionName(section: Element) {
  return section.getAttribute("data-visitor-section");
}

function passMs(milliseconds: number) {
  act(() => vi.advanceTimersByTime(milliseconds));
}

function changeVisibility(visibilityState: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: visibilityState,
  });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

function sentEvents() {
  return vi.mocked(sendVisitorEvent).mock.calls.map(([event]) => event);
}
