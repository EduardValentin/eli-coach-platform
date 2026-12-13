import { addDays, format, isAfter, max, startOfDay } from 'date-fns';
import type { Exercise } from '../context/TrainingContext';
import { canStartWork, workStartDate } from './coachingSubscription';
import type { Muscle } from './exercises';
import type { ClientJourney } from './journey';
import {
  BLOCK_TYPE_LABELS,
  cardioOn,
  type CardioSegment,
  currentVersion,
  hasExercises,
  scheduledSessions,
  sessionOn,
  weekdayAbbreviation,
  WEEKDAYS,
  type Block,
  type LevelHint,
  type Program,
  type ProgramContent,
  type ProgramVersion,
  type Row,
  type Session,
  type Weekday,
} from './program';
import {
  blockDates,
  blockStanding,
  checkInWeekdayOf,
  dayOneOf,
  firstWithOrigin,
  nextCheckpoint,
  startedBlocks,
  startedStandingOf,
  type PlanUnderWay,
} from './programCalendar';
import { counted } from '../utils/counted';
import { hasHardRounds, isLightCardio } from './programCardio';
import { isOverTarget, longestWeekMinutes, type TimingContext } from './sessionTiming';

export type BlockingCode =
  | 'foundation-not-first'
  | 'starts-with-deload'
  | 'consecutive-deloads'
  | 'deload-not-one-week'
  | 'missing-sessions'
  | 'empty-cardio-day'
  | 'no-blocks'
  | 'start-date-not-reached'
  | 'details-pending'
  | 'started-block-missing'
  | 'started-block-out-of-place'
  | 'ended-block-length-changed'
  | 'block-shorter-than-weeks-run';

export type WarningCode =
  | 'loading-weeks-without-deload'
  | 'strength-for-beginner'
  | 'muscle-under-twice'
  | 'hard-days-in-a-row'
  | 'hiit-before-heavy-legs'
  | 'hiit-over-two'
  | 'superset-same-muscle'
  | 'session-over-target';

export type RuleFinding<Code> = { code: Code; blockId?: string; sessionId?: string; block?: string; detail?: string };

export type RuleContext = {
  publishDay: Date;
  dayOne: Date | null;
  preferredWeekday: Weekday;
  level: LevelHint;
  startDate: Date | null;
  detailsPending: boolean;
  publishedBlocks: readonly Block[] | null;
  exercisesById: ReadonlyMap<string, Exercise>;
};

export type RuleInput = {
  journey: ClientJourney | null;
  program: Program;
  draft: ProgramVersion;
  today: Date;
  exercises: readonly Exercise[];
};

type Exercises = ReadonlyMap<string, Exercise>;
type SessionPlace = { block: Block; session: Session };
type PublishSchedule = { publishDay: Date; dayOne: Date | null; preferredWeekday: Weekday };
type PublishWindow = { from: Date; to: Date };
const MAX_LOADING_WEEKS_WITHOUT_DELOAD: Record<LevelHint, number> = { beginner: 10, intermediate: 6, advanced: 5 };
const MAX_HIIT_SESSIONS = 2;
const COMING_SESSIONS_MIN_DAYS = 14;

const LARGE_MUSCLE_GROUPS: readonly Muscle[][] = [
  ['Chest'],
  ['Upper back', 'Lats'],
  ['Shoulders'],
  ['Glutes'],
  ['Quadriceps'],
  ['Hamstrings'],
];
const LARGE_MUSCLE_GROUP_LABELS = ['Chest', 'Back', 'Shoulders', 'Glutes', 'Quadriceps', 'Hamstrings'];
const HEAVY_LEG_MUSCLES: readonly Muscle[] = ['Glutes', 'Quadriceps', 'Hamstrings'];

