import { describe, expect, it } from "vitest";

import { changeNoteLines } from "./change-note-lines";

describe("a change note's lines", () => {
  it("reads one line per written line", () => {
    // arrange
    const note = "Squats moved to Friday.\nSteps raised to 8,000.";

    // act
    const lines = changeNoteLines(note);

    // assert
    expect(lines).toEqual([
      "Squats moved to Friday.",
      "Steps raised to 8,000.",
    ]);
  });

  it("drops blank lines and Windows line endings", () => {
    // arrange
    const note = "  Squats moved to Friday.\r\n\r\nSteps raised to 8,000.  ";

    // act
    const lines = changeNoteLines(note);

    // assert
    expect(lines).toEqual([
      "Squats moved to Friday.",
      "Steps raised to 8,000.",
    ]);
  });

  it("keeps a wholly bold line and list lines as written", () => {
    // arrange
    const note = "**Squats moved to Friday.**\n— Deload first\n1. Then squats";

    // act
    const lines = changeNoteLines(note);

    // assert
    expect(lines).toEqual([
      "**Squats moved to Friday.**",
      "— Deload first",
      "1. Then squats",
    ]);
  });

  it("reads nothing from an empty or white-space note", () => {
    // arrange
    const notes = ["", " \n\t "];

    // act
    const lines = notes.map(changeNoteLines);

    // assert
    expect(lines).toEqual([[], []]);
  });
});
