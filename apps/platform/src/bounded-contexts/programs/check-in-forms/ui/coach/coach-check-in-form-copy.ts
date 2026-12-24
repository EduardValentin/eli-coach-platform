export const COACH_CHECK_IN_FORM_COPY = {
  section: {
    title: "Check-in forms",
    due: "Due",
    dueSince: (day: string) => `since ${day}`,
    firstDueOn: "No check-in form yet. The first is due on",
    awaitingProgram: (possessive: string) =>
      `No check-in form yet. Forms start once ${possessive} program is published.`,
    noneSent: "No check-in forms sent.",
    showOlder: (count: number) =>
      `Show ${count} older ${count === 1 ? "form" : "forms"}`,
    showLatest: (count: number) => `Show latest ${count}`,
  },
} as const;
