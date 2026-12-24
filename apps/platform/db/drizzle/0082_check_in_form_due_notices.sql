CREATE TABLE "app"."check_in_form_due_notices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"client_id" uuid NOT NULL,
	"last_form_id" uuid,
	"noticed_at" timestamp with time zone NOT NULL,
	"email_status" text NOT NULL,
	"email_attempts" integer DEFAULT 0 NOT NULL,
	"email_first_attempt_at" timestamp with time zone,
	"email_last_attempt_at" timestamp with time zone,
	"email_last_failure" text,
	CONSTRAINT "check_in_form_due_notices_email_status_check" CHECK ("app"."check_in_form_due_notices"."email_status" in ('waiting', 'sent', 'failed', 'not-needed')),
	CONSTRAINT "check_in_form_due_notices_email_attempts_check" CHECK ("app"."check_in_form_due_notices"."email_attempts" >= 0)
);
--> statement-breakpoint
ALTER TABLE "app"."check_in_form_due_notices" ADD CONSTRAINT "check_in_form_due_notices_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "app"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."check_in_form_due_notices" ADD CONSTRAINT "check_in_form_due_notices_last_form_id_check_in_forms_id_fk" FOREIGN KEY ("last_form_id") REFERENCES "app"."check_in_forms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "check_in_form_due_notices_client_id_last_form_id_unique" ON "app"."check_in_form_due_notices" USING btree ("client_id","last_form_id") WHERE "app"."check_in_form_due_notices"."last_form_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "check_in_form_due_notices_client_id_no_form_unique" ON "app"."check_in_form_due_notices" USING btree ("client_id") WHERE "app"."check_in_form_due_notices"."last_form_id" is null;--> statement-breakpoint
CREATE INDEX "check_in_form_due_notices_waiting_email_last_attempt_at_index" ON "app"."check_in_form_due_notices" USING btree ("email_last_attempt_at") WHERE "app"."check_in_form_due_notices"."email_status" = 'waiting';