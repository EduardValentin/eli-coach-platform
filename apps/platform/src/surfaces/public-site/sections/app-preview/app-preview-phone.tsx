import { PhoneFrame } from "~/shared/design-system/layout";
import { cn } from "~/shared/design-system/lib";
import {
  publicEase,
  publicSectionRevealViewport,
  useClientReducedMotionPreference,
} from "~/shared/design-system/motion";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { forwardRef } from "react";

type AppPreviewPhoneProps = {
  around?: ReactNode;
  children: ReactNode;
  className?: string;
};

export const AppPreviewPhone = forwardRef<HTMLDivElement, AppPreviewPhoneProps>(
  function AppPreviewPhone({ around, children, className }, ref) {
    const prefersReducedMotion = useClientReducedMotionPreference();

    return (
      <motion.div
        animate={prefersReducedMotion ? { opacity: 1, y: 0 } : undefined}
        className={cn("relative w-fit motion-reduce:transform-none", className)}
        data-testid="app-preview-phone"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
        ref={ref}
        transition={{ duration: 0.6, ease: publicEase }}
        viewport={publicSectionRevealViewport}
        whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
      >
        <PhoneFrame
          aria-hidden="true"
          className="aspect-9/16 w-(--size-public-platform-phone-base) shrink-0 sm:w-(--size-public-platform-phone-sm)"
          data-testid="app-preview-phone-frame"
          statusBarVariant="dark"
        >
          {children}
        </PhoneFrame>
        {around}
      </motion.div>
    );
  },
);