const BLOCKING_MESSAGES: Record<BlockingCode, string> = {
  'foundation-not-first': 'Foundation must be the first block',
  'starts-with-deload': 'The plan cannot start with a Deload',
  'consecutive-deloads': 'Two Deloads cannot follow each other',
  'deload-not-one-week': 'A Deload lasts exactly one week',
  'missing-sessions': '{detail} has sessions without exercises before the next check-in form',
  'empty-cardio-day': '{detail} has an empty cardio day before the next check-in form',
  'no-blocks': 'The plan has no blocks',
  'start-date-not-reached': 'Publishing opens on {detail}',
  'details-pending': 'Answer or close the details request first',
  'started-block-missing': '{block} has started and is missing from this draft',
  'started-block-out-of-place': '{block} has started, so it stays block {detail}',
  'ended-block-length-changed': '{block} ended at {detail}. Its length cannot change.',
  'block-shorter-than-weeks-run': '{block} has already run {detail}',
};

const BLOCKING_SECOND_LINES: Partial<Record<BlockingCode, string>> = {
  'empty-cardio-day': 'Build that cardio day, or make it a session or a rest day.',
  'no-blocks': 'Add a block from the overview.',
};

const WARNING_MESSAGES: Record<WarningCode, string> = {
  'loading-weeks-without-deload': 'More than {detail} loading weeks without a Deload',
  'strength-for-beginner': 'Strength for a client whose level is beginner',
  'muscle-under-twice': '{detail} is trained on fewer than 2 days',
  'hard-days-in-a-row': 'Two hard days in a row without rest or easy cardio ({detail})',
  'hiit-before-heavy-legs': 'HIIT the day before {detail}',
  'hiit-over-two': 'More than 2 HIIT sessions a week',
  'superset-same-muscle': '{detail} supersets two exercises on the same muscle',
  'session-over-target': '{detail} runs over the target',
};

function interpolate(template: string, { block, detail }: RuleFinding<string>): string {
  return template.replace('{block}', block ?? '').replace('{detail}', detail ?? '');
}

const PLACE_REFUSAL_CODES: readonly BlockingCode[] = [
  'started-block-missing',
  'started-block-out-of-place',
  'ended-block-length-changed',
  'block-shorter-than-weeks-run',
];

export function isPlaceRefusal(finding: RuleFinding<BlockingCode>): boolean {
  return PLACE_REFUSAL_CODES.includes(finding.code);
}

export function blockingMessage(finding: RuleFinding<BlockingCode>): string {
  return interpolate(BLOCKING_MESSAGES[finding.code], finding);
}

/** A missing block has no row to carry its refusal, so the place alert names it in a line of its own. */
export function missingBlockLine(finding: RuleFinding<BlockingCode>): string {
  return `${finding.block}, block ${finding.detail}, has started and is missing.`;
}

export function blockingSecondLine(finding: RuleFinding<BlockingCode>): string | null {
  return BLOCKING_SECOND_LINES[finding.code] ?? null;
}

export function warningMessage(finding: RuleFinding<WarningCode>): string {
  return interpolate(WARNING_MESSAGES[finding.code], finding);
}

export function ruleContextFor({ journey, program, draft, today, exercises }: RuleInput): RuleContext {
  const subscription = journey?.subscription;
  return {
    publishDay: today,
    dayOne: dayOneOf(journey),
    preferredWeekday: checkInWeekdayOf(journey),
    level: program.level,
    startDate: subscription && !canStartWork(subscription, today) ? workStartDate(subscription) : null,
    detailsPending: journey?.stage === 'needs-details',
    publishedBlocks: currentVersion(program)?.content.plan.blocks ?? null,
    exercisesById: new Map(exercises.map(exercise => [exercise.id, exercise])),
  };
}

function publishWindow({ publishDay, dayOne, preferredWeekday }: PublishSchedule): PublishWindow {
  const nextCheckIn = nextCheckpoint(dayOne ?? publishDay, preferredWeekday, addDays(publishDay, 1));
  return { from: publishDay, to: max([nextCheckIn, addDays(startOfDay(publishDay), COMING_SESSIONS_MIN_DAYS)]) };
}

