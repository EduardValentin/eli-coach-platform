import {
  useEffect,
  useId,
  useState,
  type ComponentPropsWithoutRef,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { cn } from "~/shared/design-system/lib";
import {
  InlineProblem,
  Input,
  UnitInput,
  type FieldEmphasis,
  type FieldUnit,
} from "~/shared/design-system/primitives";

import { ChangedMark } from "./changed-mark";
import { warnBeforeUnload } from "./leave-warning";
import { COUNT_PROBLEM, parseCount } from "./row-fields";

/** `compact` tightens the field below the set-line container width, for four figures across a phone. */
type FieldDensity = "default" | "compact";

const DENSITY_CLASS: Record<FieldDensity, string> = {
  default: "",
  compact: "@max-set-line:px-1 @max-set-line:text-center",
};

/** `changed` reads semibold with the changed mark; `none` reads as a plain value. A field given a mark keeps room for it either way. */
type FieldMark = "changed" | "none";

/** `all-on-focus` selects the value on focus, so typing replaces it. */
type FieldSelection = "all-on-focus" | "none";

/** An `inside` suffix lies over the field's right end, so the field carries no changed mark and no density there. */
type SuffixProps =
  | {
      suffixPlacement?: "outside";
      suffix?: string;
      mark?: FieldMark;
      density?: FieldDensity;
      emphasis?: never;
    }
  | {
      suffixPlacement: "inside";
      suffix: FieldUnit;
      mark?: never;
      density?: never;
      emphasis?: FieldEmphasis;
    };

type RowTextFieldProps<Value> = SuffixProps & {
  label: string;
  value: Value;
  format: (value: Value) => string;
  parse: (text: string) => Value | null;
  /** A field with several limits names the one the refused text broke. */
  problem: string | ((refusedText: string) => string);
  /** A saved value that no longer fits: marks the field while no text is refused. */
  standingProblem?: string;
  onCommit: (value: Value) => void;
  /** A refused text gave way to the value the field already had, so nothing was committed. */
  onRefusalCleared?: () => void;
  onLeave?: () => void;
  id?: string;
  type?: "number" | "text";
  inputMode?: "numeric" | "decimal" | "text";
  placeholder?: string;
  className?: string;
  description?: string;
  describedBy?: string;
  disabled?: boolean;
  problemRole?: "alert";
  commitOn?: "change" | "blur";
  selection?: FieldSelection;
};

type RowTextFieldParts = {
  field: ReactNode;
  problem: ReactNode;
  /** The text the field holds and did not save. */
  refusedText: string | null;
};

function selectAll(event: FocusEvent<HTMLInputElement>) {
  event.currentTarget.select();
}

export function useRowTextField<Value>({
  label,
  value,
  format,
  parse,
  problem,
  standingProblem,
  onCommit,
  onRefusalCleared,
  onLeave,
  suffix,
  suffixPlacement,
  emphasis,
  id,
  type = "text",
  inputMode,
  placeholder,
  className,
  description,
  describedBy,
  disabled,
  problemRole,
  commitOn = "change",
  mark,
  selection = "none",
  density = "default",
}: RowTextFieldProps<Value>): RowTextFieldParts {
  const formatted = format(value);
  const [text, setText] = useState(formatted);
  const [shown, setShown] = useState(formatted);
  const [refusedText, setRefusedText] = useState<string | null>(null);
  const refused = refusedText !== null;
  const shownProblem = problemShown();
  const invalid = shownProblem !== undefined;
  const [unsettled, setUnsettled] = useState(false);
  useEffect(() => {
    if (!unsettled) return;
    window.addEventListener("beforeunload", warnBeforeUnload);

    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [unsettled]);
  const problemId = useId();
  const suffixId = useId();
  const descriptionId = useId();
  const outsideSuffix = suffixPlacement === "inside" ? undefined : suffix;
  const describedByIds = [
    outsideSuffix ? suffixId : "",
    description ? descriptionId : "",
    describedBy ?? "",
    invalid ? problemId : "",
  ]
    .filter((describingId) => describingId !== "")
    .join(" ");
  if (formatted !== shown) {
    setShown(formatted);
    setText(formatted);
    setRefusedText(null);
    setUnsettled(false);
  }

  function problemShown(): string | undefined {
    if (refusedText === null) return standingProblem;

    return typeof problem === "string" ? problem : problem(refusedText);
  }

  function commit(parsed: Value) {
    setRefusedText(null);
    setShown(format(parsed));
    onCommit(parsed);
  }

  function change(raw: string) {
    setText(raw);
    if (commitOn === "blur") {
      setUnsettled(true);
      return;
    }
    const parsed = parse(raw);
    if (parsed !== null) commit(parsed);
  }

  function settle(raw: string) {
    const parsed = parse(raw);
    setRefusedText(parsed === null ? raw : null);
    setUnsettled(false);
    if (parsed === null) return;
    setText(format(parsed));
    if (commitOn !== "blur") return;
    if (format(parsed) !== shown) commit(parsed);
    else if (refused) onRefusalCleared?.();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (commitOn !== "blur") return;
    if (event.key === "Enter") settle(text);
    if (event.key === "Escape") {
      setText(shown);
      setRefusedText(null);
      setUnsettled(false);
      if (refused) onRefusalCleared?.();
    }
  }

  const inputProps: ComponentPropsWithoutRef<typeof Input> = {
    "aria-describedby": describedByIds || undefined,
    "aria-invalid": invalid ? true : undefined,
    "aria-label": label,
    autoCapitalize: "off",
    autoComplete: "off",
    autoCorrect: "off",
    disabled,
    id,
    inputMode: inputMode ?? (type === "number" ? "numeric" : undefined),
    min: type === "number" ? 1 : undefined,
    onBlur: () => {
      settle(text);
      onLeave?.();
    },
    onChange: (event) => change(event.target.value),
    onFocus: selection === "all-on-focus" ? selectAll : undefined,
    onKeyDown,
    placeholder,
    spellCheck: false,
    type,
    value: text,
  };
  const input =
    suffixPlacement === "inside" ? (
      <UnitInput
        {...inputProps}
        className={className}
        emphasis={emphasis}
        unit={suffix}
      />
    ) : (
      <Input
        {...inputProps}
        className={cn(
          "tabular-nums",
          DENSITY_CLASS[density],
          { "font-semibold": mark === "changed" },
          className,
        )}
      />
    );

  return {
    field: (
      <span className="flex items-center gap-1">
        {mark ? (
          <span className="relative flex min-w-0 grow">
            {input}
            {mark === "changed" && <ChangedMark placement="corner" />}
          </span>
        ) : (
          input
        )}
        {outsideSuffix && (
          <span
            className="min-w-8 text-xs whitespace-nowrap text-text-secondary"
            id={suffixId}
          >
            {outsideSuffix.trim()}
          </span>
        )}
        {description && (
          <span className="sr-only" id={descriptionId}>
            {description}
          </span>
        )}
      </span>
    ),
    problem: invalid ? (
      <InlineProblem id={problemId} role={problemRole}>
        {shownProblem}
      </InlineProblem>
    ) : null,
    refusedText,
  };
}

export function RowTextField<Value>(props: RowTextFieldProps<Value>) {
  const { field, problem } = useRowTextField(props);

  return (
    <div className="grid gap-1">
      {field}
      {problem}
    </div>
  );
}

type CountFieldProps = Pick<
  RowTextFieldProps<number>,
  "label" | "value" | "onCommit" | "suffix" | "className"
>;

export function CountField(field: CountFieldProps) {
  return (
    <RowTextField
      format={String}
      parse={parseCount}
      problem={COUNT_PROBLEM}
      type="number"
      {...field}
    />
  );
}
