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
});
