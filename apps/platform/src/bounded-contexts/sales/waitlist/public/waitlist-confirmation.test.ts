import { describe, expect, it } from "vitest";

import {
  waitlistConfirmationErrorSchema,
  waitlistConfirmationRequestSchema,
  waitlistConfirmationResolutionSchema,
  waitlistConfirmationSchema,
} from "./waitlist-confirmation";

describe("waitlistConfirmationRequestSchema", () => {
  it("accepts the raw token of a confirmation link", () => {
    // arrange
    const body = { token: "Zm9vYmFyYmF6cXV4cXV1eGNvcmdl" };

    // act
    const result = waitlistConfirmationRequestSchema.safeParse(body);

    // assert
    expect(result.data).toEqual(body);
  });

  it.each([{}, { token: "" }, { token: 42 }, { token: "a".repeat(257) }])(
    "refuses %o",
    (body) => {
      // arrange
      // act
      const result = waitlistConfirmationRequestSchema.safeParse(body);

      // assert
      expect(result.success).toBe(false);
    },
  );
});

describe("waitlistConfirmationResolutionSchema", () => {
  it.each(["ready", "reserved", "regular", "invalid"])(
    "accepts the %s state",
    (state) => {
      // arrange
      // act
      const result = waitlistConfirmationResolutionSchema.safeParse({ state });

      // assert
      expect(result.data).toEqual({ state });
    },
  );

  it("refuses an unknown state", () => {
    // arrange
    // act
    const result = waitlistConfirmationResolutionSchema.safeParse({
      state: "expired",
    });

    // assert
    expect(result.success).toBe(false);
  });
});

describe("waitlistConfirmationSchema", () => {
  it.each(["reserved", "regular", "invalid"])(
    "accepts the %s outcome",
    (state) => {
      // arrange
      // act
      const result = waitlistConfirmationSchema.safeParse({ state });

      // assert
      expect(result.data).toEqual({ state });
    },
  );

  it("refuses ready, which only a resolution answers", () => {
    // arrange
    // act
    const result = waitlistConfirmationSchema.safeParse({ state: "ready" });

    // assert
    expect(result.success).toBe(false);
  });
});

describe("waitlistConfirmationErrorSchema", () => {
  it("accepts a server error with a message", () => {
    // arrange
    const body = {
      error: { code: "server_error", message: "Unable to confirm." },
    };

    // act
    const result = waitlistConfirmationErrorSchema.safeParse(body);

    // assert
    expect(result.data).toEqual(body);
  });
});
