import { describe, expect, it } from "vitest";

import {
  ConfirmationLink,
  type ConfirmationLinkState,
  type IssuedConfirmationLink,
} from "./confirmation-link";

const SENT_AT = new Date("2026-12-01T10:00:00.000Z");
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

function issuedLink(): ConfirmationLink {
  return ConfirmationLink.issued({
    at: SENT_AT,
    entryId: 7,
    id: "4b0b6f0e-2f7a-4a4b-9b39-4a3f0f1d5c11",
    tokenSha256: "a".repeat(64),
  });
}

function linkIn(state: ConfirmationLinkState): ConfirmationLink {
  const link = issuedLink();

  return ConfirmationLink.reconstitute({
    createdAt: link.createdAt,
    entryId: link.entryId,
    expiresAt: link.expiresAt,
    id: link.id,
    state,
    tokenSha256: link.tokenSha256,
  });
}

function sentBefore(
  millisecondsAgo: number,
  state: ConfirmationLinkState = "valid",
): IssuedConfirmationLink {
  return { createdAt: new Date(SENT_AT.getTime() - millisecondsAgo), state };
}

describe("ConfirmationLink usability", () => {
  it("is usable until exactly 30 days after it was sent", () => {
    // arrange
    const link = issuedLink();

    // act
    const usable = link.isUsable(new Date(SENT_AT.getTime() + 30 * DAY - 1));

    // assert
    expect(usable).toBe(true);
  });

  it("is not usable once 30 days have passed", () => {
    // arrange
    const link = issuedLink();

    // act
    const usable = link.isUsable(new Date(SENT_AT.getTime() + 30 * DAY));

    // assert
    expect(usable).toBe(false);
  });

  it.each<ConfirmationLinkState>(["replaced", "undelivered"])(
    "is not usable when %s",
    (state) => {
      // arrange
      const link = linkIn(state);

      // act
      const usable = link.isUsable(SENT_AT);

      // assert
      expect(usable).toBe(false);
    },
  );
});

describe("ConfirmationLink sending limits", () => {
  it("allows the first email of an entry", () => {
    // arrange
    // act
    const allowed = ConfirmationLink.allowsAnotherEmail([], SENT_AT);

    // assert
    expect(allowed).toBe(true);
  });

  it("refuses a new email within 5 minutes of the last counted link", () => {
    // arrange
    const earlierLinks = [sentBefore(5 * MINUTE - 1)];

    // act
    const allowed = ConfirmationLink.allowsAnotherEmail(earlierLinks, SENT_AT);

    // assert
    expect(allowed).toBe(false);
  });

  it("allows a new email 5 minutes after the last counted link", () => {
    // arrange
    const earlierLinks = [sentBefore(5 * MINUTE, "replaced")];

    // act
    const allowed = ConfirmationLink.allowsAnotherEmail(earlierLinks, SENT_AT);

    // assert
    expect(allowed).toBe(true);
  });

  it("refuses a sixth email when five counted links fall in the last 24 hours", () => {
    // arrange
    const earlierLinks = [1, 2, 3, 4, 5].map((hoursAgo) =>
      sentBefore(hoursAgo * 60 * MINUTE, "replaced"),
    );

    // act
    const allowed = ConfirmationLink.allowsAnotherEmail(earlierLinks, SENT_AT);

    // assert
    expect(allowed).toBe(false);
  });

  it("allows an email when the fifth counted link is 24 hours old", () => {
    // arrange
    const earlierLinks = [
      ...[1, 2, 3, 4].map((hoursAgo) =>
        sentBefore(hoursAgo * 60 * MINUTE, "replaced"),
      ),
      sentBefore(DAY, "replaced"),
    ];

    // act
    const allowed = ConfirmationLink.allowsAnotherEmail(earlierLinks, SENT_AT);

    // assert
    expect(allowed).toBe(true);
  });

  it("does not count undelivered links toward either limit", () => {
    // arrange
    const earlierLinks = [
      sentBefore(MINUTE, "undelivered"),
      ...[2, 3, 4, 5, 6].map((hoursAgo) =>
        sentBefore(hoursAgo * MINUTE, "undelivered"),
      ),
    ];

    // act
    const allowed = ConfirmationLink.allowsAnotherEmail(earlierLinks, SENT_AT);

    // assert
    expect(allowed).toBe(true);
  });
});
