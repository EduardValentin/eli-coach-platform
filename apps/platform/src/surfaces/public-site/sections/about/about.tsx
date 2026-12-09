import type { WaitlistPresentation } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import { buttonVariants } from "~/shared/design-system/primitives";
import { appUrl } from "~/shared/http/base-path";
import { motion } from "motion/react";
import { useState } from "react";
import { Link } from "react-router";

import { PRICING_PATH } from "~/surfaces/public-site/paths";
import { BOOK_PATH } from "~/bounded-contexts/scheduling/public/paths";

import { ABOUT_CHIPS, ABOUT_COPY, ABOUT_MEDIA } from "./about-content";
import { InstagramStoryWidget } from "./instagram-story-widget";

type PublicAboutProps = {
  waitlist: WaitlistPresentation;
};

const ABOUT_VIEWPORT = { once: true } as const;

export function PublicAbout(props: PublicAboutProps) {
  const [isCutoutMissing, setIsCutoutMissing] = useState(false);
  const closingLine =
    props.waitlist.mode === "disabled"
      ? ABOUT_COPY.normalClosing
      : ABOUT_COPY.waitlistClosing;

  return (
    <section
      className="mx-auto flex max-w-7xl flex-col items-center gap-16 px-6 py-24 lg:flex-row lg:gap-24"
      data-parity-root="About"
      id="about"
    >
      <div className="flex max-w-full flex-1 flex-col items-center text-center lg:items-start lg:text-left">
        {/* --d is the disc's diameter. The figure is 1.2 of it tall so the head stands free above the disc; the cutout is drawn at 1.72 of it and nudged left so its shoulders fill the disc. */}
        <motion.figure
          className="group relative mb-8 h-[calc(var(--d)*1.2)] w-(--d) max-w-full [--d:13rem] md:[--d:16rem]"
          data-parity="about-portrait"
          initial={{ opacity: 0, scale: 0.9 }}
          transition={{ duration: 0.6 }}
          viewport={ABOUT_VIEWPORT}
          whileInView={{ opacity: 1, scale: 1 }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-(--d) rounded-full bg-gradient-to-tr from-brand-primary to-brand-secondary opacity-70 blur-md transition-opacity group-hover:opacity-100"
            data-parity="about-portrait-glow"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-[3px] bottom-[3px] h-[calc(var(--d)-6px)] rounded-full bg-brand-secondary-surface"
            data-parity="about-portrait-disc"
          />
          <div className="absolute inset-x-[3px] top-0 bottom-[3px] overflow-hidden rounded-b-[calc(var(--d)/2)]">
            {isCutoutMissing ? null : (
              <img
                alt="Eli, personal trainer and nutritionist for women"
                className="absolute top-0 left-1/2 h-[calc(var(--d)*1.72)] w-auto max-w-none -translate-x-[51%]"
                height={880}
                onError={() => setIsCutoutMissing(true)}
                src={appUrl(ABOUT_MEDIA.eliCoachCutout)}
                width={467}
              />
            )}
          </div>
        </motion.figure>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          transition={{ delay: 0.2, duration: 0.6 }}
          viewport={ABOUT_VIEWPORT}
          whileInView={{ opacity: 1, y: 0 }}
        >
          <h2 className="mb-6 font-heading text-4xl font-medium text-text-primary md:text-5xl">
            {ABOUT_COPY.heading}
          </h2>
          <div className="max-w-xl space-y-4 text-lg leading-relaxed text-copy-muted">
            {ABOUT_COPY.bioParagraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            <p className="pt-2 font-medium text-text-primary">{closingLine}</p>
          </div>

          <ul
            aria-label="Eli's credentials and coaching focus"
            className="mt-8 flex flex-wrap items-center justify-center gap-4 text-sm font-medium text-text-label lg:justify-start"
          >
            {ABOUT_CHIPS.map((chip) => (
              <li key={chip} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="text-brand-primary">
                  ✔
                </span>{" "}
                {chip}
              </li>
            ))}
          </ul>

          {props.waitlist.showsAuthControls ? (
            <div
              className="mt-10 flex flex-wrap items-center justify-center gap-6 lg:justify-start"
              data-parity="about-actions"
            >
              <Link
                className={buttonVariants({
                  className: "max-w-full px-6",
                  elevation: "raised",
                  press: "scale",
                  size: "md-grow",
                })}
                to={BOOK_PATH}
              >
                Book a free call
              </Link>
              <Link
                className="text-sm font-semibold text-link-muted underline underline-offset-4 transition-colors hover:text-brand-primary"
                to={PRICING_PATH}
              >
                See pricing
              </Link>
            </div>
          ) : null}
        </motion.div>
      </div>

      <motion.div
        className="flex w-full flex-1 justify-center lg:justify-end"
        data-parity="about-story-column"
        initial={{ opacity: 0, x: 20 }}
        transition={{ delay: 0.4, duration: 0.8 }}
        viewport={ABOUT_VIEWPORT}
        whileInView={{ opacity: 1, x: 0 }}
      >
        <InstagramStoryWidget />
      </motion.div>
    </section>
  );
}
