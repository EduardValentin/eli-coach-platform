import { describe, expect, it } from "vitest";

import type { Block, ProgramContent } from "./program-content";
import { ProgramSuggestions } from "./program-suggestions";
import { templateText } from "./program-templates";
import {
  GUIDE_TEXT_KEYS,
  blockTexts,
  guideText,
  hasChangeNote,
  hasCoolDown,
  isOptionalText,
  isWritten,
  programWideTexts,
  standardGuideTexts,
  textKindOf,
  textOf,
  textsToWrite,
  withText,
  type BlockTextKey,
  type GuideTextKey,
  type GuideTexts,
  type ProgramTextTarget,
  type ProgramTexts,
  type TextKind,
  type VersionTextKey,
} from "./program-texts";

function suggestedContent(): ProgramContent {
  let next = 0;

  return new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  }).initialContent({
    level: "beginner",
    trainingDays: 3,
    sessionMinutes: 60,
    language: "en",
    dailySteps: 6000,
    splitShape: "full-body",
  });
}

function newTexts(): ProgramTexts {
  return {
    content: suggestedContent(),
    guideTexts: standardGuideTexts("en"),
    changeNote: "",
    language: "en",
  };
}

function version(key: VersionTextKey): ProgramTextTarget {
  return { kind: "version", key };
}

function guide(key: GuideTextKey): ProgramTextTarget {
  return { kind: "guide", key };
}

function block(blockId: string, key: BlockTextKey): ProgramTextTarget {
  return { kind: "block", blockId, key };
}

function withCoolDown(content: ProgramContent): ProgramContent {
  const [first, ...others] = content.plan.blocks;
  const [session, ...sessions] = first.sessions;
  const changed: Block = {
    ...first,
    sessions: [
      { ...session, coolDown: { ...session.coolDown, enabled: true } },
      ...sessions,
    ],
  };

  return { ...content, plan: { blocks: [changed, ...others] } };
}

function targetsOfEveryRow(blockId: string): ProgramTextTarget[] {
  return [
    version("title"),
    version("focus"),
    version("personalNote"),
    version("changeNote"),
    version("nutrition"),
    version("lifestyle"),
    ...GUIDE_TEXT_KEYS.map(guide),
    block(blockId, "intro"),
    block(blockId, "note"),
    block(blockId, "split"),
    block(blockId, "missedDay"),
  ];
}

describe("isWritten", () => {
  it("is false for nothing and for spaces and line breaks only", () => {
    expect(isWritten("")).toBe(false);
    expect(isWritten("  \n\n ")).toBe(false);
  });

  it("is true for any other text", () => {
    expect(isWritten("a")).toBe(true);
    expect(isWritten("**Title**")).toBe(true);
  });
});

describe("standardGuideTexts", () => {
  it("holds the eight guide texts, each the standard wording", () => {
    // act
    const texts = standardGuideTexts("en");

    // assert
    expect(Object.keys(texts).sort()).toEqual([...GUIDE_TEXT_KEYS].sort());
    for (const key of GUIDE_TEXT_KEYS) {
      expect(texts[key]).toBe(templateText(key, "en"));
    }
  });
});

describe("guideText", () => {
  it("is the version's own text when the key is present", () => {
    expect(
      guideText({ guideTexts: { warmUp: "Mine" }, language: "en" }, "warmUp"),
    ).toBe("Mine");
  });

  it("is empty when she cleared it", () => {
    expect(
      guideText({ guideTexts: { warmUp: "" }, language: "en" }, "warmUp"),
    ).toBe("");
  });

  it("is the standard wording in the program's language when the key is missing", () => {
    expect(guideText({ guideTexts: {}, language: "en" }, "warmUp")).toBe(
      templateText("warmUp", "en"),
    );
  });
});

describe("hasChangeNote", () => {
  it("is false for version 1 and true from version 2 on", () => {
    expect(hasChangeNote(1)).toBe(false);
    expect(hasChangeNote(2)).toBe(true);
    expect(hasChangeNote(3)).toBe(true);
  });
});

describe("programWideTexts", () => {
  const WITHOUT_COOL_DOWN: ProgramTextTarget[] = [
    version("title"),
    version("focus"),
    version("personalNote"),
    guide("legend"),
    guide("noWeight"),
    guide("warmUp"),
    guide("progression"),
    guide("lowEnergy"),
    version("nutrition"),
    version("lifestyle"),
  ];

  it("lists the program-wide texts of version 1 with no cool-down", () => {
    expect(programWideTexts(newTexts(), 1)).toEqual(WITHOUT_COOL_DOWN);
  });

  it("adds the change note after the personal note from version 2 on", () => {
    expect(programWideTexts(newTexts(), 2)).toEqual([
      ...WITHOUT_COOL_DOWN.slice(0, 3),
      version("changeNote"),
      ...WITHOUT_COOL_DOWN.slice(3),
    ]);
  });

  it("adds the cool-down after the progression when a session has one", () => {
    // arrange
    const texts = { ...newTexts(), content: withCoolDown(suggestedContent()) };

    // act
    const targets = programWideTexts(texts, 1);

    // assert
    expect(hasCoolDown(texts.content)).toBe(true);
    expect(targets).toContainEqual(guide("coolDown"));
    expect(targets.findIndex((t) => t.key === "coolDown")).toBe(
      targets.findIndex((t) => t.key === "progression") + 1,
    );
  });
});

