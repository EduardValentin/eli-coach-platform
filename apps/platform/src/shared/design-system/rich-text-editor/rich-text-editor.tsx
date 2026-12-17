import * as React from "react";
import { createEmptyHistoryState, registerHistory } from "@lexical/history";
import {
  $isListNode,
  INSERT_UNORDERED_LIST_COMMAND,
  ListItemNode,
  ListNode,
  REMOVE_LIST_COMMAND,
  registerList,
} from "@lexical/list";
import {
  $createHeadingNode,
  $isHeadingNode,
  HeadingNode,
  registerRichText,
} from "@lexical/rich-text";
import {
  $addUpdateTag,
  $createParagraphNode,
  $getNearestNodeFromDOMNode,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isRootNode,
  $isTextNode,
  COMMAND_PRIORITY_HIGH,
  createEditor,
  DRAGEND_COMMAND,
  DRAGSTART_COMMAND,
  DROP_COMMAND,
  FORMAT_TEXT_COMMAND,
  INSERT_LINE_BREAK_COMMAND,
  INSERT_PARAGRAPH_COMMAND,
  KEY_DOWN_COMMAND,
  KEY_ESCAPE_COMMAND,
  PASTE_COMMAND,
  PASTE_TAG,
  ParagraphNode,
  SELECTION_INSERT_CLIPBOARD_NODES_COMMAND,
  TabNode,
  TEXT_TYPE_TO_FORMAT,
  TextNode,
  type EditorThemeClasses,
  type ElementNode,
  type LexicalEditor,
  type LexicalNode,
  type PasteCommandType,
  type RangeSelection,
  type TextFormatType,
} from "lexical";
import { Bold, Heading, Italic, List } from "lucide-react";

import { cn } from "../lib/cn";
import { ToggleGroup, ToggleGroupItem } from "../primitives";
import { FIELD_FRAME_CLASS } from "../primitives/field-frame";
import {
  caretMargin,
  caretScrollDistance,
  keyboardInset,
} from "./controls-clearance";

export type RichTextFormat = {
  read: (text: string) => void;
  write: () => string;
};

export type RichTextTheme = {
  root: string;
  heading: string;
  list: string;
  bold: string;
  italic: string;
};

export type RichTextTool = "heading" | "bold" | "italic" | "list";

export type RichTextEditorHandle = { focus: () => void };

type RichTextEditorProps = {
  label: string;
  labelledBy?: string;
  value: string;
  format: RichTextFormat;
  theme: RichTextTheme;
  tools: readonly RichTextTool[];
  lines?: "one" | "many";
  frame?: "field" | "outline";
  controls?: "shown" | "hidden";
  actions?: React.ReactNode;
  leadSeparator?: string;
  placeholder?: string;
  describedBy?: string;
  className?: string;
  onChange: (text: string) => void;
  onEscape?: () => void;
};

type ToolbarState = {
  bold: boolean;
  italic: boolean;
  list: boolean;
  heading: boolean;
  headingAvailable: boolean;
};

const TEXT_FORMATS: readonly TextFormatType[] = [
  "bold",
  "italic",
  "underline",
  "strikethrough",
  "code",
  "subscript",
  "superscript",
  "highlight",
  "lowercase",
  "uppercase",
  "capitalize",
];
const EXCLUSIVE_FORMAT: Partial<Record<TextFormatType, TextFormatType>> = {
  bold: "italic",
  italic: "bold",
};
const NO_FORMATS: ToolbarState = {
  bold: false,
  italic: false,
  list: false,
  heading: false,
  headingAvailable: true,
};

function lexicalTheme(theme: RichTextTheme): EditorThemeClasses {
  return {
    heading: { h3: theme.heading },
    list: { ul: theme.list },
    text: { bold: theme.bold, italic: theme.italic },
  };
}

function allowedFormats(tools: readonly RichTextTool[]): TextFormatType[] {
  return TEXT_FORMATS.filter((format) =>
    (tools as readonly string[]).includes(format),
  );
}

function registerAll(...cleanups: (() => void)[]): () => void {
  return () => cleanups.forEach((cleanup) => cleanup());
}

