# Evoa

One full-stack React Router v7 app serving three surfaces — the public site, the client portal, and the coach portal — backed by one PostgreSQL database and deployed as a single container. It is a modular monolith: the surfaces are boundaries in code, not separate deployables.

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
```

## Documentation

| Document | Covers |
| --- | --- |
| [docs/architecture/](docs/architecture/conventions.md) | The architecture record; [conventions.md](docs/architecture/conventions.md) says where a file goes and what it may import |
| [AGENTS.md](AGENTS.md) | Repository operating rules for contributors and agents |
| [DESIGN.md](DESIGN.md) | Visual identity and audience |
| [PRD.md](PRD.md) | Product requirements and canonical domain vocabulary |
| [docs/](docs/) | [DATABASE.md](docs/DATABASE.md), [SECRET_MANAGEMENT.md](docs/SECRET_MANAGEMENT.md), [STORE_PUBLISHING.md](docs/STORE_PUBLISHING.md), [CLERK.md](docs/CLERK.md), [TERMS.md](docs/TERMS.md), [CLAUDE_WEB_SESSIONS.md](docs/CLAUDE_WEB_SESSIONS.md) |

Boundary rules are stated in [tools/dependency-cruiser.config.cjs](tools/dependency-cruiser.config.cjs) and published surfaces in [knip.json](knip.json). `pnpm check:boundaries` runs dependency-cruiser and then knip, in CI's static job; both are proven in [tools/boundaries.test.mjs](tools/boundaries.test.mjs).

## Requirements

- pnpm `10.33.0` — never npm or yarn in the workspace
- Node `>=24.20.0 <25` — `.node-version` pins the exact version and is what CI reads; `.nvmrc` carries the same value for `nvm use` and must be kept in sync with it
- Docker, for local Postgres and the testcontainer-backed integration suites

## Setup

```bash
pnpm install
pnpm local:prepare                # create the gitignored /.env, /.env.postgres and local storage roots
```

`/.env` is loaded for local app startup and `/.env.postgres` by local Docker Postgres. TEST and PROD runtime secrets are not owned here — `terraform-infra` provisions them.

## Running

```bash
pnpm dev             # this checkout's environment on http://localhost:3000
pnpm dev <name>      # a separate environment on its own port, for example pnpm dev qa
pnpm dev:down        # stop the environment and drop its database; takes the same name
```

`pnpm dev` is the only way to start the app locally. It starts local Postgres when it is not running, creates the environment's database, applies the migrations and seeds, and starts the platform; it also relays Stripe webhooks when `PAYMENTS_PROVIDER=stripe` and the Stripe CLI is set up. It prints the URL it serves.

Every environment has its own database in the one local Postgres container (`127.0.0.1:55437`), and a git worktree never shares a database with the main checkout. A named environment also has its own port, from 3001 up, and its own storage folders under `local/environments/<name>/`, so several run side by side, in one checkout or across worktrees. Starting one that is already running prints its URL and does nothing else. The URL is printed before the server answers.

Run `pnpm dev:seed --help` for the available states. Install the browser once with `pnpm --dir apps/platform exec playwright install chromium --only-shell`. With `pnpm dev qa` running, use another terminal to prepare the screens you need.

```bash
pnpm dev:seed qa --coach
pnpm dev:seed qa --client approved --program draft
pnpm dev:seed qa --client active --program published
```

Omit `qa` for the default environment. Each command reuses the coach and each `--client` creates another client. Open the printed URLs and sign in with the corresponding test email and code `424242`. For automation, pass each printed session file as `storageState` to a separate Playwright context. Each client has its own file. Run the seed command again with `--coach` to refresh the coach session. Stopping the server leaves the data in place. `pnpm dev:down qa` removes the seeded Clerk test users, sessions and database. Run it before removing the worktree. If Clerk is unavailable, teardown stops before removing local data. Retry the same command once Clerk is back.

When a database no longer matches the checkout's migrations, `pnpm dev` says so and stops; `pnpm dev:down` drops it and the next start builds it again.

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

## Local Payments

`PAYMENTS_PROVIDER` picks how coaching bundle checkout runs locally.

`memory` (the default in `.env.example`) needs no Stripe account: checkout skips the hosted page and lands straight on the confirmation. No webhook fires, so a local run never records a client and a call never reads "Paid".

`stripe` runs the real flow in Stripe test mode. Put the test-mode secret key in `STRIPE_SECRET_KEY` and the signing secret the [Stripe CLI](https://docs.stripe.com/stripe-cli) prints in `STRIPE_WEBHOOK_SIGNING_SECRET`:

```bash
stripe listen --api-key <key> --print-secret
```

`pnpm dev` then relays webhooks to the environment it starts. When the CLI is missing or the secret does not match, it says so and starts without the relay, and no webhook arrives. "Paid" is exercised only this way. Production configuration and the Stripe Dashboard steps are in [docs/SECRET_MANAGEMENT.md](docs/SECRET_MANAGEMENT.md).

## End-to-End Journeys

`pnpm test:e2e` runs the Playwright journeys in `apps/platform/e2e/` against the real Clerk Development instance and Stripe test mode. It is local-only: CI never runs it.

`pnpm test:e2e <spec files>` starts one worker; `--workers <n>` starts `n`, each with its own app server. The servers run with e2e-only settings (Stripe payments, Resend email pointed at a capture server, `PUBLIC_APP_URL` set to each server's own origin) on ports picked at start, so no port has to be free. Several runs can be active on one machine at once, from one checkout or several. Before running it:

- Install Google Chrome; the journeys run in it rather than Playwright's bundled Chromium.
- Keep the real Clerk Development keys, `CLERK_SIGN_IN_URL` and `CLERK_SIGN_UP_URL` in `/.env`, and the local Postgres running (`pnpm docker:local:up`) with `/.env.postgres` present. The dev database need not be migrated for the suite.
- Copy `.env.e2e.example` to `/.env.e2e` (gitignored) and fill in its two keys. `STRIPE_SECRET_KEY` is a test-mode key (`sk_test_…` or `rk_test_…`) of the Stripe account the app's checkout is configured for, because the journeys pay on the hosted Checkout with the test card. `STRIPE_WEBHOOK_SIGNING_SECRET` is a random `whsec_…` value you make up: the journeys deliver Stripe's webhooks themselves, signed with it, so no Stripe CLI is needed. They read the event Stripe recorded for a checkout, subscription or charge and post it to the app; the one exception is a failed renewal, which the renewal hold makes impossible to cause in Stripe, so that event pair is built from the real subscription instead. Optionally set `STRIPE_PORTAL_CONFIGURATION_ID` to the account's test-mode customer-portal configuration (`bpc_…`) so the payment-method journey opens the same portal TEST serves. The suite reads both files, and a value in `/.env.e2e` takes precedence over the same value in `/.env`.
- The suite never touches the dev database. A run's databases on the local Postgres are `<DATABASE_NAME>_e2e_run_<run id>_<n>`, copied from `<DATABASE_NAME>_e2e_template_<fingerprint>`, which is rebuilt only when the bootstrap SQL, migrations or seeds change. Every test starts from the migrated schema plus the reference seeds. The run drops its databases when it ends; a later run drops any run databases more than two hours old, so a run open longer than that loses its databases when another run starts. It also drops templates unused for seven days.
- Test results and the HTML report are in `apps/platform/e2e/test-results/<run id>` and `apps/platform/e2e/playwright-report/<run id>`; the run prints its id and report folder at the start. A later run removes folders older than seven days.
- The suite answers the app's Resend calls itself and reads the payment-link and invitation emails from what it captured; nothing is sent.
- All runs share one Clerk development instance (rate limits, bot protection, the 100-user cap) and one Stripe test account, and nothing caps the total number of workers across runs. A full-suite run needs at least three workers: see [docs/CLERK.md](docs/CLERK.md#e2e-lane).

Journeys that need a client who has already paid seed her with a real test-mode customer and subscription, held the way a recorded payment holds it, so cancelling, refunding and the payment-method page act on real Stripe objects; the subscription's product is one shared `e2e_coaching_subscription` product that stays in the test account. Each journey deletes the Clerk users it created and revokes their pending invitations as it ends; the suite then cancels the Stripe subscription and deletes the Stripe customer each purchase created, and deletes every seeded customer with its subscription. [docs/CLERK.md](docs/CLERK.md) describes the Clerk side.

Every e2e test carries exactly one tag in its options: `test("…", { tag: "@critical" }, …)`. `@critical` marks the main path that must keep proving itself; `pnpm test:e2e --grep @critical` runs only those. `@completeness` marks a check written to cover variants, refusals, layouts and edge states; it is not part of the critical run. `pnpm test:e2e --workers 3` runs everything. `tools/e2e-tags.test.mjs` fails the unit job when a journey test has no tag, more than one, or a tag that is neither of the two, and `tools/e2e-fragile-patterns.test.mjs` fails it when anything under `apps/platform/e2e` finds a heading by its level, waits a fixed time or waits for a single file chooser. A browser check made during QA is a journey with page objects in `apps/platform/e2e`, never a scratch script.

## Checks

```bash
pnpm lint            # eslint over apps, then the Prettier check
pnpm format          # rewrite every file Prettier owns (see .prettierignore)
pnpm typecheck       # TypeScript checks across every workspace package
pnpm vitest run <test files> # the tests that assert the code a change touched: the completion gate (see AGENTS.md)
pnpm test:unit       # the whole unit and tools Vitest projects (CI)
pnpm test:integration # the whole integration Vitest project (CI)
pnpm build           # build the platform app only
pnpm test:lighthouse # Lighthouse CI over the built SSR server's public pages
pnpm test:e2e        # Playwright: local-only, real Clerk and Stripe test mode (see End-to-End Journeys)
pnpm test:e2e --grep @critical # only the journeys tagged @critical
pnpm check:workflows # actionlint over .github/workflows (Docker)
pnpm test:deploy-simulation # scripts/deploy/deploy.sh against a simulated host in a throwaway Docker daemon (see docs/RELEASE_AND_ROLLBACK.md)
```

The pre-commit hook (`tools/git-hooks/pre-commit`) runs ESLint and the Prettier check on the staged files, then `pnpm typecheck`.

CI is the full gate, and it runs on the pull request, as parallel jobs in `.github/workflows/ci.yml`: lint, workflow lint, boundaries and types; the unit suites in three shards; the build with Lighthouse; and the integration suites in three shards. A pull request that changes only documentation (root Markdown and `docs/`) runs the lint, boundaries and types job and skips the rest. The pnpm jobs share the `setup-workspace` composite action. Deploy checks (`pnpm check:deploy-config` and `pnpm test:deploy-simulation`) run on a pull request only when deploy files change. Alongside the tests, each of the three images is built once and scanned with Trivy; a pull request does this only when an image input changes. The `All checks passed` job fails unless every job the change called for succeeded, so `main` can require that one check.

A push to `main` runs no check again. The ruleset only merges a pull request that is up to date with `main`, so the merged tree is the one the pull request checked; the push builds, scans and pushes the three images, deploys them to TEST, and waits for the PROD approval.

## Database

```bash
pnpm db:generate         # generate a Drizzle migration from schema changes
pnpm db:migrate          # apply migrations and seeds
pnpm docker:local:up     # start local Postgres
pnpm docker:local:down   # stop it
```

Database state must be reproducible from migrations and application code. See [docs/DATABASE.md](docs/DATABASE.md).

## Project Tracking

Epics and user stories live in [Linear — Eli Coach Platform](https://linear.app/general-hub/project/eli-coach-platform-ab5fc387cfba). Epics are issues labeled **Epic**; user stories are sub-issues of their parent epic.
