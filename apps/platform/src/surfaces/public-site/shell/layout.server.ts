import { buildRedirectPath, removeBasePath } from "~/shared/http/base-path";
import type { LoaderFunctionArgs, MiddlewareFunction } from "react-router";

import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";
import { isRecordablePath } from "~/shared/visitor-analytics/recordable-pages";
import {
  buildRecordingFrameAncestors,
  type VisitorAnalyticsConfig,
} from "~/shared/visitor-analytics/visitor-analytics";
import type { PublicSessionState } from "~/bounded-contexts/access/accounts/public/account";
import { clientPortalStandingContext } from "~/bounded-contexts/clients/public/request-context";
import { STORE_PATH } from "~/bounded-contexts/sales/public/paths";
import {
  readSavedStoreCurrency,
  type StoreCurrency,
} from "~/bounded-contexts/sales/store/public/store-currency";
import {
  presentWaitlist,
  type WaitlistPresentation,
} from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import { waitlistContext } from "~/bounded-contexts/sales/public/request-context";

import { runtimeConfigContext } from "~/composition-root/guards/runtime-config-context.server";

import { resolvePortalDestination } from "./portal-destination";
import { accessContext } from "~/bounded-contexts/access/public/session";

export type PublicLayoutLoaderData = {
  botDetection: BotDetectionConfig;
  session: PublicSessionState;
  savedStoreCurrency: StoreCurrency | null;
  storePath: string;
  visitorAnalytics: VisitorAnalyticsConfig;
  waitlist: WaitlistPresentation;
};

const DATA_REQUEST_SUFFIX = ".data";

const allowDashboardFraming: MiddlewareFunction<Response> = async (
  { context, request },
  next,
) => {
  const response = await next();
  const runtimeConfig = context.get(runtimeConfigContext);
  const frameAncestors = buildRecordingFrameAncestors({
    dashboardOrigin: runtimeConfig.visitorAnalyticsDashboardOrigin,
    websiteId: runtimeConfig.visitorAnalytics?.websiteId,
  });
  const { pathname } = new URL(request.url);

  if (
    frameAncestors !== null &&
    !pathname.endsWith(DATA_REQUEST_SUFFIX) &&
    isRecordablePath(removeBasePath(runtimeConfig.appBasePath, pathname))
  ) {
    response.headers.set("Content-Security-Policy", frameAncestors);
  }

  return response;
};

export const middleware = [allowDashboardFraming];

export async function loader(
  args: LoaderFunctionArgs,
): Promise<PublicLayoutLoaderData> {
  const runtimeConfig = args.context.get(runtimeConfigContext);
  const { waitlistController } = args.context.get(waitlistContext);

  return {
    botDetection: runtimeConfig.botDetection,
    session: await readPublicSessionState(args),
    savedStoreCurrency: readSavedStoreCurrency(
      args.request.headers.get("Cookie"),
    ),
    storePath: buildRedirectPath(runtimeConfig.appBasePath, STORE_PATH),
    visitorAnalytics: runtimeConfig.visitorAnalytics,
    waitlist: presentWaitlist(await waitlistController.getWaitlist()),
  };
}

async function readPublicSessionState(
  args: LoaderFunctionArgs,
): Promise<PublicSessionState> {
  const session = args.context.get(accessContext).session;

  if (session.kind === "anonymous") {
    return { kind: "anonymous" };
  }

  return {
    kind: "authenticated",
    portalDestination: resolvePortalDestination({
      standing: args.context.get(clientPortalStandingContext),
      role: session.account.role,
    }),
  };
}
