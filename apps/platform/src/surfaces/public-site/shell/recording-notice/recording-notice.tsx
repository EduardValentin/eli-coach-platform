import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router";

import {
  cn,
  useIsMobileViewport,
  useIsWideViewport,
} from "~/shared/design-system/lib";
import { Button, Card, Link } from "~/shared/design-system/primitives";
import { isRecordablePath } from "~/shared/visitor-analytics/recordable-pages";
import {
  isRecorderInDocument,
  isRecordingOffInThisWindow,
} from "~/shared/visitor-analytics/recorder-script";
import type { VisitorAnalyticsConfig } from "~/shared/visitor-analytics/visitor-analytics";
import { whenIdle } from "~/shared/visitor-analytics/when-idle";

import {
  requestRecorder,
  withdrawRecorderRequest,
} from "../visitor-analytics/recorder-loader";
import { useRecordingPreferences } from "./recording-preferences";

type RecorderConfig = NonNullable<VisitorAnalyticsConfig>;

const LANDING_PATH = "/";
const HERO_VIDEO_CONTROLS = "[data-hero-video-controls]";
const NOTICE_CLEARANCE = "--analytics-notice-clearance";

const NOTICE_TEXT = {
  unanswered:
    "We'd like to use optional analytics to understand how visitors use this site and improve it.",
  allowed:
    "You've accepted optional analytics. You can change this at any time.",
  declined:
    "You've declined optional analytics. You can change this at any time.",
} as const;

export function RecordingNotice({ config }: { config: RecorderConfig }) {
  const preferences = useRecordingPreferences();

  if (preferences === null) {
    throw new Error("The recording notice needs the recording preferences.");
  }

  const { key: visit, pathname } = useLocation();
  const isPhone = useIsMobileViewport();
  const isWideViewport = useIsWideViewport();
  const [isPageIdle, setIsPageIdle] = useState(false);
  const [visitClearOfHeroControls, setVisitClearOfHeroControls] = useState<
    string | null
  >(null);
  const notice = useRef<HTMLElement>(null);

  const isFirstAskDue =
    isPageIdle && preferences.answer === null && isRecordablePath(pathname);
  const isRendered =
    (preferences.isOpen || isFirstAskDue) && !isRecordingOffInThisWindow();
  const isWaitingToAppear =
    isRendered &&
    !preferences.isOpen &&
    isPhone &&
    pathname === LANDING_PATH &&
    visitClearOfHeroControls !== visit;
  const isShown = isRendered && !isWaitingToAppear;

  useEffect(() => whenIdle(() => setIsPageIdle(true)), []);

  // On a phone the card would cover the landing page's sign-up form and video
  // controls, so on every arrival there the first ask waits out of sight,
  // where its height can be measured, until the visitor has scrolled the
  // controls clear of it. The effect is a passive one because the router
  // resets the scroll position of an arrival in a layout effect.
  useEffect(() => {
    const card = notice.current;

    if (!isWaitingToAppear || card === null) {
      return undefined;
    }

    const heroVideoControls = document.querySelector(HERO_VIDEO_CONTROLS);
    const appearOnceClearOfTheControls = () => {
      const isClear =
        heroVideoControls === null ||
        heroVideoControls.getBoundingClientRect().bottom <=
          card.getBoundingClientRect().top;

      if (isClear) {
        setVisitClearOfHeroControls(visit);
      }
    };

    appearOnceClearOfTheControls();
    window.addEventListener("scroll", appearOnceClearOfTheControls, {
      passive: true,
    });
    window.addEventListener("resize", appearOnceClearOfTheControls);

    return () => {
      window.removeEventListener("scroll", appearOnceClearOfTheControls);
      window.removeEventListener("resize", appearOnceClearOfTheControls);
    };
  }, [isWaitingToAppear, visit]);

  useLayoutEffect(() => {
    const card = notice.current;

    if (!isShown || isWideViewport || card === null) {
      return undefined;
    }

    const page = document.documentElement;
    const keepThePageClearOfTheCard = () => {
      const clearance = `${window.innerHeight - card.getBoundingClientRect().top}px`;

      page.style.setProperty(NOTICE_CLEARANCE, clearance);
      page.style.scrollPaddingBottom = clearance;
    };
    const cardSize = new ResizeObserver(keepThePageClearOfTheCard);

    keepThePageClearOfTheCard();
    cardSize.observe(card);

    return () => {
      cardSize.disconnect();
      page.style.removeProperty(NOTICE_CLEARANCE);
      page.style.scrollPaddingBottom = "";
    };
  }, [isWideViewport, isShown]);

  useLayoutEffect(() => {
    const card = notice.current;
    const control = preferences.control.current;

    if (
      !preferences.isOpen ||
      isWideViewport ||
      card === null ||
      control === null
    ) {
      return;
    }

    const coveredHeight =
      control.getBoundingClientRect().bottom - card.getBoundingClientRect().top;

    if (coveredHeight > 0) {
      window.scrollBy({ behavior: "instant", top: coveredHeight });
    }
  }, [isWideViewport, preferences.control, preferences.isOpen]);

  const returnFocusFromTheCard = () => {
    if (notice.current?.contains(document.activeElement)) {
      preferences.control.current?.focus({ preventScroll: true });
    }
  };
  const accept = () => {
    returnFocusFromTheCard();
    preferences.answerWith("allowed");

    if (isRecordablePath(pathname)) {
      requestRecorder(config);
    }
  };
  const decline = () => {
    returnFocusFromTheCard();
    preferences.answerWith("declined");
    withdrawRecorderRequest();

    // The recorder cannot be stopped, so a recording ends with its document.
    if (isRecorderInDocument()) {
      window.location.reload();
    }
  };
  const close = () => {
    returnFocusFromTheCard();
    preferences.close();
  };
  const actionsByAnswer = {
    unanswered: [
      { label: "Accept", run: accept },
      { label: "No thanks", run: decline },
    ],
    allowed: [
      { label: "Turn off", run: decline },
      { label: "Close", run: close },
    ],
    declined: [
      { label: "Accept", run: accept },
      { label: "Close", run: close },
    ],
  };
  const answer = preferences.answer ?? "unanswered";

  return (
    <>
      {isRendered && (
        <section
          aria-label="Optional analytics"
          className={cn(
            "fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+--spacing(4))] z-40 md:right-auto md:bottom-[calc(env(safe-area-inset-bottom)+--spacing(6))] md:left-6 md:w-72 lg:w-88",
            { invisible: isWaitingToAppear },
          )}
          ref={notice}
        >
          <Card
            className={cn("flex flex-col gap-3 p-4", {
              "motion-safe:animate-panel-enter": isShown,
            })}
            variant="floating"
          >
            <p className="text-sm text-text-secondary">
              {NOTICE_TEXT[answer]}{" "}
              <Link
                className="whitespace-nowrap"
                reloadDocument
                to="/privacy"
                variant="notice"
              >
                Privacy Policy
              </Link>
            </p>
            <div className="grid grid-cols-2 gap-2">
              {actionsByAnswer[answer].map(({ label, run }) => (
                <Button
                  key={label}
                  onClick={run}
                  size="sm"
                  variant="outline"
                  width="full"
                >
                  {label}
                </Button>
              ))}
            </div>
          </Card>
        </section>
      )}
      {/* A screen reader announces text put into a status region it already
          knows, not a region that arrives with its text. */}
      <p className="sr-only" role="status">
        {isShown ? NOTICE_TEXT[answer] : null}
      </p>
    </>
  );
}
