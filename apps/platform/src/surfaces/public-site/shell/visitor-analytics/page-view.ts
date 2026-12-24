const CAMPAIGN_TAGS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
];

export function buildPageAddress(page: {
  pathname: string;
  search: string;
}): string {
  const query = new URLSearchParams(page.search);
  const campaign = new URLSearchParams();

  for (const tag of CAMPAIGN_TAGS) {
    const value = query.get(tag);

    if (value !== null) {
      campaign.set(tag, value);
    }
  }

  const tags = campaign.toString();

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
