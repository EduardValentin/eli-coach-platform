// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CalendarDay,
  ProgramSuggestions,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { PublishRefusalList, type ListedRefusal } from "./publish-refusal-list";

function beginnerBlocks(): Block[] {
  let next = 0;

  return new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  }).initialContent({
    splitShape: "full-body",
    trainingDays: 3,
    sessionMinutes: 60,
    dailySteps: 6000,
    language: "en",
    level: "beginner",
  }).plan.blocks;
}

const BLOCKS = beginnerBlocks();
const [FOUNDATION, HYPERTROPHY, DELOAD] = BLOCKS;

afterEach(() => {
  cleanup();
});

function renderList(
  refusals: ListedRefusal[],
  options: { gender?: "female" | "male"; heading?: string } = {},
) {
  const onOpenBlock = vi.fn();
  render(
    <PublishRefusalList
      blocks={BLOCKS}
      gender={options.gender ?? "female"}
      heading={options.heading}
      onOpenBlock={onOpenBlock}
      refusals={refusals}
    />,
  );

  return { onOpenBlock, user: userEvent.setup() };
}

function refusalList(): HTMLElement {
  return screen.getByRole("list", { name: "Before you can publish" });
}

function rowTexts(): string[] {
  return within(refusalList())
    .getAllByRole("listitem")
    .map((row) => row.textContent?.replace(/\s+/g, " ").trim() ?? "");
}

describe("the refusal list", () => {
  it("lists what stands before publishing under its eyebrow, each refusal in the builder's words with the block named by type and place", () => {
    // arrange, act
    renderList([
      { code: "foundation-not-first", blockId: HYPERTROPHY.id },
      { code: "consecutive-deloads", blockId: DELOAD.id },
      { code: "sessions-without-exercises", blockId: FOUNDATION.id },
      { code: "empty-cardio-day", blockId: FOUNDATION.id },
    ]);

    // assert
    expect(
      screen.getByRole("heading", { name: "Before you can publish" }),
    ).toBeInTheDocument();
    expect(rowTexts()).toEqual([
      "Foundation must be the first block",
      "Two Deloads cannot follow each other",
      "Foundation block 1 has sessions without exercises before the next check-in form",
      "Foundation block 1 has an empty cardio day before the next check-in form Build that cardio day, or make it a session or a rest day.",
    ]);
  });

  it("makes each refusal about a block one button that opens that block", async () => {
    // arrange
    const { onOpenBlock, user } = renderList([
      { code: "starts-with-deload", blockId: DELOAD.id },
      { code: "empty-cardio-day", blockId: FOUNDATION.id },
    ]);

    // act
    await user.click(
      within(refusalList()).getByRole("button", {
        name: /^Foundation block 1 has an empty cardio day/,
      }),
    );

    // assert
    expect(within(refusalList()).getAllByRole("button")).toHaveLength(2);
    expect(onOpenBlock).toHaveBeenCalledWith(FOUNDATION.id);
  });

  it("opens the block from the keyboard too", async () => {
    // arrange
    const { onOpenBlock, user } = renderList([
      { code: "sessions-without-exercises", blockId: HYPERTROPHY.id },
    ]);

    // act
    await user.tab();
    await user.keyboard("{Enter}");

    // assert
    expect(onOpenBlock).toHaveBeenCalledWith(HYPERTROPHY.id);
  });

  it("says how to clear an empty plan, as a row that is not a control", () => {
    // arrange, act
    renderList([{ code: "no-blocks" }]);

    // assert
    expect(rowTexts()).toEqual([
      "The plan has no blocks Add a block from the overview.",
    ]);
    expect(within(refusalList()).queryByRole("button")).not.toBeInTheDocument();
  });

  it("states the start date and the ended coaching the server returned, in the top bar's words, as rows that are not controls", () => {
    // arrange, act
    renderList([
      {
        code: "start-date-not-reached",
        opensOn: CalendarDay.of(2026, 12, 13),
      },
      { code: "coaching-ended" },
    ]);

    // assert
    expect(rowTexts()).toEqual([
      "Publishing opens on 13 December",
      "Her coaching has ended, so this draft can’t be published.",
    ]);
    expect(within(refusalList()).queryByRole("button")).not.toBeInTheDocument();
  });

  it("words ended coaching with his pronoun for a man", () => {
    // arrange, act
    renderList([{ code: "coaching-ended" }], { gender: "male" });

    // assert
    expect(rowTexts()).toEqual([
      "His coaching has ended, so this draft can’t be published.",
    ]);
  });

  it("names its eyebrow and its list after the heading it is given", () => {
    // arrange, act
    renderList([{ code: "no-blocks" }], { heading: "Problems in the draft" });

    // assert
    expect(
      screen.getByRole("heading", { name: "Problems in the draft" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: "Problems in the draft" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Before you can publish" }),
    ).not.toBeInTheDocument();
  });
});
