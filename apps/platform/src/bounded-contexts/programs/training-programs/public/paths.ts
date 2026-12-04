import {
  COACH_PORTAL_ROUTE_SEGMENT,
  type PortalRouteHandle,
} from "../../../access/public/paths";
import {
  COACH_CLIENTS_ROUTE_SEGMENT,
  coachClientPath,
} from "../../../clients/public/paths";

const PROGRAM_SETUP_SEGMENT = "program/new";

const PROGRAM_SEGMENT = "program";

const PROGRAM_DRAFT_SEGMENT = `${PROGRAM_SEGMENT}/draft`;

const PROGRAM_PUBLICATION_SEGMENT = `${PROGRAM_SEGMENT}/publication`;

const PROGRAM_DRAFT_DISCARD_SEGMENT = `${PROGRAM_DRAFT_SEGMENT}/discard`;

const COACH_CLIENTS_API = "/api/coach/clients";

export const PROGRAM_SETUP_ROUTE_SEGMENT = `${COACH_CLIENTS_ROUTE_SEGMENT}/:clientId/${PROGRAM_SETUP_SEGMENT}`;

export const PROGRAM_PAGE_ROUTE_SEGMENT = `${COACH_CLIENTS_ROUTE_SEGMENT}/:clientId/${PROGRAM_SEGMENT}`;

export const PROGRAM_BUILDER_ROUTE_SEGMENT = `${COACH_CLIENTS_ROUTE_SEGMENT}/:clientId/${PROGRAM_DRAFT_SEGMENT}`;

export const COACH_PROGRAM_ROUTE_HANDLE = {
  portal: COACH_PORTAL_ROUTE_SEGMENT,
} satisfies PortalRouteHandle;

export const TRAINING_PROGRAMS_API_PATHS = {
  programDraft: `${COACH_CLIENTS_API}/:clientId/${PROGRAM_DRAFT_SEGMENT}`,
  programPublication: `${COACH_CLIENTS_API}/:clientId/${PROGRAM_PUBLICATION_SEGMENT}`,
  programDraftDiscard: `${COACH_CLIENTS_API}/:clientId/${PROGRAM_DRAFT_DISCARD_SEGMENT}`,
} as const;

export function programSetupPath(clientId: string): string {
  return `${coachClientPath(clientId)}/${PROGRAM_SETUP_SEGMENT}`;
}

export function programPagePath(clientId: string): string {
  return `${coachClientPath(clientId)}/${PROGRAM_SEGMENT}`;
}

export function programBuilderPath(clientId: string): string {
  return `${coachClientPath(clientId)}/${PROGRAM_DRAFT_SEGMENT}`;
}

export function programDraftSavePath(clientId: string): string {
  return `${COACH_CLIENTS_API}/${encodeURIComponent(clientId)}/${PROGRAM_DRAFT_SEGMENT}`;
}

export function programPublicationPath(clientId: string): string {
  return `${COACH_CLIENTS_API}/${encodeURIComponent(clientId)}/${PROGRAM_PUBLICATION_SEGMENT}`;
}

export function programDraftDiscardPath(clientId: string): string {
  return `${COACH_CLIENTS_API}/${encodeURIComponent(clientId)}/${PROGRAM_DRAFT_DISCARD_SEGMENT}`;
}
