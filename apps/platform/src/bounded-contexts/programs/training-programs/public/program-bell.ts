import { z } from "zod";

import type { ProgramPublicationOrder } from "~/bounded-contexts/programs/training-programs/domain/program";

export const PROGRAM_BELL_KINDS = {
  published: "program.published",
} as const;

export const programPublishedFactsSchema = z.object({
  publication: z.enum(["first", "later"]),
}) satisfies z.ZodType<{ publication: ProgramPublicationOrder }>;

export function programPublishedOnceKey(published: {
  programId: string;
  versionNumber: number;
}): string {
  return `program:${published.programId}:version:${published.versionNumber}:published`;
}
