import { EmptyState } from "~/shared/design-system/portal";
import { buttonVariants } from "~/shared/design-system/primitives";
import { ClipboardList } from "lucide-react";
import { Link } from "react-router";

import { programSetupPath } from "~/bounded-contexts/programs/training-programs/public/paths";
import type { NoProgramStanding } from "~/bounded-contexts/programs/training-programs/public/program-page";
import { possessivePronoun } from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";

import type { ClientGender } from "./publish-refusal-list";

type NoProgramStateProps = {
  standing: NoProgramStanding;
  gender: ClientGender;
  clientId: string;
};

export function NoProgramState({
  standing,
  gender,
  clientId,
}: NoProgramStateProps) {
  const her = possessivePronoun(gender);

  switch (standing) {
    case "waiting":
      return (
        <EmptyState
          description={`The program opens once ${her.lower} answers are approved.`}
          icon={ClipboardList}
          title="No program yet"
        />
      );
    case "ready-to-build":
      return (
        <EmptyState
          action={
            <Link
              className={buttonVariants({ size: "sm", variant: "primary" })}
              to={programSetupPath(clientId)}
            >
              Build program
            </Link>
          }
          description={`Build it from ${her.lower} profile.`}
          icon={ClipboardList}
          title="No program yet"
        />
      );
    case "coaching-ended":
      return (
        <EmptyState
          description={`${her.capitalised} coaching has ended.`}
          icon={ClipboardList}
          title="No program"
        />
      );
  }
}
