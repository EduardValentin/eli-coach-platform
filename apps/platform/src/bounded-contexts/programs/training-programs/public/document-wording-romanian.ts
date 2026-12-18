import type {
  BlockType,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import {
  romanianCounted,
  weekListIn,
  type WeekNames,
} from "~/bounded-contexts/programs/training-programs/public/document-wording-grammar";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

const WEEK_NAMES: WeekNames = {
  one: (week) => `Săptămâna ${week}`,
  many: (weeks) => `Săptămânile ${weeks}`,
};

const CHECK_IN_KEY = "Zi de check-in, o dată la două săptămâni";

const ON_WEEKDAYS: Record<Weekday, string> = {
  mon: "lunea",
  tue: "marțea",
  wed: "miercurea",
  thu: "joia",
  fri: "vinerea",
  sat: "sâmbăta",
  sun: "duminica",
};

const BLOCK_NAMES: Record<BlockType, string> = {
  foundation: "Bază",
  hypertrophy: "Hipertrofie",
  strength: "Forță",
  deload: "Deload",
};

const minutes = romanianCounted({
  one: "minut",
  few: "minute",
  many: "minute",
});

const roundsOf = romanianCounted({ one: "rundă", few: "runde", many: "runde" });

/** Romanian lists end with "și": "B1, B2 și B3". */
function listOf(items: readonly string[]): string {
  if (items.length < 2) return items.join("");

  return `${items.slice(0, -1).join(", ")} și ${items.at(-1)}`;
}

export const ROMANIAN_DOCUMENT_WORDING: DocumentWording = {
  language: "ro",
  title: {
    standard: "Programul tău de antrenament",
    standardFor: (firstName) => `Programul de antrenament pentru ${firstName}`,
    version: (versionNumber) => `Versiunea ${versionNumber}`,
  },
  cover: {
    documentLabel: (clientName) => `Programul pentru ${clientName}`,
    fromCoach: (coachName) => `De la ${coachName}`,
    draft: "ciornă",
    published: (date) => `publicat pe ${date}`,
    noteFrom: (coachName) => `Câteva cuvinte de la ${coachName}`,
    whatChangedLead: "Ce s-a schimbat:",
  },
  glance: {
    heading: "Programul tău, pe scurt",
    backLink: "Înapoi la programul tău, pe scurt",
    blocksLabel: "Blocurile programului",
    blockWeeksLabel: (blockName) => `Săptămânile blocului ${blockName}`,
    weekOfPlan: (week, totalWeeks) => `Săptămâna ${week} din ${totalWeeks}`,
    checkInFormOn: (date) => `check-in ${date}`,
    checkInKey: CHECK_IN_KEY,
    checkInKeyOn: (weekday) => `${CHECK_IN_KEY}, ${ON_WEEKDAYS[weekday]}`,
  },
  readingGuide: {
    heading: "Cum îți citești antrenamentele",
    everySession: "La fiecare antrenament",
    effortTerm: "Efort",
    noWeightTerm: "Fără greutate",
    warmUpSetTerm: "Serie de încălzire",
    warmUpSetText: "Mai ușoară, ca să urci treptat spre greutatea de lucru.",
    warmUpSetLogText: "Notează-o în jurnal, ca pe celelalte.",
  },
  closing: { nutrition: "Nutriție", lifestyle: "Stil de viață" },
  dates: {
    weekdays: {
      mon: "luni",
      tue: "marți",
      wed: "miercuri",
      thu: "joi",
      fri: "vineri",
      sat: "sâmbătă",
      sun: "duminică",
    },
    weekdayAbbreviations: {
      mon: "Lun",
      tue: "Mar",
      wed: "Mie",
      thu: "Joi",
      fri: "Vin",
      sat: "Sâm",
      sun: "Dum",
    },
    months: [
      "ianuarie",
      "februarie",
      "martie",
      "aprilie",
      "mai",
      "iunie",
      "iulie",
      "august",
      "septembrie",
      "octombrie",
      "noiembrie",
      "decembrie",
    ],
    shortMonths: [
      "ian",
      "feb",
      "mar",
      "apr",
      "mai",
      "iun",
      "iul",
      "aug",
      "sep",
      "oct",
      "noi",
      "dec",
    ],
    spokenRange: (first, last) => `${first} până la ${last}`,
  },
  numbers: {
    whole: (value) => String(value).replace(/\B(?=(\d{3})+$)/g, "."),
    decimal: (value) => String(value).replace(".", ","),
  },
  blocks: {
    names: BLOCK_NAMES,
    weekOfBlockLong: ({ blockType, blockWeeks, weekOfBlock }) =>
      blockWeeks === 1
        ? `Blocul ${BLOCK_NAMES[blockType]}`
        : `Blocul ${BLOCK_NAMES[blockType]}, săptămâna ${weekOfBlock} din ${blockWeeks}`,
    weekOfBlockHeading: ({ blockType, blockWeeks, weekOfBlock }) =>
      blockWeeks === 1
        ? `Săptămâna de ${BLOCK_NAMES[blockType]}`
        : `${BLOCK_NAMES[blockType]} · săptămâna ${weekOfBlock} din ${blockWeeks}`,
  },
  weeks: {
    repeatPages: (weeks) =>
      weeks.length === 1
        ? `${weekListIn(WEEK_NAMES, weeks)} are aceleași pagini, cu datele ei.`
        : `${weekListIn(WEEK_NAMES, weeks)} au aceleași pagini, fiecare cu datele ei.`,
    repeatSessions: (weeks) =>
      weeks.length === 1
        ? `${weekListIn(WEEK_NAMES, weeks)} are aceleași antrenamente, cu datele și țintele ei.`
        : `${weekListIn(WEEK_NAMES, weeks)} au aceleași antrenamente, fiecare cu datele și țintele ei.`,
    dailySteps: "Pași zilnici",
    everyDay: "în fiecare zi",
    sessionsToCome: "În curând",
    daysOfTheWeek: "Zilele săptămânii",
    restDay: "Odihnă",
    aboutMinutes: (count) => `aproximativ ${minutes(count)}`,
  },
  checkIn: {
    dayLabel: "Zi de check-in",
    spokenDayLabel: "zi de check-in",
    sendForm: "Trimite formularul.",
    sendFormWithLog: (weeks) =>
      weeks.length === 1
        ? `Trimite formularul și pozele paginilor de jurnal din săptămâna ${weeks[0]}.`
        : `Trimite formularul și pozele paginilor de jurnal din săptămânile ${weeks.join(" și ")}.`,
  },
  counted: {
    reps: romanianCounted({
      one: "repetare",
      few: "repetări",
      many: "repetări",
    }),
    weeks: romanianCounted({
      one: "săptămână",
      few: "săptămâni",
      many: "săptămâni",
    }),
  },
  strengthDay: {
    warmUp: "Încălzire",
    coolDown: "Revenire",
    swapsLead: "Alternative: ",
    heads: { set: "Serie", reps: "Repetări", weight: "Greutate" },
    logFindingWeights: "Jurnalul tău · găsește-ți greutatea",
    logWeightReps: "Jurnalul tău · greutate × repetări",
    tableLabel: (sessionName) => `${sessionName}: serii și jurnalul tău`,
    sameSetsAs: (day) => ({
      before: "Aceleași serii ca ",
      linked: day,
      after: ".",
    }),
    progressionLead: "Cum progresezi.",
    rest: "Pauză",
    lastSet: "Ultima serie",
    sets: "Serii",
    noneYet: "Încă niciuna",
    perSide: "pe parte",
    exerciseRemoved: "Exercițiu eliminat",
  },
  sets: {
    setNumber: (number) => `Seria ${number}`,
    warmUpSetNumber: (number) => `Seria de încălzire ${number}`,
    warmUpMark: "Î",
    warmUp: "încălzire",
    lighter: "mai ușor",
    noRir: "fără",
  },
  superset: {
    line: (labels, rest) => ({
      before: `Alternează ${listOf(labels)}. `,
      rest: `Pauză ${rest}`,
      after: ` după ${labels.at(-1)}.`,
    }),
  },
  cardio: {
    segmentCaption: (number, title) => `Segmentul ${number}, ${title}`,
    kinds: { steady: "Ritm constant", rounds: "Intervale" },
    roundsLine: (rounds, total) => ({
      rounds: roundsOf(rounds),
      total: ` · ${total}`,
      intensity: ", efort ",
    }),
    then: "apoi",
    easy: "ușor",
    restBetweenRounds: "Pauză între runde",
    noExercises: "Încă niciun exercițiu",
    heads: { step: "Pas", time: "Timp", effort: "Efort" },
    intensities: {
      easy: { word: "Ușor", talkTest: "Poți purta o conversație." },
      moderate: { word: "Moderat", talkTest: "Poți vorbi, dar nu poți cânta." },
      hard: {
        word: "Intens",
        talkTest: "Poți spune doar câteva cuvinte o dată.",
      },
    },
  },
  cardioDay: {
    done: "Gata",
    minutesDone: "Minute făcute",
    howDidItFeel: "Cum te-ai simțit?",
  },
};
