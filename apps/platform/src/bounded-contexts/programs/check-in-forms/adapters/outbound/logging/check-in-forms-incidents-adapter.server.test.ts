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

  it("reports an opening that was not recorded with the form id and the class and code of its cause only", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const checkInFormsIncidentsAdapter = new CheckInFormsIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );
    const cause = Object.assign(new Error("Left knee, on the stairs"), {
      code: "ECONNREFUSED",
    });

    // act
    checkInFormsIncidentsAdapter.formOpeningNotRecorded({
      formId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
      error: cause,
    });

    // assert
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      "Check-in form opening could not be recorded.",
      {
        eventCategory: "check_in_form_opening_not_recorded",
        errorClass: "Error",
        errorCode: "ECONNREFUSED",
        formId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
      },
    );
  });
});
