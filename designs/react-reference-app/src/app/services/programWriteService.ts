import { addDays, format, startOfDay } from 'date-fns';
import { BLOCK_TYPE_LABELS, type Block } from '../domain/program';
import { blockDates } from '../domain/programCalendar';
import { placeRefusals, type BlockingCode, type RuleFinding } from '../domain/programRules';

/** `refuses-publish` and `changed-elsewhere` answer only a publish and a discard; every other program write works under them. */
export const PROGRAM_WRITE_OUTCOMES = ['works', 'fails', 'refuses-publish', 'changed-elsewhere'] as const;
export type ProgramWriteOutcome = (typeof PROGRAM_WRITE_OUTCOMES)[number];

export const DRAFT_SAVE_OUTCOMES = ['works', 'fails', 'stale'] as const;
export type DraftSaveOutcome = (typeof DRAFT_SAVE_OUTCOMES)[number];
export type DraftSaveAnswer = 'saved' | 'changed-elsewhere';

export const DRAFT_SAVE_LATENCY_MS = 500;
export const PROGRAM_WRITE_LATENCY_MS = 500;

export type PublishAnswer<Published> =
  | { kind: 'published'; published: Published }
  | { kind: 'refused'; refusals: RuleFinding<BlockingCode>[]; now: Date }
  | { kind: 'changed-elsewhere' };
export type DiscardAnswer = 'discarded' | 'changed-elsewhere';

/** The version the client is training from, for a later draft. */
export type PublishedPlan = { blocks: readonly Block[]; dayOne: Date };
type PublishRequest<Published> = { blocks: readonly Block[]; today: Date; published?: PublishedPlan | null; publish: () => Published };
type RefusedAnswer = Extract<PublishAnswer<unknown>, { kind: 'refused' }>;
const LATER_DAY_WITHOUT_NEXT_BLOCK = 7;

const NO_ANSWER = 'The program server did not answer.';

export function serverLatency(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** What a server reading the draft on a later clock might refuse: one refusal that opens a block, one that does not. */
function refusalsFromServer({ blocks, today }: Pick<PublishRequest<unknown>, 'blocks' | 'today'>): RuleFinding<BlockingCode>[] {
  const opensTomorrow: RuleFinding<BlockingCode> = { code: 'start-date-not-reached', detail: format(addDays(today, 1), 'd MMMM') };
  const [first] = blocks;
  if (!first) return [opensTomorrow];
  return [{ code: 'empty-cardio-day', blockId: first.id, detail: `${BLOCK_TYPE_LABELS[first.type]} block 1` }, opensTomorrow];
}

/** A server whose clock has reached the next published block's first day, or a week on once every block has started. */
function laterDayOf({ blocks, dayOne }: PublishedPlan, today: Date): Date {
  const firstDays = blocks.map((_, index) => blockDates(blocks, index, dayOne).start);
  return firstDays.find(day => day > startOfDay(today)) ?? addDays(today, LATER_DAY_WITHOUT_NEXT_BLOCK);
}

/** A later draft is read on a later day, so the server refuses what has started by then; a first version is read today. */
function refusedAnswer(request: Pick<PublishRequest<unknown>, 'blocks' | 'today' | 'published'>): RefusedAnswer {
  const { blocks, today, published } = request;
  if (!published) return { kind: 'refused', refusals: refusalsFromServer(request), now: today };
  const now = laterDayOf(published, today);
  const place = placeRefusals({ draftBlocks: blocks, publishedBlocks: published.blocks, dayOne: published.dayOne, today: now });
  return { kind: 'refused', refusals: place.length > 0 ? place : refusalsFromServer({ blocks, today: now }), now };
}

export function writeProgramThroughServer<Result>(outcome: ProgramWriteOutcome, write: () => Result): Result {
  if (outcome === 'fails') throw new Error(NO_ANSWER);
  return write();
}

export async function publishThroughServer<Published>(outcome: ProgramWriteOutcome, request: PublishRequest<Published>): Promise<PublishAnswer<Published>> {
  await serverLatency(PROGRAM_WRITE_LATENCY_MS);
  if (outcome === 'fails') throw new Error(NO_ANSWER);
  if (outcome === 'changed-elsewhere') return { kind: 'changed-elsewhere' };
  if (outcome === 'refuses-publish') return refusedAnswer(request);
  return { kind: 'published', published: request.publish() };
}

export async function discardThroughServer(outcome: ProgramWriteOutcome, discard: () => void): Promise<DiscardAnswer> {
  await serverLatency(PROGRAM_WRITE_LATENCY_MS);
  if (outcome === 'fails') throw new Error(NO_ANSWER);
  if (outcome === 'changed-elsewhere') return 'changed-elsewhere';
  discard();
  return 'discarded';
}

export async function saveDraftThroughServer(outcome: DraftSaveOutcome, write: () => void): Promise<DraftSaveAnswer> {
  await serverLatency(DRAFT_SAVE_LATENCY_MS);
  if (outcome === 'fails') throw new Error(NO_ANSWER);
  if (outcome === 'stale') return 'changed-elsewhere';
  write();
  return 'saved';
}
