import { appUrl } from "~/shared/http/base-path";
import type { WaitlistPresentation } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import { useClientReducedMotionPreference } from "~/shared/design-system/motion";
import { ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { MotionConfig, motion, type Transition } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { buttonVariants } from "~/shared/design-system/primitives";

import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";

import { WaitlistSpotsCounter } from "~/bounded-contexts/sales/waitlist/ui/public/spots-counter";
import { WaitlistEmailForm } from "~/bounded-contexts/sales/waitlist/ui/public/email-form";
import { PRICING_PATH } from "~/surfaces/public-site/paths";
import { BOOK_PATH } from "~/bounded-contexts/scheduling/public/paths";

import {
  HERO_LANDSCAPE_POSTER,
  HERO_PORTRAIT_POSTER,
  HERO_VIDEO_SOURCES,
} from "./hero-media";

const HERO_VIDEO_LOAD_DELAY_MS = 1200;

type PublicHeroProps = {
  botDetection: BotDetectionConfig;
  waitlist: WaitlistPresentation;
};

function isDataSaverEnabled() {
  if (typeof navigator === "undefined") {
    return false;
  }

  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;

  return connection?.saveData === true;
}

function useHeroVideoLoading() {
  const prefersReducedMotion = useClientReducedMotionPreference();
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSavingData, setIsSavingData] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion) {
      return;
    }

    if (isDataSaverEnabled()) {
      setIsSavingData(true);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setIsLoaded(true);
    }, HERO_VIDEO_LOAD_DELAY_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [prefersReducedMotion]);

  return { isLoaded, isWithheld: prefersReducedMotion || isSavingData };
}

