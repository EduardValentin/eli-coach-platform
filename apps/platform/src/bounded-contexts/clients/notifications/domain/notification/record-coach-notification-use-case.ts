import type { NotificationFacts } from "./notification";
import type { NotificationInboxPort } from "./notification-inbox-port";
import { NotificationRecipient } from "./notification-recipient";

type RecordCoachNotificationUseCaseOptions = {
  notificationInboxPort: Pick<NotificationInboxPort, "record">;
};

type CoachNotificationRecording = {
  kind: string;
  facts: NotificationFacts;
  onceKey: string;
  arrivedAt: Date;
};

export class RecordCoachNotificationUseCase {
  constructor(
    private readonly options: RecordCoachNotificationUseCaseOptions,
  ) {}

  async execute(recording: CoachNotificationRecording): Promise<void> {
    await this.options.notificationInboxPort.record({
      drafts: [
        {
          recipient: NotificationRecipient.coach().toSnapshot(),
          kind: recording.kind,
          facts: recording.facts,
          arrivedAt: recording.arrivedAt,
          onceKey: recording.onceKey,
        },
      ],
      at: recording.arrivedAt,
    });
  }
}