function $topLevelOf(node: LexicalNode): LexicalNode {
  let current = node;
  let parent = current.getParent();
  while (parent && !$isRootNode(parent)) {
    current = parent;
    parent = current.getParent();
  }
  return current;
}

function $readToolbar(): ToolbarState {
  const first = $getRoot().getFirstChild();
  const selection = $getSelection();
  const heading = $isHeadingNode(first);
  const titleLine =
    heading || (first !== null && $isElementNode(first) && !$isListNode(first));
  if (!$isRangeSelection(selection))
    return { ...NO_FORMATS, heading, headingAvailable: titleLine };
  const line = $topLevelOf(selection.anchor.getNode());
  return {
    bold: selection.hasFormat("bold"),
    italic: selection.hasFormat("italic"),
    list: $isListNode(line),
    heading: heading && line.is(first),
    headingAvailable: titleLine && line.is(first),
  };
}

function $isEmpty(): boolean {
  const root = $getRoot();
  return (
    root.getTextContentSize() === 0 &&
    root.getChildrenSize() <= 1 &&
    !$isListNode(root.getFirstChild())
  );
}

function $toggleHeadingLine() {
  const first = $getRoot().getFirstChild();
  if (!$readToolbar().headingAvailable || !$isElementNode(first)) return;
  const replacement = $isHeadingNode(first)
    ? $createParagraphNode()
    : $createHeadingNode("h3");
  replacement.append(...first.getChildren());
  first.replace(replacement);
}

function $paragraphFrom(
  element: ElementNode,
  emphasis: TextFormatType | null,
): ElementNode {
  const paragraph = $createParagraphNode();
  paragraph.append(...element.getChildren());
  if (emphasis)
    paragraph
      .getChildren()
      .filter($isTextNode)
      .forEach(
        (text) => text.hasFormat(emphasis) || text.toggleFormat(emphasis),
      );
  return paragraph;
}

const HIDDEN_STYLE = "display: none";

function $toPlainText(text: TextNode, keptStyle: string) {
  if (text.getStyle() !== "" && text.getStyle() !== keptStyle)
    text.setStyle("");
  if (text.getMode() !== "normal") text.setMode("normal");
  if (text.getDetail() !== 0) text.setDetail(0);
}

function formatMaskOf(formats: readonly TextFormatType[]): number {
  return formats.reduce(
    (mask, format) => mask | TEXT_TYPE_TO_FORMAT[format],
    0,
  );
}

function plainLineWithin(formats: readonly TextFormatType[]) {
  const allowedTextFormat = formatMaskOf(formats);
  return (element: ElementNode) => {
    if (element.getFormatType() !== "") element.setFormat("");
    if (element.getIndent() !== 0) element.setIndent(0);
    if (element.getDirection() !== null) element.setDirection(null);
    if (element.getTextStyle() !== "") element.setTextStyle("");
    const textFormat = element.getTextFormat() & allowedTextFormat;
    if (element.getTextFormat() !== textFormat)
      element.setTextFormat(textFormat);
  };
}

/** Lexical's own insert copies the pasted text's style and format onto the caret, which no transform reaches. */
function registerPlainCaretAfterPaste(
  editor: LexicalEditor,
  formats: readonly TextFormatType[],
): () => void {
  const allowedFormat = formatMaskOf(formats);
  return editor.registerCommand(
    SELECTION_INSERT_CLIPBOARD_NODES_COMMAND,
    ({ nodes, selection }) => {
      selection.insertNodes(nodes);
      if (!$isRangeSelection(selection)) return true;
      const before = selection.anchor.getNode();
      const format = $isTextNode(before) ? before.getFormat() : 0;
      selection.format = format & allowedFormat;
      selection.style = "";
      selection.dirty = true;
      return true;
    },
    COMMAND_PRIORITY_HIGH,
  );
}

