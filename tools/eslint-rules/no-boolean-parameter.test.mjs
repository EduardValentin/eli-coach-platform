import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, it } from "vitest";

import rule from "./no-boolean-parameter.mjs";

RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tsParser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const booleanParameter = { messageId: "booleanParameter" };

ruleTester.run("no-boolean-parameter", rule, {
  valid: [
    "function publish(plan: Plan) {}",
    "function Card({ compact }: { compact: boolean }) {}",
    "const names = flags.filter((flag) => flag);",
    "function isReady(): boolean { return true; }",
    "items.forEach((open: boolean) => log(open));",
    "const view = <Dialog onOpenChange={(open: boolean) => setOpen(open)} />;",
    "type Props = { onOpenChange: (open: boolean) => void };",
    "interface Props { onOpenChange(open: boolean): void }",
    "class Plan { set archived(value: boolean) {} }",
    "const handlers = { onChange: (checked: boolean) => {} };",
    "function publish(plan: Plan, flag: boolean | string) {}",
    "items.forEach(function (open: boolean) { log(open); });",
    "const plans = { set archived(value: boolean) {} };",
    "interface Toggle { (open: boolean): void }",
  ],
  invalid: [
    "function publish(plan: Plan, draft: boolean) {}",
    "function publish(plan: Plan, draft?: boolean) {}",
    "function publish(plan: Plan, draft: boolean | undefined) {}",
    "function publish(plan: Plan, draft = false) {}",
    "const publish = (draft: boolean) => {};",
    "const publish = function (draft: boolean) {};",
    "class Plans { publish(draft: boolean) {} }",
    "const plans = { publish(draft: boolean) {} };",
    "declare function publish(draft: boolean): void;",
    "class Plans { constructor(private readonly enabled: boolean) {} }",
    "function handleOpenChange(isOpen: boolean) {}",
    "function publish(plan: Plan, draft: boolean | null) {}",
    "function publish(plan: Plan, draft: boolean = false) {}",
    "class Plans { constructor(enabled: boolean) {} }",
  ].map((code) => ({ code, errors: [booleanParameter] })),
});

ruleTester.run("no-boolean-parameter overloads", rule, {
  valid: [],
  invalid: [
    {
      code: "declare function publish(draft: boolean): void; declare function publish(draft: boolean, plan: Plan): void;",
      errors: [booleanParameter, booleanParameter],
    },
    {
      code: "class Plans { publish(draft: boolean): void; publish(draft: boolean, plan: Plan): void {} }",
      errors: [booleanParameter, booleanParameter],
    },
  ],
});
