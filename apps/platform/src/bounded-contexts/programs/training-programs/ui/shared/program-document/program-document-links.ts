import type { LinksFunction } from "react-router";

import documentStyles from "./program-document.css?url";

export const programDocumentLinks: LinksFunction = () => [
  { rel: "stylesheet", href: documentStyles },
];
