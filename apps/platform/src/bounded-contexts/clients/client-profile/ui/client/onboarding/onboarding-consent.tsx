import { CheckboxField } from "~/shared/design-system/primitives";
import { Link } from "react-router";

type ConsentAgreement = "specialCategory" | "disclaimer";

const PRIVACY_PATH = "/privacy";

const PRIVACY_LINK_LABEL = "How I handle your data →";

type OnboardingConsentProps = {
  agreement: ConsentAgreement;
  checked: boolean;
  onChange: (checked: boolean) => void;
  problem: string | null;
  statement: string;
};

export function OnboardingConsent({
  agreement,
  checked,
  onChange,
  problem,
  statement,
}: OnboardingConsentProps) {
  return (
    <CheckboxField
      checked={checked}
      error={problem ?? undefined}
      frame="inset"
      label={statement}
      layout="statement"
      onCheckedChange={onChange}
      required
    >
      {agreement === "specialCategory" && (
        <Link
          className="mt-1 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
          to={PRIVACY_PATH}
        >
          {PRIVACY_LINK_LABEL}
        </Link>
      )}
    </CheckboxField>
  );
}
