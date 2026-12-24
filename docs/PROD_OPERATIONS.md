# PROD Operations

How an agent or the owner looks at the PROD host and, when the owner asks, cleans up test data. The rules on what needs the owner's yes are in [AGENTS.md](../AGENTS.md#prod-access); this file is the how.

## Connecting

PROD is `eli-coach-platform-prod` on the tailnet. Only a local session on the owner's Mac can reach it, through the owner's Tailscale login, as `root`:

```bash
tailscale ssh root@eli-coach-platform-prod '<command>'
```

Use `tailscale ssh`, which checks the host key itself; plain `ssh` has no pinned key on the Mac. Run one command per call rather than an interactive shell, so every command is visible in the conversation.

## Layout

| What | Where |
| --- | --- |
| App container | `eli-coach-platform-prod-platform-<blue\|green>`; the live colour is in `/srv/apps/eli-coach-platform/active-color` |
| Postgres container | `eli-coach-platform-prod-postgres`, database `eli_coach_platform`, tables in schema `app` |
| Release ledger | `/srv/apps/eli-coach-platform/releases.jsonl`; the last line is the live release |
| Env files (never print) | `/srv/apps/eli-coach-platform/.env`, `/srv/postgres/eli-coach-platform.env` |
| Edge | `traefik-prod` |
| Backups | `/usr/local/bin/app-backup`, nightly through `app-backup@eli-coach-platform.timer` |

Deploys and rollbacks go through the workflows in [RELEASE_AND_ROLLBACK.md](RELEASE_AND_ROLLBACK.md), never through this host by hand.

## Looking

```bash
docker ps --format '{{.Names}}\t{{.Status}}'
tail -n 1 /srv/apps/eli-coach-platform/releases.jsonl
docker logs --since 1h --tail 200 "eli-coach-platform-prod-platform-$(cat /srv/apps/eli-coach-platform/active-color)"
df -h / && free -m
systemctl list-timers --no-pager | grep app-backup
app-backup list eli-coach-platform
```

Always bound logs with `--since` and `--tail`. Logs can carry client details: quote the lines that show the problem, not the stream.

## Reading the database

One recipe, read-only by construction:

```bash
docker exec -i eli-coach-platform-prod-postgres sh -c '
  PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=15s -c lock_timeout=3s" \
  psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
select current_database(), current_user, current_setting('transaction_read_only');
-- the query, with a LIMIT
SQL
```

The first line proves which database answered and that the session cannot write. Give every query a `LIMIT`, and report clients as counts and ids.

## Timed notices

The app checks every 5 minutes for clients whose check-in form is due, saves a notice for each and emails her. The same check reminds a client whose form is still due two days after she was told: it saves a reminder and emails her. Run the queries below through the recipe above. They return ids, counts, times, statuses, error classes and codes, and failure kinds only.

### Is the check alive?

```sql
select work, last_started_at, last_finished_at, last_outcome,
  last_error_class, last_error_code, last_succeeded_at, last_items_failed,
  now() - last_finished_at as since_last_finish,
  last_finished_at is null or last_started_at > last_finished_at as running_or_stopped
from app.scheduled_work_runs
order by work
limit 20;
```

Healthy:

- `check-in-form-due-notices` finished within the last 5 minutes and `check-in-form-attachments-clean-up` within the last 30, give or take the length of a run.
- `last_outcome` is `succeeded`. When it is `failed`, `last_error_code` tells most: a five-character code, such as `42501` for a refused permission, comes from Postgres.
- `last_items_failed` is 0 for the notices. It is the number of notices and reminders the last run could not check or save, so a client who failed both counts twice; each is tried again on the next run. The clean-up reports no number.

`running_or_stopped` true for longer than one interval means a run started and never finished. A work with no row has not run since this release was deployed. During a release both copies write the row; the later write wins.

An email that fails does not fail the run, so read the failed notices and reminders too.

### Due notices

Saved, email not delivered yet: not tried, held until 8:00 her time, or between retries, which are at least 30 minutes apart.

```sql
select id, client_id, noticed_at, email_attempts,
  email_last_attempt_at, email_last_failure
from app.check_in_form_due_notices
where email_status = 'waiting'
order by noticed_at
limit 100;
```

### Failed notices

Email given up 23 hours after the first attempt.

