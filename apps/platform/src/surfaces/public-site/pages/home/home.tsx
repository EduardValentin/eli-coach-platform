import type {
  LinksFunction,
  LoaderFunctionArgs,
  MetaFunction,
} from "react-router";
import { useOutletContext } from "react-router";

import { runtimeConfigContext } from "~/composition-root/guards/runtime-config-context.server";
import { appAddressAt, appUrl } from "~/shared/http/base-path";

import type { PublicOutletContext } from "~/surfaces/public-site/shell/layout";
import { PublicAbout } from "~/surfaces/public-site/sections/about/about";
import { PublicCycleNutrition } from "~/surfaces/public-site/sections/cycle-nutrition/cycle-nutrition";
import { PublicHero } from "~/surfaces/public-site/sections/hero/hero";
import {
  HERO_LANDSCAPE_POSTER,
  HERO_PORTRAIT_POSTER,
} from "~/surfaces/public-site/sections/hero/hero-media";
import { PublicNutrition } from "~/surfaces/public-site/sections/nutrition/nutrition";
import { PublicMyMethod } from "~/surfaces/public-site/sections/my-method/my-method";
import { PublicPlatform } from "~/surfaces/public-site/sections/platform/platform";
import { PublicWorkouts } from "~/surfaces/public-site/sections/workouts/workouts";

import sharePreviewPath from "./media/share-preview.png?url&no-inline";

const TITLE = "Strength Coaching for Women — with Eli";
const DESCRIPTION =
  "Strength and nutrition coaching for women. Plans that take your cycle into account, with weekly check-ins and clear form videos.";

// Apps that unfurl a shared link fetch the image themselves, so it needs the
// site's public address; without a declared image they pick one off the page.
export function loader({ context }: LoaderFunctionArgs) {
  const site = context.get(runtimeConfigContext);

  return {
    homeAddress: appAddressAt(site, "/"),
    sharePreviewAddress: appAddressAt(site, sharePreviewPath),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => [
  { title: TITLE },
  { name: "description", content: DESCRIPTION },
  ...(loaderData
    ? [
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "Evoa" },
        { property: "og:title", content: TITLE },
        { property: "og:description", content: DESCRIPTION },
        { property: "og:url", content: loaderData.homeAddress },
        { property: "og:image", content: loaderData.sharePreviewAddress },
        { property: "og:image:type", content: "image/png" },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        {
          property: "og:image:alt",
          content:
            "Strength coaching for women. A phone showing a day of a nutrition plan.",
        },
        { name: "twitter:card", content: "summary_large_image" },
      ]
    : []),
];

export const links: LinksFunction = () =>
  [HERO_PORTRAIT_POSTER, HERO_LANDSCAPE_POSTER].map((poster) => ({
    rel: "preload",
    href: appUrl(poster.path),
    as: "image",
    type: poster.type,
    media: poster.media,
    fetchPriority: "high",
  }));

export default function HomeRoute() {
  const { botDetection, waitlist } = useOutletContext<PublicOutletContext>();

  return (
    <>
      <PublicHero botDetection={botDetection} waitlist={waitlist} />
      <PublicPlatform />
      <PublicWorkouts />
      <PublicNutrition />
      <PublicCycleNutrition />
      <PublicAbout waitlist={waitlist} />
      <PublicMyMethod />
    </>
  );
}
