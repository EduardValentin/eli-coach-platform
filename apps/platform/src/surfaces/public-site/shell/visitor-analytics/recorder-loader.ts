import { appBasePath, removeBasePath } from "~/shared/http/base-path";
import { isRecordablePath } from "~/shared/visitor-analytics/recordable-pages";
import {
  appendRecorderScript,
  isRecorderInDocument,
} from "~/shared/visitor-analytics/recorder-script";
import type { VisitorAnalyticsConfig } from "~/shared/visitor-analytics/visitor-analytics";
import { whenIdle } from "~/shared/visitor-analytics/when-idle";

type RecorderConfig = NonNullable<VisitorAnalyticsConfig>;

// The recorder needs the session the tracker opens with its first page view,
// and that session lasts as long as the document.
let isPageViewSent = false;
let requestedRecorder: RecorderConfig | null = null;
let stopWaitingForIdle: (() => void) | null = null;

export function notePageViewSent(): void {
  isPageViewSent = true;
  appendRequestedRecorderWhenIdle();
}

export function requestRecorder(config: RecorderConfig): void {
  if (isRecorderInDocument()) {
    return;
  }

  requestedRecorder = config;
  appendRequestedRecorderWhenIdle();
}

export function withdrawRecorderRequest(): void {
  requestedRecorder = null;
  stopWaitingForIdle?.();
  stopWaitingForIdle = null;
}

function appendRequestedRecorderWhenIdle() {
  if (
    !isPageViewSent ||
    requestedRecorder === null ||
    stopWaitingForIdle !== null
  ) {
    return;
  }

  const { recorderSrc, websiteId } = requestedRecorder;

  stopWaitingForIdle = whenIdle(() => {
    requestedRecorder = null;
    stopWaitingForIdle = null;

    // The address changes before the page that withdraws the request renders.
    if (isAddressRecordable()) {
      appendRecorderScript({ src: recorderSrc, websiteId });
    }
  });
}

function isAddressRecordable(): boolean {
  return isRecordablePath(
    removeBasePath(appBasePath(), window.location.pathname),
  );
}
