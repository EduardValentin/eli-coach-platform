import { describe, expect, it } from "vitest";

import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";

import { describeProgramNotification } from "./program-bell-copy";

describe("describeProgramNotification", () => {
  it("describes a first published version", () => {
    // arrange
    const notification = {
      kind: "program.published",
      facts: { publication: "first" },
    };

    // act
    const described = describeProgramNotification(notification);

    // assert
    expect(described).toEqual({
      title: "Your program is ready",
      line: "Eli published your program.",
      href: CLIENT_PROGRAM_PATH,
    });
  });

  it("describes a later published version", () => {
    // arrange
    const notification = {
      kind: "program.published",
      facts: { publication: "later" },
    };

    // act
    const described = describeProgramNotification(notification);

    // assert
    expect(described).toEqual({
      title: "Your program was updated",
      line: "Eli published changes to your program.",
      href: CLIENT_PROGRAM_PATH,
    });
  });

  it("leaves other kinds to their own describers", () => {
    // arrange
    const notification = {
      kind: "check-in.requested",
      facts: { publication: "first" },
    };

    // act
    const described = describeProgramNotification(notification);

    // assert
    expect(described).toBeNull();
  });

  it.each([[{}], [{ publication: "second" }]])(
    "skips an item whose facts it cannot read: %j",
    (facts) => {
      // arrange
      const notification = { kind: "program.published", facts };

      // act
      const described = describeProgramNotification(notification);

      // assert
      expect(described).toBeNull();
    },
  );
});
