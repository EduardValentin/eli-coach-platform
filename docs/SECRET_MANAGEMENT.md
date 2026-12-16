# Secret Management

This repository does not own TEST or PROD runtime secret values.

Runtime secret creation, encryption, and host sync are owned by `terraform-infra`.

## Runtime contract

This app repo defines the runtime file shape expected by the deploy scripts:

- `/srv/apps/eli-coach-platform/.env`
- `/srv/postgres/eli-coach-platform.env`

Those files are created and synced by `terraform-infra`, not by this repository.

The application runtime file is consumed by the single production app container.
It should expose the runtime database connection pieces rather than a prebuilt URL:

- `DATABASE_HOST`
- `DATABASE_PORT`
- `DATABASE_NAME`
- `DATABASE_USER`
- `DATABASE_PASSWORD`

It should also expose the bot-detection provider and the Cloudflare Turnstile keys used to verify anonymous public submissions:

- `BOT_DETECTION_PROVIDER` (`turnstile | static`; a production runtime rejects `static` at startup)
- `TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`

It must also expose the public origin the app is served on:

- `PUBLIC_APP_URL` (required in every runtime; its scheme also decides whether the management API refuses plaintext traffic)

`BOT_DETECTION_PROVIDER=turnstile`, `PRODUCT_EMAIL_PROVIDER=resend` and `PUBLIC_APP_URL=<public https origin>` must be present in the TEST and PROD env files, which `terraform-infra` owns, before the next deploy: `BOT_DETECTION_PROVIDER` is new, the old `PRODUCT_EMAIL_PROVIDER=disabled` value no longer parses, and `PUBLIC_APP_URL` is no longer optional, so a runtime missing any of them fails config validation and the container exits at startup. `ASSESSMENT_CALL_COACH_EMAIL=<the address bookings are sent to>` belongs in the same env files, but nothing refuses a runtime that still carries its placeholder.

`terraform-infra` should drop `ASSESSMENT_CALL_MEETING_LINK` from the TEST and PROD env files: the coach's meeting room is no longer environment configuration. It is saved by the coach herself at `/coach/settings` and read from the database on every join. Until she saves a link there, every join link answers "not ready" instead of resolving to a room.

The platform reads published store covers and download files from a private
asset root configured by `STORE_ASSET_ROOT`. Local development uses
the gitignored `local/store-assets/` directory, created by
`pnpm local:prepare`. TEST bind-mounts the persistent
host directory `/srv/store-assets/eli-coach-platform` at
`/srv/store-assets` as read-write in both blue and green platform containers.
The asset root must never be served directly by the edge proxy; public covers
and granted downloads are streamed only through the application routes.

The application writes files beneath that root when a product is published
through the management API, and records each asset key with its MIME type, size,
and SHA-256. Rotating or removing a file does not alter already-issued grant
records, but integrity verification will prevent a mismatched file from being
delivered. See [STORE_PUBLISHING.md](STORE_PUBLISHING.md).

Progress photos live in a second private root, configured by
`CLIENT_MEDIA_ROOT` when `CLIENT_MEDIA_PROVIDER=filesystem`. Local development
uses the gitignored `local/client-media/` directory, created by
`pnpm local:prepare`. TEST sets both values in
`deploy/docker-compose.application.yml` and bind-mounts the persistent
host directory `/srv/client-media/eli-coach-platform`, which the deploy script
creates, at `/srv/client-media` as read-write in both blue and green platform
containers. Like the store root, it must never be served by the edge proxy:
photos are decrypted and streamed only to their owning client and the coach.

