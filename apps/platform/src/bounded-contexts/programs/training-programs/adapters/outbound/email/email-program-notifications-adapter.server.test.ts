import { InMemoryProductEmailAdapter } from "~/shared/email/index.server";
import type { ProductEmailPort } from "~/shared/email/index.server";
import { describe, expect, it } from "vitest";

import type { ProgramPublishedNotice } from "~/bounded-contexts/programs/training-programs/domain/program";

import { EmailProgramNotificationsAdapter } from "./email-program-notifications-adapter.server";

const PROGRAM_ID = "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01";

function notice(
  overrides: Partial<ProgramPublishedNotice> = {},
): ProgramPublishedNotice {
  return {
    client: { firstName: "Sofia", email: "sofia@example.com" },
    programId: PROGRAM_ID,
    versionNumber: 2,
    publication: "later",
    publishedAt: new Date("2026-12-31T23:30:00.000Z"),
    ...overrides,
  };
}

function createNotifications(productEmailPort: ProductEmailPort) {
  return new EmailProgramNotificationsAdapter(productEmailPort, {
    appBasePath: "/app",
    contactEmail: "contact@evoa.fit",
    publicAppUrl: "https://evoa.fit",
  });
}

describe("EmailProgramNotificationsAdapter", () => {
  it("emails the client keyed by the program and version, with the contact address as reply-to", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();
    const notifications = createNotifications(productEmail);

    // act
    const delivery = await notifications.programPublished(notice());

    // assert
    expect(delivery).toBe("sent");
    expect(productEmail.sent).toEqual([
      expect.objectContaining({
        to: "sofia@example.com",
        replyTo: "contact@evoa.fit",
        idempotencyKey: `program-publication:${PROGRAM_ID}:2`,
        subject: "Eli updated your program",
      }),
    ]);
  });

  it("links to her program page under the app base path and dates the footer by publication", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();
    const notifications = createNotifications(productEmail);

    // act
    await notifications.programPublished(notice());

    // assert
    const [command] = productEmail.sent;

    expect(command?.html).toContain(
      'href="https://evoa.fit/app/client/program"',
    );
    expect(command?.text).toContain(
      "See your program: https://evoa.fit/app/client/program",
    );
    expect(command?.text).toContain("© 2026 Evoa Fitness");
  });

  it("sends the first-version words for a first publication", async () => {
    // arrange
    const productEmail = new InMemoryProductEmailAdapter();
    const notifications = createNotifications(productEmail);

    // act
    await notifications.programPublished(
      notice({ publication: "first", versionNumber: 1 }),
    );

    // assert
    expect(productEmail.sent[0]?.subject).toBe("Your program is ready");
  });

  it.each([
    ["rejected", { kind: "rejected", reason: "invalid_to" }, "rejected"],
    ["left unconfirmed", { kind: "unconfirmed" }, "unconfirmed"],
  ] as const)(
    "returns a send the provider %s as %s",
    async (_label, outcome, expected) => {
      // arrange
      const notifications = createNotifications({
        provider: "memory",
        send: async () => outcome,
      });

      // act
      const delivery = await notifications.programPublished(notice());

      // assert
      expect(delivery).toBe(expected);
    },
  );

  it("does not swallow an error from the email port", async () => {
    // arrange
    const failure = new Error("provider down");
    const notifications = createNotifications({
      provider: "memory",
      send: async () => {
        throw failure;
      },
    });

    // act
    const delivery = notifications.programPublished(notice());

    // assert
    await expect(delivery).rejects.toBe(failure);
  });
});
