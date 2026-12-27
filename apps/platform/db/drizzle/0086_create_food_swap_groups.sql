CREATE TABLE "app"."food_swap_group_members" (
	"food_id" uuid PRIMARY KEY NOT NULL,
	"swap_group_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."food_swap_groups" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_account_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."food_swap_group_members" ADD CONSTRAINT "food_swap_group_members_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "app"."foods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."food_swap_group_members" ADD CONSTRAINT "food_swap_group_members_swap_group_id_food_swap_groups_id_fk" FOREIGN KEY ("swap_group_id") REFERENCES "app"."food_swap_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."food_swap_groups" ADD CONSTRAINT "food_swap_groups_owner_account_id_accounts_id_fk" FOREIGN KEY ("owner_account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "food_swap_group_members_swap_group_id_index" ON "app"."food_swap_group_members" USING btree ("swap_group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "food_swap_groups_owner_name_unique" ON "app"."food_swap_groups" USING btree ("owner_account_id",lower(btrim("name")));