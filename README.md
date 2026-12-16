# Evoa

One full-stack React Router v7 app serving three surfaces — the public site, the client portal, and the coach portal — backed by one PostgreSQL database and deployed as a single container. It is a modular monolith: the surfaces are boundaries in code, not separate deployables.

Alongside it lives a React reference prototype in [designs/react-reference-app](designs/react-reference-app).

## The Tree

```text
/apps/platform
  /db            Drizzle config, the migrations CI checks for drift, the seed
                 folder applied after them, bootstrap SQL and local database scripts
  /e2e           Playwright journeys
  /integration-test-config
                 the containers integration suites run against, the contracts
                 they serve, and how a suite spawns the built server it drives
                 — reached through ~integration-test-config
  /public        served as-is: icon, hero media
  /test-support  dev-only fixtures, never imported by production code
  /tooling       build-time tools: product covers, legal documents
  /src
    /bounded-contexts
      /<bounded-context>   operations, legal, access, scheduling, clients,
                           programs, sales: public facades, composition, routes
        /<component>       domain, adapters, public, ui, composition,
                           config and routes of one slice of work
    /shared        technical concerns with no business rule: database,
                   design-system, email, http, and the other concerns
    /surfaces      public-site, client-portal, coach-portal
    /composition-root  container, runtime environment, root middleware,
                   resource routes no surface owns
    /types         ambient type declarations
/deploy          Compose stacks, Traefik templates and non-secret settings shared by TEST and PROD
/docker          image definitions
/docs            database, secret, store-publishing, release, and web-session guides
/scripts         local development and secret helpers, plus the deploy scripts CI ships to the app hosts
/tools           boundary rules, their fixture self-tests, and the layout and deploy checks (`pnpm check:deploy-config` renders both environments' deploy files)
/designs/react-reference-app
```

## Documentation

| Document | Covers |
| --- | --- |
| [docs/architecture/](docs/architecture/conventions.md) | The architecture record; [conventions.md](docs/architecture/conventions.md) says where a file goes and what it may import |
| [AGENTS.md](AGENTS.md) | Repository operating rules for contributors and agents |
| [DESIGN.md](DESIGN.md) | Visual identity and where the design system lives |
| [PRD.md](PRD.md) | Product requirements and canonical domain vocabulary |
| [docs/](docs/) | [DATABASE.md](docs/DATABASE.md), [SECRET_MANAGEMENT.md](docs/SECRET_MANAGEMENT.md), [STORE_PUBLISHING.md](docs/STORE_PUBLISHING.md), [CLERK.md](docs/CLERK.md), [TERMS.md](docs/TERMS.md), [CLAUDE_WEB_SESSIONS.md](docs/CLAUDE_WEB_SESSIONS.md) |

Boundary rules are stated in [tools/dependency-cruiser.config.cjs](tools/dependency-cruiser.config.cjs) and published surfaces in [knip.json](knip.json). `pnpm check:boundaries` runs dependency-cruiser and then knip, directly inside `pnpm validate` and the Docker builder stage; both are proven in [tools/boundaries.test.mjs](tools/boundaries.test.mjs).

## Requirements

- pnpm `10.33.0` — never npm or yarn in the workspace
- Node `>=24.20.0 <25` — `.node-version` pins the exact version and is what CI reads; `.nvmrc` carries the same value for `nvm use` and must be kept in sync with it
- Docker, for local Postgres and the testcontainer-backed integration suites

## Setup

```bash
pnpm install
pnpm local:prepare                # create the gitignored /.env, /.env.postgres and local storage roots
pnpm docker:local:up              # start local Postgres
pnpm db:setup:local               # create the local database and roles, then apply migrations
```

`/.env` is loaded for local app startup and `/.env.postgres` by local Docker Postgres. TEST and PROD runtime secrets are not owned here — `terraform-infra` provisions them.

## Running

```bash
pnpm dev             # platform only
pnpm dev:all         # platform, local Postgres, the reference prototype, and the Stripe webhook relay when PAYMENTS_PROVIDER=stripe
pnpm start:platform  # serve the built app locally, after pnpm build
```

