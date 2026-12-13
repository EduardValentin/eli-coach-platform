// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { useRef } from "react";
import {
  createMemoryRouter,
  RouterProvider,
  useLoaderData,
} from "react-router";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { clientAction as startVersion } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/program-version-start";
import {
  programBuilderPath,
  programPagePath,
  programVersionStartPath,
  TRAINING_PROGRAMS_API_PATHS,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { NextVersionOffer } from "~/bounded-contexts/programs/training-programs/public/program-page";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import { NextVersionAction } from "./next-version-action";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const NOT_STARTED = "The new version wasn’t started. Try again.";

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

function answerStart(answer: () => Response | Promise<Response>) {
  server.use(http.post(`*${programVersionStartPath(CLIENT_ID)}`, answer));
}

function heldAnswer(): {
  release: () => void;
  answer: () => Promise<Response>;
} {
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });

  return {
    release: () => release(),
    answer: async () => {
      await released;

      return new HttpResponse(null, { status: 500 });
    },
  };
}

function ProgramPage() {
  const offer = useLoaderData<NextVersionOffer>();
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <>
      <h1 ref={heading} tabIndex={-1}>
        {`Program, ${offer}`}
      </h1>
      <NextVersionAction
        clientId={CLIENT_ID}
        offer={offer}
        onRefused={() => heading.current?.focus()}
        placement="page-header"
      />
    </>
  );
}

/** The offers the page's loader answers, one per load, the last repeated. */
function renderAction(...offers: NextVersionOffer[]) {
  let loads = 0;
  const router = createMemoryRouter(
    [
      {
        Component: ProgramPage,
        loader: () => offers[Math.min(loads++, offers.length - 1)],
        path: "/coach/clients/:clientId/program",
      },
      {
        Component: () => <h1>Builder</h1>,
        path: "/coach/clients/:clientId/program/draft",
      },
      {
        action: frameworkModeAction(startVersion),
        path: TRAINING_PROGRAMS_API_PATHS.programVersionStart,
      },
    ],
    { initialEntries: [programPagePath(CLIENT_ID)] },
  );
  render(<RouterProvider router={router} />);

  return userEvent.setup();
}

async function newVersion(): Promise<HTMLElement> {
  return screen.findByRole("button", { name: "New version" });
}

describe("the next version action", () => {
  it("renders nothing when there is no next version to offer", async () => {
    // arrange, act
    renderAction("none");

    // assert
    expect(
      await screen.findByRole("heading", { name: "Program, none" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("links to the builder to continue the draft", async () => {
    // arrange, act
    renderAction("continue-draft");

    // assert
    expect(
      await screen.findByRole("link", { name: "Continue draft" }),
    ).toHaveAttribute("href", programBuilderPath(CLIENT_ID));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("starts a new version and opens the builder it answers", async () => {
    // arrange
    answerStart(() =>
      HttpResponse.json({
        status: "started",
        redirectTo: programBuilderPath(CLIENT_ID),
      }),
    );
    const user = renderAction("new-version");

    // act
    await user.click(await newVersion());

    // assert
    expect(
      await screen.findByRole("heading", { name: "Builder" }),
    ).toBeInTheDocument();
  });

  it("reads Starting… and is busy while the start is under way, keeping focus", async () => {
    // arrange
    const held = heldAnswer();
    answerStart(held.answer);
    const user = renderAction("new-version");

    // act
    await user.click(await newVersion());

    // assert
    const starting = await screen.findByRole("button", { name: "Starting…" });
    expect(starting).toHaveAttribute("aria-busy", "true");
    expect(starting).toHaveAttribute("aria-disabled", "true");
    expect(starting).toHaveFocus();
    held.release();
    expect(await screen.findByRole("alert")).toHaveTextContent(NOT_STARTED);
  });

  it.each([
    ["a server failure", () => new HttpResponse(null, { status: 500 })],
    ["a network failure", () => HttpResponse.error()],
  ])(
    "returns the label and says the version wasn't started after %s",
    async (_failure, answer) => {
      // arrange
      answerStart(answer);
      const user = renderAction("new-version");

      // act
      await user.click(await newVersion());

      // assert
      expect(await screen.findByRole("alert")).toHaveTextContent(NOT_STARTED);
      expect(
        screen.getByRole("button", { name: "New version" }),
      ).not.toHaveAttribute("aria-busy");
    },
  );

  it("drops the failure while trying again", async () => {
    // arrange
    answerStart(() => new HttpResponse(null, { status: 500 }));
    const user = renderAction("new-version");
    await user.click(await newVersion());
    await screen.findByRole("alert");
    const held = heldAnswer();
    answerStart(held.answer);

    // act
    await user.click(screen.getByRole("button", { name: "New version" }));

    // assert
    expect(
      await screen.findByRole("button", { name: "Starting…" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    held.release();
  });

  it("reloads the page and moves focus to its heading when her coaching has ended", async () => {
    // arrange
    answerStart(() =>
      HttpResponse.json({ error: "coaching-ended" }, { status: 409 }),
    );
    const user = renderAction("new-version", "none");

    // act
    await user.click(await newVersion());

    // assert
    const heading = await screen.findByRole("heading", {
      name: "Program, none",
    });
    expect(heading).toHaveFocus();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each(["{Enter}", " "])(
    "starts the version from the keyboard with %s",
    async (key) => {
      // arrange
      answerStart(() =>
        HttpResponse.json({
          status: "started",
          redirectTo: programBuilderPath(CLIENT_ID),
        }),
      );
      const user = renderAction("new-version");
      (await newVersion()).focus();

      // act
      await user.keyboard(key);

      // assert
      expect(
        await screen.findByRole("heading", { name: "Builder" }),
      ).toBeInTheDocument();
    },
  );
});
