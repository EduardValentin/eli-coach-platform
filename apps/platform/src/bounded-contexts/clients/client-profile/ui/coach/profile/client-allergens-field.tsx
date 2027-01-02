import type { ClientGender } from "~/bounded-contexts/clients/client-profile/domain/client-onboarding";
import { SettingsBody } from "~/shared/design-system/portal";
import { CheckboxField } from "~/shared/design-system/primitives";
import { useId, useRef, useState } from "react";
import { useController, type UseFormReturn } from "react-hook-form";

import { subjectPronoun } from "~/bounded-contexts/clients/client-profile/public/client-pronouns";
import { AllergenField } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/allergen-field";
import { clientAllergensText } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/client-allergens-text";
import { FOOD_ALLERGENS_FRAGMENT } from "~/bounded-contexts/clients/clients/public/paths";

import { useFoodAllergensArrival } from "./use-food-allergens-arrival";

const LABEL = "Food allergens";

export type ClientAllergensValues = {
  allergens: string[] | null;
  allergenText: string;
};

type ClientAllergensFieldProps<Values extends ClientAllergensValues> = {
  form: UseFormReturn<Values>;
  gender: ClientGender;
};

export function ClientAllergensField<Values extends ClientAllergensValues>({
  form,
  gender,
}: ClientAllergensFieldProps<Values>) {
  // The form may hold other values; this field reads and writes these two.
  const { clearErrors, control, setValue } =
    form as unknown as UseFormReturn<ClientAllergensValues>;
  const { field, fieldState } = useController({ control, name: "allergens" });
  const group = useRef<HTMLDivElement>(null);
  const hintId = useId();
  useFoodAllergensArrival(group);
  const [entryKey, setEntryKey] = useState(0);
  const [changed, setChanged] = useState(false);
  const allergens = field.value;
  const notAsked = allergens === null;

  const changeAllergens = (next: string[] | null) => {
    setValue("allergens", next, { shouldDirty: true });
    setChanged(true);
  };

  const changeText = (text: string) => {
    setValue("allergenText", text, { shouldDirty: true });

    if (text.trim() === "") clearErrors("allergens");
  };

  const recordNoAllergies = () => {
    changeAllergens([]);
    changeText("");
    setEntryKey((key) => key + 1);
  };

  return (
    <div
      aria-describedby={notAsked ? hintId : undefined}
      aria-label={LABEL}
      className="scroll-mt-(--portal-top-bar-clearance) focus:bg-surface-brand-soft focus:outline-none"
      data-focus-inset
      data-focus-ring
      id={FOOD_ALLERGENS_FRAGMENT}
      ref={group}
      role="group"
      tabIndex={-1}
    >
      <SettingsBody>
        <AllergenField
          error={fieldState.error?.message}
          hint={
            notAsked
              ? `${clientAllergensText(null)}. If ${subjectPronoun(gender).lower} answered in text, it's in Dietary restrictions.`
              : undefined
          }
          hintId={hintId}
          key={entryKey}
          label={LABEL}
          onChange={(names) => changeAllergens(names.length > 0 ? names : null)}
          onTextChange={changeText}
          ref={field.ref}
          value={allergens ?? []}
        />
        <CheckboxField
          checked={allergens?.length === 0}
          className="mt-4"
          frame="none"
          label="No allergies"
          layout="inline"
          onCheckedChange={(checked) =>
            checked ? recordNoAllergies() : changeAllergens(null)
          }
        />
        <p className="ui-sr-only" role="status">
          {changed && `${LABEL}: ${clientAllergensText(allergens)}`}
        </p>
      </SettingsBody>
    </div>
  );
}
