import { useSaveFetcher, type SaveOutcome } from "~/shared/design-system/lib";
import {
  Button,
  buttonVariants,
  InlineProblem,
} from "~/shared/design-system/primitives";
import { useState } from "react";
import { Link, useNavigate, useRevalidator } from "react-router";

import {
  programBuilderPath,
  programVersionStartPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { NextVersionOffer } from "~/bounded-contexts/programs/training-programs/public/program-page";
import { versionStartAnswerReaders } from "~/bounded-contexts/programs/training-programs/public/program-version-start";

export type NextVersionPlacement = "page-header" | "card-footer" | "week-panel";

const BUTTON_SIZES = {
  "page-header": "md",
  "card-footer": "sm",
  "week-panel": "sm",
} as const satisfies Record<NextVersionPlacement, "sm" | "md">;

/** The footer is already a wrapping row, so its problem takes a line of its own there; elsewhere the button and its problem stack, aligned to the button's side. */
const STACK_CLASSES: Record<NextVersionPlacement, string | null> = {
  "page-header": "grid justify-items-start gap-2 md:justify-items-end",
  "card-footer": null,
  "week-panel": "grid justify-items-center gap-2",
};

type StartRefusal = "coaching-ended" | "nothing-published";

type StartVersionProps = {
  clientId: string;
  placement: NextVersionPlacement;
  onRefused?: () => void;
};

function StartVersion({ clientId, placement, onRefused }: StartVersionProps) {
  const navigate = useNavigate();
  const { revalidate } = useRevalidator();
  const [failed, setFailed] = useState(false);

  const settle = (outcome: SaveOutcome<StartRefusal>) => {
    if (outcome.status === "saved") {
      void navigate(outcome.redirectTo);
      return;
    }
    if (outcome.status === "refused") {
      void revalidate();
      onRefused?.();
      return;
    }
    setFailed(true);
  };

  const { save, saving: starting } = useSaveFetcher({
    target: { action: programVersionStartPath(clientId), method: "post" },
    ...versionStartAnswerReaders,
    onSettled: settle,
  });

  function start() {
    setFailed(false);
    save({});
  }

  const stack = STACK_CLASSES[placement];
  const action = (
    <>
      <Button
        aria-busy={starting || undefined}
        aria-disabled={starting || undefined}
        onClick={start}
        size={BUTTON_SIZES[placement]}
        variant="primary"
      >
        {starting ? "Starting…" : "New version"}
      </Button>
      {failed && (
        <InlineProblem
          className={stack ? undefined : "basis-full justify-end"}
          data-parity="next-version-problem"
          role="alert"
        >
          The new version wasn’t started. Try again.
        </InlineProblem>
      )}
    </>
  );

  return stack ? <div className={stack}>{action}</div> : action;
}

type NextVersionActionProps = StartVersionProps & { offer: NextVersionOffer };

export function NextVersionAction({ offer, ...props }: NextVersionActionProps) {
  switch (offer) {
    case "none":
      return null;
    case "continue-draft":
      return (
        <Link
          className={buttonVariants({
            size: BUTTON_SIZES[props.placement],
            variant: "primary",
          })}
          to={programBuilderPath(props.clientId)}
        >
          Continue draft
        </Link>
      );
    case "new-version":
      return <StartVersion {...props} />;
  }
}
