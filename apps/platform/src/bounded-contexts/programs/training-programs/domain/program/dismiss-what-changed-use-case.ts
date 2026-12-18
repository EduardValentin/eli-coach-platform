import type { ClockPort } from "../clock-port";
import type { OwnClientPort } from "./own-client-port";
import type { ProgramStorePort } from "./program-store-port";
import type { WhatChangedDismissalsPort } from "./what-changed-dismissals-port";

type DismissWhatChangedCommand = {
  authSubjectId: string;
  versionNumber: number;
};

export type DismissWhatChangedResult = "dismissed" | "unknown-version";

type DismissWhatChangedUseCaseOptions = {
  ownClientPort: OwnClientPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  whatChangedDismissalsPort: Pick<WhatChangedDismissalsPort, "record">;
  clockPort: ClockPort;
};

export class DismissWhatChangedUseCase {
  constructor(private readonly options: DismissWhatChangedUseCaseOptions) {}

  async execute({
    authSubjectId,
    versionNumber,
  }: DismissWhatChangedCommand): Promise<DismissWhatChangedResult> {
    const {
      ownClientPort,
      programStorePort,
      whatChangedDismissalsPort,
      clockPort,
    } = this.options;
    const clientId = await ownClientPort.clientIdOf(authSubjectId);
    const program = clientId
      ? await programStorePort.findByClientId(clientId)
      : null;

    if (!program?.versionReading(versionNumber)) {
      return "unknown-version";
    }

    await whatChangedDismissalsPort.record({
      programId: program.id,
      versionNumber,
      dismissedAt: clockPort.now(),
    });

    return "dismissed";
  }
}
