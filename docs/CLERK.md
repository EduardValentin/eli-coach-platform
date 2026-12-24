# Clerk

Clerk is the identity provider: email one-time-code sign-in, session
management, client invitations, and account deletion events. This document is the configuration
of record — what the Clerk Dashboard is set to, what each environment's
runtime needs, and how to exercise the integration locally.

## Application and instance

- Clerk application: **Evoa Fitness** (`app_3IDSQdcLIFjBRjtskzl4RJCnRYv`)
- Development instance: `ins_3IDSQcUIvh3U5zeMdXyXKihssQU`, shared by LOCAL and
  TEST
- Production instance: not created yet. PROD will get its own instance under
  the same application when it is provisioned.
- Account Portal sign-in URL for the Development instance (the LOCAL/TEST
  value of `CLERK_SIGN_IN_URL`):
  `https://distinct-mastiff-1353.accounts.dev/sign-in`
- Account Portal sign-up URL for the Development instance (the LOCAL/TEST
  value of `CLERK_SIGN_UP_URL`):
  `https://distinct-mastiff-1353.accounts.dev/sign-up`

## Instance configuration

This is the approved configuration for the Development instance, verified
live via the Clerk CLI against the Dashboard/FAPI:

- **Sign-in/verification strategy**: email one-time code only. Passwords,
  phone, username, passkeys, web3, and every social connection are disabled.
- **MFA**: off.
- **Legal consent collection**: off (this app's own Terms acceptance is
  handled separately, not through Clerk).
- **Sign-up mode**: restricted (Dashboard label "Invite-only"; config key
  `auth_access_control.sign_up_mode`). The hosted sign-in page offers no
  sign-up link and an unknown email is answered with "Couldn't find your
  account." Users are created only through invitations, the Backend API, or
  the Dashboard. Verify without credentials:

  ```bash
  curl -s https://distinct-mastiff-1353.clerk.accounts.dev/v1/environment | jq -r .user_settings.sign_up.mode
  ```

  Expected `restricted`. Set through the Clerk CLI, which drives the Platform
  API (`clerk config patch --instance dev --json
  '{"auth_access_control":{"sign_up_mode":"restricted"}}'`), or in the
  Dashboard under User & Authentication → Access mode; the Backend API cannot
  set it. The future Production instance must be Invite-only too.
- **Session lifetime**: `maximum_lifetime` 604800 seconds (7 days), enabled.
- **Multi-session**: disabled (`multi_session_enabled: false`) — one active
  session per browser.
- **Bot protection**: captcha, smart mode.
- **Self-service account deletion**: current state **enabled**
  (`user_settings.actions.delete_self: true`, verified against the instance's
  FAPI environment); required state **disabled**. This app renders no account
  deletion UI either way, so the capability being on is a Dashboard-level gap
  rather than something reachable from its routes.

  > **Manual owner step.** `delete_self` is Dashboard-only — it is not
  > settable through the Clerk CLI, the Backend API, or the Platform API. The
  > app owner flips it in the Clerk Dashboard: the **"Allow users to delete
  > their accounts"** toggle in the user-profile/security settings section.
  > Until that happens, the instance stays in the current state above.

- **Allowed origins**: `allowed_origins` is **null** on the Development
  instance. That is the dev-instance default — unrestricted — and it is
  acceptable while LOCAL and TEST share this instance. The future Production
  instance must set explicit allowed origins. The allowlist is what constrains
  which `redirect_url` targets the Account Portal will honour, so it is the
  instance-side complement to this app's own PUBLIC_APP_URL origin rewrite
  (see `buildSignInRedirectTarget` in
  `apps/platform/src/bounded-contexts/access/accounts/adapters/inbound/http/portal-access.server.ts`):
  the app decides the origin it asks Clerk to return to, and the allowlist is
  what stops any other origin being asked for.

## Environment contract

