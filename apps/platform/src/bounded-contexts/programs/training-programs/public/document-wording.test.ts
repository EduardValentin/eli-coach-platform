import { describe, expect, it } from "vitest";

import { documentWordingOf } from "./document-wording";

describe("the English wording sheet", () => {
  it("names a version, a standard title and the cover's lines as the document prints them today", () => {
    // arrange
    const language = "en";

    // act
    const wording = documentWordingOf(language);

    // assert
    expect(wording.language).toBe("en");
    expect(wording.title.standard).toBe("Your training program");
    expect(wording.title.standardFor("Ana")).toBe("Ana's training program");
    expect(wording.title.version(2)).toBe("Version 2");
    expect(wording.cover.documentLabel("Ana Pop")).toBe("Ana Pop program");
    expect(wording.cover.fromCoach("Eli")).toBe("From Coach Eli");
    expect(wording.cover.published("4 December 2026")).toBe(
      "published 4 December 2026",
    );
    expect(wording.cover.noteFrom("Eli")).toBe("A note from Eli");
  });
});
