## Design Source of Truth

The design system in `apps/platform/src/shared/design-system/` is the source of truth for how the app looks.

## Sources of Truth

- `PRD.md`: product behavior, business rules, and canonical vocabulary. Rename vocabulary when the PRD changes; never create synonyms.

Before implementing from a ticket, PRD, or branch: fetch `origin/main`, inspect the referenced commit or file, and restart stale previews. Never rely on memory, screenshots, or stale servers.

In a git worktree, copy `.env`, `.env.e2e` and `.env.postgres` from the main checkout before running anything; `.env.example` placeholders fail at startup.

## Project Stage

Live product on a production environment (PROD, `https://evoa.fit`).

- PROD data is never dropped, recreated, or rewritten by hand. Change it only through migrations and application code.
- Every migration keeps the previous release working: add first, remove in a later release. 
- LOCAL and TEST databases may still be dropped and recreated at will.
- For code that is not schema, prefer the simplest change over the compatible one. No compatibility shims, dual-write paths, or staged rollouts.

## Delivery

- Track work in the Linear Eli Coach Platform project. Prefix every commit with the issue ID (`GEN-123 …`). Ad hoc work without an issue omits the prefix; 

Run `pnpm check:static` before every commit; 

Before claiming completion or opening a PR:

```bash
pnpm validate
pnpm test:lighthouse
```

## Code

- Comments explain non-obvious reasons, not what the code does.
- Formatting belongs to Prettier (`pnpm format`); 
- At most three parameters per function; an options object beyond that. No boolean parameters: expose separate named operations.
- Names use the product's vocabulary: they state what a thing is or does, not how it is implemented.
- A function created to serve one class is a private method of that class. A module exists only when it has two or more consumers. - No production code whose only purpose is to serve a test.
- Tailwind-first UI. Prefer primitives and semantic tokens over raw colors, arbitrary typography, or repeated spacing, radius, and shadow values. Build conditional classes with `cn` object entries, not template interpolation or nested ternaries.


## Tests

- Test suites never account for infrastructure differences (URL prefix, environment, host layout).
- Backend unit and integration tests live in separate files. Unit tests mock dependencies. Integration tests mock nothing.
- Integration tests assert behaviour through an endpoint in the aplication, not by instantiating intermediary objects.
- Frontend unit and UI integration tests live in separate files; UI integration filenames include `ui-integration` and render real components. Frontend API traffic goes through the public request path and MSW. Never stub `fetch`, mock API hooks, or bypass routes.
- Avoid full e2e runs. Run the complete e2e specs only for the areas an implementation directly affects (`pnpm test:e2e <spec files>`), and only the critical path for everything else (`pnpm test:e2e --grep @critical`).

## QA Testing

If a QA agent performs manual testing on the application using playwright scripts. Then the QA agent must first inspect our e2e testing suite and configuration to understand the current shape, and integrate it's scripts cleanly into our e2e suite.

To sign in to the local app through Clerk, do what `apps/platform/e2e/support/fixtures.ts` does: call `setupClerkTestingToken({ page })` from `@clerk/testing/playwright` before navigating, and use a `<name>+clerk_test@evoa.fit` address with the one-time code `424242`. Delete the Clerk users you create when done (`apps/platform/e2e/support/clerk-users.ts`).
