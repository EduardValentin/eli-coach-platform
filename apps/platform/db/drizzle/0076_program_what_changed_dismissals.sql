CREATE TABLE "app"."program_what_changed_dismissals" (
	"program_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"dismissed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "program_what_changed_dismissals_program_id_version_number_pk" PRIMARY KEY("program_id","version_number")
);
--> statement-breakpoint
ALTER TABLE "app"."program_what_changed_dismissals" ADD CONSTRAINT "program_what_changed_dismissals_version_fk" FOREIGN KEY ("program_id","version_number") REFERENCES "app"."program_versions"("program_id","number") ON DELETE no action ON UPDATE no action;