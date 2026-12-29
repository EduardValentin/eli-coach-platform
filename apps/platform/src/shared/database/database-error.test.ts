import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { withoutQueryParameters } from "./index.server";

describe("withoutQueryParameters", () => {
  it("answers what the query answers", async () => {
    // act
    const rows = await withoutQueryParameters(Promise.resolve(["row"]));

    // assert
    expect(rows).toEqual(["row"]);
  });

  it("rejects with the driver's error when the query fails", async () => {
    // arrange
    const driverError = new Error("connection terminated");
    const failedQuery = new DrizzleQueryError(
      "update client_profiles set allergens_in_own_words = $1",
      ["kiwi"],
      driverError,
    );

    // act
    const thrown = await withoutQueryParameters(
      Promise.reject(failedQuery),
    ).catch((error: unknown) => error);

    // assert
    expect(failedQuery.message).toContain("kiwi");
    expect(thrown).toBe(driverError);
    expect((thrown as Error).message).not.toContain("kiwi");
    expect((thrown as Error).stack).not.toContain("kiwi");
  });

  it("passes any other rejection through", async () => {
    // arrange
    const failure = new Error("The detail request is no longer open.");

    // act
    const query = withoutQueryParameters(Promise.reject(failure));

    // assert
    await expect(query).rejects.toBe(failure);
  });
});