/** `keptStyle` is the one style the editor sets itself: the hidden lead separator's. */
function registerAllowedContent(
  editor: LexicalEditor,
  tools: readonly RichTextTool[],
  keptStyle: string,
): () => void {
  const formats = allowedFormats(tools);
  const headingEmphasis = formats.includes("bold") ? "bold" : null;
  const $toPlainLine = plainLineWithin(formats);
  return registerAll(
    registerPlainCaretAfterPaste(editor, formats),
    editor.registerNodeTransform(TextNode, (text) => {
      TEXT_FORMATS.filter(
        (format) => !formats.includes(format) && text.hasFormat(format),
      ).forEach((format) => text.toggleFormat(format));
      $toPlainText(text, keptStyle);
    }),
    editor.registerNodeTransform(TabNode, (tab) => {
      if (tab.getStyle() !== "") tab.setStyle("");
    }),
    editor.registerNodeTransform(ParagraphNode, $toPlainLine),
    editor.registerNodeTransform(ListItemNode, $toPlainLine),
    editor.registerNodeTransform(HeadingNode, (heading) => {
      $toPlainLine(heading);
      const firstLine =
        $isRootNode(heading.getParent()) &&
        heading.getIndexWithinParent() === 0;
      if (tools.includes("heading") && firstLine) return;
      heading.replace($paragraphFrom(heading, headingEmphasis));
    }),
    editor.registerNodeTransform(ListNode, (list) => {
      $toPlainLine(list);
      if (tools.includes("list")) return;
      list
        .getChildren()
        .filter($isElementNode)
        .forEach((item) => list.insertBefore($paragraphFrom(item, null)));
      list.remove();
    }),
  );
}

function registerSingleLine(editor: LexicalEditor): () => void {
  return registerAll(
    editor.registerCommand(
      INSERT_PARAGRAPH_COMMAND,
      () => true,
      COMMAND_PRIORITY_HIGH,
    ),
    editor.registerCommand(
      INSERT_LINE_BREAK_COMMAND,
      () => true,
      COMMAND_PRIORITY_HIGH,
    ),
  );
}

const SKIPPED_ELEMENTS = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT"]);
const CELL_ELEMENTS = new Set(["TD", "TH"]);
const BLOCK_ELEMENTS = new Set([
  "ADDRESS",
  "ARTICLE",
  "ASIDE",
  "BLOCKQUOTE",
  "DD",
  "DIV",
  "DL",
  "DT",
  "FIGCAPTION",
  "FIGURE",
  "FOOTER",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "HEADER",
  "HR",
  "LI",
  "MAIN",
  "NAV",
  "OL",
  "P",
  "PRE",
  "SECTION",
  "TABLE",
  "TR",
  "UL",
]);

function wordsOfHtmlNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE)
    return (node.textContent ?? "").replace(/\s+/g, " ");
  if (!(node instanceof Element) || SKIPPED_ELEMENTS.has(node.tagName))
    return "";
  if (node.tagName === "BR") return "\n";
  const inner = Array.from(node.childNodes, wordsOfHtmlNode).join("");
  if (BLOCK_ELEMENTS.has(node.tagName)) return `\n${inner}\n`;
  if (CELL_ELEMENTS.has(node.tagName)) return `${inner} `;
  return inner;
}

function pastedText(clipboard: DataTransfer): string {
  const plain = clipboard.getData("text/plain");
  if (plain.trim()) return plain;
  const html = clipboard.getData("text/html");
  if (!html) return "";
  return wordsOfHtmlNode(
    new DOMParser().parseFromString(html, "text/html").body,
  );
}