Client resource files, the documents and images a coach shares with one client,
live in a third private root, configured by `CLIENT_RESOURCE_ROOT`. It is
required in every runtime, with no provider switch: a runtime without it fails
config validation, and a production runtime rejects the `replace-me`
placeholder. The root holds plain private files. Unlike progress photos they are
not encrypted, so it needs no key. Local development uses the gitignored
`local/client-resources/` directory, created by
`pnpm local:prepare`. TEST sets the value in
`deploy/docker-compose.application.yml` and bind-mounts the persistent
host directory `/srv/client-resources/eli-coach-platform`, which the deploy
script creates, at `/srv/client-resources` as read-write in both blue and green
platform containers. It must never be served by the edge proxy: the application
streams a resource only to the client it was shared with and to the coach.

Exercise demo videos, the clips the coach attaches to the exercises in her
library, live in a fourth private root, configured by `EXERCISE_VIDEO_ROOT`.
Like the resource root it is required in every runtime with no provider switch,
a production runtime rejects the `replace-me` placeholder, and it holds plain
private files: coaching content, not client data, so it is not encrypted. Local
development uses the gitignored `local/exercise-videos/` directory, created by
`pnpm local:prepare`. TEST sets the value in
`deploy/docker-compose.application.yml` and bind-mounts the persistent host
directory `/srv/exercise-videos/eli-coach-platform`, which the deploy script
creates, at `/srv/exercise-videos` as read-write in both blue and green platform
containers. It must never be served by the edge proxy: the application streams
a video only to a viewer the exercise's access rule admits, today the coach.

Recipe photos, the one rendition of the photo the coach gives a recipe in her
library, live in a fifth private root, configured by `RECIPE_PHOTO_ROOT`. Like
the exercise video root it is required in every runtime with no provider
switch, a production runtime rejects the `replace-me` placeholder, and it holds
plain private files: coaching content, not client data, so it is not encrypted.
Local development uses the gitignored `local/recipe-photos/` directory, created
by `pnpm local:prepare`. TEST sets the value in
`deploy/docker-compose.application.yml` and bind-mounts the persistent host
directory `/srv/recipe-photos/eli-coach-platform`, which the deploy script
creates, at `/srv/recipe-photos` as read-write in both blue and green platform
containers. It must never be served by the edge proxy: the application serves a
photo only to a viewer the recipe's access rule admits, today the coach.

Every photo is encrypted before it is written, so the runtime file must also expose:

- `CLIENT_MEDIA_KEY` (base64 of 32 random bytes, for example `openssl rand -base64 32`; a production runtime rejects the `replace-me` placeholder)
- `CLIENT_MEDIA_KEY_ID` (a short label such as `test-1`, stored on every photo record to name the key that encrypted it)

`CLIENT_MEDIA_PROVIDER` is `memory | filesystem`; a production runtime rejects
`memory`. TEST runs as a production runtime with `filesystem`, so both secrets
must be in the TEST env file before the deploy that ships progress photos, or
the container fails config validation and exits at startup. The key in
`.env.example` is a development-only value that protects nothing. A `.env`
created before progress photos needs the four `CLIENT_MEDIA_*` lines copied
from `.env.example`.

Each environment has one key today. Rotation, a new `CLIENT_MEDIA_KEY_ID`
while the old key stays readable for the photos it encrypted, is future work:
until then, replacing `CLIENT_MEDIA_KEY` makes every stored photo unreadable,
and losing it loses them.

It should also expose who is notified of a booked free assessment call:

- `ASSESSMENT_CALL_COACH_EMAIL` (the address every booking notification is sent to; the committed default, `4e1c7a93b5d2@example.invalid`, names no mailbox)

The coach's own meeting room is not runtime configuration: she saves it at
`/coach/settings`, and every booking resolves to that saved room at click
time. Its join link never expires, so the room's own lobby is the whole
security boundary: the room **must** have host-admit (knock) enabled, so
nobody holding a join link enters before the coach lets them in, and it must
not be attached to a calendar event with guests, which would let any guest
join unadmitted.

It should also expose the Clerk identity provider configuration:

