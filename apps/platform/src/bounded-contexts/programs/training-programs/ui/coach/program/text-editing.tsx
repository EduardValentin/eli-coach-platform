import { Pencil } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
} from "react";

import { cn, DOCUMENT_TERM_CLASS } from "~/shared/design-system/lib";
import { Button, IconActionButton } from "~/shared/design-system/primitives";
import {
  RichTextEditor,
  type RichTextEditorHandle,
  type RichTextTheme,
  type RichTextTool,
} from "~/shared/design-system/rich-text-editor";

import {
  isChangedFromStandard,
  isOptionalText,
  isWritten,
  textKindOf,
  textOf,
  type ProgramTexts,
  type ProgramTextTarget,
  type TextKind,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  DocumentEditingProvider,
  DOCUMENT_TYPOGRAPHY,
  DocumentHeading,
  OptionalMark,
  type DocumentEditing,
  type DocumentTypography,
  type HeadingLevel,
  type TextSlotLabel,
  type TextSlotProps,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-editing";
import { useDocumentWording } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import { TEMPLATE_TEXT_CLASSES } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-parts";

import { PROGRAM_TEXT_FORMAT } from "./program-text-format";
import { ChangedMark } from "./changed-mark";
import { textHint, textName } from "./text-copy";

type TextEditingValue = {
  texts: ProgramTexts;
  client: { firstName: string };
  onWrite: (target: ProgramTextTarget, text: string) => void;
  onReset: (target: ProgramTextTarget, onUndone: () => void) => void;
};

const TextEditingContext = createContext<TextEditingValue | null>(null);

const TOOLS: Record<TextKind, readonly RichTextTool[]> = {
  plain: [],
  paragraphs: ["bold", "italic", "list"],
  titled: ["heading", "bold", "italic", "list"],
};

const EDIT_ACTION_CLASS =
  "float-right ml-2 flex flex-row-reverse items-center gap-2 sheet:absolute sheet:right-[calc(8mm-1rem)] sheet:ml-0 sheet:flex-col";

const CHANGED_TEXT = "Changed from the standard text";

type FocusTarget = "editor" | "edit" | "label" | "restore" | null;

function useTextEditing(): TextEditingValue {
  const value = useContext(TextEditingContext);
  if (!value)
    throw new Error("An editable text stands only inside TextEditingProvider");

  return value;
}

/** The editor reads its theme once, when it is created, so a slot keeps one theme for as long as its type stays the same. */
function useEditorTheme(
  override: Partial<DocumentTypography> | undefined,
): RichTextTheme {
  const { body, heading } = { ...DOCUMENT_TYPOGRAPHY, ...override };

  return useMemo(
    () => ({
      root: cn(TEMPLATE_TEXT_CLASSES.body, body),
      heading,
      list: TEMPLATE_TEXT_CLASSES.list,
      bold: TEMPLATE_TEXT_CLASSES.lead,
      italic: "italic",
    }),
    [body, heading],
  );
}

function EmptyLabel({
  id,
  label,
  optional,
}: {
  id: string;
  label: TextSlotLabel;
  optional: boolean;
}) {
  const optionalMark = optional && <OptionalMark />;
  const className = label.className ?? DOCUMENT_TERM_CLASS;
  if (label.level) {
    return (
      <DocumentHeading
        className={className}
        id={id}
        level={label.level}
        tabIndex={-1}
      >
        {label.lang ? <span lang={label.lang}>{label.text}</span> : label.text}
        {optionalMark}
      </DocumentHeading>
    );
  }

  return (
    <p className={className} id={id} lang={label.lang} tabIndex={-1}>
      {label.text}
      {optionalMark}
    </p>
  );
}

/** After Undo the text may be open, closed or emptied, so focus goes to whichever of its controls is there now. */
function restoredFocus(slot: { open: boolean; written: boolean }): FocusTarget {
  if (slot.open) return "editor";

  return slot.written ? "edit" : "label";
}

/** Focus that moves to another place on the page, not inside the slot and not away from the window. */
function crossesSlotEdge(event: FocusEvent<HTMLElement>): boolean {
  const other = event.relatedTarget;
  if (other instanceof Node && event.currentTarget.contains(other))
    return false;

  return other !== null || document.hasFocus();
}

function EditableTextSlot({
  target,
  label,
  labelledBy,
  className,
  typography,
  leadSeparator,
  children,
}: TextSlotProps) {
  const { texts, client, onWrite, onReset } = useTextEditing();
  const { language } = useDocumentWording();
  const [open, setOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const editor = useRef<RichTextEditorHandle>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const focusNext = useRef<FocusTarget>(null);
  const restoringFocus = useRef(false);
  const theme = useEditorTheme(typography);
  const ownLabelId = useId();
  const changedId = useId();
  const text = textOf(texts, target);
  const name = textName(target);
  const kind = textKindOf(target);
  const written = isWritten(text);
  const changed = isChangedFromStandard(texts, target);
  const describedBy = changed ? changedId : undefined;
  const labelId = labelledBy ?? (written ? undefined : ownLabelId);

  useEffect(() => {
    const next =
      focusNext.current === "restore"
        ? restoredFocus({ open, written })
        : focusNext.current;
    restoringFocus.current = true;
    if (next === "editor") editor.current?.focus();
    if (next === "edit") editButton.current?.focus();
    if (next === "label" && labelId) document.getElementById(labelId)?.focus();
    restoringFocus.current = false;
    focusNext.current = null;
  }, [open, focusRequest, labelId, written]);

  function start() {
    focusNext.current = "editor";
    setOpen(true);
  }

  function finish() {
    focusNext.current = written ? "edit" : "label";
    setOpen(false);
    setFocusRequest((request) => request + 1);
  }

  function restoreFocus() {
    focusNext.current = "restore";
    setFocusRequest((request) => request + 1);
  }

  function reset() {
    editor.current?.focus();
    onReset(target, restoreFocus);
  }

  const changedText = changed && (
    <span className="sr-only" id={changedId} lang="en">
      {CHANGED_TEXT}
    </span>
  );

  if (!open && written) {
    return (
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- pressing the printed text is a shortcut for the pointer; the edit button is the keyboard's way in
      <div
        className={cn(
          "flow-root cursor-text rounded-field outline-offset-4 hover:outline hover:outline-control-border-soft",
          className,
        )}
        onClick={start}
      >
        {changedText}
        <div className={EDIT_ACTION_CLASS} lang="en">
          <IconActionButton
            aria-describedby={describedBy}
            hint="Edit"
            icon={Pencil}
            label={`Edit ${name}`}
            onClick={(event) => {
              event.stopPropagation();
              start();
            }}
            ref={editButton}
            tone="muted"
          />
          {changed && <ChangedMark placement="inline" />}
        </div>
        {children(text)}
      </div>
    );
  }

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the slot only follows focus and the pointer into its text box to show the controls; the text box and the controls keep their own keyboard path
    <div
      className={cn(
        "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5",
        className,
      )}
      onBlur={(event) => {
        if (crossesSlotEdge(event)) setOpen(false);
      }}
      onFocus={(event) => {
        if (
          !restoringFocus.current &&
          event.target.getAttribute("role") === "textbox"
        )
          setOpen(true);
      }}
      onPointerDown={() => setOpen(true)}
    >
      {changedText}
      {!written && !labelledBy && (
        <EmptyLabel
          id={ownLabelId}
          label={label ?? { text: name, lang: "en" }}
          optional={isOptionalText(target)}
        />
      )}
      <div className="relative min-w-0">
        <RichTextEditor
          actions={
            <>
              {changed && (
                <Button
                  lang="en"
                  onClick={reset}
                  size="xs"
                  type="button"
                  variant="ghost"
                >
                  Reset <span className="max-sm:sr-only">to standard text</span>
                </Button>
              )}
              <Button
                lang="en"
                onClick={finish}
                size="xs"
                type="button"
                variant="outline"
              >
                Done <span className="sr-only">{`editing ${name}`}</span>
              </Button>
            </>
          }
          controls={open ? "shown" : "hidden"}
          describedBy={describedBy}
          format={PROGRAM_TEXT_FORMAT}
          frame={written ? "outline" : "field"}
          label={name}
          labelledBy={labelId}
          leadSeparator={leadSeparator}
          lines={kind === "plain" ? "one" : "many"}
          onChange={(value) => {
            onWrite(target, value);
            setOpen(true);
          }}
          onEscape={finish}
          placeholder={textHint(target, client, language)}
          ref={editor}
          theme={theme}
          tools={TOOLS[kind]}
          value={text}
        />
        {changed && <ChangedMark placement="corner" />}
      </div>
    </div>
  );
}

const EDITING: DocumentEditing = { Slot: EditableTextSlot };

/** The program's texts become editable where the document prints them; each change is written as she types. */
export function TextEditingProvider({
  texts,
  client,
  topLevel,
  onWrite,
  onReset,
  children,
}: TextEditingValue & { topLevel: HeadingLevel; children: ReactNode }) {
  const value = useMemo(
    () => ({ texts, client, onWrite, onReset }),
    [texts, client, onWrite, onReset],
  );

  return (
    <TextEditingContext.Provider value={value}>
      <DocumentEditingProvider editing={EDITING} topLevel={topLevel}>
        {children}
      </DocumentEditingProvider>
    </TextEditingContext.Provider>
  );
}
