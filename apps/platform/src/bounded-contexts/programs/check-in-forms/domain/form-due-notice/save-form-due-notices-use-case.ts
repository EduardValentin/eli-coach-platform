import {
  type CalendarDay,
  type CheckInFormsPort,
  type ClientPublishedProgram,
  type CoachingEndedPort,
  FormTurn,
  type PublishedProgramPort,
  type WeeklyCallsPort,
} from "../check-in-form";
import type { ClockPort } from "../clock-port";

import type { ClientClock, ClientMomentsPort } from "./client-moments-port";
import type { FormDueBellPort } from "./form-due-bell-port";
import { FIRST_NOTICE_HOUR, lastFormOf } from "./form-due-notice";
import type { FormDueNoticeIncidentsPort } from "./form-due-notice-incidents-port";
import type { FormDueNoticesPort } from "./form-due-notices-port";

// The shape of the shared unit of work, which a domain may not import.
type UnitOfWork = <T>(work: () => Promise<T>) => Promise<T>;

type SaveFormDueNoticesUseCaseOptions = {
  publishedProgramPort: Pick<PublishedProgramPort, "listAll">;
  clientMomentsPort: ClientMomentsPort;
  checkInFormsPort: Pick<CheckInFormsPort, "listSentLocked">;
  coachingEndedPort: CoachingEndedPort;
  weeklyCallsPort: WeeklyCallsPort;
  formDueNoticesPort: Pick<FormDueNoticesPort, "save">;
  formDueBellPort: FormDueBellPort;
  formDueNoticeIncidentsPort: Pick<
    FormDueNoticeIncidentsPort,
    "noticeNotSaved"
  >;
  clockPort: ClockPort;
  unitOfWork: UnitOfWork;
};

type DueFormCheck = {
  clientId: string;
  clock: ClientClock;
  now: Date;
  dayOne: CalendarDay;
  today: CalendarDay;
};

/**
 * Saves a notice, with its bell item, for every client whose form is due and
 * has no notice yet. Each client has a unit of work of her own, which holds
 * her sends apart first: a form she is sending is counted before her form is
 * judged due, and a notice is never kept without its bell item.
 */
export class SaveFormDueNoticesUseCase {
  constructor(private readonly options: SaveFormDueNoticesUseCaseOptions) {}

  async execute(): Promise<{ noticesNotSaved: number }> {
    const programs = await this.options.publishedProgramPort.listAll();
    let noticesNotSaved = 0;

    for (const program of programs) {
      try {
        await this.saveNoticeFor(program);
      } catch (cause) {
        noticesNotSaved += 1;
        this.options.formDueNoticeIncidentsPort.noticeNotSaved({
          clientId: program.clientId,
          cause,
        });
      }
    }

    return { noticesNotSaved };
  }

  private async saveNoticeFor(program: ClientPublishedProgram): Promise<void> {
    const { clientId } = program;
    const clock = await this.options.clientMomentsPort.clockOf(clientId);
    if (clock === null) {
      return;
    }

    const now = this.options.clockPort.now();
    const { day: today, hour } = clock.read(now);
    const dayOne = clock.read(program.dayOne).day;
    if (hour < FIRST_NOTICE_HOUR || this.isBeforeFirstDueDay(dayOne, today)) {
      return;
    }

    await this.options.unitOfWork(() =>
      this.saveNoticeIfDue({ clientId, clock, now, dayOne, today }),
    );
  }

  /** No form of hers is due before the one she would owe having sent none. */
  private isBeforeFirstDueDay(
    dayOne: CalendarDay,
    today: CalendarDay,
  ): boolean {
    const turnWithoutCalls = FormTurn.at({
      nextWeeklyCall: null,
      dayOne,
      today,
    });

    return !turnWithoutCalls.isFormDueAmong([]);
  }

  private async saveNoticeIfDue(check: DueFormCheck): Promise<void> {
    const { clientId, clock, now, dayOne, today } = check;
    const sentForms =
      await this.options.checkInFormsPort.listSentLocked(clientId);
    if (await this.options.coachingEndedPort.hasEnded(clientId)) {
      return;
    }

    const nextWeeklyCall = await this.options.weeklyCallsPort.nextAfter({
      clientId,
      after: now,
    });
    const isFormDue = FormTurn.at({
      nextWeeklyCall,
      dayOne,
      today,
    }).isFormDueAmong(
      sentForms.map(({ weeklyCallId, planWeek, sentAt }) => ({
        weeklyCallId,
        planWeek,
        sentOn: clock.read(sentAt).day,
      })),
    );
    if (!isFormDue) {
      return;
    }

    const lastFormId = lastFormOf(sentForms)?.id ?? null;
    const saving = await this.options.formDueNoticesPort.save({
      clientId,
      lastFormId,
      noticedAt: now,
    });
    if (saving === "saved") {
      await this.options.formDueBellPort.formDue({
        clientId,
        lastFormId,
        at: now,
      });
    }
  }
}
