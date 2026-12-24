import { describe, expect, it } from "vitest";

import type { FirstFormSend } from "../check-in-form";

import type { FormSentEmailDelivery } from "./form-sent-email-port";
import type { FormSentNotice } from "./form-sent-notice";
import type { FormSentNoticeFailure } from "./form-sent-notice-incidents-port";
import { TellCoachFormSentUseCase } from "./tell-coach-form-sent-use-case";

const SENT: FirstFormSend = {
  formId: "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
  clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  sentAt: new Date("2026-12-24T22:30:00.000Z"),
  pain: "reported",
};

const NOTICE: FormSentNotice = { ...SENT, clientName: "Maria Ionescu" };

type Answers = {
  clientName: string | null | Error;
  coachTimeZone: string | Error;
  emailDelivery: FormSentEmailDelivery | Error;
  bellError: Error | null;
  incidentsError: Error | null;
};

async function answerOf<Value>(answer: Value | Error): Promise<Value> {
  if (answer instanceof Error) {
    throw answer;
  }

  return answer;
}

function createTellCoachFormSent(overrides: Partial<Answers> = {}) {
  const answers: Answers = {
    clientName: "Maria Ionescu",
    coachTimeZone: "Europe/Bucharest",
    emailDelivery: "sent",
    bellError: null,
    incidentsError: null,
    ...overrides,
  };
  const emailed: (FormSentNotice & { coachTimeZone: string })[] = [];
  const bellItems: FormSentNotice[] = [];
  const incidents: FormSentNoticeFailure[] = [];

  const tellCoachFormSentUseCase = new TellCoachFormSentUseCase({
    clientNamePort: { fullNameOf: () => answerOf(answers.clientName) },
    coachTimeZonePort: { read: () => answerOf(answers.coachTimeZone) },
    formSentEmailPort: {
      formSent: (notice) => {
        emailed.push(notice);

        return answerOf(answers.emailDelivery);
      },
    },
    formSentBellPort: {
      record: async (notice) => {
        if (answers.bellError) {
          throw answers.bellError;
        }
        bellItems.push(notice);
      },
    },
    formSentNoticeIncidentsPort: {
      formSentNoticeFailed: (failure) => {
        incidents.push(failure);
        if (answers.incidentsError) {
          throw answers.incidentsError;
        }
      },
    },
  });

  return { tellCoachFormSentUseCase, emailed, bellItems, incidents };
}

function failureOn(
  channel: FormSentNoticeFailure["channel"],
  reason: FormSentNoticeFailure["reason"],
): FormSentNoticeFailure {
  return { formId: SENT.formId, clientId: SENT.clientId, channel, reason };
}

