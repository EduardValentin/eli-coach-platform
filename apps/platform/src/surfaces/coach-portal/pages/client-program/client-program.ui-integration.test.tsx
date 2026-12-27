// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createBrowserRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { examplePublishedPage } from "~test-support/published-program-page";

import {
  PROGRAM_PAGE_ROUTE_SEGMENT,
  programPagePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ProgramPageView } from "~/bounded-contexts/programs/training-programs/public/program-page";

import CoachClientProgramRoute, { ErrorBoundary } from "./client-program";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";

let renderedRouter: ReturnType<typeof createBrowserRouter> | undefined;

const DRAFT_PAGE: ProgramPageView = {
  state: "draft",
  client: {
    clientId: CLIENT_ID,
    firstName: "Jane",
    lastName: "Doe",
    gender: "female",
  },
  coachingEnded: false,
  versionNumber: 1,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  renderedRouter?.dispose();
  renderedRouter = undefined;
  window.history.replaceState(null, "", "/");
});

describe("the coach's client program page", () => {
  it("renders her program page from what the loader read", async () => {
    // arrange, act
    renderProgramRoute(() => DRAFT_PAGE);

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Program" }),
    ).toBeInTheDocument();
    expect(screen.getByText("No published version yet")).toBeInTheDocument();
  });

  it("reads every week and day it is asked for from what it loaded once", async () => {
    // arrange
    const user = userEvent.setup();
    const load = vi.fn(() =>
      examplePublishedPage({ now: "2026-12-16T10:00:00.000Z" }),
    );
    renderProgramRoute(load);
    await screen.findByRole("heading", { level: 2, name: "Plan week 2 of 11" });

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));
    await user.click(
      within(screen.getByRole("tablist")).getByRole("tab", {
        name: /^Monday 21 December/,
      }),
    );
    await user.click(screen.getByRole("button", { name: "This week" }));

    // assert
    expect(window.location.search).toBe("");
    expect(
      screen.getByRole("heading", { level: 2, name: "Plan week 2 of 11" }),
    ).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("answers a client the coach does not have with client not found", async () => {
    // arrange, act
    renderProgramRoute(() => {
      throw new Response("Not Found", { status: 404 });
    });

    // assert
    expect(await screen.findByText("Client not found")).toBeInTheDocument();
  });

  it("says a client of hers without a program has none yet, not that she is not found", async () => {
    // arrange, act
    renderProgramRoute(() => ({
      state: "no-program",
      client: DRAFT_PAGE.client,
      standing: "ready-to-build",
    }));

    // assert
    expect(await screen.findByText("No program yet")).toBeInTheDocument();
    expect(screen.queryByText("Client not found")).not.toBeInTheDocument();
  });
});

function renderProgramRoute(load: () => ProgramPageView) {
  window.history.replaceState(null, "", programPagePath(CLIENT_ID));
  const router = createBrowserRouter([
    {
      Component: CoachClientProgramRoute,
      ErrorBoundary,
      loader: load,
      path: `/coach/${PROGRAM_PAGE_ROUTE_SEGMENT}`,
    },
  ]);
  renderedRouter = router;

  render(<RouterProvider router={router} />);
}
