import { PhoneFrame } from "~/shared/design-system/layout";
import { cn } from "~/shared/design-system/lib";
import { appUrl } from "~/shared/http/base-path";
import { useClientReducedMotionPreference } from "~/shared/design-system/motion";
import { Heart, Pause, Play, Send } from "lucide-react";
import { AnimatePresence, motion, useInView } from "motion/react";
import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ABOUT_MEDIA,
  ABOUT_STORIES,
  INSTAGRAM_PROFILE_URL,
} from "./about-content";

const STORY_PROGRESS_COMPLETE = 100;
const STORY_LOAD_VIEWPORT_MARGIN = "200px";

function isAutoplayRefusal(error: unknown) {
  return error instanceof DOMException && error.name === "NotAllowedError";
}

type StoryVideoProps = {
  children: ReactNode;
  label: string;
  onAutoplayRefused: () => void;
  playback: "held" | "running";
  poster?: string;
};

function StoryVideo(props: StoryVideoProps) {
  const shouldReduceMotion = useClientReducedMotionPreference();
  const videoRef = useRef<HTMLVideoElement>(null);
  const { onAutoplayRefused, playback } = props;

  useEffect(() => {
    const video = videoRef.current;

    if (!video) {
      return;
    }

    if (playback === "held") {
      video.pause();
      return;
    }

    void video.play().catch((error: unknown) => {
      if (isAutoplayRefusal(error)) {
        onAutoplayRefused();
      }
    });
  }, [onAutoplayRefused, playback]);

  return (
    <motion.video
      ref={videoRef}
      animate={{ opacity: 1 }}
      aria-label={props.label}
      className="absolute inset-0 size-full object-cover"
      data-parity="story-media"
      exit={{ opacity: 0 }}
      initial={shouldReduceMotion ? false : { opacity: 0 }}
      muted
      playsInline
      poster={props.poster}
      preload="none"
      transition={{ duration: 0.2 }}
    >
      {props.children}
    </motion.video>
  );
}

function getNextStoryIndex(currentIndex: number) {
  return (currentIndex + 1) % ABOUT_STORIES.length;
}

function getStoryProgress(options: {
  currentIndex: number;
  currentProgress: number;
  storyIndex: number;
}) {
  if (options.storyIndex < options.currentIndex) {
    return STORY_PROGRESS_COMPLETE;
  }

  if (options.storyIndex > options.currentIndex) {
    return 0;
  }

  return Math.min(options.currentProgress, STORY_PROGRESS_COMPLETE);
}

