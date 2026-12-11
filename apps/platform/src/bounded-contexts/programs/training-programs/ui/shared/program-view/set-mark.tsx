import type { SetSpec } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn } from "~/shared/design-system/lib";

type SetKind = SetSpec["kind"];

/** `spoken` names the set for assistive technology only; `written` also shows its name beside the mark. */
type SetMarkCaption = "spoken" | "written";

type SetMarkProps = { kind: SetKind; number: number; caption?: SetMarkCaption };

function WrittenCaption({ kind, number }: { kind: SetKind; number: number }) {
  if (kind === "working") {
    return (
      <span className="text-sm whitespace-nowrap text-text-primary">{`Set ${number}`}</span>
    );
  }

  return (
    <span className="text-sm whitespace-nowrap text-text-primary">
      Warm-up<span className="sr-only">{` set ${number}`}</span>
    </span>
  );
}

export function SetMark({ kind, number, caption = "spoken" }: SetMarkProps) {
  const warmUp = kind === "warm-up";

  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-control-border-soft text-sm font-semibold tabular-nums",
          {
            "border-dashed text-set-warm-up": warmUp,
            "text-text-primary": !warmUp,
          },
        )}
      >
        {warmUp ? "W" : number}
      </span>
      {caption === "written" ? (
        <WrittenCaption kind={kind} number={number} />
      ) : (
        <span className="sr-only">
          {warmUp ? `Warm-up set ${number}` : `Set ${number}`}
        </span>
      )}
    </>
  );
}
