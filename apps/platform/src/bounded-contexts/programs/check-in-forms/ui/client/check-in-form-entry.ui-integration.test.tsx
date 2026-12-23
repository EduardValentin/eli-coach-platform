// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { OwnCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { viewerIsIn } from "~test-support/program-reader";

import { CheckInFormEntry } from "./check-in-form-entry";

const PROGRAM_PATH = "/client/program";
const SENT_REASON = "You sent your check-in form.";

const OPEN: OwnCheckInFormView = {
  state: "form",
  now: "2026-12-08T12:00:00.000Z",
  dayOne: "2026-12-04T12:00:00.000Z",
  nextWeeklyCall: null,
  sentForms: [],
};

const DUE: OwnCheckInFormView = { ...OPEN, now: "2026-12-18T12:00:00.000Z" };

const SENT_WITH_A_CALL_AHEAD: OwnCheckInFormView = {
  ...OPEN,
  nextWeeklyCall: {
    id: "call-14-december",
    startsAt: "2026-12-14T08:00:00.000Z",
  },
  sentForms: [
    {
      weeklyCallId: "call-14-december",
      planWeek: 1,
      sentAt: "2026-12-08T10:00:00.000Z",
    },
  ],
};

const SENT_WITH_NO_CALL_AHEAD: OwnCheckInFormView = {
  ...OPEN,
  sentForms: [
    { weeklyCallId: null, planWeek: 1, sentAt: "2026-12-08T10:00:00.000Z" },
  ],
};

beforeEach(() => {
  viewerIsIn("Europe/Bucharest");
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderEntry(view: OwnCheckInFormView) {
  const router = createMemoryRouter(
    [
      {
        element: (
          <CheckInFormEntry href={CLIENT_CHECK_IN_FORM_PATH} view={view} />
        ),
        path: PROGRAM_PATH,
      },
      { element: <p>The form page</p>, path: CLIENT_CHECK_IN_FORM_PATH },
    ],
    { initialEntries: [PROGRAM_PATH] },
  );

  return {
    router,
    user: userEvent.setup(),
    ...render(<RouterProvider router={router} />),
  };
}

describe("the check-in form control on her Program page", () => {
  it("links to her check-in form while she can send", () => {
    // arrange, act
    renderEntry(OPEN);

    // assert
    expect(screen.getByRole("link", { name: "Check-in form" })).toHaveAttribute(
      "href",
      CLIENT_CHECK_IN_FORM_PATH,
    );
  });

  it("says her check-in form is due in the link that opens it", () => {
    // arrange, act
    renderEntry(DUE);

    // assert
    expect(
      screen.getByRole("link", { name: "Check-in form Due" }),
    ).toHaveAttribute("href", CLIENT_CHECK_IN_FORM_PATH);
  });

  it("says nothing of a due form while she can send but none is due", () => {
    // arrange, act
    renderEntry(OPEN);

    // assert
    expect(screen.getByRole("link")).toHaveAccessibleName("Check-in form");
    expect(screen.queryByText("Due")).not.toBeInTheDocument();
  });

  it("says nothing of a due form once her turn's form is sent", () => {
    // arrange, act
    renderEntry({
      ...DUE,
      sentForms: [
        {
          weeklyCallId: null,
          planWeek: 3,
          sentAt: "2026-12-18T10:00:00.000Z",
        },
      ],
    });

    // assert
    expect(screen.getByRole("button")).toHaveAccessibleName("Check-in form");
    expect(screen.queryByText("Due")).not.toBeInTheDocument();
  });

  it("cannot be operated while her turn's form is sent, and gives the reason on focus with her next weekly call's time in her time zone", async () => {
    // arrange
    const { router, user } = renderEntry(SENT_WITH_A_CALL_AHEAD);
    const control = screen.getByRole("button", { name: "Check-in form" });

    // act
    await user.tab();
    await user.keyboard("{Enter}");
    await user.click(control);

    // assert
    const reason = `${SENT_REASON} You can send the next one after your check-in call on Monday, 14 December 2026 at 10:00 AM — Europe/Bucharest (GMT+2).`;
    expect(control).toHaveAttribute("aria-disabled", "true");
    expect(control).toHaveFocus();
    expect(control).toHaveAccessibleDescription(reason);
    expect(router.state.location.pathname).toBe(PROGRAM_PATH);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("gives the first day of her next plan week when she has no weekly call ahead", async () => {
    // arrange
    const { user } = renderEntry(SENT_WITH_NO_CALL_AHEAD);

    // act
    await user.tab();

    // assert
    expect(
      screen.getByRole("button", { name: "Check-in form" }),
    ).toHaveAccessibleDescription(
      `${SENT_REASON} You can send the next one from 11 December.`,
    );
  });

  it("shows nothing before her program is published", () => {
    // arrange, act
    const { container } = renderEntry({ state: "no-form" });

    // assert
    expect(container).toBeEmptyDOMElement();
  });
});
