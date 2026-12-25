import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import {
  type BlockerFunction,
  createPath,
  type Location,
  useBlocker,
  useHref,
  useLocation,
  useNavigate,
  useNavigation,
} from "react-router";

import { removeBasePath } from "~/shared/http/base-path";
import { isRecordablePath } from "~/shared/visitor-analytics/recordable-pages";
import { isRecorderInDocument } from "~/shared/visitor-analytics/recorder-script";
import {
  readRecordingAnswer,
  RECORDING_ANSWER_STORAGE_KEY,
} from "~/shared/visitor-analytics/recording-answer";
import type { VisitorAnalyticsConfig } from "~/shared/visitor-analytics/visitor-analytics";

import { requestRecorder, withdrawRecorderRequest } from "./recorder-loader";

type RecorderConfig = NonNullable<VisitorAnalyticsConfig>;

export function RecordingBoundary({ config }: { config: RecorderConfig }) {
  useRecorderOnRecordablePages(config);
  useDocumentLoadOutOfRecordablePages();
  useDocumentLoadWhenRedirectedOutOfRecordablePages();
  useReloadWhenTheAnswerIsTakenBack();

  return null;
}

function useRecorderOnRecordablePages(config: RecorderConfig) {
  const { pathname } = useLocation();

  useEffect(() => {
    if (!isRecordablePath(pathname)) {
      withdrawRecorderRequest();
      return;
    }

    if (readRecordingAnswer(new Date()) === "allowed") {
      requestRecorder(config);
    }
  }, [config, pathname]);

  useEffect(() => withdrawRecorderRequest, []);
}

// The recorder cannot be stopped, so the only way out of a recording is to
// unload the document: the destination must never render in this one.
function useDocumentLoadOutOfRecordablePages() {
  const browserBackOnThisPage = useRef<Promise<void> | null>(null);

  const blocker = useBlocker(
    useCallback<BlockerFunction>(({ historyAction, nextLocation }) => {
      const leavesWhileRecording =
        isRecorderInDocument() && !isRecordablePath(nextLocation.pathname);

      if (leavesWhileRecording) {
        browserBackOnThisPage.current =
          historyAction === "POP" ? nextHistoryStep() : null;
      }

      return leavesWhileRecording;
    }, []),
  );

  useEffect(() => {
    if (blocker.state !== "blocked") {
      return;
    }

    const address = createPath(blocker.location);

    if (browserBackOnThisPage.current === null) {
      window.location.assign(address);
      return;
    }

    // The router sends the browser back to this page when it blocks a back or
    // forward step. Pushing the destination from here would leave this page
    // behind it, and every later step back would be blocked onto it again.
    void browserBackOnThisPage.current.then(() =>
      window.location.replace(address),
    );
  }, [blocker]);
}

// Firefox adds a history entry for a document load that starts inside the
// popstate event of a step it is still finishing, so the wait ends a task later.
function nextHistoryStep(): Promise<void> {
  return new Promise((resolve) => {
    window.addEventListener("popstate", () => setTimeout(resolve, 0), {
      once: true,
    });
  });
}

// The router follows a redirect from a loader or an action without asking the
// blocker. Its destination is still loading when it shows up here, so the
// redirect is given up by staying on this page and the browser follows it.
function useDocumentLoadWhenRedirectedOutOfRecordablePages() {
  const here = useLocation();
  const navigate = useNavigate();
  const basePath = useHref("/");
  const { location: destination } = useNavigation();

  const loadAsDocument = useEffectEvent(async (redirectedTo: Location) => {
    await navigate(here, {
      preventScrollReset: true,
      replace: true,
      state: here.state,
    });
    window.location.assign(createPath(redirectedTo));
  });

  useEffect(() => {
    if (
      destination !== undefined &&
      isRecorderInDocument() &&
      !isRecordablePath(removeBasePath(basePath, destination.pathname))
    ) {
      void loadAsDocument(destination);
    }
  }, [basePath, destination]);
}

function useReloadWhenTheAnswerIsTakenBack() {
  useEffect(() => {
    const endRecordingUnlessAllowed = ({ key }: StorageEvent) => {
      const isAboutTheAnswer =
        key === null || key === RECORDING_ANSWER_STORAGE_KEY;

      if (!isAboutTheAnswer || readRecordingAnswer(new Date()) === "allowed") {
        return;
      }

      withdrawRecorderRequest();

      if (isRecorderInDocument()) {
        window.location.reload();
      }
    };

    window.addEventListener("storage", endRecordingUnlessAllowed);

    return () =>
      window.removeEventListener("storage", endRecordingUnlessAllowed);
  }, []);
}
