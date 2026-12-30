import { Plus } from "lucide-react";
import * as React from "react";
import { flushSync } from "react-dom";

import { cn } from "../lib/cn";
import { FIELD_FRAME_CLASS } from "./field-frame";
import { Popover, PopoverAnchor, PopoverContent } from "./popover";
import { RemovableChip } from "./removable-chip";

type TagSuggestion = { kind: "existing" | "create"; tag: string };

type RelatedWords = Readonly<Record<string, readonly string[]>>;

type NewTags = "allowed" | "refused" | "when-unmatched";

type TagChoices = {
  chosen: readonly string[];
  newTags: NewTags;
  relatedWords: RelatedWords;
  vocabulary: readonly string[];
};

type TagInputProps = {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-labelledby"?: string;
  chosenLabel?: string;
  id?: string;
  maxLength: number;
  newTags?: NewTags;
  onChange: (tags: string[]) => void;
  onTextChange?: (text: string) => void;
  onTextRefused?: () => void;
  placeholder?: string;
  relatedWords?: RelatedWords;
  suggestionsLabel?: string;
  value: readonly string[];
  vocabulary: readonly string[];
};

const NO_RELATED_WORDS: RelatedWords = {};

function normalizeTag(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

function sameTag(one: string, other: string): boolean {
  return normalizeTag(one).toLowerCase() === normalizeTag(other).toLowerCase();
}

function hasTag(tags: readonly string[], tag: string): boolean {
  return tags.some((existing) => sameTag(existing, tag));
}

function relatedWordsOf(
  tag: string,
  relatedWords: RelatedWords,
): readonly string[] {
  return Object.hasOwn(relatedWords, tag) ? relatedWords[tag] : [];
}

function resolveTag(text: string, choices: TagChoices): string | null {
  const tag = normalizeTag(text);
  if (tag.length === 0) return null;

  const named = [...choices.chosen, ...choices.vocabulary].find((existing) =>
    sameTag(existing, tag),
  );
  if (named !== undefined) return named;

  const related = choices.vocabulary.filter((candidate) =>
    relatedWordsOf(candidate, choices.relatedWords).some((word) =>
      sameTag(word, tag),
    ),
  );
  if (related.length === 1) return related[0];

  return takesAsNewTag(tag, choices) ? tag : null;
}

function withTag(tags: readonly string[], tag: string): string[] {
  return hasTag(tags, tag) ? [...tags] : [...tags, normalizeTag(tag)];
}

function withoutTag(tags: readonly string[], tag: string): string[] {
  return tags.filter((existing) => !sameTag(existing, tag));
}

function compareTags(one: string, other: string): number {
  return one.localeCompare(other, undefined, { sensitivity: "base" });
}

function suggestionRank(
  tag: string,
  needle: string,
  relatedWords: RelatedWords,
): number | null {
  const name = tag.toLowerCase();
  const words = relatedWordsOf(tag, relatedWords).map((word) =>
    word.toLowerCase(),
  );

  if (name.startsWith(needle)) return 0;
  if (words.some((word) => word.startsWith(needle))) return 1;
  if ([name, ...words].some((word) => word.includes(needle))) return 2;

  return null;
}

function tagSuggestions(query: string, choices: TagChoices): string[] {
  const needle = normalizeTag(query).toLowerCase();

  return choices.vocabulary
    .filter((tag) => !hasTag(choices.chosen, tag))
    .flatMap((tag) => {
      const rank = suggestionRank(tag, needle, choices.relatedWords);
      return rank === null ? [] : [{ rank, tag }];
    })
    .sort(
      (one, other) => one.rank - other.rank || compareTags(one.tag, other.tag),
    )
    .map(({ tag }) => tag);
}

function takesAsNewTag(text: string, choices: TagChoices): boolean {
  if (choices.newTags !== "when-unmatched")
    return choices.newTags === "allowed";

  return tagSuggestions(text, { ...choices, chosen: [] }).length === 0;
}

function optionsFor(text: string, choices: TagChoices): TagSuggestion[] {
  const existing = tagSuggestions(text, choices).map((tag): TagSuggestion => ({
    kind: "existing",
    tag,
  }));
  const tag = normalizeTag(text);
  const creatable =
    tag.length > 0 &&
    !hasTag(choices.vocabulary, tag) &&
    !hasTag(choices.chosen, tag) &&
    takesAsNewTag(tag, choices);

  return creatable ? [...existing, { kind: "create", tag }] : existing;
}

type SuggestionOptionProps = {
  active: boolean;
  id: string;
  onChoose: () => void;
  onHover: () => void;
  suggestion: TagSuggestion;
};

function SuggestionOption({
  active,
  id,
  onChoose,
  onHover,
  suggestion,
}: SuggestionOptionProps) {
  return (
    <div
      aria-selected={active}
      className={cn(
        "flex cursor-default items-center gap-2 rounded-tile px-2 py-1.5 text-sm text-text-primary select-none",
        {
          "bg-primary-soft text-primary outline-2 -outline-offset-2 outline-focus-ring":
            active,
        },
      )}
      id={id}
      onMouseDown={(event) => {
        event.preventDefault();
        onChoose();
      }}
      onMouseMove={onHover}
      role="option"
      tabIndex={-1}
    >
      {suggestion.kind === "create" ? (
        <>
          <Plus
            aria-hidden="true"
            className="size-4 shrink-0 text-text-secondary"
          />
          <span className="truncate">Create “{suggestion.tag}”</span>
        </>
      ) : (
        <span className="truncate">{suggestion.tag}</span>
      )}
    </div>
  );
}

export const TagInput = React.forwardRef<HTMLInputElement, TagInputProps>(
  (
    {
      "aria-describedby": describedBy,
      "aria-invalid": invalid,
      "aria-labelledby": labelledBy,
      chosenLabel = "Chosen tags",
      id,
      maxLength,
      newTags = "allowed",
      onChange,
      onTextChange,
      onTextRefused,
      placeholder,
      relatedWords = NO_RELATED_WORDS,
      suggestionsLabel = "Tag suggestions",
      value,
      vocabulary,
    },
    ref,
  ) => {
    const listboxId = React.useId();
    const optionIdPrefix = React.useId();
    const frame = React.useRef<HTMLDivElement>(null);
    const entry = React.useRef<HTMLInputElement | null>(null);
    const mousePressed = React.useRef(false);
    const leftDuringMousePress = React.useRef(false);
    const [text, setText] = React.useState("");
    const [expanded, setExpanded] = React.useState(false);
    const [activeIndex, setActiveIndex] = React.useState(-1);
    const choices: TagChoices = {
      chosen: value,
      newTags,
      relatedWords,
      vocabulary,
    };
    const options = optionsFor(text, choices);
    const shown = expanded && options.length > 0;
    const active = shown ? options[activeIndex] : undefined;

    React.useEffect(() => {
      if (!shown) return;

      const collapseBeforeTheDialogHearsEscape = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        setExpanded(false);
      };
      window.addEventListener(
        "keydown",
        collapseBeforeTheDialogHearsEscape,
        true,
      );

      return () =>
        window.removeEventListener(
          "keydown",
          collapseBeforeTheDialogHearsEscape,
          true,
        );
    }, [shown]);

    const setEntry = (node: HTMLInputElement | null) => {
      entry.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    };

    const replaceText = (next: string) => {
      setText(next);
      if (next !== text) onTextChange?.(next);
    };

    const choose = (tag: string) => {
      onChange(withTag(value, tag));
      replaceText("");
      setActiveIndex(-1);
    };

    const removeFromChip = (tag: string) => {
      onChange(withoutTag(value, tag));
      entry.current?.focus();
      setExpanded(false);
    };

    const chooseTagInText = (): boolean => {
      const tag = resolveTag(text, choices);
      if (tag === null) return false;
      choose(tag);
      return true;
    };

    const settleText = () => {
      if (!chooseTagInText() && normalizeTag(text).length > 0) {
        onTextRefused?.();
      }
    };

    const chooseTagLeftDuringMousePress = React.useEffectEvent(chooseTagInText);
    const settleTextLeftDuringMousePress = React.useEffectEvent(settleText);

    // Refusing text can move the page, so a press that takes focus away refuses
    // only once its click has landed. A tag is chosen just before the click, so
    // the click's own handler sees it. Mouse events, not pointer events: a touch
    // takes focus away in its emulated mousedown.
    React.useEffect(() => {
      if (newTags === "allowed") return;

      let settling: number | undefined;
      const noteMousePress = (event: MouseEvent) => {
        if (event.button === 0) mousePressed.current = true;
      };
      const settleOnceTheClickHasLanded = () => {
        mousePressed.current = false;
        if (!leftDuringMousePress.current) return;
        leftDuringMousePress.current = false;
        settling = window.setTimeout(() => {
          settling = undefined;
          settleTextLeftDuringMousePress();
        }, 0);
      };
      const chooseBeforeTheClickLands = () => {
        if (settling === undefined) return;
        if (!flushSync(() => chooseTagLeftDuringMousePress())) return;
        window.clearTimeout(settling);
        settling = undefined;
      };
      window.addEventListener("mousedown", noteMousePress, true);
      window.addEventListener("mouseup", settleOnceTheClickHasLanded, true);
      window.addEventListener("click", chooseBeforeTheClickLands, true);

      return () => {
        window.removeEventListener("mousedown", noteMousePress, true);
        window.removeEventListener(
          "mouseup",
          settleOnceTheClickHasLanded,
          true,
        );
        window.removeEventListener("click", chooseBeforeTheClickLands, true);
        window.clearTimeout(settling);
      };
    }, [newTags]);

    const leaveField = () => {
      setExpanded(false);
      if (mousePressed.current) leftDuringMousePress.current = true;
      else settleText();
    };

    const changeText = (next: string) => {
      replaceText(next);
      setExpanded(true);
      setActiveIndex(normalizeTag(next).length > 0 ? 0 : -1);
    };

    const moveActive = (step: 1 | -1) => {
      if (!shown) {
        setExpanded(true);
        setActiveIndex(step === 1 ? 0 : options.length - 1);
        return;
      }
      setActiveIndex(
        (current) => (current + step + options.length) % options.length,
      );
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
      const hasText = normalizeTag(text).length > 0;

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        moveActive(event.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (event.key === "Enter" && (active || hasText)) {
        event.preventDefault();
        if (active) choose(active.tag);
        else settleText();
        return;
      }
      if (event.key === ",") {
        event.preventDefault();
        settleText();
        return;
      }
      if (event.key === "Backspace" && text.length === 0 && value.length > 0) {
        onChange(withoutTag(value, value[value.length - 1]));
      }
    };

    const focusEntry = (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.target !== frame.current) return;
      event.preventDefault();
      entry.current?.focus();
      setExpanded(true);
    };

    return (
      <Popover
        onOpenChange={(open) => {
          if (!open) setExpanded(false);
        }}
        open={shown}
      >
        <PopoverAnchor asChild>
          <div
            className={cn(
              FIELD_FRAME_CLASS,
              "flex min-h-(--size-control-md) min-w-0 cursor-text flex-wrap items-center gap-x-4 gap-y-6 px-3 py-1.5 text-base focus-within:border-focus-ring md:text-sm",
              { "border-feedback-danger": invalid === true },
            )}
            data-field-frame=""
            onMouseDown={focusEntry}
            ref={frame}
            role="presentation"
          >
            {value.length > 0 && (
              <ul aria-label={chosenLabel} className="contents">
                {value.map((tag) => (
                  <RemovableChip
                    key={tag}
                    label={tag}
                    onRemove={() => removeFromChip(tag)}
                    removeLabel={`Remove ${tag}`}
                  />
                ))}
              </ul>
            )}
            <input
              aria-activedescendant={
                active
                  ? `${optionIdPrefix}-${options.indexOf(active)}`
                  : undefined
              }
              aria-autocomplete="list"
              aria-controls={shown ? listboxId : undefined}
              aria-describedby={describedBy}
              aria-expanded={shown}
              aria-invalid={invalid}
              aria-labelledby={labelledBy}
              autoComplete="off"
              className="h-8 min-w-24 flex-1 bg-transparent text-base text-text-primary outline-none placeholder:text-placeholder-soft md:text-sm"
              data-field-entry=""
              enterKeyHint="enter"
              id={id}
              maxLength={maxLength}
              onBlur={leaveField}
              onChange={(event) => changeText(event.target.value)}
              onClick={() => setExpanded(true)}
              onFocus={() => setExpanded(normalizeTag(text).length === 0)}
              onKeyDown={handleKeyDown}
              placeholder={value.length === 0 ? placeholder : undefined}
              ref={setEntry}
              role="combobox"
              type="text"
              value={text}
            />
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          className="max-h-[min(16rem,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) p-1"
          onCloseAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (frame.current?.contains(event.target as Node)) {
              event.preventDefault();
            }
          }}
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <div aria-label={suggestionsLabel} id={listboxId} role="listbox">
            {options.map((option, index) => (
              <SuggestionOption
                active={index === activeIndex}
                id={`${optionIdPrefix}-${index}`}
                key={`${option.kind}-${option.tag}`}
                onChoose={() => choose(option.tag)}
                onHover={() => setActiveIndex(index)}
                suggestion={option}
              />
            ))}
          </div>
        </PopoverContent>
      </Popover>
    );
  },
);

TagInput.displayName = "TagInput";
