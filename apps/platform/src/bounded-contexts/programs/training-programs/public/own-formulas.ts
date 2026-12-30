import type {
  OwnFormula,
  OwnFormulaDraftInput,
  OwnFormulaDraftProblems,
  OwnFormulaNumbers,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import { z } from "zod";

export type OwnFormulaView = OwnFormulaNumbers & { id: string; name: string };

export const ownFormulaRequestSchema = z.object({
  name: z.string(),
  weightMultiplier: z.number(),
  heightMultiplier: z.number(),
  ageMultiplier: z.number(),
  constant: z.number(),
}) satisfies z.ZodType<OwnFormulaDraftInput>;

export type OwnFormulaRequest = z.infer<typeof ownFormulaRequestSchema>;

export const ownFormulaSavedAnswerSchema = z.object({
  status: z.literal("saved"),
  formula: ownFormulaRequestSchema.extend({
    id: z.string(),
  }) satisfies z.ZodType<OwnFormulaView>,
});

export const ownFormulaDeletedAnswerSchema = z.object({
  status: z.literal("deleted"),
});

const numberProblemSchema = z.enum(["out-of-range", "too-precise"]).optional();

const ownFormulaProblemsSchema = z.object({
  name: z.enum(["missing", "too-long", "taken"]).optional(),
  weightMultiplier: numberProblemSchema,
  heightMultiplier: numberProblemSchema,
  ageMultiplier: numberProblemSchema,
  constant: numberProblemSchema,
}) satisfies z.ZodType<OwnFormulaDraftProblems>;

export const ownFormulaProblemsAnswerSchema = z.object({
  problems: ownFormulaProblemsSchema,
});

export const ownFormulaNotFoundAnswerSchema = z.object({
  status: z.literal("not-found"),
});

export function presentOwnFormula(formula: OwnFormula): OwnFormulaView {
  const {
    id,
    name,
    weightMultiplier,
    heightMultiplier,
    ageMultiplier,
    constant,
  } = formula.toSnapshot();

  return {
    id,
    name,
    weightMultiplier,
    heightMultiplier,
    ageMultiplier,
    constant,
  };
}
