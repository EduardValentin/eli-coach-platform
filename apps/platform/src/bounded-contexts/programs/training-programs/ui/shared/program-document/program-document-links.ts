import type { LinksFunction } from "react-router";

import { appUrl } from "~/shared/http/base-path";

import documentStyles from "./program-document.css?url";

/** The server build holds the stylesheet's address from the app's root, the browser's build resolves it beside its chunk under the base path; both name the same path. */
function servedPathOf(address: string): string {
  return address.includes("://") ? new URL(address).pathname : appUrl(address);
}

export const programDocumentLinks: LinksFunction = () => [
  { rel: "stylesheet", href: servedPathOf(documentStyles) },
];
