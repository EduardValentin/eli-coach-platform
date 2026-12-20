import { buttonVariants } from "~/shared/design-system/primitives";
import { ClipboardList } from "lucide-react";
import { Link } from "react-router";

import { CHECK_IN_FORM_COPY } from "../check-in-form-copy";

export function SentCheckInFormsLink({ href }: { href: string }) {
  return (
    <Link
      className={buttonVariants({ size: "sm", variant: "ghost" })}
      to={href}
    >
      <ClipboardList aria-hidden="true" />
      {CHECK_IN_FORM_COPY.sentForms.entry}
      <span className="sr-only">{CHECK_IN_FORM_COPY.sentForms.entryHint}</span>
    </Link>
  );
}
