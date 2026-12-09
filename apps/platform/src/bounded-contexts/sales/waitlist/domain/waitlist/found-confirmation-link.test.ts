import { describe, expect, it } from "vitest";

import { ConfirmationLink } from "./confirmation-link";
import { FoundConfirmationLink } from "./found-confirmation-link";

const NOW = new Date("2026-12-09T10:00:00.000Z");
const linkFields = {
  entryId: 7,
  id: "4b0b6f0e-2f7a-4a4b-9b39-4a3f0f1d5c11",
  tokenSha256: "b".repeat(64),
};
const usableLink = ConfirmationLink.issued({ ...linkFields, at: NOW });

describe("FoundConfirmationLink meaning", () => {
  it("means invalid when no link was found", () => {
    // arrange
    // act
    const meaning = FoundConfirmationLink.meaningOf(null, NOW);

    // assert
    expect(meaning).toEqual({ state: "invalid" });
  });

  it.each(["replaced", "undelivered"] as const)(
    "means invalid for a %s link",
    (state) => {
      // arrange
      const found = FoundConfirmationLink.reconstitute({
        entry: { status: "unconfirmed" },
        link: ConfirmationLink.reconstitute({
          ...linkFields,
          createdAt: usableLink.createdAt,
          expiresAt: usableLink.expiresAt,
          state,
        }),
      });

      // act
      const meaning = FoundConfirmationLink.meaningOf(found, NOW);

      // assert
      expect(meaning).toEqual({ state: "invalid" });
    },
  );

  it("means invalid once the link is past its 30 days, even when its entry is confirmed", () => {
    // arrange
    const found = FoundConfirmationLink.reconstitute({
      entry: { status: "confirmed", pricing: "reduced" },
      link: usableLink,
    });

    // act
    const meaning = FoundConfirmationLink.meaningOf(
      found,
      usableLink.expiresAt,
    );

    // assert
    expect(meaning).toEqual({ state: "invalid" });
  });

  it("means ready for a usable link whose entry is unconfirmed", () => {
    // arrange
    const found = FoundConfirmationLink.reconstitute({
      entry: { status: "unconfirmed" },
      link: usableLink,
    });

    // act
    const meaning = FoundConfirmationLink.meaningOf(found, NOW);

    // assert
    expect(meaning).toEqual({ entryId: 7, state: "ready" });
  });

  it.each([
    ["reduced", "reserved"],
    ["regular", "regular"],
  ] as const)(
    "means %s pricing confirmed as %s for a usable link",
    (pricing, expected) => {
      // arrange
      const found = FoundConfirmationLink.reconstitute({
        entry: { status: "confirmed", pricing },
        link: usableLink,
      });

      // act
      const meaning = FoundConfirmationLink.meaningOf(found, NOW);

      // assert
      expect(meaning).toEqual({ state: expected });
    },
  );
});
