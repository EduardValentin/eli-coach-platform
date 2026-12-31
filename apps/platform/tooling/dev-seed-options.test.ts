import { expect, it } from "vitest";
import { seedOptions } from "./dev-seed-options";

it("can prepare a coach without creating a client", () => {
  expect(seedOptions(["--coach"])).toEqual({ coach: true });
});

it.each([
  "onboarding",
  "awaiting-review",
  "in-review",
  "needs-details",
  "approved",
  "active",
])("accepts a client in %s", (client) => {
  expect(seedOptions(["--client", client])).toEqual({ client });
});

it.each([
  ["approved", "draft"],
  ["active", "published"],
])("can give an %s client a %s program", (client, program) => {
  expect(seedOptions(["--client", client, "--program", program])).toEqual({
    client,
    program,
  });
});

it.each([
  "",
  "--client unknown",
  "--client approved --program unknown",
  "--coach --program draft",
  "--client onboarding --program published",
  "--database other",
])("rejects invalid setup %s", (input) => {
  expect(() => seedOptions(input.split(" ").filter(Boolean))).toThrow();
});
