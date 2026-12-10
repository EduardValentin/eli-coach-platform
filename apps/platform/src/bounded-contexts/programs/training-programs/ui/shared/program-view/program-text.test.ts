import { describe, expect, it } from "vitest";

import { parseTemplate, plainText } from "./program-text";

describe("parseTemplate", () => {
  it("reads a bold first line as the title and a bold opening phrase as a paragraph's lead", () => {
    // arrange
    const text =
      "**How to read this**\n\n  **RIR 2:** stop two reps short  \nPlain line";

    // act
    const parsed = parseTemplate(text);

    // assert
    expect(parsed).toEqual({
      title: "How to read this",
      paragraphs: [
        { lead: "RIR 2:", body: "stop two reps short" },
        { body: "Plain line" },
      ],
    });
  });

  it("reads a text without a bold first line as paragraphs only", () => {
    // arrange
    const text = "One\nTwo";

    // act
    const parsed = parseTemplate(text);

    // assert
    expect(parsed).toEqual({
      title: "",
      paragraphs: [{ body: "One" }, { body: "Two" }],
    });
  });
});

describe("plainText", () => {
  it("drops bold markers and keeps single-asterisk emphasis", () => {
    // arrange
    const text = "Add **2.5 kg** when *all* sets hit the top";

    // act
    const plain = plainText(text);

    // assert
    expect(plain).toBe("Add 2.5 kg when *all* sets hit the top");
  });
});
