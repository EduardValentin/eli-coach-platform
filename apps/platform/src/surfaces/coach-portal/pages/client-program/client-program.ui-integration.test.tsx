// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import {
  PROGRAM_PAGE_ROUTE_SEGMENT,
  programPagePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ProgramPageView } from "~/bounded-contexts/programs/training-programs/public/program-page";

import CoachClientProgramRoute, { ErrorBoundary } from "./client-program";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";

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

  it("answers a client the coach does not have, or one without a program, with client not found", async () => {
    // arrange, act
    renderProgramRoute(() => {
      throw new Response("Not Found", { status: 404 });
    });

    // assert
    expect(await screen.findByText("Client not found")).toBeInTheDocument();
  });
});

function renderProgramRoute(load: () => ProgramPageView) {
  const router = createMemoryRouter(
    [
      {
        Component: CoachClientProgramRoute,
        ErrorBoundary,
        loader: load,
        path: `/coach/${PROGRAM_PAGE_ROUTE_SEGMENT}`,
      },
    ],
    { initialEntries: [programPagePath(CLIENT_ID)] },
  );

  render(<RouterProvider router={router} />);
}
