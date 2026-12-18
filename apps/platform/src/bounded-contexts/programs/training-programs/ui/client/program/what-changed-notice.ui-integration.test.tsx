// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  createMemoryRouter,
  RouterProvider,
  useLoaderData,
} from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from "vitest";

import { clientAction as dismissWhatChanged } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/client/own-what-changed-dismissal";
import { TRAINING_PROGRAMS_API_PATHS } from "~/bounded-contexts/programs/training-programs/public/paths";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import { WhatChangedNotice } from "./what-changed-notice";

type WhatChanged = { versionNumber: number; changeNote: string } | null;

type PageRouter = ReturnType<typeof createMemoryRouter>;

const PAGE_PATH = "/client/program";
const DISMISSAL_KEY = "what-changed-dismissal";
const VERSION_TWO: WhatChanged = {
  versionNumber: 2,
  changeNote: "Squats moved to Friday.",
};

const server = setupServer();

let shown: WhatChanged;
let dismissedVersions: string[];
let onDismissed: Mock<() => void>;

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

beforeEach(() => {
  shown = VERSION_TWO;
  dismissedVersions = [];
  onDismissed = vi.fn();
  answerDismissalsWith(() => HttpResponse.json({ status: "dismissed" }));
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

function answerDismissalsWith(answer: () => Response) {
  server.use(
    http.post(
      `*${TRAINING_PROGRAMS_API_PATHS.ownWhatChangedDismissal}`,
      ({ params }) => {
        dismissedVersions.push(String(params.version));
        return answer();
      },
    ),
  );
}

function NoticePage() {
  const whatChanged = useLoaderData<WhatChanged>();

  return (
    <WhatChangedNotice onDismissed={onDismissed} whatChanged={whatChanged} />
  );
}

async function renderNotice(whatChanged: WhatChanged = VERSION_TWO) {
  shown = whatChanged;
  const router = createMemoryRouter(
    [
      { Component: NoticePage, loader: () => shown, path: PAGE_PATH },
      {
        action: frameworkModeAction(dismissWhatChanged),
        path: TRAINING_PROGRAMS_API_PATHS.ownWhatChangedDismissal,
      },
    ],
    { initialEntries: [PAGE_PATH] },
  );
  render(<RouterProvider router={router} />);
  await waitFor(() => expect(router.state.initialized).toBe(true));

  return router;
}

async function saveSettled(router: PageRouter) {
  await waitFor(() => expect(dismissedVersions).not.toHaveLength(0));
  await waitFor(() =>
    expect(router.state.fetchers.get(DISMISSAL_KEY)?.state ?? "idle").toBe(
      "idle",
    ),
  );
  await waitFor(() => expect(router.state.revalidation).toBe("idle"));
}

function dismissButton(): HTMLElement {
  return screen.getByRole("button", { name: "Dismiss" });
}

describe("the what-changed notice", () => {
  it("reads What changed: and the note, with the lead in bold", async () => {
    // arrange, act
    await renderNotice();

    // assert
    expect(screen.getByRole("status")).toHaveTextContent(
      "What changed: Squats moved to Friday.",
    );
    expect(screen.getByText("What changed:").tagName).toBe("STRONG");
  });

  it("keeps the note's paragraphs, the first opening with the lead", async () => {
    // arrange, act
    await renderNotice({
      versionNumber: 2,
      changeNote: "Squats moved to Friday.\nSteps raised to 8,000.",
    });

    // assert
    const paragraphs = within(screen.getByRole("status")).getAllByRole(
      "paragraph",
    );
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toHaveTextContent(
      "What changed: Squats moved to Friday.",
    );
    expect(paragraphs[1]).toHaveTextContent(/^Steps raised to 8,000\.$/);
  });

  it("shows a wholly bold first line in bold and no asterisks", async () => {
    // arrange, act
    await renderNotice({
      versionNumber: 2,
      changeNote: "**Squats moved to Friday.**",
    });

    // assert
    expect(screen.getByRole("status")).toHaveTextContent(
      /^What changed: Squats moved to Friday\.$/,
    );
    expect(screen.getByText("Squats moved to Friday.").tagName).toBe("STRONG");
  });

  it("keeps a bold phrase the coach wrote", async () => {
    // arrange, act
    await renderNotice({
      versionNumber: 2,
      changeNote: "**Legs** move to Friday.",
    });

    // assert
    expect(screen.getByRole("status")).toHaveTextContent(
      /^What changed: Legs move to Friday\.$/,
    );
    expect(screen.getByText("Legs").tagName).toBe("STRONG");
  });

  it("shows nothing without a notice", async () => {
    // arrange, act
    await renderNotice(null);

    // assert
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("is removed at once when she dismisses it, sends one request for that version and tells the page", async () => {
    // arrange
    const router = await renderNotice();
    const user = userEvent.setup();

    // act
    await user.click(dismissButton());

    // assert
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(onDismissed).toHaveBeenCalledOnce();
    await saveSettled(router);
    expect(dismissedVersions).toEqual(["2"]);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it.each([
    ["Enter", "{Enter}"],
    ["Space", " "],
  ])("is dismissed from the keyboard with %s", async (_key, keystroke) => {
    // arrange
    await renderNotice();
    const user = userEvent.setup();
    await user.tab();
    expect(dismissButton()).toHaveFocus();

    // act
    await user.keyboard(keystroke);

    // assert
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(onDismissed).toHaveBeenCalledOnce();
    await waitFor(() => expect(dismissedVersions).toEqual(["2"]));
  });

  it.each([
    ["the save is refused", () => HttpResponse.json({}, { status: 500 })],
    ["the server cannot be reached", () => HttpResponse.error()],
  ])("stays hidden and says nothing when %s", async (_case, answer) => {
    // arrange
    answerDismissalsWith(answer);
    const router = await renderNotice();
    const user = userEvent.setup();
    const before = document.body.textContent;

    // act
    await user.click(dismissButton());
    await saveSettled(router);

    // assert
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(document.body.textContent).toBe(
      before?.replace("What changed: Squats moved to Friday.", ""),
    );
  });

  it("still shows a newer version's notice after an older one was dismissed here", async () => {
    // arrange
    const router = await renderNotice();
    const user = userEvent.setup();
    await user.click(dismissButton());
    await saveSettled(router);
    shown = { versionNumber: 3, changeNote: "Deload moved a week earlier." };

    // act
    await act(() => router.revalidate());

    // assert
    expect(await screen.findByRole("status")).toHaveTextContent(
      "What changed: Deload moved a week earlier.",
    );
  });

  it("shows a note with no break in it whole, as one unbroken word", async () => {
    // arrange
    const unbroken = "S".repeat(400);

    // act
    await renderNotice({ versionNumber: 2, changeNote: unbroken });

    // assert
    expect(await screen.findByRole("status")).toHaveTextContent(
      `What changed: ${unbroken}`,
    );
  });
});
