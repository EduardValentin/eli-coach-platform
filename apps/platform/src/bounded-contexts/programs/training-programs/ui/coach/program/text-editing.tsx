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
  DocumentHeading,
  useDocumentTypography,
  type DocumentEditing,
  type DocumentTypography,
  type HeadingLevel,
  type TextSlotLabel,
  type TextSlotProps,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-editing";
import { TEMPLATE_TEXT_CLASSES } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-parts";

import { PROGRAM_TEXT_FORMAT } from "./program-text-format";
import { textHint, textName } from "./text-copy";

type TextEditingValue = {
  texts: ProgramTexts;
  client: { firstName: string };
  onWrite: (target: ProgramTextTarget, text: string) => void;
};

const TextEditingContext = createContext<TextEditingValue | null>(null);

const TOOLS: Record<TextKind, readonly RichTextTool[]> = {
  plain: [],
  paragraphs: ["bold", "italic", "list"],
  titled: ["heading", "bold", "italic", "list"],
};

const EDIT_ACTION_CLASS =
  "float-right ml-2 sheet:absolute sheet:right-[calc(8mm-1rem)] sheet:ml-0";

type FocusTarget = "editor" | "edit" | "label" | null;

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
  const { body, heading } = { ...useDocumentTypography(), ...override };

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
  const content = (
    <>
      {label.text}
      {optional && (
        <>
          {" "}
          <span className="font-normal">(optional)</span>
        </>
      )}
    </>
  );
  const className = label.className ?? DOCUMENT_TERM_CLASS;
  if (label.level) {
    return (
      <DocumentHeading
        className={className}
        id={id}
        level={label.level}
        tabIndex={-1}
      >
        {content}
      </DocumentHeading>
    );
  }

  return (
    <p className={className} id={id} tabIndex={-1}>
      {content}
    </p>
  );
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
  const { texts, client, onWrite } = useTextEditing();
  const [open, setOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const editor = useRef<RichTextEditorHandle>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const focusNext = useRef<FocusTarget>(null);
  const restoringFocus = useRef(false);
  const theme = useEditorTheme(typography);
  const ownLabelId = useId();
  const text = textOf(texts, target);
  const name = textName(target);
  const kind = textKindOf(target);
  const written = isWritten(text);
  const labelId = labelledBy ?? (written ? undefined : ownLabelId);

  useEffect(() => {
    const next = focusNext.current;
    restoringFocus.current = true;
    if (next === "editor") editor.current?.focus();
    if (next === "edit") editButton.current?.focus();
    if (next === "label" && labelId) document.getElementById(labelId)?.focus();
    restoringFocus.current = false;
    focusNext.current = null;
  }, [open, focusRequest, labelId]);

  function start() {
    focusNext.current = "editor";
    setOpen(true);
  }

  function finish() {
    focusNext.current = written ? "edit" : "label";
    setOpen(false);
    setFocusRequest((request) => request + 1);
  }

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
        <div className={EDIT_ACTION_CLASS}>
          <IconActionButton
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
      {!written && !labelledBy && (
        <EmptyLabel
          id={ownLabelId}
          label={label ?? { text: name }}
          optional={isOptionalText(target)}
        />
      )}
      <RichTextEditor
        actions={
          <Button onClick={finish} size="xs" type="button" variant="outline">
            Done <span className="sr-only">{`editing ${name}`}</span>
          </Button>
        }
        controls={open ? "shown" : "hidden"}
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
        placeholder={textHint(target, client)}
        ref={editor}
        theme={theme}
        tools={TOOLS[kind]}
        value={text}
      />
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
  children,
}: TextEditingValue & { topLevel: HeadingLevel; children: ReactNode }) {
  const value = useMemo(
    () => ({ texts, client, onWrite }),
    [texts, client, onWrite],
  );

  return (
    <TextEditingContext.Provider value={value}>
      <DocumentEditingProvider editing={EDITING} topLevel={topLevel}>
        {children}
      </DocumentEditingProvider>
    </TextEditingContext.Provider>
  );
}
