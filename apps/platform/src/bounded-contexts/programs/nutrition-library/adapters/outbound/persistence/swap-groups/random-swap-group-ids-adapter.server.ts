import { randomUUID } from "node:crypto";

import type { SwapGroupIdsPort } from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";

export class RandomSwapGroupIdsAdapter implements SwapGroupIdsPort {
  generate(): string {
    return randomUUID();
  }
}
