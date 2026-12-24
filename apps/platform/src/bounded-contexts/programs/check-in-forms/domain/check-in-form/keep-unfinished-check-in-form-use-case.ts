import type { ClockPort } from "../clock-port";

import type { CheckInFormDraft } from "./check-in-form-answers";
import type { AttachmentReference } from "./check-in-form-attachment";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormIdsPort } from "./check-in-form-ids-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import { endGoneUnfinishedCheckInForm } from "./end-gone-unfinished-check-in-form";
import type { OwnClientPort } from "./own-client-port";
import type { PublishedProgramPort } from "./published-program-port";
import { UnfinishedCheckInForm } from "./unfinished-check-in-form";
import type { UnfinishedCheckInFormsPort } from "./unfinished-check-in-forms-port";

export type KeepUnfinishedCheckInFormResult =
  | {
      status: "kept";
      /** Files of a gone form whose records this unit of work removed, to delete once it commits. */
      droppedFiles: AttachmentReference[];
    }
  | { status: "already-sent" }
  | { status: "no-client" | "coaching-ended" | "no-form" };

type KeepUnfinishedCheckInFormCommand = {
  authSubjectId: string;
  sendId: string;
  draft: CheckInFormDraft;
};

type KeepUnfinishedCheckInFormUseCaseOptions = {
  ownClientPort: OwnClientPort;
  coachingEndedPort: CoachingEndedPort;
  publishedProgramPort: Pick<PublishedProgramPort, "findFor">;
  checkInFormsPort: Pick<CheckInFormsPort, "listSentLocked">;
  checkInFormIdsPort: Pick<CheckInFormIdsPort, "sendIdAfter">;
  unfinishedCheckInFormsPort: Pick<
    UnfinishedCheckInFormsPort,
    "findOf" | "removeOf" | "keep"
  >;
  checkInFormAttachmentsPort: Pick<
    CheckInFormAttachmentsPort,
    "listUnsentOf" | "removeUnsent"
  >;
  clockPort: ClockPort;
};

type Keeper =
  | { status: "no-client" | "coaching-ended" | "no-form" }
  | { status: "found"; clientId: string };

export class KeepUnfinishedCheckInFormUseCase {
  constructor(
    private readonly options: KeepUnfinishedCheckInFormUseCaseOptions,
  ) {}

  async execute(
    command: KeepUnfinishedCheckInFormCommand,
  ): Promise<KeepUnfinishedCheckInFormResult> {
    const keeper = await this.keeperOf(command.authSubjectId);
    if (keeper.status !== "found") {
      return { status: keeper.status };
    }

    const sentForms = await this.options.checkInFormsPort.listSentLocked(
      keeper.clientId,
    );
    const nextSendId = this.options.checkInFormIdsPort.sendIdAfter({
      clientId: keeper.clientId,
      sentForms: sentForms.length,
    });
    if (command.sendId !== nextSendId) {
      return { status: "already-sent" };
    }

    const now = this.options.clockPort.now();
    const droppedFiles = await endGoneUnfinishedCheckInForm({
      clientId: keeper.clientId,
      now,
      unfinishedCheckInFormsPort: this.options.unfinishedCheckInFormsPort,
      checkInFormAttachmentsPort: this.options.checkInFormAttachmentsPort,
    });
    await this.options.unfinishedCheckInFormsPort.keep(
      UnfinishedCheckInForm.kept({
        clientId: keeper.clientId,
        sendId: command.sendId,
        answers: command.draft,
        changedAt: now,
      }),
    );

    return { status: "kept", droppedFiles };
  }

  private async keeperOf(authSubjectId: string): Promise<Keeper> {
    const clientId = await this.options.ownClientPort.clientIdOf(authSubjectId);
    if (clientId === null) {
      return { status: "no-client" };
    }

    if (await this.options.coachingEndedPort.hasEnded(clientId)) {
      return { status: "coaching-ended" };
    }

    const program = await this.options.publishedProgramPort.findFor(clientId);

    return program === null
      ? { status: "no-form" }
      : { status: "found", clientId };
  }
}
