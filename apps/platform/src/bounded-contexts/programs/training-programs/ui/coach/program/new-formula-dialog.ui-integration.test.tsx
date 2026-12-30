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

import type {
  OwnFormulaDraftInput,
  OwnFormulaDraftProblems,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { OwnFormulaView } from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import { ownFormulasPath } from "~/bounded-contexts/programs/training-programs/public/paths";
import {
  chooseFormulaOption,
  formulaSelect,
  renderOwnFormulasPage,
} from "~test-support/own-formulas-page";
import { stubBrowserApis } from "~test-support/program-session-harness";
import { matchesNarrowerThan, stubMatchMedia } from "~test-support/viewport";

type Entries = {
  name?: string;
  weight?: string;
  height?: string;
  age?: string;
  constant?: string;
};

const PHONE_WIDTH = 390;
const NEW_FORMULA_ID = "0d0f6f0e-3f63-4b0c-8a4e-5b7a1c1f2e09";

const WEIGHT = "Weight (kg) ×";
const HEIGHT = "Height (cm) ×";
const AGE = "Age (years) ×";
const CONSTANT = "Constant";
const NUMBER_LABELS = [WEIGHT, HEIGHT, AGE, CONSTANT];

const STRENGTH_ENTRIES: Entries = {
  name: "Strength clients",
  weight: "10",
  height: "6",
  age: "-4",
  constant: "-150",
};
const STRENGTH_DRAFT: OwnFormulaDraftInput = {
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6,
  ageMultiplier: -4,
  constant: -150,
};

const REFUSAL =
  "This formula gives -120 kcal for Mara Ionescu. A resting rate must be above zero.";
const SAVE_FAILED = "We couldn't save the formula. Try again in a moment.";
const NAME_TAKEN = "You already have a formula with this name.";

const server = setupServer();

let ownFormulas: OwnFormulaView[];
let sent: unknown[];

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));

beforeEach(() => {
  stubBrowserApis();
  stubMatchMedia(() => false);
  ownFormulas = [];
  sent = [];
  answerSaves(savedAnswer);
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.unstubAllGlobals();
});

afterAll(() => server.close());

describe("the New formula dialog", () => {
  it("opens empty from the select, with focus on the name", async () => {
    // arrange
    const { user } = await renderPage();

    // act
    const dialog = await openNewFormula(user);

    // assert
    expect(screen.getAllByRole("dialog")).toEqual([dialog]);
    expect(field("Formula name")).toHaveFocus();
    expect(field("Formula name")).toHaveValue("");
    for (const label of NUMBER_LABELS) {
      expect(field(label)).toHaveValue("");
    }
    expect(
      within(dialog).getByRole("heading", { level: 3, name: "Resting rate" }),
    ).toBeInTheDocument();
    expect(band()).toHaveTextContent("Mara Ionescu");
    expect(band()).toHaveTextContent("Not known");
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toBeEnabled();
    expect(saveButton()).toBeEnabled();
  });

  it("shows what the formula gives her client after each keystroke that completes it", async () => {
    // arrange
    const { user } = await renderPage();
    await openNewFormula(user);
    await fill(user, { weight: "10", height: "6", age: "-4" });
    const shown: (string | null)[] = [band().textContent];

    // act
    for (const key of "-150") {
      await user.type(field(CONSTANT), key);
      shown.push(band().textContent);
    }

    // assert
    expect(shown.map((text) => text?.replace("Mara Ionescu", ""))).toEqual([
      "—Not known",
      "—Not known",
      "1,649 kcal",
      "1,635 kcal",
      "1,500 kcal",
    ]);

    // act
    await user.clear(field(HEIGHT));

    // assert
    expect(band()).toHaveTextContent("Not known");
  });

  it("counts a decimal comma and a typographic minus", async () => {
    // arrange
    const { user } = await renderPage();
    await openNewFormula(user);
    await fill(user, {
      ...STRENGTH_ENTRIES,
      height: "6,25",
      age: "−4",
      constant: "0",
    });

    // assert
    expect(band()).toHaveTextContent("1,695 kcal");

    // act
    await user.click(saveButton());

    // assert
    await waitFor(() =>
      expect(sent).toEqual([
        {
          ...STRENGTH_DRAFT,
          heightMultiplier: 6.25,
          ageMultiplier: -4,
          constant: 0,
        },
      ]),
    );
  });
});

