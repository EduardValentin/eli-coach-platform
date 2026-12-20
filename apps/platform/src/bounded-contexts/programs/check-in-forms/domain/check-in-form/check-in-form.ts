import {
  type CheckInFormAnswers,
  type CheckInFormAnswersSnapshot,
} from "./check-in-form-answers";
import { type FormTurn } from "./form-turn";

export type SentFormMoment = { id: string; sentAt: Date };

export type CheckInFormSnapshot = {
  id: string;
  clientId: string;
  programId: string;
  sendId: string;
  sentAt: Date;
  planWeek: number;
  weeklyCallId: string | null;
  answers: CheckInFormAnswersSnapshot;
};

export class CheckInForm {
  private constructor(private readonly snapshot: CheckInFormSnapshot) {}

  static sent(sending: {
    id: string;
    clientId: string;
    programId: string;
    sendId: string;
    sentAt: Date;
    turn: FormTurn;
    answers: CheckInFormAnswers;
  }): CheckInForm {
    return new CheckInForm({
      id: sending.id,
      clientId: sending.clientId,
      programId: sending.programId,
      sendId: sending.sendId,
      sentAt: sending.sentAt,
      planWeek: sending.turn.planWeek,
      weeklyCallId: sending.turn.weeklyCallId,
      answers: sending.answers.toSnapshot(),
    });
  }

  static reconstitute(snapshot: CheckInFormSnapshot): CheckInForm {
    return new CheckInForm(snapshot);
  }

  isOwnedBy(clientId: string): boolean {
    return this.snapshot.clientId === clientId;
  }

  toSnapshot(): CheckInFormSnapshot {
    return { ...this.snapshot, answers: { ...this.snapshot.answers } };
  }
}
