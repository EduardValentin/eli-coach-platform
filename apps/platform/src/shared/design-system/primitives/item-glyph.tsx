import type { LucideIcon } from "lucide-react";

type ItemGlyphProps = {
  icon: LucideIcon;
};

export function ItemGlyph({ icon: Icon }: ItemGlyphProps) {
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-quiet text-text-secondary"
    >
      <Icon size={18} />
    </span>
  );
}
