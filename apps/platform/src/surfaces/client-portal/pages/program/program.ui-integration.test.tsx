// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CLIENT_PORTAL_PATH } from "~/bounded-contexts/access/public/paths";
import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ProgramStatus } from "~/bounded-contexts/sales/subscriptions/public/program-status";
import { examplePublishedPage } from "~test-support/published-program-page";
import { viewerIsIn } from "~test-support/program-reader";
import { stubMatchMedia } from "~test-support/viewport";

import ClientProgramRoute, { type loader } from "./program";

type ProgramPageLoad = Awaited<ReturnType<typeof loader>>;

const ON_ITS_WAY = "Your program is on its way";
const DASHBOARD_LINK = "Go to your dashboard";

const NEEDS_DETAILS: ProgramStatus = {
  kind: "needs-details",
  submittedAt: "2026-12-05T09:00:00.000Z",
  workStartsOn: null,
  startNowUntil: null,
};

const PUBLISHED = (() => {
  const page = examplePublishedPage({ now: "2026-12-16T10:00:00.000Z" });

  return {
    state: "published",
    plan: page.plan,
    reading: page.reading,
  } as const;
})();

beforeEach(() => {
  viewerIsIn("Europe/Bucharest");
  Element.prototype.scrollIntoView = () => {};
  stubMatchMedia(() => false);
});

afterEach(() => {
  cleanup();
});

function renderProgramPage(loaded: ProgramPageLoad) {
  const router = createMemoryRouter(
    [
      {
        Component: ClientProgramRoute,
        loader: () => loaded,
        path: CLIENT_PROGRAM_PATH,
      },
    ],
    { initialEntries: [CLIENT_PROGRAM_PATH] },
  );

  return render(<RouterProvider router={router} />);
}

describe("her Program page", () => {
  it("has one Program heading with nothing beside it, and carries the prototype's page root", async () => {
    // arrange, act
    const { container } = renderProgramPage({
      program: { state: "awaiting" },
      programStatus: null,
    });

    // assert
    const headings = await screen.findAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Program");
    expect(screen.queryByRole("link", { name: /PDF/ })).not.toBeInTheDocument();
    expect(
      container.querySelector('[data-parity-root="ClientProgram"]'),
    ).toContainElement(headings[0] ?? null);
  });

  it("keeps the title and any action on one row once her program is published", async () => {
    // arrange, act
    const { container } = renderProgramPage({
      program: PUBLISHED,
      programStatus: null,
    });

    // assert
    await screen.findByRole("heading", { level: 2, name: "Plan" });
    const header = container.querySelector("header");
    expect(header).toHaveClass("flex-row", "flex-wrap", "justify-between");
    expect(header).not.toHaveClass("flex-col");
  });

  it("says her program is on its way and shows nothing of the reading view while nothing is published", async () => {
    // arrange, act
    renderProgramPage({
      program: { state: "awaiting" },
      programStatus: NEEDS_DETAILS,
    });

    // assert
    expect(await screen.findByText(ON_ITS_WAY)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: DASHBOARD_LINK })).toHaveAttribute(
      "href",
      CLIENT_PORTAL_PATH,
    );
    expect(
      screen.queryByRole("heading", { name: "Plan" }),
    ).not.toBeInTheDocument();
  });

  it.each([
    ["needs-details", NEEDS_DETAILS],
    ["no status", null],
  ])(
    "shows her published reading and not the panel when her status is %s",
    async (_case, programStatus) => {
      // arrange, act
      renderProgramPage({ program: PUBLISHED, programStatus });

      // assert
      expect(
        await screen.findByRole("heading", { level: 2, name: "Plan" }),
      ).toBeInTheDocument();
      expect(screen.queryByText(ON_ITS_WAY)).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: DASHBOARD_LINK }),
      ).not.toBeInTheDocument();
    },
  );
});
