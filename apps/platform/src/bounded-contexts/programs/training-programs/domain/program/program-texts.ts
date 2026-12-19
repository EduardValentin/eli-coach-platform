import type { Block, ProgramContent } from "./program-content";
import { templateText } from "./program-templates";
import { SplitTemplate } from "./split-template";
import type { ProgramLanguage } from "./vocabulary";

export const GUIDE_TEXT_KEYS = [
  "legend",
  "noWeight",
  "warmUp",
  "progression",
  "coolDown",
  "lowEnergy",
  "calibration",
  "steps",
] as const;

export type GuideTextKey = (typeof GUIDE_TEXT_KEYS)[number];
export type GuideTexts = Partial<Record<GuideTextKey, string>>;
export type VersionTextKey =
  "title" | "focus" | "personalNote" | "changeNote" | "nutrition" | "lifestyle";
export type BlockTextKey = "intro" | "note" | "split" | "missedDay";

export type ProgramTextTarget =
  | { kind: "version"; key: VersionTextKey }
  | { kind: "guide"; key: GuideTextKey }
  | { kind: "block"; blockId: string; key: BlockTextKey };

export type TextKind = "plain" | "paragraphs" | "titled";

export type ProgramTexts = {
  content: ProgramContent;
  guideTexts: GuideTexts;
  changeNote: string;
  language: ProgramLanguage;
};

type Placement<Subject> = {
  kind: TextKind;
  optional: boolean;
  read: (subject: Subject) => string;
  write: (subject: Subject, text: string) => Subject;
};

type BlockPlacement = Placement<Block> & {
  standard: (block: Block, language: ProgramLanguage) => string | null;
};

function headerPlacement(
  key: keyof ProgramContent["header"],
  kind: TextKind,
): Placement<ProgramTexts> {
  return {
    kind,
    optional: true,
    read: ({ content }) => content.header[key],
    write: (texts, text) => ({
      ...texts,
      content: {
        ...texts.content,
        header: { ...texts.content.header, [key]: text },
      },
    }),
  };
}

function contentPlacement(
  key: "nutritionNotes" | "lifestyleNotes",
): Placement<ProgramTexts> {
  return {
    kind: "titled",
    optional: true,
    read: ({ content }) => content[key],
    write: (texts, text) => ({
      ...texts,
      content: { ...texts.content, [key]: text },
    }),
  };
}

const VERSION_PLACEMENTS: Record<VersionTextKey, Placement<ProgramTexts>> = {
  title: headerPlacement("title", "plain"),
  focus: headerPlacement("focus", "plain"),
  personalNote: headerPlacement("personalNote", "paragraphs"),
  changeNote: {
    kind: "paragraphs",
    optional: false,
    read: ({ changeNote }) => changeNote,
    write: (texts, changeNote) => ({ ...texts, changeNote }),
  },
  nutrition: contentPlacement("nutritionNotes"),
  lifestyle: contentPlacement("lifestyleNotes"),
};

const BLOCK_PLACEMENTS: Record<BlockTextKey, BlockPlacement> = {
  intro: {
    kind: "titled",
    optional: false,
    read: (block) => block.introText,
    write: (block, introText) => ({ ...block, introText }),
    standard: (block, language) =>
      templateText(`block.${block.type}`, language),
  },
  note: {
    kind: "paragraphs",
    optional: true,
    read: (block) => block.clientNote,
    write: (block, clientNote) => ({ ...block, clientNote }),
    standard: () => null,
  },
  split: {
    kind: "titled",
    optional: false,
    read: (block) => block.split.text,
    write: (block, text) => ({ ...block, split: { ...block.split, text } }),
    standard: (block, language) =>
      SplitTemplate.of(block.split.shape).text(block.trainingDays, language),
  },
  missedDay: {
    kind: "paragraphs",
    optional: false,
    read: (block) => block.missedDayNote,
    write: (block, missedDayNote) => ({ ...block, missedDayNote }),
    standard: (_block, language) => templateText("missedDay", language),
  },
};

const BLOCK_TEXT_KEYS = Object.keys(BLOCK_PLACEMENTS) as BlockTextKey[];

const GUIDE_KINDS: Record<GuideTextKey, TextKind> = {
  legend: "titled",
  noWeight: "plain",
  warmUp: "titled",
  progression: "paragraphs",
  coolDown: "paragraphs",
  lowEnergy: "titled",
  calibration: "paragraphs",
  steps: "titled",
};

export function isWritten(text: string): boolean {
  return text.trim() !== "";
}

export function standardGuideTexts(
  language: ProgramLanguage,
): Record<GuideTextKey, string> {
  return Object.fromEntries(
    GUIDE_TEXT_KEYS.map((key) => [key, templateText(key, language)]),
  ) as Record<GuideTextKey, string>;
}

export function guideText(
  texts: Pick<ProgramTexts, "guideTexts" | "language">,
  key: GuideTextKey,
): string {
  return texts.guideTexts[key] ?? templateText(key, texts.language);
}

export function hasCoolDown(content: ProgramContent): boolean {
  return content.plan.blocks.some((block) =>
    block.sessions.some((session) => session.coolDown.enabled),
  );
}

export function hasChangeNote(versionNumber: number): boolean {
  return versionNumber > 1;
}

