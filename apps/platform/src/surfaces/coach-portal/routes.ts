import { index, relative } from "@react-router/dev/routes";

import { COACH_PORTAL_ROUTE_SEGMENT } from "../../bounded-contexts/access/public/paths";
import { COACH_ASSESSMENT_CALLS_ROUTE_SEGMENT } from "../../bounded-contexts/scheduling/assessment-calls/public/paths";
import { clientsRoutes } from "../../bounded-contexts/clients/routes";
import { COACH_CLIENT_RESOURCES_ROUTE_SEGMENT } from "../../bounded-contexts/clients/client-resources/public/paths";
import {
  COACH_CLIENT_PROFILE_ROUTE_SEGMENT,
  COACH_CLIENTS_ROUTE_SEGMENT,
} from "../../bounded-contexts/clients/clients/public/paths";
import { COACH_CHECK_IN_FORM_ROUTE_SEGMENT } from "../../bounded-contexts/programs/check-in-forms/public/paths";
import { programsRoutes } from "../../bounded-contexts/programs/routes";
import {
  PROGRAM_BUILDER_ROUTE_SEGMENT,
  PROGRAM_DOCUMENT_ROUTE_SEGMENT,
  PROGRAM_PAGE_ROUTE_SEGMENT,
} from "../../bounded-contexts/programs/training-programs/public/paths";
import { COACH_PROMO_SIGNUPS_ROUTE_SEGMENT } from "../../bounded-contexts/sales/waitlist/public/paths";
import { schedulingRoutes } from "../../bounded-contexts/scheduling/routes";

const { layout, route } = relative(import.meta.dirname);

export const coachPortalRoutes = [
  route(COACH_PORTAL_ROUTE_SEGMENT, "./shell/access-layout.tsx", [
    layout("./shell/layout.tsx", [
      index("./surfaces/coach-portal/pages/home/home.tsx"),
      ...programsRoutes.coachPortalShell,
      route(
        COACH_ASSESSMENT_CALLS_ROUTE_SEGMENT,
        "./pages/assessment-calls/assessment-calls.tsx",
      ),
      route(
        COACH_PROMO_SIGNUPS_ROUTE_SEGMENT,
        "./pages/promo-signups/promo-signups.tsx",
      ),
      ...schedulingRoutes.coachPortalShell,
      route(COACH_CLIENTS_ROUTE_SEGMENT, "./pages/clients/clients.tsx"),
      ...clientsRoutes.coachPortalShell,
      route(
        `${COACH_CLIENTS_ROUTE_SEGMENT}/:clientId`,
        "./pages/client/client.tsx",
      ),
      route(
        COACH_CLIENT_RESOURCES_ROUTE_SEGMENT,
        "./pages/client-resources/client-resources.tsx",
      ),
      route(
        COACH_CLIENT_PROFILE_ROUTE_SEGMENT,
        "./pages/client-profile/client-profile.tsx",
      ),
      route(
        PROGRAM_PAGE_ROUTE_SEGMENT,
        "./pages/client-program/client-program.tsx",
      ),
      route(
        COACH_CHECK_IN_FORM_ROUTE_SEGMENT,
        "./pages/client-check-in-form/client-check-in-form.tsx",
      ),
    ]),
    ...clientsRoutes.coachPortal,
    ...programsRoutes.coachPortal,
    route(
      PROGRAM_BUILDER_ROUTE_SEGMENT,
      "./pages/client-program-builder/client-program-builder.tsx",
    ),
    route(
      PROGRAM_DOCUMENT_ROUTE_SEGMENT,
      "./pages/client-program-document/client-program-document.tsx",
    ),
  ]),
  route(`${COACH_PORTAL_ROUTE_SEGMENT}/readyz`, "./api/readyz.ts"),
];
