import { STRIPE_WEBHOOKS_API_PATH } from "~/bounded-contexts/sales/public/paths";
import {
  STORE_API_PATHS,
  STORE_CHECKOUT_COMPLETE_PATH,
} from "~/bounded-contexts/sales/store/public/paths";
import {
  SELECT_BUNDLE_ROUTE_SEGMENT,
  SUBSCRIPTIONS_API_PATHS,
  CHECKOUT_COMPLETE_PATH,
} from "~/bounded-contexts/sales/subscriptions/public/paths";

const billingApiRoutes = new Set<string>([
  ...Object.values(SUBSCRIPTIONS_API_PATHS),
  STORE_API_PATHS.checkouts,
  STRIPE_WEBHOOKS_API_PATH,
]);

const billingPages = new Set<string>([
  `/${SELECT_BUNDLE_ROUTE_SEGMENT}`,
  CHECKOUT_COMPLETE_PATH,
  STORE_CHECKOUT_COMPLETE_PATH,
]);

export function disabledPaymentResponse(pattern: string): Response | undefined {
  const path = pattern.startsWith("/") ? pattern : `/${pattern}`;
  if (billingPages.has(path)) {
    throw new Response("Not Found", { status: 404 });
  }
  if (billingApiRoutes.has(path)) {
    return new Response(null, { status: 503 });
  }
}
