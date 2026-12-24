import { describe, expect, it, vi } from "vitest";

import type {
  DiscardCheckInFormAttachmentFilesUseCase,
  KeepUnfinishedCheckInFormResult,
  KeepUnfinishedCheckInFormUseCase,
  OwnCheckInFormReading,
  OwnUnfinishedCheckInFormReading,
  ReadOwnCheckInFormUseCase,
  ReadOwnUnfinishedCheckInFormUseCase,
  SendCheckInFormResult,
  SendCheckInFormUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { CalendarDay } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { TellCoachFormSentUseCase } from "~/bounded-contexts/programs/check-in-forms/domain/form-sent-notice";
import type {
  ResolvedSession,
  SessionAccount,
} from "~/bounded-contexts/access/public/session";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { createRequestArgs } from "~/composition-root/test-support/request-args";

import { OwnCheckInFormController } from "./own-check-in-form-controller.server";

const ANA: SessionAccount = {
  authSubjectId: "user_ana",
  id: "acct_ana",
  role: "CLIENT",
};

const CLIENT_SESSION: ResolvedSession = {
  account: ANA,
  kind: "authenticated",
};

const COACH_SESSION: ResolvedSession = {
  account: { ...ANA, role: "COACH" },
  kind: "authenticated",
};

const ANONYMOUS_SESSION: ResolvedSession = { kind: "anonymous" };

const SEND_ID = "5f1c3a8e-7b2d-4e6f-9a0b-1c2d3e4f5a6b";

const LISTED_ATTACHMENT_IDS = [
  "0b7e2f4c-1d3a-4c5b-8e6f-7a8b9c0d1e2f",
  "9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c5d",
];
const GONE_ATTACHMENT_ID = "3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f";

const SENT: SendCheckInFormResult = {
  status: "sent",
  droppedFiles: [],
  firstSend: null,
};

const FIRST_SEND = {
  formId: "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
  clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  sentAt: new Date("2026-12-24T22:30:00.000Z"),
  pain: "reported",
} as const;

const SUBMISSIONS_ADDRESS = "http://localhost/api/client/check-in-forms";
const UNFINISHED_ADDRESS =
  "http://localhost/api/client/check-in-forms/unfinished";

const ANSWERS = {
  overallFeeling: 4,
  energy: 3,
  sleep: 5,
  sessionsDone: 3,
  wentWell: "Kept every session.",
  wasHard: "Sleep on Tuesday.",
  pain: true,
  painWhere: "Left knee",
  painWhen: "On the stairs",
  nutritionEase: 4,
  nutritionComment: "",
  anythingElse: "",
};

describe("OwnCheckInFormController.send", () => {
  it("refuses a signed-out visitor and a coach before reading anything", async () => {
    // arrange
    const { ownCheckInFormController, sendCheckInForm, unitOfWork } =
      createController({ result: SENT });

    // act
    const signedOut = await ownCheckInFormController
      .send(sendArgs(ANONYMOUS_SESSION, validBody()))
      .catch((thrown: unknown) => thrown);
    const coach = await ownCheckInFormController
      .send(sendArgs(COACH_SESSION, validBody()))
      .catch((thrown: unknown) => thrown);

    // assert
    expect((signedOut as Response).status).toBe(302);
    expect((coach as Response).status).toBe(403);
    expect(unitOfWork).not.toHaveBeenCalled();
    expect(sendCheckInForm).not.toHaveBeenCalled();
  });

  it("answers 400 for a body that is not JSON, for one over 64 kB and for one without a send identity", async () => {
    // arrange
    const { ownCheckInFormController, sendCheckInForm } = createController({
      result: SENT,
    });
    const { sendId: _sendId, ...withoutSendId } = JSON.parse(validBody()) as {
      sendId: string;
    };
    const bodies = [
      "{ not json",
      JSON.stringify({
        ...JSON.parse(validBody()),
        answers: { ...ANSWERS, anythingElse: "a".repeat(64 * 1024) },
      }),
      JSON.stringify(withoutSendId),
    ];

    // act
    const responses = await Promise.all(
      bodies.map((body) =>
        ownCheckInFormController.send(sendArgs(CLIENT_SESSION, body)),
      ),
    );

    // assert
    expect(responses.map(({ status }) => status)).toEqual([400, 400, 400]);
    expect(
      await Promise.all(responses.map((response) => response.json())),
    ).toEqual(bodies.map(() => ({ status: "malformed" })));
    expect(sendCheckInForm).not.toHaveBeenCalled();
  });

  it("turns a wrong type into a missing answer so the problem lands at its field", async () => {
    // arrange
    const { ownCheckInFormController, sendCheckInForm } = createController({
      result: {
        status: "invalid",
        problems: [
          {
            field: "sessionsDone",
            message: "Enter a whole number from 0 to 99.",
          },
        ],
        attachmentsProblem: null,
      },
    });
    const body = validBody({
      answers: { ...ANSWERS, sessionsDone: "abc", wentWell: 7, pain: "yes" },
    });

    // act
    const response = await ownCheckInFormController.send(
      sendArgs(CLIENT_SESSION, body),
    );

    // assert
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      status: "invalid",
      problems: [
        {
          field: "sessionsDone",
          message: "Enter a whole number from 0 to 99.",
        },
      ],
      attachmentsProblem: null,
    });
    expect(sendCheckInForm).toHaveBeenCalledWith(
      expect.objectContaining({
        draft: {
          ...ANSWERS,
          sessionsDone: null,
          wentWell: "",
          pain: null,
        },
      }),
    );
  });

  it("hands the use case the session's subject, never anything the body names", async () => {
    // arrange
    const { ownCheckInFormController, sendCheckInForm, unitOfWork } =
      createController({ result: SENT });
    const body = validBody({
      clientId: "client-of-someone-else",
      authSubjectId: "user_maria",
      sentAt: "2026-12-01T00:00:00.000Z",
      planWeek: 9,
      weeklyCallId: "call-of-her-choice",
      answers: { ...ANSWERS, programId: "program-of-her-choice" },
    });

    // act
    await ownCheckInFormController.send(sendArgs(CLIENT_SESSION, body));

    // assert
    expect(unitOfWork).toHaveBeenCalledOnce();
    expect(sendCheckInForm).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
      sendId: SEND_ID,
      timeZone: "Europe/Bucharest",
      draft: ANSWERS,
      attachmentIds: [],
    });
  });

  it("hands the use case her list of files in the order she sent it", async () => {
    // arrange
    const { ownCheckInFormController, sendCheckInForm } = createController({
      result: SENT,
    });
    const body = validBody({ attachments: LISTED_ATTACHMENT_IDS });

    // act
    const response = await ownCheckInFormController.send(
      sendArgs(CLIENT_SESSION, body),
    );

    // assert
    expect(response.status).toBe(200);
    expect(sendCheckInForm).toHaveBeenCalledWith(
      expect.objectContaining({ attachmentIds: LISTED_ATTACHMENT_IDS }),
    );
  });

  it("answers 400 for a list of files that names something other than an attachment id or names more than 64", async () => {
    // arrange
    const { ownCheckInFormController, sendCheckInForm } = createController({
      result: SENT,
    });
    const bodies = [
      validBody({ attachments: ["page-1.jpg"] }),
      validBody({ attachments: LISTED_ATTACHMENT_IDS[0] }),
      validBody({ attachments: Array(65).fill(LISTED_ATTACHMENT_IDS[0]) }),
    ];

    // act
    const responses = await Promise.all(
      bodies.map((body) =>
        ownCheckInFormController.send(sendArgs(CLIENT_SESSION, body)),
      ),
    );

    // assert
    expect(responses.map(({ status }) => status)).toEqual([400, 400, 400]);
    expect(sendCheckInForm).not.toHaveBeenCalled();
  });

  it("deletes the files she did not send once her send is committed", async () => {
    // arrange
    const order: string[] = [];
    const dropped = [{ storageKey: "client-1/left-out.bin", keyId: "unit" }];
    const { ownCheckInFormController, discardFiles, unitOfWork } =
      createController({
        result: { status: "sent", droppedFiles: dropped, firstSend: null },
      });
    unitOfWork.mockImplementation(async (work: () => Promise<unknown>) => {
      const result = await work();
      order.push("committed");
      return result;
    });
    discardFiles.mockImplementation(async () => {
      order.push("discarded");
    });

    // act
    const response = await ownCheckInFormController.send(
      sendArgs(CLIENT_SESSION, validBody()),
    );

    // assert
    expect(response.status).toBe(200);
    expect(discardFiles).toHaveBeenCalledExactlyOnceWith(dropped);
    expect(order).toEqual(["committed", "discarded"]);
  });

  it("tells the coach after a first send, once it is committed and its dropped files are deleted", async () => {
    // arrange
    const order: string[] = [];
    const { ownCheckInFormController, discardFiles, tellCoach, unitOfWork } =
      createController({
        result: { status: "sent", droppedFiles: [], firstSend: FIRST_SEND },
      });
    unitOfWork.mockImplementation(async (work: () => Promise<unknown>) => {
      const result = await work();
      order.push("committed");
      return result;
    });
    discardFiles.mockImplementation(async () => {
      order.push("discarded");
    });
    tellCoach.mockImplementation(async () => {
      order.push("told");
    });

    // act
    const response = await ownCheckInFormController.send(
      sendArgs(CLIENT_SESSION, validBody()),
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "sent" });
    expect(tellCoach).toHaveBeenCalledExactlyOnceWith(FIRST_SEND);
    expect(order).toEqual(["committed", "discarded", "told"]);
  });

  it("tells nobody for a retry", async () => {
    // arrange
    const { ownCheckInFormController, tellCoach } = createController({
      result: SENT,
    });

    // act
    const response = await ownCheckInFormController.send(
      sendArgs(CLIENT_SESSION, validBody()),
    );

    // assert
    expect(response.status).toBe(200);
    expect(tellCoach).not.toHaveBeenCalled();
  });

  it.each<SendCheckInFormResult>([
    { status: "invalid", problems: [], attachmentsProblem: null },
    {
      status: "already-sent",
      nextSend: { kind: "weekly-call", at: new Date("2026-12-28T08:00:00Z") },
    },
    { status: "sent-elsewhere", nextSend: null },
    { status: "no-form" },
    { status: "coaching-ended" },
    { status: "no-client" },
  ])("tells nobody when the send is refused as $status", async (result) => {
    // arrange
    const { ownCheckInFormController, tellCoach } = createController({
      result,
    });

    // act
    await ownCheckInFormController.send(sendArgs(CLIENT_SESSION, validBody()));

    // assert
    expect(tellCoach).not.toHaveBeenCalled();
  });

  it("lets a send that fails inside its unit of work fail the request", async () => {
    // arrange
    const { ownCheckInFormController, sendCheckInForm, unitOfWork } =
      createController({ result: SENT });
    sendCheckInForm.mockRejectedValue(
      new Error("A listed check-in form attachment was no longer unsent."),
    );

    // act
    const sent = ownCheckInFormController.send(
      sendArgs(
        CLIENT_SESSION,
        validBody({ attachments: LISTED_ATTACHMENT_IDS }),
      ),
    );

    // assert
    await expect(sent).rejects.toThrow(
      "A listed check-in form attachment was no longer unsent.",
    );
    expect(unitOfWork).toHaveBeenCalledOnce();
  });

  it.each([
    ["missing", undefined],
    ["not a string", 120],
    ["longer than any zone", "Europe/".padEnd(65, "x")],
  ])(
    "counts a time zone that is %s as none and still sends",
    async (_case, timeZone) => {
      // arrange
      const { ownCheckInFormController, sendCheckInForm } = createController({
        result: SENT,
      });
      const body = validBody({ timeZone });

      // act
      const response = await ownCheckInFormController.send(
        sendArgs(CLIENT_SESSION, body),
      );

      // assert
      expect(response.status).toBe(200);
      expect(sendCheckInForm).toHaveBeenCalledWith(
        expect.objectContaining({ timeZone: null }),
      );
    },
  );

  it("answers each result with its status and a body that holds no answer", async () => {
    // arrange
    const results: [SendCheckInFormResult, number, unknown][] = [
      [SENT, 200, { status: "sent" }],
      [
        {
          status: "invalid",
          problems: [{ field: "painWhere", message: "Write a few words." }],
          attachmentsProblem: null,
        },
        422,
        {
          status: "invalid",
          problems: [{ field: "painWhere", message: "Write a few words." }],
          attachmentsProblem: null,
        },
      ],
      [
        {
          status: "invalid",
          problems: [],
          attachmentsProblem: {
            reason: "gone",
            attachmentIds: [GONE_ATTACHMENT_ID],
          },
        },
        422,
        {
          status: "invalid",
          problems: [],
          attachmentsProblem: {
            reason: "gone",
            attachmentIds: [GONE_ATTACHMENT_ID],
          },
        },
      ],
      [
        {
          status: "already-sent",
          nextSend: {
            kind: "weekly-call",
            at: new Date("2026-12-14T08:00:00.000Z"),
          },
        },
        409,
        {
          status: "already-sent",
          nextSend: { kind: "weekly-call", at: "2026-12-14T08:00:00.000Z" },
        },
      ],
      [
        {
          status: "already-sent",
          nextSend: { kind: "plan-week", day: CalendarDay.of(2026, 12, 11) },
        },
        409,
        {
          status: "already-sent",
          nextSend: { kind: "plan-week", day: "2026-12-11" },
        },
      ],
      [
        {
          status: "sent-elsewhere",
          nextSend: {
            kind: "weekly-call",
            at: new Date("2026-12-14T08:00:00.000Z"),
          },
        },
        409,
        {
          status: "already-sent",
          nextSend: { kind: "weekly-call", at: "2026-12-14T08:00:00.000Z" },
        },
      ],
      [
        { status: "sent-elsewhere", nextSend: null },
        409,
        { status: "already-sent", nextSend: null },
      ],
      [{ status: "no-form" }, 409, { status: "no-form" }],
      [{ status: "coaching-ended" }, 403, { status: "refused" }],
      [{ status: "no-client" }, 403, { status: "refused" }],
    ];

    // act
    const answers = await Promise.all(
      results.map(async ([result]) => {
        const { ownCheckInFormController } = createController({ result });
        const response = await ownCheckInFormController.send(
          sendArgs(CLIENT_SESSION, validBody()),
        );

        return { status: response.status, text: await response.text() };
      }),
    );

    // assert
    expect(
      answers.map(({ status, text }) => [status, JSON.parse(text)]),
    ).toEqual(results.map(([, status, body]) => [status, body]));
    for (const { text } of answers) {
      expect(text).not.toContain("Left knee");
      expect(text).not.toContain("Kept every session.");
    }
  });
});

