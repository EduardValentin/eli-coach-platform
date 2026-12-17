import type {
  ClientIdentity,
  VersionDocument,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { ProgramDocumentContent } from "~/bounded-contexts/programs/training-programs/public/program-document";
import { presentPublishedPlan } from "~/bounded-contexts/programs/training-programs/public/program-page";

export function programDocumentContentOf(
  client: ClientIdentity,
  {
    content,
    guideTexts,
    changeNote,
    level,
    language,
    libraryExercises,
    ...plan
  }: VersionDocument,
  appAddress: string,
): ProgramDocumentContent {
  return {
    plan: presentPublishedPlan(plan),
    reading: { content, guideTexts, level, language, libraryExercises },
    changeNote,
    clientName: `${client.firstName} ${client.lastName}`.trim(),
    clientFirstName: client.firstName,
    appAddress,
  };
}