```sql
select id, client_id, noticed_at, email_attempts,
  email_last_attempt_at, email_last_failure
from app.check_in_form_due_notices
where email_status = 'failed'
order by email_last_attempt_at desc
limit 100;
```

### Due reminders

Saved, email not delivered yet, under the same rules as a notice.

```sql
select reminder.id, notice.client_id, reminder.reminded_at,
  reminder.email_attempts, reminder.email_last_attempt_at,
  reminder.email_last_failure
from app.check_in_form_reminders reminder
join app.check_in_form_due_notices notice on notice.id = reminder.notice_id
where reminder.email_status = 'waiting'
order by reminder.reminded_at
limit 100;
```

### Failed reminders

Email given up 23 hours after the first attempt.

```sql
select reminder.id, notice.client_id, reminder.reminded_at,
  reminder.email_attempts, reminder.email_last_attempt_at,
  reminder.email_last_failure
from app.check_in_form_reminders reminder
join app.check_in_form_due_notices notice on notice.id = reminder.notice_id
where reminder.email_status = 'failed'
order by reminder.email_last_attempt_at desc
limit 100;
```

### Why an email failed

`email_last_failure` is the reason, for a notice and for a reminder:

| Kind | Meaning |
| --- | --- |
| `rejected` | The provider refused the email with status 400, 401 or 403: a bad request, API key, sender or domain |
| `unconfirmed` | The provider did not confirm it: unreachable, rate limited, an error of its own, or a refusal with another status, such as 422 for a missing or invalid field. A 422 comes back on every attempt, so if the kind repeats, look the email up in Resend's own log |
| `timed-out` | No answer in 10 seconds |
| `no-contact` | Her client record was not found, so there was no address or name to send to |
| `threw` | The attempt raised an error; its class, and its code if it has one, are in the log under `check_in_form_due_email_attempt_failed`, or `check_in_form_reminder_email_attempt_failed` for a reminder |

The kind belongs to the last failed attempt whose outcome was recorded. When an attempt ends before its outcome is recorded, such as when the app stopped, the kind stays that of an earlier attempt, older than `email_last_attempt_at`, or empty if there was none.

Resending is not supported. The bell item of a failed notice or reminder was still delivered.

### What is in the log

A notice or reminder that could not be checked or saved, a failed email attempt, an email given up, a run that failed and a run that could not be recorded are in the log:

```bash
docker logs --since 24h --tail 2000 "eli-coach-platform-prod-platform-$(cat /srv/apps/eli-coach-platform/active-color)" 2>&1 \
  | grep -B2 -A6 -E 'check_in_form_due_notice_not_saved|check_in_form_due_email_attempt_failed|check_in_form_due_email_given_up|check_in_form_reminder_not_saved|check_in_form_reminder_email_attempt_failed|check_in_form_reminder_email_given_up|Scheduled work failed|Scheduled work run not recorded'
```

The app logs errors to stderr, so `grep` sees them only with `2>&1`.

## Cleaning up test data

Only data the owner created while testing on PROD, and only after the owner's yes for that operation.

1. **Find the targets.** With the read recipe, list the exact ids to remove and every row that goes with them: follow the foreign keys, `ON DELETE CASCADE` ones included, and count each table.
2. **Show the owner** that list (table, ids, counts) and the statements. The approval is for those ids, not for a `WHERE` clause.
3. **Back up.** `BACKUP_LABEL=cleanup-<date> app-backup db eli-coach-platform` must exit 0; keep the `snapshot=<id>` from its last line.
4. **Change inside one transaction**, without the read-only option, deleting by id only:

   ```sql
   begin;
   set local statement_timeout = '15s';
   set local lock_timeout = '3s';
   -- re-select the approved rows; stop if they are not the approved ones
   -- delete ... where id in (<approved ids>) returning id;
   -- compare every returned set and every dependent count with the approved list
   commit; -- or rollback on any difference
   ```

5. **Report** the snapshot id and what was removed.

Rows are not the whole of a test account: its Clerk user, its Stripe customer and its uploaded files live outside the database. Name them in step 1 and remove them through Clerk, Stripe and the app, not by hand on the host.

## Not built yet

Access today rests on these rules and nothing else: root can do anything. Planned hardening: a restricted Unix user with a fixed command set, a read-only database role, Tailscale SSH check mode on the write path, and harness permission rules.