describe("a new formula's problems", () => {
  it("asks for everything that is missing and clears each problem once its field is valid", async () => {
    // arrange
    const { user } = await renderPage();
    await openNewFormula(user);

    // act
    await user.click(saveButton());

    // assert
    await waitFor(() =>
      expect(field("Formula name")).toHaveAccessibleDescription(
        "Enter a name.",
      ),
    );
    for (const label of NUMBER_LABELS) {
      expect(field(label)).toHaveAccessibleDescription("Enter a number.");
      expect(field(label)).toBeInvalid();
    }
    expect(field("Formula name")).toHaveFocus();
    expect(sent).toEqual([]);

    // act
    await user.type(field("Formula name"), "S");
    await user.type(field(WEIGHT), "1");

    // assert
    expect(field("Formula name")).toBeValid();
    expect(field(WEIGHT)).toBeValid();
    expect(screen.queryByText("Enter a name.")).toBeNull();
    expect(screen.getAllByText("Enter a number.")).toHaveLength(3);
  });

  it.each([
    {
      entries: { weight: "10000.01" },
      label: WEIGHT,
      problem: "Use a number between -10,000 and 10,000.",
    },
    {
      entries: { height: "6.255" },
      label: HEIGHT,
      problem: "Use at most 2 decimals.",
    },
    {
      entries: { name: "n".repeat(81) },
      label: "Formula name",
      problem: "Use at most 80 characters.",
    },
  ])("says “$problem”", async ({ entries, label, problem }) => {
    // arrange
    const { user } = await renderPage();
    await openNewFormula(user);
    await fill(user, { ...STRENGTH_ENTRIES, ...entries });

    // act
    await user.click(saveButton());

    // assert
    await waitFor(() =>
      expect(field(label)).toHaveAccessibleDescription(problem),
    );
    expect(field(label)).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it("refuses a formula that gives her client zero or less, with the reason", async () => {
    // arrange
    const { user } = await renderPage();
    await openNewFormula(user);
    await fill(user, { ...STRENGTH_ENTRIES, constant: "-1770" });

    // act
    await user.click(saveButton());
    await user.type(field(CONSTANT), "{Enter}");

    // assert
    expect(band()).toHaveTextContent("-120 kcal");
    expect(within(band()).getByText(REFUSAL)).toBeInTheDocument();
    expect(saveButton()).toHaveAttribute("aria-disabled", "true");
    expect(saveButton()).toHaveAccessibleDescription(REFUSAL);
    saveButton().focus();
    expect(saveButton()).toHaveFocus();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it("keeps her entries when the name is taken, and says so until she changes it", async () => {
    // arrange
    answerSaves(() => problemsAnswer({ name: "taken" }));
    const { onChange, user } = await renderPage();
    await openNewFormula(user);
    await fill(user, STRENGTH_ENTRIES);

    // act
    await user.click(saveButton());

    // assert
    await waitFor(() =>
      expect(field("Formula name")).toHaveAccessibleDescription(NAME_TAKEN),
    );
    expect(field("Formula name")).toHaveFocus();
    expectEntriesKept();
    expect(onChange).not.toHaveBeenCalled();

    // act
    await user.type(field("Formula name"), " 2");

    // assert
    expect(screen.queryByText(NAME_TAKEN)).toBeNull();
  });

  it("says the name is taken again when a second save is refused the same way", async () => {
    // arrange
    answerSaves(() => problemsAnswer({ name: "taken" }));
    const { user } = await renderPage();
    await openNewFormula(user);
    await fill(user, STRENGTH_ENTRIES);
    await user.click(saveButton());
    await screen.findByText(NAME_TAKEN);
    await user.type(field("Formula name"), "2");

    // act
    await user.click(saveButton());

    // assert
    expect(await screen.findByText(NAME_TAKEN)).toBeInTheDocument();
    expect(sent).toHaveLength(2);
  });

  it.each([
    {
      failure: "a server error",
      answer: () => new HttpResponse("Server error", { status: 500 }),
    },
    { failure: "an unreachable server", answer: () => HttpResponse.error() },
  ])("keeps her entries after $failure", async ({ answer }) => {
    // arrange
    answerSaves(answer);
    const { onChange, user } = await renderPage();
    await openNewFormula(user);
    await fill(user, STRENGTH_ENTRIES);

    // act
    await user.click(saveButton());

    // assert
    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_FAILED);
    expectEntriesKept();
    expect(saveButton()).not.toHaveAttribute("aria-disabled");
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("saving a new formula", () => {
  it("locks the dialog while it saves, then chooses the formula and closes", async () => {
    // arrange
    let release: () => void = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    answerSaves(async (draft) => {
      await released;

      return savedAnswer(draft);
    });
    const { onChange, user } = await renderPage();
    const dialog = await openNewFormula(user);
    await fill(user, { ...STRENGTH_ENTRIES, name: "  Strength clients " });

    // act
    await user.click(saveButton());

    // assert
    const saving = await within(dialog).findByRole("button", {
      name: "Saving…",
    });
    expect(saving).toHaveAttribute("aria-busy", "true");
    expect(saving).toHaveAttribute("aria-disabled", "true");
    expect(saving).toHaveFocus();
    for (const label of ["Formula name", ...NUMBER_LABELS]) {
      expect(field(label)).toHaveAttribute("readonly");
    }
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toBeDisabled();

    // act
    await user.click(saving);
    await user.keyboard("{Escape}");

    // assert
    expect(dialog).toBeInTheDocument();

    // act
    release();

    // assert
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([STRENGTH_DRAFT]);
    const { name, ...numbers } = STRENGTH_DRAFT;
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        ownFormula: { formulaId: NEW_FORMULA_ID, name, ...numbers },
        restingRateKcal: 1500,
      }),
    );
    expect(formulaSelect()).toHaveTextContent("Strength clients");
    expect(formulaSelect()).toHaveAccessibleDescription("");
    expect(formulaSelect()).toHaveFocus();
  });

  it("saves and chooses the formula while her client's weight is missing", async () => {
    // arrange
    const { onChange, user } = await renderPage({ weightKg: null });
    await openNewFormula(user);
    await fill(user, STRENGTH_ENTRIES);

    // assert
    expect(band()).toHaveTextContent("Not known");

    // act
    await user.click(saveButton());

    // assert
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        ownFormula: expect.objectContaining({ formulaId: NEW_FORMULA_ID }),
        restingRateKcal: null,
      }),
    );
  });
});

describe("leaving the New formula dialog", () => {
  it.each([
    {
      way: "Cancel",
      leave: (user: UserEvent) =>
        user.click(screen.getByRole("button", { name: "Cancel" })),
    },
    {
      way: "the close button",
      leave: (user: UserEvent) =>
        user.click(screen.getByRole("button", { name: "Close" })),
    },
    {
      way: "Escape",
      leave: (user: UserEvent) => user.keyboard("{Escape}"),
    },
  ])("closes with $way without saving or asking", async ({ leave }) => {
    // arrange
    const { onChange, user } = await renderPage();
    await openNewFormula(user);
    await fill(user, STRENGTH_ENTRIES);

    // act
    await leave(user);

    // assert
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(formulaSelect()).toHaveFocus());
    expect(sent).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();

    // act
    await openNewFormula(user);

    // assert
    expect(field("Formula name")).toHaveValue("");
  });
});

