import { describe, expect, it } from "vitest";

import { versionNumberOf } from "./program-document";

describe("versionNumberOf", () => {
  it("reads a plain positive whole number", () => {
    // arrange
    const text = "7";

    // act
    const version = versionNumberOf(text);

    // assert
    expect(version).toBe(7);
  });

  it.each([
    "0",
    "-1",
    "1.5",
    "1.0",
    "01",
    "1e1",
    "1e0",
    "abc",
    " 1",
    "%20",
    "1234567",
    "99999999999999999999",
    "",
    undefined,
  ])("reads nothing from %j", (text) => {
    // arrange
    const address = text;

    // act
    const version = versionNumberOf(address);

    // assert
    expect(version).toBeNull();
  });
});