describe("OwnCheckInFormController.keepUnfinished", () => {
  it("refuses a signed-out visitor and a coach before reading anything", async () => {
    // arrange
    const { ownCheckInFormController, keepUnfinished, unitOfWork } =
      createController({});

    // act
    const signedOut = await ownCheckInFormController
      .keepUnfinished(keepArgs(ANONYMOUS_SESSION, unfinishedBody()))
      .catch((thrown: unknown) => thrown);
    const coach = await ownCheckInFormController
      .keepUnfinished(keepArgs(COACH_SESSION, unfinishedBody()))
      .catch((thrown: unknown) => thrown);

    // assert
    expect((signedOut as Response).status).toBe(302);
    expect((coach as Response).status).toBe(403);
    expect(unitOfWork).not.toHaveBeenCalled();
    expect(keepUnfinished).not.toHaveBeenCalled();
  });

  it("answers 400 for a body that is not JSON, for one over 64 kB and for one without a send identity", async () => {
    // arrange
    const { ownCheckInFormController, keepUnfinished } = createController({});
    const bodies = [
      "{ not json",
      unfinishedBody({
        answers: { ...ANSWERS, anythingElse: "a".repeat(64 * 1024) },
      }),
      JSON.stringify({ answers: ANSWERS }),
    ];

    // act
    const responses = await Promise.all(
      bodies.map((body) =>
        ownCheckInFormController.keepUnfinished(keepArgs(CLIENT_SESSION, body)),
      ),
    );

    // assert
    expect(responses.map(({ status }) => status)).toEqual([400, 400, 400]);
    expect(
      await Promise.all(responses.map((response) => response.json())),
    ).toEqual(bodies.map(() => ({ status: "malformed" })));
    expect(keepUnfinished).not.toHaveBeenCalled();
  });

  it("hands the use case the session's subject and her answers as a draft inside one unit of work", async () => {
    // arrange
    const { ownCheckInFormController, keepUnfinished, unitOfWork } =
      createController({});
    const body = unfinishedBody({
      clientId: "client-of-someone-else",
      authSubjectId: "user_maria",
      answers: { ...ANSWERS, sessionsDone: "abc", wasHard: 7 },
    });

    // act
    await ownCheckInFormController.keepUnfinished(
      keepArgs(CLIENT_SESSION, body),
    );

    // assert
    expect(unitOfWork).toHaveBeenCalledOnce();
    expect(keepUnfinished).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
      sendId: SEND_ID,
      draft: { ...ANSWERS, sessionsDone: null, wasHard: "" },
    });
  });

  it("deletes the files of a gone form once her save is committed", async () => {
    // arrange
    const order: string[] = [];
    const dropped = [{ storageKey: "client-1/old.bin", keyId: "unit" }];
    const { ownCheckInFormController, discardFiles, unitOfWork } =
      createController({
        keepResult: { status: "kept", droppedFiles: dropped },
      });
    unitOfWork.mockImplementation(async (work: () => Promise<unknown>) => {
      const result = await work();
      order.push("committed");
      return result;
    });
    discardFiles.mockImplementation(async () => {
      order.push("discarded");
    });

    // act
    const response = await ownCheckInFormController.keepUnfinished(
      keepArgs(CLIENT_SESSION, unfinishedBody()),
    );

    // assert
    expect(response.status).toBe(204);
    expect(discardFiles).toHaveBeenCalledExactlyOnceWith(dropped);
    expect(order).toEqual(["committed", "discarded"]);
  });

  it("answers each result with its status and a body that holds no answer", async () => {
    // arrange
    const results: [KeepUnfinishedCheckInFormResult, number, unknown][] = [
      [{ status: "kept", droppedFiles: [] }, 204, null],
      [{ status: "already-sent" }, 409, { status: "already-sent" }],
      [{ status: "no-form" }, 409, { status: "unavailable" }],
      [{ status: "coaching-ended" }, 403, { status: "unavailable" }],
      [{ status: "no-client" }, 403, { status: "unavailable" }],
    ];

    // act
    const answers = await Promise.all(
      results.map(async ([keepResult]) => {
        const { ownCheckInFormController } = createController({ keepResult });
        const response = await ownCheckInFormController.keepUnfinished(
          keepArgs(CLIENT_SESSION, unfinishedBody()),
        );

        return { status: response.status, text: await response.text() };
      }),
    );

    // assert
    expect(
      answers.map(({ status, text }) => [
        status,
        text === "" ? null : JSON.parse(text),
      ]),
    ).toEqual(results.map(([, status, body]) => [status, body]));
    for (const { text } of answers) {
      expect(text).not.toContain("Left knee");
      expect(text).not.toContain("Kept every session.");
    }
  });
});