describe("TellCoachFormSentUseCase", () => {
  it("records the bell item and sends the email with her name and the coach's time zone", async () => {
    // arrange
    const { tellCoachFormSentUseCase, emailed, bellItems, incidents } =
      createTellCoachFormSent();

    // act
    await tellCoachFormSentUseCase.execute(SENT);

    // assert
    expect(bellItems).toEqual([NOTICE]);
    expect(emailed).toEqual([{ ...NOTICE, coachTimeZone: "Europe/Bucharest" }]);
    expect(incidents).toEqual([]);
  });

  it("tells the coach of a client who has no name to show", async () => {
    // arrange
    const { tellCoachFormSentUseCase, emailed, bellItems, incidents } =
      createTellCoachFormSent({ clientName: "" });

    // act
    await tellCoachFormSentUseCase.execute(SENT);

    // assert
    expect(bellItems).toEqual([{ ...SENT, clientName: "" }]);
    expect(emailed).toEqual([
      { ...SENT, clientName: "", coachTimeZone: "Europe/Bucharest" },
    ]);
    expect(incidents).toEqual([]);
  });

  it.each([
    ["is not found", null],
    ["cannot be read", new Error("clients are down")],
  ])(
    "tells the coach nothing and reports both channels when her record %s",
    async (_label, clientName) => {
      // arrange
      const { tellCoachFormSentUseCase, emailed, bellItems, incidents } =
        createTellCoachFormSent({ clientName });

      // act
      await tellCoachFormSentUseCase.execute(SENT);

      // assert
      expect(emailed).toEqual([]);
      expect(bellItems).toEqual([]);
      expect(incidents).toEqual([
        failureOn("email", "client-unreadable"),
        failureOn("bell", "client-unreadable"),
      ]);
    },
  );

  it("still sends the email when the bell item cannot be recorded", async () => {
    // arrange
    const { tellCoachFormSentUseCase, emailed, incidents } =
      createTellCoachFormSent({ bellError: new Error("inbox is down") });

    // act
    await tellCoachFormSentUseCase.execute(SENT);

    // assert
    expect(emailed).toEqual([{ ...NOTICE, coachTimeZone: "Europe/Bucharest" }]);
    expect(incidents).toEqual([failureOn("bell", "threw")]);
  });

  it.each(["rejected", "unconfirmed", "timed-out"] as const)(
    "still records the bell item and reports an email left %s",
    async (emailDelivery) => {
      // arrange
      const { tellCoachFormSentUseCase, bellItems, incidents } =
        createTellCoachFormSent({ emailDelivery });

      // act
      await tellCoachFormSentUseCase.execute(SENT);

      // assert
      expect(bellItems).toEqual([NOTICE]);
      expect(incidents).toEqual([failureOn("email", emailDelivery)]);
    },
  );

  it("still records the bell item when sending the email throws", async () => {
    // arrange
    const { tellCoachFormSentUseCase, bellItems, incidents } =
      createTellCoachFormSent({ emailDelivery: new Error("provider down") });

    // act
    await tellCoachFormSentUseCase.execute(SENT);

    // assert
    expect(bellItems).toEqual([NOTICE]);
    expect(incidents).toEqual([failureOn("email", "threw")]);
  });

  it("records the bell item and attempts no email when the coach's time zone cannot be read", async () => {
    // arrange
    const { tellCoachFormSentUseCase, emailed, bellItems, incidents } =
      createTellCoachFormSent({
        coachTimeZone: new Error("scheduling is down"),
      });

    // act
    await tellCoachFormSentUseCase.execute(SENT);

    // assert
    expect(bellItems).toEqual([NOTICE]);
    expect(emailed).toEqual([]);
    expect(incidents).toEqual([failureOn("email", "time-zone-unreadable")]);
  });

  it("does not fail when her record is not found and the incidents cannot be reported", async () => {
    // arrange
    const { tellCoachFormSentUseCase, incidents } = createTellCoachFormSent({
      clientName: null,
      incidentsError: new Error("log is down"),
    });

    // act
    const telling = tellCoachFormSentUseCase.execute(SENT);

    // assert
    await expect(telling).resolves.toBeUndefined();
    expect(incidents).toEqual([
      failureOn("email", "client-unreadable"),
      failureOn("bell", "client-unreadable"),
    ]);
  });

  it("reports a refused email once, with its own reason, when the incident cannot be reported", async () => {
    // arrange
    const { tellCoachFormSentUseCase, bellItems, incidents } =
      createTellCoachFormSent({
        emailDelivery: "rejected",
        incidentsError: new Error("log is down"),
      });

    // act
    await tellCoachFormSentUseCase.execute(SENT);

    // assert
    expect(bellItems).toEqual([NOTICE]);
    expect(incidents).toEqual([failureOn("email", "rejected")]);
  });

  it("reports each channel when both fail", async () => {
    // arrange
    const { tellCoachFormSentUseCase, incidents } = createTellCoachFormSent({
      bellError: new Error("inbox is down"),
      emailDelivery: new Error("provider down"),
    });

    // act
    await tellCoachFormSentUseCase.execute(SENT);

    // assert
    expect(incidents).toHaveLength(2);
    expect(incidents).toEqual(
      expect.arrayContaining([
        failureOn("email", "threw"),
        failureOn("bell", "threw"),
      ]),
    );
  });
});
