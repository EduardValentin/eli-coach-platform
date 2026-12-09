import { describe, expect, it } from "vitest";

import { RandomConfirmationLinkIdsAdapter } from "./random-confirmation-link-ids-adapter.server";

describe("RandomConfirmationLinkIdsAdapter", () => {
  it("generates a UUID", () => {
    // arrange
    const adapter = new RandomConfirmationLinkIdsAdapter();

    // act
    const id = adapter.generate();

    // assert
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });
});
