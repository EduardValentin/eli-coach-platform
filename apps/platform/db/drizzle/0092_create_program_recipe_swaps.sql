CREATE TABLE "app"."program_recipe_swaps" (
	"program_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"day" date NOT NULL,
	"placed_recipe_id" text NOT NULL,
	"alternative_id" text NOT NULL,
	"swapped_at" timestamp with time zone NOT NULL,
	CONSTRAINT "program_recipe_swaps_pk" PRIMARY KEY("program_id","version_number","day","placed_recipe_id")
);
--> statement-breakpoint
ALTER TABLE "app"."program_recipe_swaps" ADD CONSTRAINT "program_recipe_swaps_version_fk" FOREIGN KEY ("program_id","version_number") REFERENCES "app"."program_versions"("program_id","number") ON DELETE cascade ON UPDATE no action;