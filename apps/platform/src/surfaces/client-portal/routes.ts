import { index, prefix, relative } from "@react-router/dev/routes";

import { CLIENT_PORTAL_ROUTE_SEGMENT } from "../../bounded-contexts/access/public/paths";
import {
  CLIENT_EXERCISE_ROUTE_SEGMENT,
  CLIENT_PROGRAM_DOCUMENT_ROUTE_SEGMENT,
  CLIENT_PROGRAM_ROUTE_SEGMENT,
  CLIENT_RECIPE_ROUTE_SEGMENT,
} from "../../bounded-contexts/programs/training-programs/public/paths";
import {
  CLIENT_CHECK_IN_FORM_ROUTE_SEGMENT,
  CLIENT_SENT_CHECK_IN_FORMS_ROUTE_SEGMENT,
} from "../../bounded-contexts/programs/check-in-forms/public/paths";
import { clientsRoutes } from "../../bounded-contexts/clients/routes";
import { programsRoutes } from "../../bounded-contexts/programs/routes";
import { CLIENT_SETTINGS_ROUTE_SEGMENT } from "../../bounded-contexts/sales/subscriptions/public/paths";
import { salesRoutes } from "../../bounded-contexts/sales/routes";

const { layout, route } = relative(import.meta.dirname);

export const clientPortalRoutes = [
  ...prefix(CLIENT_PORTAL_ROUTE_SEGMENT, [
    layout("./shell/access-layout.tsx", [
      layout("./shell/layout.tsx", [
        index("./surfaces/client-portal/pages/home/home.tsx"),
        ...clientsRoutes.clientPortalShell,
        route(CLIENT_PROGRAM_ROUTE_SEGMENT, "./pages/program/program.tsx"),
        route(
          CLIENT_CHECK_IN_FORM_ROUTE_SEGMENT,
          "./pages/check-in-form/check-in-form.tsx",
        ),
        route(
          CLIENT_SENT_CHECK_IN_FORMS_ROUTE_SEGMENT,
          "./pages/sent-check-in-forms/sent-check-in-forms.tsx",
        ),
        ...programsRoutes.clientPortalShell,
        route(CLIENT_EXERCISE_ROUTE_SEGMENT, "./pages/exercise/exercise.tsx"),
        route(CLIENT_RECIPE_ROUTE_SEGMENT, "./pages/recipe/recipe.tsx"),
        route(CLIENT_SETTINGS_ROUTE_SEGMENT, "./pages/settings/settings.tsx"),
      ]),
      ...clientsRoutes.clientPortal,
      ...salesRoutes.clientPortal,
      route(
        CLIENT_PROGRAM_DOCUMENT_ROUTE_SEGMENT,
        "./pages/program-document/program-document.tsx",
      ),
    ]),
  ]),
  // Deploy healthchecks and PWA installs read these without a session, so
  // they sit outside the guarded "client" route rather than as its children
  // — nesting them there would run the portal's access-guard middleware first.
  route(
    `${CLIENT_PORTAL_ROUTE_SEGMENT}/manifest.webmanifest`,
    "./api/manifest.ts",
  ),
  route(`${CLIENT_PORTAL_ROUTE_SEGMENT}/sw.js`, "./api/sw.ts"),
  route(`${CLIENT_PORTAL_ROUTE_SEGMENT}/readyz`, "./api/readyz.ts"),
];
