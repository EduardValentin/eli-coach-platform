import { z } from "zod";

const TIME_ZONE_MAX_LENGTH = 64;

export const programPublicationRequestSchema = z.strictObject({
  updatedAt: z.iso.datetime(),
  timeZone: z.string().min(1).max(TIME_ZONE_MAX_LENGTH),
});

export const programPublishedAnswerSchema = z.strictObject({
  status: z.literal("published"),
  redirectTo: z.string(),
});

const programPublicationRefusalSchema = z.discriminatedUnion("code", [
  z.strictObject({ code: z.literal("no-blocks") }),
  z.strictObject({
    code: z.enum([
      "foundation-not-first",
      "starts-with-deload",
      "consecutive-deloads",
      "sessions-without-exercises",
      "empty-cardio-day",
    ]),
    blockId: z.string(),
  }),
  z.strictObject({
    code: z.literal("start-date-not-reached"),
    opensAt: z.iso.datetime(),
  }),
  z.strictObject({ code: z.literal("coaching-ended") }),
]);

export const programPublicationRefusedAnswerSchema = z.strictObject({
  error: z.literal("refused"),
  refusals: z.array(programPublicationRefusalSchema),
});

export const PROGRAM_PUBLICATION_ERRORS = [
  "changed-elsewhere",
  "not-a-draft",
  "no-program",
] as const;

export const programPublicationErrorSchema = z.strictObject({
  error: z.enum(PROGRAM_PUBLICATION_ERRORS),
});

export const programDraftDiscardedAnswerSchema = z.strictObject({
  status: z.literal("discarded"),
  redirectTo: z.string(),
});

export const PROGRAM_DRAFT_DISCARD_ERRORS = [
  "not-a-draft",
  "no-program",
] as const;

export const programDraftDiscardErrorSchema = z.strictObject({
  error: z.enum(PROGRAM_DRAFT_DISCARD_ERRORS),
});

export type ProgramPublicationRefusal = z.infer<
  typeof programPublicationRefusalSchema
>;

export type PublishProblems =
  | { kind: "refused"; refusals: ProgramPublicationRefusal[] }
  | { kind: "changed-elsewhere" };

// A draft published or discarded on another screen leaves nothing here to
// publish, so the builder reads it as changed elsewhere, as its saves do.
export const publishAnswerReaders = {
  savedAnswer: programPublishedAnswerSchema,
  refusedAnswer: z.union([
    programPublicationRefusedAnswerSchema.transform(({ refusals }) => ({
      problems: { kind: "refused", refusals } satisfies PublishProblems,
    })),
    programPublicationErrorSchema
      .refine(({ error }) => error !== "no-program")
      .transform(() => ({
        problems: { kind: "changed-elsewhere" } satisfies PublishProblems,
      })),
  ]),
};

export const discardAnswerReaders = {
  savedAnswer: programDraftDiscardedAnswerSchema,
  refusedAnswer: programDraftDiscardErrorSchema
    .refine(({ error }) => error === "not-a-draft")
    .transform(() => ({ problems: "not-a-draft" as const })),
};
