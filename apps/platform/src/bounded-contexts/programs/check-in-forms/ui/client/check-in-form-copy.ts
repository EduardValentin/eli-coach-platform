import { formatDayMonth } from "~/shared/design-system/lib";
import { formatCallMoment } from "~/shared/time-format/call-moment";

import {
  canonicalZoneOf,
  type NextSendView,
} from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";

export const CHECK_IN_FORM_COPY = {
  back: "Program",
  title: "Check-in form",
  subtitle: "Tell your coach how your training went.",
  overallFeeling: {
    question: "How did you feel overall?",
    ends: { start: "Very low", end: "Great" },
  },
  energy: {
    question: "How was your energy?",
    ends: { start: "Very low", end: "Very high" },
  },
  sleep: {
    question: "How did you sleep?",
    ends: { start: "Very badly", end: "Very well" },
  },
  sessionsDone: {
    question: "Sessions done",
    hint: "The number of training sessions you did since your last check-in form.",
  },
  wentWell: "What went well?",
  wasHard: "What was hard or did not work?",
  pain: { question: "Any pain or discomfort?", yes: "Yes", no: "No" },
  painWhere: "Where do you feel it?",
  painWhen: "When do you feel it?",
  nutritionEase: {
    question: "How easy was the nutrition guidance to follow?",
    ends: { start: "Very hard", end: "Very easy" },
  },
  nutritionComment: "Comment on nutrition",
  anythingElse: "Anything else for your coach?",
  send: "Send to my coach",
  sending: "Sending…",
  footnote: "A check-in form cannot be changed once it is sent.",
  sendFailed:
    "Your check-in form was not sent. Check your connection and try again.",
  alreadySent: "You already sent your check-in form, so this one was not sent.",
  sentTitle: "Your check-in form is sent",
  sentReason: "You sent your check-in form.",
  noForm: {
    title: "No check-in form yet",
    description:
      "You can send your first check-in form once your coach publishes your program.",
  },
  confirmation: {
    title: "Your coach has your check-in form",
    description: "Want to talk it through? Ask for a check-in call.",
    link: "Go to check-in calls",
  },
} as const;

export function nextSendSentence(
  nextSend: NextSendView,
  timeZone: string,
): string {
  return nextSend.kind === "weekly-call"
    ? `You can send the next one after your check-in call on ${formatCallMoment(new Date(nextSend.at), canonicalZoneOf(timeZone))}.`
    : `You can send the next one from ${formatDayMonth(`${nextSend.day}T00:00:00.000Z`, "UTC")}.`;
}