describe("blockTexts", () => {
  it("lists a block's texts with the calibration week text when it has one", () => {
    // arrange
    const [first] = suggestedContent().plan.blocks;
    const calibrated: Block = { ...first, calibrationWeek: true };

    // act
    const targets = blockTexts(calibrated);

    // assert
    expect(targets).toEqual([
      block(first.id, "intro"),
      block(first.id, "note"),
      guide("calibration"),
      block(first.id, "split"),
      block(first.id, "missedDay"),
      guide("steps"),
    ]);
  });

  it("leaves the calibration week text out when the block has none", () => {
    // arrange
    const [first] = suggestedContent().plan.blocks;
    const plain: Block = { ...first, calibrationWeek: false };

    // act
    const targets = blockTexts(plain);

    // assert
    expect(targets).not.toContainEqual(guide("calibration"));
    expect(targets).toHaveLength(5);
  });
});

describe("textKindOf and isOptionalText", () => {
  const ROWS: [ProgramTextTarget, TextKind, boolean][] = [
    [version("title"), "plain", true],
    [version("focus"), "plain", true],
    [version("personalNote"), "paragraphs", true],
    [version("changeNote"), "paragraphs", false],
    [version("nutrition"), "titled", true],
    [version("lifestyle"), "titled", true],
    [block("b", "intro"), "titled", false],
    [block("b", "note"), "paragraphs", true],
    [block("b", "split"), "titled", false],
    [block("b", "missedDay"), "paragraphs", false],
    [guide("legend"), "titled", false],
    [guide("warmUp"), "titled", false],
    [guide("lowEnergy"), "titled", false],
    [guide("steps"), "titled", false],
    [guide("progression"), "paragraphs", false],
    [guide("coolDown"), "paragraphs", false],
    [guide("calibration"), "paragraphs", false],
    [guide("noWeight"), "plain", false],
  ];

  it.each(ROWS)("%j is %s, optional %s", (target, kind, optional) => {
    expect(textKindOf(target)).toBe(kind);
    expect(isOptionalText(target)).toBe(optional);
  });
});

describe("textOf and withText", () => {
  it("reads back the text written to a target of every row", () => {
    // arrange
    const texts = newTexts();
    const [first] = texts.content.plan.blocks;

    for (const target of targetsOfEveryRow(first.id)) {
      // act
      const written = withText(texts, target, "New");

      // assert
      expect(textOf(written, target)).toBe("New");
    }
  });

  it("does not change the texts it was given", () => {
    // arrange
    const texts = newTexts();
    const before = structuredClone(texts);
    const [first] = texts.content.plan.blocks;

    // act
    for (const target of targetsOfEveryRow(first.id)) {
      withText(texts, target, "New");
    }

    // assert
    expect(texts).toEqual(before);
  });

  it("keeps every block and object the change does not touch", () => {
    // arrange
    const texts = newTexts();
    const [first, second] = texts.content.plan.blocks;

    // act
    const written = withText(texts, block(first.id, "split"), "New");

    // assert
    expect(written.content.plan.blocks[1]).toBe(second);
    expect(written.guideTexts).toBe(texts.guideTexts);
    expect(written.content.header).toBe(texts.content.header);
    expect(written.content.plan.blocks[0].sessions).toBe(first.sessions);
    expect(withText(texts, version("changeNote"), "New").content).toBe(
      texts.content,
    );
  });

  it("writes a guide text over texts with no guide texts as that key only", () => {
    // arrange
    const guideTexts: GuideTexts = {};
    const texts = { ...newTexts(), guideTexts };

    // act
    const written = withText(texts, guide("warmUp"), "New");

    // assert
    expect(written.guideTexts).toEqual({ warmUp: "New" });
  });

  it("leaves the texts as they were for a block the content lacks, and reads empty", () => {
    // arrange
    const texts = newTexts();
    const missing = block("no-such-block", "intro");

    // act
    const written = withText(texts, missing, "New");

    // assert
    expect(written).toEqual(texts);
    expect(textOf(texts, missing)).toBe("");
  });
});

describe("textsToWrite", () => {
  it("counts nothing for the program-wide texts of a new version 1 program", () => {
    expect(textsToWrite(newTexts(), programWideTexts(newTexts(), 1))).toBe(0);
  });

  it("counts nothing for any block of a new program", () => {
    // arrange
    const texts = newTexts();

    // act and assert
    for (const each of texts.content.plan.blocks) {
      expect(textsToWrite(texts, blockTexts(each))).toBe(0);
    }
  });

  it("counts the empty change note of version 2", () => {
    expect(textsToWrite(newTexts(), programWideTexts(newTexts(), 2))).toBe(1);
  });

  it("counts a cleared split text of a block until it is written again", () => {
    // arrange
    const texts = newTexts();
    const second = texts.content.plan.blocks[1];
    const cleared = withText(texts, block(second.id, "split"), "");

    // act
    const whileCleared = textsToWrite(cleared, blockTexts(second));
    const written = withText(cleared, block(second.id, "split"), "Mine");

    // assert
    expect(whileCleared).toBe(1);
    expect(textsToWrite(written, blockTexts(second))).toBe(0);
  });

  it("counts the cleared steps text on every block", () => {
    // arrange
    const texts = withText(newTexts(), guide("steps"), "");

    // act and assert
    for (const each of texts.content.plan.blocks) {
      expect(textsToWrite(texts, blockTexts(each))).toBe(1);
    }
  });

  it("does not count the optional texts left unwritten", () => {
    // arrange
    let texts = newTexts();
    for (const key of [
      "title",
      "focus",
      "personalNote",
      "nutrition",
      "lifestyle",
    ] as const) {
      texts = withText(texts, version(key), "");
    }

    // act
    const count = textsToWrite(texts, programWideTexts(texts, 1));

    // assert
    expect(count).toBe(0);
  });

  it("counts a text of spaces and a line break as unwritten", () => {
    // arrange
    const texts = withText(newTexts(), guide("warmUp"), "  \n");

    // act
    const count = textsToWrite(texts, programWideTexts(texts, 1));

    // assert
    expect(count).toBe(1);
  });
});
