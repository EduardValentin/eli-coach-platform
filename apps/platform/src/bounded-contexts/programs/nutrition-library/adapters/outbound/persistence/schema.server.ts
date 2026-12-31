import { appSchema } from "~/shared/database";
import {
  ALLERGENS,
  COOKING_METHODS,
  FOOD_CATEGORIES,
  FOOD_ICONS,
  MAX_FOOD_NAME_LENGTH,
  MAX_INSTRUCTIONS_LENGTH,
  MAX_RECIPE_NAME_LENGTH,
  MAX_SWAP_GROUP_NAME_LENGTH,
  RECIPE_ICONS,
  TAG_FAMILIES,
  type Allergen,
  type CookingMethod,
  type FoodCategory,
  type FoodIcon,
  type RecipeIcon,
  type TagFamily,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import { sql, type SQL } from "drizzle-orm";
import {
  check,
  index,
  integer,
  numeric,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { accountsTable } from "~/bounded-contexts/access/accounts/adapters/outbound/persistence/schema.server";

const MACRO_PER_100G = { precision: 7, scale: 2, mode: "number" } as const;

export const nutritionTagsTable = appSchema.table(
  "nutrition_tags",
  {
    id: varchar("id", { length: 40 }).primaryKey(),
    family: varchar("family", { length: 16 }).$type<TagFamily>().notNull(),
    label: varchar("label", { length: 40 }).notNull(),
    displayOrder: integer("display_order").notNull(),
  },
  (table) => [
    check(
      "nutrition_tags_family_check",
      sql`${table.family} in (${quotedList(TAG_FAMILIES)})`,
    ),
  ],
);

export const foodsConstraints = {
  nameUnique: "foods_owner_name_unique",
} as const;

export const foodsTable = appSchema.table(
  "foods",
  {
    id: uuid("id").primaryKey(),
    ownerAccountId: uuid("owner_account_id")
      .notNull()
      .references(() => accountsTable.id),
    name: varchar("name", { length: MAX_FOOD_NAME_LENGTH }).notNull(),
    category: varchar("category", { length: 16 })
      .$type<FoodCategory>()
      .notNull(),
    icon: varchar("icon", { length: 16 }).$type<FoodIcon>().notNull(),
    kcal: numeric("kcal", MACRO_PER_100G).notNull(),
    protein: numeric("protein", MACRO_PER_100G).notNull(),
    carb: numeric("carb", MACRO_PER_100G).notNull(),
    fat: numeric("fat", MACRO_PER_100G).notNull(),
    defaultPortionGrams: integer("default_portion_grams").notNull(),
    allergens: text("allergens").array().$type<Allergen[]>(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex(foodsConstraints.nameUnique)
      .on(table.ownerAccountId, sql`lower(btrim(${table.name}))`)
      .where(sql`${table.archivedAt} is null`),
    check(
      "foods_category_check",
      sql`${table.category} in (${quotedList(FOOD_CATEGORIES)})`,
    ),
    check(
      "foods_icon_check",
      sql`${table.icon} in (${quotedList(FOOD_ICONS)})`,
    ),
    check(
      "foods_allergens_check",
      sql`${table.allergens} <@ array[${quotedList(ALLERGENS)}]::text[]`,
    ),
  ],
);

export const foodTagsTable = appSchema.table(
  "food_tags",
  {
    foodId: uuid("food_id")
      .notNull()
      .references(() => foodsTable.id, { onDelete: "cascade" }),
    tagId: varchar("tag_id", { length: 40 })
      .notNull()
      .references(() => nutritionTagsTable.id),
  },
  (table) => [
    primaryKey({
      name: "food_tags_pkey",
      columns: [table.foodId, table.tagId],
    }),
  ],
);

export const foodSwapGroupsConstraints = {
  nameUnique: "food_swap_groups_owner_name_unique",
} as const;

export const foodSwapGroupsTable = appSchema.table(
  "food_swap_groups",
  {
    id: uuid("id").primaryKey(),
    ownerAccountId: uuid("owner_account_id")
      .notNull()
      .references(() => accountsTable.id),
    name: varchar("name", { length: MAX_SWAP_GROUP_NAME_LENGTH }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex(foodSwapGroupsConstraints.nameUnique).on(
      table.ownerAccountId,
      sql`lower(btrim(${table.name}))`,
    ),
  ],
);

export const foodSwapGroupMembersTable = appSchema.table(
  "food_swap_group_members",
  {
    foodId: uuid("food_id")
      .primaryKey()
      .references(() => foodsTable.id, { onDelete: "cascade" }),
    swapGroupId: uuid("swap_group_id")
      .notNull()
      .references(() => foodSwapGroupsTable.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("food_swap_group_members_swap_group_id_index").on(table.swapGroupId),
  ],
);

export const recipesConstraints = {
  nameUnique: "recipes_owner_name_unique",
} as const;

export const recipesTable = appSchema.table(
  "recipes",
  {
    id: uuid("id").primaryKey(),
    ownerAccountId: uuid("owner_account_id")
      .notNull()
      .references(() => accountsTable.id),
    name: varchar("name", { length: MAX_RECIPE_NAME_LENGTH }).notNull(),
    prepMinutes: integer("prep_minutes").notNull(),
    cookMinutes: integer("cook_minutes").notNull(),
    instructions: varchar("instructions", {
      length: MAX_INSTRUCTIONS_LENGTH,
    }).notNull(),
    icon: varchar("icon", { length: 16 }).$type<RecipeIcon>(),
    photoId: uuid("photo_id"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex(recipesConstraints.nameUnique)
      .on(table.ownerAccountId, sql`lower(btrim(${table.name}))`)
      .where(sql`${table.archivedAt} is null`),
    check(
      "recipes_icon_check",
      sql`${table.icon} in (${quotedList(RECIPE_ICONS)})`,
    ),
  ],
);

export const recipeIngredientsTable = appSchema.table(
  "recipe_ingredients",
  {
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipesTable.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    foodId: uuid("food_id")
      .notNull()
      .references(() => foodsTable.id),
    grams: integer("grams").notNull(),
    method: varchar("method", { length: 16 }).$type<CookingMethod>().notNull(),
  },
  (table) => [
    primaryKey({
      name: "recipe_ingredients_pkey",
      columns: [table.recipeId, table.position],
    }),
    check(
      "recipe_ingredients_method_check",
      sql`${table.method} in (${quotedList(COOKING_METHODS)})`,
    ),
  ],
);

export const recipeTagsTable = appSchema.table(
  "recipe_tags",
  {
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipesTable.id, { onDelete: "cascade" }),
    tagId: varchar("tag_id", { length: 40 })
      .notNull()
      .references(() => nutritionTagsTable.id),
  },
  (table) => [
    primaryKey({
      name: "recipe_tags_pkey",
      columns: [table.recipeId, table.tagId],
    }),
  ],
);

export const foodProgramUsagesTable = appSchema.table(
  "food_program_usages",
  {
    foodId: uuid("food_id")
      .notNull()
      .references(() => foodsTable.id),
    programId: uuid("program_id").notNull(),
    versionNumber: integer("version_number").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.programId, table.versionNumber, table.foodId],
    }),
    index("food_program_usages_food_idx").on(table.foodId),
  ],
);

export const recipeProgramUsagesTable = appSchema.table(
  "recipe_program_usages",
  {
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipesTable.id),
    programId: uuid("program_id").notNull(),
    versionNumber: integer("version_number").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.programId, table.versionNumber, table.recipeId],
    }),
    index("recipe_program_usages_recipe_idx").on(table.recipeId),
  ],
);

function quotedList(values: readonly string[]): SQL {
  return sql.raw(values.map((value) => `'${value}'`).join(", "));
}