export function PublicHero(props: PublicHeroProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const heroVideo = useHeroVideoLoading();
  const shouldLoadVideo = heroVideo.isLoaded;
  const [playRequested, setPlayRequested] = useState(true);
  const isPlaying = !heroVideo.isWithheld && playRequested;
  const { isClosed, isUnavailable, mode } = props.waitlist;

  useEffect(() => {
    if (!videoRef.current || !shouldLoadVideo) {
      return;
    }

    if (!isPlaying) {
      videoRef.current.pause();
      return;
    }

    void videoRef.current.play().catch(() => {
      setPlayRequested(false);
    });
  }, [isPlaying, shouldLoadVideo]);

  const pauseVideo = () => {
    videoRef.current?.pause();
    setPlayRequested(false);
  };

  const playVideo = () => {
    setPlayRequested(true);
  };

  const restartVideo = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0;

      if (!heroVideo.isWithheld) {
        void videoRef.current.play().catch(() => {
          setPlayRequested(false);
        });
      }
    }

    setPlayRequested(true);
  };

  return (
    <section
      className="relative flex min-h-[max(100vh,600px)] w-full items-center justify-center overflow-hidden bg-surface-inverted"
      data-parity-root="Hero"
      data-surface="inverted"
    >
      <MotionConfig reducedMotion="user">
        <div
          aria-hidden="true"
          className="absolute inset-0 h-full w-full"
          data-parity="hero-media"
        >
          <div
            className="absolute inset-0 opacity-60"
            data-parity="hero-footage"
          >
            <HeroPosterPicture />
            <video
              ref={videoRef}
              autoPlay={shouldLoadVideo && isPlaying}
              className={heroFootageLayerClassName}
              data-parity="hero-video"
              loop
              muted
              playsInline
              preload="none"
            >
              {shouldLoadVideo
                ? HERO_VIDEO_SOURCES.map((source) => (
                    <source
                      key={source.path}
                      media={source.media}
                      src={appUrl(source.path)}
                      type={source.type}
                    />
                  ))
                : null}
            </video>
          </div>
          <div
            className="absolute inset-0 bg-linear-to-t from-surface-inverted via-transparent to-transparent"
            data-parity="hero-gradient"
          />
          <div
            className="absolute inset-0 bg-surface-inverted/55"
            data-parity="hero-dim"
          />
        </div>

        <div className="relative z-10 flex w-full flex-col items-center justify-center px-[min(1.5rem,24px)] py-[calc(var(--size-control-md)+2rem)] text-center">
          {props.waitlist.mode !== "disabled" ? (
            <div className="flex w-full flex-col items-center">
              {isClosed ? (
                <motion.span
                  className="mb-4 inline-block text-sm font-medium uppercase tracking-section-eyebrow text-text-inverted/70"
                  {...heroEntranceMotion({
                    riseDistance: 10,
                    transition: { duration: 0.6, ease: "easeOut" },
                  })}
                >
                  This round is full
                </motion.span>
              ) : null}
              <h1 className={heroHeadingClassName}>
                Coaching built around your body.
              </h1>
              <motion.p
                className="mb-10 max-w-2xl text-lg font-light tracking-wide text-text-inverted-secondary md:text-xl"
                {...heroEntranceMotion({
                  transition: {
                    delay: 0.25,
                    duration: 0.8,
                    ease: "easeOut",
                  },
                })}
              >
                {isClosed ? (
                  "Leave your email — I'll let you know when new spots open."
                ) : isUnavailable ? (
                  "Join the waitlist to hear when coaching opens."
                ) : (
                  <>
                    Strength, nutrition, and cycle-aware coaching, with{" "}
                    <Link
                      className="underline decoration-text-inverted/40 underline-offset-4 transition-colors hover:decoration-text-inverted"
                      to={PRICING_PATH}
                    >
                      waitlist pricing
                    </Link>
                    , limited to {props.waitlist.reducedPricingPlaces?.total}{" "}
                    spots.
                  </>
                )}
              </motion.p>
              <motion.div
                className="mb-6 w-full"
                {...heroEntranceMotion({
                  transition: {
                    delay: 0.4,
                    duration: 0.8,
                    ease: "easeOut",
                  },
                })}
              >
                <WaitlistEmailForm
                  botDetection={props.botDetection}
                  mode={mode}
                  variant="dark"
                />
              </motion.div>
              <motion.div
                className="mb-6 w-full"
                {...heroEntranceMotion({
                  transition: {
                    delay: 0.55,
                    duration: 0.8,
                    ease: "easeOut",
                  },
                })}
              >
                <WaitlistSpotsCounter
                  placesRemaining={props.waitlist.placesRemaining}
                />
              </motion.div>
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <h1 className={heroHeadingClassName}>
                Strength training for women.
              </h1>
              <motion.p
                className="mb-8 text-lg font-light tracking-wide text-text-inverted-secondary md:text-xl"
                {...heroEntranceMotion({
                  transition: {
                    delay: 0.2,
                    duration: 0.8,
                    ease: "easeOut",
                  },
                })}
              >
                Coaching with Eli — strength, nutrition, and a plan that takes
                your cycle into account.
              </motion.p>
              <motion.div
                animate={{ opacity: 1, scale: 1 }}
                className="flex flex-col items-center gap-3"
                initial={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: 0.4, duration: 0.5 }}
              >
                <Link
                  className={buttonVariants({
                    className: "group",
                    elevation: "raised",
                    lettering: "caps",
                    press: "scale",
                    size: "md-grow",
                    textSize: "sm",
                    weight: "semibold",
                  })}
                  to={BOOK_PATH}
                >
                  See if we’re a fit
                  <ChevronRight
                    aria-hidden="true"
                    className="h-4 w-4 transition-transform group-hover:translate-x-1"
                  />
                </Link>
                <p className="text-sm font-light tracking-wide text-text-inverted-secondary">
                  Free 30-minute call.
                </p>
              </motion.div>
            </div>
          )}
        </div>

        <div
          className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 text-text-inverted/70"
          data-parity="hero-controls"
        >
          <button
            aria-label={isPlaying ? "Pause hero video" : "Play hero video"}
            className={heroVideoControlClassName}
            onClick={isPlaying ? pauseVideo : playVideo}
            type="button"
          >
            {isPlaying ? (
              <Pause aria-hidden="true" size={20} />
            ) : (
              <Play aria-hidden="true" size={20} />
            )}
          </button>
          <button
            aria-label="Restart hero video"
            className={heroVideoControlClassName}
            onClick={restartVideo}
            type="button"
          >
            <RotateCcw aria-hidden="true" size={20} />
          </button>
        </div>
      </MotionConfig>
    </section>
  );
}

function HeroPosterPicture() {
  return (
    <picture data-parity="hero-poster">
      <source
        height={HERO_PORTRAIT_POSTER.height}
        media={HERO_PORTRAIT_POSTER.media}
        srcSet={appUrl(HERO_PORTRAIT_POSTER.path)}
        type={HERO_PORTRAIT_POSTER.type}
        width={HERO_PORTRAIT_POSTER.width}
      />
      <img
        alt=""
        className={heroFootageLayerClassName}
        data-parity="hero-poster-image"
        fetchPriority="high"
        height={HERO_LANDSCAPE_POSTER.height}
        src={appUrl(HERO_LANDSCAPE_POSTER.path)}
        width={HERO_LANDSCAPE_POSTER.width}
      />
    </picture>
  );
}

const heroHeadingClassName =
  "mb-4 font-heading text-display-md font-medium leading-none text-balance text-text-inverted min-[360px]:text-4xl sm:text-5xl md:text-7xl";

const heroFootageLayerClassName = "absolute inset-0 h-full w-full object-cover";

const heroVideoControlClassName =
  "inline-flex size-(--size-control-md) items-center justify-center rounded-full transition-colors hover:text-text-inverted";

function heroEntranceMotion(options: {
  transition: Transition;
  riseDistance?: number;
}) {
  return {
    animate: { opacity: 1, y: 0 },
    initial: { opacity: 0, y: options.riseDistance ?? 20 },
    transition: options.transition,
  };
}