- `CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `CLERK_SIGN_IN_URL`
- `CLERK_SIGN_UP_URL` (required; TEST and PROD env files must add it — TEST uses the Development instance's Account Portal sign-up URL)
- `CLERK_WEBHOOK_SIGNING_SECRET` (required once `ENVIRONMENT=production`; validated wherever present)
- `BOOTSTRAP_COACH_AUTH_SUBJECT_ID` (optional)

See [CLERK.md](CLERK.md) for the full per-environment contract, the Clerk
Dashboard configuration this app assumes, and the opt-in TEST webhook relay
(`deploy/docker-compose.clerk-webhook-relay.yml`), which needs its own
`CLERK_WEBHOOK_RELAY_TOKEN` in the same runtime file.

Store publishing needs no runtime secret of its own: the publishing agent holds
a Clerk API key issued to the coach's user, and the app checks it with
`CLERK_SECRET_KEY` (see [CLERK.md](CLERK.md#store-publishing-api-keys)).

Local development can use Cloudflare's published testing keys from `.env.example`. Production runtime config must provide real Cloudflare keys; the app rejects production startup with the testing keys.

Product transactional emails are sent by the app only when `PRODUCT_EMAIL_PROVIDER=resend`.
Clerk remains responsible for auth, sign-in and verification emails. Client invitation emails are the app's own: the Clerk invitations behind them are created with notifications off (see [CLERK.md](CLERK.md)).

Resend runtime config is:

- `PRODUCT_EMAIL_PROVIDER` (`memory | resend`; a production runtime rejects `memory`, and the former `disabled` value no longer parses)
- `RESEND_API_KEY`
- `PRODUCT_EMAIL_FROM_NAME`
- `PRODUCT_EMAIL_FROM_ADDRESS`
- `PRODUCT_EMAIL_REPLY_TO`

Local and automated integration test defaults keep `PRODUCT_EMAIL_PROVIDER=memory`.
TEST and PROD should use separate Resend tenants or API keys and separate verified sending domains.
The app uses the same delivery behavior in TEST and PROD; safe TEST behavior comes from TEST-only Resend configuration, not from recipient rewriting in application code.
PROD must use an authenticated business sending domain and route replies through the configured business support address.
The checked-in `contact@elipersonaltrainer.com` values are configurable defaults/placeholders for now; `RESEND_API_KEY=replace-me` remains a local placeholder and is rejected when Resend delivery is enabled.

The Postgres runtime file is only used by the Postgres container.

It now also carries the database bootstrap and migration-role inputs used by provisioning automation, including:

- `APP_DB_SCHEMA`
- `APP_DB_APP_USER`
- `APP_DB_APP_PASSWORD`
- `APP_DB_MIGRATION_USER`
- `APP_DB_MIGRATION_PASSWORD`
- `APP_DB_MONITORING_USER`
- `APP_DB_MONITORING_PASSWORD`

The monitoring role is created by `apps/platform/db/sql/monitoring-role.sql` on every deploy, after the application and migration roles. It is read-only (`pg_monitor`, no access to the `app` schema), and it is the only database account the Postgres exporter signs in with. `scripts/deploy/deploy.sh` writes that account's credentials to `/srv/postgres/eli-coach-platform.exporter.env` (mode 0600), so the bootstrap superuser's password never reaches the exporter. The role can read other sessions' query text through `pg_stat_activity` (`pg_monitor`), so treat the exporter env file as sensitive. The password must be alphanumeric, because the deploy renders it through `sed`; generate it with `openssl rand -hex 24`. A deploy stops before it starts or replaces any container while either monitoring key is missing from the Postgres file, so its value must reach the host before the release that requires it.

## Payments (Stripe)

Coaching bundles are paid on Stripe's hosted Checkout. The application runtime file should expose:

- `PAYMENTS_PROVIDER` (`disabled | memory | stripe`; a production runtime rejects `memory` at startup)
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SIGNING_SECRET`
- `STRIPE_PORTAL_CONFIGURATION_ID` (the customer-portal configuration every portal session is created against, a `bpc_…` id; required with the Stripe provider once `ENVIRONMENT=production`, validated wherever present)

