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
import { createRef, useState } from "react";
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

import { coachClientFoodAllergensPath } from "~/bounded-contexts/clients/public/paths";
import { clientAction as publishProgram } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/program-publication";
import {
  programPagePath,
  programPublicationPath,
  TRAINING_PROGRAMS_API_PATHS,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import {
  ProgramSuggestions,
  type Block,
  type PlacedFoodPlace,
  type PublishRefusal,
  type PublishWarning,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";
import { Toaster } from "~/shared/design-system/toast";

import type { DraftWarning, FindingTarget } from "./draft-findings";
import { PublishDialog } from "./publish-dialog";
import type { DraftSaving, SaveState } from "./use-autosaved-draft";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const SAVED_AT = "2026-11-23T09:01:00.000Z";
const PUBLISH_DESCRIPTION =
  "The client sees this version as soon as you publish it.";
const NOT_SAVED =
  "A connection or server problem is stopping your latest changes from saving, so this version can’t be published yet. Saving keeps trying.";
const NOT_PUBLISHED =
  "Publishing didn’t go through. Your draft is unchanged, so try again.";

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

const BLOCKS = beginnerBlocks();
const [FOUNDATION, HYPERTROPHY] = BLOCKS;
const [, FULL_BODY_B] = HYPERTROPHY.sessions;

const NO_BLOCKS: PublishRefusal = { code: "no-blocks" };
const EMPTY_CARDIO_DAY: PublishRefusal = {
  code: "empty-cardio-day",
  blockId: FOUNDATION.id,
};
const HARD_DAYS: PublishWarning = {
  code: "hard-days-in-a-row",
  blockId: HYPERTROPHY.id,
  days: ["fri", "sat"],
};
const HARD_DAYS_TEXT =
  "Two hard days in a row without rest or easy cardio (Fri and Sat).";
const SAME_MUSCLE_SUPERSET: PublishWarning = {
  code: "superset-same-muscle",
  blockId: HYPERTROPHY.id,
  sessionId: FULL_BODY_B.id,
  sessionName: "Full Body B",
};
const SAME_MUSCLE_SUPERSET_TEXT =
  "Full Body B supersets two exercises on the same muscle.";
const BEGINNER_STRENGTH: PublishWarning = { code: "strength-for-beginner" };
const BEGINNER_STRENGTH_TEXT = "Strength for a client whose level is beginner.";

const EMPTY_MEALS: DraftWarning = {
  code: "empty-meals",
  count: 11,
  first: { day: "mon", mealId: "lunch" },
};
const NOT_ASKED: DraftWarning = { code: "allergens-not-asked" };
const TAHINI_IN_BOWL: PlacedFoodPlace = {
  slot: { day: "mon", mealId: "lunch" },
  mealName: "Lunch",
  itemId: "bowl-1",
  ingredientPosition: 2,
  foodName: "Tahini",
  recipeName: "Sesame bowl",
  method: null,
};
const TAHINI_TARGET: FindingTarget = {
  kind: "meal-item",
  slot: { day: "mon", mealId: "lunch" },
  itemId: "bowl-1",
  ingredientPosition: 2,
};

function savingIn(
  state: SaveState,
): DraftSaving & { retryNow: Mock<() => void> } {
  return {
    state,
    failing: state === "not-saved",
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

function answerPublish(answer: () => Response) {
  server.use(http.post(`*${programPublicationPath(CLIENT_ID)}`, answer));
}

type DialogSetup = {
  refusals?: readonly PublishRefusal[];
  warnings?: readonly DraftWarning[];
  saving: DraftSaving;
};

let showSaving: (saving: DraftSaving) => void = () => {};

function renderDialog({ refusals = [], warnings = [], saving }: DialogSetup) {
  const onOpenFinding = vi.fn<(target: FindingTarget) => void>();
  const onRestore = vi.fn<() => void>();
  const onRefused = vi.fn<(now: string) => void>();

  function OpenDialog() {
    const [open, setOpen] = useState(true);
    const [shownSaving, setShownSaving] = useState(saving);
    showSaving = setShownSaving;

    return (
      <PublishDialog
        draft={{
          clientId: CLIENT_ID,
          firstName: "Jane",
          gender: "female",
          versionNumber: 1,
          blocks: BLOCKS,
        }}
        findings={{ refusals, warnings }}
        onOpenChange={setOpen}
        onOpenFinding={onOpenFinding}
        onRefused={onRefused}
        onRestore={onRestore}
        open={open}
        returnFocusTo={createRef()}
        saving={shownSaving}
      />
    );
  }

  const router = createMemoryRouter(
    [
      { Component: OpenDialog, path: "/builder" },
      {
        Component: () => <h1>Program page</h1>,
        path: "/coach/clients/:clientId/program",
      },
      {
        action: frameworkModeAction(publishProgram),
        path: TRAINING_PROGRAMS_API_PATHS.programPublication,
      },
    ],
    { initialEntries: ["/builder"] },
  );
  render(
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>,
  );

  return { user: userEvent.setup(), onOpenFinding, onRestore, onRefused };
}

function dialog(): HTMLElement {
  return screen.getByRole("dialog", { name: "Publish version 1" });
}

function footer(): HTMLElement | null {
  return within(dialog()).getByRole("button", { name: "Keep editing" })
    .parentElement?.parentElement as HTMLElement | null;
}

function worthALook(): HTMLElement {
  return within(dialog()).getByRole("region", { name: /worth a look$/ });
}

function entryHolding(element: HTMLElement): HTMLElement {
  const entry = element.closest("li");
  if (!entry) throw new Error("The element is not inside a list item");

  return entry;
}

function refusalList(): HTMLElement {
  return within(dialog()).getByRole("list", { name: "Before you can publish" });
}

function publishButton(name: string): HTMLElement {
  return within(dialog()).getByRole("button", { name });
}

function precedes(earlier: HTMLElement, later: HTMLElement): boolean {
  return Boolean(
    earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

describe("the publish dialog", () => {
  it("lists what refuses publishing in its body without the sentence about the client, its footer ruled under the body", () => {
    // arrange, act
    renderDialog({ refusals: [NO_BLOCKS], saving: savingIn("saved") });

    // assert
    expect(dialog()).not.toHaveAccessibleDescription(PUBLISH_DESCRIPTION);
    expect(refusalList()).toBeInTheDocument();
    expect(footer()).toHaveClass("border-t");
  });

  it("shows only its header and footer, parted by the header's rule, with Publish when nothing is listed", () => {
    // arrange, act
    renderDialog({ saving: savingIn("saved") });

    // assert
    expect(dialog()).toHaveAccessibleDescription(PUBLISH_DESCRIPTION);
    expect(footer()).not.toHaveClass("border-t");
    expect(publishButton("Publish")).toBeEnabled();
    expect(
      within(dialog()).queryByRole("region", { name: /worth a look$/ }),
    ).not.toBeInTheDocument();
  });

  it("says the changes are not saved, alone, with a way to try again", async () => {
    // arrange
    const saving = savingIn("not-saved");
    const { user } = renderDialog({ saving });

    // act
    await user.click(
      within(dialog()).getByRole("button", { name: "Try again now" }),
    );

    // assert
    expect(within(dialog()).getByRole("alert")).toHaveTextContent(NOT_SAVED);
    expect(saving.retryNow).toHaveBeenCalledOnce();
    expect(publishButton("Publish")).toBeDisabled();
  });

  it("says the changes are not saved above the refusals, with the same sentence", () => {
    // arrange, act
    renderDialog({ refusals: [NO_BLOCKS], saving: savingIn("not-saved") });

    // assert
    const alert = within(dialog()).getByRole("alert");
    expect(alert).toHaveTextContent(NOT_SAVED);
    expect(precedes(alert, refusalList())).toBe(true);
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
    const { user } = renderDialog({ saving: savingIn("saved") });

    // act
    await user.click(publishButton("Publish"));

    // assert
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent(
      NOT_PUBLISHED,
    );
    expect(sent).toEqual([
      {
        updatedAt: SAVED_AT,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    ]);
  });
});

describe("the publish dialog with things worth a look", () => {
  it.each<[PublishWarning, string]>([
    [
      {
        code: "loading-weeks-without-deload",
        blockId: HYPERTROPHY.id,
        limit: 6,
      },
      "More than 6 loading weeks without a Deload.",
    ],
    [BEGINNER_STRENGTH, BEGINNER_STRENGTH_TEXT],
    [
      {
        code: "large-muscle-on-one-day",
        blockId: HYPERTROPHY.id,
        muscleGroup: "Chest",
      },
      "Chest is trained on fewer than 2 days.",
    ],
    [HARD_DAYS, HARD_DAYS_TEXT],
    [
      {
        code: "hard-rounds-before-heavy-legs",
        blockId: HYPERTROPHY.id,
        sessionName: "Lower A",
      },
      "HIIT the day before Lower A.",
    ],
    [
      { code: "too-many-hard-rounds", blockId: HYPERTROPHY.id, limit: 2 },
      "More than 2 HIIT sessions a week.",
    ],
    [SAME_MUSCLE_SUPERSET, SAME_MUSCLE_SUPERSET_TEXT],
    [
      {
        code: "session-over-target",
        blockId: HYPERTROPHY.id,
        sessionId: FULL_BODY_B.id,
        sessionName: "Full Body B",
        minutes: 72,
      },
      "Full Body B, 72 min runs over the target.",
    ],
  ])("words the %o warning", (warning, sentence) => {
    // arrange, act
    renderDialog({ warnings: [warning], saving: savingIn("saved") });

    // assert
    expect(
      within(worthALook())
        .getAllByRole("listitem")
        .map((entry) => entry.textContent),
    ).toEqual([sentence]);
  });

  it("keeps the sentence about the client, lists them under their count and offers Publish anyway", () => {
    // arrange, act
    renderDialog({
      warnings: [HARD_DAYS, BEGINNER_STRENGTH],
      saving: savingIn("saved"),
    });

    // assert
    expect(dialog()).toHaveAccessibleDescription(PUBLISH_DESCRIPTION);
    expect(
      within(worthALook()).getByRole("heading", {
        name: "2 things worth a look",
      }),
    ).toBeInTheDocument();
    expect(
      within(worthALook())
        .getAllByRole("listitem")
        .map((entry) => entry.textContent),
    ).toEqual([HARD_DAYS_TEXT, BEGINNER_STRENGTH_TEXT]);
    expect(publishButton("Publish anyway")).toBeEnabled();
    expect(
      within(dialog()).queryByRole("button", { name: "Publish" }),
    ).not.toBeInTheDocument();
  });

  it("offers Publish anyway with nutrition warnings alone", () => {
    // arrange, act
    renderDialog({
      warnings: [EMPTY_MEALS, NOT_ASKED],
      saving: savingIn("saved"),
    });

    // assert
    expect(
      within(worthALook()).getByRole("heading", {
        name: "2 things worth a look",
      }),
    ).toBeInTheDocument();
    expect(
      within(worthALook())
        .getAllByRole("listitem")
        .map((entry) => entry.textContent),
    ).toEqual([
      "11 meals are empty.",
      "Jane has not been asked about allergies.",
    ]);
    expect(publishButton("Publish anyway")).toBeEnabled();
  });

  it.each<[string, DraftWarning, FindingTarget]>([
    [
      "11 meals are empty.",
      EMPTY_MEALS,
      { kind: "meal", slot: { day: "mon", mealId: "lunch" } },
    ],
    [
      "Tuesday is 144 kcal over.",
      { code: "day-off-target", day: "tue", difference: 144 },
      { kind: "day", day: "tue" },
    ],
    [
      "Monday lunch contains sesame (Tahini in Sesame bowl).",
      { code: "allergen-in-food", allergens: ["sesame"], ...TAHINI_IN_BOWL },
      TAHINI_TARGET,
    ],
    [
      "Tahini in Monday’s lunch (Sesame bowl) is not checked.",
      { code: "unchecked-food", ...TAHINI_IN_BOWL },
      TAHINI_TARGET,
    ],
  ])("closes on choosing %s and reports its place", async (...row) => {
    // arrange
    const [sentence, warning, target] = row;
    const { user, onOpenFinding } = renderDialog({
      warnings: [warning],
      saving: savingIn("saved"),
    });

    // act
    await user.click(
      within(worthALook()).getByRole("button", { name: sentence }),
    );

    // assert
    expect(onOpenFinding).toHaveBeenCalledExactlyOnceWith(target);
    expect(
      screen.queryByRole("dialog", { name: "Publish version 1" }),
    ).not.toBeInTheDocument();
  });

  it("publishes nothing when a warning is chosen", async () => {
    // arrange
    let publications = 0;
    answerPublish(() => {
      publications += 1;

      return HttpResponse.json({ error: "no-program" }, { status: 404 });
    });
    const { user, onOpenFinding } = renderDialog({
      warnings: [EMPTY_MEALS],
      saving: savingIn("saved"),
    });

    // act
    await user.click(
      within(worthALook()).getByRole("button", { name: "11 meals are empty." }),
    );

    // assert
    expect(onOpenFinding).toHaveBeenCalledOnce();
    expect(publications).toBe(0);
  });

  it.each<[string, DraftWarning]>([
    ["Jane has not been asked about allergies.", NOT_ASKED],
    [
      "Jane’s own words need a check by hand: kiwi, mango.",
      { code: "own-word-allergens", entries: ["kiwi", "mango"] },
    ],
  ])("links %s to her profile", (sentence, warning) => {
    // arrange, act
    renderDialog({ warnings: [warning], saving: savingIn("saved") });

    // assert
    expect(
      within(worthALook()).getByRole("link", { name: sentence }),
    ).toHaveAttribute("href", coachClientFoodAllergensPath(CLIENT_ID));
  });

  it("publishes on Publish anyway, says so and opens the program page", async () => {
    // arrange
    answerPublish(() =>
      HttpResponse.json({
        status: "published",
        redirectTo: programPagePath(CLIENT_ID),
      }),
    );
    const { user } = renderDialog({
      warnings: [HARD_DAYS],
      saving: savingIn("saved"),
    });

    // act
    await user.click(publishButton("Publish anyway"));

    // assert
    expect(
      await screen.findByRole("heading", { name: "Program page" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Version 1 published")).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Publish version 1" }),
    ).not.toBeInTheDocument();
  });

  it("lists what refuses first and what is worth a look below it, holding Publish without the sentence", () => {
    // arrange, act
    renderDialog({
      refusals: [EMPTY_CARDIO_DAY],
      warnings: [HARD_DAYS],
      saving: savingIn("saved"),
    });

    // assert
    expect(dialog()).not.toHaveAccessibleDescription(PUBLISH_DESCRIPTION);
    expect(precedes(refusalList(), worthALook())).toBe(true);
    expect(publishButton("Publish")).toBeDisabled();
    expect(
      within(dialog()).queryByRole("button", { name: "Publish anyway" }),
    ).not.toBeInTheDocument();
  });

  it("closes on choosing a warning and reports the block and session it concerns", async () => {
    // arrange
    const { user, onOpenFinding } = renderDialog({
      warnings: [HARD_DAYS, SAME_MUSCLE_SUPERSET],
      saving: savingIn("saved"),
    });

    // act
    await user.click(
      within(worthALook()).getByRole("button", {
        name: SAME_MUSCLE_SUPERSET_TEXT,
      }),
    );

    // assert
    expect(onOpenFinding).toHaveBeenCalledExactlyOnceWith({
      kind: "block",
      blockId: HYPERTROPHY.id,
      sessionId: FULL_BODY_B.id,
    });
    expect(
      screen.queryByRole("dialog", { name: "Publish version 1" }),
    ).not.toBeInTheDocument();
  });

  it("lists a warning that opens no place as text, not as a control", () => {
    // arrange, act
    renderDialog({
      warnings: [HARD_DAYS, BEGINNER_STRENGTH],
      saving: savingIn("saved"),
    });

    // assert
    expect(
      within(worthALook())
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([HARD_DAYS_TEXT]);
  });

  it("draws a warning that opens a place as one row button named by its message, with an arrow", () => {
    // arrange, act
    renderDialog({
      warnings: [HARD_DAYS, BEGINNER_STRENGTH],
      saving: savingIn("saved"),
    });

    // assert
    const row = within(worthALook()).getByRole("button", {
      name: HARD_DAYS_TEXT,
    });
    expect(within(entryHolding(row)).queryByRole("button")).toBeInTheDocument();
  });

  it("draws a warning that opens no place as a row that is not a control and has no arrow", () => {
    // arrange, act
    renderDialog({
      warnings: [HARD_DAYS, BEGINNER_STRENGTH],
      saving: savingIn("saved"),
    });

    // assert
    expect(
      within(worthALook()).queryByRole("button", {
        name: BEGINNER_STRENGTH_TEXT,
      }),
    ).not.toBeInTheDocument();
    const message = within(worthALook()).getByText(BEGINNER_STRENGTH_TEXT);
    expect(
      within(entryHolding(message)).queryByRole("button"),
    ).not.toBeInTheDocument();
  });

  it("says Saving… while her latest change saves, then Publish anyway, the warnings listed throughout", () => {
    // arrange
    renderDialog({ warnings: [HARD_DAYS], saving: savingIn("saving") });
    const saving = publishButton("Saving…");
    expect(saving).toBeDisabled();
    expect(saving).toHaveAttribute("aria-busy", "true");
    expect(worthALook()).toBeInTheDocument();

    // act
    act(() => showSaving(savingIn("saved")));

    // assert
    expect(publishButton("Publish anyway")).toBeEnabled();
    expect(worthALook()).toBeInTheDocument();
  });

  it("says the changes are not saved above the warnings, holding Publish anyway until the save lands", () => {
    // arrange
    renderDialog({ warnings: [HARD_DAYS], saving: savingIn("not-saved") });
    const alert = within(dialog()).getByRole("alert");
    expect(alert).toHaveTextContent(NOT_SAVED);
    expect(precedes(alert, worthALook())).toBe(true);
    expect(publishButton("Publish anyway")).toBeDisabled();

    // act
    act(() => showSaving(savingIn("saved")));

    // assert
    expect(within(dialog()).queryByRole("alert")).not.toBeInTheDocument();
    expect(publishButton("Publish anyway")).toBeEnabled();
  });

  it("says publishing did not go through above the warnings and offers Publish anyway again", async () => {
    // arrange
    answerPublish(() => new HttpResponse(null, { status: 500 }));
    const { user } = renderDialog({
      warnings: [HARD_DAYS],
      saving: savingIn("saved"),
    });

    // act
    await user.click(publishButton("Publish anyway"));

    // assert
    const alert = await within(dialog()).findByRole("alert");
    expect(alert).toHaveTextContent(NOT_PUBLISHED);
    expect(precedes(alert, worthALook())).toBe(true);
    expect(publishButton("Publish anyway")).toBeEnabled();
  });

  it("shows what the server refused under its alert and the warnings below, holding Publish", async () => {
    // arrange
    answerPublish(() =>
      HttpResponse.json(
        {
          error: "refused",
          refusals: [{ code: "empty-cardio-day", blockId: FOUNDATION.id }],
          now: "2026-12-04T12:00:00.000Z",
        },
        { status: 409 },
      ),
    );
    const { user } = renderDialog({
      warnings: [HARD_DAYS],
      saving: savingIn("saved"),
    });

    // act
    await user.click(publishButton("Publish anyway"));

    // assert
    const alert = await within(dialog()).findByRole("alert");
    expect(alert).toHaveTextContent(
      "Version 1 wasn’t published. Your draft is unchanged.",
    );
    expect(precedes(alert, refusalList())).toBe(true);
    expect(precedes(refusalList(), worthALook())).toBe(true);
    expect(within(refusalList()).getByRole("listitem")).toHaveTextContent(
      /^Foundation block 1 has an empty cardio day/,
    );
    expect(publishButton("Publish")).toBeDisabled();
  });
});

describe("the publish dialog for a draft that would move her", () => {
  const PLACE = "Jane’s place in the plan";
  const LENGTHENED: PublishRefusal = {
    code: "ended-block-length-changed",
    blockId: FOUNDATION.id,
    weeks: 4,
  };

  it("lists her place first with the action under it, holding Publish", () => {
    // arrange, act
    renderDialog({
      refusals: [NO_BLOCKS, LENGTHENED],
      saving: savingIn("saved"),
    });

    // assert
    const place = within(dialog()).getByRole("list", { name: PLACE });
    expect(
      within(dialog()).getAllByRole("heading", { level: 3 })[0],
    ).toHaveTextContent(PLACE);
    expect(within(place).getByRole("listitem")).toHaveTextContent(
      "Foundation ended at 4 weeks. Its length cannot change.",
    );
    expect(precedes(place, refusalList())).toBe(true);
    expect(
      within(dialog()).getByText(
        "Puts back what Jane has already trained. Your other changes stay.",
      ),
    ).toBeInTheDocument();
    expect(publishButton("Publish")).toBeDisabled();
  });

  it("says inside the dialog that the started blocks are restored", async () => {
    // arrange
    const { user } = renderDialog({
      refusals: [LENGTHENED],
      saving: savingIn("saved"),
    });

    // act
    await user.click(
      within(dialog()).getByRole("button", { name: "Restore started blocks" }),
    );

    // assert
    await waitFor(() =>
      expect(within(dialog()).getByRole("status")).toHaveTextContent(
        "Started blocks restored",
      ),
    );
  });

  it("restores the started blocks and gives focus to Keep editing", async () => {
    // arrange
    const { user, onRestore } = renderDialog({
      refusals: [LENGTHENED],
      saving: savingIn("saved"),
    });

    // act
    await user.click(
      within(dialog()).getByRole("button", { name: "Restore started blocks" }),
    );

    // assert
    expect(onRestore).toHaveBeenCalledTimes(1);
    expect(
      within(dialog()).getByRole("button", { name: "Keep editing" }),
    ).toHaveFocus();
  });

  it("hands the builder the day the server refused on", async () => {
    // arrange
    answerPublish(() =>
      HttpResponse.json(
        {
          error: "refused",
          refusals: [
            {
              code: "started-block-missing",
              originId: HYPERTROPHY.originId,
              place: 2,
              type: "hypertrophy",
            },
          ],
          now: "2027-01-04T12:00:00.000Z",
        },
        { status: 409 },
      ),
    );
    const { user, onRefused } = renderDialog({ saving: savingIn("saved") });

    // act
    await user.click(publishButton("Publish"));

    // assert
    const place = await within(dialog()).findByRole("list", { name: PLACE });
    expect(onRefused).toHaveBeenCalledWith("2027-01-04T12:00:00.000Z");
    expect(within(place).getByRole("listitem")).toHaveTextContent(
      "Hypertrophy has started and is missing from this draft",
    );
    expect(
      within(dialog()).getByRole("button", { name: "Restore started blocks" }),
    ).toBeInTheDocument();
  });
});
