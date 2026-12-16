import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { ItemGlyph } from "./item-glyph";

type ItemIdentityProps = {
  icon: LucideIcon;
  title: ReactNode;
  summary?: ReactNode;
};

export function ItemIdentity({ icon, title, summary }: ItemIdentityProps) {
  return (
    <div className="flex items-center gap-3">
      <ItemGlyph icon={icon} />
      <div>
        <p className="text-sm font-semibold text-text-primary">{title}</p>
        {summary && (
          <p className="mt-0.5 text-xs text-text-secondary">{summary}</p>
        )}
      </div>
    </div>
  );
}
