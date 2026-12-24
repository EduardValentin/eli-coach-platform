CREATE TABLE "app"."check_in_form_reminders" (
	"id" uuid PRIMARY KEY NOT NULL,
	"notice_id" uuid NOT NULL,
	"reminded_at" timestamp with time zone NOT NULL,
	"email_status" text NOT NULL,
	"email_attempts" integer DEFAULT 0 NOT NULL,
	"email_first_attempt_at" timestamp with time zone,
	"email_last_attempt_at" timestamp with time zone,
	"email_last_failure" text,
	CONSTRAINT "check_in_form_reminders_email_status_check" CHECK ("app"."check_in_form_reminders"."email_status" in ('waiting', 'sent', 'failed', 'not-needed')),
	CONSTRAINT "check_in_form_reminders_email_attempts_check" CHECK ("app"."check_in_form_reminders"."email_attempts" >= 0)
);
--> statement-breakpoint
ALTER TABLE "app"."check_in_form_reminders" ADD CONSTRAINT "check_in_form_reminders_notice_id_check_in_form_due_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "app"."check_in_form_due_notices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "check_in_form_reminders_notice_id_unique" ON "app"."check_in_form_reminders" USING btree ("notice_id");--> statement-breakpoint
CREATE INDEX "check_in_form_reminders_waiting_email_last_attempt_at_index" ON "app"."check_in_form_reminders" USING btree ("email_last_attempt_at") WHERE "app"."check_in_form_reminders"."email_status" = 'waiting';