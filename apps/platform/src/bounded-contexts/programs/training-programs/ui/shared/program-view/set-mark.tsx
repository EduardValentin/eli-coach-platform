import type { SetSpec } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn, DOCUMENT_MARK_CLASS } from "~/shared/design-system/lib";

import { useDocumentWording } from "./document-wording";

type SetKind = SetSpec["kind"];

/** `spoken` names the set for assistive technology only; `written` also shows its name beside the mark. */
type SetMarkCaption = "spoken" | "written";

type SetMarkSize = "viewer" | "document";

const SIZE_CLASS: Record<SetMarkSize, string> = {
  viewer: "size-7 text-sm",
  document: DOCUMENT_MARK_CLASS,
};

type SetMarkProps = {
  kind: SetKind;
  number: number;
  size?: SetMarkSize;
  caption?: SetMarkCaption;
};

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

export function SetMark({
  kind,
  number,
  size = "viewer",
  caption = "spoken",
}: SetMarkProps) {
  const { sets } = useDocumentWording();
  const warmUp = kind === "warm-up";

  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full border border-control-border-soft font-semibold tabular-nums",
          SIZE_CLASS[size],
          {
            "border-dashed text-set-warm-up": warmUp,
            "text-text-primary": !warmUp,
          },
        )}
      >
        {warmUp ? sets.warmUpMark : number}
      </span>
      {caption === "written" ? (
        <WrittenCaption kind={kind} number={number} />
      ) : (
        <span className="sr-only">
          {warmUp ? sets.warmUpSetNumber(number) : sets.setNumber(number)}
        </span>
      )}
    </>
  );
}
