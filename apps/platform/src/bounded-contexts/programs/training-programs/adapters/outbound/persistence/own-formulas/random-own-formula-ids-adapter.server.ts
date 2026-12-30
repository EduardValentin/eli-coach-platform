import { randomUUID } from "node:crypto";

import type { OwnFormulaIdsPort } from "~/bounded-contexts/programs/training-programs/domain/program";

export class RandomOwnFormulaIdsAdapter implements OwnFormulaIdsPort {
  generate(): string {
    return randomUUID();
  }
}
