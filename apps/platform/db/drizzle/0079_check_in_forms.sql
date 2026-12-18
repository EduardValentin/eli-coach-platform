CREATE TABLE "app"."check_in_forms" (
	"id" uuid PRIMARY KEY NOT NULL,
	"client_id" uuid NOT NULL,
	"program_id" uuid NOT NULL,
	"send_id" uuid NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	"plan_week" integer NOT NULL,
	"weekly_call_id" uuid,
	"overall_feeling" smallint NOT NULL,
	"energy" smallint NOT NULL,
	"sleep" smallint NOT NULL,
	"sessions_done" smallint NOT NULL,
	"went_well" text NOT NULL,
	"was_hard" text NOT NULL,
	"pain" boolean NOT NULL,
	"pain_where" text,
	"pain_when" text,
	"nutrition_ease" smallint NOT NULL,
	"nutrition_comment" text,
	"anything_else" text,
	CONSTRAINT "check_in_forms_plan_week_check" CHECK ("app"."check_in_forms"."plan_week" >= 1),
	CONSTRAINT "check_in_forms_overall_feeling_check" CHECK ("app"."check_in_forms"."overall_feeling" between 1 and 5),
	CONSTRAINT "check_in_forms_energy_check" CHECK ("app"."check_in_forms"."energy" between 1 and 5),
	CONSTRAINT "check_in_forms_sleep_check" CHECK ("app"."check_in_forms"."sleep" between 1 and 5),
	CONSTRAINT "check_in_forms_nutrition_ease_check" CHECK ("app"."check_in_forms"."nutrition_ease" between 1 and 5),
	CONSTRAINT "check_in_forms_sessions_done_check" CHECK ("app"."check_in_forms"."sessions_done" between 0 and 99),
	CONSTRAINT "check_in_forms_went_well_length_check" CHECK (char_length("app"."check_in_forms"."went_well") between 1 and 2000),
	CONSTRAINT "check_in_forms_was_hard_length_check" CHECK (char_length("app"."check_in_forms"."was_hard") between 1 and 2000),
	CONSTRAINT "check_in_forms_pain_where_length_check" CHECK ("app"."check_in_forms"."pain_where" is null or char_length("app"."check_in_forms"."pain_where") between 1 and 500),
	CONSTRAINT "check_in_forms_pain_when_length_check" CHECK ("app"."check_in_forms"."pain_when" is null or char_length("app"."check_in_forms"."pain_when") between 1 and 500),
	CONSTRAINT "check_in_forms_pain_where_with_pain_check" CHECK (("app"."check_in_forms"."pain_where" is null) = (not "app"."check_in_forms"."pain")),
	CONSTRAINT "check_in_forms_pain_when_with_pain_check" CHECK (("app"."check_in_forms"."pain_when" is null) = (not "app"."check_in_forms"."pain")),
	CONSTRAINT "check_in_forms_nutrition_comment_length_check" CHECK ("app"."check_in_forms"."nutrition_comment" is null or char_length("app"."check_in_forms"."nutrition_comment") between 1 and 2000),
	CONSTRAINT "check_in_forms_anything_else_length_check" CHECK ("app"."check_in_forms"."anything_else" is null or char_length("app"."check_in_forms"."anything_else") between 1 and 2000)
);
--> statement-breakpoint
ALTER TABLE "app"."check_in_forms" ADD CONSTRAINT "check_in_forms_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "app"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."check_in_forms" ADD CONSTRAINT "check_in_forms_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "app"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."check_in_forms" ADD CONSTRAINT "check_in_forms_weekly_call_id_check_ins_id_fk" FOREIGN KEY ("weekly_call_id") REFERENCES "app"."check_ins"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "check_in_forms_client_id_send_id_unique" ON "app"."check_in_forms" USING btree ("client_id","send_id");--> statement-breakpoint
CREATE UNIQUE INDEX "check_in_forms_client_id_weekly_call_id_unique" ON "app"."check_in_forms" USING btree ("client_id","weekly_call_id") WHERE "app"."check_in_forms"."weekly_call_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "check_in_forms_client_id_plan_week_unique" ON "app"."check_in_forms" USING btree ("client_id","plan_week") WHERE "app"."check_in_forms"."weekly_call_id" is null;