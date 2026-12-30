import {
  ABSENT_VALUE,
  type SortChoice,
  type SortDirection,
} from "~/shared/design-system/lib";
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
  TableMessage,
  TableRow,
  type TableSort,
} from "~/shared/design-system/primitives";
import { Pencil } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { useNavigate } from "react-router";

import { ALLERGEN_NAMES } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/allergen-vocabulary";
import type {
  FoodSortKey,
  FoodView,
  NutritionTagView,
} from "~/bounded-contexts/programs/nutrition-library/public/foods";
import { foodEditorPath } from "~/bounded-contexts/programs/nutrition-library/public/paths";
import { allergensText } from "~/bounded-contexts/programs/nutrition-library/ui/shared/allergens";
import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";
import type { LibraryReturnState } from "~/bounded-contexts/programs/nutrition-library/ui/coach/nutrition/library-address";
import { swapGroupNamesByFoodId } from "~/bounded-contexts/programs/nutrition-library/ui/coach/swap-groups/swap-group-names";
import { FOOD_ICON_APPEARANCE } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import { TagPill } from "~/bounded-contexts/programs/nutrition-library/ui/shared/tag-pill";

import { CATEGORY_LABELS } from "./food-form";

const VALUE_COLUMNS: readonly { key: FoodSortKey; label: string }[] = [
  { key: "kcal", label: "kcal" },
  { key: "protein", label: "Protein" },
  { key: "carb", label: "Carbs" },
  { key: "fat", label: "Fat" },
];

const UNSORTED_COLUMNS = ["Allergens", "Swap group", "Tags", "Actions"];

const COLUMN_COUNT = 1 + VALUE_COLUMNS.length + UNSORTED_COLUMNS.length;

const HEAD_SORTS: Readonly<Record<SortDirection, TableSort>> = {
  asc: "ascending",
  desc: "descending",
};

const VALUE_CELL = "text-sm text-text-secondary tabular-nums";

type FoodTableProps = {
  emptyMessage: ReactNode;
  foods: readonly FoodView[];
  onSort: (key: FoodSortKey) => void;
  returnState: LibraryReturnState;
  sort: SortChoice<FoodSortKey>;
  swapGroups: readonly SwapGroupView[];
  tags: readonly NutritionTagView[];
};

export function FoodTable({
  emptyMessage,
  foods,
  onSort,
  returnState,
  sort,
  swapGroups,
  tags,
}: FoodTableProps) {
  const swapGroupNames = swapGroupNamesByFoodId(swapGroups);
  const headSortOf = (key: FoodSortKey): TableSort =>
    sort.key === key ? HEAD_SORTS[sort.direction] : "none";

  return (
    <Card variant="table-panel">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead onSort={() => onSort("name")} sort={headSortOf("name")}>
              Food
            </TableHead>
            {VALUE_COLUMNS.map(({ key, label }) => (
              <TableHead
                key={key}
                onSort={() => onSort(key)}
                sort={headSortOf(key)}
                spacing="compact"
              >
                {label}
              </TableHead>
            ))}
            {UNSORTED_COLUMNS.map((column) => (
              <TableHead key={column}>{column}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {foods.length === 0 ? (
            <TableMessage colSpan={COLUMN_COUNT}>{emptyMessage}</TableMessage>
          ) : (
            foods.map((food) => (
              <FoodRow
                food={food}
                key={food.id}
                returnState={returnState}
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
  returnState,
  swapGroupName = ABSENT_VALUE,
  tags,
}: {
  food: FoodView;
  returnState: LibraryReturnState;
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
      <TableCell className={VALUE_CELL} spacing="compact">
        {food.kcal}
      </TableCell>
      <TableCell
        className={VALUE_CELL}
        spacing="compact"
      >{`${food.protein}g`}</TableCell>
      <TableCell
        className={VALUE_CELL}
        spacing="compact"
      >{`${food.carb}g`}</TableCell>
      <TableCell
        className={VALUE_CELL}
        spacing="compact"
      >{`${food.fat}g`}</TableCell>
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
                onSelect: () =>
                  void navigate(foodEditorPath(food.id), {
                    state: returnState,
                  }),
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
