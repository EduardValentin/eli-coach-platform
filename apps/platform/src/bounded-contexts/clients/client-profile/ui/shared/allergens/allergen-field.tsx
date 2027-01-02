import { FieldLayout } from "~/shared/design-system/primitives";
import {
  forwardRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";

import { AllergenInput } from "./allergen-input";
import { UNFINISHED_ALLERGEN_PROBLEM } from "./allergen-vocabulary";

type AllergenFieldProps = Pick<
  ComponentPropsWithoutRef<typeof FieldLayout>,
  | "error"
  | "hint"
  | "hintId"
  | "labelAdornment"
  | "labelVisibility"
  | "required"
> & {
  label: ReactNode;
  onChange: (names: string[]) => void;
  onTextChange: (text: string) => void;
  value: readonly string[];
};

export const AllergenField = forwardRef<HTMLInputElement, AllergenFieldProps>(
  ({ error, onChange, onTextChange, value, ...layout }, ref) => {
    const [textRefused, setTextRefused] = useState(false);

    const changeText = (text: string) => {
      if (text.trim() === "") setTextRefused(false);
      onTextChange(text);
    };

    return (
      <FieldLayout
        {...layout}
        error={textRefused ? UNFINISHED_ALLERGEN_PROBLEM : error}
      >
        {(controlAttributes) => (
          <AllergenInput
            {...controlAttributes}
            onChange={onChange}
            onTextChange={changeText}
            onTextRefused={() => setTextRefused(true)}
            ownEntries="allowed"
            ref={ref}
            value={value}
          />
        )}
      </FieldLayout>
    );
  },
);

AllergenField.displayName = "AllergenField";
