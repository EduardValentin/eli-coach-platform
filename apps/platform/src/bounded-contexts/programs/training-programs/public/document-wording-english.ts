import {
  BLOCK_TYPE_LABELS,
  WEEKDAY_LABELS,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import {
  countedInEnglish,
  weekListIn,
  type WeekNames,
} from "~/bounded-contexts/programs/training-programs/public/document-wording-grammar";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

const WEEK_NAMES: WeekNames = {
  one: (week) => `Week ${week}`,
  many: (weeks) => `Weeks ${weeks}`,
};

const CHECK_IN_KEY = "Check-in form day, every two weeks";

export const ENGLISH_DOCUMENT_WORDING: DocumentWording = {
  language: "en",
  title: {
    standard: "Your training program",
    standardFor: (firstName) => `${firstName}'s training program`,
    version: (versionNumber) => `Version ${versionNumber}`,
  },
  cover: {
    documentLabel: (clientName) => `${clientName} program`,
    fromCoach: (coachName) => `From Coach ${coachName}`,
    draft: "draft",
    published: (date) => `published ${date}`,
    noteFrom: (coachName) => `A note from ${coachName}`,
    whatChangedLead: "What changed:",
  },
  glance: {
    heading: "Your program at a glance",
    backLink: "Back to your program at a glance",
    blocksLabel: "Plan blocks",
    blockWeeksLabel: (blockName) => `${blockName} weeks`,
    weekOfPlan: (week, totalWeeks) => `Week ${week} of ${totalWeeks}`,
    checkInFormOn: (date) => `check-in form ${date}`,
    checkInKey: CHECK_IN_KEY,
    checkInKeyOn: (weekday) =>
      `${CHECK_IN_KEY}, on ${WEEKDAY_LABELS[weekday]}s`,
  },
  readingGuide: {
    heading: "How to read your sessions",
    everySession: "Every session",
    effortTerm: "Effort",
    noWeightTerm: "No weight listed",
    warmUpSetTerm: "Warm-up set",
    warmUpSetText: "Lighter, to build up to your working weight.",
    warmUpSetLogText: "Log it like the others.",
    progressionTitle: "How to progress",
  },
  closing: { nutrition: "Nutrition", lifestyle: "Lifestyle" },
  dates: {
    weekdays: WEEKDAY_LABELS,
    weekdayAbbreviations: {
      mon: "Mon",
      tue: "Tue",
      wed: "Wed",
      thu: "Thu",
      fri: "Fri",
      sat: "Sat",
      sun: "Sun",
    },
    months: [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ],
    shortMonths: [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ],
    spokenRange: (first, last) => `${first} to ${last}`,
  },
  numbers: {
    whole: (value) => value.toLocaleString("en-US"),
    decimal: (value) => String(value),
  },
  blocks: {
    names: BLOCK_TYPE_LABELS,
    weekOfBlockLong: ({ blockType, blockWeeks, weekOfBlock }) =>
      blockWeeks === 1
        ? `${BLOCK_TYPE_LABELS[blockType]} block`
        : `${BLOCK_TYPE_LABELS[blockType]} block, week ${weekOfBlock} of ${blockWeeks}`,
    weekOfBlockHeading: ({ blockType, blockWeeks, weekOfBlock }) =>
      blockWeeks === 1
        ? `${BLOCK_TYPE_LABELS[blockType]} week`
        : `${BLOCK_TYPE_LABELS[blockType]} · week ${weekOfBlock} of ${blockWeeks}`,
  },
  weeks: {
    repeatPages: (weeks) =>
      weeks.length === 1
        ? `${weekListIn(WEEK_NAMES, weeks)} prints the same pages with its own dates.`
        : `${weekListIn(WEEK_NAMES, weeks)} print the same pages with their own dates.`,
    repeatSessions: (weeks) =>
      weeks.length === 1
        ? `${weekListIn(WEEK_NAMES, weeks)} prints the same sessions with its own dates and targets.`
        : `${weekListIn(WEEK_NAMES, weeks)} print the same sessions with their own dates and targets.`,
    dailySteps: "Daily steps",
    everyDay: "every day",
    sessionsToCome: "Sessions to come",
    daysOfTheWeek: "Days of the week",
    restDay: "Rest",
    aboutMinutes: (minutes) => `about ${minutes} min`,
  },
  checkIn: {
    dayLabel: "Check-in form day",
    spokenDayLabel: "check-in form day",
    sendForm: "Send your form.",
    sendFormWithLog: (weeks) =>
      weeks.length === 1
        ? `Send your form with photos of your log pages from week ${weeks[0]}.`
        : `Send your form with photos of your log pages from weeks ${weeks.join(" and ")}.`,
  },
  counted: {
    reps: (count) => countedInEnglish(count, "rep"),
    weeks: (count) => countedInEnglish(count, "week"),
  },
  strengthDay: {
    warmUp: "Warm-up",
    coolDown: "Cool-down",
    swapsLead: "Swaps: ",
    heads: { set: "Set", reps: "Reps", weight: "Weight" },
    logFindingWeights: "Your log · finding your weights",
    logWeightReps: "Your log · weight × reps",
    tableLabel: (sessionName) => `${sessionName}: sets and your log`,
    sameSetsAs: (day) => ({ before: "Same sets as ", linked: day, after: "." }),
    progressionLead: "How to progress.",
    rest: "Rest",
    lastSet: "Last set",
    sets: "Sets",
    noneYet: "None yet",
    perSide: "per side",
    exerciseRemoved: "Exercise removed",
  },
  sets: {
    setNumber: (number) => `Set ${number}`,
    warmUpSetNumber: (number) => `Warm-up set ${number}`,
    warmUpMark: "W",
    warmUp: "warm-up",
    lighter: "lighter",
    noRir: "none",
  },
  superset: {
    line: (labels, rest) => ({
      before: `Alternate ${labels.join(" and ")}. `,
      rest: `Rest ${rest}`,
      after: ` after ${labels.at(-1)}.`,
    }),
  },
  cardio: {
    segmentCaption: (number, title) => `Segment ${number}, ${title}`,
    kinds: { steady: "Steady", rounds: "Intervals" },
    roundsLine: (rounds, total) => ({
      rounds: countedInEnglish(rounds, "round"),
      total: ` · ${total}`,
      intensity: ", intensity ",
    }),
    then: "then",
    easy: "easy",
    restBetweenRounds: "Rest between rounds",
    noExercises: "No exercises yet",
    heads: { step: "Step", time: "Time", effort: "Effort" },
    intensities: {
      easy: { word: "Easy", talkTest: "You can hold a conversation." },
      moderate: { word: "Moderate", talkTest: "You can talk, but not sing." },
      hard: { word: "Hard", talkTest: "Only a few words at a time." },
    },
  },
  cardioDay: {
    done: "Done",
    minutesDone: "Minutes done",
    howDidItFeel: "How did it feel?",
  },
};
