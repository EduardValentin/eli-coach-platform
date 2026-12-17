// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  $createListItemNode,
  $createListNode,
  $isListNode,
} from "@lexical/list";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  getNearestEditorFromDOMNode,
  PASTE_COMMAND,
  type ElementNode,
  type LexicalNode,
} from "lexical";
import { createRef, useState, type ReactNode, type RefObject } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Button } from "../primitives";
import {
  RichTextEditor,
  type RichTextEditorHandle,
  type RichTextFormat,
  type RichTextTheme,
  type RichTextTool,
} from "./rich-text-editor";

const THEME: RichTextTheme = {
  root: "",
  heading: "printed-title",
  list: "printed-list",
  bold: "printed-bold",
  italic: "",
};
const ALL_TOOLS: readonly RichTextTool[] = [
  "heading",
  "bold",
  "italic",
  "list",
];

const LINES_FORMAT: RichTextFormat = {
  read: (text) => {
    const root = $getRoot();
    root.clear();
    for (const line of text.split("\n")) {
      root.append($createParagraphNode().append($createTextNode(line)));
    }
  },
  write: () =>
    $getRoot()
      .getChildren()
      .map((line: LexicalNode) => line.getTextContent())
      .join("\n"),
};

const LIST_ITEM_MARK = "- ";

const LIST_LINES_FORMAT: RichTextFormat = {
  read: (text) => {
    const root = $getRoot();
    root.clear();
    const list = $createListNode("bullet");
    for (const line of text.split("\n")) {
      if (line.startsWith(LIST_ITEM_MARK))
        list.append(
          $createListItemNode().append(
            $createTextNode(line.slice(LIST_ITEM_MARK.length)),
          ),
        );
      else root.append($createParagraphNode().append($createTextNode(line)));
    }
    root.append(list);
  },
  write: () =>
    $getRoot()
      .getChildren()
      .flatMap((line: LexicalNode) =>
        $isListNode(line)
          ? line
              .getChildren()
              .map((item) => `${LIST_ITEM_MARK}${item.getTextContent()}`)
          : [line.getTextContent()],
      )
      .join("\n"),
};

const BOLD_LEAD_FORMAT: RichTextFormat = {
  read: (text) => {
    const [lead, rest] = text.split("|");
    const root = $getRoot();
    root.clear();
    root.append(
      $createParagraphNode().append(
        $createTextNode(lead).toggleFormat("bold"),
        $createTextNode(rest),
      ),
    );
  },
  write: () => {
    const [lead, ...rest] = $getRoot().getAllTextNodes();
    return `${lead.getTextContent()}|${rest.map((text) => text.getTextContent()).join("")}`;
  },
};

type EditorOptions = {
  value: string;
  label?: string;
  format?: RichTextFormat;
  tools?: readonly RichTextTool[];
  lines?: "one" | "many";
  controls?: "shown" | "hidden";
  actions?: ReactNode;
  leadSeparator?: string;
  onEscape?: () => void;
};

function renderEditor(options: EditorOptions) {
  const handle = createRef<RichTextEditorHandle>();
  const saved: string[] = [];
  const onEscape = options.onEscape ?? vi.fn();
  function Harness() {
    const [value, setValue] = useState(options.value);
    return (
      <>
        <button type="button">Before</button>
        <RichTextEditor
          actions={options.actions}
          controls={options.controls}
          format={options.format ?? LINES_FORMAT}
          label={options.label ?? "Split text"}
          leadSeparator={options.leadSeparator}
          lines={options.lines}
          onChange={(text) => {
            saved.push(text);
            setValue(text);
          }}
          onEscape={onEscape}
          placeholder="How her week is split"
          ref={handle}
          theme={THEME}
          tools={options.tools ?? ALL_TOOLS}
          value={value}
        />
      </>
    );
  }
  render(<Harness />);
  return { user: userEvent.setup(), handle, saved, onEscape };
}

async function focusAtEnd(handle: RefObject<RichTextEditorHandle | null>) {
  await act(async () => handle.current?.focus());
}

