export const SENT_FORM_COPY = {
  questions: {
    sessionsDone: "Sessions done",
    wentWell: "What went well?",
    wasHard: "What was hard or did not work?",
    pain: "Any pain or discomfort?",
    painWhere: "Where do you feel it?",
    painWhen: "When do you feel it?",
    nutritionComment: "Comment on nutrition",
    anythingElse: "Anything else for your coach?",
  },
  pain: { yes: "Yes", no: "No" },
  ratings: {
    overallFeeling: "Overall",
    energy: "Energy",
    sleep: "Sleep",
    nutritionEase: "Nutrition ease",
  },
  outOfFive: "/ 5",
  sections: {
    training: "Training",
    notes: "Nutrition and notes",
    logPages: "Log pages",
  },
  notAnswered: "Not answered",
  noLogPages: "No log pages attached.",
  fileActions: {
    image: ", opens in the photo viewer",
    pdf: ", downloads the PDF",
  },
  viewer: {
    close: "Close",
    previous: "Previous",
    next: "Next",
    position: (position: number, count: number) => `${position} of ${count}`,
  },
} as const;
