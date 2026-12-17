// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  ProgramTexts,
  ProgramTextTarget,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  standardGuideTexts,
  withText,
} from "~/bounded-contexts/programs/training-programs/domain/program/program-texts";
import { templateText } from "~/bounded-contexts/programs/training-programs/domain/program/program-templates";
import {
  documentReadingOf,
  type DocumentReading,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-reading";
import {
  ProgramDocument,
  type DocumentPart,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/program-document";
import { examplePublishedPage } from "~test-support/published-program-page";
import { viewerIsIn } from "~test-support/program-reader";

import { TextEditingProvider } from "./text-editing";

const TIME_ZONE = "Europe/Bucharest";
const DAY_ONE = "2026-12-04T12:00:00.000Z";
const TODAY = "2026-12-16T12:00:00.000Z";
const CLIENT = { firstName: "Ana" };

const PROGRAM_WIDE: DocumentPart = { kind: "program-wide" };
const FOUNDATION: DocumentPart = { kind: "block", blockId: "block-1" };
const HYPERTROPHY: DocumentPart = { kind: "block", blockId: "block-2" };

const FOCUS: ProgramTextTarget = { kind: "version", key: "focus" };
const NUTRITION: ProgramTextTarget = { kind: "version", key: "nutrition" };
const PERSONAL_NOTE: ProgramTextTarget = {
  kind: "version",
  key: "personalNote",
};
const STEPS: ProgramTextTarget = { kind: "guide", key: "steps" };

type Written = (target: ProgramTextTarget, text: string) => void;

function baseReading(versionNumber: number): DocumentReading {
  const { plan, reading } = examplePublishedPage({
    foundation: {
      introText: templateText("block.foundation", "en"),
      missedDayNote: templateText("missedDay", "en"),
    },
    hypertrophy: { introText: templateText("block.hypertrophy", "en") },
  });

  return {
    ...documentReadingOf(
      {
        plan: {
          ...plan,
          versionNumber,
          dayOne: DAY_ONE,
          publishedAt: TODAY,
          now: TODAY,
        },
        reading,
        changeNote: "",
        clientName: "Ana Pop",
        clientFirstName: CLIENT.firstName,
        appAddress: "https://evoa.example/eli-coach-platform",
      },
      TIME_ZONE,
    ),
    issue: "draft",
  };
}

/** A program as it starts: no version or note text of its own, the standard guide texts and the plan's block texts. */
function newProgramTexts(reading: DocumentReading): ProgramTexts {
  return {
    content: {
      ...reading.content,
      header: { title: "", focus: "", personalNote: "" },
      nutritionNotes: "",
      lifestyleNotes: "",
    },
    guideTexts: standardGuideTexts("en"),
    changeNote: "",
    language: "en",
  };
}

type DocumentOptions = {
  parts?: readonly DocumentPart[];
  versionNumber?: number;
  written?: (texts: ProgramTexts) => ProgramTexts;
};

function partName(part: DocumentPart): string {
  return part.kind === "block" ? part.blockId : part.kind;
}

function renderDocument({
  parts = [PROGRAM_WIDE],
  versionNumber = 1,
  written = (texts) => texts,
}: DocumentOptions = {}) {
  viewerIsIn(TIME_ZONE);
  const base = baseReading(versionNumber);
  const onWrite = vi.fn<Written>();

  function Harness() {
    const [texts, setTexts] = useState(() => written(newProgramTexts(base)));
    const reading: DocumentReading = { ...base, ...texts };

    return (
      <TextEditingProvider
        client={CLIENT}
        onWrite={(target, text) => {
          onWrite(target, text);
          setTexts((current) => withText(current, target, text));
        }}
        texts={texts}
        topLevel={parts[0].kind === "block" ? 1 : 2}
      >
        {parts.map((part) => (
          <section aria-label={partName(part)} key={partName(part)}>
            <ProgramDocument
              exerciseHrefOf={() => null}
              part={part}
              reading={reading}
            />
          </section>
        ))}
      </TextEditingProvider>
    );
  }
  render(<Harness />);

  return { user: userEvent.setup(), onWrite };
}

function part(name: string) {
  return within(screen.getByRole("region", { name }));
}

function htmlClipboard(html: string): DataTransfer {
  return {
    types: ["text/html"],
    files: [],
    items: [],
    getData: (type: string) => (type === "text/html" ? html : ""),
  } as unknown as DataTransfer;
}

async function selectAllIn(textbox: HTMLElement) {
  await act(async () => {
    document.getSelection()?.selectAllChildren(textbox);
    document.dispatchEvent(new Event("selectionchange"));
  });
}

async function caretAtEndOf(textbox: HTMLElement) {
  await act(async () => {
    const texts = document.createTreeWalker(textbox, NodeFilter.SHOW_TEXT);
    let last: Node | null = null;
    while (texts.nextNode()) last = texts.currentNode;
    const line = textbox.lastElementChild;
    if (last) document.getSelection()?.collapse(last, last.textContent?.length);
    else if (line) document.getSelection()?.collapse(line, 0);
    document.dispatchEvent(new Event("selectionchange"));
  });
}

/** jsdom has no native text insertion into an empty line, so the editor takes the typed words from the input event, as a browser without `beforeinput` sends them. */
async function typeOnEmptyLine(textbox: HTMLElement, text: string) {
  await act(async () => {
    textbox.dispatchEvent(
      new InputEvent("input", {
        data: text,
        inputType: "insertText",
        bubbles: true,
      }),
    );
  });
}

function toolsOf(name: string): (string | null)[] {
  const toolbar = screen.queryByRole("toolbar", {
    name: `Formatting for ${name}`,
  });
  if (!toolbar) return [];

  return within(toolbar)
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label"));
}

beforeEach(() => {
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  vi.stubGlobal("ClipboardEvent", class ClipboardEvent extends Event {});
  vi.stubGlobal("DragEvent", class DragEvent extends Event {});
  vi.stubGlobal(
    "ResizeObserver",
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("writing a text in place", () => {
  it("a written text reads as it prints, with its edit action", async () => {
    // arrange
    const { user } = renderDocument({ parts: [FOUNDATION] });
    const foundation = part("block-1");

    // assert
    expect(
      foundation.getByRole("heading", { level: 3, name: "Building your base" }),
    ).toBeInTheDocument();
    expect(
      foundation.queryByRole("textbox", { name: "Block intro" }),
    ).not.toBeInTheDocument();

    // act
    await user.click(
      foundation.getByRole("button", { name: "Edit Block intro" }),
    );

    // assert
    const intro = foundation.getByRole("textbox", { name: "Block intro" });
    expect(intro).toHaveFocus();
    expect(intro).toHaveTextContent(/^Building your base/);

    // act
    await user.click(
      foundation.getByRole("button", { name: "Done editing Block intro" }),
    );
    await user.click(foundation.getByText("Building your base"));

    // assert
    expect(
      foundation.getByRole("textbox", { name: "Block intro" }),
    ).toHaveFocus();
  });

  it("an unwritten text is an empty field with its hint", () => {
    // arrange, act
    renderDocument();
    const document = part("program-wide");

    // assert
    const hints: [string | RegExp, string][] = [
      ["Program title (optional)", "Ana's training program"],
      [
        "Focus until the next check-in (optional)",
        "What she concentrates on until her next check-in form",
      ],
      [
        /^A note from Eli \(optional\)$/,
        "A few words from you to open her program",
      ],
      [
        "Nutrition (optional)",
        "e.g. protein at every meal, two litres of water a day",
      ],
      [
        "Lifestyle (optional)",
        "e.g. lights out by 23:00, a 10-minute walk after lunch",
      ],
    ];
    for (const [name, hint] of hints) {
      expect(document.getByRole("textbox", { name })).toHaveAttribute(
        "aria-placeholder",
        hint,
      );
    }
    for (const guide of [
      "How to read your session",
      "No weight listed",
      "Warm-up",
      "How to progress",
      "Low-energy session",
    ]) {
      expect(
        document.queryByRole("textbox", { name: new RegExp(guide) }),
      ).not.toBeInTheDocument();
      expect(
        document.getByRole("button", { name: `Edit ${guide}` }),
      ).toBeInTheDocument();
    }
  });

  it("what changed is offered from version 2 only", () => {
    // arrange, act
    renderDocument({ versionNumber: 2 });

    // assert
    const changeNote = part("program-wide").getByRole("textbox", {
      name: "What changed and why",
    });
    expect(changeNote).toHaveAttribute(
      "aria-placeholder",
      "What you changed in this version, and why",
    );
    cleanup();

    // arrange, act
    renderDocument({ versionNumber: 1 });

    // assert
    expect(
      part("program-wide").queryByRole("textbox", {
        name: /What changed and why/,
      }),
    ).not.toBeInTheDocument();
  });

  it("opening shows the tools of the kind and puts the caret in the text", async () => {
    // arrange
    const { user } = renderDocument();
    const document = part("program-wide");

    // act
    await user.click(
      document.getByRole("textbox", {
        name: "Focus until the next check-in (optional)",
      }),
    );

    // assert
    expect(
      document.getByRole("textbox", {
        name: "Focus until the next check-in (optional)",
      }),
    ).toHaveFocus();
    expect(toolsOf("Focus until the next check-in")).toEqual([]);
    expect(
      document.getByRole("button", {
        name: "Done editing Focus until the next check-in",
      }),
    ).toBeInTheDocument();

    // act
    await user.click(
      document.getByRole("textbox", { name: "A note from Eli (optional)" }),
    );

    // assert
    expect(toolsOf("Note from Eli")).toEqual([
      "Bold",
      "Italic",
      "Bulleted list",
    ]);

    // act
    await user.click(
      document.getByRole("textbox", { name: "Nutrition (optional)" }),
    );

    // assert
    expect(toolsOf("Nutrition")).toEqual([
      "Title",
      "Bold",
      "Italic",
      "Bulleted list",
    ]);
  });

  it("formatting drops what the kind does not allow", async () => {
    // arrange
    const { user, onWrite } = renderDocument();
    await user.click(
      part("program-wide").getByRole("textbox", {
        name: "Focus until the next check-in (optional)",
      }),
    );

    // act
    await user.paste(
      htmlClipboard(
        "<h1><b>Bold heading</b></h1><ul><li>one</li><li>two</li></ul>",
      ),
    );

    // assert
    expect(onWrite).toHaveBeenLastCalledWith(FOCUS, "Bold heading one two");
  });

  it("Done, Escape and leaving the field each close it and keep the text", async () => {
    // arrange
    const { user } = renderDocument();
    const document = part("program-wide");
    const warmUp = templateText("warmUp", "en").split("\n")[1];

    for (const close of [
      () =>
        user.click(
          document.getByRole("button", { name: "Done editing Warm-up" }),
        ),
      () => user.keyboard("{Escape}"),
    ]) {
      // act
      await user.click(document.getByRole("button", { name: "Edit Warm-up" }));
      await close();

      // assert
      expect(
        document.queryByRole("textbox", { name: "Warm-up" }),
      ).not.toBeInTheDocument();
      expect(
        document.getByRole("button", { name: "Edit Warm-up" }),
      ).toHaveFocus();
      expect(document.getByText(warmUp)).toBeInTheDocument();
    }

    const nutrition = document.getByRole("heading", {
      name: "Nutrition (optional)",
    });
    for (const close of [
      () =>
        user.click(
          document.getByRole("button", { name: "Done editing Nutrition" }),
        ),
      () => user.keyboard("{Escape}"),
    ]) {
      // act
      await user.click(
        document.getByRole("textbox", { name: "Nutrition (optional)" }),
      );
      await close();

      // assert
      expect(nutrition).toHaveFocus();
      expect(
        document.queryByRole("toolbar", { name: "Formatting for Nutrition" }),
      ).not.toBeInTheDocument();
    }

    // act
    await user.click(document.getByRole("button", { name: "Edit Warm-up" }));
    await user.click(
      document.getByRole("textbox", { name: "Lifestyle (optional)" }),
    );

    // assert
    expect(
      document.queryByRole("textbox", { name: "Warm-up" }),
    ).not.toBeInTheDocument();
    expect(document.getByText(warmUp)).toBeInTheDocument();

    // act
    const field = document.getByRole("textbox", {
      name: "Nutrition (optional)",
    });
    await user.click(field);
    await caretAtEndOf(field);
    await typeOnEmptyLine(field, "Protein first");
    await user.click(
      document.getByRole("button", { name: "Done editing Nutrition" }),
    );

    // assert
    expect(document.getByText("Protein first")).toBeInTheDocument();
    expect(
      document.getByRole("button", { name: "Edit Nutrition" }),
    ).toHaveFocus();
  });

  it("one text is open at a time", async () => {
    // arrange
    const { user } = renderDocument();
    const document = part("program-wide");
    await user.click(document.getByRole("button", { name: "Edit Warm-up" }));

    // act
    await user.click(
      document.getByRole("button", { name: "Edit How to read your session" }),
    );

    // assert
    expect(
      document.queryByRole("textbox", { name: "Warm-up" }),
    ).not.toBeInTheDocument();
    expect(
      document.getByRole("button", { name: "Edit Warm-up" }),
    ).toBeInTheDocument();
    expect(
      document.getByRole("textbox", { name: "How to read your session" }),
    ).toHaveFocus();
    expect(screen.getAllByRole("toolbar")).toHaveLength(1);
  });

  it("clearing a text leaves its empty field", async () => {
    // arrange
    const { user, onWrite } = renderDocument({
      written: (texts) => withText(texts, FOCUS, "Learn the squat."),
    });
    const document = part("program-wide");
    await user.click(
      document.getByRole("button", {
        name: "Edit Focus until the next check-in",
      }),
    );
    const focus = document.getByRole("textbox", {
      name: "Focus until the next check-in",
    });
    await selectAllIn(focus);

    // act
    await user.keyboard("{Backspace}");
    await user.click(
      document.getByRole("button", {
        name: "Done editing Focus until the next check-in",
      }),
    );

    // assert
    expect(onWrite).toHaveBeenLastCalledWith(FOCUS, "");
    expect(
      document.getByRole("textbox", {
        name: "Focus until the next check-in (optional)",
      }),
    ).toBeInTheDocument();
    expect(
      document.getByText("Focus until the next check-in", { exact: false }),
    ).toHaveFocus();
    expect(
      document.queryByRole("button", {
        name: "Edit Focus until the next check-in",
      }),
    ).not.toBeInTheDocument();
  });

  it("an empty field at rest shows no controls", () => {
    // arrange, act
    renderDocument();

    // assert
    const nutrition = part("program-wide")
      .getByRole("heading", { name: "Nutrition (optional)" })
      .closest("section") as HTMLElement;
    expect(
      within(nutrition).getByRole("textbox", { name: "Nutrition (optional)" }),
    ).toBeInTheDocument();
    expect(within(nutrition).queryByRole("toolbar")).not.toBeInTheDocument();
    expect(within(nutrition).queryByRole("button")).not.toBeInTheDocument();
  });

  it("every change is written as she types", async () => {
    // arrange
    const { user, onWrite } = renderDocument();
    const document = part("program-wide");
    const field = document.getByRole("textbox", {
      name: "Nutrition (optional)",
    });
    await user.click(field);
    await caretAtEndOf(field);

    // act
    await typeOnEmptyLine(field, "Eat well");

    // assert
    expect(onWrite).toHaveBeenLastCalledWith(NUTRITION, "Eat well");

    // act
    await user.click(screen.getByRole("button", { name: "Title" }));
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("button", { name: "Bulleted list" }));
    await typeOnEmptyLine(field, "protein");

    // assert
    expect(onWrite).toHaveBeenLastCalledWith(
      NUTRITION,
      "**Eat well**\n— protein",
    );

    // act
    await user.keyboard("s daily");

    // assert
    expect(onWrite).toHaveBeenLastCalledWith(
      NUTRITION,
      "**Eat well**\n— proteins daily",
    );
    expect(document.getByRole("textbox", { name: "Nutrition" })).toHaveFocus();
  });

  it("numbered lines read as a list once closed", async () => {
    // arrange
    const { user, onWrite } = renderDocument();
    const document = part("program-wide");
    const note = document.getByRole("textbox", {
      name: "A note from Eli (optional)",
    });
    await user.click(note);
    await caretAtEndOf(note);

    // act
    await typeOnEmptyLine(note, "1. Warm up");
    await user.keyboard("{Enter}");
    await typeOnEmptyLine(note, "2. Lift");

    // assert
    expect(onWrite).toHaveBeenLastCalledWith(
      PERSONAL_NOTE,
      "1. Warm up\n2. Lift",
    );
    expect(note).toHaveTextContent("1. Warm up2. Lift");
    expect(note.querySelector("ol, ul")).toBeNull();

    // act
    await user.click(
      document.getByRole("button", { name: "Done editing Note from Eli" }),
    );

    // assert
    const printed = document.getByRole("figure").querySelectorAll("ol > li");
    expect(Array.from(printed, (item) => item.textContent)).toEqual([
      "Warm up",
      "Lift",
    ]);
  });

  it("markup is shown as typed", async () => {
    // arrange
    const markup = "<script>alert(1)</script>";
    const { user } = renderDocument({
      written: (texts) => withText(texts, FOCUS, markup),
    });
    const document = part("program-wide");

    // assert
    expect(document.getByText(markup)).toBeInTheDocument();

    // act
    await user.click(
      document.getByRole("button", {
        name: "Edit Focus until the next check-in",
      }),
    );

    // assert
    expect(
      document.getByRole("textbox", { name: "Focus until the next check-in" }),
    ).toHaveTextContent(markup);
    expect(window.document.querySelector("script")).toBeNull();
  });

  it("a shared text changes wherever it shows", async () => {
    // arrange
    const { user, onWrite } = renderDocument({
      parts: [HYPERTROPHY, FOUNDATION],
    });
    const hypertrophy = part("block-2");
    await user.click(
      hypertrophy.getByRole("button", { name: "Edit Daily steps" }),
    );
    const steps = hypertrophy.getByRole("textbox", { name: "Daily steps" });
    await selectAllIn(steps);
    await user.keyboard("{Backspace}");

    // act
    await typeOnEmptyLine(steps, "Walk after every meal.");

    // assert
    expect(onWrite).toHaveBeenLastCalledWith(
      STEPS,
      expect.stringContaining("Walk after every meal."),
    );
    expect(
      part("block-1").getByText(/Walk after every meal\./),
    ).toBeInTheDocument();
  });
});
