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
        cause,
      });

      // assert
      expect(consoleError).toHaveBeenCalledOnce();
      expect(consoleError.mock.calls[0][1]).toEqual({
        clientId: "client-1",
        programId: "program-1",
        versionNumber: 2,
        errorCategory,
        errorClass: "Error",
        errorCode: "ECONNREFUSED",
      });
      expect(JSON.stringify(consoleError.mock.calls)).not.toContain(
        "ana@example.com",
      );
    },
  );
});
