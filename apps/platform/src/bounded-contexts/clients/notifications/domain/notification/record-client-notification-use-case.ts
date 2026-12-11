import type { NotificationFacts } from "./notification";
import type { NotificationInboxPort } from "./notification-inbox-port";
import { NotificationRecipient } from "./notification-recipient";

type RecordClientNotificationUseCaseOptions = {
  notificationInboxPort: Pick<NotificationInboxPort, "record">;
};

type ClientNotificationRecording = {
  clientId: string;
  kind: string;
  facts: NotificationFacts;
  onceKey: string;
  arrivedAt: Date;
};

export class RecordClientNotificationUseCase {
  constructor(
    private readonly options: RecordClientNotificationUseCaseOptions,
  ) {}

  async execute(recording: ClientNotificationRecording): Promise<void> {
    await this.options.notificationInboxPort.record({
      drafts: [
        {
          recipient: NotificationRecipient.client(
            recording.clientId,
          ).toSnapshot(),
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
