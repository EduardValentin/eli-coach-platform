import {
  createContext,
  type PropsWithChildren,
  useContext,
  useState,
} from "react";
import { useLocation } from "react-router";

import { type CampaignTags, readCampaignTags } from "./campaign-tags";

const AdSourceContext = createContext<CampaignTags>({});

// Kept in memory only: the privacy policy promises that no campaign tag is
// stored in the visitor's browser.
export function AdSourceProvider({ children }: PropsWithChildren) {
  const { search } = useLocation();
  const [adSource] = useState(() => readCampaignTags(search));

  return <AdSourceContext value={adSource}>{children}</AdSourceContext>;
}

export function useAdSource(): CampaignTags {
  return useContext(AdSourceContext);
}
