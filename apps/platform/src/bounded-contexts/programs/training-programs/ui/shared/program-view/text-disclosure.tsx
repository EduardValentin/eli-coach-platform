import { Slot } from "radix-ui";
import {
  createContext,
  useContext,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

import { cn } from "~/shared/design-system/lib";

import { DAY_GUTTER_CLASS } from "./day-layout";
import { InlineTextButton } from "./inline-text-button";
import type { TextPart } from "./program-text";
import { TextParts, type HeadingLevel } from "./text-parts";

type GroupState = {
  isOpen: (value: string) => boolean;
  idOf: (value: string, part: "trigger" | "panel") => string;
  toggle: (value: string) => void;
};

const GroupContext = createContext<GroupState | null>(null);

function useGroup(): GroupState {
  const group = useContext(GroupContext);
  if (!group) {
    throw new Error("A disclosure needs a TextDisclosureGroup around it.");
  }

  return group;
}

/** `single` keeps one panel of the group open at a time; `multiple` lets each open on its own. */
type DisclosureType = "single" | "multiple";

function toggled(
  open: ReadonlySet<string>,
  value: string,
  type: DisclosureType,
): ReadonlySet<string> {
  if (open.has(value)) {
    return new Set([...open].filter((other) => other !== value));
  }

  return type === "single" ? new Set([value]) : new Set([...open, value]);
}

type TextDisclosureGroupProps = { type?: DisclosureType; children: ReactNode };

export function TextDisclosureGroup({
  type = "single",
  children,
}: TextDisclosureGroupProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const baseId = useId();

  const group: GroupState = {
    isOpen: (value) => open.has(value),
    idOf: (value, part) => `${baseId}-${value}-${part}`,
    toggle: (value) => setOpen((current) => toggled(current, value, type)),
  };

  return (
    <GroupContext.Provider value={group}>{children}</GroupContext.Provider>
  );
}

export function useDisclosureOpen(value: string): boolean {
  return useGroup().isOpen(value);
}

type DisclosurePartProps = { value: string; children: ReactElement };

/** Gives the caller's button the trigger's id, state and toggle. */
export function DisclosureTrigger({ value, children }: DisclosurePartProps) {
  const group = useGroup();
  const open = group.isOpen(value);

  return (
    <Slot.Root
      id={group.idOf(value, "trigger")}
      aria-expanded={open}
      aria-controls={open ? group.idOf(value, "panel") : undefined}
      data-state={open ? "open" : "closed"}
      onClick={() => group.toggle(value)}
    >
      {children}
    </Slot.Root>
  );
}

/** The caller's element as the panel its trigger controls, rendered only while open. */
export function DisclosureContent({ value, children }: DisclosurePartProps) {
  const group = useGroup();
  if (!group.isOpen(value)) return null;

  return <Slot.Root id={group.idOf(value, "panel")}>{children}</Slot.Root>;
}

export function TextDisclosureTrigger({
  value,
  children,
}: {
  value: string;
  children: ReactNode;
}) {
  return (
    <DisclosureTrigger value={value}>
      <InlineTextButton trailing="disclosure">{children}</InlineTextButton>
    </DisclosureTrigger>
  );
}

/** The surface the panel opens on: on a `subtle` band it takes the base surface, so it still stands apart. */
type PanelHost = "base" | "subtle";

const PANEL_SURFACE_CLASS: Record<PanelHost, string> = {
  base: "bg-surface-subtle",
  subtle: "bg-surface-base",
};

/** The inset the panel's text shares with what stands above it: the day's rows, or the week card's details. */
type PanelGutter = "day" | "week";

const PANEL_GUTTER_CLASS: Record<PanelGutter, string> = {
  day: DAY_GUTTER_CLASS,
  week: "px-4",
};

type DisclosurePanelProps = {
  value: string;
  host?: PanelHost;
  gutter?: PanelGutter;
  children: ReactNode;
};

/** A full-width band under its trigger, named by it. */
export function DisclosurePanel({
  value,
  host = "base",
  gutter = "day",
  children,
}: DisclosurePanelProps) {
  const group = useGroup();

  return (
    <DisclosureContent value={value}>
      <section
        aria-labelledby={group.idOf(value, "trigger")}
        className={cn(
          "border-y border-border-subtle py-4 @3xl:py-5",
          PANEL_GUTTER_CLASS[gutter],
          PANEL_SURFACE_CLASS[host],
        )}
      >
        {children}
      </section>
    </DisclosureContent>
  );
}

type TextDisclosurePanelProps = {
  value: string;
  parts: readonly TextPart[];
  headingLevel: HeadingLevel;
  host?: PanelHost;
  gutter?: PanelGutter;
};

export function TextDisclosurePanel({
  value,
  parts,
  headingLevel,
  host,
  gutter,
}: TextDisclosurePanelProps) {
  if (parts.length === 0) return null;

  return (
    <DisclosurePanel gutter={gutter} host={host} value={value}>
      <TextParts headingLevel={headingLevel} parts={parts} />
    </DisclosurePanel>
  );
}
