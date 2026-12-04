// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createRef } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from "vitest";

import { clientAction as publishProgram } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/program-publication";
import {
  programPublicationPath,
  TRAINING_PROGRAMS_API_PATHS,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import {
  ProgramSuggestions,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import { PublishDialog } from "./publish-dialog";
import type { DraftSaving, SaveState } from "./use-autosaved-draft";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const SAVED_AT = "2026-11-23T09:01:00.000Z";
const NOT_SAVED =
  "A connection or server problem is stopping your latest changes from saving, so this version can’t be published yet. Saving keeps trying.";

const server = setupServer();

function beginnerBlocks(): Block[] {
  let next = 0;

  return new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  }).initialContent({
    splitShape: "full-body",
    trainingDays: 3,
    sessionMinutes: 60,
    dailySteps: 6000,
    language: "en",
    level: "beginner",
  }).plan.blocks;
}

// A Foundation block of rest days, so nothing refuses its publication.
function restBlock(): Block {
  const [foundation] = beginnerBlocks();

  return {
    ...foundation,
    sessions: [],
    cardioSessions: [],
    calendar: {
      mon: { kind: "rest" },
      tue: { kind: "rest" },
      wed: { kind: "rest" },
      thu: { kind: "rest" },
      fri: { kind: "rest" },
      sat: { kind: "rest" },
      sun: { kind: "rest" },
    },
  };
}

function savingIn(
  state: SaveState,
  failing: boolean,
): DraftSaving & { retryNow: Mock<() => void> } {
  return {
    state,
    failing,
    retrying: false,
    retryNow: vi.fn<() => void>(),
    saveNow: () => Promise.resolve("saved"),
    reload: () => {},
    storedUpdatedAt: () => SAVED_AT,
    markChangedElsewhere: () => {},
    stopSaving: () => {},
  };
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("min-width"),
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

function renderDialog({
  blocks,
  saving,
}: {
  blocks: readonly Block[];
  saving: DraftSaving;
}) {
  const router = createMemoryRouter(
    [
      {
        Component: () => (
          <PublishDialog
            draft={{
              clientId: CLIENT_ID,
              gender: "female",
              versionNumber: 1,
              blocks,
            }}
            onOpenBlock={() => {}}
            onOpenChange={() => {}}
            open
            returnFocusTo={createRef()}
            saving={saving}
          />
        ),
        path: "/builder",
      },
      {
        action: frameworkModeAction(publishProgram),
        path: TRAINING_PROGRAMS_API_PATHS.programPublication,
      },
    ],
    { initialEntries: ["/builder"] },
  );
  render(<RouterProvider router={router} />);

  return userEvent.setup();
}

function dialog(): HTMLElement {
  return screen.getByRole("dialog", { name: "Publish version 1" });
}

function footer(): HTMLElement | null {
  return within(dialog()).getByRole("button", { name: "Keep editing" })
    .parentElement?.parentElement as HTMLElement | null;
}

describe("the publish dialog", () => {
  it("lists what refuses publishing in its body without the sentence about the client, its footer ruled under the body", () => {
    // arrange, act
    renderDialog({ blocks: [], saving: savingIn("saved", false) });

    // assert
    expect(dialog()).not.toHaveAccessibleDescription(
      "The client sees this version as soon as you publish it.",
    );
    expect(
      within(dialog()).getByRole("list", { name: "Before you can publish" }),
    ).toBeInTheDocument();
    expect(footer()).toHaveClass("border-t");
  });

  it("shows only its header and footer, parted by the header's rule, when nothing refuses", () => {
    // arrange, act
    renderDialog({ blocks: [restBlock()], saving: savingIn("saved", false) });

    // assert
    expect(dialog()).toHaveAccessibleDescription(
      "The client sees this version as soon as you publish it.",
    );
    expect(footer()).not.toHaveClass("border-t");
    expect(
      within(dialog()).getByRole("button", { name: "Publish" }),
    ).toBeEnabled();
  });

  it("says the changes are not saved, alone, with a way to try again", async () => {
    // arrange
    const saving = savingIn("not-saved", true);
    const user = renderDialog({ blocks: [restBlock()], saving });

    // act
    await user.click(
      within(dialog()).getByRole("button", { name: "Try again now" }),
    );

    // assert
    expect(within(dialog()).getByRole("alert")).toHaveTextContent(NOT_SAVED);
    expect(saving.retryNow).toHaveBeenCalledOnce();
    expect(
      within(dialog()).getByRole("button", { name: "Publish" }),
    ).toBeDisabled();
  });

  it("says the changes are not saved above the refusals, with the same sentence", () => {
    // arrange, act
    renderDialog({ blocks: [], saving: savingIn("not-saved", true) });

    // assert
    const alert = within(dialog()).getByRole("alert");
    expect(alert).toHaveTextContent(NOT_SAVED);
    expect(
      alert.compareDocumentPosition(
        within(dialog()).getByRole("list", { name: "Before you can publish" }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("sends the copy the page last saved and the coach's time zone", async () => {
    // arrange
    const sent: unknown[] = [];
    server.use(
      http.post(
        `*${programPublicationPath(CLIENT_ID)}`,
        async ({ request }) => {
          sent.push(await request.json());

          return HttpResponse.json({ error: "no-program" }, { status: 404 });
        },
      ),
    );
    const user = renderDialog({
      blocks: [restBlock()],
      saving: savingIn("saved", false),
    });

    // act
    await user.click(within(dialog()).getByRole("button", { name: "Publish" }));

    // assert
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent(
      "Publishing didn’t go through. Your draft is unchanged, so try again.",
    );
    expect(sent).toEqual([
      {
        updatedAt: SAVED_AT,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    ]);
  });
});
