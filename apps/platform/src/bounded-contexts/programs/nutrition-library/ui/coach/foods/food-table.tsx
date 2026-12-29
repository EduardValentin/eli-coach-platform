import { ABSENT_VALUE } from "~/shared/design-system/lib";
import { EmptyState } from "~/shared/design-system/portal";
import {
  Card,
  InlineWarning,
  ItemIdentity,
  RowActionsMenu,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/shared/design-system/primitives";
import { Pencil, Utensils } from "lucide-react";
import { Fragment } from "react";
import { useNavigate } from "react-router";

import { ALLERGEN_NAMES } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/allergen-vocabulary";
import type {
  FoodView,
  NutritionTagView,
} from "~/bounded-contexts/programs/nutrition-library/public/foods";
import { foodEditorPath } from "~/bounded-contexts/programs/nutrition-library/public/paths";
import { allergensText } from "~/bounded-contexts/programs/nutrition-library/ui/shared/allergens";
import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";
import { swapGroupNamesByFoodId } from "~/bounded-contexts/programs/nutrition-library/ui/coach/swap-groups/swap-group-names";
import { FOOD_ICON_APPEARANCE } from "~/bounded-contexts/programs/nutrition-library/ui/shared/food-icons";
import { TagPill } from "~/bounded-contexts/programs/nutrition-library/ui/shared/tag-pill";

import { CATEGORY_LABELS } from "./food-form";

const COLUMNS = [
  "Food",
  "kcal",
  "Protein",
  "Carbs",
  "Fat",
  "Allergens",
  "Swap group",
  "Tags",
  "Actions",
];

const VALUE_CELL = "text-sm text-text-secondary tabular-nums";

type FoodTableProps = {
  foods: readonly FoodView[];
  swapGroups: readonly SwapGroupView[];
  tags: readonly NutritionTagView[];
};

export function FoodTable({ foods, swapGroups, tags }: FoodTableProps) {
  const swapGroupNames = swapGroupNamesByFoodId(swapGroups);

  return (
    <Card variant="table-panel">
      <Table>
        <TableHeader>
          <TableRow>
            {COLUMNS.map((column) => (
              <TableHead key={column}>{column}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {foods.length === 0 ? (
            <TableRow>
              <TableCell className="p-0" colSpan={COLUMNS.length}>
                <EmptyState
                  description="Foods you add appear here."
                  icon={Utensils}
                  title="No foods yet"
                />
              </TableCell>
            </TableRow>
          ) : (
            foods.map((food) => (
              <FoodRow
                food={food}
                key={food.id}
                swapGroupName={swapGroupNames.get(food.id)}
                tags={tags}
              />
            ))
          )}
        </TableBody>
      </Table>
    </Card>
  );
}

function FoodRow({
  food,
  swapGroupName = ABSENT_VALUE,
  tags,
}: {
  food: FoodView;
  swapGroupName?: string;
  tags: readonly NutritionTagView[];
}) {
  const navigate = useNavigate();
  const foodTags = tags.filter((tag) => food.tagIds.includes(tag.id));

  return (
    <TableRow>
      <TableCell>
        <ItemIdentity
          icon={FOOD_ICON_APPEARANCE[food.icon].glyph}
          summary={CATEGORY_LABELS[food.category]}
          title={food.name}
        />
      </TableCell>
      <TableCell className={VALUE_CELL}>{food.kcal}</TableCell>
      <TableCell className={VALUE_CELL}>{`${food.protein}g`}</TableCell>
      <TableCell className={VALUE_CELL}>{`${food.carb}g`}</TableCell>
      <TableCell className={VALUE_CELL}>{`${food.fat}g`}</TableCell>
      <TableCell className={VALUE_CELL}>
        <div className="max-w-64 min-w-40">
          <FoodAllergens allergens={food.allergens} />
        </div>
      </TableCell>
      <TableCell className="text-sm wrap-anywhere text-text-secondary">
        {swapGroupName}
      </TableCell>
      <TableCell>
        <ul className="flex flex-wrap gap-1">
          {foodTags.map((tag) => (
            <li key={tag.id}>
              <TagPill tag={tag} />
            </li>
          ))}
        </ul>
      </TableCell>
      <TableCell>
        <div className="flex items-center justify-end">
          <RowActionsMenu
            actions={[
              {
                icon: Pencil,
                label: "Edit",
                name: "edit",
                onSelect: () => void navigate(foodEditorPath(food.id)),
              },
            ]}
            label={`Actions for ${food.name}`}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}

function FoodAllergens({ allergens }: Pick<FoodView, "allergens">) {
  if (allergens === null) {
    return <InlineWarning>{allergensText(allergens)}</InlineWarning>;
  }
  if (allergens.length === 0) return allergensText(allergens);

  return allergens.map((allergen, index) => (
    <Fragment key={allergen}>
      {index > 0 && " "}
      <span className="whitespace-nowrap">
        {ALLERGEN_NAMES[allergen]}
        {index < allergens.length - 1 && ","}
      </span>
    </Fragment>
  ));
}
