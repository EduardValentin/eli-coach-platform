import { buttonVariants } from "~/shared/design-system/primitives";
import { Link } from "react-router";

import {
  PROGRAM_EYEBROW,
  PROGRAM_READY_LABEL,
  PROGRAM_READY_LINE,
  SEE_MY_PROGRAM_LABEL,
} from "./program-status-copy";
import { ProgramStatusFrame } from "./program-status-frame";

type ProgramReadyCardProps = {
  programHref: string;
};

export function ProgramReadyCard({ programHref }: ProgramReadyCardProps) {
  return (
    <ProgramStatusFrame
      eyebrow={PROGRAM_EYEBROW}
      label={PROGRAM_READY_LABEL}
      line={PROGRAM_READY_LINE}
    >
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link
          className={buttonVariants({
            size: "sm",
            variant: "primary",
            width: "full-below-sm",
          })}
          to={programHref}
        >
          {SEE_MY_PROGRAM_LABEL}
        </Link>
      </div>
    </ProgramStatusFrame>
  );
}
