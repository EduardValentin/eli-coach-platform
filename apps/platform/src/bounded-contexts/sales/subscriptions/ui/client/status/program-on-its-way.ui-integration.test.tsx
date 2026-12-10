// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CLIENT_PORTAL_PATH } from "~/bounded-contexts/access/public/paths";
import type { ProgramStatus } from "~/bounded-contexts/sales/subscriptions/public/program-status";

import { ProgramOnItsWay } from "./program-on-its-way";

const WORK_STARTS_ON = "2026-12-18T22:30:00.000Z";
const DETAILS_ASKED_LINE =
  "Eli needs a few more details from you before she builds it. Your dashboard has what she asked.";
const DASHBOARD_LINK = "Go to your dashboard";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function readerIsIn(timeZone: string) {
  const actual = new Intl.DateTimeFormat().resolvedOptions();

  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    ...actual,
    timeZone,
  });
}

function statusOf(
  kind: ProgramStatus["kind"],
  workStartsOn: string | null = null,
): ProgramStatus {
  return {
    kind,
    submittedAt: "2026-12-05T09:00:00.000Z",
    workStartsOn,
    startNowUntil: null,
  };
}

function renderOnItsWay(status: ProgramStatus | null) {
  const router = createMemoryRouter(
    [
      {
        element: (
          <ProgramOnItsWay dashboardHref={CLIENT_PORTAL_PATH} status={status} />
        ),
        path: "/client/program",
      },
    ],
    { initialEntries: ["/client/program"] },
  );

  return render(<RouterProvider router={router} />);
}

describe("the program page before anything is published", () => {
  it("says her program is on its way", () => {
    // arrange, act
    renderOnItsWay(statusOf("submitted"));

    // assert
    expect(screen.getByText("Your program is on its way")).toBeInTheDocument();
  });

  it.each([
    ["submitted", "Eli has your answers and will start on them soon."],
    [
      "in-review",
      "You'll see the next step here as soon as she has looked through your answers.",
    ],
    ["approved", "Eli is putting your program together."],
  ] as const)(
    "keeps the dashboard's line for a program she is not waiting to start (%s)",
    (kind, line) => {
      // arrange, act
      renderOnItsWay(statusOf(kind));

      // assert
      expect(screen.getByText(line)).toHaveAttribute(
        "data-parity",
        "awaited-line",
      );
      expect(
        screen.queryByRole("link", { name: DASHBOARD_LINK }),
      ).not.toBeInTheDocument();
    },
  );

  it("falls back to the coach building it when her status is unknown", () => {
    // arrange, act
    renderOnItsWay(null);

    // assert
    expect(
      screen.getByText("Your coach is building it from your answers."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: DASHBOARD_LINK }),
    ).not.toBeInTheDocument();
  });

  it("names the day Eli starts, in her own time zone, while she waits out her 14 days", () => {
    // arrange
    readerIsIn("Europe/Bucharest");

    // act
    renderOnItsWay(statusOf("submitted", WORK_STARTS_ON));

    // assert
    expect(
      screen.getByText(
        "Eli starts working on your program on 19 December, once your 14-day right of withdrawal has passed.",
      ),
    ).toHaveAttribute("data-parity", "awaited-line");
    expect(
      screen.queryByRole("link", { name: DASHBOARD_LINK }),
    ).not.toBeInTheDocument();
  });

  it.each([
    ["without waiting", null],
    ["while she also waits", WORK_STARTS_ON],
  ])(
    "sends her to her dashboard when Eli asked for details, %s",
    (_case, workStartsOn) => {
      // arrange, act
      renderOnItsWay(statusOf("needs-details", workStartsOn));

      // assert
      expect(screen.getByText(DETAILS_ASKED_LINE)).toHaveAttribute(
        "data-parity",
        "awaited-line",
      );
      const link = screen.getByRole("link", { name: DASHBOARD_LINK });
      expect(link).toHaveAttribute("href", CLIENT_PORTAL_PATH);
      expect(link).toHaveAttribute("data-parity", "go-to-dashboard");
    },
  );
});
