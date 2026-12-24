import { joinBasePath } from "~/shared/http/base-path";

const SCRIPT_PATH = "/_va/script.js";

export type VisitorAnalyticsConfig = {
  websiteId: string;
  scriptSrc: string;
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
  };
}