export function textKindOf(target: ProgramTextTarget): TextKind {
  if (target.kind === "guide") return GUIDE_KINDS[target.key];
  if (target.kind === "version") return VERSION_PLACEMENTS[target.key].kind;

  return BLOCK_PLACEMENTS[target.key].kind;
}

export function isOptionalText(target: ProgramTextTarget): boolean {
  if (target.kind === "guide") return false;
  if (target.kind === "version") return VERSION_PLACEMENTS[target.key].optional;

  return BLOCK_PLACEMENTS[target.key].optional;
}

function versionTarget(key: VersionTextKey): ProgramTextTarget {
  return { kind: "version", key };
}

function guideTarget(key: GuideTextKey): ProgramTextTarget {
  return { kind: "guide", key };
}

export function programWideTexts(
  texts: ProgramTexts,
  versionNumber: number,
): ProgramTextTarget[] {
  return [
    versionTarget("title"),
    versionTarget("focus"),
    versionTarget("personalNote"),
    ...(hasChangeNote(versionNumber) ? [versionTarget("changeNote")] : []),
    guideTarget("legend"),
    guideTarget("noWeight"),
    guideTarget("warmUp"),
    guideTarget("progression"),
    ...(hasCoolDown(texts.content) ? [guideTarget("coolDown")] : []),
    guideTarget("lowEnergy"),
    versionTarget("nutrition"),
    versionTarget("lifestyle"),
  ];
}

export function blockTexts(block: Block): ProgramTextTarget[] {
  const own = (key: BlockTextKey): ProgramTextTarget => ({
    kind: "block",
    blockId: block.id,
    key,
  });

  return [
    own("intro"),
    own("note"),
    ...(block.calibrationWeek ? [guideTarget("calibration")] : []),
    own("split"),
    own("missedDay"),
    guideTarget("steps"),
  ];
}

function blockOf(texts: ProgramTexts, blockId: string): Block | undefined {
  return texts.content.plan.blocks.find(
    (candidate) => candidate.id === blockId,
  );
}

export function textOf(texts: ProgramTexts, target: ProgramTextTarget): string {
  if (target.kind === "version") {
    return VERSION_PLACEMENTS[target.key].read(texts);
  }
  if (target.kind === "guide") return guideText(texts, target.key);
  const block = blockOf(texts, target.blockId);

  return block ? BLOCK_PLACEMENTS[target.key].read(block) : "";
}

export function standardTextOf(
  texts: ProgramTexts,
  target: ProgramTextTarget,
): string | null {
  if (target.kind === "version") return null;
  if (target.kind === "guide") return templateText(target.key, texts.language);
  const block = blockOf(texts, target.blockId);

  return block
    ? BLOCK_PLACEMENTS[target.key].standard(block, texts.language)
    : null;
}

export function isChangedFromStandard(
  texts: ProgramTexts,
  target: ProgramTextTarget,
): boolean {
  const standard = standardTextOf(texts, target);

  return standard !== null && textOf(texts, target) !== standard;
}

/** A text still on its English standard is English, whatever the program's language. */
export function isOnEnglishStandard(
  texts: ProgramTexts,
  target: ProgramTextTarget,
): boolean {
  return (
    textOf(texts, target) ===
    standardTextOf({ ...texts, language: "en" }, target)
  );
}

export function withText<T extends ProgramTexts>(
  texts: T,
  target: ProgramTextTarget,
  text: string,
): T {
  if (target.kind === "version") {
    return VERSION_PLACEMENTS[target.key].write(texts, text) as T;
  }
  if (target.kind === "guide") {
    return {
      ...texts,
      guideTexts: { ...texts.guideTexts, [target.key]: text },
    };
  }
  const { blocks } = texts.content.plan;
  if (!blocks.some((block) => block.id === target.blockId)) return texts;

  return {
    ...texts,
    content: {
      ...texts.content,
      plan: {
        blocks: blocks.map((block) =>
          block.id === target.blockId
            ? BLOCK_PLACEMENTS[target.key].write(block, text)
            : block,
        ),
      },
    },
  };
}

export function textsToWrite(
  texts: ProgramTexts,
  targets: readonly ProgramTextTarget[],
): number {
  return targets.filter(
    (target) => !isOptionalText(target) && !isWritten(textOf(texts, target)),
  ).length;
}

export function withStandardText<T extends ProgramTexts>(
  texts: T,
  target: ProgramTextTarget,
): T {
  const standard = standardTextOf(texts, target);

  return standard === null ? texts : withText(texts, target, standard);
}

function untouchedTargets(texts: ProgramTexts): ProgramTextTarget[] {
  const stored = GUIDE_TEXT_KEYS.filter(
    (key) => texts.guideTexts[key] !== undefined,
  ).map(guideTarget);
  const inBlocks = texts.content.plan.blocks.flatMap(
    (block): ProgramTextTarget[] =>
      BLOCK_TEXT_KEYS.map((key) => ({
        kind: "block",
        blockId: block.id,
        key,
      })),
  );

  return [...stored, ...inBlocks].filter(
    (target) => !isChangedFromStandard(texts, target),
  );
}

export function textsInLanguage<T extends ProgramTexts>(
  texts: T,
  language: ProgramLanguage,
): T {
  if (language === texts.language) return texts;

  return untouchedTargets(texts).reduce(
    (switched, target) => withStandardText(switched, target),
    { ...texts, language },
  );
}
