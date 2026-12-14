import type { LoaderFunctionArgs } from "react-router";

import { accessContext } from "~/bounded-contexts/access/public/session";

export function loader({ context }: LoaderFunctionArgs): never {
  return context.get(accessContext).redirectToOwnPortal();
}

export default function SignIn() {
  return null;
}
