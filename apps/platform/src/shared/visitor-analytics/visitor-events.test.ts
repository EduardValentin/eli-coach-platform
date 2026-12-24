// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { UmamiPayload, UmamiTracker } from "./visitor-events";

const TRACKER_PROPS = {
  referrer: "https://x.example/?q=1",
  title: "Tracker title",
  url: "/raw?secret=1#tok",
  website: "11111111-1111-4111-8111-111111111111",
};

const track = vi.fn<UmamiTracker["track"]>();
const unhandledRejection = vi.fn();
let visitorEvents: typeof import("./visitor-events");

beforeEach(async () => {
  // The module remembers the open page, so each test loads it afresh.
  vi.resetModules();
  visitorEvents = await import("./visitor-events");
  track.mockReset().mockResolvedValue(undefined);
  unhandledRejection.mockReset();
  process.on("unhandledRejection", unhandledRejection);
  document.title = "Evoa";
  vi.stubGlobal("umami", { track });
});

afterEach(() => {
  process.off("unhandledRejection", unhandledRejection);
  vi.unstubAllGlobals();
});

describe("visitor events", () => {
  it("sends a named signal with the open page address, an empty referrer and the document title", () => {
    // arrange
    visitorEvents.openVisitorPage("/pricing");

    // act
    visitorEvents.sendVisitorEvent({
      data: { placement: "Pricing" },
      name: "Waitlist form started",
    });

    // assert
    expect(sentPayloads()).toStrictEqual([
      {
        ...TRACKER_PROPS,
        data: { placement: "Pricing" },
        name: "Waitlist form started",
        referrer: "",
        title: "Evoa",
        url: "/pricing",
      },
    ]);
  });

  it("sends nothing while no page is open", () => {
    // act
    visitorEvents.sendVisitorEvent({ name: "A" });
    visitorEvents.openVisitorPage("/");
    visitorEvents.flushVisitorEvents();

    // assert
    expect(track).not.toHaveBeenCalled();
  });

  it("sends nothing after the page is closed", () => {
    // arrange
    visitorEvents.openVisitorPage("/");
    visitorEvents.closeVisitorPage();

    // act
    visitorEvents.sendVisitorEvent({ name: "A" });

    // assert
    expect(track).not.toHaveBeenCalled();
  });

  it("holds signals raised before the tracker exists and sends them in order on flush", () => {
    // arrange
    vi.stubGlobal("umami", undefined);
    visitorEvents.openVisitorPage("/");
    visitorEvents.sendVisitorEvent({ name: "A" });
    visitorEvents.openVisitorPage("/pricing");
    document.title = "Pricing";
    visitorEvents.sendVisitorEvent({ name: "B" });
    visitorEvents.flushVisitorEvents();
    document.title = "Later";

    // act
    vi.stubGlobal("umami", { track });
    visitorEvents.flushVisitorEvents();
    visitorEvents.flushVisitorEvents();

    // assert
    expect(sentPayloads()).toStrictEqual([
      { ...TRACKER_PROPS, name: "A", referrer: "", title: "Evoa", url: "/" },
      {
        ...TRACKER_PROPS,
        name: "B",
        referrer: "",
        title: "Pricing",
        url: "/pricing",
      },
    ]);
  });

  it("keeps at most 20 waiting signals", () => {
    // arrange
    const names = Array.from({ length: 25 }, (_, index) => `Signal ${index}`);
    vi.stubGlobal("umami", undefined);
    visitorEvents.openVisitorPage("/");
    names.forEach((name) => visitorEvents.sendVisitorEvent({ name }));

    // act
    vi.stubGlobal("umami", { track });
    visitorEvents.flushVisitorEvents();

    // assert
    expect(sentPayloads().map(({ name }) => name)).toEqual(names.slice(0, 20));
  });

  it("drops waiting signals when the page is closed", () => {
    // arrange
    vi.stubGlobal("umami", undefined);
    visitorEvents.openVisitorPage("/");
    visitorEvents.sendVisitorEvent({ name: "A" });

    // act
    visitorEvents.closeVisitorPage();
    visitorEvents.openVisitorPage("/pricing");
    vi.stubGlobal("umami", { track });
    visitorEvents.flushVisitorEvents();

    // assert
    expect(track).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "rejects",
      fail: () => Promise.reject(new Error("Umami is down")),
    },
    {
      name: "throws",
      fail: () => {
        throw new Error("Umami is broken");
      },
    },
  ])("stays silent when the tracker $name", async ({ fail }) => {
    // arrange
    track.mockImplementation(fail);
    visitorEvents.openVisitorPage("/");

    // act
    visitorEvents.sendVisitorEvent({ name: "A" });
    await new Promise((resolve) => setTimeout(resolve, 0));

    // assert
    expect(track).toHaveBeenCalledTimes(1);
    expect(unhandledRejection).not.toHaveBeenCalled();
  });
});

function sentPayloads(): UmamiPayload[] {
  return track.mock.calls.map(([build]) => build(TRACKER_PROPS));
}
