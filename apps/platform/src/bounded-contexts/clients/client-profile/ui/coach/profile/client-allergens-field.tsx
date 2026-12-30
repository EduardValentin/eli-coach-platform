import type { ClientGender } from "~/bounded-contexts/clients/client-profile/domain/client-onboarding";
import { CheckboxField, FieldLayout } from "~/shared/design-system/primitives";
import { useState } from "react";
import { useController, type UseFormReturn } from "react-hook-form";

import { subjectPronoun } from "~/bounded-contexts/clients/client-profile/public/client-pronouns";
import { AllergenInput } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/allergen-input";
import { UNFINISHED_ALLERGEN_PROBLEM } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/allergen-vocabulary";
import { clientAllergensText } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/client-allergens-text";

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
  const [textRefused, setTextRefused] = useState(false);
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

    if (text.trim() === "") {
      setTextRefused(false);
      clearErrors("allergens");
    }
  };

  const recordNoAllergies = () => {
    changeAllergens([]);
    changeText("");
    setEntryKey((key) => key + 1);
  };

  return (
    <>
      <FieldLayout
        error={
          textRefused ? UNFINISHED_ALLERGEN_PROBLEM : fieldState.error?.message
        }
        hint={
          notAsked
            ? `${clientAllergensText(null)}. If ${subjectPronoun(gender).lower} answered in text, it's in Dietary restrictions.`
            : undefined
        }
        label="Food allergens"
      >
        {(controlAttributes) => (
          <AllergenInput
            {...controlAttributes}
            key={entryKey}
            onChange={(names) =>
              changeAllergens(names.length > 0 ? names : null)
            }
            onTextChange={changeText}
            onTextRefused={() => setTextRefused(true)}
            ownEntries="allowed"
            ref={field.ref}
            value={allergens ?? []}
          />
        )}
      </FieldLayout>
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
        {changed && `Food allergens: ${clientAllergensText(allergens)}`}
      </p>
    </>
  );
}
