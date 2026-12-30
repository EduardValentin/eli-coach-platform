// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { OwnFormulaView } from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import { TRAINING_PROGRAMS_API_PATHS } from "~/bounded-contexts/programs/training-programs/public/paths";
import type { OwnFormulaDraftInput } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  chooseFormulaOption,
  formulaSelect,
  renderOwnFormulasPage,
} from "~test-support/own-formulas-page";
import { stubBrowserApis } from "~test-support/program-session-harness";
import { matchesNarrowerThan, stubMatchMedia } from "~test-support/viewport";

type Answer = () => Response | Promise<Response>;

const PHONE_WIDTH = 390;

const LOW_ENERGY_DAYS: OwnFormulaView = {
  id: "2b0f4a52-7a3e-4b0b-9f43-0c4b8f1c6a01",
  name: "Low energy days",
  weightMultiplier: 8,
  heightMultiplier: 5,
  ageMultiplier: -3,
  constant: 0,
};
const STRENGTH_CLIENTS: OwnFormulaView = {
  id: "9d5b3c1e-52f7-4c56-8f0e-6d2a7b9e4c02",
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6,
  ageMultiplier: -4,
  constant: -150,
};

const CHANGED = "Changed since you chose it";
const DELETED = "Deleted since you chose it";
const NAME_TAKEN = "You already have a formula with this name.";
const GONE = "This formula no longer exists.";
const DELETE_FAILED = "We couldn't delete the formula. Try again in a moment.";
const STRENGTH_QUESTION = "Delete “Strength clients”?";

const VIEWPORTS = [
  { viewport: "desktop", matches: () => false },
  {
    viewport: "phone",
    matches: (query: string) => matchesNarrowerThan(query, PHONE_WIDTH),
  },
];

const server = setupServer();

let ownFormulas: OwnFormulaView[];
let saved: { formulaId: unknown; draft: OwnFormulaDraftInput }[];
let deletedIds: unknown[];

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));

beforeEach(() => {
  stubBrowserApis();
  stubMatchMedia(() => false);
  ownFormulas = [LOW_ENERGY_DAYS, STRENGTH_CLIENTS];
  saved = [];
  deletedIds = [];
  answerSaves();
  answerDeletes();
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.unstubAllGlobals();
});

afterAll(() => server.close());

describe("the Manage formulas list", () => {
  it("lists her formulas with their numbers, with focus on the title", async () => {
    // arrange
    const { user } = await renderPage();

    // act
    const dialog = await openManageFormulas(user);

    // assert
    expectOnlyDialog(dialog);
    expect(title("Manage formulas")).toHaveFocus();
    const rows = within(dialog).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Low energy days8 × weight + 5 × height − 3 × age + 0",
      "Strength clients10 × weight + 6 × height − 4 × age − 150",
    ]);
    for (const { name } of ownFormulas) {
      expect(editButton(name)).toBeEnabled();
      expect(deleteButton(name)).toBeEnabled();
    }
  });

  it.each([
    {
      way: "the close button",
      leave: (user: UserEvent) =>
        user.click(screen.getByRole("button", { name: "Close" })),
    },
    { way: "Escape", leave: (user: UserEvent) => user.keyboard("{Escape}") },
  ])("closes with $way and returns focus to the select", async ({ leave }) => {
    // arrange
    const { user } = await renderPage();
    await openManageFormulas(user);

    // act
    await leave(user);

    // assert
    await expectClosedToSelect();
  });

  it("works by keyboard alone and keeps focus inside", async () => {
    // arrange
    const { user } = await renderPage();
    const dialog = await openManageFormulas(user);
    const reached: (Element | null)[] = [];

    // act
    for (let presses = 0; presses < 9; presses += 1) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
      reached.push(document.activeElement);
    }

    // assert
    expect(reached.slice(0, 4)).toEqual([
      editButton("Low energy days"),
      deleteButton("Low energy days"),
      editButton("Strength clients"),
      deleteButton("Strength clients"),
    ]);

    expect(deleteButton("Strength clients")).toHaveFocus();

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(cancelButton()).toHaveFocus();

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(deleteButton("Strength clients")).toHaveFocus();

    // act
    await user.tab({ shift: true });
    await user.keyboard("{Enter}");

    // assert
    expect(title("Edit formula")).toBeInTheDocument();
    expect(field("Formula name")).toHaveFocus();
  });
});

