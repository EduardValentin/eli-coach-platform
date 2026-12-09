import { cn } from "~/shared/design-system/lib";
import { createFadeUpVariants } from "~/shared/design-system/motion";
import { cardVariants, PublicList } from "~/shared/design-system/primitives";
import { motion } from "motion/react";

import { COACHING_BUNDLE_BENEFITS } from "./benefits";

export function BundleBenefits() {
  return (
    <motion.section
      animate="visible"
      className={cn(cardVariants(), "mb-10 p-8 md:p-10")}
      initial="hidden"
      variants={createFadeUpVariants({
        delay: 0.3,
        duration: 0.52,
        offset: 15,
      })}
    >
      <h4 className="mb-4 font-heading text-xl font-medium text-text-primary md:text-2xl">
        What&apos;s included in every plan
      </h4>
      <PublicList
        columns="two"
        items={COACHING_BUNDLE_BENEFITS.map((text) => ({ text }))}
        marker="tick"
      />
    </motion.section>
  );
}
