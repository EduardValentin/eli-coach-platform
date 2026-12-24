import { afterEach, describe, expect, it, vi } from "vitest";

import { ConsoleLoggerAdapter } from "~/shared/logging/console-logger-adapter.server";

import { CheckInFormsIncidentsAdapter } from "./check-in-forms-incidents-adapter.server";

describe("CheckInFormsIncidentsAdapter", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("warns with the role and the attachment id and nothing else", () => {
    // arrange
    const consoleWarn = vi
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    const checkInFormsIncidentsAdapter = new CheckInFormsIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );

    // act
    checkInFormsIncidentsAdapter.attachmentAccessRefused({
      requesterRole: "COACH",
      attachmentId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
    });

    // assert
    expect(consoleWarn).toHaveBeenCalledWith(
      "Check-in form attachment access refused.",
      {
        eventCategory: "check_in_form_attachment_access_refused",
        attachmentId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
        requesterRole: "COACH",
      },
    );
  });

  it("warns with the role and the form id and nothing else", () => {
    // arrange
    const consoleWarn = vi
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    const checkInFormsIncidentsAdapter = new CheckInFormsIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );

    // act
    checkInFormsIncidentsAdapter.formAccessRefused({
      requesterRole: "CLIENT",
      formId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
    });

    // assert
    expect(consoleWarn).toHaveBeenCalledExactlyOnceWith(
      "Check-in form access refused.",
      {
        eventCategory: "check_in_form_access_refused",
        formId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
        requesterRole: "CLIENT",
      },
    );
  });

  it("reports a notice that was not saved with her client id and the kind of error, never its message", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const checkInFormsIncidentsAdapter = new CheckInFormsIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );
    const cause = Object.assign(
      new Error("insert failed for ana@example.com"),
      { code: "23505" },
    );

    // act
    checkInFormsIncidentsAdapter.noticeNotSaved({
      clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      cause,
    });

    // assert
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      "A check-in form's due notice could not be saved; the next check tries again.",
      {
        clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
        errorCategory: "check_in_form_due_notice_not_saved",
        errorClass: "Error",
        errorCode: "23505",
      },
    );
  });
});
