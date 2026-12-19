CREATE TABLE "app"."check_in_form_attachments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"client_id" uuid NOT NULL,
	"send_id" uuid NOT NULL,
	"form_id" uuid,
	"position" smallint,
	"kind" text NOT NULL,
	"file_name" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"stored_at" timestamp with time zone NOT NULL,
	"storage_key" text NOT NULL,
	"key_id" text NOT NULL,
	CONSTRAINT "check_in_form_attachments_kind_check" CHECK ("app"."check_in_form_attachments"."kind" in ('image', 'pdf')),
	CONSTRAINT "check_in_form_attachments_size_bytes_check" CHECK ("app"."check_in_form_attachments"."size_bytes" > 0),
	CONSTRAINT "check_in_form_attachments_form_with_position_check" CHECK (("app"."check_in_form_attachments"."form_id" is null) = ("app"."check_in_form_attachments"."position" is null))
);
--> statement-breakpoint
ALTER TABLE "app"."check_in_form_attachments" ADD CONSTRAINT "check_in_form_attachments_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "app"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."check_in_form_attachments" ADD CONSTRAINT "check_in_form_attachments_form_id_check_in_forms_id_fk" FOREIGN KEY ("form_id") REFERENCES "app"."check_in_forms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "check_in_form_attachments_client_id_send_id_index" ON "app"."check_in_form_attachments" USING btree ("client_id","send_id");--> statement-breakpoint
CREATE INDEX "check_in_form_attachments_form_id_index" ON "app"."check_in_form_attachments" USING btree ("form_id");--> statement-breakpoint
CREATE INDEX "check_in_form_attachments_unsent_stored_at_index" ON "app"."check_in_form_attachments" USING btree ("stored_at") WHERE "app"."check_in_form_attachments"."form_id" is null;