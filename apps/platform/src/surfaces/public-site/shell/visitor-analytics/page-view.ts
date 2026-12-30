import { readCampaignTags } from "~/shared/visitor-analytics/campaign-tags";

export function buildPageAddress(page: {
  pathname: string;
  search: string;
}): string {
  const tags = new URLSearchParams(readCampaignTags(page.search)).toString();

  return tags === "" ? page.pathname : `${page.pathname}?${tags}`;
}

export function buildExternalReferrer(options: {
  referrer: string;
  origin: string;
}): string {
  const referrer = parseUrl(options.referrer);

  if (referrer === null || referrer.origin === options.origin) {
    return "";
  }

  // URL.origin is the text "null" for app referrers such as android-app://.
  return `${referrer.protocol}//${referrer.host}${referrer.pathname}`;
}

// URL.parse is missing in browsers the public site still serves.
function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}
