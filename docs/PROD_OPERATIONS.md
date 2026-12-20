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
