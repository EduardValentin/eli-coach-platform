import {
  BLOCK_TYPE_LABELS,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { EditorMode } from "./editor-mode";

export type EditorSection =
  | { kind: "plan" }
  | { kind: "block"; blockId: string }
  | { kind: "daily-targets" }
  | { kind: "meal-plan" };

const BLOCK_HASH_PREFIX = "#block-";
const PLAN_HASH = "#plan";
const DAILY_TARGETS_HASH = "#daily-targets";
const MEAL_PLAN_HASH = "#meal-plan";

export const OVERVIEW: EditorSection = { kind: "plan" };
export const DAILY_TARGETS: EditorSection = { kind: "daily-targets" };
export const MEAL_PLAN: EditorSection = { kind: "meal-plan" };

export function sectionHash(section: EditorSection): string {
  switch (section.kind) {
    case "plan":
      return PLAN_HASH;
    case "block":
      return `${BLOCK_HASH_PREFIX}${section.blockId}`;
    case "daily-targets":
      return DAILY_TARGETS_HASH;
    case "meal-plan":
      return MEAL_PLAN_HASH;
  }
}

export function sectionAnchorId(section: EditorSection): string {
  return sectionHash(section).slice(1);
}

/** The section the address names, or null when it names none and the builder opens where it opens by default. */
export function sectionFromHash(
  hash: string,
  blocks: readonly Block[],
): EditorSection | null {
  if (hash === PLAN_HASH) return OVERVIEW;
  if (hash === DAILY_TARGETS_HASH) return DAILY_TARGETS;
  if (hash === MEAL_PLAN_HASH) return MEAL_PLAN;
  if (!hash.startsWith(BLOCK_HASH_PREFIX)) return null;
  const blockId = hash.slice(BLOCK_HASH_PREFIX.length);

  return blocks.some((block) => block.id === blockId)
    ? { kind: "block", blockId }
    : null;
}

/** The nutrition sections hold no texts, so among the texts they read as the overview, where the nutrition notes are. */
export function sectionInMode(
  section: EditorSection,
  mode: EditorMode,
): EditorSection {
  return mode === "texts" && section.kind !== "block" ? OVERVIEW : section;
}

export function isSameSection(a: EditorSection, b: EditorSection): boolean {
  if (a.kind === "block" && b.kind === "block") return a.blockId === b.blockId;

  return a.kind === b.kind;
}

export function sectionTitle(
  section: EditorSection,
  blocks: readonly Block[],
): string {
  if (section.kind === "plan") return "Overview";
  if (section.kind !== "block") return "Nutrition";
  const index = blocks.findIndex((block) => block.id === section.blockId);

  return `Block ${index + 1} · ${BLOCK_TYPE_LABELS[blocks[index].type]}`;
}