function isNeededToPublish(blocks: readonly Block[], index: number, schedule: PublishSchedule): boolean {
  const window = publishWindow(schedule);
  const { start, end } = blockDates(blocks, index, schedule.dayOne ?? schedule.publishDay);
  return start <= window.to && end >= startOfDay(window.from);
}

export function sequenceProblems(blocks: readonly Block[]): RuleFinding<BlockingCode>[] {
  const findings: RuleFinding<BlockingCode>[] = [];
  if (blocks[0]?.type === 'deload') findings.push({ code: 'starts-with-deload', blockId: blocks[0].id });
  blocks.forEach((block, index) => {
    if (block.type === 'foundation' && index > 0) findings.push({ code: 'foundation-not-first', blockId: block.id });
    if (block.type !== 'deload') return;
    if (blocks[index - 1]?.type === 'deload') findings.push({ code: 'consecutive-deloads', blockId: block.id });
    if (block.weeks !== 1) findings.push({ code: 'deload-not-one-week', blockId: block.id });
  });
  return findings;
}

function planOf(draftBlocks: readonly Block[], ctx: RuleContext): PlanUnderWay {
  return { draftBlocks, publishedBlocks: ctx.publishedBlocks, dayOne: ctx.dayOne, today: ctx.publishDay };
}

function hasUnfilledSessions(block: Block): boolean {
  return scheduledSessions(block).some(session => !hasExercises(session));
}

function namesNoExercise(segment: CardioSegment): boolean {
  if (segment.kind === 'steady') return segment.exerciseId === '';
  return !segment.items.some(item => item.exerciseId !== '');
}

function hasEmptyCardioDay(block: Block): boolean {
  return WEEKDAYS.some(day => {
    const cardio = cardioOn(block, day);
    return cardio !== undefined && (cardio.segments.length === 0 || cardio.segments.some(namesNoExercise));
  });
}

export function isFilled(block: Block): boolean {
  return !hasUnfilledSessions(block) && !hasEmptyCardioDay(block);
}

function emptyDayProblems(blocks: readonly Block[], ctx: RuleContext): RuleFinding<BlockingCode>[] {
  const plan = planOf(blocks, ctx);
  return blocks.flatMap((block, index) => {
    if (blockStanding(plan, index).status === 'ended' || !isNeededToPublish(blocks, index, ctx)) return [];
    const place = { blockId: block.id, detail: `${BLOCK_TYPE_LABELS[block.type]} block ${index + 1}` };
    return [
      ...(hasUnfilledSessions(block) ? [{ code: 'missing-sessions' as const, ...place }] : []),
      ...(hasEmptyCardioDay(block) ? [{ code: 'empty-cardio-day' as const, ...place }] : []),
    ];
  });
}

export function weeksFloor(plan: PlanUnderWay, block: Block): number | null {
  const standing = startedStandingOf(plan, block);
  return standing?.status === 'current' ? standing.weeksRun : null;
}

export function refusesDeload(plan: PlanUnderWay, block: Block): boolean {
  return (weeksFloor(plan, block) ?? 0) > 1;
}

export function placeRefusals(plan: PlanUnderWay): RuleFinding<BlockingCode>[] {
  const { draftBlocks } = plan;
  const started = startedBlocks(plan);
  const held = started.flatMap(({ block }) => firstWithOrigin(draftBlocks, block.originId) ?? []);
  return started.flatMap(({ block: published, place, standing }) => {
    const block = firstWithOrigin(draftBlocks, published.originId);
    const named = { block: BLOCK_TYPE_LABELS[(block ?? published).type] };
    if (!block) return [{ code: 'started-block-missing' as const, blockId: published.id, ...named, detail: String(place) }];
    const findings: RuleFinding<BlockingCode>[] = [];
    const at = { blockId: block.id, ...named };
    if (draftBlocks.indexOf(block) !== held.indexOf(block)) {
      findings.push({ code: 'started-block-out-of-place', ...at, detail: String(place) });
    }
    if (standing.status === 'ended' && block.weeks !== published.weeks) {
      findings.push({ code: 'ended-block-length-changed', ...at, detail: counted(published.weeks, 'week') });
    }
    if (standing.status === 'current' && block.weeks < standing.weeksRun) {
      findings.push({ code: 'block-shorter-than-weeks-run', ...at, detail: counted(standing.weeksRun, 'week') });
    }
    return findings;
  });
}

