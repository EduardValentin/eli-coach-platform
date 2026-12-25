const RECORDER_SCRIPT_ID = "visitor-recorder-script";
const UMAMI_DISABLED_WINDOW_NAME = "umami.disabled";

export function isRecorderInDocument(): boolean {
  return document.getElementById(RECORDER_SCRIPT_ID) !== null;
}

export function appendRecorderScript(recorder: {
  src: string;
  websiteId: string;
}): void {
  if (window.name === UMAMI_DISABLED_WINDOW_NAME || isRecorderInDocument()) {
    return;
  }

  const script = document.createElement("script");
  script.id = RECORDER_SCRIPT_ID;
  script.async = true;
  script.src = recorder.src;
  script.dataset.websiteId = recorder.websiteId;
  document.head.append(script);
}