function pastedLines(clipboard: DataTransfer): string[] {
  return pastedText(clipboard)
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function clipboardOf(event: PasteCommandType): DataTransfer | null {
  if ("clipboardData" in event) return event.clipboardData;
  if ("dataTransfer" in event) return event.dataTransfer;
  return null;
}

function $rangeSelection(): RangeSelection | null {
  const selection = $getSelection();
  return $isRangeSelection(selection) ? selection : null;
}

function $insertLines(lines: readonly string[]) {
  lines.forEach((line, index) => {
    if (index > 0) $rangeSelection()?.insertParagraph();
    $rangeSelection()?.insertText(line);
  });
}

const LEXICAL_CLIPBOARD_TYPE = "application/x-lexical-editor";

function $insertWords(transfer: DataTransfer, lines: "one" | "many") {
  $addUpdateTag(PASTE_TAG);
  const pasted = pastedLines(transfer);
  $insertLines(lines === "one" ? [pasted.join(" ")] : pasted);
}

function domPointAt(event: DragEvent): { node: Node; offset: number } | null {
  const position = document.caretPositionFromPoint?.(
    event.clientX,
    event.clientY,
  );
  if (position) return { node: position.offsetNode, offset: position.offset };
  const range = document.caretRangeFromPoint?.(event.clientX, event.clientY);
  return range
    ? { node: range.startContainer, offset: range.startOffset }
    : null;
}

/** An empty line's only DOM child is a placeholder break, so its offset names no node and the line itself is chosen. */
function $selectWithin(element: ElementNode, offset: number) {
  const child = element.getChildAtIndex(offset);
  if ($isElementNode(child)) child.selectStart();
  else if ($isTextNode(child)) child.select(0, 0);
  else element.selectEnd();
}

function $selectDropPoint(event: DragEvent) {
  const point = domPointAt(event);
  const node = point && $getNearestNodeFromDOMNode(point.node);
  if (!point || !node) return;
  if ($isTextNode(node)) {
    const offset = Math.min(point.offset, node.getTextContentSize());
    node.select(offset, offset);
  } else if ($isElementNode(node)) {
    $selectWithin(node, point.offset);
  }
}

function registerPastedWords(
  editor: LexicalEditor,
  lines: "one" | "many",
): () => void {
  let draggedFromHere = false;
  return registerAll(
    editor.registerCommand(
      PASTE_COMMAND,
      (event) => {
        const clipboard = clipboardOf(event);
        if (!clipboard || !$rangeSelection()) return false;
        if (
          lines === "many" &&
          clipboard.types.includes(LEXICAL_CLIPBOARD_TYPE)
        )
          return false;
        event.preventDefault();
        $insertWords(clipboard, lines);
        return true;
      },
      COMMAND_PRIORITY_HIGH,
    ),
    editor.registerCommand(
      DRAGSTART_COMMAND,
      () => {
        draggedFromHere = true;
        return false;
      },
      COMMAND_PRIORITY_HIGH,
    ),
    editor.registerCommand(
      DRAGEND_COMMAND,
      () => {
        draggedFromHere = false;
        return false;
      },
      COMMAND_PRIORITY_HIGH,
    ),
    editor.registerCommand(
      DROP_COMMAND,
      (event) => {
        const movedWithin = lines === "many" && draggedFromHere;
        draggedFromHere = false;
        const transfer = event.dataTransfer;
        if (!transfer) return false;
        const carriesFiles = transfer.files.length > 0;
        if (movedWithin && !carriesFiles) return false;
        event.preventDefault();
        if (pastedLines(transfer).length === 0) return true;
        $selectDropPoint(event);
        if (!$rangeSelection()) return true;
        $insertWords(transfer, lines);
        return true;
      },
      COMMAND_PRIORITY_HIGH,
    ),
  );
}

function escapedPattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function registerLeadSeparator(
  editor: LexicalEditor,
  separator: string,
): () => void {
  const pattern = new RegExp(`^\\s*${escapedPattern(separator)}\\s*`);
  return editor.registerNodeTransform(TextNode, (text) => {
    const lead = text.getPreviousSibling();
    const followsLead =
      text.getIndexWithinParent() === 1 &&
      $isTextNode(lead) &&
      lead.hasFormat("bold") &&
      !text.hasFormat("bold");
    const match = followsLead ? pattern.exec(text.getTextContent()) : null;
    const hidden = text.getStyle() === HIDDEN_STYLE;
    if (!match) {
      if (hidden) text.setStyle("");
      return;
    }
    if (match[0].length < text.getTextContentSize()) {
      const [separatorText, rest] = text.splitText(match[0].length);
      separatorText.setStyle(HIDDEN_STYLE);
      rest.setStyle("");
      return;
    }
    if (!hidden) text.setStyle(HIDDEN_STYLE);
  });
}

function formatWithin(formats: readonly TextFormatType[]) {
  return (format: TextFormatType): boolean => {
    if (!formats.includes(format)) return true;
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) return false;
    selection.formatText(format);
    const other = EXCLUSIVE_FORMAT[format];
    if (other && selection.hasFormat(format) && selection.hasFormat(other))
      selection.formatText(other);
    return true;
  };
}

