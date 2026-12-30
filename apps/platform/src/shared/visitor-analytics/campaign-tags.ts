const CAMPAIGN_TAGS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const;

export type CampaignTags = Partial<
  Record<(typeof CAMPAIGN_TAGS)[number], string>
>;

export function readCampaignTags(search: string): CampaignTags {
  const query = new URLSearchParams(search);
  const tags: CampaignTags = {};

  for (const tag of CAMPAIGN_TAGS) {
    const value = query.get(tag);

    if (value !== null) {
      tags[tag] = value;
    }
  }

  return tags;
}
