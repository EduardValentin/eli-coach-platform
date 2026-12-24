import { describe, expect, it } from "vitest";

import { CalendarDay, type SentForm } from "../check-in-form";

import type { EmailFailure, EmailStatus, NoticeEmail } from "./notice-email";
import type { NoticeEmailDeliveryPort } from "./notice-email-delivery-port";
import { SendNoticeEmailsUseCase } from "./send-notice-emails-use-case";

const EIGHT_IN_BUCHAREST = "2026-12-18T06:00:00.000Z";
const BUCHAREST_WINTER_OFFSET_MS = 2 * 60 * 60 * 1000;

const ANA = "client-ana";
const MARIA = "client-maria";

type SavedNotice = NoticeEmail & {
  emailStatus: EmailStatus;
  emailLastAttemptAt: Date | null;
  emailLastFailure: EmailFailure | null;
};

type Delivery = Awaited<
  ReturnType<NoticeEmailDeliveryPort<SavedNotice>["deliver"]>
>;

function noticeOf(
  clientId: string,
  overrides: Partial<SavedNotice> = {},
): SavedNotice {
  return {
    id: `notice-of-${clientId}`,
    clientId,
    lastFormId: null,
    emailStatus: "waiting",
    emailAttempts: 0,
    emailFirstAttemptAt: null,
    emailLastAttemptAt: null,
    emailLastFailure: null,
    ...overrides,
  };
}

const TRIED_ONCE = {
  emailAttempts: 1,
  emailFirstAttemptAt: new Date(EIGHT_IN_BUCHAREST),
  emailLastAttemptAt: new Date(EIGHT_IN_BUCHAREST),
  emailLastFailure: "unconfirmed",
} as const;

function formSent(id: string): SentForm {
  return {
    id,
    sendId: `send-of-${id}`,
    weeklyCallId: null,
    planWeek: 2,
    sentAt: new Date("2026-12-18T06:10:00.000Z"),
  };
}

function createSendNoticeEmails(
  notices: SavedNotice[] = [noticeOf(ANA)],
  options: { deliver?: (clientFirstName: string) => Promise<Delivery> } = {},
) {
  const state = {
    now: new Date(EIGHT_IN_BUCHAREST),
    sentForms: new Map<string, SentForm[]>(),
    endedCoaching: new Set<string>(),
    withoutContact: new Set<string>(),
    missingRecords: new Set<string>(),
    unreadableRecords: new Map<string, Error>(),
    claimedByAnotherCopy: false,
    recordSentError: null as Error | null,
  };
  const emails: { at: string; noticeId: string; to: string }[] = [];
  const failures: unknown[] = [];
  const givenUp: unknown[] = [];
  const isClaimable = (notice: SavedNotice, lastAttemptUntil: Date) =>
    notice.emailStatus === "waiting" &&
    (notice.emailLastAttemptAt === null ||
      notice.emailLastAttemptAt <= lastAttemptUntil);
  const change = (noticeId: string, changes: Partial<SavedNotice>) => {
    const index = notices.findIndex(({ id }) => id === noticeId);
    notices[index] = { ...notices[index]!, ...changes };
  };

  const sendNoticeEmailsUseCase = new SendNoticeEmailsUseCase({
    noticeEmailsPort: {
      listWaiting: async ({ lastAttemptUntil }) =>
        notices.filter((notice) => isClaimable(notice, lastAttemptUntil)),
      claimAttempt: async ({ id: noticeId, lastAttemptUntil, at }) => {
        const notice = notices.find(({ id }) => id === noticeId);
        if (
          state.claimedByAnotherCopy ||
          !notice ||
          !isClaimable(notice, lastAttemptUntil)
        ) {
          return "taken";
        }
        change(noticeId, {
          emailAttempts: notice.emailAttempts + 1,
          emailFirstAttemptAt: notice.emailFirstAttemptAt ?? at,
          emailLastAttemptAt: at,
        });

        return "claimed";
      },
      recordSent: async (noticeId) => {
        if (state.recordSentError) {
          throw state.recordSentError;
        }
        change(noticeId, { emailStatus: "sent" });
      },
      recordAttemptFailure: async ({ id, failure }) =>
        change(id, { emailLastFailure: failure }),
      close: async ({ id, status }) => change(id, { emailStatus: status }),
    },
    noticeEmailDeliveryPort: {
      deliver: async ({ email, client }) => {
        emails.push({
          at: state.now.toISOString(),
          noticeId: email.id,
          to: client.email,
        });

        return options.deliver ? options.deliver(client.firstName) : "sent";
      },
    },
    clientContactPort: {
      contactOf: async (clientId) =>
        state.withoutContact.has(clientId)
          ? null
          : { firstName: clientId, email: `${clientId}@example.com` },
    },
    clientMomentsPort: {
      clockOf: async (clientId) => {
        const error = state.unreadableRecords.get(clientId);
        if (error) {
          throw error;
        }
        if (state.missingRecords.has(clientId)) {
          return null;
        }

        return {
          read(instant) {
            const local = new Date(
              instant.getTime() + BUCHAREST_WINTER_OFFSET_MS,
            );

            return {
              day: CalendarDay.of(
                local.getUTCFullYear(),
                local.getUTCMonth() + 1,
                local.getUTCDate(),
              ),
              hour: local.getUTCHours(),
            };
          },
        };
      },
    },
    checkInFormsPort: {
      listSent: async (clientId) => state.sentForms.get(clientId) ?? [],
    },
    coachingEndedPort: {
      hasEnded: async (clientId) => state.endedCoaching.has(clientId),
    },
    noticeEmailIncidentsPort: {
      emailAttemptFailed: ({ id, ...incident }) => {
        failures.push({ noticeId: id, ...incident });
      },
      emailGivenUp: ({ id, ...incident }) => {
        givenUp.push({ noticeId: id, ...incident });
      },
    },
    clockPort: { now: () => state.now },
  });

  return {
    state,
    notices,
    emails,
    failures,
    givenUp,
    runAt: async (...instants: string[]) => {
      for (const instant of instants) {
        state.now = new Date(instant);
        await sendNoticeEmailsUseCase.execute();
      }
    },
  };
}