function isListShortcut(event: KeyboardEvent): boolean {
  return (
    (event.metaKey || event.ctrlKey) &&
    event.shiftKey &&
    event.code === "Digit8"
  );
}

function isHeadingShortcut(event: KeyboardEvent): boolean {
  return (
    (event.metaKey || event.ctrlKey) && event.altKey && event.code === "Digit1"
  );
}

function toggleList(editor: LexicalEditor) {
  const inList = editor.getEditorState().read($readToolbar).list;
  editor.dispatchCommand(
    inList ? REMOVE_LIST_COMMAND : INSERT_UNORDERED_LIST_COMMAND,
    undefined,
  );
}

function registerShortcuts(
  editor: LexicalEditor,
  tools: readonly RichTextTool[],
): () => void {
  return editor.registerCommand(
    KEY_DOWN_COMMAND,
    (event) => {
      if (tools.includes("list") && isListShortcut(event)) {
        event.preventDefault();
        toggleList(editor);
        return true;
      }
      if (tools.includes("heading") && isHeadingShortcut(event)) {
        event.preventDefault();
        editor.update($toggleHeadingLine);
        return true;
      }
      return false;
    },
    COMMAND_PRIORITY_HIGH,
  );
}

type EditorSetup = Pick<
  RichTextEditorProps,
  "tools" | "lines" | "leadSeparator"
> & {
  latest: React.RefObject<RichTextEditorProps>;
  written: React.RefObject<string | null>;
  onToolbar: (state: ToolbarState) => void;
  onEmpty: (empty: boolean) => void;
};

function registerEditor(editor: LexicalEditor, setup: EditorSetup) {
  const { tools, lines = "many", leadSeparator, latest, written } = setup;
  return registerAll(
    registerRichText(editor),
    registerList(editor),
    registerHistory(editor, createEmptyHistoryState(), 300),
    registerAllowedContent(editor, tools, leadSeparator ? HIDDEN_STYLE : ""),
    registerShortcuts(editor, tools),
    registerPastedWords(editor, lines),
    lines === "one" ? registerSingleLine(editor) : () => {},
    leadSeparator ? registerLeadSeparator(editor, leadSeparator) : () => {},
    editor.registerCommand(
      FORMAT_TEXT_COMMAND,
      formatWithin(allowedFormats(tools)),
      COMMAND_PRIORITY_HIGH,
    ),
    editor.registerCommand(
      KEY_ESCAPE_COMMAND,
      (event) => {
        const { onEscape } = latest.current;
        if (!onEscape) return false;
        event.preventDefault();
        event.stopPropagation();
        onEscape();
        return true;
      },
      COMMAND_PRIORITY_HIGH,
    ),
    editor.registerUpdateListener(
      ({ editorState, dirtyElements, dirtyLeaves }) => {
        editorState.read(() => {
          setup.onToolbar($readToolbar());
          setup.onEmpty($isEmpty());
        });
        if (
          written.current === null ||
          (dirtyElements.size === 0 && dirtyLeaves.size === 0)
        )
          return;
        const text = editorState.read(latest.current.format.write);
        if (text === written.current) return;
        written.current = text;
        latest.current.onChange(text);
      },
    ),
  );
}

