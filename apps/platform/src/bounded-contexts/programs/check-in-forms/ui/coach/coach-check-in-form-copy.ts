import type { CheckInFormMarks } from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";

function showOlder(count: number): string {
  return `Show ${count} older ${count === 1 ? "form" : "forms"}`;
}

export const COACH_CHECK_IN_FORM_COPY = {
  section: {
    title: "Check-in forms",
    due: "Due",
    dueSince: (day: string) => `since ${day}`,
    firstDueOn: "No check-in form yet. The first is due on",
    awaitingProgram: (possessive: string) =>
      `No check-in form yet. Forms start once ${possessive} program is published.`,
    noneSent: "No check-in forms sent.",
    new: "New",
    painReported: "Pain reported",
    showOlder,
    showOlderIncluding: (count: number, marks: CheckInFormMarks) => {
      const included = [
        ...(marks.isNew ? ["new"] : []),
        ...(marks.reportsPain ? ["pain reported"] : []),
      ];

      return `${showOlder(count)}, including ${included.join(" and ")}`;
    },
    showLatest: (count: number) => `Show latest ${count}`,
  },
  form: {
    title: "Check-in form",
    sentOn: (moment: string) => `Sent ${moment}`,
    painReported: {
      title: "Pain reported",
      where: "Where",
      when: "When",
    },
    feelingsTitle: "How the week felt",
    photosPrivacy: (firstName: string) =>
      `Only you and ${firstName} can see these log pages.`,
    download: (fileName: string) => `Download ${fileName}`,
    notFound: {
      title: "Check-in form not found",
      description: "It may not exist, or the link may be wrong.",
      link: "Go to client",
    },
  },
} as const;
