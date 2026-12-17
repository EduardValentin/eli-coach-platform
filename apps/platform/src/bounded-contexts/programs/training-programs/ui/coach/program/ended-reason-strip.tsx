import { Lock } from "lucide-react";

import type { BlockStanding } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { endedReason } from "./block-parts";

type Ended = Extract<BlockStanding, { status: "ended" }>;

/** Says when an ended block ended and why it can no longer change. */
export function EndedReasonStrip({
  id,
  firstName,
  standing,
}: {
  id?: string;
  firstName: string;
  standing: Ended;
}) {
  return (
    <p
      className="flex items-start gap-2 border-b border-border-subtle bg-surface-quiet px-4 py-2.5 text-sm text-text-secondary"
      id={id}
    >
      <Lock aria-hidden="true" className="mt-0.5 shrink-0" size={16} />
      {endedReason(firstName, standing)}
    </p>
  );
}
