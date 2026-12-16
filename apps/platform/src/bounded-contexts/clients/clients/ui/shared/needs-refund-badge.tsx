import { Badge } from "~/shared/design-system/primitives";

const NEEDS_REFUND_LABEL = "Needs refund";

export function NeedsRefundBadge() {
  return <Badge tone="pending">{NEEDS_REFUND_LABEL}</Badge>;
}
