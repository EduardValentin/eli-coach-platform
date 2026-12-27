import type {
  SwapGroup,
  SwapGroupDraftInput,
  SwapGroupDraftProblems,
  SwapGroupSnapshot,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import { z } from "zod";

export type SwapGroupView = Pick<SwapGroupSnapshot, "id" | "name" | "foodIds">;

export const swapGroupRequestSchema = z.object({
  name: z.string(),
  foodIds: z.array(z.string()),
}) satisfies z.ZodType<SwapGroupDraftInput>;

export type SwapGroupRequest = z.infer<typeof swapGroupRequestSchema>;

export const swapGroupSavedAnswerSchema = z.object({
  status: z.literal("saved"),
  swapGroupId: z.string(),
});

export const swapGroupDeletedAnswerSchema = z.object({
  status: z.literal("deleted"),
});

const swapGroupProblemsSchema = z.object({
  name: z.enum(["missing", "too-long", "taken"]).optional(),
  foodIds: z.enum(["unknown"]).optional(),
}) satisfies z.ZodType<SwapGroupDraftProblems>;

export const swapGroupProblemsAnswerSchema = z.object({
  problems: swapGroupProblemsSchema,
});

export const swapGroupNotFoundAnswerSchema = z.object({
  status: z.literal("not-found"),
});

export function presentSwapGroup(group: SwapGroup): SwapGroupView {
  const { id, name, foodIds } = group.toSnapshot();

  return { id, name, foodIds };
}
