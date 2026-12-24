// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { configureAxe } from "vitest-axe";

import type {
  ClientCheckInFormsView,
  CoachSentCheckInFormRowView,
} from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import { coachCheckInFormPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { spokenText, viewerIsIn } from "~test-support/program-reader";

import { CheckInFormsSection } from "./check-in-forms-section";

const axe = configureAxe({ rules: { "color-contrast": { enabled: false } } });

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const LATEST = new Date("2026-12-08T16:42:00.000Z");
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DUE: ClientCheckInFormsView["expectation"] = {
  status: "due-since",
  day: "2026-12-22",
};

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
});

beforeEach(() => {
  viewerIsIn("Europe/Bucharest");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function weeklyForms(count: number): ClientCheckInFormsView["forms"] {
  return Array.from({ length: count }, (_, index) => ({
    id: `form-${index + 1}`,
    sentAt: new Date(LATEST.getTime() - index * WEEK_MS).toISOString(),
    isNew: false,
    reportsPain: false,
  }));
}

function openedFormSentAt(sentAt: string): CoachSentCheckInFormRowView {
  return { id: "form-1", sentAt, isNew: false, reportsPain: false };
}

function renderSection(
  view: Partial<ClientCheckInFormsView>,
  gender: "female" | "male" = "female",
) {
  const router = createMemoryRouter([
    {
      element: (
        <CheckInFormsSection
          client={{ clientId: CLIENT_ID, gender }}
          view={{ forms: [], expectation: { status: "nothing-due" }, ...view }}
        />
      ),
      path: "/",
    },
  ]);

  return render(<RouterProvider router={router} />);
}

function section(): HTMLElement {
  return screen.getByRole("region", { name: "Check-in forms" });
}

describe("the check-in forms section of a client's page", () => {
  it("says since when a form is due above her forms, newest first, each a link named by its day", () => {
    // arrange, act
    renderSection({ forms: weeklyForms(3), expectation: DUE });

    // assert
    expect(section()).toHaveTextContent(/Due since 22 December/);
    const rows = within(
      screen.getByRole("list", { name: "Check-in forms" }),
    ).getAllByRole("link");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Tuesday, 8 December 2026",
      "Tuesday, 1 December 2026",
      "Tuesday, 24 November 2026",
    ]);
    expect(rows[0]).toHaveAccessibleName("Tuesday, 8 December 2026");
    expect(rows[0]).toHaveAttribute(
      "href",
      coachCheckInFormPath({ clientId: CLIENT_ID, formId: "form-1" }),
    );
  });

  it("lists her forms alone while nothing is due", () => {
    // arrange, act
    renderSection({ forms: weeklyForms(2) });

    // assert
    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(section()).not.toHaveTextContent(/due/i);
  });

  it("shows the due line alone when her first form is due", () => {
    // arrange, act
    renderSection({ expectation: DUE });

    // assert
    expect(section()).toHaveTextContent(/Due since 22 December/);
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(section()).not.toHaveTextContent(/No check-in form/);
  });

  it.each([
    { sent: 5, shown: 5, control: null },
    { sent: 6, shown: 5, control: "Show 1 older form" },
    { sent: 8, shown: 5, control: "Show 3 older forms" },
  ])(
    "shows $shown of $sent forms, with the control $control",
    ({ sent, shown, control }) => {
      // arrange, act
      renderSection({ forms: weeklyForms(sent) });

      // assert
      expect(screen.getAllByRole("link")).toHaveLength(shown);
      const controls = screen.queryAllByRole("button");
      expect(controls.map((button) => button.textContent)).toEqual(
        control === null ? [] : [control],
      );
      for (const button of controls) {
        expect(button).toHaveAttribute("aria-expanded", "false");
        expect(button).toHaveAttribute(
          "aria-controls",
          screen.getByRole("list").id,
        );
      }
    },
  );

  it("reveals the older forms by keyboard with focus on the first of them, and hides them with focus on the control", async () => {
    // arrange
    const user = userEvent.setup();
    renderSection({ forms: weeklyForms(8) });
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
    const control = screen.getByRole("button", { name: "Show 3 older forms" });

    // act
    control.focus();
    await user.keyboard("{Enter}");
    const revealed = screen.getAllByRole("link");
    const focusedOnReveal = document.activeElement;
    const nameOnReveal = control.textContent;
    const expandedOnReveal = control.getAttribute("aria-expanded");
    await user.click(control);

    // assert
    expect(revealed).toHaveLength(8);
    expect(focusedOnReveal).toBe(revealed[5]);
    expect(nameOnReveal).toBe("Show latest 5");
    expect(expandedOnReveal).toBe("true");
    expect(screen.getAllByRole("link")).toHaveLength(5);
    expect(control).toHaveFocus();
    expect(control).toHaveAccessibleName("Show 3 older forms");
    expect(control).toHaveAttribute("aria-expanded", "false");
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    expect(scrollIntoView.mock.contexts).toEqual([control]);
  });

  it.each<{
    name: string;
    expectation: ClientCheckInFormsView["expectation"];
    gender: "female" | "male";
    sentence: string;
  }>([
    {
      name: "her first form is still ahead",
      expectation: { status: "first-due-on", day: "2027-01-07" },
      gender: "female",
      sentence: "No check-in form yet. The first is due on 7 January.",
    },
    {
      name: "her program is not published",
      expectation: { status: "awaiting-program" },
      gender: "female",
      sentence:
        "No check-in form yet. Forms start once her program is published.",
    },
    {
      name: "his program is not published",
      expectation: { status: "awaiting-program" },
      gender: "male",
      sentence:
        "No check-in form yet. Forms start once his program is published.",
    },
    {
      name: "coaching ended without a form",
      expectation: { status: "nothing-due" },
      gender: "female",
      sentence: "No check-in forms sent.",
    },
  ])("says so when $name", ({ expectation, gender, sentence }) => {
    // arrange, act
    renderSection({ expectation }, gender);

    // assert
    expect(spokenText(section())).toBe(`Check-in forms${sentence}`);
  });

  it("dates a form in the coach's zone and a due day as the day it is", () => {
    // arrange
    viewerIsIn("America/New_York");
    const lateEvening = [openedFormSentAt("2026-12-09T03:30:00.000Z")];

    // act
    const inNewYork = renderSection({ forms: lateEvening, expectation: DUE });
    const newYorkRow = screen.getByRole("link").textContent;
    const newYorkSection = section().textContent;
    inNewYork.unmount();
    viewerIsIn("Europe/Bucharest");
    renderSection({
      forms: [openedFormSentAt("2026-12-08T22:30:00.000Z")],
    });

    // assert
    expect(newYorkRow).toBe("Tuesday, 8 December 2026");
    expect(newYorkSection).toContain("since 22 December");
    expect(screen.getByRole("link")).toHaveAccessibleName(
      "Wednesday, 9 December 2026",
    );
  });

  it("passes the axe check with a form due and the older forms revealed", async () => {
    // arrange
    const { container } = renderSection({
      forms: weeklyForms(8),
      expectation: DUE,
    });
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Show 3 older forms" }));

    // act
    const { violations } = await axe(container);

    // assert
    expect(violations).toEqual([]);
  });
});