Local Postgres binds to `127.0.0.1:55437`. Override `LOCAL_POSTGRES_PORT` for a parallel run, and `LOCAL_POSTGRES_CONTAINER_NAME` too when another branch or project already uses the container name.

LOCAL and TEST browsers may override a persisted feature flag without changing
the database. Add `ff.<FLAG>=true` or `ff.<FLAG>=false` to any app URL; the
value applies immediately and stays in an HTTP-only browser-session cookie for
later navigation. Use `default` to remove that flag's override. Only known
flags accept overrides; anything else answers 400.

```text
http://localhost:3000/?ff.WAITLIST_MODE=false
http://localhost:3000/?ff.WAITLIST_MODE=default
http://localhost:3000/store?ff.STORE_PAID_PRODUCTS=true
```

`STORE_PAID_PRODUCTS` is the operator-controlled paid-products flag. It is seeded off, so the digital store stays free-only until it is turned on and payments are configured. The override shows paid products only when the payments provider is not `disabled`.

`FEATURE_FLAG_OVERRIDES` selects the behaviour: `browser` (the default when
`ENVIRONMENT` is `local` or `test`) or `none` (the default everywhere else).
`ENVIRONMENT=production` refuses `browser` at startup.

`COMING_SOON_MODE` (`on` or `off`) replaces every page with the coming-soon placeholder, noindexed, and answers 404 for everything but the health checks, the Clerk and Stripe webhooks and the management API. Unset, it is `on` when `ENVIRONMENT=production` and `off` elsewhere; any other value stops the server at startup. Try it locally with `COMING_SOON_MODE=on`.

Booking, store requests and the waitlist refuse a subaddressed email (`name+tag@domain`) when `ENVIRONMENT=production` and accept it on LOCAL and TEST.

One build serves any URL prefix: the server reads `APP_BASE_PATH` (default `/`) when it starts. The integration suites and the dev server serve it at `/`.

The reference prototype sits outside the pnpm workspace and uses npm on the same Node version:

```bash
cd designs/react-reference-app
npm install
npm run dev
```

## Local Payments

`PAYMENTS_PROVIDER` picks how coaching bundle checkout runs locally.

`memory` (the default in `.env.example`) needs no Stripe account: checkout skips the hosted page and lands straight on the confirmation. No webhook fires, so a local run never records a client and a call never reads "Paid".