function allowsWeeks(type: Block['type'], weeks: number): boolean {
  return type !== 'deload' || weeks === 1;
}

function withStartedLength(block: Block, published: Block, weeks: number): Block {
  if (block.weeks === weeks) return block;
  return allowsWeeks(block.type, weeks) ? { ...block, weeks } : { ...block, weeks, type: published.type };
}

export function restoredBlocks(plan: PlanUnderWay): Block[] {
  const { draftBlocks } = plan;
  const restored = startedBlocks(plan).map(({ block: published, standing }) => {
    const block = firstWithOrigin(draftBlocks, published.originId);
    if (!block) return published;
    const keepsDraftLength = standing.status === 'current' && block.weeks >= standing.weeksRun;
    return withStartedLength(block, published, keepsDraftLength ? block.weeks : published.weeks);
  });
  const placed = new Set(restored.map(block => block.id));
  return [...restored, ...draftBlocks.filter(block => !placed.has(block.id))];
}

export function blockingProblems(content: ProgramContent, ctx: RuleContext): RuleFinding<BlockingCode>[] {
  const { blocks } = content.plan;
  const findings: RuleFinding<BlockingCode>[] = [
    ...(blocks.length === 0 ? [{ code: 'no-blocks' as const }] : []),
    ...sequenceProblems(blocks),
    ...emptyDayProblems(blocks, ctx),
    ...placeRefusals(planOf(blocks, ctx)),
  ];
  if (ctx.startDate && isAfter(startOfDay(ctx.startDate), startOfDay(ctx.publishDay))) {
    findings.push({ code: 'start-date-not-reached', detail: format(ctx.startDate, 'd MMMM') });
  }
  if (ctx.detailsPending) findings.push({ code: 'details-pending' });
  return findings;
}

function primaryMusclesOf(exerciseId: string, exercises: Exercises): readonly Muscle[] {
  return exercises.get(exerciseId)?.primaryMuscles ?? [];
}

function isHeavyLegSession(session: Session, exercisesById: Exercises): boolean {
  return session.rows
    .filter(row => row.slot === 'A')
    .some(row => primaryMusclesOf(row.exerciseId, exercisesById).some(muscle => HEAVY_LEG_MUSCLES.includes(muscle)));
}

function nextDay(day: Weekday): Weekday {
  return WEEKDAYS[(WEEKDAYS.indexOf(day) + 1) % WEEKDAYS.length];
}

function firstBlockPastLoadingLimit(blocks: readonly Block[], limit: number): Block | undefined {
  let loadingWeeks = 0;
  for (const block of blocks) {
    if (block.type === 'deload') loadingWeeks = 0;
    if (block.type === 'hypertrophy' || block.type === 'strength') loadingWeeks += block.weeks;
    if (loadingWeeks > limit) return block;
  }
  return undefined;
}

function planWarnings(blocks: readonly Block[], ctx: RuleContext): RuleFinding<WarningCode>[] {
  const findings: RuleFinding<WarningCode>[] = [];
  const limit = MAX_LOADING_WEEKS_WITHOUT_DELOAD[ctx.level];
  const pastLimit = firstBlockPastLoadingLimit(blocks, limit);
  if (pastLimit) findings.push({ code: 'loading-weeks-without-deload', blockId: pastLimit.id, detail: String(limit) });
  if (ctx.level === 'beginner' && blocks.some(block => block.type === 'strength')) {
    findings.push({ code: 'strength-for-beginner' });
  }
  return findings;
}