describe("OwnCheckInFormController.loadOwnCheckInForm", () => {
  it("presents the facts her pages read", async () => {
    // arrange
    const { ownCheckInFormController, readOwnCheckInForm } = createController({
      reading: {
        status: "form",
        clientId: "client-ana",
        now: new Date("2026-12-10T22:30:00.000Z"),
        dayOne: new Date("2026-12-04T12:00:00.000Z"),
        nextWeeklyCall: {
          id: "call-14-december",
          startsAt: new Date("2026-12-14T08:00:00.000Z"),
        },
        sentForms: [
          {
            id: "form-1",
            sendId: SEND_ID,
            weeklyCallId: "call-7-december",
            planWeek: 1,
            sentAt: new Date("2026-12-07T07:00:00.000Z"),
          },
        ],
      },
    });

    // act
    const view = await ownCheckInFormController.loadOwnCheckInForm(
      createRequestArgs({ session: CLIENT_SESSION }),
    );

    // assert
    expect(view).toEqual({
      state: "form",
      now: "2026-12-10T22:30:00.000Z",
      dayOne: "2026-12-04T12:00:00.000Z",
      nextWeeklyCall: {
        id: "call-14-december",
        startsAt: "2026-12-14T08:00:00.000Z",
      },
      sentForms: [
        {
          weeklyCallId: "call-7-december",
          planWeek: 1,
          sentAt: "2026-12-07T07:00:00.000Z",
        },
      ],
    });
    expect(readOwnCheckInForm).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
    });
  });

  it("presents no form when she has none", async () => {
    // arrange
    const { ownCheckInFormController } = createController({
      reading: { status: "no-form" },
    });

    // act
    const view = await ownCheckInFormController.loadOwnCheckInForm(
      createRequestArgs({ session: CLIENT_SESSION }),
    );

    // assert
    expect(view).toEqual({ state: "no-form" });
  });
});

