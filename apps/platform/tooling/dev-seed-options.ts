import { parseArgs } from "node:util";
import { z } from "zod";

const options = z.object({
  coach: z.boolean().optional(),
  client: z
    .enum([
      "onboarding",
      "awaiting-review",
      "in-review",
      "needs-details",
      "approved",
      "active",
    ])
    .optional(),
  program: z.enum(["draft", "published"]).optional(),
});

export function seedOptions(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      coach: { type: "boolean" },
      client: { type: "string" },
      program: { type: "string" },
    },
  });
  const result = options.safeParse(values);
  if (!result.success || (!values.coach && !values.client)) {
    throw new Error(
      "Choose --coach or a supported --client state. See pnpm dev:seed --help.",
    );
  }
  if (
    values.program &&
    values.client !== "approved" &&
    values.client !== "active"
  ) {
    throw new Error("A program requires --client approved or --client active.");
  }
  if (result.data.client === "active") {
    if (result.data.program === "draft")
      throw new Error("An active client needs a published program.");
    result.data.program = "published";
  }
  return result.data;
}