function useRichTextEditor(
  props: RichTextEditorProps,
  content: React.RefObject<HTMLDivElement | null>,
) {
  const { value, tools, lines, leadSeparator } = props;
  const latest = React.useRef(props);
  const written = React.useRef<string | null>(null);
  const [editor, setEditor] = React.useState<LexicalEditor | null>(null);
  const [toolbar, setToolbar] = React.useState<ToolbarState>(NO_FORMATS);
  const [empty, setEmpty] = React.useState(true);
  const toolsKey = tools.join(" ");

  React.useLayoutEffect(() => {
    latest.current = props;
  });

  React.useLayoutEffect(() => {
    const created = createEditor({
      namespace: "rich-text",
      nodes: [HeadingNode, ListNode, ListItemNode],
      theme: lexicalTheme(latest.current.theme),
      onError: (error) => {
        throw error;
      },
    });
    created.setRootElement(content.current);
    setEditor(created);
    return () => {
      created.setRootElement(null);
      written.current = null;
    };
  }, [content]);

  React.useLayoutEffect(() => {
    if (!editor) return;
    return registerEditor(editor, {
      tools: toolsKey.split(" ").filter(Boolean) as RichTextTool[],
      lines,
      leadSeparator,
      latest,
      written,
      onToolbar: setToolbar,
      onEmpty: setEmpty,
    });
  }, [editor, toolsKey, lines, leadSeparator]);

  React.useLayoutEffect(() => {
    if (!editor || value === written.current) return;
    const opening = written.current === null;
    editor.update(() => latest.current.format.read(value), { discrete: true });
    written.current = opening
      ? editor.getEditorState().read(latest.current.format.write)
      : value;
    if (written.current !== value) latest.current.onChange(written.current);
  }, [editor, value]);

  return { editor, toolbar, empty };
}

type ToolSpec = { label: string; shortcut: string; icon: React.ReactNode };

const TOOL_SPECS: Record<RichTextTool, ToolSpec> = {
  heading: {
    label: "Title",
    shortcut: "Control+Alt+1 Meta+Alt+1",
    icon: <Heading />,
  },
  bold: { label: "Bold", shortcut: "Control+B Meta+B", icon: <Bold /> },
  italic: { label: "Italic", shortcut: "Control+I Meta+I", icon: <Italic /> },
  list: {
    label: "Bulleted list",
    shortcut: "Control+Shift+8 Meta+Shift+8",
    icon: <List />,
  },
};

const FRAME_CLASS = {
  field: cn(FIELD_FRAME_CLASS, "box-content w-auto min-w-0 px-3 py-2"),
  outline:
    "min-w-0 rounded-field outline-1 outline-offset-8 outline-control-border-soft [--focus-ring-halo:0_0_#0000] [--focus-ring-offset:8px]",
} as const;
const LINES_CLASS = { one: "min-h-8", many: "min-h-12" } as const;
const CONTROLS_ROW_CLASS =
  "sticky bottom-0 z-10 mt-3 flex flex-wrap items-center justify-end gap-x-8 gap-y-6 rounded-field border border-border-default bg-surface-base p-1";

function runTool(editor: LexicalEditor, tool: RichTextTool) {
  if (tool === "heading") editor.update($toggleHeadingLine);
  if (tool === "bold" || tool === "italic")
    editor.dispatchCommand(FORMAT_TEXT_COMMAND, tool);
  if (tool === "list") toggleList(editor);
  editor.focus();
}

type ToolbarProps = {
  editor: LexicalEditor | null;
  label: string;
  tools: readonly RichTextTool[];
  state: ToolbarState;
};

