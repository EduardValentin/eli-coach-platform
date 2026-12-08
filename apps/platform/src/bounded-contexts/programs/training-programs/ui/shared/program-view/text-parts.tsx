import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";

/** One paragraph of a program text; a bold opening phrase is its `lead`. */
export type TemplateParagraph = { lead?: string; body: string };

/** A text as it is placed in the program, under its heading when it has one. */
export type TextPart = {
  heading: string | null;
  paragraphs: TemplateParagraph[];
};

type ParsedTemplate = { title: string; paragraphs: TemplateParagraph[] };

const HEADING_LINE = /^\*\*([^*]+)\*\*$/;
const LEAD_LINE = /^\*\*([^*]+)\*\*\s+(.+)$/;
const LIST_ITEM = /^—\s+/;
const ORDERED_ITEM = /^\d+\.\s+/;
const EMPHASIS = /(\*\*[^*]+\*\*|\*[^*]+\*)/;

function paragraphOf(line: string): TemplateParagraph {
  const lead = LEAD_LINE.exec(line);

  return lead ? { lead: lead[1], body: lead[2] } : { body: line };
}

/** A bold first line is the text's title; every other line is a paragraph. */
export function parseTemplate(text: string): ParsedTemplate {
  const lines = text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => line.trim());
  const heading = HEADING_LINE.exec(lines[0] ?? "");
  const body = heading ? lines.slice(1) : lines;

  return { title: heading?.[1] ?? "", paragraphs: body.map(paragraphOf) };
}

export function Emphasised({ text }: { text: string }) {
  return text.split(EMPHASIS).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }

    return part;
  });
}

type ListKind = "list" | "ordered";
type TextRun =
  | { kind: "paragraph"; paragraph: TemplateParagraph }
  | { kind: ListKind; items: string[] };

const ITEM_MARKERS: Record<ListKind, RegExp> = {
  list: LIST_ITEM,
  ordered: ORDERED_ITEM,
};

function listKindOf(paragraph: TemplateParagraph): ListKind | null {
  if (paragraph.lead !== undefined) return null;
  if (LIST_ITEM.test(paragraph.body)) return "list";

  return ORDERED_ITEM.test(paragraph.body) ? "ordered" : null;
}

function runsOf(paragraphs: readonly TemplateParagraph[]): TextRun[] {
  const runs: TextRun[] = [];
  for (const paragraph of paragraphs) {
    const previous = runs.at(-1);
    const kind = listKindOf(paragraph);
    if (kind === null) {
      runs.push({ kind: "paragraph", paragraph });
    } else if (previous?.kind === kind) {
      previous.items.push(paragraph.body.replace(ITEM_MARKERS[kind], ""));
    } else {
      runs.push({
        kind,
        items: [paragraph.body.replace(ITEM_MARKERS[kind], "")],
      });
    }
  }

  return runs;
}

const TEMPLATE_TEXT_CLASSES = {
  body: "max-w-prose space-y-3 text-sm leading-relaxed text-text-primary",
  list: "list-disc space-y-1.5 pl-5 marker:text-text-label",
  ordered:
    "list-decimal space-y-1.5 pl-5 marker:font-semibold marker:tabular-nums",
  lead: "font-semibold text-text-primary",
};

function Paragraph({ paragraph }: { paragraph: TemplateParagraph }) {
  return (
    <p>
      {paragraph.lead && (
        <span className={TEMPLATE_TEXT_CLASSES.lead}>{paragraph.lead}</span>
      )}
      {paragraph.lead && " "}
      <Emphasised text={paragraph.body} />
    </p>
  );
}

type TemplateBodyProps = {
  paragraphs: readonly TemplateParagraph[];
  className?: string;
};

export function TemplateBody({ paragraphs, className }: TemplateBodyProps) {
  return (
    <div className={cn(TEMPLATE_TEXT_CLASSES.body, className)}>
      {runsOf(paragraphs).map((run, index) => {
        if (run.kind === "paragraph") {
          return <Paragraph key={index} paragraph={run.paragraph} />;
        }
        const List = run.kind === "ordered" ? "ol" : "ul";

        return (
          <List key={index} className={TEMPLATE_TEXT_CLASSES[run.kind]}>
            {run.items.map((item) => (
              <li key={item}>
                <Emphasised text={item} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}

/** Several paragraphs that each open with a term read as a list of terms. */
function isTermList(paragraphs: readonly TemplateParagraph[]): boolean {
  return (
    paragraphs.length > 1 &&
    paragraphs.every((paragraph) => paragraph.lead !== undefined)
  );
}

const TERM_DASH = /^—\s+/;

function TermList({
  paragraphs,
}: {
  paragraphs: readonly TemplateParagraph[];
}) {
  return (
    <dl className="max-w-xl divide-y divide-border-subtle text-base">
      {paragraphs.map((paragraph) => (
        <div
          key={paragraph.lead}
          className="grid gap-0.5 py-2.5 first:pt-0 last:pb-0"
        >
          <dt className="font-semibold text-text-primary">{paragraph.lead}</dt>
          <dd className="text-text-primary">
            <Emphasised text={paragraph.body.replace(TERM_DASH, "")} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export type HeadingLevel = "h3" | "h4";

type TextPartsProps = {
  parts: readonly TextPart[];
  headingLevel: HeadingLevel;
};

export function TextParts({ parts, headingLevel }: TextPartsProps) {
  const Heading = headingLevel;

  return (
    <div className="grid max-w-xl gap-5">
      {parts.map((part, index) => (
        <div key={part.heading ?? index} className="grid gap-2">
          {part.heading && (
            <Heading className={WIDGET_TITLE_CLASS}>{part.heading}</Heading>
          )}
          {isTermList(part.paragraphs) ? (
            <TermList paragraphs={part.paragraphs} />
          ) : (
            <TemplateBody className="text-base" paragraphs={part.paragraphs} />
          )}
        </div>
      ))}
    </div>
  );
}
