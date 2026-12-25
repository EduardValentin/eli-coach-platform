import {
  useLoaderData,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import { WaitlistConfirmation } from "~/bounded-contexts/sales/waitlist/ui/public/confirmation/confirmation-states";
import { runtimeConfigContext } from "~/composition-root/guards/runtime-config-context.server";
import { VisitorAnalyticsTracker } from "~/surfaces/public-site/shell/visitor-analytics/visitor-analytics-tracker";

export function loader({ context }: LoaderFunctionArgs) {
  return {
    visitorAnalytics: context.get(runtimeConfigContext).visitorAnalytics,
  };
}

export const meta: MetaFunction = () => [
  { title: "Confirm your email | Evoa" },
  { name: "robots", content: "noindex" },
];

export default function WaitlistConfirmationRoute() {
  const { visitorAnalytics } = useLoaderData<typeof loader>();

  return (
    <>
      <WaitlistConfirmation />
      {visitorAnalytics && (
        <VisitorAnalyticsTracker config={visitorAnalytics} />
      )}
    </>
  );
}
