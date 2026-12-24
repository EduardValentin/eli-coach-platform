import { describe, expect, it } from "vitest";

import { errorCodeOf } from "./error-fields.server";

function codedError(code: string, options?: ErrorOptions) {
  return Object.assign(new Error("secret", options), { code });
}

describe("errorCodeOf", () => {
  it("reads the code of the cause when the error itself has none", () => {
    // arrange
    const refused = codedError("42501");
    const failedQuery = new Error("Failed query", { cause: refused });

    // act
    const fields = errorCodeOf(new Error("wrapped", { cause: failedQuery }));

    // assert
    expect(fields).toEqual({ errorCode: "42501" });
  });

  it("prefers the error's own code to its cause's", () => {
    // act
    const fields = errorCodeOf(
      codedError("E1", { cause: codedError("42501") }),
    );

    // assert
    expect(fields).toEqual({ errorCode: "E1" });
  });

  it("reads no code from causes that lead back to the error", () => {
    // arrange
    const error = new Error("first");
    error.cause = new Error("second", { cause: error });

    // act and assert
    expect(errorCodeOf(error)).toEqual({});
  });

  it.each([
    ["an error without a code", new Error("disk busy")],
    ["a code that is not text", Object.assign(new Error("x"), { code: 7 })],
    ["a thrown value that is no error", { code: "E1" }],
  ])("reads no code from %s", (_, thrown) => {
    // act and assert
    expect(errorCodeOf(thrown)).toEqual({});
  });
});
