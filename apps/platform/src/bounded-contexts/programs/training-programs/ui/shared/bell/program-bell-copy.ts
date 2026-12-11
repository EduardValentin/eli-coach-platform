import { COACH_DISPLAY_NAME } from "~/shared/brand";

import {
  PROGRAM_BELL_KINDS,
  programPublishedFactsSchema,
} from "~/bounded-contexts/programs/training-programs/public/program-bell";
import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";

type BellItem = {
  kind: string;
  facts: Readonly<Record<string, string | number>>;
};

type DescribedProgramNotification = {
  title: string;
  line: string;
  href: string;
};

export function describeProgramNotification(
  notification: BellItem,
): DescribedProgramNotification | null {
  if (notification.kind !== PROGRAM_BELL_KINDS.published) {
    return null;
  }

  const facts = programPublishedFactsSchema.safeParse(notification.facts);

  if (!facts.success) {
    return null;
  }

  return facts.data.publication === "first"
    ? {
        title: "Your program is ready",
        line: `${COACH_DISPLAY_NAME} published your program.`,
        href: CLIENT_PROGRAM_PATH,
      }
    : {
        title: "Your program was updated",
        line: `${COACH_DISPLAY_NAME} published changes to your program.`,
        href: CLIENT_PROGRAM_PATH,
      };
}