describe("editing a formula", () => {
  it("shows the saved values in the same dialog", async () => {
    // arrange
    const { user } = await renderPage();
    const dialog = await openManageFormulas(user);

    // act
    await user.click(editButton("Strength clients"));

    // assert
    expectOnlyDialog(dialog);
    expect(dialog).toHaveAccessibleName("Edit formula");
    expect(field("Formula name")).toHaveFocus();
    expect(field("Formula name")).toHaveValue("Strength clients");
    expect(field("Weight (kg) ×")).toHaveValue("10");
    expect(field("Height (cm) ×")).toHaveValue("6");
    expect(field("Age (years) ×")).toHaveValue("-4");
    expect(field("Constant")).toHaveValue("-150");
    expect(band()).toHaveTextContent("Mara Ionescu");
    expect(band()).toHaveTextContent("1,500 kcal");
    expect(saveButton()).toBeEnabled();
  });

  it("saves numbers that give this client less than zero", async () => {
    // arrange
    const { user } = await renderPage();
    await openManageFormulas(user);
    await user.click(editButton("Strength clients"));

    // act
    await retype(user, "Constant", "-1770");

    // assert
    expect(band()).toHaveTextContent(/^Mara Ionescu-120 kcal$/);
    expect(saveButton()).not.toHaveAttribute("aria-disabled");

    // act
    await user.click(saveButton());

    // assert
    await screen.findByText("10 × weight + 6 × height − 4 × age − 1770");
    expect(saved).toEqual([
      {
        formulaId: STRENGTH_CLIENTS.id,
        draft: { ...draftOf(STRENGTH_CLIENTS), constant: -1770 },
      },
    ]);
  });

  it("returns to the list with the new values and leaves the draft alone", async () => {
    // arrange
    const { onChange, user } = await renderPage();
    const dialog = await openManageFormulas(user);
    await user.click(editButton("Strength clients"));
    await retype(user, "Formula name", "Strength phase");
    await retype(user, "Constant", "-100");

    // act
    await user.click(saveButton());

    // assert
    await waitFor(() => expect(editButton("Strength phase")).toHaveFocus());
    expectOnlyDialog(dialog);
    expect(dialog).toHaveAccessibleName("Manage formulas");
    expect(
      screen.getByText("10 × weight + 6 × height − 4 × age − 100"),
    ).toBeInTheDocument();
    expect(screen.getByText(CHANGED)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    // act
    await user.keyboard("{Escape}");

    // assert
    await expectClosedToSelect();
    expect(formulaSelect()).toHaveTextContent("Strength clients");
    expect(formulaSelect()).toHaveAccessibleDescription(CHANGED);
  });

  it("locks the dialog while it saves", async () => {
    // arrange
    const { answer, release } = heldAnswer(() => savedAnswer(STRENGTH_CLIENTS));
    answerSaves(answer);
    const { user } = await renderPage();
    const dialog = await openManageFormulas(user);
    await user.click(editButton("Strength clients"));
    await user.click(saveButton());
    expect(
      await screen.findByRole("button", { name: "Saving…" }),
    ).toHaveAttribute("aria-busy", "true");

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(dialog).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();

    // act
    release();

    // assert
    await waitFor(() => expect(editButton("Strength clients")).toHaveFocus());
  });

  it("keeps her entries when the name is taken, and Cancel returns to the list", async () => {
    // arrange
    answerSaves(() =>
      HttpResponse.json({ problems: { name: "taken" } }, { status: 422 }),
    );
    const { user } = await renderPage();
    await openManageFormulas(user);
    await user.click(editButton("Strength clients"));
    await retype(user, "Formula name", "Low energy days");
    await retype(user, "Constant", "-100");

    // act
    await user.click(saveButton());

    // assert
    await waitFor(() =>
      expect(field("Formula name")).toHaveAccessibleDescription(NAME_TAKEN),
    );
    expect(field("Formula name")).toHaveValue("Low energy days");
    expect(field("Constant")).toHaveValue("-100");

    // act
    await user.click(cancelButton());

    // assert
    expect(title("Manage formulas")).toBeInTheDocument();
    expect(editButton("Strength clients")).toHaveFocus();
  });

  it("says the formula no longer exists and lists the others", async () => {
    // arrange
    answerSaves(() => {
      ownFormulas = [LOW_ENERGY_DAYS];

      return notFoundAnswer();
    });
    const { user } = await renderPage();
    await openManageFormulas(user);
    await user.click(editButton("Strength clients"));

    // act
    await user.click(saveButton());

    // assert
    expect(await screen.findByText(GONE)).toBeInTheDocument();
    expect(field("Formula name")).toHaveValue("Strength clients");

    // act
    await user.click(cancelButton());

    // assert
    expect(title("Manage formulas")).toHaveFocus();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(editButton("Low energy days")).toBeInTheDocument();
  });

  it("closes on Cancel when the formula that no longer exists was her last", async () => {
    // arrange
    ownFormulas = [STRENGTH_CLIENTS];
    answerSaves(() => {
      ownFormulas = [];

      return notFoundAnswer();
    });
    const { user } = await renderPage();
    await openManageFormulas(user);
    await user.click(editButton("Strength clients"));
    await user.click(saveButton());
    await screen.findByText(GONE);

    // act
    await user.click(cancelButton());

    // assert
    await expectClosedToSelect();
  });
});

describe.each(VIEWPORTS)("deleting a formula, $viewport", ({ matches }) => {
  beforeEach(() => stubMatchMedia(matches));

  it("asks under the list, in the same dialog", async () => {
    // arrange
    const { user } = await renderPage();
    const dialog = await openManageFormulas(user);

    // act
    await user.click(deleteButton("Strength clients"));

    // assert
    expectOnlyDialog(dialog);
    expect(dialog).toHaveAccessibleName("Manage formulas");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(2);
    expect(within(dialog).getByTestId("sheet-footer")).toContainElement(
      question(STRENGTH_QUESTION),
    );
    expect(confirmButton()).toBeEnabled();
    expect(cancelButton()).toHaveFocus();
  });

  it.each([
    {
      way: "Cancel",
      leave: (user: UserEvent) => user.click(cancelButton()),
    },
    { way: "Escape", leave: (user: UserEvent) => user.keyboard("{Escape}") },
  ])("keeps the formula and the dialog with $way", async ({ leave }) => {
    // arrange
    const { user } = await renderPage();
    const dialog = await openManageFormulas(user);
    await user.click(deleteButton("Strength clients"));

    // act
    await leave(user);

    // assert
    expect(screen.queryByRole("group")).toBeNull();
    expectOnlyDialog(dialog);
    expect(deleteButton("Strength clients")).toHaveFocus();
    expect(deletedIds).toEqual([]);
  });

  it("gives way to another row's action", async () => {
    // arrange
    const { user } = await renderPage();
    await openManageFormulas(user);
    await user.click(deleteButton("Strength clients"));

    // act
    await user.click(deleteButton("Low energy days"));

    // assert
    expect(screen.getAllByRole("group")).toEqual([
      question("Delete “Low energy days”?"),
    ]);
    expect(cancelButton()).toHaveFocus();

    // act
    await user.click(editButton("Strength clients"));

    // assert
    expect(title("Edit formula")).toBeInTheDocument();
    expect(field("Formula name")).toHaveValue("Strength clients");
    expect(screen.queryByText("Delete “Low energy days”?")).toBeNull();
  });

  it("locks the dialog while it deletes, then drops the row and leaves the draft alone", async () => {
    // arrange
    const { answer, release } = heldAnswer(() =>
      deletedAnswer(STRENGTH_CLIENTS.id),
    );
    answerDeletes(answer);
    const { onChange, user } = await renderPage();
    const dialog = await openManageFormulas(user);
    await user.click(deleteButton("Strength clients"));

    // act
    await user.click(confirmButton());

    // assert
    const deleting = await screen.findByRole("button", { name: "Deleting…" });
    expect(deleting).toHaveAttribute("aria-busy", "true");
    expect(deleting).toHaveAttribute("aria-disabled", "true");
    expect(deleting).toHaveFocus();
    expect(cancelButton()).toBeDisabled();
    for (const { name } of ownFormulas) {
      expect(editButton(name)).toBeDisabled();
      expect(deleteButton(name)).toBeDisabled();
    }

    // act
    await user.click(deleting);
    await user.keyboard("{Escape}");

    // assert
    expect(question(STRENGTH_QUESTION)).toBeInTheDocument();

    // act
    release();

    // assert
    await waitFor(() => expect(title("Manage formulas")).toHaveFocus());
    expectOnlyDialog(dialog);
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(editButton("Low energy days")).toBeEnabled();
    expect(deletedIds).toEqual([STRENGTH_CLIENTS.id]);
    expect(screen.getByText(DELETED)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("closes once her last formula is deleted", async () => {
    // arrange
    ownFormulas = [STRENGTH_CLIENTS];
    const { user } = await renderPage();
    await openManageFormulas(user);
    await user.click(deleteButton("Strength clients"));

    // act
    await user.click(confirmButton());

    // assert
    await expectClosedToSelect();
    expect(formulaSelect()).toHaveAccessibleDescription(DELETED);

    // act
    await user.click(formulaSelect());

    // assert
    expect(
      await screen.findByRole("option", { name: "New formula" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "Manage formulas" }),
    ).toBeNull();
  });

  it("explains a failed delete between the question and the buttons, and can try again", async () => {
    // arrange
    answerDeletes(() => new HttpResponse("Server error", { status: 500 }));
    const { user } = await renderPage();
    await openManageFormulas(user);
    await user.click(deleteButton("Strength clients"));

    // act
    await user.click(confirmButton());

    // assert
    const alert = await within(question(STRENGTH_QUESTION)).findByRole("alert");
    expect(alert).toHaveTextContent(DELETE_FAILED);
    expect(
      screen.getByText(STRENGTH_QUESTION).compareDocumentPosition(alert),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(alert.compareDocumentPosition(confirmButton())).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    // act
    answerDeletes();
    await user.click(confirmButton());

    // assert
    await waitFor(() =>
      expect(screen.getAllByRole("listitem")).toHaveLength(1),
    );
  });

  it("says the formula no longer exists and lists the others", async () => {
    // arrange
    answerDeletes(() => {
      ownFormulas = [LOW_ENERGY_DAYS];

      return notFoundAnswer();
    });
    const { user } = await renderPage();
    await openManageFormulas(user);
    await user.click(deleteButton("Strength clients"));

    // act
    await user.click(confirmButton());

    // assert
    expect(await screen.findByText(GONE)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByRole("listitem")).toHaveLength(1),
    );

    // act
    await user.click(cancelButton());

    // assert
    expect(screen.queryByText(GONE)).toBeNull();
    expect(title("Manage formulas")).toHaveFocus();
  });
});

function draftOf({ id: _id, ...draft }: OwnFormulaView): OwnFormulaDraftInput {
  return draft;
}

function savedAnswer(formula: OwnFormulaView): Response {
  ownFormulas = ownFormulas.map((current) =>
    current.id === formula.id ? formula : current,
  );

  return HttpResponse.json({ status: "saved", formula });
}

function deletedAnswer(formulaId: unknown): Response {
  ownFormulas = ownFormulas.filter(({ id }) => id !== formulaId);

  return HttpResponse.json({ status: "deleted" });
}

function notFoundAnswer(): Response {
  return HttpResponse.json({ status: "not-found" }, { status: 404 });
}

function heldAnswer(answerOnceReleased: () => Response) {
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });

  return {
    answer: async () => {
      await released;

      return answerOnceReleased();
    },
    release: () => release(),
  };
}

function answerSaves(answer?: Answer) {
  server.use(
    http.put(
      `*${TRAINING_PROGRAMS_API_PATHS.ownFormula}`,
      async ({ params: { formulaId }, request }) => {
        const draft = (await request.json()) as OwnFormulaDraftInput;
        saved.push({ formulaId, draft });

        return answer
          ? answer()
          : savedAnswer({ ...draft, id: String(formulaId) });
      },
    ),
  );
}

function answerDeletes(answer?: Answer) {
  server.use(
    http.delete(
      `*${TRAINING_PROGRAMS_API_PATHS.ownFormula}`,
      ({ params: { formulaId } }) => {
        deletedIds.push(formulaId);

        return answer ? answer() : deletedAnswer(formulaId);
      },
    ),
  );
}

function renderPage() {
  return renderOwnFormulasPage({
    chosen: { formulaId: STRENGTH_CLIENTS.id, ...draftOf(STRENGTH_CLIENTS) },
    storedFormulas: () => ownFormulas,
  });
}

async function openManageFormulas(user: UserEvent): Promise<HTMLElement> {
  await chooseFormulaOption(user, "Manage formulas");

  return screen.findByRole("dialog", { name: "Manage formulas" });
}

function expectOnlyDialog(dialog: HTMLElement) {
  expect(screen.getAllByRole("dialog")).toEqual([dialog]);
}

async function expectClosedToSelect() {
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(formulaSelect()).toHaveFocus());
}

function title(name: string): HTMLElement {
  return screen.getByRole("heading", { level: 2, name });
}

function editButton(name: string): HTMLElement {
  return screen.getByRole("button", { name: `Edit ${name}` });
}

function deleteButton(name: string): HTMLElement {
  return screen.getByRole("button", { name: `Delete ${name}` });
}

function confirmButton(): HTMLElement {
  return screen.getByRole("button", { name: "Delete formula" });
}

function cancelButton(): HTMLElement {
  return screen.getByRole("button", { name: "Cancel" });
}

function saveButton(): HTMLElement {
  return screen.getByRole("button", { name: "Save" });
}

function question(name: string): HTMLElement {
  return screen.getByRole("group", { name });
}

function field(label: string): HTMLElement {
  return screen.getByRole("textbox", { name: label });
}

function band(): HTMLElement {
  return within(screen.getByRole("dialog")).getByRole("status");
}

async function retype(user: UserEvent, label: string, text: string) {
  await user.clear(field(label));
  await user.type(field(label), text);
}
