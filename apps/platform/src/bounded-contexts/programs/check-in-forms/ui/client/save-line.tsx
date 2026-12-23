import { cn } from "~/shared/design-system/lib";
import { Alert, InlineProblem } from "~/shared/design-system/primitives";
import { useState, type Ref } from "react";

import { CHECK_IN_FORM_COPY } from "./check-in-form-copy";
import type { SaveState } from "./unfinished-form-sync";

type SaveSlotProps = {
  state: SaveState;
  problem: string | null;
  ref: Ref<HTMLDivElement>;
};

type Heard = {
  state: SaveState;
  savedOnce: boolean;
  failing: boolean;
  text: string;
  count: number;
};

function SaveLine({ state }: { state: SaveState }) {
  switch (state) {
    case "idle":
      return null;
    case "saving":
    case "saved":
      return (
        <p className="text-caption font-medium text-text-secondary">
          {state === "saving"
            ? CHECK_IN_FORM_COPY.saving
            : CHECK_IN_FORM_COPY.saved}
        </p>
      );
    case "unsaved":
      return <InlineProblem>{CHECK_IN_FORM_COPY.notSaved}</InlineProblem>;
  }
}

export function saveSlotIsFilled(slot: {
  state: SaveState;
  problem: string | null;
}): boolean {
  return slot.problem !== null || slot.state !== "idle";
}

export function SaveSlot({ problem, ref, state }: SaveSlotProps) {
  const filled = saveSlotIsFilled({ problem, state });

  return (
    <div
      className={cn("flex min-h-10 items-center", {
        "sticky top-[calc(env(safe-area-inset-top)+4rem)] z-10 bg-surface-page lg:top-0":
          filled,
        "justify-end px-6 sm:px-8 lg:px-10": problem === null,
        "py-2": problem !== null,
      })}
      ref={ref}
    >
      {problem === null ? (
        <SaveLine state={state} />
      ) : (
        <Alert className="w-full">{problem}</Alert>
      )}
    </div>
  );
}

function heardAfter(heard: Heard, state: SaveState): Heard {
  const said = (text: string) => ({ text, count: heard.count + 1 });

  if (state === "unsaved") {
    return {
      ...heard,
      ...said(CHECK_IN_FORM_COPY.notSaved),
      state,
      failing: true,
    };
  }
  if (state === "saved" && (!heard.savedOnce || heard.failing)) {
    return {
      ...heard,
      ...said(CHECK_IN_FORM_COPY.saved),
      state,
      savedOnce: true,
      failing: false,
    };
  }

  return { ...heard, state };
}

/** A trailing no-break space on every other one, so a sentence said twice still changes the live region. */
function spokenOf(heard: Heard): string {
  return heard.count % 2 === 1 || heard.count === 0
    ? heard.text
    : `${heard.text}\u00A0`;
}

export function SaveAnnouncement({
  silent,
  state,
}: {
  silent: boolean;
  state: SaveState;
}) {
  const [heard, setHeard] = useState<Heard>({
    state,
    savedOnce: false,
    failing: false,
    text: "",
    count: 0,
  });

  if (!silent && state !== heard.state) setHeard(heardAfter(heard, state));

  return (
    <p className="sr-only" role="status">
      {silent ? "" : spokenOf(heard)}
    </p>
  );
}