describe("OwnCheckInFormController.loadOwnCheckInFormPage", () => {
  const FORM_READING: OwnCheckInFormReading = {
    status: "form",
    clientId: "client-ana",
    now: new Date("2026-12-10T22:30:00.000Z"),
    dayOne: new Date("2026-12-04T12:00:00.000Z"),
    nextWeeklyCall: null,
    sentForms: [
      {
        id: "form-1",
        sendId: SEND_ID,
        weeklyCallId: "call-7-december",
        planWeek: 1,
        sentAt: new Date("2026-12-07T07:00:00.000Z"),
      },
    ],
  };
  const NEXT_SEND_ID = "7a6b5c4d-3e2f-4a1b-8c9d-0e1f2a3b4c5d";

  it("refuses a signed-out visitor and a coach before reading anything", async () => {
    // arrange
    const { ownCheckInFormController, readOwnCheckInForm, readOwnUnfinished } =
      createController({ reading: FORM_READING });

    // act
    const signedOut = await ownCheckInFormController
      .loadOwnCheckInFormPage(createRequestArgs({ session: ANONYMOUS_SESSION }))
      .catch((thrown: unknown) => thrown);
    const coach = await ownCheckInFormController
      .loadOwnCheckInFormPage(createRequestArgs({ session: COACH_SESSION }))
      .catch((thrown: unknown) => thrown);

    // assert
    expect((signedOut as Response).status).toBe(302);
    expect((coach as Response).status).toBe(403);
    expect(readOwnCheckInForm).not.toHaveBeenCalled();
    expect(readOwnUnfinished).not.toHaveBeenCalled();
  });

  it("presents her form's facts, the send identity of her next form and her unfinished form, unstored", async () => {
    // arrange
    const unfinished: OwnUnfinishedCheckInFormReading = {
      sendId: NEXT_SEND_ID,
      unfinished: {
        answers: { ...ANSWERS, sessionsDone: 150 },
        files: [
          {
            id: LISTED_ATTACHMENT_IDS[0],
            kind: "pdf",
            name: "log.pdf",
            sizeBytes: 12,
          },
        ],
      },
    };
    const { ownCheckInFormController, readOwnUnfinished } = createController({
      reading: FORM_READING,
      unfinished,
    });

    // act
    const answer = await ownCheckInFormController.loadOwnCheckInFormPage(
      createRequestArgs({ session: CLIENT_SESSION }),
    );

    // assert
    expect(answer.data).toEqual({
      form: {
        state: "form",
        now: "2026-12-10T22:30:00.000Z",
        dayOne: "2026-12-04T12:00:00.000Z",
        nextWeeklyCall: null,
        sentForms: [
          {
            weeklyCallId: "call-7-december",
            planWeek: 1,
            sentAt: "2026-12-07T07:00:00.000Z",
          },
        ],
      },
      sendId: NEXT_SEND_ID,
      unfinished: unfinished.unfinished,
    });
    expect(cacheControlOf(answer)).toBe("private, no-store");
    expect(readOwnUnfinished).toHaveBeenCalledExactlyOnceWith({
      clientId: "client-ana",
      sentForms: 1,
      now: FORM_READING.now,
    });
  });

  it("presents no form, no send identity and no unfinished form, unstored, when she has no form", async () => {
    // arrange
    const { ownCheckInFormController, readOwnUnfinished } = createController({
      reading: { status: "no-form" },
    });

    // act
    const answer = await ownCheckInFormController.loadOwnCheckInFormPage(
      createRequestArgs({ session: CLIENT_SESSION }),
    );

    // assert
    expect(answer.data).toEqual({
      form: { state: "no-form" },
      sendId: null,
      unfinished: null,
    });
    expect(cacheControlOf(answer)).toBe("private, no-store");
    expect(readOwnUnfinished).not.toHaveBeenCalled();
  });
});