function Toolbar({ editor, label, tools, state }: ToolbarProps) {
  const pressed = tools.filter((tool) => state[tool]);

  function runToggledTool(next: string[]) {
    const toggled = tools.find((tool) => next.includes(tool) !== state[tool]);
    if (editor && toggled) runTool(editor, toggled);
  }

  return (
    <ToggleGroup
      aria-label={`Formatting for ${label}`}
      className="min-w-0 flex-wrap"
      onValueChange={runToggledTool}
      orientation="horizontal"
      value={pressed}
    >
      {tools.map((tool) => (
        <ToggleGroupItem
          aria-keyshortcuts={TOOL_SPECS[tool].shortcut}
          aria-label={TOOL_SPECS[tool].label}
          disabled={tool === "heading" && !state.headingAvailable}
          key={tool}
          onMouseDown={(event) => event.preventDefault()}
          title={TOOL_SPECS[tool].label}
          value={tool}
        >
          {TOOL_SPECS[tool].icon}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function scrollParentOf(element: HTMLElement): HTMLElement | null {
  for (
    let parent = element.parentElement;
    parent;
    parent = parent.parentElement
  ) {
    if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return null;
}

function keepCaretAbove(entry: HTMLElement, controls: HTMLElement) {
  const selection = window.getSelection();
  if (!selection?.rangeCount || !entry.contains(selection.anchorNode)) return;
  const distance = caretScrollDistance(
    selection.getRangeAt(0).getBoundingClientRect().bottom,
    controls.getBoundingClientRect().top,
  );
  if (distance) scrollParentOf(entry)?.scrollBy({ top: distance });
}

function useControlsClearance(
  content: React.RefObject<HTMLElement | null>,
  controls: HTMLElement | null,
) {
  React.useLayoutEffect(() => {
    const entry = content.current;
    if (!entry || !controls) return;
    const clear = () => {
      entry.style.scrollMarginBottom = `${caretMargin(controls.offsetHeight)}px`;
    };
    const liftAboveKeyboard = () => {
      const viewport = window.visualViewport;
      controls.style.bottom = viewport
        ? `${keyboardInset(window.innerHeight, viewport)}px`
        : "";
    };
    const revealCaret = () => keepCaretAbove(entry, controls);
    clear();
    liftAboveKeyboard();
    const observer = new ResizeObserver(clear);
    observer.observe(controls);
    window.visualViewport?.addEventListener("resize", liftAboveKeyboard);
    window.visualViewport?.addEventListener("scroll", liftAboveKeyboard);
    document.addEventListener("selectionchange", revealCaret);
    entry.addEventListener("input", revealCaret);
    return () => {
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", liftAboveKeyboard);
      window.visualViewport?.removeEventListener("scroll", liftAboveKeyboard);
      document.removeEventListener("selectionchange", revealCaret);
      entry.removeEventListener("input", revealCaret);
      entry.style.scrollMarginBottom = "";
    };
  }, [content, controls]);
}

export const RichTextEditor = React.forwardRef<
  RichTextEditorHandle,
  RichTextEditorProps
>((props, ref) => {
  const {
    label,
    labelledBy,
    placeholder,
    describedBy,
    theme,
    tools,
    lines = "many",
    frame = "field",
    controls = "shown",
    actions,
    className,
    onEscape,
  } = props;
  const content = React.useRef<HTMLDivElement>(null);
  const [row, setRow] = React.useState<HTMLDivElement | null>(null);
  const { editor, toolbar, empty } = useRichTextEditor(props, content);
  const [entered, setEntered] = React.useState(false);
  const shown =
    (controls === "shown" || entered) && (tools.length > 0 || Boolean(actions));
  useControlsClearance(content, row);

  React.useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        editor?.focus(undefined, { defaultSelection: "rootEnd" });
        content.current?.focus({ preventScroll: true });
      },
    }),
    [editor],
  );

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key !== "Escape" || !onEscape) return;
    event.preventDefault();
    event.stopPropagation();
    onEscape();
  }

  function onBlur(event: React.FocusEvent) {
    if (!event.currentTarget.contains(event.relatedTarget)) setEntered(false);
  }

  const entryClass = cn("block [grid-area:1/1]", FRAME_CLASS[frame], {
    [LINES_CLASS[lines]]: frame === "field",
  });

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape from the toolbar or the actions finishes as it does from the text; every control keeps its own keyboard path
    <div
      className={cn("grid min-w-0 grid-cols-[minmax(0,1fr)]", className)}
      onBlur={onBlur}
      onFocus={() => setEntered(true)}
      onKeyDown={onKeyDown}
    >
      <div
        aria-describedby={describedBy}
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        aria-multiline={lines === "many"}
        aria-placeholder={placeholder}
        className={cn(entryClass, theme.root)}
        contentEditable
        ref={content}
        role="textbox"
        suppressContentEditableWarning
      />
      {empty && placeholder && (
        <p
          aria-hidden="true"
          className={cn(
            entryClass,
            theme.root,
            "pointer-events-none border-transparent bg-transparent text-placeholder-soft outline-transparent",
          )}
        >
          {placeholder}
        </p>
      )}
      {shown && (
        <div className={CONTROLS_ROW_CLASS} ref={setRow}>
          {tools.length > 0 && (
            <Toolbar
              editor={editor}
              label={label}
              state={toolbar}
              tools={tools}
            />
          )}
          {actions && (
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-4">
              {actions}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
RichTextEditor.displayName = "RichTextEditor";
