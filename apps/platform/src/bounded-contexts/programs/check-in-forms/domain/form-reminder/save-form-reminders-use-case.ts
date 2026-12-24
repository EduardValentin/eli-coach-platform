import type {
  CheckInFormsPort,
  CoachingEndedPort,
  PublishedProgramPort,
} from "../check-in-form";
import type { ClientClock, ClientMomentsPort } from "../client-moments-port";
import type { ClockPort } from "../clock-port";
import type { FormDueNoticesPort } from "../form-due-notice";
import { FIRST_NOTICE_HOUR, lastFormOf } from "../notice-email";

import { isReminderDayReached } from "./form-reminder";
import type { FormReminderBellPort } from "./form-reminder-bell-port";
import type { FormReminderIncidentsPort } from "./form-reminder-incidents-port";
import type { FormRemindersPort } from "./form-reminders-port";

// The shape of the shared unit of work, which a domain may not import.
type UnitOfWork = <T>(work: () => Promise<T>) => Promise<T>;

type SaveFormRemindersUseCaseOptions = {
  publishedProgramPort: Pick<PublishedProgramPort, "listAll">;
  clientMomentsPort: ClientMomentsPort;
  checkInFormsPort: Pick<CheckInFormsPort, "listSentLocked">;
  coachingEndedPort: CoachingEndedPort;
  formDueNoticesPort: Pick<FormDueNoticesPort, "findFor">;
  formRemindersPort: Pick<FormRemindersPort, "save">;
  formReminderBellPort: FormReminderBellPort;
  formReminderIncidentsPort: FormReminderIncidentsPort;
  clockPort: ClockPort;
  unitOfWork: UnitOfWork;
};

type ReminderCheck = {
  clientId: string;
  clock: ClientClock;
  now: Date;
};

/**
 * Saves a reminder, with its bell item, for every client told two days ago or
 * more of a form she still has not sent. The notice is looked up by the last
 * form she has sent, so a form sent since leaves nothing to remind her of.
 */
export class SaveFormRemindersUseCase {
  constructor(private readonly options: SaveFormRemindersUseCaseOptions) {}

  async execute(): Promise<{ remindersNotSaved: number }> {
    const programs = await this.options.publishedProgramPort.listAll();
    let remindersNotSaved = 0;

    for (const { clientId } of programs) {
      try {
        await this.saveReminderFor(clientId);
      } catch (cause) {
        remindersNotSaved += 1;
        this.options.formReminderIncidentsPort.reminderNotSaved({
          clientId,
          cause,
        });
      }
    }

    return { remindersNotSaved };
  }

  private async saveReminderFor(clientId: string): Promise<void> {
    const clock = await this.options.clientMomentsPort.clockOf(clientId);
    if (clock === null) {
      return;
    }

    const now = this.options.clockPort.now();
    if (clock.read(now).hour < FIRST_NOTICE_HOUR) {
      return;
    }

    await this.options.unitOfWork(() =>
      this.saveReminderIfStillDue({ clientId, clock, now }),
    );
  }

  private async saveReminderIfStillDue({
    clientId,
    clock,
    now,
  }: ReminderCheck): Promise<void> {
    const sentForms =
      await this.options.checkInFormsPort.listSentLocked(clientId);
    if (await this.options.coachingEndedPort.hasEnded(clientId)) {
      return;
    }

    const lastFormId = lastFormOf(sentForms)?.id ?? null;
    const notice = await this.options.formDueNoticesPort.findFor({
      clientId,
      lastFormId,
    });
    if (notice === null) {
      return;
    }

    const isDue = isReminderDayReached({
      noticedOn: clock.read(notice.noticedAt).day,
      today: clock.read(now).day,
    });
    if (!isDue) {
      return;
    }

    const saving = await this.options.formRemindersPort.save({
      noticeId: notice.id,
      remindedAt: now,
    });
    if (saving === "saved") {
      await this.options.formReminderBellPort.formStillDue({
        clientId,
        lastFormId,
        at: now,
      });
    }
  }
}