`stripe` runs the real flow in Stripe test mode. Put the test-mode secret key in `STRIPE_SECRET_KEY` and forward webhooks with the [Stripe CLI](https://docs.stripe.com/stripe-cli):

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhooks
```

`stripe listen` prints a `whsec_…` signing secret; put it in `STRIPE_WEBHOOK_SIGNING_SECRET` and restart the dev server. The forward URL matches the local server, which is served at the root with no base path. "Paid" is exercised only this way. Production configuration and the Stripe Dashboard steps are in [docs/SECRET_MANAGEMENT.md](docs/SECRET_MANAGEMENT.md).

## End-to-End Journeys

`pnpm test:e2e` runs the Playwright journeys in `apps/platform/e2e/` against the real Clerk Development instance and Stripe test mode. It is local-only and not part of `pnpm validate`.

The suite starts one dev server per worker, on `localhost:3100` to `localhost:3103` (four workers), with e2e-only settings (Stripe payments, Resend email pointed at a capture server, `PUBLIC_APP_URL` set to each server's own origin) and never reuses a server already running on those ports; your server on `3000` is untouched. Before running it:

- Install Google Chrome; the journeys run in it rather than Playwright's bundled Chromium.
- Keep the real Clerk Development keys, `CLERK_SIGN_IN_URL` and `CLERK_SIGN_UP_URL` in `/.env`, and the local Postgres running (`pnpm docker:local:up`) with `/.env.postgres` present. The dev database need not be migrated for the suite.
- Copy `.env.e2e.example` to `/.env.e2e` (gitignored) and fill in its two keys. `STRIPE_SECRET_KEY` is a test-mode key (`sk_test_…` or `rk_test_…`) of the Stripe account the app's checkout is configured for, because the journeys pay on the hosted Checkout with the test card. `STRIPE_WEBHOOK_SIGNING_SECRET` is a random `whsec_…` value you make up: the journeys deliver Stripe's webhooks themselves, signed with it, so no Stripe CLI is needed. They read the event Stripe recorded for a checkout, subscription or charge and post it to the app; the one exception is a failed renewal, which the renewal hold makes impossible to cause in Stripe, so that event pair is built from the real subscription instead. Optionally set `STRIPE_PORTAL_CONFIGURATION_ID` to the account's test-mode customer-portal configuration (`bpc_…`) so the payment-method journey opens the same portal TEST serves. The suite reads both files, and a value in `/.env.e2e` takes precedence over the same value in `/.env`.
- The suite never touches the dev database. Every run rebuilds its own databases on the local Postgres, named `<dev database>_e2e_template` and `<dev database>_e2e_<n>` (`apps/platform/db/scripts/setup-e2e.sh`), before the app servers start, and every test starts from the migrated schema plus the reference seeds. Stored files go under `apps/platform/e2e/.runtime/storage`, one folder per worker, emptied at the start of each run.
- Only one run at a time is supported on the machine. A second run stops before it touches any database or server and prints `An e2e run is already active on this machine (process <pid>). Wait for it to finish.`, or the same message naming the URL of the server that answers when a server is left on a suite port. A run cut short leaves no block behind: the next run checks whether the recorded process is still alive.
- Leave port `3199` free. The suite answers the app's Resend calls there and reads the payment-link and invitation emails from what it captured; nothing is sent.

Journeys that need a client who has already paid seed her with a real test-mode customer and subscription, held the way a recorded payment holds it, so cancelling, refunding and the payment-method page act on real Stripe objects; the subscription's product is one shared `e2e_coaching_subscription` product that stays in the test account. Each journey deletes the Clerk users it created and revokes their pending invitations as it ends; the suite then cancels the Stripe subscription and deletes the Stripe customer each purchase created, and deletes every seeded customer with its subscription. [docs/CLERK.md](docs/CLERK.md) describes the Clerk side.

Every e2e test carries exactly one tag in its options: `test("…", { tag: "@critical" }, …)`. `@critical` marks the main path that must keep proving itself; `pnpm test:e2e --grep @critical` runs only those. `@completeness` marks a check written to cover variants, refusals, layouts and edge states; it is not part of the critical run. `pnpm test:e2e` runs everything. `tools/e2e-tags.test.mjs` fails `pnpm validate` when a journey test has no tag, more than one, or a tag that is neither of the two, and `tools/e2e-fragile-patterns.test.mjs` fails it when anything under `apps/platform/e2e` finds a heading by its level, waits a fixed time or waits for a single file chooser. A browser check made during QA is a journey with page objects in `apps/platform/e2e`, never a scratch script.

## Visual Parity Captures

`.parity/parity-setup` prepares the real app for a capture run: a signed-in coach (or, with `PARITY_CLIENT`, a signed-in client), her clients and programs, and a payment link of an ended call and an unconfirmed waitlist confirmation link, as the `paymentLinkToken` and `waitlistConfirmationToken` route parameters (the map's placeholders). It needs the platform and the prototype running locally, and every capture run starts and stops one setup, which removes everything it created. A session is split into the fixture runs below, each chosen by environment variable on the capture command (the setup inherits it):

| Run | Environment | Rows |
| --- | --- | --- |
| default | none (checks that the campaign holds 0 reduced entries) | the coach screens (`{builderClientId}` and the other client ids), C15 to C17 (a regular-price link), C329 "waitlist available", C373, C392, C396, C397, C446, C447 (the coach portal link in waiting list mode; C24 and C25 are unaffected), C449 to C462 (the coach's document: the reading client's version 1, C457 on `{intervalsClientId}`, and C458 on `{weeklyTargetsClientId}`, the prototype's `published` seed with Foundation's last session held, which prints "Same sets as"); C14 and C18 need spent, voided and unpaid link variants, which are a follow-up |
| reduced-entry | `PARITY_WAITLIST_FIXTURE=reduced-entry` | C390 (also prints `reducedPaymentLinkToken`) and C395 (also prints `waitlistReservedToken`) |
| reduced-entries:2 | `PARITY_WAITLIST_FIXTURE=reduced-entries:2` | C329 "8 spots left" |
| reduced-entries:9 | `PARITY_WAITLIST_FIXTURE=reduced-entries:9` | C329 "1 spot left" |
| reduced-entries:10 | `PARITY_WAITLIST_FIXTURE=reduced-entries:10` | C330 and C374: the cap is taken |
| promo-signups | `PARITY_WAITLIST_FIXTURE=promo-signups` | C442, C445 (fails unless the table holds exactly the 12 samples) |
| promo-signups-empty | `PARITY_WAITLIST_FIXTURE=promo-signups-empty` | C443 |
| archived | `PARITY_ARCHIVED_EXERCISES="Barbell Back Squat,Walking Lunges"` | C366, alone in its run |
| store | `PARITY_SETUP=store` | C291, C292, C440 and C441: publishes all eight prototype products, signed out; the run switches paid products on for C291 and C292 and restores them when it stops |
| reading client | `PARITY_CLIENT=reading` | signed in as the reading client, a Clerk test user whose program the coach publishes: C34 "program ready", C404, C405, C408 and C409, C69 `subscription-active`, C467 and C468 (her document of her published version), and C473 to C475 (her exercise pages: `videoExerciseId`, an exercise her program uses that has a video, `noVideoExerciseId`, one without, and `unusedExerciseId`, a library exercise it does not use; the setup prints all three) |
| reading client, archived | `PARITY_CLIENT=reading` with `PARITY_ARCHIVED_EXERCISES="Barbell Back Squat,Walking Lunges"` | C406, C407 and C476 (her page of the archived Barbell Back Squat), alone in their run |
| awaiting clients | `PARITY_CLIENT=awaiting-submitted`, `awaiting-in-review`, `awaiting-approved`, `awaiting-needs-details` or `awaiting-waiting` | signed in as a client in that standing with nothing published: C398 (and C26, C28, C29), C399, C400, C401 and C402, C403; C471 (`awaiting-approved`) and C472 (`awaiting-needs-details`), her document page on its way |
| waiting past her bundle | `PARITY_CLIENT=waiting-past-bundle` | signed in as a client who chose to wait, paid 100 days ago on the 3-month bundle, submitted her onboarding and has nothing published: C69 `subscription-ends-now` and C70 `ends-now-dialog` |
| active past her paid-through | `PARITY_CLIENT=active-past-paid-through` | signed in as an Active client the same seed gives a day 1 100 days ago and no renewal since, so her paid-through has passed: C69 `subscription-active-ends-now` |
| plan under way | `PARITY_PROGRAM=under-way` | three clients whose day 1 was 35 days ago, each from version 1 of its prototype seed (Foundation ended, Hypertrophy week 2): `underWayClientId` (version 2 published, a draft of 3) for C412, C413, C417, C420 to C427 and C463 to C466 (the coach's document of version 2, of the draft 3 and of a version 9 that does not exist); `offPlaceClientId` (a draft of 2 without Hypertrophy and with Foundation at 6 weeks) for C428 to C430; `shortBlockClientId` (a draft of 2 with Hypertrophy at 1 week) for C431 and C432 |
| plan under way, her side | `PARITY_PROGRAM=under-way` with `PARITY_CLIENT=reading` | signed in as the under-way client: C419, C469 and C470 (her document of the superseded version 1, and of a version 9 she cannot read) |
| block due | `PARITY_PROGRAM=block-due` | `dueClientId`, the reading seed published with day 1 14 days ago and Hypertrophy's cardio day left empty: C414 to C416 and C418 |
| plan run out | `PARITY_PROGRAM=after-plan` | `ranOutClientId`, day 1 96 days ago and a draft of version 2 with a 4-week block added last: C433 to C435 |

`PARITY_PROGRAM` is `under-way`, `block-due` or `after-plan` or unset, and anything else fails. Its runs publish version 1 with the real app's clock moved back, so the real app must read the same clock file as the setup: start it from the worktree's root with `E2E_APP_PORT=<port> E2E_SERVER_CLOCK_FILE=<file> pnpm dev:e2e`, and give the capture the same `E2E_SERVER_CLOCK_FILE`; the setup fails when `PARITY_PROGRAM` is set without it, and its stop resets the clock. Set `PARITY_PROGRAM` and `E2E_SERVER_CLOCK_FILE` on the command line: the setup reads both before it loads `.env.e2e`. `dev:e2e` reads `../../.env`, so a worktree's root needs the root `.env` copied into it.

`PARITY_WAITLIST_FIXTURE` is `default`, `reduced-entry`, `promo-signups`, `promo-signups-empty` or `reduced-entries:<n>` with n from 1 to 10, and anything else fails. The two promo runs issue only the regular payment link, and C444 is captured by hand, as C53 is. A counter run fails unless the campaign holds exactly n reduced entries, so a local database with others cannot shift a counter unnoticed. `PARITY_CLIENT` is one of the values above or unset, and anything else fails; set, it hands the capture her session instead of the coach's.

- Choose the run's rows with `parity_map.py manifest --rows <ids>`; the capture fails fast on a step that matches no element (`--step-timeout`).
- Waitlist rows are written directly, because a signup is only confirmed from the link in its email, which the setup cannot read.
- The setup logs the day it published the reading program. Run the capture with `TZ=UTC` in the same UTC day, so the prototype and the real side date the plan weeks alike.
- Run the capture from `apps/platform`, where Playwright 1.64.1 is installed, or run captures with `PARITY_PLAYWRIGHT_FROM=<repo>/apps/platform` (or pass `--playwright-from apps/platform`); another Playwright on the path may not match the installed Chromium.

## Checks

```bash
pnpm lint            # eslint over apps, then the Prettier check
pnpm format          # rewrite every file Prettier owns (see .prettierignore)
pnpm typecheck       # TypeScript checks across every workspace package
pnpm test            # typecheck, then run the unit and integration Vitest projects
pnpm build           # build the platform app only
pnpm validate        # lint, boundaries, unit and integration tests, and build: the workspace CI gate
pnpm test:lighthouse # Lighthouse CI over the built SSR server's public pages
pnpm test:e2e        # Playwright: local-only, real Clerk and Stripe test mode (see End-to-End Journeys)
pnpm test:e2e --grep @critical # only the journeys tagged @critical
pnpm check:workflows # actionlint over .github/workflows (Docker)
pnpm test:deploy-simulation # scripts/deploy/deploy.sh against a simulated host in a throwaway Docker daemon (see docs/RELEASE_AND_ROLLBACK.md)
```

The reference prototype is covered by its own `npm test` — which typechecks with `tsc --noEmit` before running vitest, as `pnpm test` does for the workspace — and `npm run build`; no workspace gate reaches it. CI typechecks and builds the prototype in its own job, only when `designs/` changed, and does not run its vitest suite, so run `npm test` locally before changing it.

CI runs the pieces of `pnpm validate` as parallel jobs in `.github/workflows/ci.yml`: lint, workflow lint, boundaries and types; the unit suites in three shards; the build with Lighthouse; and the integration suites in two shards. A pull request that changes only Markdown runs the lint, boundaries and types job and skips the rest. The pnpm jobs share the `setup-workspace` composite action. Deploy checks (`pnpm check:deploy-config` and `pnpm test:deploy-simulation`) run on a pull request only when deploy files change. Alongside the tests, each of the four images is built once and scanned with Trivy; a pull request does this only when an image input changes, and a push to `main` then pushes the scanned image. A push to `main` always runs everything, and the TEST deploy waits for every job.

## Database

```bash
pnpm db:setup:local      # re-run local setup
pnpm db:generate         # generate a Drizzle migration from schema changes
pnpm db:migrate          # apply migrations and seeds
pnpm docker:local:up     # start local Postgres
pnpm docker:local:down   # stop it
```

Database state must be reproducible from migrations and application code. See [docs/DATABASE.md](docs/DATABASE.md).

## Project Tracking

Epics and user stories live in [Linear — Eli Coach Platform](https://linear.app/general-hub/project/eli-coach-platform-ab5fc387cfba). Epics are issues labeled **Epic**; user stories are sub-issues of their parent epic.
