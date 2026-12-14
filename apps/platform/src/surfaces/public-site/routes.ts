import { index, relative } from "@react-router/dev/routes";

import {
  INVITATION_ROUTE_SEGMENT,
  SIGN_IN_ROUTE_SEGMENT,
  SIGN_IN_FAILED_ROUTE_SEGMENT,
} from "../../bounded-contexts/access/public/paths";
import { legalRoutes } from "../../bounded-contexts/legal/routes";
import { WAITLIST_CONFIRMATION_ROUTE_SEGMENT } from "../../bounded-contexts/sales/waitlist/public/paths";
import { salesRoutes } from "../../bounded-contexts/sales/routes";
import { schedulingRoutes } from "../../bounded-contexts/scheduling/routes";

import { PRICING_PATH } from "./paths";

const { layout, route } = relative(import.meta.dirname);

export const publicSiteRoutes = [
  layout("./shell/layout.tsx", [
    index("./surfaces/public-site/pages/home/home.tsx"),
    route("blog", "./pages/blog/blog.tsx"),
    route(PRICING_PATH.slice(1), "./pages/pricing/pricing.tsx"),
    ...legalRoutes.publicSiteShell,
    ...schedulingRoutes.publicSiteShell,
    ...salesRoutes.publicSiteShell,
  ]),
  route(SIGN_IN_ROUTE_SEGMENT, "./pages/sign-in/sign-in.tsx"),
  route(
    SIGN_IN_FAILED_ROUTE_SEGMENT,
    "./pages/sign-in-failed/sign-in-failed.tsx",
  ),
  route(INVITATION_ROUTE_SEGMENT, "./pages/invitation/invitation.tsx"),
  route(
    WAITLIST_CONFIRMATION_ROUTE_SEGMENT,
    "./pages/waitlist-confirmation/waitlist-confirmation.tsx",
  ),
  ...schedulingRoutes.publicSite,
];
