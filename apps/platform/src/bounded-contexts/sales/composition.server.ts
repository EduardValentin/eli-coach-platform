import type { MiddlewareFunction } from "react-router";

import type { ApiKeyAccountsFacade } from "~/bounded-contexts/access/public/api-key-accounts-facade";
import type { CoachingEndedFacade } from "~/bounded-contexts/sales/public/coaching-ended-facade";

import { paymentsContext } from "~/bounded-contexts/sales/shared/payments/adapters/inbound/http/context.server";
import {
  composePayments,
  composePaymentsFeature,
} from "~/bounded-contexts/sales/shared/payments/composition.server";
import type { PaymentsConfig } from "~/bounded-contexts/sales/shared/payments/config.server";
import { storeContext } from "~/bounded-contexts/sales/store/adapters/inbound/http/context.server";
import {
  composeManagementAuth,
  composeStoreFeature,
  type StoreFeatureHandles,
} from "~/bounded-contexts/sales/store/composition.server";
import { waitlistContext } from "~/bounded-contexts/sales/waitlist/adapters/inbound/http/context.server";
import { composeWaitlistFeature } from "~/bounded-contexts/sales/waitlist/composition.server";
import { subscriptionsContext } from "~/bounded-contexts/sales/subscriptions/adapters/inbound/http/context.server";
import {
  composeSubscriptionPayments,
  composeSubscriptionsFeature,
  type SubscriptionPaymentHandles,
  type SubscriptionsFeatureHandles,
} from "~/bounded-contexts/sales/subscriptions/composition.server";

import { STRIPE_WEBHOOKS_API_PATH } from "./public/paths";
import {
  STORE_API_PATHS,
  STORE_CHECKOUT_COMPLETE_PATH,
} from "./store/public/paths";
import {
  SELECT_BUNDLE_ROUTE_SEGMENT,
  SUBSCRIPTIONS_API_PATHS,
  CHECKOUT_COMPLETE_PATH,
} from "./subscriptions/public/paths";

const paymentRoutes = new Set<string>([
  ...Object.values(SUBSCRIPTIONS_API_PATHS),
  `/${SELECT_BUNDLE_ROUTE_SEGMENT}`,
  CHECKOUT_COMPLETE_PATH,
  STORE_API_PATHS.checkouts,
  STORE_CHECKOUT_COMPLETE_PATH,
  STRIPE_WEBHOOKS_API_PATH,
]);

type SalesHandles = Omit<
  StoreFeatureHandles &
    Parameters<typeof composeWaitlistFeature>[0] &
    SubscriptionsFeatureHandles,
  | "managementAuth"
  | "paymentProvider"
  | "pricingEligibilitySourceFacade"
  | keyof SubscriptionPaymentHandles
> & {
  apiKeyAccountsFacade: ApiKeyAccountsFacade;
  paymentsConfig: PaymentsConfig;
};

export type SalesComposition = {
  facades: { coachingEndedFacade: CoachingEndedFacade };
  middleware: MiddlewareFunction<Response>;
};

export function composeSales(handles: SalesHandles): SalesComposition {
  const payments = composePayments(handles.paymentsConfig);
  const store = composeStoreFeature({
    ...handles,
    managementAuth: composeManagementAuth(handles),
    paymentProvider: payments.paymentProvider,
  });
  const waitlist = composeWaitlistFeature(handles);
  const subscriptions = composeSubscriptionsFeature({
    ...handles,
    ...composeSubscriptionPayments({
      paymentProvider: payments.paymentProvider,
      paymentsConfig: handles.paymentsConfig,
    }),
    pricingEligibilitySourceFacade:
      waitlist.handles.pricingEligibilitySourceFacade,
  });
  const paymentsFeature = composePaymentsFeature({
    ...handles,
    ...payments,
    paymentCompletionHandlers: [
      subscriptions.paymentHandlers.paymentCompletionHandlerPort,
      store.paymentHandlers.paymentCompletionHandlerPort,
    ],
    paymentSubscriptionChangeHandlers: [
      subscriptions.paymentHandlers.paymentSubscriptionChangeHandlerPort,
    ],
    paymentRefundHandlers: [
      store.paymentHandlers.paymentRefundHandlerPort,
      subscriptions.paymentHandlers.paymentRefundHandlerPort,
    ],
    paymentCardHandlerPort:
      subscriptions.paymentHandlers.paymentCardHandlerPort,
  });

  return {
    facades: subscriptions.facades,
    middleware: ({ context, pattern }, next) => {
      if (
        payments.paymentProvider.name === "disabled" &&
        paymentRoutes.has(pattern.startsWith("/") ? pattern : `/${pattern}`)
      ) {
        return new Response(null, { status: 503 });
      }
      context.set(storeContext, store.feature);
      context.set(waitlistContext, waitlist.feature);
      context.set(subscriptionsContext, subscriptions.feature);
      context.set(paymentsContext, paymentsFeature);
      return next();
    },
  };
}
