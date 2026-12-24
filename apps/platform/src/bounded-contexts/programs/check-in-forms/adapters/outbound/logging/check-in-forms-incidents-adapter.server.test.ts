import { DrizzleQueryError } from "drizzle-orm";
import { DatabaseError } from "pg";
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
    const cause = Object.assign(
      new DatabaseError("Left knee, on the stairs", 24, "error"),
      { code: "42703" },
    );
    const error = new DrizzleQueryError(
      "update check_in_forms set coach_opened_at = $1",
      ["Left knee, on the stairs"],
      cause,
    );

    // act
    checkInFormsIncidentsAdapter.formOpeningNotRecorded({
      formId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
      error,
    });

    // assert
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      "Check-in form opening could not be recorded.",
      {
        eventCategory: "check_in_form_opening_not_recorded",
        errorClass: "error",
        errorCode: "42703",
        formId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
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

  it("reports a reminder that was not saved with her client id and the kind of error, never its message", () => {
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
    checkInFormsIncidentsAdapter.reminderNotSaved({
      clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      cause,
    });

    // assert
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      "A check-in form's reminder could not be saved; the next check tries again.",
      {
        clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
        errorCategory: "check_in_form_reminder_not_saved",
        errorClass: "Error",
        errorCode: "23505",
      },
    );
  });

  it.each([
    ["without a cause", undefined, {}],
    [
      "with the kind of error and never its message",
      Object.assign(new Error("no route to ana@example.com"), {
        code: "ECONNRESET",
      }),
      { errorClass: "Error", errorCode: "ECONNRESET" },
    ],
  ])(
    "warns of a failed email attempt by ids %s",
    (_label, cause, errorFields) => {
      // arrange
      const consoleWarn = vi
        .spyOn(console, "warn")
        .mockImplementation(() => undefined);
      const checkInFormsIncidentsAdapter = new CheckInFormsIncidentsAdapter(
        new ConsoleLoggerAdapter(),
      );

      // act
      checkInFormsIncidentsAdapter.formDueEmailIncidents.emailAttemptFailed({
        clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
        id: "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
        failure: "threw",
        cause,
      });

      // assert
      expect(consoleWarn).toHaveBeenCalledExactlyOnceWith(
        "An attempt to email a check-in form's due notice failed; a later check tries again.",
        {
          clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
          noticeId: "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
          errorCategory: "check_in_form_due_email_attempt_failed",
          failure: "threw",
          ...errorFields,
        },
      );
    },
  );

  it.each([
    ["email", "rejected"],
    ["bell", "threw"],
  ] as const)(
    "warns that telling the coach of a sent form failed by %s, with ids and the reason and nothing else",
    (channel, reason) => {
      // arrange
      const consoleWarn = vi
        .spyOn(console, "warn")
        .mockImplementation(() => undefined);
      const checkInFormsIncidentsAdapter = new CheckInFormsIncidentsAdapter(
        new ConsoleLoggerAdapter(),
      );

      // act
      checkInFormsIncidentsAdapter.formSentNoticeFailed({
        formId: "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
        clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
        channel,
        reason,
        ...{ clientName: "Maria Ionescu", pain: "reported" },
      });

      // assert
      expect(consoleWarn).toHaveBeenCalledExactlyOnceWith(
        "Telling the coach of a sent check-in form failed on one channel; it is not tried again.",
        {
          formId: "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
          clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
          errorCategory: "check_in_form_sent_notice_failed",
          channel,
          reason,
        },
      );
    },
  );

  it("reports a given-up email by ids and its number of attempts", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const checkInFormsIncidentsAdapter = new CheckInFormsIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );

    // act
    checkInFormsIncidentsAdapter.formDueEmailIncidents.emailGivenUp({
      clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      id: "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
      attempts: 31,
    });

    // assert
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      "A check-in form's due email was given up; she has only the bell notification.",
      {
        clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
        noticeId: "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
        errorCategory: "check_in_form_due_email_given_up",
        attempts: 31,
      },
    );
  });

  it.each([
    ["without a cause", undefined, {}],
    [
      "with the kind of error and never its message",
      Object.assign(new Error("no route to ana@example.com"), {
        code: "ECONNRESET",
      }),
      { errorClass: "Error", errorCode: "ECONNRESET" },
    ],
  ])(
    "warns of a failed reminder email attempt by ids %s",
    (_label, cause, errorFields) => {
      // arrange
      const consoleWarn = vi
        .spyOn(console, "warn")
        .mockImplementation(() => undefined);
      const checkInFormsIncidentsAdapter = new CheckInFormsIncidentsAdapter(
        new ConsoleLoggerAdapter(),
      );

      // act
      checkInFormsIncidentsAdapter.reminderEmailIncidents.emailAttemptFailed({
        clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
        id: "5d0c7f0a-6f0e-4b52-9d3c-1f6a2b7c8d90",
        failure: "threw",
        cause,
      });

      // assert
      expect(consoleWarn).toHaveBeenCalledExactlyOnceWith(
        "An attempt to email a check-in form's reminder failed; a later check tries again.",
        {
          clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
          reminderId: "5d0c7f0a-6f0e-4b52-9d3c-1f6a2b7c8d90",
          errorCategory: "check_in_form_reminder_email_attempt_failed",
          failure: "threw",
          ...errorFields,
        },
      );
    },
  );

  it("reports a given-up reminder email by ids and its number of attempts", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const checkInFormsIncidentsAdapter = new CheckInFormsIncidentsAdapter(
      new ConsoleLoggerAdapter(),
    );

    // act
    checkInFormsIncidentsAdapter.reminderEmailIncidents.emailGivenUp({
      clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      id: "5d0c7f0a-6f0e-4b52-9d3c-1f6a2b7c8d90",
      attempts: 31,
    });

    // assert
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      "A check-in form's reminder email was given up; she has only the bell notification.",
      {
        clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
        reminderId: "5d0c7f0a-6f0e-4b52-9d3c-1f6a2b7c8d90",
        errorCategory: "check_in_form_reminder_email_given_up",
        attempts: 31,
      },
    );
  });
});
