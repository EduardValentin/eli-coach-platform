import {
  ALLERGEN_NAMES,
  ALLERGENS,
} from "~/bounded-contexts/clients/client-profile/domain/client-profile";
import { TagInput } from "~/shared/design-system/primitives";
import { forwardRef } from "react";

import { ALLERGEN_RELATED_WORDS } from "./allergen-vocabulary";

type AllergenInputProps = {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-labelledby"?: string;
  id?: string;
  onChange: (names: string[]) => void;
  onTextChange?: (text: string) => void;
  onTextRefused?: () => void;
  ownEntries: "allowed" | "refused";
  value: readonly string[];
};

const LISTED_NAMES = ALLERGENS.map((allergen) => ALLERGEN_NAMES[allergen]);

const RELATED_WORDS_BY_NAME = Object.fromEntries(
  ALLERGENS.map((allergen) => [
    ALLERGEN_NAMES[allergen],
    ALLERGEN_RELATED_WORDS[allergen],
  ]),
);

const OWN_ENTRIES = {
  allowed: { newTags: "when-unmatched", maxLength: 200 },
  refused: { newTags: "refused", maxLength: 40 },
} as const;

export const AllergenInput = forwardRef<HTMLInputElement, AllergenInputProps>(
  ({ ownEntries, ...field }, ref) => (
    <TagInput
      {...field}
      {...OWN_ENTRIES[ownEntries]}
      chosenLabel="Chosen allergens"
      placeholder="Search allergens"
      ref={ref}
      relatedWords={RELATED_WORDS_BY_NAME}
      suggestionsLabel="Allergen suggestions"
      vocabulary={LISTED_NAMES}
    />
  ),
);

AllergenInput.displayName = "AllergenInput";
