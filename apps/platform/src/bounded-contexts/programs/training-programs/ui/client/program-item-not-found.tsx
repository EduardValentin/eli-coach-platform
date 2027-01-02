import { SearchX } from "lucide-react";
import type { RefObject } from "react";
import { Link } from "react-router";

import { EmptyState, PortalPageHeader } from "~/shared/design-system/portal";
import { buttonVariants } from "~/shared/design-system/primitives";

import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";

type ProgramItemNotFoundProps = {
  pageTitle: string;
  message: string;
  heading: RefObject<HTMLHeadingElement | null>;
};

export function ProgramItemNotFound({
  pageTitle,
  message,
  heading,
}: ProgramItemNotFoundProps) {
  return (
    <div>
      <PortalPageHeader title={pageTitle} headingRef={heading} />
      <EmptyState
        icon={SearchX}
        title={message}
        description="It may have changed since your program was shared. Your program always has the latest."
        action={
          <Link
            to={CLIENT_PROGRAM_PATH}
            className={buttonVariants({ size: "sm" })}
          >
            Go to your program
          </Link>
        }
      />
    </div>
  );
}
