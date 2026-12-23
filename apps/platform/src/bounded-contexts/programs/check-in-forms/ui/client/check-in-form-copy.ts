import { formatDayMonth } from "~/shared/design-system/lib";
import { formatCallMoment } from "~/shared/time-format/call-moment";

import type {
  AttachmentRefusal,
  AttachmentsProblem,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";
import {
  canonicalZoneOf,
  type NextSendView,
} from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";

export const CHECK_IN_FORM_COPY = {
  back: "Program",
  title: "Check-in form",
  subtitle: "Tell your coach how your training went.",
  due: { badge: "Due", line: "Your check-in form is due" },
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
  logPages: {
    caption: "Photos of your log pages",
    optional: "(optional)",
    hint: "Your coach sees the weights and reps you actually did.",
    prompt: "Add photos or a PDF",
    limits: "JPEG, PNG, WebP or PDF, up to 10 MB each, 10 files at most",
    full: "10 files added. Remove one to add another.",
    added: "Added",
    waiting: "Waiting to upload",
    uploadProgress: (name: string) => `Upload progress, ${name}`,
    failed: "Upload failed.",
    retry: "Try again",
    refusals: {
      "wrong-kind": "Not a photo or a PDF.",
      "too-large": "Larger than 10 MB.",
      unreadable: "This file cannot be read.",
      "too-many": "A check-in form takes 10 files at most.",
      "already-sent": "This check-in form is already sent.",
      "no-program": "This check-in form is not available.",
      "coaching-ended": "This check-in form is not available.",
    } satisfies Record<AttachmentRefusal, string>,
    notRemoved: "Not removed. Check your connection and try again.",
    gone: "No longer there. Add it again.",
    remove: (name: string) => `Remove ${name}`,
    removeHint: "Remove",
    heldBack: (name: string, more: number) =>
      more === 0
        ? `${name} is not up yet. Wait, try again or remove it.`
        : `${name} and ${more} more are not up yet. Wait, try again or remove them.`,
    stillRemoving: (name: string) =>
      `${name} is still being removed. Wait a moment, then send.`,
    sendProblems: {
      gone: "Some files are no longer there. Add them again or remove them.",
      "too-many": "A check-in form takes 10 files at most.",
      repeated: "A file is listed twice. Remove it and add it again.",
    } satisfies Record<AttachmentsProblem["reason"], string>,
    announce: {
      uploading: (name: string) => `Uploading ${name}.`,
      halfway: (name: string) => `${name} is halfway up.`,
      added: (name: string) => `${name} added.`,
      failed: (name: string) => `${name} was not uploaded.`,
      refused: (name: string) => `${name} was not added.`,
      notRemoved: (name: string) => `${name} was not removed. Try again.`,
    },
    lightbox: {
      close: "Close",
      previous: "Previous",
      next: "Next",
      position: (position: number, count: number) => `${position} of ${count}`,
      description: "Only you and your coach can see your log pages.",
    },
  },
  send: "Send to my coach",
  sending: "Sending…",
  footnote: "A check-in form cannot be changed once it is sent.",
  sendFailed:
    "Your check-in form was not sent. Check your connection and try again.",
  alreadySent: "You already sent your check-in form, so this one was not sent.",
  saving: "Saving…",
  saved: "Saved",
  notSaved: "Not saved yet. We'll keep trying.",
  changesNotSaved:
    "You already sent your check-in form, so these changes are not saved.",
  notAvailable:
    "This check-in form is not available, so these changes are not saved.",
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
  sentForms: {
    entry: "Your forms",
    entryHint: ": sent check-in forms",
    seeLink: "See your sent check-in forms",
    back: "Program",
    title: "Sent check-in forms",
    empty: {
      title: "No check-in forms sent yet",
      description: "Each form you send your coach is kept here.",
    },
  },
  sentForm: {
    back: "Sent check-in forms",
    title: "Check-in form",
    sentOn: (moment: string) => `Sent ${moment}`,
    sections: {
      feelings: "How your week felt",
      training: "Training",
      notes: "Nutrition and notes",
      logPages: "Log pages",
    },
    ratings: {
      overallFeeling: "Overall",
      energy: "Energy",
      sleep: "Sleep",
      nutritionEase: "Nutrition ease",
    },
    outOfFive: "/ 5",
    notAnswered: "Not answered",
    noLogPages: "No log pages attached.",
    fileActions: {
      image: ", opens in the photo viewer",
      pdf: ", downloads the PDF",
    },
    notFound: {
      title: "We couldn't find this check-in form",
      description: "It may not exist, or the link may be wrong.",
      link: "Go to your sent check-in forms",
    },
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