async function placeCaret(text: string, offset: number) {
  await act(async () => {
    document
      .getSelection()
      ?.collapse(screen.getByText(text).firstChild, offset);
    document.dispatchEvent(new Event("selectionchange"));
  });
}

async function selectText(text: string) {
  await act(async () => {
    const node = screen.getByText(text).firstChild;
    if (node)
      document.getSelection()?.setBaseAndExtent(node, 0, node, text.length);
    document.dispatchEvent(new Event("selectionchange"));
  });
}

function htmlClipboard(html: string): DataTransfer {
  return {
    types: ["text/html"],
    files: [],
    items: [],
    getData: (type: string) => (type === "text/html" ? html : ""),
  } as unknown as DataTransfer;
}

function lexicalClipboard(nodes: readonly object[]): DataTransfer {
  const payload = JSON.stringify({ namespace: "rich-text", nodes });
  const types = ["application/x-lexical-editor", "text/plain"];
  return {
    types,
    files: [],
    items: [],
    getData: (type: string) => {
      if (type === "application/x-lexical-editor") return payload;
      return type === "text/plain" ? "Red words" : "";
    },
  } as unknown as DataTransfer;
}

function plainTransfer(text: string): DataTransfer {
  return {
    types: ["text/plain"],
    files: [],
    items: [],
    getData: (type: string) => (type === "text/plain" ? text : ""),
  } as unknown as DataTransfer;
}

function fileTransfer(text: string): DataTransfer {
  const file = new File([text], "dragged.txt", { type: "text/plain" });
  const types = text ? ["Files", "text/plain"] : ["Files"];
  return {
    types,
    files: [file],
    items: [],
    getData: (type: string) => (type === "text/plain" ? text : ""),
  } as unknown as DataTransfer;
}

/** jsdom has no caret lookup at a point, so a drop point is given as the place the browser would report. */
function dropPointAt(node: Node, offset: number) {
  const range = document.createRange();
  range.setStart(node, offset);
  Object.defineProperty(document, "caretRangeFromPoint", {
    configurable: true,
    value: () => range,
  });
}

function lineFormatsOf(box: HTMLElement): { style: string; format: number }[] {
  const editor = getNearestEditorFromDOMNode(box);
  if (!editor) throw new Error("The text box holds no editor");
  return editor.getEditorState().read(() =>
    $getRoot()
      .getChildren()
      .filter($isElementNode)
      .map((line: ElementNode) => ({
        style: line.getTextStyle(),
        format: line.getTextFormat(),
      })),
  );
}

/** jsdom stamps the page's selection events with another clock, so the first one resets the caret; the caret is read before any. */
function caretAfterPaste(
  box: HTMLElement,
  clipboard: DataTransfer,
): { style: string; format: number } {
  const editor = getNearestEditorFromDOMNode(box);
  if (!editor) throw new Error("The text box holds no editor");
  const event = new Event("paste", { cancelable: true });
  Object.assign(event, { clipboardData: clipboard });
  editor.update(
    () => {
      editor.dispatchCommand(PASTE_COMMAND, event as ClipboardEvent);
    },
    { discrete: true },
  );
  return editor.read(() => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) throw new Error("No caret in the box");
    return { style: selection.style, format: selection.format };
  });
}

function pastedLine(text: { format: number; style: string }) {
  return {
    type: "paragraph",
    version: 1,
    direction: null,
    format: "",
    indent: 0,
    textFormat: 0,
    textStyle: "",
    children: [
      {
        type: "text",
        version: 1,
        text: "Red words",
        mode: "normal",
        detail: 0,
        ...text,
      },
    ],
  };
}

const FORGED_NODES = [
  {
    type: "paragraph",
    version: 1,
    direction: "rtl",
    format: "center",
    indent: 3,
    textFormat: 0,
    textStyle: "",
    children: [
      {
        type: "text",
        version: 1,
        text: "Red words",
        format: 0,
        mode: "token",
        detail: 1,
        style: "color: red; font-size: 40px",
      },
    ],
  },
];