| Variable | LOCAL | TEST | PROD |
| --- | --- | --- | --- |
| `CLERK_PUBLISHABLE_KEY` | Development instance value, in `.env` | Development instance value, sops-encrypted, infra-owned | Production instance value (future) |
| `CLERK_SECRET_KEY` | Development instance value, in `.env` | Development instance value, sops-encrypted, infra-owned | Production instance value (future) |
| `CLERK_SIGN_IN_URL` | `https://distinct-mastiff-1353.accounts.dev/sign-in` | same as LOCAL (shared Development instance) | Production instance's Account Portal URL (future) |
| `CLERK_SIGN_UP_URL` | `https://distinct-mastiff-1353.accounts.dev/sign-up` | same as LOCAL (shared Development instance) | Production instance's Account Portal sign-up URL (future) |
| `IDENTITY_PROVIDER` | `clerk` (default); `memory` only for runs that must not reach Clerk | `clerk` | `clerk` (`memory` is refused in production) |
| `CLERK_API_URL` | unset (the SDK's Backend API default) | unset | unset (refused in production; the integration harness points it at WireMock) |
| `CLERK_WEBHOOK_SIGNING_SECRET` | optional; only needed to receive real webhook deliveries (see below) | required once the TEST relay is in use | required (`ENVIRONMENT=production` enforces this) |
| `BOOTSTRAP_COACH_AUTH_SUBJECT_ID` | optional | optional | set once, to the operator's Clerk subject id |

All eight are read by the composition root's runtime environment schema; the
publishable key, secret key, sign-in URL and sign-up URL are required
unconditionally, `IDENTITY_PROVIDER` defaults to `clerk`, and the rest are
optional and validated only where present (a malformed value fails at boot
rather than at first use). LOCAL and TEST's actual values live in the gitignored root
`.env` and in `terraform-infra`'s sops-encrypted TEST env file respectively —
this repository does not own either value; see
[SECRET_MANAGEMENT.md](SECRET_MANAGEMENT.md).

### Deltas from the earlier GEN-188 infra ticket text

- **`CLERK_JWT_KEY` is dropped.** Session verification is JWKS-only through
  the Clerk SDK — there is no local networkless-verification key in this
  design. This is a deliberate deviation from GEN-188's original text, which
  predates the SDK-based approach this app actually took.
- **`CLERK_SIGN_IN_URL` is added.** The app redirects signed-out visitors to
  Clerk's hosted Account Portal; this variable is that redirect target and
  has no other source of truth in the runtime env.

## Invitations

A paid client gets her account through a Clerk application invitation that
the app creates itself, in the same webhook delivery that records her
payment (`ClerkIdentityInvitationsAdapter` in
`apps/platform/src/bounded-contexts/access/accounts/adapters/outbound/identity/`, selected
by `IDENTITY_PROVIDER`):

- `notify: false` — Clerk sends nothing; the app sends its own branded
  invitation email with a link to its `/invitation` landing page.
- `expiresInDays: 30`, matching the validity of the app's own invitation.
- `publicMetadata: { invitationId }` — the app's invitation id, which Clerk
  copies onto the user it creates; provisioning reads it back from the user
  to admit her.
- `redirectUrl` — the Account Portal sign-up URL (`CLERK_SIGN_UP_URL`) with
  our client portal (`PUBLIC_APP_URL` + base path + `/client`) as its
  `redirect_url`. The landing page's Continue button links to the invitation
  URL Clerk returns, the hosted sign-up accepts the ticket without a code,
  and the Account Portal returns her to the portal signed in. The
  Production instance's allowed origins must admit that return origin.

## Webhook endpoint

`POST /api/clerk/webhooks` — verifies deliveries as Standard Webhooks (via
svix) and handles `user.deleted` by soft-deleting the matching account. It
answers `503` whenever `CLERK_WEBHOOK_SIGNING_SECRET` is unset, so a deploy
that hasn't configured a signing secret fails obviously rather than silently
accepting unverifiable requests.

### Local relay testing

TEST has no public DNS, and neither does a developer's `localhost`, so Clerk
cannot deliver webhooks to either directly. Both use the Clerk CLI's webhook
listener, which dials **out** to Clerk and forwards deliveries back in over a
stable, token-pinned inbox:

```bash
npx -y clerk@latest webhooks listen \
  --forward-to http://localhost:3000/api/clerk/webhooks \
  --token <your-relay-token>
```

`clerk webhooks token` mints a stable token; keep it and reuse it across
restarts rather than minting a new one each time, since a new token means a
new inbox and a new Dashboard endpoint to point at it. Add `--json` for
NDJSON output if you're scripting against it.

### TEST relay

`deploy/docker-compose.clerk-webhook-relay.yml` is the same listener as an
opt-in sidecar, run explicitly with:

```bash
DEPLOY_ENV=test docker compose -f deploy/docker-compose.clerk-webhook-relay.yml up -d
```

It is not part of the standard TEST deploy (`docker-compose.application.yml`
and `docker-compose.infrastructure.yml` only) — bring it up when TEST needs
to exercise real webhook delivery.

**Per GEN-188: LOCAL and TEST are two separate relay inboxes.** Each needs
its own `CLERK_WEBHOOK_RELAY_TOKEN` and its own Clerk Dashboard endpoint
registration, even though the Development instance's events reach both
endpoints (the instance doesn't know or care which relay is listening).
Reusing one token across environments would let one environment's deliveries
land on the other's relay. `CLERK_WEBHOOK_SIGNING_SECRET` in each
environment's runtime env must be the signing secret of the Dashboard
endpoint registered against *that* environment's relay inbox — pairing it
with the wrong endpoint's secret fails verification on every forwarded
delivery.

## Bootstrap-coach procedure

Set `BOOTSTRAP_COACH_AUTH_SUBJECT_ID` to a Clerk user id (`user_...`) before
that person's first sign-in. Account provisioning (`ProvisionAccountUseCase`
in `apps/platform/src/bounded-contexts/access/accounts/domain/account/provision-account-use-case.ts`) first looks
up the signing-in Clerk subject by `auth_subject_id`. If no row exists and the
subject matches this configured value, it inserts a `COACH` row — a plain
`INSERT`, not an upsert; `auth_subject_id` is unique, and the table carries
no `updated_at` column to refresh. Any other subject without a row is
admitted only through a pending client invitation (see Invitations above):
its acceptance inserts a `CLIENT` row. A subject with no pending invitation
is refused: the session is revoked and the visitor lands on
`/sign-in-failed`, exactly as a deleted account does. Two concurrent
first-sign-ins for the same brand-new subject (both tabs finishing at once)
can both reach that `INSERT`; the use case catches the loser's failure and
re-reads the row the winner just inserted, so both converge on the same row
instead of one surfacing a database error.

**This only applies on first sign-in — it does not retroactively promote an
existing account.** Once a row exists for a subject, provisioning returns
it as-is; nothing in this path ever updates `role` on an existing row. So:

- Setting the variable before the named subject's first-ever sign-in works as
  intended.
- Setting it (or changing it to a different subject) after that subject
  already has an `app.accounts` row does nothing — the existing row's role is
  preserved, matching every other returning account. Promoting an existing
  account to `COACH` afterward is a direct data change, not something this
  variable does.

## Store publishing API keys

The Store management API (see [STORE_PUBLISHING.md](STORE_PUBLISHING.md))
admits a Clerk API key issued to the coach's user, and nothing else. On every
management request the app calls Clerk's Backend API (`POST /api_keys/verify`)
with the presented key: a key Clerk does not accept is refused `401`, a key
whose user has no active account or a CLIENT account is refused `403`, and a
Clerk outage, rate limit or refusal of the instance's own secret key is
answered `503 auth_unavailable`. The app never caches the answer and never
creates an account from a key. The agent stores the key under its own name
for it, `STORE_API_KEY`; the app has no variable for it.

LOCAL and TEST share the Development instance, so one key serves both; the
coach must have signed in once on each environment whose database the agent
publishes to, since accounts live per database while the key lives per
instance. The future Production instance gets its own key.

1. **Enable API keys on the instance** in the Clerk Dashboard's API keys
   settings (already on for the Development instance). With the feature off,
   every management request answers `503 auth_unavailable`.
2. **Create a key for the coach's user**, from her user page in the
   Dashboard or with the Backend API:

   ```bash
   curl -sS -X POST https://api.clerk.com/api_keys \
     -H "Authorization: Bearer $CLERK_SECRET_KEY" \
     -H "Content-Type: application/json" \
     -d '{"name":"Store publishing agent","subject":"user_..."}'
   ```

   The response's `secret` (`ak_...`) is shown once; copy it then.
3. **Hand it to the agent** as `STORE_API_KEY` through the agent's own secret
   store, never a repository file or chat log. One key per agent, so each can
   be revoked alone.
4. **Revoke it** from the coach's user page in the Dashboard or with
   `POST https://api.clerk.com/api_keys/{api_key_id}/revoke`. Clerk keeps
   accepting a revoked key for about a minute (measured on the Development
   instance, 2026-11-10); after that the app answers `401`. Deleting the
   coach's Clerk user also removes her keys.

The E2E lane does the same with the Backend API: the `storeProductRequests`
fixture creates a fresh Clerk user with a COACH account, issues it a key, and
the test's Clerk cleanup deletes the user and with it the key.

## E2E lane

`pnpm test:e2e` runs the Playwright suite under `apps/platform/e2e/`. It is
**local-only** — there is no CI wiring for it. It starts one dev server per
worker, on ports picked at start, with the e2e-only settings and keys described
in the README's "End-to-End Journeys" section. Several runs can be active on one
machine at once, from one checkout or several.

Every test carries exactly one tag in its options: `@critical` for the main
path that must keep proving itself, or `@completeness` for a check that covers
variants, refusals, layouts and edge states. `pnpm test:e2e --grep @critical` runs the
`@critical` tests; `pnpm test:e2e --workers 3` runs everything. `tools/e2e-tags.test.mjs`
fails the unit job when a journey test has no tag, more than one, or another
tag, and `tools/e2e-fragile-patterns.test.mjs` fails it when anything under
`apps/platform/e2e` finds a heading by its level, waits a fixed time or waits for a single file chooser. Console
checks share `collectPageProblems` (`e2e/support/page-problems.ts`), which
ignores only the development noise it names. QA browser checks are journeys and page objects under
`apps/platform/e2e`, never scratch scripts.

Prerequisites:

- Real Google Chrome installed. The suite pins `channel: "chrome"` rather
  than Playwright's bundled Chromium, because Clerk's hosted Account Portal's
  bot-protection challenge behaves differently under Chromium.
- Real Development-instance keys in the repo root `.env`
  (`CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`) — the suite drives the real
  hosted Account Portal, there is no mock instance to fall back to, and
  `global-setup.ts` fails loudly on a placeholder value rather than letting a
  journey time out mid-run.
- `CLERK_SIGN_IN_URL` set to the real Account Portal URL above, and
  `CLERK_SIGN_UP_URL` set to the same instance's Account Portal sign-up URL
  (`https://<your-instance-slug>.accounts.dev/sign-up`). The invitation the
  app creates for a paid client hands her to that page, which creates her
  account from the invitation ticket and returns her to the suite's own
  origin.
- The local Postgres running (`pnpm docker:local:up`) with `/.env.postgres`
  present. Each run creates its own databases on it, so the dev database need
  not be migrated. An auto-running fixture
  visits `/?ff.WAITLIST_MODE=false` before each journey's own navigation, so
  the browser's session cookie carries the override for the rest of the test
  and public authentication controls stay available without touching the
  persisted flag.
- The instance in Invite-only mode (see above). Most journeys create their
  Clerk users through the Backend API and insert the matching `app.accounts`
  row directly, then sign in through the hosted portal with the `+clerk_test`
  one-time code. `paid-client-invitation.spec.ts` is the one journey that
  signs up: a visitor books a call with a `+clerk_test` address, pays through
  Stripe test mode, and creates her account from the app's invitation on the
  hosted sign-up page, which asks for no code. `client-onboarding.spec.ts`
  starts from a client who has already paid: the `provisionPaidClient(gender)`
  fixture creates her Clerk user and inserts her account, an ended assessment
  call, her bound client record and a coaching subscription that waits out
  the withdrawal window (`e2e/support/paid-clients.ts`), then she signs in
  like any other journey. `coach-client-resources.spec.ts` gives the coach
  clients through `provisionClientInState("approved")`, which creates no Clerk
  user, and refuses a client who signs in through `provisionPaidClient`; the
  files it adds land under `CLIENT_RESOURCE_ROOT`, and the run's cleanup
  removes them with the client's rows (`e2e/support/client-resource-files.ts`).
  `client-resources.spec.ts` signs the coach in to add files for a client
  from `provisionSubmittedClient`, then signs out and signs her in to read
  them; another client from `provisionOtherMeasuredClient` signs in to find
  none of them, a client from `provisionPaidClient` has not submitted her
  onboarding, and an ended client is arranged as `client-subscription.spec.ts`
  arranges one, by cancelling inside her withdrawal window.
  `sign-up-unavailable.spec.ts`
  asserts the mode from the public environment endpoint and fails until the
  flip lands. No journey needs a Clerk webhook delivery, so the suite does not
  start the relay.
- Every other variable the runtime schema requires, `STORE_ASSET_ROOT`, `CLIENT_MEDIA_ROOT`, `CLIENT_RESOURCE_ROOT`, `EXERCISE_VIDEO_ROOT` and `RECIPE_PHOTO_ROOT` included — `pnpm local:prepare` provides them. A `.env` predating one of
  them fails as `Timed out waiting 120000ms from config.webServer`, which
  names neither the variable nor the schema; the `ZodError` that explains it
  is further up, in the `[WebServer]` output.

`pnpm test:e2e <spec files>` starts one worker; `--workers <n>` starts `n`. Each
worker has its own app server, database and storage folder. Full runs were timed
on GEN-297 at each count, on the same commit and with the whole suite passing:

| Workers | Full run |
| ------- | -------- |
| 2       | 48.8 min |
| 3       | 34.9 min |
| 4       | 27.5 min |

Four is the highest count tried. At four workers the trials and the verification
runs showed no failure at Clerk's hosted pages and no `429`. Several browsers at
once can look more bot-like to Clerk's bot-protection challenge, so if a run
proves unstable, pass a lower count.

**Shared limits:** all runs share one Clerk development instance, with its rate
limits, bot protection and 100-user cap, and nothing caps the total number of
workers across runs. Heavy or repeated runs (full suites back-to-back, runs side
by side, manual sign-in testing alongside) can trip a `429` from Clerk. If a run
starts failing at the email/code step with no other explanation, wait a few
minutes before rerunning rather than assuming a regression. Stripe event lookups
read the newest 100 events of a type for the whole test account, which all runs
share.

**Testing token:** the suite takes one Clerk testing token per run
(`clerkSetup` in `e2e/support/global-setup.ts`), and it lasts about an hour. A
run that lasts longer has its hosted sign-up refused
(`paid-client-invitation`; cause table row 32), so a full-suite run needs at
least three workers. No token refresh is built.

The `page` fixture holds app requests while Clerk rewrites its
development-browser cookie. Clerk removes and sets its cookies again after
every Frontend API answer, and a request the app receives in between reads as
signed out (`e2e/support/clerk-cookie-writes.ts`).

Journeys take the present from the `wallClock` fixture
(`e2e/support/wall-clock.ts`): `testStartedAt` is the fixed instant a test is
arranged at, and `read()` gives the instant when the journey itself acts.
The unit job refuses a direct clock read in a journey
(`tools/e2e-fragile-patterns.mjs`).

A journey that needs the app to be at another time calls
`serverClock.moveTo(instant)` (`e2e/support/server-clock.ts`). It moves the
app's clock on that worker's server only: Clerk, Stripe, the database and the
browser stay on real time. Every test starts on real time.

**Cleanup:** the suite deletes every Clerk user it creates. This is what
keeps the shared Development instance under its hard 100-user cap. Each
journey deletes its own users and revokes its own pending invitations as it
ends (the `mintTestEmail` fixture in `e2e/support/fixtures.ts`), because a
full run creates more users than the cap leaves room for if they all wait
for the end of the run. A journey that released everything records its
addresses in `e2e/.runtime/released-emails-<run-id>.log`, and teardown looks
up only the addresses no journey released, so it stays under Clerk's
Backend API rate limit while still catching what a crashed journey left.
After the users, teardown revokes every invitation still pending for the run's
`+clerk_test` addresses, so a journey that stopped between the payment and
the sign-up leaves no open invitation behind. The database is not cleaned up
row by row. A run's databases are `<DATABASE_NAME>_e2e_run_<run id>_<n>`,
copied before the app servers start from
`<DATABASE_NAME>_e2e_template_<fingerprint>`, which is rebuilt only when the
bootstrap SQL, migrations or seeds change. Each test starts from a clean
database: every table is emptied and the seeds are applied again, as the
migration role. Stored files go to the run's own folders under
`e2e/.runtime/runs/<run id>`. The run drops its databases and removes those
folders when it ends; a later run drops any run databases more than two hours
old, so a run open longer than that loses its databases when another run starts.
It also drops templates unused for seven days. Results and the report are in `e2e/test-results/<run id>` and
`e2e/playwright-report/<run id>`; the run prints its id and report folder at the
start, and folders older than seven days are removed.

Each journey records the `+clerk_test` email it generates to a run-scoped
registry file, `e2e/.runtime/created-emails-<run-id>.log` (gitignored;
`e2e/support/clerk-users.ts`) — one file per run rather than one shared file,
so an aborted run (Ctrl-C, a hang, a kill) leaves a record behind instead of
truncating or corrupting a file other runs depend on.

At the end of a run, Playwright's `globalTeardown`
(`e2e/support/global-teardown.ts`) reads that run's own registry file back,
resolves each recorded address to a user id via the Clerk Backend API, and
deletes it, logging a one-line summary of how many were created versus
deleted. The registry file is deleted too, but only once every recorded
email resolved without a genuine failure — a run that hit a real deletion
error leaves its file in place for the next run's sweep to retry.

At the *start* of a run, `globalSetup` (`e2e/support/global-setup.ts`) sweeps
leftover registry files from prior runs that never reached teardown — the
same cleanup, run against whatever an aborted run left behind. The sweep
only touches files whose most recent write is older than two hours. A younger
file may belong to a run that is still active on this machine or another that
shares this Clerk instance. It is left in place with a one-line log
(`skipping possibly-active run <run id>`), because sweeping it would delete that run's users while the run still uses them.

Both teardown and the setup sweep delete through the same routine
(`deleteRecordedClerkUser`), which applies a double guard before deleting
anything: the address has to match a user Clerk actually returns for that
exact recorded email, *and* the address has to carry the `+clerk_test`
subaddress (see below) — an address that doesn't is skipped rather than
looked up. A deletion failure is reported, not thrown, so a cleanup hiccup
never fails an otherwise-green run and never blocks a later sweep from
retrying.

### Test-email convention

Every journey uses a fresh address of the form
`e2e-<run-id>-<worker-index>-<sequence>+clerk_test@evoa.fit`; the worker index
keeps a worker Playwright restarts after a failure from reusing an address an
earlier worker of the same run already created. Clerk treats any address
carrying a `+clerk_test` subaddress as a test email: instead of sending a
real code, it accepts the fixed code `424242` at the verification step (see
[Clerk's test emails and phones docs](https://clerk.com/docs/guides/development/testing/test-emails-and-phones)).
The `+clerk_test` tag has to be the last subaddress segment for Clerk to
recognize it, which is why the run/sequence marker sits *before* it rather
than after.

## Lighthouse

`lighthouserc.cjs` runs the built SSR server and audits it with the real
Development-instance publishable key, so clerk-js initializes against the real
instance, and a dummy secret key. A Development instance answers a cookieless
page request with a redirect through Clerk's dev-browser handshake, which a
Production visitor never sees and which the dummy key cannot complete. The
audit sends a dev-browser cookie with every request, so the handshake never
starts and the audited pages need no real secret.

The `best-practices` Lighthouse category is asserted per-audit rather than as
a single category score, because two of its audits fail unconditionally
against this Development instance for reasons outside this app's control —
see the comment above the `assert.assertions` block in `lighthouserc.cjs`.
