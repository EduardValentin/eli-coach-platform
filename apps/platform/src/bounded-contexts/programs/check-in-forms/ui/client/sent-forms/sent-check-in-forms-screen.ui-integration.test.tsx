// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { OwnSentCheckInFormsView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";
import { viewerIsIn } from "~test-support/program-reader";

import { SentCheckInFormsScreen } from "./sent-check-in-forms-screen";

const LIST = "/client/program/check-in-forms";
const PROGRAM_PATH = "/client/program";

beforeEach(() => {
  viewerIsIn("Europe/Bucharest");
});

afterEach(cleanup);

function renderScreen(view: OwnSentCheckInFormsView) {
  const router = createMemoryRouter(
    [
      {
        element: (
          <SentCheckInFormsScreen programHref={PROGRAM_PATH} view={view} />
        ),
        path: LIST,
      },
    ],
    { initialEntries: [LIST] },
  );

  return render(<RouterProvider router={router} />);
}

function sentAt(...instants: string[]): OwnSentCheckInFormsView {
  return {
    forms: instants.map((instant, index) => ({
      id: `form-${index + 1}`,
      sentAt: instant,
    })),
  };
}

describe("the list of her sent check-in forms", () => {
  it("lists her forms under their months, each row a link named by its day and time", () => {
    // arrange
    const view = sentAt(
      "2026-12-19T16:42:00.000Z",
      "2026-12-19T07:05:00.000Z",
      "2026-12-11T05:15:00.000Z",
      "2026-11-28T15:10:00.000Z",
    );

    // act
    renderScreen(view);

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Sent check-in forms" }),
    ).toBeInTheDocument();
    const december = screen.getByRole("list", { name: "December 2026" });
    const november = screen.getByRole("list", { name: "November 2026" });
    expect(within(december).getAllByRole("listitem")).toHaveLength(3);
    expect(within(november).getAllByRole("listitem")).toHaveLength(1);
    const rows = screen.getAllByRole("link").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      "Saturday, 19 December 2026 at 6:42 PM",
      "Saturday, 19 December 2026 at 9:05 AM",
      "Friday, 11 December 2026 at 7:15 AM",
      "Saturday, 28 November 2026 at 5:10 PM",
    ]);
    expect(rows[0]).toHaveAttribute("href", `${LIST}/form-1`);
    expect(
      screen.getByRole("link", {
        name: "Saturday, 19 December 2026 at 6:42 PM",
      }),
    ).toBe(rows[0]);
  });

  it("shows a form in her own zone and names no time zone", () => {
    // arrange
    const view = sentAt("2026-12-19T22:30:00.000Z");

    // act
    const inBucharest = renderScreen(view);
    const bucharestRow = screen.getAllByRole("link")[1]?.textContent;
    const bucharestPage = document.body.textContent;
    inBucharest.unmount();
    viewerIsIn("Europe/London");
    renderScreen(view);
    const londonRow = screen.getAllByRole("link")[1]?.textContent;

    // assert
    expect(bucharestRow).toBe("Sunday, 20 December 2026 at 12:30 AM");
    expect(londonRow).toBe("Saturday, 19 December 2026 at 10:30 PM");
    expect(bucharestPage).not.toMatch(/GMT|UTC|Bucharest/);
  });

  it("says nothing is sent yet and offers only the way back", () => {
    // arrange
    const view = sentAt();

    // act
    renderScreen(view);

    // assert
    expect(screen.getByText("No check-in forms sent yet")).toBeInTheDocument();
    expect(
      screen.getByText("Each form you send your coach is kept here."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName("Program");
    expect(links[0]).toHaveAttribute("href", PROGRAM_PATH);
  });

  it("puts sixty forms on the one page", () => {
    // arrange
    const instants = Array.from({ length: 60 }, (_, index) =>
      new Date(Date.UTC(2026, 11, 19, 12) - index * 86_400_000).toISOString(),
    );

    // act
    renderScreen(sentAt(...instants));

    // assert
    const rowLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href")?.startsWith(`${LIST}/`));
    expect(rowLinks).toHaveLength(60);
    expect(
      screen.queryByRole("button", { name: /next|previous|page/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /next|previous|page \d/i }),
    ).not.toBeInTheDocument();
  });
});
