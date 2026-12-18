import type {
  BlockType,
  CardioIntensity,
  ProgramLanguage,
  SegmentKind,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/domain/program";

/** Every word the document supplies itself, in one language; the coach's texts are not in it. */
export type DocumentWording = {
  language: ProgramLanguage;
  title: {
    standard: string;
    standardFor: (firstName: string) => string;
    version: (versionNumber: number) => string;
  };
  cover: {
    documentLabel: (clientName: string) => string;
    fromCoach: (coachName: string) => string;
    draft: string;
    published: (date: string) => string;
    noteFrom: (coachName: string) => string;
    whatChangedLead: string;
  };
  glance: {
    heading: string;
    backLink: string;
    blocksLabel: string;
    blockWeeksLabel: (blockName: string) => string;
    weekOfPlan: (week: number, totalWeeks: number) => string;
    checkInFormOn: (date: string) => string;
    checkInKey: string;
    checkInKeyOn: (weekday: Weekday) => string;
  };
  readingGuide: {
    heading: string;
    everySession: string;
    effortTerm: string;
    noWeightTerm: string;
    warmUpSetTerm: string;
    warmUpSetText: string;
    warmUpSetLogText: string;
    progressionTitle: string;
  };
  closing: { nutrition: string; lifestyle: string };
  dates: {
    weekdays: Record<Weekday, string>;
    weekdayAbbreviations: Record<Weekday, string>;
    months: readonly string[];
    shortMonths: readonly string[];
    spokenRange: (first: string, last: string) => string;
  };
  numbers: {
    whole: (value: number) => string;
    decimal: (value: number) => string;
  };
  blocks: {
    names: Record<BlockType, string>;
    weekOfBlockLong: (week: BlockWeek) => string;
    weekOfBlockHeading: (week: BlockWeek) => string;
  };
  weeks: {
    repeatPages: (weeks: readonly number[]) => string;
    repeatSessions: (weeks: readonly number[]) => string;
    dailySteps: string;
    everyDay: string;
    sessionsToCome: string;
    daysOfTheWeek: string;
    restDay: string;
    aboutMinutes: (minutes: number) => string;
  };
  checkIn: {
    dayLabel: string;
    spokenDayLabel: string;
    sendForm: string;
    sendFormWithLog: (weeks: readonly number[]) => string;
  };
  counted: {
    reps: (count: number) => string;
    weeks: (count: number) => string;
  };
  strengthDay: {
    warmUp: string;
    coolDown: string;
    swapsLead: string;
    heads: { set: string; reps: string; weight: string };
    logFindingWeights: string;
    logWeightReps: string;
    tableLabel: (sessionName: string) => string;
    /** One sentence whose `linked` part, the day, the page shows as a link. */
    sameSetsAs: (day: string) => {
      before: string;
      linked: string;
      after: string;
    };
    progressionLead: string;
    rest: string;
    lastSet: string;
    sets: string;
    noneYet: string;
    perSide: string;
    exerciseRemoved: string;
  };
  sets: {
    setNumber: (number: number) => string;
    warmUpSetNumber: (number: number) => string;
    warmUpMark: string;
    warmUp: string;
    lighter: string;
    noRir: string;
  };
  superset: {
    /** One sentence whose `rest` part the line sets in bold. */
    line: (
      labels: readonly string[],
      rest: string,
    ) => { before: string; rest: string; after: string };
  };
  cardio: {
    segmentCaption: (number: number, title: string) => string;
    kinds: Record<SegmentKind, string>;
    /** One line: the rounds in bold, the total, then the spoken lead to the intensity its pill names. */
    roundsLine: (
      rounds: number,
      total: string,
    ) => { rounds: string; total: string; intensity: string };
    then: string;
    easy: string;
    restBetweenRounds: string;
    noExercises: string;
    heads: { step: string; time: string; effort: string };
    intensities: Record<CardioIntensity, { word: string; talkTest: string }>;
  };
  cardioDay: { done: string; minutesDone: string; howDidItFeel: string };
};

type BlockWeek = {
  blockType: BlockType;
  blockWeeks: number;
  weekOfBlock: number;
};