type RecordState = Pick<
  ReturnType<typeof createSendNoticeEmails>["state"],
  "missingRecords" | "unreadableRecords"
>;

describe("SendNoticeEmailsUseCase", () => {
  it("sends a waiting notice once and records it sent", async () => {
    // arrange
    const { runAt, emails, notices, failures } = createSendNoticeEmails();

    // act
    await runAt(EIGHT_IN_BUCHAREST, "2026-12-18T07:00:00.000Z");

    // assert
    expect(emails).toEqual([
      {
        at: EIGHT_IN_BUCHAREST,
        noticeId: "notice-of-client-ana",
        to: "client-ana@example.com",
      },
    ]);
    expect(notices[0]).toMatchObject({ emailStatus: "sent", emailAttempts: 1 });
    expect(failures).toEqual([]);
  });

  it.each(["rejected", "unconfirmed", "timed-out"] as const)(
    "tries again 30 minutes after a %s attempt, not sooner, with the same notice id",
    async (failure) => {
      // arrange
      const { runAt, emails, notices, failures } = createSendNoticeEmails(
        [noticeOf(ANA)],
        { deliver: async () => failure },
      );

      // act
      await runAt(
        EIGHT_IN_BUCHAREST,
        "2026-12-18T06:29:59.000Z",
        "2026-12-18T06:30:00.000Z",
      );

      // assert
      expect(emails.map(({ at, noticeId }) => [at, noticeId])).toEqual([
        [EIGHT_IN_BUCHAREST, "notice-of-client-ana"],
        ["2026-12-18T06:30:00.000Z", "notice-of-client-ana"],
      ]);
      expect(notices[0]).toMatchObject({
        emailStatus: "waiting",
        emailAttempts: 2,
        emailLastFailure: failure,
      });
      expect(failures).toEqual(
        Array(2).fill({
          clientId: ANA,
          noticeId: "notice-of-client-ana",
          failure,
        }),
      );
    },
  );

  it("closes as failed at 23 hours after the first attempt, reports it, and sends nothing", async () => {
    // arrange
    const { runAt, emails, notices, givenUp } = createSendNoticeEmails([
      noticeOf(ANA, {
        ...TRIED_ONCE,
        emailAttempts: 5,
        emailFirstAttemptAt: new Date("2026-12-18T10:00:00.000Z"),
      }),
    ]);

    // act
    await runAt("2026-12-19T09:00:00.000Z");

    // assert
    expect(emails).toEqual([]);
    expect(notices[0]?.emailStatus).toBe("failed");
    expect(givenUp).toEqual([
      { clientId: ANA, noticeId: "notice-of-client-ana", attempts: 5 },
    ]);
  });

  it("still tries just before 23 hours after the first attempt", async () => {
    // arrange
    const { runAt, emails, givenUp } = createSendNoticeEmails([
      noticeOf(ANA, {
        ...TRIED_ONCE,
        emailFirstAttemptAt: new Date("2026-12-18T10:00:00.000Z"),
      }),
    ]);

    // act
    await runAt("2026-12-19T08:59:59.000Z");

    // assert
    expect(emails).toHaveLength(1);
    expect(givenUp).toEqual([]);
  });

  it("sends nothing between midnight and 8:00 her time and resumes at 8:00", async () => {
    // arrange
    const { runAt, emails } = createSendNoticeEmails([noticeOf(ANA)], {
      deliver: async () => "unconfirmed",
    });

    // act
    await runAt(
      "2026-12-18T21:29:00.000Z",
      "2026-12-18T21:59:00.000Z",
      "2026-12-18T22:30:00.000Z",
      "2026-12-19T05:59:00.000Z",
      "2026-12-19T06:00:00.000Z",
    );

    // assert
    expect(emails.map(({ at }) => at)).toEqual([
      "2026-12-18T21:29:00.000Z",
      "2026-12-18T21:59:00.000Z",
      "2026-12-19T06:00:00.000Z",
    ]);
  });

  describe.each([
    ["a first attempt", {}],
    ["a retry", TRIED_ONCE],
  ])("on %s", (_label, tried) => {
    it("closes as not needed when she has sent a form since", async () => {
      // arrange
      const { runAt, state, emails, notices } = createSendNoticeEmails([
        noticeOf(ANA, tried),
      ]);
      state.sentForms.set(ANA, [formSent("form-1")]);

      // act
      await runAt("2026-12-18T07:00:00.000Z");

      // assert
      expect(emails).toEqual([]);
      expect(notices[0]?.emailStatus).toBe("not-needed");
    });

    it("closes as not needed when her coaching has ended", async () => {
      // arrange
      const { runAt, state, emails, notices } = createSendNoticeEmails([
        noticeOf(ANA, tried),
      ]);
      state.endedCoaching.add(ANA);

      // act
      await runAt("2026-12-18T07:00:00.000Z");

      // assert
      expect(emails).toEqual([]);
      expect(notices[0]?.emailStatus).toBe("not-needed");
    });
  });

  it("sends a notice that names the last form she sent", async () => {
    // arrange
    const { runAt, state, notices } = createSendNoticeEmails([
      noticeOf(ANA, { lastFormId: "form-1" }),
    ]);
    state.sentForms.set(ANA, [formSent("form-1")]);

    // act
    await runAt(EIGHT_IN_BUCHAREST);

    // assert
    expect(notices[0]?.emailStatus).toBe("sent");
  });

  it("sends nothing when another copy claimed the attempt", async () => {
    // arrange
    const { runAt, state, emails, notices, failures } =
      createSendNoticeEmails();
    state.claimedByAnotherCopy = true;

    // act
    await runAt(EIGHT_IN_BUCHAREST);

    // assert
    expect(emails).toEqual([]);
    expect(notices).toEqual([noticeOf(ANA)]);
    expect(failures).toEqual([]);
  });

  it("records a missing contact as a failure and still serves the next client", async () => {
    // arrange
    const { runAt, state, emails, notices, failures } = createSendNoticeEmails([
      noticeOf(ANA),
      noticeOf(MARIA),
    ]);
    state.withoutContact.add(ANA);

    // act
    await runAt(EIGHT_IN_BUCHAREST);

    // assert
    expect(notices[0]).toMatchObject({
      emailStatus: "waiting",
      emailLastFailure: "no-contact",
    });
    expect(failures).toEqual([
      {
        clientId: ANA,
        noticeId: "notice-of-client-ana",
        failure: "no-contact",
      },
    ]);
    expect(emails.map(({ to }) => to)).toEqual(["client-maria@example.com"]);
  });

  it("records a thrown error as a failure and still serves the next client", async () => {
    // arrange
    const cause = new Error("connection reset");
    const { runAt, notices, failures } = createSendNoticeEmails(
      [noticeOf(ANA), noticeOf(MARIA)],
      {
        deliver: async (firstName) => {
          if (firstName === ANA) {
            throw cause;
          }

          return "sent";
        },
      },
    );

    // act
    await runAt(EIGHT_IN_BUCHAREST);

    // assert
    expect(notices.map((notice) => notice.emailStatus)).toEqual([
      "waiting",
      "sent",
    ]);
    expect(notices[0]?.emailLastFailure).toBe("threw");
    expect(failures).toEqual([
      {
        clientId: ANA,
        noticeId: "notice-of-client-ana",
        failure: "threw",
        cause,
      },
    ]);
  });

  it("reports a client whose record cannot be read, counts the attempt and serves the next client", async () => {
    // arrange
    const cause = new Error("record unreadable");
    const { runAt, state, notices, failures } = createSendNoticeEmails([
      noticeOf(ANA),
      noticeOf(MARIA),
    ]);
    state.unreadableRecords.set(ANA, cause);

    // act
    await runAt(EIGHT_IN_BUCHAREST);

    // assert
    expect(notices[0]).toMatchObject({
      emailStatus: "waiting",
      emailAttempts: 1,
      emailLastFailure: "threw",
    });
    expect(notices[1]?.emailStatus).toBe("sent");
    expect(failures).toEqual([
      {
        clientId: ANA,
        noticeId: "notice-of-client-ana",
        failure: "threw",
        cause,
      },
    ]);
  });

  it("reports a client whose record is missing, counts the attempt and serves the next client", async () => {
    // arrange
    const { runAt, state, emails, notices, failures } = createSendNoticeEmails([
      noticeOf(ANA),
      noticeOf(MARIA),
    ]);
    state.missingRecords.add(ANA);

    // act
    await runAt(EIGHT_IN_BUCHAREST);

    // assert
    expect(notices[0]).toMatchObject({
      emailStatus: "waiting",
      emailAttempts: 1,
      emailLastFailure: "no-contact",
    });
    expect(failures).toEqual([
      {
        clientId: ANA,
        noticeId: "notice-of-client-ana",
        failure: "no-contact",
      },
    ]);
    expect(emails.map(({ to }) => to)).toEqual(["client-maria@example.com"]);
  });

  describe.each([
    [
      "cannot be read",
      (state: RecordState) =>
        state.unreadableRecords.set(ANA, new Error("record unreadable")),
    ],
    ["is missing", (state: RecordState) => state.missingRecords.add(ANA)],
  ])("while her record %s", (_label, breakRecord) => {
    it("tries every 30 minutes and gives up 23 hours after the first attempt", async () => {
      // arrange
      const { runAt, state, emails, notices, failures, givenUp } =
        createSendNoticeEmails();
      breakRecord(state);

      // act
      await runAt(
        EIGHT_IN_BUCHAREST,
        "2026-12-18T06:05:00.000Z",
        "2026-12-18T06:30:00.000Z",
        "2026-12-19T05:00:00.000Z",
        "2026-12-19T06:00:00.000Z",
      );

      // assert
      expect(emails).toEqual([]);
      expect(failures).toHaveLength(2);
      expect(notices[0]?.emailStatus).toBe("failed");
      expect(givenUp).toEqual([
        { clientId: ANA, noticeId: "notice-of-client-ana", attempts: 2 },
      ]);
    });

    it("sends her email at the next attempt after her record is back", async () => {
      // arrange
      const { runAt, state, emails, notices } = createSendNoticeEmails();
      breakRecord(state);
      await runAt(EIGHT_IN_BUCHAREST);
      state.unreadableRecords.clear();
      state.missingRecords.clear();

      // act
      await runAt("2026-12-18T06:30:00.000Z");

      // assert
      expect(emails.map(({ at }) => at)).toEqual(["2026-12-18T06:30:00.000Z"]);
      expect(notices[0]?.emailStatus).toBe("sent");
    });
  });

  it("tries a claimed attempt with no recorded outcome again after 30 minutes", async () => {
    // arrange
    const { runAt, state, emails, notices } = createSendNoticeEmails();
    state.recordSentError = new Error("database gone");
    await runAt(EIGHT_IN_BUCHAREST);
    state.recordSentError = null;

    // act
    await runAt("2026-12-18T06:29:59.000Z", "2026-12-18T06:30:00.000Z");

    // assert
    expect(emails.map(({ at, noticeId }) => [at, noticeId])).toEqual([
      [EIGHT_IN_BUCHAREST, "notice-of-client-ana"],
      ["2026-12-18T06:30:00.000Z", "notice-of-client-ana"],
    ]);
    expect(notices[0]?.emailStatus).toBe("sent");
  });

  it("reads the time afresh for each client", async () => {
    // arrange
    const { runAt, state, emails, notices } = createSendNoticeEmails(
      [noticeOf(ANA), noticeOf(MARIA)],
      {
        deliver: async () => {
          state.now = new Date("2026-12-18T22:00:00.000Z");

          return "sent";
        },
      },
    );

    // act
    await runAt("2026-12-18T21:59:59.000Z");

    // assert
    expect(emails.map(({ to }) => to)).toEqual(["client-ana@example.com"]);
    expect(notices[1]).toEqual(noticeOf(MARIA));
  });
});