export function InstagramStoryWidget() {
  const storySurfaceRef = useRef<HTMLDivElement>(null);
  const isNearViewport = useInView(storySurfaceRef, {
    margin: STORY_LOAD_VIEWPORT_MARGIN,
    once: true,
  });
  const isInViewport = useInView(storySurfaceRef);
  const shouldReduceMotion = useClientReducedMotionPreference();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [playRequested, setPlayRequested] = useState(true);
  const [likedStories, setLikedStories] = useState(() =>
    ABOUT_STORIES.map(() => false),
  );
  const isStoryRunning = playRequested && isInViewport && !shouldReduceMotion;
  const currentStory = ABOUT_STORIES[currentIndex];
  const isCurrentStoryLiked = likedStories[currentIndex] ?? false;
  const currentProgress = shouldReduceMotion
    ? STORY_PROGRESS_COMPLETE
    : progress;

  const showStory = (index: number) => {
    setCurrentIndex(index);
    setProgress(0);
  };

  const advanceStory = () => {
    showStory(getNextStoryIndex(currentIndex));
  };

  const rewindStory = () => {
    if (currentIndex === 0) {
      return;
    }

    showStory(currentIndex - 1);
  };

  useEffect(() => {
    if (!isStoryRunning) {
      return;
    }

    const progressTickMs = Math.ceil(
      currentStory.durationMs / STORY_PROGRESS_COMPLETE,
    );
    const intervalId = window.setInterval(() => {
      setProgress((value) => value + 1);
    }, progressTickMs);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [currentIndex, currentStory.durationMs, isStoryRunning]);

  useEffect(() => {
    if (progress < STORY_PROGRESS_COMPLETE) {
      return;
    }

    setCurrentIndex((value) => getNextStoryIndex(value));
    setProgress(0);
  }, [progress]);

  const holdPlayback = useCallback(() => {
    setPlayRequested(false);
  }, []);

  const navigateFromPointer = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;

    if (pointerX < rect.width / 2) {
      rewindStory();
      return;
    }

    advanceStory();
  };

  const navigateFromKeyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      rewindStory();
    }

    if (
      event.key === "ArrowRight" ||
      event.key === "Enter" ||
      event.key === " "
    ) {
      event.preventDefault();
      advanceStory();
    }
  };

  const toggleLike = () => {
    setLikedStories((stories) =>
      stories.map((isLiked, index) =>
        index === currentIndex ? !isLiked : isLiked,
      ),
    );
  };

  return (
    <PhoneFrame
      clock="hidden"
      aria-label="Instagram story preview"
      className="mx-auto aspect-[9/16] w-full max-w-[280px] shrink-0 lg:mx-0 lg:max-w-[340px]"
      data-parity-root="InstagramWidget"
      statusBarVariant="light"
    >
      <div
        ref={storySurfaceRef}
        aria-label="Instagram stories — tap left or right to navigate"
        className="absolute inset-0 cursor-pointer"
        onClick={navigateFromPointer}
        onKeyDown={navigateFromKeyboard}
        role="button"
        tabIndex={0}
      >
        <AnimatePresence mode="wait">
          <StoryVideo
            key={currentStory.alt}
            label={currentStory.alt}
            onAutoplayRefused={holdPlayback}
            playback={isStoryRunning ? "running" : "held"}
            poster={
              isNearViewport ? appUrl(currentStory.posterPath) : undefined
            }
          >
            {isNearViewport && !shouldReduceMotion ? (
              <source src={appUrl(currentStory.videoPath)} type="video/mp4" />
            ) : null}
          </StoryVideo>
        </AnimatePresence>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-surface-inverted/90 via-transparent to-surface-inverted/60"
          data-parity="story-overlay"
        />
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 right-0 top-12 z-40 flex gap-1 px-4"
        data-parity="story-progress"
      >
        {ABOUT_STORIES.map((story, storyIndex) => (
          <div
            key={story.alt}
            className="h-[3px] flex-1 overflow-hidden rounded-full bg-surface-base/30"
            data-parity={`story-progress-track-${storyIndex + 1}`}
          >
            <div
              className="h-full bg-surface-base transition-all duration-75 ease-linear"
              data-parity={`story-progress-fill-${storyIndex + 1}`}
              style={{
                width: `${getStoryProgress({ currentIndex, currentProgress, storyIndex })}%`,
              }}
            />
          </div>
        ))}
      </div>

      <div className="pointer-events-none absolute left-0 right-0 top-[70px] z-40 flex items-center px-4">
        <div className="flex items-center gap-2">
          <div
            className="size-8 overflow-hidden rounded-full border border-surface-base"
            data-parity="story-avatar"
          >
            <img
              alt=""
              className="size-full object-cover"
              height={32}
              src={appUrl(ABOUT_MEDIA.eliPortraitSmall)}
              width={32}
            />
          </div>
          <a
            className="pointer-events-auto text-sm font-medium text-text-inverted"
            href={INSTAGRAM_PROFILE_URL}
            onClick={(event) => event.stopPropagation()}
            rel="noopener noreferrer"
            target="_blank"
          >
            elilungu_
          </a>
          <span className="ml-1 text-xs text-text-inverted">4h</span>
        </div>
        {shouldReduceMotion ? null : (
          <button
            aria-label={playRequested ? "Pause story" : "Play story"}
            className="pointer-events-auto ml-auto -my-2 -mr-3.5 inline-flex size-(--size-control-md) items-center justify-center rounded-full text-text-inverted transition-colors hover:bg-surface-base/10 active:bg-surface-base/20"
            data-focus-inset
            data-focus-on-media
            data-parity="story-playback"
            onClick={() => setPlayRequested(!playRequested)}
            type="button"
          >
            {playRequested ? (
              <Pause aria-hidden="true" size={20} />
            ) : (
              <Play aria-hidden="true" size={20} />
            )}
          </button>
        )}
      </div>

      <div className="absolute bottom-4 left-0 right-0 z-40 flex items-center gap-3 px-4">
        <div className="pointer-events-none flex-1 rounded-full border border-surface-base/80 px-3.5 py-1.5 text-xs text-text-inverted/80 backdrop-blur-sm">
          Send message…
        </div>
        <button
          aria-label={isCurrentStoryLiked ? "Unlike story" : "Like story"}
          className="outline-none"
          onClick={toggleLike}
          type="button"
        >
          <Heart
            aria-hidden="true"
            className={cn("size-5 transition-colors", {
              "fill-brand-primary text-brand-primary": isCurrentStoryLiked,
              "text-text-inverted": !isCurrentStoryLiked,
            })}
          />
        </button>
        <button aria-label="Share story" className="outline-none" type="button">
          <Send aria-hidden="true" className="size-5 text-text-inverted" />
        </button>
      </div>
    </PhoneFrame>
  );
}
