import { z } from "zod";

export type RecordingAnswer = "allowed" | "declined";

export const RECORDING_ANSWER_STORAGE_KEY = "evoa.recording-answer";
const MONTHS_AN_ANSWER_LASTS = 6;
const CLOCK_TOLERANCE_MS = 24 * 60 * 60 * 1000;

const storedAnswerSchema = z.object({
  choice: z.enum(["allowed", "declined"]),
  answeredAt: z.iso.datetime(),
});

export function readRecordingAnswer(now: Date): RecordingAnswer | null {
  try {
    const storedValue = localStorage.getItem(RECORDING_ANSWER_STORAGE_KEY);

    if (storedValue === null) {
      return null;
    }

    const answer = validAnswerIn(storedValue, now);

    if (answer === null) {
      localStorage.removeItem(RECORDING_ANSWER_STORAGE_KEY);
    }

    return answer;
  } catch {
    return null;
  }
}

export function storeRecordingAnswer(answer: RecordingAnswer, now: Date): void {
  try {
    localStorage.setItem(
      RECORDING_ANSWER_STORAGE_KEY,
      JSON.stringify({ choice: answer, answeredAt: now.toISOString() }),
    );
  } catch {
    return;
  }
}

function validAnswerIn(storedValue: string, now: Date): RecordingAnswer | null {
  try {
    const stored = storedAnswerSchema.parse(JSON.parse(storedValue));
    const answeredAt = new Date(stored.answeredAt);
    const isFromTheFuture =
      answeredAt.getTime() - now.getTime() > CLOCK_TOLERANCE_MS;

    return isFromTheFuture || now >= expiryOf(answeredAt)
      ? null
      : stored.choice;
  } catch {
    return null;
  }
}

function expiryOf(answeredAt: Date): Date {
  const expiry = new Date(answeredAt);
  expiry.setUTCMonth(expiry.getUTCMonth() + MONTHS_AN_ANSWER_LASTS);

  // A day the target month lacks rolls into the next one.
  if (expiry.getUTCDate() !== answeredAt.getUTCDate()) {
    expiry.setUTCDate(0);
  }

  return expiry;
}
