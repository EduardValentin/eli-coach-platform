import { afterEach, describe, expect, it, vi } from "vitest";

import { ConsoleLoggerAdapter } from "~/shared/logging/console-logger-adapter.server";

import { ProgramIncidentsAdapter } from "./program-incidents-adapter.server";

describe("ProgramIncidentsAdapter", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs a program that could not be started by client and the class and code of its cause only", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const programIncidentsAdapter = new ProgramIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );
    const cause = Object.assign(new Error("secret row contents"), {
      code: "ECONNREFUSED",
    });

    // act
    programIncidentsAdapter.programStartFailed({
      clientId: "client-1",
      error: cause,
    });

    // assert
    expect(consoleError).toHaveBeenCalledWith(
      "Program could not be started; nothing was saved.",
      {
        clientId: "client-1",
        errorCategory: "program_start_failure",
        errorClass: "Error",
        errorCode: "ECONNREFUSED",
      },
    );
  });

  it("logs a paid coaching that could not be settled by client and the class and code of its cause only", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const programIncidentsAdapter = new ProgramIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );
    const cause = Object.assign(new Error("secret provider answer"), {
      code: "ECONNRESET",
    });

    // act
    programIncidentsAdapter.paidCoachingNotSettled({
      clientId: "client-1",
      error: cause,
    });

    // assert
    expect(consoleError).toHaveBeenCalledWith(
      "Her renewal could not be settled after the publication; the program stays published.",
      {
        clientId: "client-1",
        errorCategory: "program_paid_coaching_settlement_failure",
        errorClass: "Error",
        errorCode: "ECONNRESET",
      },
    );
  });

  it.each([
    ["programPublicationEmailFailed", "program_publication_email_failure"],
    ["programPublicationBellFailed", "program_publication_bell_failure"],
  ] as const)(
    "logs %s by the three ids and the class and code of its cause, never the client's contact",
    (incident, errorCategory) => {
      // arrange
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      const programIncidentsAdapter = new ProgramIncidentsAdapter(
        new ConsoleLoggerAdapter(),
      );
      const cause = Object.assign(new Error("ana@example.com, Ana"), {
        code: "ECONNREFUSED",
      });

      // act
      programIncidentsAdapter[incident]({
        clientId: "client-1",
        programId: "program-1",
        versionNumber: 2,
        failure: "threw",
        cause,
      });

      // assert
      expect(consoleError).toHaveBeenCalledOnce();
      expect(consoleError.mock.calls[0][1]).toEqual({
        clientId: "client-1",
        programId: "program-1",
        versionNumber: 2,
        errorCategory,
        failure: "threw",
        errorClass: "Error",
        errorCode: "ECONNREFUSED",
      });
      expect(JSON.stringify(consoleError.mock.calls)).not.toContain(
        "ana@example.com",
      );
    },
  );

  it.each(["rejected", "unconfirmed", "no-contact"] as const)(
    "logs an email that failed as %s by that outcome, with no error class",
    (failure) => {
      // arrange
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      const programIncidentsAdapter = new ProgramIncidentsAdapter(
        new ConsoleLoggerAdapter(),
      );

      // act
      programIncidentsAdapter.programPublicationEmailFailed({
        clientId: "client-1",
        programId: "program-1",
        versionNumber: 1,
        failure,
      });

      // assert
      expect(consoleError.mock.calls[0][1]).toEqual({
        clientId: "client-1",
        programId: "program-1",
        versionNumber: 1,
        errorCategory: "program_publication_email_failure",
        failure,
      });
    },
  );

  it("logs a saved draft by her id and the version number", () => {
    // arrange
    const consoleInfo = vi
      .spyOn(console, "info")
      .mockImplementation(() => undefined);
    const programIncidentsAdapter = new ProgramIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );

    // act
    programIncidentsAdapter.draftSaved({
      clientId: "client-1",
      versionNumber: 2,
    });

    // assert
    expect(consoleInfo.mock.calls).toEqual([
      [
        "Program draft saved.",
        {
          clientId: "client-1",
          versionNumber: 2,
          eventCategory: "program_draft_saved",
        },
      ],
    ]);
  });

  it("logs a recipe swap by the ids of the client, version, day, recipe and alternative only", () => {
    // arrange
    const consoleInfo = vi
      .spyOn(console, "info")
      .mockImplementation(() => undefined);
    const programIncidentsAdapter = new ProgramIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );
    const swap = {
      clientId: "client-1",
      versionNumber: 2,
      day: "2026-12-14",
      placedRecipeId: "placed-pilaf",
      alternativeId: "placed-tuna-bowl",
    };

    // act
    programIncidentsAdapter.recipeSwapped({
      ...swap,
      ...{ name: "Tuna rice bowl", allergens: ["fish"] },
    });

    // assert
    expect(consoleInfo.mock.calls).toEqual([
      ["Recipe swapped.", { ...swap, eventCategory: "program_recipe_swapped" }],
    ]);
  });

  it("logs an undone recipe swap by the ids of the client, version, day and recipe only", () => {
    // arrange
    const consoleInfo = vi
      .spyOn(console, "info")
      .mockImplementation(() => undefined);
    const programIncidentsAdapter = new ProgramIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );
    const swap = {
      clientId: "client-1",
      versionNumber: 2,
      day: "2026-12-14",
      placedRecipeId: "placed-pilaf",
    };

    // act
    programIncidentsAdapter.recipeSwapUndone({
      ...swap,
      ...{ alternativeId: "placed-tuna-bowl", name: "Chicken pilaf" },
    });

    // assert
    expect(consoleInfo.mock.calls).toEqual([
      [
        "Recipe swap undone.",
        { ...swap, eventCategory: "program_recipe_swap_undone" },
      ],
    ]);
  });

  it("warns of a refused draft save by her id and the reason", () => {
    // arrange
    const consoleWarn = vi
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    const programIncidentsAdapter = new ProgramIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );

    // act
    programIncidentsAdapter.draftSaveRefused({
      clientId: "client-1",
      reason: "not-well-formed",
    });

    // assert
    expect(consoleWarn.mock.calls).toEqual([
      [
        "Program draft save refused.",
        {
          clientId: "client-1",
          reason: "not-well-formed",
          eventCategory: "program_draft_save_refused",
        },
      ],
    ]);
  });

  it.each([
    ["ownFormulaSaved", "Own formula saved.", "own_formula_saved"],
    ["ownFormulaDeleted", "Own formula deleted.", "own_formula_deleted"],
  ] as const)(
    "logs %s by the formula's id only",
    (incident, message, eventCategory) => {
      // arrange
      const consoleInfo = vi
        .spyOn(console, "info")
        .mockImplementation(() => undefined);
      const programIncidentsAdapter = new ProgramIncidentsAdapter(
        new ConsoleLoggerAdapter(),
      );

      // act
      programIncidentsAdapter[incident]({ formulaId: "formula-1" });

      // assert
      expect(consoleInfo.mock.calls).toEqual([
        [message, { eventCategory, formulaId: "formula-1" }],
      ]);
    },
  );

  it("logs an own formula that could not be created by the class and code of its cause only", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const programIncidentsAdapter = new ProgramIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );
    const cause = Object.assign(new Error("Strength clients, 6.25"), {
      code: "ECONNREFUSED",
    });

    // act
    programIncidentsAdapter.ownFormulaCreationFailed({ error: cause });

    // assert
    expect(consoleError.mock.calls).toEqual([
      [
        "Own formula could not be created.",
        {
          errorCategory: "own_formula_creation_failure",
          errorClass: "Error",
          errorCode: "ECONNREFUSED",
        },
      ],
    ]);
  });

  it.each([
    [
      "ownFormulaEditFailed",
      "Own formula edit could not be written.",
      "own_formula_edit_failure",
    ],
    [
      "ownFormulaDeletionFailed",
      "Own formula could not be deleted.",
      "own_formula_deletion_failure",
    ],
  ] as const)(
    "logs %s by the formula's id and the class and code of its cause only",
    (incident, message, errorCategory) => {
      // arrange
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      const programIncidentsAdapter = new ProgramIncidentsAdapter(
        new ConsoleLoggerAdapter(),
      );
      const cause = Object.assign(new Error("Strength clients, 6.25"), {
        code: "ECONNREFUSED",
      });

      // act
      programIncidentsAdapter[incident]({
        formulaId: "formula-1",
        error: cause,
      });

      // assert
      expect(consoleError.mock.calls).toEqual([
        [
          message,
          {
            errorCategory,
            errorClass: "Error",
            errorCode: "ECONNREFUSED",
            formulaId: "formula-1",
          },
        ],
      ]);
    },
  );

  it("logs a publication by client and version with its warning counts only", () => {
    // arrange
    const consoleInfo = vi
      .spyOn(console, "info")
      .mockImplementation(() => undefined);
    const programIncidentsAdapter = new ProgramIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );

    // act
    programIncidentsAdapter.programPublished({
      clientId: "client-1",
      versionNumber: 2,
      warningCounts: { "empty-meals": 1, "allergen-in-food": 2 },
    });

    // assert
    expect(consoleInfo.mock.calls).toEqual([
      [
        "Program published.",
        {
          clientId: "client-1",
          versionNumber: 2,
          eventCategory: "program_published",
          warningCounts: { "empty-meals": 1, "allergen-in-food": 2 },
        },
      ],
    ]);
  });

  it("logs a publication whose warnings were not counted by client, version and the class and code of its cause only", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const programIncidentsAdapter = new ProgramIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );
    const cause = Object.assign(new Error("sesame, kiwi"), {
      code: "ECONNREFUSED",
    });

    // act
    programIncidentsAdapter.publicationWarningsNotCounted({
      clientId: "client-1",
      versionNumber: 2,
      error: cause,
    });

    // assert
    expect(consoleError.mock.calls).toEqual([
      [
        "A publication's warnings could not be counted; the publication stands.",
        {
          clientId: "client-1",
          versionNumber: 2,
          errorCategory: "program_publication_warning_count_failure",
          errorClass: "Error",
          errorCode: "ECONNREFUSED",
        },
      ],
    ]);
  });
});
