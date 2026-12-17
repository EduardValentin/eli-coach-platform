import type {
  ClientIdentity,
  VersionDocument,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { ProgramDocumentContent } from "~/bounded-contexts/programs/training-programs/public/program-document";
import { presentProgramPlan } from "~/bounded-contexts/programs/training-programs/public/program-page";

export function programDocumentContentOf(
  client: ClientIdentity,
  { content, level, language, libraryExercises, ...plan }: VersionDocument,
  appAddress: string,
): ProgramDocumentContent {
  return {
    plan: presentProgramPlan({ ...plan, now: plan.plan.publishedAt }),
    reading: { content, level, language, libraryExercises },
    clientName: `${client.firstName} ${client.lastName}`.trim(),
    clientFirstName: client.firstName,
    appAddress,
  };
}