For the coming-soon and waitlist launch, set `PAYMENTS_PROVIDER=disabled` and omit `STRIPE_PORTAL_CONFIGURATION_ID`. The app can run without Stripe credentials. Keep payments disabled when opening the waitlist. Enable the persisted `WAITLIST_MODE` flag in `app.feature_flags` before switching `COMING_SOON_MODE` off.

With `PAYMENTS_PROVIDER=disabled` the store is free-only whatever the flag says. To sell paid products, configure Stripe first, then turn `STORE_PAID_PRODUCTS` on in `app.feature_flags`.

With `PAYMENTS_PROVIDER=stripe` both secrets are required and the `replace-me` placeholder is rejected. Local defaults keep `PAYMENTS_PROVIDER=memory`; the README covers a local run against Stripe test mode.

`STRIPE_API_BASE_URL` points the Stripe client at the integration suites' WireMock container. It is an integration-test rig override only and never belongs in a TEST or PROD env file: a production runtime refuses to start with it set.

Terraform provisions the runtime settings. TEST runs a production build with the `stripe` provider and sandbox credentials. Before enabling paid flows in PROD, set the provider to `stripe`, configure its live credentials and pin the live portal configuration.

Webhook delivery differs per environment:

- **TEST** has no public DNS, so Stripe cannot post to it. The `stripe-webhook-relay` service in `deploy/docker-compose.infrastructure.yml` runs `stripe listen` inside the stack and starts with every deploy beside postgres: it dials out to Stripe with its dedicated sandbox CLI key, supplied as `STRIPE_API_KEY` in the host’s `stripe-relay.env`, receives the account's test-mode `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`, `invoice.paid`, `invoice.payment_failed`, `payment_method.attached`, `payment_method.automatically_updated` and `payment_method.detached` events and forwards them to the app over the compose network with the CLI's own signature. No Dashboard endpoint is registered for TEST. The signing secret is derived from the API key: run `stripe listen --print-secret` with the relay’s `STRIPE_API_KEY` in the environment once and put its output in the TEST env file as `STRIPE_WEBHOOK_SIGNING_SECRET`; a rotated key needs the command run again. The key must be one `stripe listen` accepts (a test-mode secret key, or a restricted key that the command accepts on a dry run). Events that arrive while the relay is down are not redelivered: `stripe listen` has no redelivery, so the platform's copy of a subscription lags until Stripe sends the next event for it.
- **PROD** has a public domain, so Stripe posts to the Dashboard endpoint `<PUBLIC_APP_URL>/api/stripe/webhooks` (live mode) and the relay does not run. Register it for the `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`, `invoice.paid`, `invoice.payment_failed`, `payment_method.attached`, `payment_method.automatically_updated` and `payment_method.detached` events; that endpoint's signing secret becomes `STRIPE_WEBHOOK_SIGNING_SECRET`. Where the app is served under a mount path, the path precedes `/api/`.

Each deployed environment's Stripe Dashboard (test mode for TEST, live mode for PROD) also needs these settings, which nothing in the app can set or check:

- **Customer emails** (Settings → Business → Customer emails): turn on **Successful payments** and **Refunds**, so the client gets Stripe's receipt for every payment and its notice for every refund. Stripe's receipt is the payment record; the platform sends no receipt of its own.
- **Customer portal configuration**: the platform creates every portal session against the configuration named by `STRIPE_PORTAL_CONFIGURATION_ID`, which allows payment-method updates only: subscription cancellation, subscription updates (switching plans) and customer-information updates off. TEST uses `bpc_1UNB5VJISLAbTg1k49odtOIK`, provisioned by `terraform-infra`. For live mode, create a configuration with payment-method updates on and cancellation, subscription updates and customer updates off (Dashboard → Settings → Billing → Customer portal, or `POST /v1/billing_portal/configurations`), then set its id as `STRIPE_PORTAL_CONFIGURATION_ID` in the PROD env file. The platform opens portal sessions only to the payment-method update flow and sends the client back to her Settings when she finishes, but a portal that allowed cancellation would let her cancel outside the platform's refund rules.
  - Fallback only: a runtime without `STRIPE_PORTAL_CONFIGURATION_ID` (local runs against Stripe test mode) gets Stripe's default configuration, which Stripe creates on the account's first portal session and which allows cancellation and customer updates; turn those off in the Dashboard's default customer-portal settings for such an account.
