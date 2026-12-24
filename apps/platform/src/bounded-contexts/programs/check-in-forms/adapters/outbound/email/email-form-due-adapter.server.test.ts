import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  InMemoryProductEmailAdapter,
  type ProductEmailPort,
} from "~/shared/email/index.server";

import { EmailFormDueAdapter } from "./email-form-due-adapter.server";

const NOTICE = {
  noticeId: "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
  noticedAt: new Date("2026-12-31T22:30:00.000Z"),
  client: { firstName: "Sofia", email: "sofia@example.com" },
};

function createFormDueEmail(productEmailPort: ProductEmailPort) {
  return new EmailFormDueAdapter(productEmailPort, {
    appBasePath: "/app",
    contactEmail: "contact@evoa.fit",
    publicAppUrl: "https://evoa.fit",
  });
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

describe("EmailFormDueAdapter", () => {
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
    const delivery = await createFormDueEmail(productEmail).formDue(NOTICE);

    // assert
    expect(delivery).toBe("sent");
    expect(productEmail.sent).toEqual([
      expect.objectContaining({
        to: "sofia@example.com",
        replyTo: "contact@evoa.fit",
        idempotencyKey: `check-in-form-due:${NOTICE.noticeId}`,
        subject: "Your check-in form is due",
      }),
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("links to her check-in form under the app base path", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();

    // act
    await createFormDueEmail(productEmail).formDue(NOTICE);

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
    await formDueEmail.formDue(NOTICE);
    vi.setSystemTime(new Date("2027-12-31T22:30:00.000Z"));
    await formDueEmail.formDue(NOTICE);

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
    const delivery = await formDueEmail.formDue(NOTICE);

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
    const delivery = formDueEmail.formDue(NOTICE);

    // assert
    await expect(delivery).rejects.toBe(failure);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up on a provider that has not answered after 10 seconds, not sooner", async () => {
    // arrange
    const settled = vi.fn();
    const formDueEmail = sendingThrough(() => new Promise(() => undefined));

    // act
    const delivery = formDueEmail.formDue(NOTICE);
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
    const delivery = sendingThrough(() => late.result).formDue(NOTICE);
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
