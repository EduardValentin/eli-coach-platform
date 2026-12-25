import { joinBasePath } from "~/shared/http/base-path";

const SCRIPT_PATH = "/_va/script.js";
const RECORDER_PATH = "/_va/recorder.js";

export type VisitorAnalyticsConfig = {
  websiteId: string;
  scriptSrc: string;
  recorderSrc: string;
} | null;

export function buildVisitorAnalyticsConfig(options: {
  websiteId: string | undefined;
  appBasePath: string;
}): VisitorAnalyticsConfig {
  if (options.websiteId === undefined) {
    return null;
  }

  return {
    websiteId: options.websiteId,
    scriptSrc: joinBasePath(options.appBasePath, SCRIPT_PATH),
    recorderSrc: joinBasePath(options.appBasePath, RECORDER_PATH),
  };
}

export function buildRecordingFrameAncestors(options: {
  dashboardOrigin: string | undefined;
  websiteId: string | undefined;
}): string | null {
  if (
    options.dashboardOrigin === undefined ||
    options.websiteId === undefined
  ) {
    return null;
  }

  return `frame-ancestors 'self' ${options.dashboardOrigin}`;
}