- **Failed renewals** (Billing → Revenue recovery): Smart Retries on, **Send emails when card payments fail** on, and the subscription status after all retries fail set to **Cancel the subscription**. Stripe retries a failed renewal and emails the client; while a renewal is unpaid her portal shows a payment problem, and when Stripe cancels the subscription after its last retry the platform mirrors the cancellation and her portal closes. Leaving the subscription past due or unpaid would keep her portal open with a payment problem indefinitely.
- **Trial reminder emails** (Settings → Billing → Subscriptions and emails, "Send a reminder email 7 days before a free trial ends"): off, in test and live mode. The platform moves a client's first renewal to her paid-through by ending a trial on that date; with the reminder on, Stripe would email her about a free trial ending. Checked at every release.

Renewal hold: every first coaching payment pauses collection on its subscription with behaviour `void` and no resume date, whichever start choice the client made, so no renewal is charged before day 1. A renewal is never held. The subscription stays `active` in Stripe, and every cycle invoice until the hold ends is created and voided; voided cycle invoices in the Dashboard are expected, nobody was charged. The hold ends when version 1 of her program is published (day 1): the platform sends one update that clears the pause and sets `trial_end` to her paid-through (day 1 plus her coaching bundle's length, in whole seconds) without proration. From then until her first renewal she shows as `trialing` in the Dashboard. Asking to start now does not touch the hold.

Renewal start not confirmed: when the platform started her paid period and Stripe did not confirm that update, the log holds an error with category `coaching_subscription_renewal_start_failure` and her subscription stays held in Stripe. List every such subscription with:

```sql
select id, client_id, stripe_subscription_id, day_one, paid_through
from app.coaching_subscriptions
where status = 'active' and day_one is not null and renewal_confirmed_at is null
order by day_one;
```

Repair each by hand in the Dashboard: open the subscription named by `stripe_subscription_id`, resume collection, and set its trial end to her `paid_through`. A repaired subscription stays in the listing until her first renewal is paid, which records the confirmation.

Refunds are issued by the coach in the Stripe Dashboard (Payments → the charge → Refund), never by the platform. A client cancellation that owes a refund emails the coach the amount and the deadline; the platform records what Stripe refunded from `charge.refunded` on the subscription whose first payment was refunded, and a partial refund lowers what is still due. A refund of any other payment of the same customer is acknowledged and logged, and changes no subscription. A subscription the coach cancels in the Dashboard ends the client's access when Stripe reports it ended, and records no refund due; a refund she issues there anyway is still recorded as refunded.

Stripe test-mode behaviour behind these rules was probed on 2026-10-02 against API version `2026-08-26.dahlia`: pausing collection on a just-paid subscription keeps it `active` and voids each cycle invoice; an explicit cancellation date set on a paused subscription holds across a voided cycle; an immediate cancellation without proration raises no final invoice; and nothing on a refunded charge names its subscription, so refunds are matched to the client by Stripe customer. On 2026-12-11, against API version `2026-08-26.dahlia` with a test clock, the day 1 update was probed on a subscription held with behaviour `void` and no resume date: one update that clears the pause and sets `trial_end` without proration leaves it `trialing` with no pause and raises one paid invoice of zero amount (billing reason `subscription_update`) ending on that date; a cancellation set for that same date keeps the trial end and ends the subscription on it with no charge; without a cancellation the first renewal is charged on that date for the full bundle amount (billing reason `subscription_cycle`) and the subscription turns `active`; and a subscription still held past its first cycle stays `active` with the pause in place and a voided cycle invoice, with nothing charged.

## PROD

PROD uses the same two host files as TEST, `/srv/apps/eli-coach-platform/.env` and `/srv/postgres/eli-coach-platform.env`, created and synced by `terraform-infra` from SOPS-encrypted values. This repository holds no PROD value.

The app file sets `PUBLIC_APP_URL=https://evoa.fit`. PROD runs with `ENVIRONMENT=production`, so config validation requires the keys marked "required once `ENVIRONMENT=production`" above and rejects the `replace-me` placeholder on the keys documented above as validated, the `static` bot-detection provider, and the `memory` payments, email and client-media providers. A runtime missing one fails at startup and the container exits. Stripe delivers webhooks to the Dashboard endpoint described under [Payments](#payments-stripe), not through the relay.

Keys to preserve. These cannot be regenerated without losing data, so a re-provision never replaces or drops them. Rotating one is a deliberate, separate change:

- `CLIENT_MEDIA_KEY` with `CLIENT_MEDIA_KEY_ID` in the app file. Every stored progress photo is encrypted with the key its record names; a different key makes them unreadable.
- `BACKUP_RESTIC_PASSWORD` in the Postgres file. It encrypts the backup repository; without it no snapshot can be restored. Introduced by the backup work (GEN-241 unit I9); keep it from the moment it exists.
- `POSTGRES_PASSWORD`, `APP_DB_APP_PASSWORD` and `APP_DB_MIGRATION_PASSWORD` in the Postgres file, with the app file's `DATABASE_PASSWORD` matching the app role's. The Postgres image sets `POSTGRES_PASSWORD`, and `docker-init-bootstrap.sh` sets the `APP_DB_*` roles, from the file only when the data directory is first initialised; later, the passwords stored in the database are the truth and a changed file value no longer matches them. Rotate them with `ALTER ROLE` and update both files together.

## Local authoring model

Local development uses gitignored files in the repository root:

- `.env`
- `.env.postgres`

Create them from the checked-in local templates with:

```bash
pnpm local:prepare
```

The local templates default to:

- PostgreSQL on `127.0.0.1:55437`
- the full-stack app on `http://localhost:3000`
- separate runtime, migration, and bootstrap credentials for database access

Local development reads those files directly from the repository root.

The app startup uses standard framework/runtime env loading:

- Vite config loads root `.env` values with `loadEnv(...)`
- local React Router dev startup uses Node's native `--env-file`
- server runtime code reads server-only values from `process.env`

## CI deploy credentials owned by this repository

This repository uses a small set of GitHub Actions secrets and variables for CI/CD transport and TEST host access.

These are not application runtime secrets.

They do not replace the TEST or PROD `.env` files created by `terraform-infra`.

- `TAILSCALE_OAUTH_CLIENT_ID` and `TAILSCALE_OAUTH_SECRET` as secrets of the `test` environment, which only `main` may use; never as repository secrets, which every branch can read
- `TEST_SSH_KNOWN_HOSTS` and `TEST_EDGE_HOSTNAME` as repository variables, managed by the `terraform-infra` control plane
- `TEST_NODE_HOSTNAME` as a repository variable, set by hand

Host fingerprints and hostnames are public, so they are variables and stay readable.

`TEST_EDGE_HOSTNAME` should be only the hostname Traefik uses on the TEST VM.

`TEST_NODE_HOSTNAME` should be the stable Tailscale/MagicDNS hostname of the TEST VM. CI resolves the current Tailscale IP dynamically after connecting to the tailnet.

The TEST app mount path is part of the application architecture and is currently fixed to `/eli-coach-platform`.

Deploy and rollback jobs use their GitHub Actions job token with `packages: read` to pull Evoa images. The host receives the token over SSH standard input and uses a temporary Docker configuration for the deployment.

The actual TEST and PROD runtime env contents remain owned by `terraform-infra`.
