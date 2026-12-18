import { randomUUID } from "node:crypto";

import type { CheckInFormIdsPort } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";

export class RandomCheckInFormIdsAdapter implements CheckInFormIdsPort {
  generate(): string {
    return randomUUID();
  }
}
