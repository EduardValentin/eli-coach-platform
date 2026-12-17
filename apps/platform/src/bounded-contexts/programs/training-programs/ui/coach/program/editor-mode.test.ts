import { describe, expect, it } from "vitest";

import { modeLocation, modeOfPath } from "./editor-mode";

const CLIENT_ID = "c1";

describe("the editing mode an address names", () => {
  it.each([
    ["/coach/clients/c1/program/draft/texts", "texts"],
    ["/coach/clients/c1/program/draft/texts/", "texts"],
    ["/eli-coach-platform/coach/clients/c1/program/draft/texts", "texts"],
    ["/coach/clients/c1/program/draft", "structure"],
    ["/coach/clients/c1/program/draft/", "structure"],
    ["/eli-coach-platform/coach/clients/c1/program/draft", "structure"],
  ] as const)("reads %s as %s", (pathname, mode) => {
    // arrange, act
    const read = modeOfPath(pathname);

    // assert
    expect(read).toBe(mode);
  });
});

describe("the address of a mode", () => {
  it("keeps the search and the hash", () => {
    // arrange
    const from = { clientId: CLIENT_ID, search: "?a=1", hash: "#block-b2" };

    // act
    const texts = modeLocation("texts", from);
    const structure = modeLocation("structure", from);

    // assert
    expect(texts).toEqual({
      pathname: "/coach/clients/c1/program/draft/texts",
      search: "?a=1",
      hash: "#block-b2",
    });
    expect(structure).toEqual({
      pathname: "/coach/clients/c1/program/draft",
      search: "?a=1",
      hash: "#block-b2",
    });
  });

  it("is read back as the mode it was made for", () => {
    // arrange
    const from = { clientId: CLIENT_ID, search: "", hash: "" };

    // act
    const modes = (["texts", "structure"] as const).map((mode) =>
      modeOfPath(modeLocation(mode, from).pathname),
    );

    // assert
    expect(modes).toEqual(["texts", "structure"]);
  });
});
