import type { LucideIcon } from "lucide-react";
import { forwardRef, type ComponentProps } from "react";

import { Button } from "./button";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

type IconActionButtonProps = Omit<
  ComponentProps<"button">,
  "children" | "aria-label"
> & {
  icon: LucideIcon;
  label: string;
  hint: string;
  tone?: "default" | "muted";
};

export const IconActionButton = forwardRef<
  HTMLButtonElement,
  IconActionButtonProps
>(({ icon: Icon, label, hint, tone = "default", ...props }, ref) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Button
        aria-label={label}
        ref={ref}
        size="icon-xs"
        variant={tone === "muted" ? "ghost-muted" : "ghost"}
        {...props}
      >
        <Icon aria-hidden="true" />
      </Button>
    </TooltipTrigger>
    <TooltipContent>{hint}</TooltipContent>
  </Tooltip>
));

IconActionButton.displayName = "IconActionButton";
