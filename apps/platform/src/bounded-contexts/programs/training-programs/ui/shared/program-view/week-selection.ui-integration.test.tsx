// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createBrowserRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { examplePublishedPage } from "~test-support/published-program-page";

import { programReadingOf } from "./program-reading";
import { ProgramViewer } from "./program-viewer";
import { useUrlWeekSelection } from "./week-selection";

const WEDNESDAY_16_DECEMBER = "2026-12-16T10:00:00.000Z";
const PAGE_PATH = "/program";
const PEEK_OPEN_DELAY_MS = 150;

let renderedRouter: ReturnType<typeof createBrowserRouter> | undefined;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  cleanup();
  renderedRouter?.dispose();
  renderedRouter = undefined;
  window.history.replaceState(null, "", "/");
});

describe("the week and day chosen on a program page", () => {
  it("are written into the address in place, keeping its other parameters, with no new history entry and no router navigation", async () => {
    // arrange
    const user = userEvent.setup();
    const pageRouter = await renderViewer(`${PAGE_PATH}?from=client`);
    const entries = window.history.length;

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));
    await user.click(screen.getByRole("tab", { name: /^Monday 21 December/ }));

    // assert
    expect(window.location.search).toBe("?from=client&week=3&day=mon");
    expect(window.history.length).toBe(entries);
    expect(pageRouter.state.location.search).toBe("?from=client");
  });

  it("leaves the week out of the address when the opening week is chosen", async () => {
    // arrange
    const user = userEvent.setup();
    await renderViewer(`${PAGE_PATH}?week=4`);

    // act
    await user.click(screen.getByRole("button", { name: "This week" }));

    // assert
    expect(weekHeading()).toHaveTextContent("Week 2 of 11");
    expect(window.location.search).toBe("");
  });

  it("drops the day from the address when another week is chosen", async () => {
    // arrange
    const user = userEvent.setup();
    await renderViewer(`${PAGE_PATH}?week=3&day=mon`);

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));

    // assert
    expect(window.location.search).toBe("?week=4");
  });

  it("follows a router navigation to the page with another week", async () => {
    // arrange
    const user = userEvent.setup();
    const pageRouter = await renderViewer(PAGE_PATH);
    await user.click(screen.getByRole("button", { name: "Next week" }));

    // act
    await act(() => pageRouter.navigate(`${PAGE_PATH}?week=5`));

    // assert
    expect(weekHeading()).toHaveTextContent("Week 5 of 11");
  });

  it("shows the week chosen on an entry again when Back returns to it", async () => {
    // arrange
    const user = userEvent.setup();
    const pageRouter = await renderViewer(PAGE_PATH);
    await user.click(screen.getByRole("button", { name: "Next week" }));
    await act(() => pageRouter.navigate(`${PAGE_PATH}?week=5`));

    // act
    await act(() => pageRouter.navigate(-1));

    // assert
    expect(
      await within(weekSection()).findByRole("heading", {
        level: 2,
        name: "Week 3 of 11",
      }),
    ).toBeInTheDocument();
  });
});

describe("a week chosen from the plan's timeline", () => {
  it.each([
    ["an unwritten block from a written one", "", 11],
    ["a written block from an unwritten one", "?week=11", 3],
  ])(
    "takes focus on its heading when it is in %s",
    async (_case, search, week) => {
      // arrange
      const user = userEvent.setup();
      Element.prototype.scrollIntoView = () => {};
      await renderViewer(`${PAGE_PATH}${search}`);

      // act
      await user.click(timelineWeek(week));

      // assert
      expect(weekHeading()).toHaveTextContent(`Week ${week} of 11`);
      expect(weekHeading()).toHaveFocus();
    },
  );

  it("closes the exercise detail on the first Escape right after a week is chosen from the timeline", async () => {
    // arrange
    Element.prototype.scrollIntoView = () => {};
    vi.stubGlobal("matchMedia", (query: string) => ({
      addEventListener: () => {},
      matches: false,
      media: query,
      removeEventListener: () => {},
    }));
    await renderViewer(`${PAGE_PATH}?week=5`);
    const user = userOnFakeTimers();

    // act
    await user.click(timelineWeek(2));
    const exerciseName = within(weekSection()).getByRole("button", {
      name: /^Treadmill walk/,
    });
    await user.click(exerciseName);
    await act(() => vi.advanceTimersByTime(PEEK_OPEN_DELAY_MS));
    await user.keyboard("{Escape}");

    // assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(exerciseName).toHaveFocus();
  });
});

describe("This week", () => {
  it("puts focus on the current week's heading when it returns from an unwritten block", async () => {
    // arrange
    const user = userEvent.setup();
    await renderViewer(`${PAGE_PATH}?week=11`);

    // act
    await user.click(screen.getByRole("button", { name: "This week" }));

    // assert
    expect(weekHeading()).toHaveTextContent("Week 2 of 11");
    expect(weekHeading()).toHaveFocus();
  });
});

/** Testing Library settles each action on a timer that it advances only when it sees Jest's fake timers. */
function userOnFakeTimers() {
  const advanceTimers = (ms: number) => vi.advanceTimersByTime(ms);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("jest", { advanceTimersByTime: advanceTimers });

  return userEvent.setup({ advanceTimers });
}

function ProgramPage() {
  const page = examplePublishedPage({ now: WEDNESDAY_16_DECEMBER });

  return (
    <ProgramViewer
      planPlacement="before-week"
      planVoice="coach"
      reading={programReadingOf(page, "Europe/Bucharest")}
      selection={useUrlWeekSelection()}
      unwrittenDescription={() => "Not written yet."}
      versions={null}
    />
  );
}

async function renderViewer(address: string) {
  window.history.replaceState(null, "", address);
  const pageRouter = createBrowserRouter([
    { Component: ProgramPage, path: PAGE_PATH },
  ]);
  renderedRouter = pageRouter;

  render(<RouterProvider router={pageRouter} />);
  await screen.findByRole("heading", { level: 2, name: /^Week \d+ of 11$/ });

  return pageRouter;
}

function weekSection(): HTMLElement {
  return screen.getByRole("region", { name: /^Week \d+ of \d+$/ });
}

function timelineWeek(weekOfPlan: number): HTMLElement {
  return within(screen.getByRole("toolbar", { name: "Plan weeks" })).getByRole(
    "button",
    { name: new RegExp(`Week ${weekOfPlan} of 11,`) },
  );
}

function weekHeading(): HTMLElement {
  return within(weekSection()).getByRole("heading", { level: 2 });
}
