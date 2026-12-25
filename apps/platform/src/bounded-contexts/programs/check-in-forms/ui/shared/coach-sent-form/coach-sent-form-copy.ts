export const COACH_SENT_FORM_COPY = {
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
} as const;
