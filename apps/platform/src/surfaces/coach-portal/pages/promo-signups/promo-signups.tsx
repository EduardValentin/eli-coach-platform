import {
  useLoaderData,
  type LoaderFunctionArgs,
  type MetaFunction,
  type ShouldRevalidateFunctionArgs,
} from "react-router";

import { waitlistContext } from "~/bounded-contexts/sales/public/request-context";
import {
  PromoSignupsSection,
  PromoSignupsUnavailable,
} from "~/bounded-contexts/sales/waitlist/ui/coach/promo-signups/promo-signups-section";
import { haveOnlyPromoSignupParamsChanged } from "~/bounded-contexts/sales/waitlist/ui/coach/promo-signups/promo-signup-listing";

export async function loader(args: LoaderFunctionArgs) {
  return await args.context
    .get(waitlistContext)
    .coachPromoSignupsController.loadSignups(args);
}

export function shouldRevalidate({
  currentUrl,
  defaultShouldRevalidate,
  nextUrl,
}: ShouldRevalidateFunctionArgs) {
  return haveOnlyPromoSignupParamsChanged({ currentUrl, nextUrl })
    ? false
    : defaultShouldRevalidate;
}

export const meta: MetaFunction = () => [{ title: "Promo sign-ups | Evoa" }];

export default function CoachPromoSignupsRoute() {
  const { signups } = useLoaderData<typeof loader>();

  if (signups === null) {
    return <PromoSignupsUnavailable />;
  }

  return <PromoSignupsSection signups={signups} />;
}
