import { randomUUID } from "node:crypto";

import type { ConfirmationLinkIdsPort } from "~/bounded-contexts/sales/waitlist/domain/waitlist";

export class RandomConfirmationLinkIdsAdapter implements ConfirmationLinkIdsPort {
  generate(): string {
    return randomUUID();
  }
}
