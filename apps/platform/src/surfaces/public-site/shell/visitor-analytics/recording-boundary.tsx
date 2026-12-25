import { useCallback, useEffect, useEffectEvent } from "react";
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
import {
  isAddressRecordable,
  isRecordablePath,
} from "~/shared/visitor-analytics/recordable-pages";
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
//
// On a back or forward step the browser is already at the destination's own
// history entry, so a reload there leaves the history as it is, while blocking
// the step would make the router undo it. The root holds the destination back
// until the reload has unloaded this document.
function useDocumentLoadOutOfRecordablePages() {
  const blocker = useBlocker(
    useCallback<BlockerFunction>(({ historyAction, nextLocation }) => {
      if (!isRecorderInDocument() || isRecordablePath(nextLocation.pathname)) {
        return false;
      }

      if (historyAction === "POP") {
        window.location.reload();
        return false;
      }

      return true;
    }, []),
  );

  useEffect(() => {
    if (blocker.state === "blocked") {
      window.location.assign(createPath(blocker.location));
    }
  }, [blocker]);
}

// The router follows a redirect from a loader or an action without asking the
// blocker. Its destination is still loading when it shows up here, so the
// redirect is given up by staying on this page and the browser follows it.
// A back or forward step shows up here too, but its address has already changed.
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
      isAddressRecordable() &&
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
