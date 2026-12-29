import { DrizzleQueryError } from "drizzle-orm";
import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import { driverErrorQuoting } from "~test-support/refusing-database";

import { withoutQueryParameters } from "./index.server";

describe("withoutQueryParameters", () => {
  it("answers what the query answers", async () => {
    // act
    const rows = await withoutQueryParameters(Promise.resolve(["row"]));

    // assert
    expect(rows).toEqual(["row"]);
  });

  it("names only the code and constraint when the query fails", async () => {
    // arrange
    const failedQuery = new DrizzleQueryError(
      "update client_profiles set allergens_in_own_words = $1",
      ["kiwi"],
      driverErrorQuoting("kiwi"),
    );

    // act
    const thrown = await withoutQueryParameters(
      Promise.reject(failedQuery),
    ).catch((error: unknown) => error);

    // assert
    expect(inspect(failedQuery)).toContain("kiwi");
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown).toMatchObject({
      code: "23514",
      constraint: "client_profiles_allergens_check",
    });
    expect(inspect(thrown)).not.toContain("kiwi");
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
