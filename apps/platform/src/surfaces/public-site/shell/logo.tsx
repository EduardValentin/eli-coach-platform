import { Link } from "react-router";

import { BrandWordmark } from "~/shared/design-system/primitives";

import type { PublicHeaderAppearance } from "./header-appearance";

type LogoProps = {
  appearance: PublicHeaderAppearance;
  onNavigate?: () => void;
};

export function Logo(props: LogoProps) {
  const { appearance, onNavigate } = props;

  return (
    <Link
      className="relative z-[60] inline-flex min-w-0 items-center rounded-tile outline-none"
      onClick={onNavigate}
      to="/"
    >
      <BrandWordmark
        className="text-xl sm:text-2xl"
        tone={appearance === "solid" ? "primary" : "inverted"}
      />
    </Link>
  );
}
