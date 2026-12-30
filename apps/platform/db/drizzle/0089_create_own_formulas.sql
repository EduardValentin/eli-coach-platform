CREATE TABLE "app"."own_formulas" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_account_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"weight_multiplier" numeric(7, 2) NOT NULL,
	"height_multiplier" numeric(7, 2) NOT NULL,
	"age_multiplier" numeric(7, 2) NOT NULL,
	"constant" numeric(7, 2) NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."own_formulas" ADD CONSTRAINT "own_formulas_owner_account_id_accounts_id_fk" FOREIGN KEY ("owner_account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "own_formulas_owner_name_unique" ON "app"."own_formulas" USING btree ("owner_account_id",lower(btrim("name")));