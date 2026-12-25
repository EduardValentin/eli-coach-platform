import type { ReactNode } from "react";

import { LegalNav } from "~/surfaces/public-site/sections/legal/legal-nav";

type PublicFooterProps = {
  children?: ReactNode;
};

export function PublicFooter(props: PublicFooterProps) {
  return (
    <footer className="text-copy-muted">
      {props.children ?? (
        <LegalNav className="mx-auto max-w-stage px-6 pt-8 pb-[calc(--spacing(8)+var(--analytics-notice-clearance,0px))] lg:px-12" />
      )}
    </footer>
  );
}
