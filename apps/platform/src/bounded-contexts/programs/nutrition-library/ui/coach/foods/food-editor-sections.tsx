import { describedByOf, toggled } from "~/shared/design-system/lib";
import {
  SettingsBody,
  SettingsRow,
  SettingsRows,
  SettingsSection,
} from "~/shared/design-system/portal";
import {
  CheckboxChip,
  CheckboxField,
  FieldError,
  IconChoiceGrid,
  InlineProblem,
  InlineWarning,
  Input,
  Legend,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TagInput,
} from "~/shared/design-system/primitives";
import { Flame, Tags, Utensils, WheatOff } from "lucide-react";
import { useId, useState } from "react";
import type { PathValue, UseFormReturn } from "react-hook-form";

import {
  ALLERGENS,
  type Allergen,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import type { NutritionTagView } from "~/bounded-contexts/programs/nutrition-library/public/foods";
import {
  ALLERGEN_LABELS,
  ALLERGEN_RELATED_WORDS,
  allergensText,
} from "~/bounded-contexts/programs/nutrition-library/ui/shared/allergens";
import { FOOD_ICON_APPEARANCE } from "~/bounded-contexts/programs/nutrition-library/ui/shared/food-icons";
import {
  TAG_FAMILY_APPEARANCE,
  TAG_FAMILY_LABELS,
} from "~/bounded-contexts/programs/nutrition-library/ui/shared/tag-pill";

import {
  CATEGORY_LABELS,
  FOOD_CATEGORIES,
  FOOD_ICONS,
  TAG_FAMILIES,
  UNFINISHED_ALLERGEN_PROBLEM,
  type FoodFieldProblems,
  type FoodFormValues,
  type FoodProblemField,
} from "./food-form";

type FoodForm = UseFormReturn<FoodFormValues>;

const FOOD_ICON_CHOICES = FOOD_ICONS.map((key) => ({
  key,
  label: FOOD_ICON_APPEARANCE[key].label,
  icon: FOOD_ICON_APPEARANCE[key].glyph,
}));

const AMOUNT_PRECISIONS = {
  hundredths: { inputMode: "decimal", step: "0.01" },
  "whole-grams": { inputMode: "numeric", step: "1" },
} as const;

type AmountField = {
  field: Exclude<FoodProblemField, "name">;
  title: string;
  precision: keyof typeof AMOUNT_PRECISIONS;
  description?: string;
};

const AMOUNT_FIELDS: readonly AmountField[] = [
  { field: "kcal", title: "Calories", precision: "hundredths" },
  { field: "protein", title: "Protein (g)", precision: "hundredths" },
  { field: "carb", title: "Carbs (g)", precision: "hundredths" },
  { field: "fat", title: "Fat (g)", precision: "hundredths" },
  {
    field: "defaultPortionGrams",
    title: "Default portion (g)",
    precision: "whole-grams",
    description: "Proposed when the food enters a recipe.",
  },
];

const ALLERGEN_NAMES = ALLERGENS.map((allergen) => ALLERGEN_LABELS[allergen]);

const RELATED_WORDS_BY_ALLERGEN_NAME = Object.fromEntries(
  ALLERGENS.map((allergen) => [
    ALLERGEN_LABELS[allergen],
    ALLERGEN_RELATED_WORDS[allergen],
  ]),
);

const MAX_ALLERGEN_ENTRY_LENGTH = 40;

function allergensNamed(names: readonly string[]): Allergen[] {
  return names.flatMap((name) =>
    ALLERGENS.filter((allergen) => ALLERGEN_LABELS[allergen] === name),
  );
}

function changeValue<
  Field extends "category" | "icon" | "tagIds" | "allergens" | "allergenEntry",
>(form: FoodForm, field: Field, value: PathValue<FoodFormValues, Field>) {
  form.setValue(field, value, { shouldDirty: true });
}

function shownProblem(id: string, problem: string | undefined) {
  return problem && <InlineProblem id={id}>{problem}</InlineProblem>;
}

export function FoodAboutSection({
  form,
  values,
  problems,
}: {
  form: FoodForm;
  values: FoodFormValues;
  problems: FoodFieldProblems;
}) {
  const nameId = useId();
  const nameProblemId = useId();
  const categoryId = useId();
  const iconLabelId = useId();

  return (
    <SettingsSection
      headingId="food-about-heading"
      icon={Utensils}
      title="About the food"
    >
      <SettingsRows>
        <SettingsRow
          htmlFor={nameId}
          layout="stacked"
          problem={shownProblem(nameProblemId, problems.name)}
          required
          title="Name"
        >
          <Input
            aria-describedby={describedByOf(
              problems.name ? nameProblemId : undefined,
            )}
            aria-invalid={problems.name ? true : undefined}
            defaultValue={form.formState.defaultValues?.name}
            id={nameId}
            placeholder="e.g. Chicken breast"
            {...form.register("name")}
          />
        </SettingsRow>
        <SettingsRow htmlFor={categoryId} layout="stacked" title="Category">
          <Select
            onValueChange={(chosen) => {
              const category = FOOD_CATEGORIES.find(
                (known) => known === chosen,
              );
              if (category) changeValue(form, "category", category);
            }}
            value={values.category}
          >
            <SelectTrigger id={categoryId}>
              <SelectValue>{CATEGORY_LABELS[values.category]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {FOOD_CATEGORIES.map((category) => (
                <SelectItem key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingsRow>
        <SettingsRow
          as="fieldset"
          labelId={iconLabelId}
          layout="stacked"
          title="Icon"
        >
          <IconChoiceGrid
            aria-labelledby={iconLabelId}
            onChange={(icon) => changeValue(form, "icon", icon)}
            options={FOOD_ICON_CHOICES}
            value={values.icon}
          />
        </SettingsRow>
      </SettingsRows>
    </SettingsSection>
  );
}

export function FoodNutritionSection({
  form,
  problems,
}: {
  form: FoodForm;
  problems: FoodFieldProblems;
}) {
  return (
    <SettingsSection
      headingId="food-nutrition-heading"
      icon={Flame}
      title="Nutrition per 100 g"
    >
      <SettingsRows>
        {AMOUNT_FIELDS.map((amount) => (
          <AmountRow
            amount={amount}
            form={form}
            key={amount.field}
            problem={problems[amount.field]}
          />
        ))}
      </SettingsRows>
    </SettingsSection>
  );
}

function AmountRow({
  form,
  amount: { field, title, precision, description },
  problem,
}: {
  form: FoodForm;
  amount: AmountField;
  problem: string | undefined;
}) {
  const inputId = useId();
  const descriptionId = useId();
  const problemId = useId();
  const { inputMode, step } = AMOUNT_PRECISIONS[precision];

  return (
    <SettingsRow
      description={description}
      descriptionId={descriptionId}
      htmlFor={inputId}
      problem={shownProblem(problemId, problem)}
      title={title}
    >
      <Input
        aria-describedby={describedByOf(
          description ? descriptionId : undefined,
          problem ? problemId : undefined,
        )}
        aria-invalid={problem ? true : undefined}
        className="sm:w-40"
        defaultValue={form.formState.defaultValues?.[field]}
        id={inputId}
        inputMode={inputMode}
        min="0"
        step={step}
        type="number"
        {...form.register(field)}
      />
    </SettingsRow>
  );
}

export function FoodAllergensSection({
  form,
  values: { allergens },
}: {
  form: FoodForm;
  values: FoodFormValues;
}) {
  const headingId = "food-allergens-heading";
  const notCheckedId = useId();
  const problemId = useId();
  const [entryRefused, setEntryRefused] = useState(false);
  const [entryKey, setEntryKey] = useState(0);
  const [changed, setChanged] = useState(false);
  const notChecked = allergens === null;

  const changeAllergens = (next: Allergen[] | null) => {
    changeValue(form, "allergens", next);
    setChanged(true);
  };

  const changeEntry = (text: string) => {
    changeValue(form, "allergenEntry", text);
    if (text.trim() === "") setEntryRefused(false);
  };

  const markNoAllergens = () => {
    changeAllergens([]);
    changeEntry("");
    setEntryKey((key) => key + 1);
  };

  return (
    <SettingsSection
      description={
        notChecked && (
          <span className="block" id={notCheckedId}>
            <InlineWarning>{allergensText(null)}</InlineWarning>
          </span>
        )
      }
      headingId={headingId}
      icon={WheatOff}
      title="Food allergens"
    >
      <SettingsBody>
        <TagInput
          aria-describedby={describedByOf(
            notChecked ? notCheckedId : undefined,
            entryRefused ? problemId : undefined,
          )}
          aria-invalid={entryRefused ? true : undefined}
          aria-labelledby={headingId}
          chosenLabel="Chosen allergens"
          key={entryKey}
          maxLength={MAX_ALLERGEN_ENTRY_LENGTH}
          newTags="refused"
          onChange={(names) =>
            changeAllergens(names.length > 0 ? allergensNamed(names) : null)
          }
          onTextChange={changeEntry}
          onTextRefused={() => setEntryRefused(true)}
          placeholder="Search allergens"
          relatedWords={RELATED_WORDS_BY_ALLERGEN_NAME}
          suggestionsLabel="Allergen suggestions"
          value={(allergens ?? []).map((allergen) => ALLERGEN_LABELS[allergen])}
          vocabulary={ALLERGEN_NAMES}
        />
        <FieldError
          className="mt-2"
          id={problemId}
          message={entryRefused ? UNFINISHED_ALLERGEN_PROBLEM : undefined}
        />
        <div className="mt-5 border-t border-border-subtle pt-5">
          <CheckboxField
            checked={allergens?.length === 0}
            frame="none"
            label="No allergens"
            layout="inline"
            onCheckedChange={(checked) =>
              checked ? markNoAllergens() : changeAllergens(null)
            }
          />
        </div>
        <p className="ui-sr-only" role="status">
          {changed && `Food allergens: ${allergensText(allergens)}`}
        </p>
      </SettingsBody>
    </SettingsSection>
  );
}

export function FoodTagsSection({
  form,
  values,
  tags,
}: {
  form: FoodForm;
  values: FoodFormValues;
  tags: readonly NutritionTagView[];
}) {
  return (
    <SettingsSection headingId="food-tags-heading" icon={Tags} title="Tags">
      <SettingsBody className="grid gap-6 sm:grid-cols-2">
        {TAG_FAMILIES.map((family) => {
          const { icon: FamilyIcon } = TAG_FAMILY_APPEARANCE[family];

          return (
            <fieldset key={family}>
              <Legend layout="inline">
                <FamilyIcon
                  aria-hidden="true"
                  className="text-text-secondary"
                  size={14}
                />
                {TAG_FAMILY_LABELS[family]}
              </Legend>
              <ul className="mt-2 flex flex-wrap gap-2">
                {tags
                  .filter((tag) => tag.family === family)
                  .map((tag) => (
                    <li key={tag.id}>
                      <CheckboxChip
                        aria-label={tag.label}
                        isChecked={values.tagIds.includes(tag.id)}
                        onChange={() =>
                          changeValue(
                            form,
                            "tagIds",
                            toggled(values.tagIds, tag.id),
                          )
                        }
                        size="compact"
                      >
                        {tag.label}
                      </CheckboxChip>
                    </li>
                  ))}
              </ul>
            </fieldset>
          );
        })}
      </SettingsBody>
    </SettingsSection>
  );
}
