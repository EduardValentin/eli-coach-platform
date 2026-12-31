CREATE TABLE "app"."food_program_usages" (
	"food_id" uuid NOT NULL,
	"program_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	CONSTRAINT "food_program_usages_program_id_version_number_food_id_pk" PRIMARY KEY("program_id","version_number","food_id")
);
--> statement-breakpoint
CREATE TABLE "app"."recipe_program_usages" (
	"recipe_id" uuid NOT NULL,
	"program_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	CONSTRAINT "recipe_program_usages_program_id_version_number_recipe_id_pk" PRIMARY KEY("program_id","version_number","recipe_id")
);
--> statement-breakpoint
ALTER TABLE "app"."food_program_usages" ADD CONSTRAINT "food_program_usages_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "app"."foods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."recipe_program_usages" ADD CONSTRAINT "recipe_program_usages_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "app"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "food_program_usages_food_idx" ON "app"."food_program_usages" USING btree ("food_id");--> statement-breakpoint
CREATE INDEX "recipe_program_usages_recipe_idx" ON "app"."recipe_program_usages" USING btree ("recipe_id");