const PASTED_PAGE =
  '<h1>Plan</h1><p>See <a href="https://x.test">this</a> <img src="x.png" alt="pic"></p><table><tr><td>A</td><td>B</td></tr></table>';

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
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "caretRangeFromPoint");
});

describe("RichTextEditor", () => {
  it("is a labelled text box that shows the stored text without markup", () => {
    // arrange, act
    renderEditor({ value: "Your split\nTwice a week" });

    // assert
    const box = screen.getByRole("textbox", { name: "Split text" });
    expect(box).toHaveTextContent("Your splitTwice a week");
    expect(box.querySelectorAll("p")).toHaveLength(2);
  });

  it("turns the first line into the heading and the current line into a list from the toolbar", async () => {
    // arrange
    const { user, handle } = renderEditor({
      value: "Your split\nTwice a week",
    });
    await focusAtEnd(handle);
    await placeCaret("Your split", 0);

    // act
    await user.click(screen.getByRole("button", { name: "Title" }));

    // assert
    const box = screen.getByRole("textbox", { name: "Split text" });
    expect(box.querySelector("h3")).toHaveTextContent("Your split");
    expect(screen.getByRole("button", { name: "Title" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // act
    await placeCaret("Twice a week", "Twice a week".length);
    await user.click(screen.getByRole("button", { name: "Bulleted list" }));

    // assert
    expect(box.querySelector("ul li")).toHaveTextContent("Twice a week");
    expect(
      screen.getByRole("button", { name: "Bulleted list" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("formats with the keyboard shortcuts, keeping bold and italic apart", async () => {
    // arrange
    const { user, handle } = renderEditor({ value: "Twice a week" });
    await focusAtEnd(handle);

    // act
    await user.keyboard("{Control>}b{/Control}");

    // assert
    expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // act
    await user.keyboard("{Control>}i{/Control}");

    // assert
    expect(screen.getByRole("button", { name: "Italic" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // act
    await user.keyboard("{Control>}{Shift>}8{/Shift}{/Control}");

    // assert
    const box = screen.getByRole("textbox", { name: "Split text" });
    expect(box.querySelector("ul li")).toHaveTextContent("Twice a week");

    // act
    await user.keyboard("{Control>}{Alt>}1{/Alt}{/Control}");

    // assert
    expect(screen.getByRole("button", { name: "Title" })).toBeDisabled();
    expect(box.querySelector("h3")).toBeNull();
  });

  it("finishes on Escape", async () => {
    // arrange
    const { user, handle, onEscape } = renderEditor({ value: "Twice a week" });
    await focusAtEnd(handle);

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(onEscape).toHaveBeenCalledOnce();
  });

  it("saves nothing just by opening a stored text", async () => {
    // arrange
    const { handle, saved } = renderEditor({
      value:
        "Your split: Full Body, 3x per week\nEvery session trains your whole body.\nTip: leave at least one rest day.",
    });

    // act
    await focusAtEnd(handle);

    // assert
    expect(saved).toEqual([]);
  });

  it("hides the separator after a bold lead-in without changing the stored text", async () => {
    // arrange
    const { handle, saved } = renderEditor({
      value: "RIR 2| — Stop with 2 reps left.",
      format: BOLD_LEAD_FORMAT,
      leadSeparator: "—",
    });

    // act
    await focusAtEnd(handle);

    // assert
    expect(screen.getByText(/^\s*—\s*$/)).not.toBeVisible();
    expect(screen.getByText("RIR 2")).toBeVisible();
    expect(screen.getByText("Stop with 2 reps left.")).toBeVisible();
    expect(saved).toEqual([]);
  });

  it("it is a text box named by its label, and its toolbar and buttons say what they are", () => {
    // arrange, act
    renderEditor({ value: "", label: "Warm-up" });

    // assert
    expect(
      screen.getByRole("textbox", { name: "Warm-up" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("toolbar", { name: "Formatting for Warm-up" }),
    ).toBeInTheDocument();
    for (const name of ["Title", "Bold", "Italic", "Bulleted list"]) {
      expect(screen.getByRole("button", { name })).toHaveAttribute(
        "aria-pressed",
      );
    }
  });

  it("the tools decide what is offered", () => {
    // arrange, act
    renderEditor({
      value: "Twice a week",
      label: "Focus",
      tools: [],
      actions: <Button>Done</Button>,
    });
    renderEditor({
      value: "Twice a week",
      label: "Warm-up",
      tools: ["bold", "italic", "list"],
    });

    // assert
    expect(
      screen.queryByRole("toolbar", { name: "Formatting for Focus" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
    expect(
      screen.getByRole("toolbar", { name: "Formatting for Warm-up" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Title" }),
    ).not.toBeInTheDocument();
  });

  it("a single line takes no line break", async () => {
    // arrange
    const { user, handle, saved } = renderEditor({
      value: "Twice a week",
      tools: [],
      lines: "one",
    });
    await focusAtEnd(handle);

    // act
    await user.keyboard("{Enter}{Shift>}{Enter}{/Shift}");
    await user.paste("and\nmore");

    // assert
    expect(saved.at(-1)).toBe("Twice a weekand more");
    expect(saved.at(-1)).not.toContain("\n");
  });

  it("a title is offered on the first line only", async () => {
    // arrange
    const { user, handle } = renderEditor({
      value: "Your split\nTwice a week",
    });
    await focusAtEnd(handle);

    // assert
    expect(screen.getByRole("button", { name: "Title" })).toBeDisabled();

    // act
    await placeCaret("Your split", 0);
    await user.click(screen.getByRole("button", { name: "Title" }));

    // assert
    const title = screen
      .getByRole("textbox", { name: "Split text" })
      .querySelector("h3");
    expect(title).toHaveTextContent("Your split");
    expect(title).toHaveClass("printed-title");
  });

  it("the title shows as on only while the caret is on it", async () => {
    // arrange
    const { user, handle } = renderEditor({
      value: "Your split\nTwice a week",
    });
    await focusAtEnd(handle);
    await placeCaret("Your split", 0);
    await user.click(screen.getByRole("button", { name: "Title" }));

    // act
    await placeCaret("Twice a week", "Twice a week".length);

    // assert
    const title = screen.getByRole("button", { name: "Title" });
    expect(title).toBeDisabled();
    expect(title).toHaveAttribute("aria-pressed", "false");
  });

  it("the title shortcut turns the first line into a title", async () => {
    // arrange
    const { user, handle } = renderEditor({
      value: "Your split\nTwice a week",
    });
    await focusAtEnd(handle);
    await placeCaret("Your split", 0);

    // act
    await user.keyboard("{Control>}{Alt>}1{/Alt}{/Control}");

    // assert
    const box = screen.getByRole("textbox", { name: "Split text" });
    expect(box.querySelector("h3")).toHaveTextContent("Your split");
  });

  it("a copy inside the field keeps the formatting its tools allow", async () => {
    // arrange
    const { user, handle } = renderEditor({
      value: "Twice\nRest a day",
      tools: ["bold", "italic", "list"],
    });
    const plain = renderEditor({
      value: "Rest a week",
      label: "Focus",
      tools: [],
    });
    await focusAtEnd(handle);
    await selectText("Twice");
    await user.keyboard("{Control>}b{/Control}");
    await selectText("Twice");
    const copied = await user.copy();
    const box = screen.getByRole("textbox", { name: "Split text" });
    const plainBox = screen.getByRole("textbox", { name: "Focus" });

    // act
    await placeCaret("Rest a day", "Rest a day".length);
    await user.paste(copied);
    await focusAtEnd(plain.handle);
    await plain.user.paste(copied);

    // assert
    expect(box.querySelectorAll(".printed-bold")).toHaveLength(2);
    expect(box).toHaveTextContent("Rest a dayTwice");
    expect(plainBox).toHaveTextContent("Rest a weekTwice");
    expect(plainBox.querySelector(".printed-bold")).toBeNull();
  });

  it("each tool has its shortcut", () => {
    // arrange, act
    renderEditor({ value: "" });

    // assert
    expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute(
      "aria-keyshortcuts",
      "Control+B Meta+B",
    );
    expect(screen.getByRole("button", { name: "Italic" })).toHaveAttribute(
      "aria-keyshortcuts",
      "Control+I Meta+I",
    );
    expect(
      screen.getByRole("button", { name: "Bulleted list" }),
    ).toHaveAttribute("aria-keyshortcuts", "Control+Shift+8 Meta+Shift+8");
    expect(screen.getByRole("button", { name: "Title" })).toHaveAttribute(
      "aria-keyshortcuts",
      "Control+Alt+1 Meta+Alt+1",
    );
  });

  it("undo and redo step through what she typed", async () => {
    // arrange
    const { user, handle, saved } = renderEditor({ value: "Twice a week" });
    await focusAtEnd(handle);
    await user.keyboard(" or more");
    const box = screen.getByRole("textbox", { name: "Split text" });

    // act
    await user.keyboard("{Control>}z{/Control}");

    // assert
    expect(box).toHaveTextContent(/^Twice a week$/);
    expect(saved.at(-1)).toBe("Twice a week");

    // act
    await user.keyboard("{Control>}{Shift>}z{/Shift}{/Control}");

    // assert
    expect(box).toHaveTextContent(/^Twice a week or more$/);
    expect(saved.at(-1)).toBe("Twice a week or more");
  });

  it("Escape calls onEscape and keeps the text", async () => {
    // arrange
    const { user, handle, saved, onEscape } = renderEditor({
      value: "Twice a week",
    });
    await focusAtEnd(handle);

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(onEscape).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("textbox", { name: "Split text" }),
    ).toHaveTextContent("Twice a week");
    expect(saved).toEqual([]);
  });

  it("from the text, Tab reaches the toolbar, the arrows move in it, and the next Tab reaches the actions", async () => {
    // arrange
    const { user, handle } = renderEditor({
      value: "Twice a week",
      actions: <Button>Done</Button>,
    });
    await focusAtEnd(handle);

    // act
    await user.tab();

    // assert
    expect(screen.getByRole("button", { name: "Title" })).toHaveFocus();

    // act
    await user.keyboard("{ArrowRight}");

    // assert
    expect(screen.getByRole("button", { name: "Bold" })).toHaveFocus();

    // act
    await user.tab();

    // assert
    expect(screen.getByRole("button", { name: "Done" })).toHaveFocus();
  });

  it("hidden controls appear when she enters the field", async () => {
    // arrange
    const { user } = renderEditor({
      value: "",
      controls: "hidden",
      actions: <Button>Done</Button>,
    });
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Done" }),
    ).not.toBeInTheDocument();
    screen.getByRole("button", { name: "Before" }).focus();

    // act
    await user.tab();

    // assert
    expect(screen.getByRole("textbox", { name: "Split text" })).toHaveFocus();
    expect(
      screen.getByRole("toolbar", { name: "Formatting for Split text" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("a paste keeps the words and drops the rest", async () => {
    // arrange
    const line = renderEditor({
      value: "",
      label: "Focus",
      tools: [],
      lines: "one",
    });
    const paragraphs = renderEditor({
      value: "",
      label: "Warm-up",
      tools: ["bold", "italic", "list"],
    });

    // act
    await focusAtEnd(line.handle);
    await line.user.paste(htmlClipboard(PASTED_PAGE));
    await focusAtEnd(paragraphs.handle);
    await paragraphs.user.paste(htmlClipboard(PASTED_PAGE));

    // assert
    expect(line.saved.at(-1)).toBe("Plan See this A B");
    expect(paragraphs.saved.at(-1)).toBe("Plan\nSee this\nA B");
    for (const name of ["Focus", "Warm-up"]) {
      const box = screen.getByRole("textbox", { name });
      expect(box.querySelector("h1, h2, h3, a, img, table")).toBeNull();
    }
    expect(
      screen.getByRole("textbox", { name: "Warm-up" }).querySelectorAll("p"),
    ).toHaveLength(3);
  });

  it("a forged copy from another editor brings its words with no style of its own", async () => {
    // arrange
    const { user, handle, saved } = renderEditor({
      value: "Rest",
      tools: ["bold", "italic", "list"],
    });
    await focusAtEnd(handle);

    // act
    await user.paste(lexicalClipboard(FORGED_NODES));

    // assert
    const box = screen.getByRole("textbox", { name: "Split text" });
    expect(box).toHaveTextContent("Red words");
    expect(box.querySelector("[style]")).toBeNull();
    expect(box.querySelector('[dir="rtl"]')).toBeNull();
    expect(saved.at(-1)).toContain("Red words");
  });

  it("a drop into a single line field leaves one line", async () => {
    // arrange
    const { handle, saved } = renderEditor({
      value: "Twice a week",
      tools: [],
      lines: "one",
    });
    await focusAtEnd(handle);
    const box = screen.getByRole("textbox", { name: "Split text" });

    // act
    await act(async () => {
      fireEvent.drop(box, { dataTransfer: plainTransfer("and\nmore\nrest") });
    });

    // assert
    expect(saved.at(-1)).toBe("Twice a weekand more rest");
    expect(box.querySelectorAll("p")).toHaveLength(1);
  });

  it("a drop brings plain words, never a copy's own nodes", async () => {
    // arrange
    const { handle, saved } = renderEditor({
      value: "Rest",
      tools: ["bold", "italic", "list"],
    });
    await focusAtEnd(handle);
    const box = screen.getByRole("textbox", { name: "Split text" });

    // act
    await act(async () => {
      fireEvent.drop(box, { dataTransfer: lexicalClipboard(FORGED_NODES) });
    });

    // assert
    expect(saved.at(-1)).toBe("RestRed words");
    expect(box.querySelector("[style]")).toBeNull();
  });

  it("a forged empty line brings no style and only the formats the field allows", async () => {
    // arrange
    const forgedEmptyLine = {
      type: "paragraph",
      version: 1,
      direction: null,
      format: "",
      indent: 0,
      textFormat: 1 | 16,
      textStyle: "position: fixed; inset: 0; background-image: url(x.png)",
      children: [],
    };
    const { user, handle } = renderEditor({
      value: "Rest",
      tools: ["bold", "italic", "list"],
    });
    await focusAtEnd(handle);

    // act
    await user.paste(
      lexicalClipboard([FORGED_NODES[0], forgedEmptyLine, FORGED_NODES[0]]),
    );

    // assert
    const lines = lineFormatsOf(
      screen.getByRole("textbox", { name: "Split text" }),
    );
    expect(lines.length).toBeGreaterThan(2);
    for (const line of lines) {
      expect(line.style).toBe("");
      expect(line.format & ~(1 | 2)).toBe(0);
    }
  });

  it("a forged copy leaves the caret with no style and only the formats the field allows", async () => {
    // arrange
    const { handle } = renderEditor({
      value: "Rest",
      tools: ["bold", "italic", "list"],
    });
    await focusAtEnd(handle);

    // act
    const caret = caretAfterPaste(
      screen.getByRole("textbox", { name: "Split text" }),
      lexicalClipboard([
        pastedLine({
          format: 1 | 16,
          style: "position: fixed; inset: 0; background-image: url(x.png)",
        }),
      ]),
    );

    // assert
    expect(caret.style).toBe("");
    expect(caret.format).toBe(1);
  });

  it("a copy of bold words pasted back keeps them and the caret bold", async () => {
    // arrange
    const { handle } = renderEditor({
      value: "Rest",
      tools: ["bold", "italic", "list"],
    });
    await focusAtEnd(handle);

    const box = screen.getByRole("textbox", { name: "Split text" });

    // act
    const caret = caretAfterPaste(
      box,
      lexicalClipboard([pastedLine({ format: 1, style: "" })]),
    );

    // assert
    expect(box.querySelector("strong")).toHaveTextContent("Red words");
    expect(caret).toEqual({ style: "", format: 1 });
  });

  it("a drop carrying files brings only its words", async () => {
    // arrange
    const { handle, saved } = renderEditor({
      value: "Rest",
      tools: [],
      lines: "one",
    });
    await focusAtEnd(handle);
    const box = screen.getByRole("textbox", { name: "Split text" });

    // act
    await act(async () => {
      fireEvent.drop(box, { dataTransfer: fileTransfer("a day\nor two") });
    });

    // assert
    expect(saved.at(-1)).toBe("Resta day or two");
    expect(box.querySelectorAll("p")).toHaveLength(1);
  });

  it("a drop of files with no words is refused", async () => {
    // arrange
    const { handle, saved } = renderEditor({ value: "Rest" });
    await focusAtEnd(handle);
    const box = screen.getByRole("textbox", { name: "Split text" });

    // act
    let accepted = true;
    await act(async () => {
      accepted = fireEvent.drop(box, { dataTransfer: fileTransfer("") });
    });

    // assert
    expect(accepted).toBe(false);
    expect(box).toHaveTextContent(/^Rest$/);
    expect(saved).toEqual([]);
  });

  it("a drop on an empty line lands on that line", async () => {
    // arrange
    const { handle, saved } = renderEditor({
      value: "Top line\n\nBottom line",
    });
    await focusAtEnd(handle);
    const box = screen.getByRole("textbox", { name: "Split text" });
    dropPointAt(box.querySelectorAll("p")[1], 0);

    // act
    await act(async () => {
      fireEvent.drop(box, { dataTransfer: plainTransfer("Middle line") });
    });

    // assert
    expect(saved.at(-1)).toBe("Top line\nMiddle line\nBottom line");
  });

  it("a drop on the field around the lines lands at the nearest line", async () => {
    // arrange
    const { handle, saved } = renderEditor({ value: "Rest\nWalk" });
    await focusAtEnd(handle);
    const box = screen.getByRole("textbox", { name: "Split text" });

    // act
    dropPointAt(box, box.childNodes.length);
    await act(async () => {
      fireEvent.drop(box, { dataTransfer: plainTransfer("Daily") });
    });
    dropPointAt(box, 0);
    await act(async () => {
      fireEvent.drop(box, { dataTransfer: plainTransfer("Then") });
    });

    // assert
    expect(saved.at(-1)).toBe("ThenRest\nWalkDaily");
  });

  it("a drop on an empty list item lands inside that item", async () => {
    // arrange
    const { handle, saved } = renderEditor({
      value: "- one\n- \n- three",
      format: LIST_LINES_FORMAT,
    });
    await focusAtEnd(handle);
    const box = screen.getByRole("textbox", { name: "Split text" });
    dropPointAt(box.querySelectorAll("li")[1], 0);

    // act
    await act(async () => {
      fireEvent.drop(box, { dataTransfer: plainTransfer("two") });
    });

    // assert
    expect(saved.at(-1)).toBe("- one\n- two\n- three");
    expect(box.querySelectorAll("ul > li")).toHaveLength(3);
  });

  it("a drop inside the field ends its own drag, so the next drop from outside brings plain words", async () => {
    // arrange
    const { handle, saved } = renderEditor({
      value: "Rest",
      tools: ["bold", "italic", "list"],
    });
    await focusAtEnd(handle);
    const box = screen.getByRole("textbox", { name: "Split text" });
    await act(async () => {
      fireEvent.dragStart(box, { dataTransfer: plainTransfer("Rest") });
      fireEvent.drop(box, { dataTransfer: plainTransfer("Rest") });
    });

    // act
    await act(async () => {
      fireEvent.drop(box, { dataTransfer: lexicalClipboard(FORGED_NODES) });
    });

    // assert
    expect(saved.at(-1)).toBe("RestRed words");
    expect(box.querySelector("[style]")).toBeNull();
  });

  it("the server renders the field, its name and its hint", () => {
    // arrange
    const element = (
      <RichTextEditor
        format={LINES_FORMAT}
        label="Warm-up"
        onChange={() => {}}
        placeholder="How she warms up"
        theme={THEME}
        tools={ALL_TOOLS}
        value=""
      />
    );

    // act
    const html = renderToString(element);

    // assert
    expect(html).toContain('role="textbox"');
    expect(html).toContain('aria-label="Warm-up"');
    expect(html).toContain("How she warms up");
  });
});
