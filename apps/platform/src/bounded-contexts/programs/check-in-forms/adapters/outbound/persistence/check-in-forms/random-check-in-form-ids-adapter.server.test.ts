import { describe, expect, it } from "vitest";
import { z } from "zod";

import { RandomCheckInFormIdsAdapter } from "./random-check-in-form-ids-adapter.server";

const ANA = "8f9a2c41-3b7e-4d55-9c1a-6e2f0b7d4c02";
const MARIA = "3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a";

describe("RandomCheckInFormIdsAdapter#sendIdAfter", () => {
  it("gives every place that opens her form between two sends the same send identity", () => {
    // arrange
    const sent = { clientId: ANA, sentForms: 2 };

    // act
    const inOnePlace = new RandomCheckInFormIdsAdapter().sendIdAfter(sent);
    const inAnother = new RandomCheckInFormIdsAdapter().sendIdAfter(sent);

    // assert
    expect(inOnePlace).toBe(inAnother);
    expect(inOnePlace).toBe("1b585c81-88f2-85ba-b525-a5751df9512d");
  });

  it("gives another client, and her own next form, a different send identity", () => {
    // arrange
    const checkInFormIds = new RandomCheckInFormIdsAdapter();

    // act
    const hers = checkInFormIds.sendIdAfter({ clientId: ANA, sentForms: 2 });
    const marias = checkInFormIds.sendIdAfter({
      clientId: MARIA,
      sentForms: 2,
    });
    const herNext = checkInFormIds.sendIdAfter({ clientId: ANA, sentForms: 3 });

    // assert
    expect(new Set([hers, marias, herNext]).size).toBe(3);
  });

  it("gives a lower-case UUID of version 8", () => {
    // act
    const sendIds = [0, 1, 2, 3, 4, 5, 6, 7].map((sentForms) =>
      new RandomCheckInFormIdsAdapter().sendIdAfter({
        clientId: ANA,
        sentForms,
      }),
    );

    // assert
    for (const sendId of sendIds) {
      expect(z.uuid().safeParse(sendId).success).toBe(true);
      expect(sendId).toBe(sendId.toLowerCase());
      expect(sendId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab]/);
    }
  });
});
