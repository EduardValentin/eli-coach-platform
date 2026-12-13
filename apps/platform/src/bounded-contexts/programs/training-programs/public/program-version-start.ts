import { z } from "zod";

const PROGRAM_VERSION_START_REFUSALS = [
  "coaching-ended",
  "nothing-published",
] as const;

export type ProgramVersionStartRefusal =
  (typeof PROGRAM_VERSION_START_REFUSALS)[number];

export const programVersionStartedAnswerSchema = z.strictObject({
  status: z.literal("started"),
  redirectTo: z.string(),
});

export const PROGRAM_VERSION_START_ERRORS = [
  ...PROGRAM_VERSION_START_REFUSALS,
  "no-program",
] as const;

export const programVersionStartErrorSchema = z.strictObject({
  error: z.enum(PROGRAM_VERSION_START_ERRORS),
});

export const versionStartAnswerReaders = {
  savedAnswer: programVersionStartedAnswerSchema,
  refusedAnswer: z
    .strictObject({ error: z.enum(PROGRAM_VERSION_START_REFUSALS) })
    .transform(({ error }) => ({ problems: error })),
};
