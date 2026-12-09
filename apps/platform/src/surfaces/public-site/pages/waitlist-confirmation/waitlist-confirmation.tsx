import type { MetaFunction } from "react-router";

import { WaitlistConfirmation } from "~/bounded-contexts/sales/waitlist/ui/public/confirmation/confirmation-states";

export const meta: MetaFunction = () => [
  { title: "Confirm your email | Evoa" },
  { name: "robots", content: "noindex" },
];

export default function WaitlistConfirmationRoute() {
  return <WaitlistConfirmation />;
}
