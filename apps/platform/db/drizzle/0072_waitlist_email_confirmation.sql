CREATE TABLE "app"."waitlist_confirmation_links" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entry_id" integer NOT NULL,
	"token_sha256" varchar(64) NOT NULL,
	"state" varchar(16) NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "waitlist_confirmation_links_token_sha256_hex" CHECK ("app"."waitlist_confirmation_links"."token_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "waitlist_confirmation_links_state_check" CHECK ("app"."waitlist_confirmation_links"."state" in ('valid', 'replaced', 'undelivered')),
	CONSTRAINT "waitlist_confirmation_links_expires_after_creation" CHECK ("app"."waitlist_confirmation_links"."expires_at" > "app"."waitlist_confirmation_links"."created_at")
);
--> statement-breakpoint
ALTER TABLE "app"."waitlist_entries" ADD COLUMN "confirmed_at" timestamp with time zone DEFAULT now();--> statement-breakpoint
ALTER TABLE "app"."waitlist_confirmation_links" ADD CONSTRAINT "waitlist_confirmation_links_entry_id_waitlist_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "app"."waitlist_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "waitlist_confirmation_links_token_sha256_unique" ON "app"."waitlist_confirmation_links" USING btree ("token_sha256");--> statement-breakpoint
CREATE INDEX "waitlist_confirmation_links_entry_id_idx" ON "app"."waitlist_confirmation_links" USING btree ("entry_id");