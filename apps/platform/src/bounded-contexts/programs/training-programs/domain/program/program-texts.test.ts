import { describe, expect, it } from "vitest";

import type { Block, ProgramContent } from "./program-content";
import { ProgramSuggestions } from "./program-suggestions";
import { templateText } from "./program-templates";
import { SplitTemplate } from "./split-template";
import {
  GUIDE_TEXT_KEYS,
  blockTexts,
  guideText,
  hasChangeNote,
  hasCoolDown,
  isChangedFromStandard,
  isOptionalText,
  isWritten,
  programWideTexts,
  standardGuideTexts,
  standardTextOf,
  textKindOf,
  textOf,
  textsInLanguage,
  textsToWrite,
  withStandardText,
  withText,
  type BlockTextKey,
  type GuideTextKey,
  type GuideTexts,
  type ProgramTextTarget,
  type ProgramTexts,
  type TextKind,
  type VersionTextKey,
} from "./program-texts";

const SETUP = {
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  language: "en",
  dailySteps: 6000,
  splitShape: "full-body",
} as const;

function suggestions(): ProgramSuggestions {
  let next = 0;

  return new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  });
}

function suggestedContent(): ProgramContent {
  return suggestions().initialContent(SETUP);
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

function everyTarget(texts: ProgramTexts): ProgramTextTarget[] {
  return [
    ...programWideTexts(texts, 2),
    ...texts.content.plan.blocks.flatMap((each) => blockTexts(each)),
  ];
}

function withBlocks(texts: ProgramTexts, blocks: Block[]): ProgramTexts {
  return { ...texts, content: { ...texts.content, plan: { blocks } } };
}

function withFirstBlock(
  texts: ProgramTexts,
  change: Partial<Block>,
): ProgramTexts {
  const [first, ...others] = texts.content.plan.blocks;

  return withBlocks(texts, [{ ...first, ...change }, ...others]);
}

describe("standardTextOf", () => {
  it.each([
    "title",
    "focus",
    "personalNote",
    "changeNote",
    "nutrition",
    "lifestyle",
  ] as const)("is nothing for the version's %s", (key) => {
    // arrange
    const texts = newTexts();

    // act
    const standard = standardTextOf(texts, version(key));

    // assert
    expect(standard).toBeNull();
  });

  it("is nothing for a block's note and for a block the content lacks", () => {
    // arrange
    const texts = newTexts();
    const first = texts.content.plan.blocks[0];

    // act
    const note = standardTextOf(texts, block(first.id, "note"));
    const missing = standardTextOf(texts, block("no-such-block", "intro"));

    // assert
    expect(note).toBeNull();
    expect(missing).toBeNull();
  });

  it.each(GUIDE_TEXT_KEYS)("is the template of the %s guide text", (key) => {
    // arrange
    const texts = newTexts();

    // act
    const standard = standardTextOf(texts, guide(key));

    // assert
    expect(standard).toBe(templateText(key, "en"));
  });

  it("is the intro of the block's type, the missed-day template and the split text for its training days", () => {
    // arrange
    const texts = newTexts();
    const first = texts.content.plan.blocks[0];

    // act
    const intro = standardTextOf(texts, block(first.id, "intro"));
    const missedDay = standardTextOf(texts, block(first.id, "missedDay"));
    const split = standardTextOf(texts, block(first.id, "split"));

    // assert
    expect(intro).toBe(templateText("block.foundation", "en"));
    expect(missedDay).toBe(templateText("missedDay", "en"));
    expect(split).toBe(SplitTemplate.of("full-body").text(3, "en"));
  });

  it("follows the block as it is now", () => {
    // arrange
    const texts = newTexts();
    const first = texts.content.plan.blocks[0];
    const strength = withFirstBlock(texts, { type: "strength" });
    const twoDays = withFirstBlock(texts, { trainingDays: 2 });
    const upperLower = withFirstBlock(texts, {
      trainingDays: 4,
      split: { ...first.split, shape: "upper-lower" },
    });

    // act
    const intro = standardTextOf(strength, block(first.id, "intro"));
    const twoDaySplit = standardTextOf(twoDays, block(first.id, "split"));
    const upperLowerSplit = standardTextOf(
      upperLower,
      block(first.id, "split"),
    );

    // assert
    expect(intro).toBe(templateText("block.strength", "en"));
    expect(twoDaySplit).toBe(SplitTemplate.of("full-body").text(2, "en"));
    expect(upperLowerSplit).toBe(SplitTemplate.of("upper-lower").text(4, "en"));
  });

  it("is the Romanian text in a Romanian program", () => {
    // arrange
    const texts: ProgramTexts = { ...newTexts(), language: "ro" };

    // act
    const standard = standardTextOf(texts, guide("warmUp"));

    // assert
    expect(standard).toBe(templateText("warmUp", "ro"));
  });
});

describe("isChangedFromStandard", () => {
  it("finds nothing changed in a new program", () => {
    // arrange
    const texts = newTexts();

    // act
    const changed = everyTarget(texts).filter((target) =>
      isChangedFromStandard(texts, target),
    );

    // assert
    expect(changed).toEqual([]);
  });

  it("finds nothing changed in a new Romanian program", () => {
    // arrange
    const romanian: ProgramTexts = {
      content: suggestions().initialContent({ ...SETUP, language: "ro" }),
      guideTexts: standardGuideTexts("ro"),
      changeNote: "",
      language: "ro",
    };

    // act
    const changed = everyTarget(romanian).filter((target) =>
      isChangedFromStandard(romanian, target),
    );

    // assert
    expect(changed).toEqual([]);
  });

  it("finds nothing changed in a draft stored without guide texts", () => {
    // arrange
    const stored: ProgramTexts = { ...newTexts(), guideTexts: {} };

    // act
    const changed = GUIDE_TEXT_KEYS.filter((key) =>
      isChangedFromStandard(stored, guide(key)),
    );

    // assert
    expect(changed).toEqual([]);
  });

  it("finds nothing changed in a block or a deload added to an untouched plan", () => {
    // arrange
    const texts = newTexts();
    const { blocks } = texts.content.plan;
    const adding = suggestions();
    const added = adding.newBlock("hypertrophy", 4, {
      setup: SETUP,
      previous: blocks.at(-1),
    });
    const deload = adding.newBlock("deload", 1, {
      setup: SETUP,
      previous: added,
    });
    const grown = withBlocks(texts, [...blocks, added, deload]);

    // act
    const changed = [...blockTexts(added), ...blockTexts(deload)].filter(
      (target) => isChangedFromStandard(grown, target),
    );

    // assert
    expect(changed).toEqual([]);
  });

  it("is true once she edits a text and false again when it is exactly the standard", () => {
    // arrange
    const edited = withText(
      newTexts(),
      guide("warmUp"),
      "Ten minutes on the bike.",
    );
    const typedBack = withText(
      edited,
      guide("warmUp"),
      templateText("warmUp", "en"),
    );

    // act
    const whileEdited = isChangedFromStandard(edited, guide("warmUp"));
    const afterTypingBack = isChangedFromStandard(typedBack, guide("warmUp"));

    // assert
    expect(whileEdited).toBe(true);
    expect(afterTypingBack).toBe(false);
  });

  it("counts a trailing space as a change", () => {
    // arrange
    const texts = withText(
      newTexts(),
      guide("warmUp"),
      `${templateText("warmUp", "en")} `,
    );

    // act
    const changed = isChangedFromStandard(texts, guide("warmUp"));

    // assert
    expect(changed).toBe(true);
  });

  it("is true for an emptied text that has a standard and false for any text that has none", () => {
    // arrange
    const texts = newTexts();
    const first = texts.content.plan.blocks[0];
    const emptied = withText(texts, block(first.id, "split"), "");
    const focus = withText(texts, version("focus"), "Learn the squat.");
    const note = withText(texts, block(first.id, "note"), "Go easy.");

    // act and assert
    expect(isChangedFromStandard(emptied, block(first.id, "split"))).toBe(true);
    expect(isChangedFromStandard(texts, version("focus"))).toBe(false);
    expect(isChangedFromStandard(focus, version("focus"))).toBe(false);
    expect(isChangedFromStandard(note, block(first.id, "note"))).toBe(false);
  });

  it("is true for the intro after the block's type changes and for the split text after its training days change", () => {
    // arrange
    const texts = newTexts();
    const first = texts.content.plan.blocks[0];
    const strength = withFirstBlock(texts, { type: "strength" });
    const twoDays = withFirstBlock(texts, { trainingDays: 2 });

    // act and assert
    expect(isChangedFromStandard(strength, block(first.id, "intro"))).toBe(
      true,
    );
    expect(isChangedFromStandard(strength, block(first.id, "missedDay"))).toBe(
      false,
    );
    expect(isChangedFromStandard(twoDays, block(first.id, "split"))).toBe(true);
  });

  it("is true from the start for the split text a new block copies from an edited one", () => {
    // arrange
    const texts = newTexts();
    const { blocks } = texts.content.plan;
    const last = blocks.at(-1) as Block;
    const previous: Block = {
      ...last,
      split: { ...last.split, text: "My own split." },
    };
    const added = suggestions().newBlock("hypertrophy", 4, {
      setup: SETUP,
      previous,
    });
    const grown = withBlocks(texts, [...blocks.slice(0, -1), previous, added]);

    // act
    const split = isChangedFromStandard(grown, block(added.id, "split"));
    const intro = isChangedFromStandard(grown, block(added.id, "intro"));

    // assert
    expect(split).toBe(true);
    expect(intro).toBe(false);
  });
});

describe("withStandardText", () => {
  it("writes the standard of a guide text under its key", () => {
    // arrange
    const walked = withText(
      { ...newTexts(), guideTexts: {} },
      guide("steps"),
      "Walk.",
    );

    // act
    const reset = withStandardText(walked, guide("steps"));

    // assert
    expect(reset.guideTexts).toEqual({ steps: templateText("steps", "en") });
  });

  it.each(["intro", "split", "missedDay"] as const)(
    "puts a block's %s back to its standard",
    (key) => {
      // arrange
      const texts = newTexts();
      const target = block(texts.content.plan.blocks[0].id, key);
      const edited = withText(texts, target, "Her own words.");

      // act
      const reset = withStandardText(edited, target);

      // assert
      expect(textOf(reset, target)).toBe(standardTextOf(texts, target));
      expect(isChangedFromStandard(reset, target)).toBe(false);
      expect(reset.content.plan.blocks[1]).toBe(texts.content.plan.blocks[1]);
    },
  );

  it("gives the intro of the block's new type", () => {
    // arrange
    const strength = withFirstBlock(newTexts(), { type: "strength" });
    const intro = block(strength.content.plan.blocks[0].id, "intro");

    // act
    const reset = withStandardText(strength, intro);

    // assert
    expect(textOf(reset, intro)).toBe(templateText("block.strength", "en"));
  });

  it("fills an emptied text again", () => {
    // arrange
    const texts = newTexts();
    const first = texts.content.plan.blocks[0];
    const emptied = withText(texts, block(first.id, "split"), "");

    // act
    const reset = withStandardText(emptied, block(first.id, "split"));

    // assert
    expect(textsToWrite(reset, blockTexts(first))).toBe(0);
  });

  it("returns the texts it was given for a target with no standard", () => {
    // arrange
    const texts = newTexts();
    const first = texts.content.plan.blocks[0];
    const written = withText(texts, version("focus"), "Learn the squat.");

    // act and assert
    expect(withStandardText(written, version("focus"))).toBe(written);
    expect(withStandardText(texts, block(first.id, "note"))).toBe(texts);
    expect(withStandardText(texts, block("no-such-block", "intro"))).toBe(
      texts,
    );
  });

  it("does not change the texts it was given", () => {
    // arrange
    const edited = withText(
      newTexts(),
      guide("warmUp"),
      "Ten minutes on the bike.",
    );
    const before = structuredClone(edited);

    // act
    withStandardText(edited, guide("warmUp"));

    // assert
    expect(edited).toEqual(before);
  });
});

describe("textsInLanguage", () => {
  it("turns every text of an untouched program to the new language's standards, none of them changed", () => {
    // arrange
    const texts = newTexts();

    // act
    const switched = textsInLanguage(texts, "ro");

    // assert
    expect(switched.language).toBe("ro");
    expect(switched.guideTexts).toEqual(standardGuideTexts("ro"));
    for (const each of switched.content.plan.blocks) {
      expect(each.introText).toBe(templateText(`block.${each.type}`, "ro"));
      expect(each.missedDayNote).toBe(templateText("missedDay", "ro"));
      expect(each.split.text).toBe(
        SplitTemplate.of(each.split.shape).text(each.trainingDays, "ro"),
      );
    }
    expect(
      everyTarget(switched).filter((target) =>
        isChangedFromStandard(switched, target),
      ),
    ).toEqual([]);
  });

  it("gives the first language's texts back when she switches back", () => {
    // arrange
    const texts = newTexts();

    // act
    const back = textsInLanguage(textsInLanguage(texts, "ro"), "en");

    // assert
    expect(back).toEqual(texts);
  });

  it("returns the texts it was given for the language they are in", () => {
    // arrange
    const texts = newTexts();

    // act
    const same = textsInLanguage(texts, "en");

    // assert
    expect(same).toBe(texts);
  });

  it("keeps a text she rewrote, which then reads as changed and resets to the new language", () => {
    // arrange
    const first = newTexts().content.plan.blocks[0];
    const arranged = withText(
      withText(newTexts(), guide("warmUp"), "Ten minutes on the bike."),
      block(first.id, "intro"),
      "**Mine**\nMy own intro.",
    );

    // act
    const switched = textsInLanguage(arranged, "ro");

    // assert
    expect(textOf(switched, guide("warmUp"))).toBe("Ten minutes on the bike.");
    expect(textOf(switched, block(first.id, "intro"))).toBe(
      "**Mine**\nMy own intro.",
    );
    expect(isChangedFromStandard(switched, guide("warmUp"))).toBe(true);
    expect(isChangedFromStandard(switched, block(first.id, "intro"))).toBe(
      true,
    );
    expect(
      textOf(withStandardText(switched, guide("warmUp")), guide("warmUp")),
    ).toBe(templateText("warmUp", "ro"));
    expect(textOf(switched, guide("steps"))).toBe(templateText("steps", "ro"));
  });

  it("keeps an emptied text empty", () => {
    // arrange
    const arranged = withText(newTexts(), guide("warmUp"), "");

    // act
    const switched = textsInLanguage(arranged, "ro");

    // assert
    expect(textOf(switched, guide("warmUp"))).toBe("");
    expect(textsToWrite(switched, [guide("warmUp")])).toBe(1);
  });

  it("keeps texts that hold an earlier wording", () => {
    // arrange
    const base = newTexts();
    const arranged: ProgramTexts = {
      ...base,
      guideTexts: Object.fromEntries(
        GUIDE_TEXT_KEYS.map((key) => [key, `Earlier wording of ${key}.`]),
      ),
      content: {
        ...base.content,
        plan: {
          blocks: base.content.plan.blocks.map((each) => ({
            ...each,
            introText: "Earlier wording.",
            missedDayNote: "Earlier wording.",
            split: { ...each.split, text: "Earlier wording." },
          })),
        },
      },
    };

    // act
    const switched = textsInLanguage(arranged, "ro");

    // assert
    expect(switched.guideTexts).toEqual(arranged.guideTexts);
    expect(switched.content).toEqual(arranged.content);
    expect(switched.language).toBe("ro");
  });

  it("keeps an intro left from another block type and a split text left from other training days", () => {
    // arrange
    const arranged = withFirstBlock(newTexts(), {
      type: "strength",
      trainingDays: 2,
    });

    // act
    const switched = textsInLanguage(arranged, "ro");

    // assert
    const [before] = arranged.content.plan.blocks;
    const [after] = switched.content.plan.blocks;
    expect(after.introText).toBe(before.introText);
    expect(after.split.text).toBe(before.split.text);
    expect(after.missedDayNote).toBe(templateText("missedDay", "ro"));
  });

  it("leaves an unstored guide text unstored", () => {
    // arrange
    const arranged: ProgramTexts = { ...newTexts(), guideTexts: {} };

    // act
    const switched = textsInLanguage(arranged, "ro");

    // assert
    expect(switched.guideTexts).toEqual({});
    expect(guideText(switched, "warmUp")).toBe(templateText("warmUp", "ro"));
  });

  it("switches only the guide texts the draft stores", () => {
    // arrange
    const arranged: ProgramTexts = {
      ...newTexts(),
      guideTexts: { warmUp: templateText("warmUp", "en"), steps: "Mine." },
    };

    // act
    const switched = textsInLanguage(arranged, "ro");

    // assert
    expect(switched.guideTexts).toEqual({
      warmUp: templateText("warmUp", "ro"),
      steps: "Mine.",
    });
  });

  it("leaves the version texts, a block's note and the change note as they are", () => {
    // arrange
    const first = newTexts().content.plan.blocks[0];
    const written: [ProgramTextTarget, string][] = [
      [version("focus"), "Learn the squat."],
      [version("personalNote"), "A note for you."],
      [version("nutrition"), "**Eat**\nWell."],
      [block(first.id, "note"), "A block note."],
      [version("changeNote"), "What changed."],
    ];
    const arranged = written.reduce(
      (texts, [target, text]) => withText(texts, target, text),
      newTexts(),
    );

    // act
    const switched = textsInLanguage(arranged, "ro");

    // assert
    for (const [target, text] of written) {
      expect(textOf(switched, target)).toBe(text);
    }
  });

  it("does not change the texts it was given", () => {
    // arrange
    const texts = newTexts();
    const before = structuredClone(texts);

    // act
    textsInLanguage(texts, "ro");

    // assert
    expect(texts).toEqual(before);
  });
});
