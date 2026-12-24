import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  InMemoryProductEmailAdapter,
  type ProductEmailPort,
} from "~/shared/email/index.server";

import {
  EmailNoticeAdapter,
  FORM_DUE_EMAIL,
  FORM_REMINDER_EMAIL,
} from "./email-notice-adapter.server";

const NOTICE = {
  id: "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
  clientId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  lastFormId: null,
  noticedAt: new Date("2026-12-31T22:30:00.000Z"),
  emailAttempts: 1,
  emailFirstAttemptAt: new Date("2026-12-31T22:30:00.000Z"),
};

const DELIVERY = {
  email: NOTICE,
  client: { firstName: "Sofia", email: "sofia@example.com" },
};

const REMINDER_DELIVERY = {
  email: {
    id: "5d0c7f0a-6f0e-4b52-9d3c-1f6a2b7c8d90",
    noticeId: NOTICE.id,
    clientId: NOTICE.clientId,
    lastFormId: null,
    remindedAt: new Date("2027-01-02T08:00:00.000Z"),
    emailAttempts: 1,
    emailFirstAttemptAt: new Date("2027-01-02T08:00:00.000Z"),
  },
  client: DELIVERY.client,
};

const OPTIONS = {
  appBasePath: "/app",
  contactEmail: "contact@evoa.fit",
  publicAppUrl: "https://evoa.fit",
};

function createFormDueEmail(productEmailPort: ProductEmailPort) {
  return new EmailNoticeAdapter(productEmailPort, OPTIONS, FORM_DUE_EMAIL);
}

function createFormReminderEmail(productEmailPort: ProductEmailPort) {
  return new EmailNoticeAdapter(productEmailPort, OPTIONS, FORM_REMINDER_EMAIL);
}

function sendingThrough(send: ProductEmailPort["send"]) {
  return createFormDueEmail({ provider: "memory", send });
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

describe("EmailNoticeAdapter", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOTICE.noticedAt });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("emails the client keyed by the notice, with the contact address as reply-to", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();

    // act
    const delivery = await createFormDueEmail(productEmail).deliver(DELIVERY);

    // assert
    expect(delivery).toBe("sent");
    expect(productEmail.sent).toEqual([
      expect.objectContaining({
        to: "sofia@example.com",
        replyTo: "contact@evoa.fit",
        idempotencyKey: `check-in-form-due:${NOTICE.id}`,
        subject: "Your check-in form is due",
      }),
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("emails a reminder keyed by the reminder, dated by the year she was reminded", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();

    // act
    const delivery =
      await createFormReminderEmail(productEmail).deliver(REMINDER_DELIVERY);

    // assert
    expect(delivery).toBe("sent");
    expect(productEmail.sent).toEqual([
      expect.objectContaining({
        to: "sofia@example.com",
        replyTo: "contact@evoa.fit",
        idempotencyKey: `check-in-form-reminder:${REMINDER_DELIVERY.email.id}`,
        subject: "Your check-in form is still due",
        html: expect.stringContaining(
          'href="https://evoa.fit/app/client/program/check-in-form"',
        ),
        text: expect.stringContaining("© 2027 Evoa Fitness"),
      }),
    ]);
  });

  it("links to her check-in form under the app base path", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();

    // act
    await createFormDueEmail(productEmail).deliver(DELIVERY);

    // assert
    const [command] = productEmail.sent;
    expect(command?.html).toContain(
      'href="https://evoa.fit/app/client/program/check-in-form"',
    );
    expect(command?.text).toContain(
      "Open your check-in form: https://evoa.fit/app/client/program/check-in-form",
    );
  });

  it("sends the same html and text for one notice a year later", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();
    const formDueEmail = createFormDueEmail(productEmail);

    // act
    await formDueEmail.deliver(DELIVERY);
    vi.setSystemTime(new Date("2027-12-31T22:30:00.000Z"));
    await formDueEmail.deliver(DELIVERY);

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
    const formDueEmail = sendingThrough(async () => result);

    // act
    const delivery = await formDueEmail.deliver(DELIVERY);

    // assert
    expect(delivery).toBe(kind);
  });

  it("does not swallow an error the provider gives in time", async () => {
    // arrange
    const failure = new Error("provider down");
    const formDueEmail = sendingThrough(async () => {
      throw failure;
    });

    // act
    const delivery = formDueEmail.deliver(DELIVERY);

    // assert
    await expect(delivery).rejects.toBe(failure);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up on a provider that has not answered after 10 seconds, not sooner", async () => {
    // arrange
    const settled = vi.fn();
    const formDueEmail = sendingThrough(() => new Promise(() => undefined));

    // act
    const delivery = formDueEmail.deliver(DELIVERY);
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
    const delivery = sendingThrough(() => late.result).deliver(DELIVERY);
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
