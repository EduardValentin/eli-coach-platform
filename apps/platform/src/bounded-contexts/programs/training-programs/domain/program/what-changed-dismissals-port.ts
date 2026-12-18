export type VersionOfProgram = { programId: string; versionNumber: number };

export type WhatChangedDismissal = VersionOfProgram & { dismissedAt: Date };

export interface WhatChangedDismissalsPort {
  isDismissed(version: VersionOfProgram): Promise<boolean>;
  /** Recording the same version again changes nothing: the first moment stays. */
  record(dismissal: WhatChangedDismissal): Promise<void>;
}
