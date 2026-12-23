CREATE TABLE "app"."unfinished_check_in_forms" (
	"client_id" uuid PRIMARY KEY NOT NULL,
	"send_id" uuid NOT NULL,
	"answers" jsonb NOT NULL,
	"changed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."unfinished_check_in_forms" ADD CONSTRAINT "unfinished_check_in_forms_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "app"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "unfinished_check_in_forms_changed_at_index" ON "app"."unfinished_check_in_forms" USING btree ("changed_at");