import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";

import type { TemplateParagraph, TextPart } from "./program-text";

const DASH_LEAD = /^—\s+/;
const ORDERED_ITEM = /^\d+\.\s+/;
const EMPHASIS = /(\*\*[^*]+\*\*|\*[^*]+\*)/;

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
  list: DASH_LEAD,
  ordered: ORDERED_ITEM,
};

function listKindOf(paragraph: TemplateParagraph): ListKind | null {
  if (paragraph.lead !== undefined) return null;
  if (DASH_LEAD.test(paragraph.body)) return "list";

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

export const TEMPLATE_TEXT_CLASSES = {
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
            {run.items.map((item, itemIndex) => (
              <li key={itemIndex}>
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

function TermList({
  paragraphs,
}: {
  paragraphs: readonly TemplateParagraph[];
}) {
  return (
    <dl className="max-w-xl divide-y divide-border-subtle text-base">
      {paragraphs.map((paragraph, index) => (
        <div key={index} className="grid gap-0.5 py-2.5 first:pt-0 last:pb-0">
          <dt className="font-semibold text-text-primary">{paragraph.lead}</dt>
          <dd className="text-text-primary">
            <Emphasised text={paragraph.body.replace(DASH_LEAD, "")} />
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