function muscleFrequencyWarnings(block: Block, exercises: Exercises): RuleFinding<WarningCode>[] {
  return LARGE_MUSCLE_GROUPS.flatMap((group, index) => {
    const trainingDays = WEEKDAYS.filter(day =>
      sessionOn(block, day)?.rows.some(row =>
        primaryMusclesOf(row.exerciseId, exercises).some(muscle => group.includes(muscle)),
      ),
    ).length;
    if (trainingDays !== 1) return [];
    return [{ code: 'muscle-under-twice' as const, blockId: block.id, detail: LARGE_MUSCLE_GROUP_LABELS[index] }];
  });
}

function isHardDay(block: Block, day: Weekday): boolean {
  const cardio = cardioOn(block, day);
  return sessionOn(block, day) !== undefined || (cardio !== undefined && !isLightCardio(cardio));
}

function scheduleWarnings(block: Block, exercises: Exercises): RuleFinding<WarningCode>[] {
  const findings: RuleFinding<WarningCode>[] = [];
  for (const day of WEEKDAYS) {
    const following = nextDay(day);
    if (isHardDay(block, day) && isHardDay(block, following)) {
      findings.push({
        code: 'hard-days-in-a-row',
        blockId: block.id,
        detail: `${weekdayAbbreviation(day)} and ${weekdayAbbreviation(following)}`,
      });
    }
    const cardio = cardioOn(block, day);
    const legs = sessionOn(block, following);
    if (cardio && hasHardRounds(cardio) && legs && isHeavyLegSession(legs, exercises)) {
      findings.push({ code: 'hiit-before-heavy-legs', blockId: block.id, detail: legs.name });
    }
  }
  if (block.cardioSessions.filter(hasHardRounds).length > MAX_HIIT_SESSIONS) {
    findings.push({ code: 'hiit-over-two', blockId: block.id });
  }
  return findings;
}

function sharesMuscleWithLaterPartner(row: Row, later: readonly Row[], exercises: Exercises): boolean {
  if (row.supersetGroup === undefined) return false;
  const muscles = primaryMusclesOf(row.exerciseId, exercises);
  return later.some(
    other =>
      other.slot === row.slot &&
      other.supersetGroup === row.supersetGroup &&
      primaryMusclesOf(other.exerciseId, exercises).some(muscle => muscles.includes(muscle)),
  );
}

function supersetMuscleWarning({ block, session }: SessionPlace, index: number, exercises: Exercises): RuleFinding<WarningCode>[] {
  if (!sharesMuscleWithLaterPartner(session.rows[index], session.rows.slice(index + 1), exercises)) return [];
  return [{ code: 'superset-same-muscle', blockId: block.id, sessionId: session.id, detail: session.name }];
}

function overTargetWarning(session: Session, timing: TimingContext): RuleFinding<WarningCode>[] {
  if (!isOverTarget(session, timing)) return [];
  return [{ code: 'session-over-target', blockId: timing.block.id, sessionId: session.id, detail: `${session.name}, ${longestWeekMinutes(session, timing)} min` }];
}

function sessionWarnings(block: Block, ctx: RuleContext): RuleFinding<WarningCode>[] {
  const exercises = ctx.exercisesById;
  return block.sessions.flatMap(session => {
    const place = { block, session };
    const rowFindings = session.rows.flatMap((_, index) => supersetMuscleWarning(place, index, exercises));
    return [...rowFindings, ...overTargetWarning(session, { block, level: ctx.level, exercises })];
  });
}

function withoutDuplicates(findings: RuleFinding<WarningCode>[]): RuleFinding<WarningCode>[] {
  const seen = new Set<string>();
  return findings.filter(finding => {
    const key = `${finding.code}|${finding.detail ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function warnings(content: ProgramContent, ctx: RuleContext): RuleFinding<WarningCode>[] {
  const { blocks } = content.plan;
  return withoutDuplicates([
    ...planWarnings(blocks, ctx),
    ...blocks.flatMap(block => [
      ...muscleFrequencyWarnings(block, ctx.exercisesById),
      ...scheduleWarnings(block, ctx.exercisesById),
      ...sessionWarnings(block, ctx),
    ]),
  ]);
}
