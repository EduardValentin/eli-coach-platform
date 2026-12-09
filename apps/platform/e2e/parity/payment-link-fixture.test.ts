import { describe, expect, it, vi } from "vitest";
import type pg from "pg";

import { PaymentLink } from "~/bounded-contexts/sales/subscriptions/domain/payment-link";
import { createTokenHasherAdapter } from "~/shared/tokens/create-token-hasher-adapter.server";

import { PaymentLinkFixture } from "./payment-link-fixture";

const CALL_ID = "6d2f4c1e-3b7a-4f5e-9a10-2c8d7e6f5a43";
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function recordingPool() {
  const query = vi.fn().mockResolvedValue({ rowCount: 1, rows: [] });

  return { pool: { query } as unknown as pg.Pool, query };
}

describe("PaymentLinkFixture", () => {
  describe("issueFor", () => {
    it("stores the hash the application computes for the token it hands out", async () => {
      // arrange
      const { pool, query } = recordingPool();

      // act
      const rawToken = await new PaymentLinkFixture(pool).issueFor(CALL_ID);

      // assert
      const [, values] = query.mock.calls[0] as [string, unknown[]];
      expect(values[2]).toBe(createTokenHasherAdapter().sha256(rawToken));
      expect(values[2]).toMatch(/^[0-9a-f]{64}$/);
    });

    it("hands out a token the payment page accepts as plausible", async () => {
      // arrange
      const { pool } = recordingPool();

      // act
      const rawToken = await new PaymentLinkFixture(pool).issueFor(CALL_ID);

      // assert
      expect(PaymentLink.isPlausibleToken(rawToken)).toBe(true);
    });

    it("issues a valid link for the call that lasts as long as a sent one", async () => {
      // arrange
      const { pool, query } = recordingPool();

      // act
      await new PaymentLinkFixture(pool).issueFor(CALL_ID);

      // assert
      const [, values] = query.mock.calls[0] as [string, unknown[]];
      const [, assessmentCallId, , state, createdAt, expiresAt] = values as [
        string,
        string,
        string,
        string,
        Date,
        Date,
      ];
      expect(assessmentCallId).toBe(CALL_ID);
      expect(state).toBe("valid");
      expect(expiresAt.getTime() - createdAt.getTime()).toBe(THIRTY_DAYS_MS);
    });

    it("mints a different token each time", async () => {
      // arrange
      const { pool } = recordingPool();
      const fixture = new PaymentLinkFixture(pool);

      // act
      const first = await fixture.issueFor(CALL_ID);
      const second = await fixture.issueFor(CALL_ID);

      // assert
      expect(first).not.toBe(second);
    });
  });
});
