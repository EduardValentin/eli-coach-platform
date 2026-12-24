import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  InMemoryProductEmailAdapter,
  type ProductEmailPort,
} from "~/shared/email/index.server";

import { EmailFormSentAdapter } from "./email-form-sent-adapter.server";

const NOTICE = {
  formId: "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
  clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  sentAt: new Date("2026-12-24T22:30:00.000Z"),
  pain: "none",
  clientName: "Maria Ionescu",
  coachTimeZone: "Europe/Bucharest",
} as const;

const FORM_URL = `https://evoa.fit/app/coach/clients/${NOTICE.clientId}/check-in-forms/${NOTICE.formId}`;

function createFormSentEmail(productEmailPort: ProductEmailPort) {
  return new EmailFormSentAdapter(productEmailPort, {
    appBasePath: "/app",
    coachEmail: "coach@evoa.fit",
    publicAppUrl: "https://evoa.fit",
  });
}

function sendingThrough(send: ProductEmailPort["send"]) {
  return createFormSentEmail({ provider: "memory", send });
}

type SendResult = Awaited<ReturnType<ProductEmailPort["send"]>>;

type LateSend = {
  result: Promise<SendResult>;
  resolve: (result: SendResult) => void;
  reject: (error: Error) => void;
};

function lateSend(): LateSend {
  let settle!: Pick<LateSend, "resolve" | "reject">;
  const result = new Promise<SendResult>((resolve, reject) => {
    settle = { resolve, reject };
  });

  return { result, ...settle };
}

describe("EmailFormSentAdapter", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOTICE.sentAt });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("emails the coach keyed by the form, with no reply-to", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();

    // act
    const delivery = await createFormSentEmail(productEmail).formSent(NOTICE);

    // assert
    expect(delivery).toBe("sent");
    expect(productEmail.sent).toHaveLength(1);
    const [command] = productEmail.sent;
    expect(command).toMatchObject({
      to: "coach@evoa.fit",
      idempotencyKey: `check-in-form-sent:${NOTICE.formId}`,
      subject: "Maria Ionescu sent her check-in form",
    });
    expect(command).not.toHaveProperty("replyTo");
    expect(command?.html.startsWith("<!doctype html><html")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("links to the form's page in the coach portal under the app base path", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();

    // act
    await createFormSentEmail(productEmail).formSent(NOTICE);

    // assert
    const [command] = productEmail.sent;
    expect(command?.html).toContain(`href="${FORM_URL}"`);
    expect(command?.text).toContain(`Open her check-in form: ${FORM_URL}`);
  });

  it("gives the day she sent it in the coach's time zone, not the UTC day", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();

    // act
    await createFormSentEmail(productEmail).formSent(NOTICE);

    // assert
    const [command] = productEmail.sent;
    expect(command?.html).toContain(">Friday, 25 December 2026<");
    expect(command?.text).toContain("WHEN: Friday, 25 December 2026");
    expect(command?.text).not.toContain("24 December");
  });

  it("says she reported pain in the body and never in the subject", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();

    // act
    await createFormSentEmail(productEmail).formSent({
      ...NOTICE,
      pain: "reported",
    });

    // assert
    const [command] = productEmail.sent;
    expect(command?.subject).toBe("Maria Ionescu sent her check-in form");
    expect(command?.html).toContain(">She reported pain or discomfort.<");
    expect(command?.text).toContain("PAIN: She reported pain or discomfort.");
  });

  it("mentions pain nowhere when she reported none", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();

    // act
    await createFormSentEmail(productEmail).formSent(NOTICE);

    // assert
    const [command] = productEmail.sent;
    expect(command?.subject).not.toMatch(/pain/i);
    expect(command?.html).not.toMatch(/pain/i);
    expect(command?.text).not.toMatch(/pain/i);
  });

  it("sends the same html and text for one form a year later", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();
    const formSentEmail = createFormSentEmail(productEmail);

    // act
    await formSentEmail.formSent(NOTICE);
    vi.setSystemTime(new Date("2027-12-24T22:30:00.000Z"));
    await formSentEmail.formSent(NOTICE);

    // assert
    const [first, second] = productEmail.sent;
    expect(first?.text).toContain("© 2026 Evoa Fitness");
    expect(second).toEqual(first);
  });

  it.each([
    ["rejected", { kind: "rejected", reason: "invalid_to" }],
    ["unconfirmed", { kind: "unconfirmed" }],
  ] as const)("returns a send the provider left %s", async (kind, result) => {
    // arrange
    const formSentEmail = sendingThrough(async () => result);

    // act
    const delivery = await formSentEmail.formSent(NOTICE);

    // assert
    expect(delivery).toBe(kind);
  });

  it("does not swallow an error the provider gives in time", async () => {
    // arrange
    const failure = new Error("provider down");
    const formSentEmail = sendingThrough(async () => {
      throw failure;
    });

    // act
    const delivery = formSentEmail.formSent(NOTICE);

    // assert
    await expect(delivery).rejects.toBe(failure);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up on a provider that has not answered after 10 seconds, not sooner", async () => {
    // arrange
    const settled = vi.fn();
    const formSentEmail = sendingThrough(() => new Promise(() => undefined));

    // act
    const delivery = formSentEmail.formSent(NOTICE);
    void delivery.then(settled);
    await vi.advanceTimersByTimeAsync(9_999);
    const settledBeforeTenSeconds = settled.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);

    // assert
    expect(settledBeforeTenSeconds).toBe(0);
    expect(settled).toHaveBeenCalledExactlyOnceWith("timed-out");
  });

  it.each([
    ["answer", (late: LateSend) => late.resolve({ kind: "unconfirmed" })],
    ["rejection", (late: LateSend) => late.reject(new Error("socket hang up"))],
  ])("swallows a late %s", async (_label, settle) => {
    // arrange
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    const late = lateSend();
    const delivery = sendingThrough(() => late.result).formSent(NOTICE);
    await vi.advanceTimersByTimeAsync(10_000);

    // act
    settle(late);
    vi.useRealTimers();
    await new Promise((resolve) => setImmediate(resolve));
    process.off("unhandledRejection", unhandled);

    // assert
    await expect(delivery).resolves.toBe("timed-out");
    expect(unhandled).not.toHaveBeenCalled();
  });
});