function cacheControlOf(answer: { init?: ResponseInit | null }) {
  return new Headers(answer.init?.headers).get("Cache-Control");
}

function validBody(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    sendId: SEND_ID,
    timeZone: "Europe/Bucharest",
    answers: ANSWERS,
    ...overrides,
  });
}

function sendArgs(session: ResolvedSession, body: string) {
  return createRequestArgs({
    session,
    request: new Request(SUBMISSIONS_ADDRESS, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }),
  });
}

function unfinishedBody(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ sendId: SEND_ID, answers: ANSWERS, ...overrides });
}

function keepArgs(session: ResolvedSession, body: string) {
  return createRequestArgs({
    session,
    request: new Request(UNFINISHED_ADDRESS, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body,
    }),
  });
}

function createController(options: {
  result?: SendCheckInFormResult;
  reading?: OwnCheckInFormReading;
  unfinished?: OwnUnfinishedCheckInFormReading;
  keepResult?: KeepUnfinishedCheckInFormResult;
}) {
  const sendCheckInForm = vi.fn().mockResolvedValue(options.result ?? SENT);
  const readOwnCheckInForm = vi
    .fn()
    .mockResolvedValue(options.reading ?? { status: "no-form" });
  const readOwnUnfinished = vi
    .fn()
    .mockResolvedValue(
      options.unfinished ?? { sendId: SEND_ID, unfinished: null },
    );
  const keepUnfinished = vi
    .fn()
    .mockResolvedValue(
      options.keepResult ?? { status: "kept", droppedFiles: [] },
    );
  const discardFiles = vi.fn().mockResolvedValue(undefined);
  const tellCoach = vi.fn().mockResolvedValue(undefined);
  const unitOfWork = vi.fn((work: () => Promise<unknown>) => work());
  const ownCheckInFormController = new OwnCheckInFormController({
    readOwnCheckInFormUseCase: {
      execute: readOwnCheckInForm,
    } as unknown as ReadOwnCheckInFormUseCase,
    readOwnUnfinishedCheckInFormUseCase: {
      execute: readOwnUnfinished,
    } as unknown as ReadOwnUnfinishedCheckInFormUseCase,
    sendCheckInFormUseCase: {
      execute: sendCheckInForm,
    } as unknown as SendCheckInFormUseCase,
    keepUnfinishedCheckInFormUseCase: {
      execute: keepUnfinished,
    } as unknown as KeepUnfinishedCheckInFormUseCase,
    discardCheckInFormAttachmentFilesUseCase: {
      execute: discardFiles,
    } as unknown as DiscardCheckInFormAttachmentFilesUseCase,
    tellCoachFormSentUseCase: {
      execute: tellCoach,
    } satisfies Pick<TellCoachFormSentUseCase, "execute">,
    unitOfWork: unitOfWork as UnitOfWork,
  });

  return {
    ownCheckInFormController,
    sendCheckInForm,
    readOwnCheckInForm,
    readOwnUnfinished,
    keepUnfinished,
    discardFiles,
    tellCoach,
    unitOfWork,
  };
}