describe("the New formula dialog on a phone", () => {
  beforeEach(() => {
    stubMatchMedia((query) => matchesNarrowerThan(query, PHONE_WIDTH));
  });

  it("is a bottom sheet with Save and use under Cancel and focus on the name", async () => {
    // arrange
    const { user } = await renderPage();

    // act
    const dialog = await openNewFormula(user);

    // assert
    expect(within(dialog).getByTestId("sheet-handle")).toBeInTheDocument();
    expect(field("Formula name")).toHaveFocus();
    const actions = saveButton().parentElement;
    expect(actions).toHaveClass("flex-col-reverse");
    expect(actions?.firstElementChild).toBe(saveButton());
  });

  it("saves, closes and returns focus to the select", async () => {
    // arrange
    const { user } = await renderPage();
    await openNewFormula(user);
    await fill(user, STRENGTH_ENTRIES);

    // act
    await user.click(saveButton());

    // assert
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(formulaSelect()).toHaveFocus());
    expect(formulaSelect()).toHaveTextContent("Strength clients");
  });
});

function savedAnswer(draft: OwnFormulaDraftInput): Response {
  const formula = { id: NEW_FORMULA_ID, ...draft };
  ownFormulas = [...ownFormulas, formula];

  return HttpResponse.json({ status: "saved", formula });
}

function problemsAnswer(problems: OwnFormulaDraftProblems): Response {
  return HttpResponse.json({ problems }, { status: 422 });
}

function answerSaves(
  answer: (draft: OwnFormulaDraftInput) => Response | Promise<Response>,
) {
  server.use(
    http.post(`*${ownFormulasPath()}`, async ({ request }) => {
      const draft = (await request.json()) as OwnFormulaDraftInput;
      sent.push(draft);

      return answer(draft);
    }),
  );
}

function renderPage(facts: { weightKg?: number | null } = {}) {
  return renderOwnFormulasPage({ facts, storedFormulas: () => ownFormulas });
}

async function openNewFormula(user: UserEvent): Promise<HTMLElement> {
  await chooseFormulaOption(user, "New formula");

  return screen.findByRole("dialog", { name: "New formula" });
}

function field(label: string): HTMLElement {
  return screen.getByRole("textbox", { name: label });
}

function band(): HTMLElement {
  return within(screen.getByRole("dialog")).getByRole("status");
}

function saveButton(): HTMLElement {
  return screen.getByRole("button", { name: "Save and use" });
}

async function fill(user: UserEvent, entries: Entries) {
  const typed: [string, string | undefined][] = [
    ["Formula name", entries.name],
    [WEIGHT, entries.weight],
    [HEIGHT, entries.height],
    [AGE, entries.age],
    [CONSTANT, entries.constant],
  ];

  for (const [label, text] of typed) {
    if (text === undefined) continue;
    await user.click(field(label));
    await user.paste(text);
  }
}

function expectEntriesKept() {
  expect(field("Formula name")).toHaveValue("Strength clients");
  expect(field(WEIGHT)).toHaveValue("10");
  expect(field(HEIGHT)).toHaveValue("6");
  expect(field(AGE)).toHaveValue("-4");
  expect(field(CONSTANT)).toHaveValue("-150");
}
