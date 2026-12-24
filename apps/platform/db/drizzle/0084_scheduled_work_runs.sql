CREATE TABLE "app"."scheduled_work_runs" (
	"work" text PRIMARY KEY NOT NULL,
	"last_started_at" timestamp with time zone NOT NULL,
	"last_finished_at" timestamp with time zone,
	"last_outcome" text,
	"last_error_class" text,
	"last_error_code" text,
	"last_succeeded_at" timestamp with time zone,
	"last_items_failed" integer,
	CONSTRAINT "scheduled_work_runs_last_outcome_check" CHECK ("app"."scheduled_work_runs"."last_outcome" in ('succeeded', 'failed')),
	CONSTRAINT "scheduled_work_runs_last_items_failed_check" CHECK ("app"."scheduled_work_runs"."last_items_failed" >= 0)
);
