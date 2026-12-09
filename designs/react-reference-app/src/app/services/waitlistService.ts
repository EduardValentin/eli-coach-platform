export type WaitlistErrorCode = 'INVALID_EMAIL' | 'SERVER_ERROR';

export class WaitlistError extends Error {
  code: WaitlistErrorCode;
  constructor(code: WaitlistErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'WaitlistError';
  }
}

export const WAITLIST_ERROR_MESSAGES: Record<WaitlistErrorCode, string> = {
  INVALID_EMAIL: "That email doesn't look quite right — give it one more look.",
  SERVER_ERROR:
    'Something went wrong on our end. Try again in a moment — or email contact@evoa.fit if it keeps happening.',
};

const MOCK_SERVER_ERROR_TRIGGER = 'servererror';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SIMULATED_LATENCY_MS = 1200;

function throwError(code: WaitlistErrorCode): never {
  throw new WaitlistError(code, WAITLIST_ERROR_MESSAGES[code]);
}

async function validateAfterLatency(trimmed: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, SIMULATED_LATENCY_MS));

  if (trimmed === MOCK_SERVER_ERROR_TRIGGER) {
    throwError('SERVER_ERROR');
  }

  if (!EMAIL_REGEX.test(trimmed)) {
    throwError('INVALID_EMAIL');
  }
}

export async function submitWaitlistEmail(
  email: string,
): Promise<{ success: true }> {
  await validateAfterLatency(email.trim().toLowerCase());

  return { success: true };
}

export type WaitlistConfirmationLinkState =
  | 'fresh'
  | 'confirmed-reserved'
  | 'confirmed-regular'
  | 'invalid'
  | 'opening-fails';

export const WAITLIST_CONFIRMATION_LINK_STATES: readonly WaitlistConfirmationLinkState[] = [
  'fresh',
  'confirmed-reserved',
  'confirmed-regular',
  'invalid',
  'opening-fails',
];

export type WaitlistConfirmationPressOutcome = 'follows-places' | 'link-replaced' | 'fails';

export const WAITLIST_CONFIRMATION_PRESS_OUTCOMES: readonly WaitlistConfirmationPressOutcome[] = [
  'follows-places',
  'link-replaced',
  'fails',
];

export type ResolvedWaitlistConfirmation = 'ready' | 'reserved' | 'regular' | 'invalid';

export type WaitlistConfirmationPress = {
  outcome: 'reserved' | 'regular' | 'invalid';
  tookSpot: boolean;
};

type PressConditions = {
  pressOutcome: WaitlistConfirmationPressOutcome;
  placesRemaining: number | null;
};

const CONFIRMATION_LATENCY_MS = 700;

// The first press on a link decides its outcome for good, as the real
// service does: a second press or a reopened link shows the same answer.
const confirmedOutcomes = new Map<string, 'reserved' | 'regular'>();

async function afterConfirmationLatency(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, CONFIRMATION_LATENCY_MS));
}

export async function resolveWaitlistConfirmation(
  token: string,
  linkState: WaitlistConfirmationLinkState,
): Promise<ResolvedWaitlistConfirmation> {
  await afterConfirmationLatency();

  const confirmed = confirmedOutcomes.get(token);
  if (confirmed) return confirmed;

  if (linkState === 'opening-fails') throwError('SERVER_ERROR');
  if (linkState === 'confirmed-reserved') return 'reserved';
  if (linkState === 'confirmed-regular') return 'regular';
  if (linkState === 'invalid') return 'invalid';

  return 'ready';
}

export async function confirmWaitlistEmail(
  token: string,
  { pressOutcome, placesRemaining }: PressConditions,
): Promise<WaitlistConfirmationPress> {
  await afterConfirmationLatency();

  const confirmed = confirmedOutcomes.get(token);
  if (confirmed) return { outcome: confirmed, tookSpot: false };

  if (pressOutcome === 'fails') throwError('SERVER_ERROR');
  if (pressOutcome === 'link-replaced') return { outcome: 'invalid', tookSpot: false };

  const hasPlace = placesRemaining !== null && placesRemaining > 0;
  const outcome = hasPlace ? 'reserved' : 'regular';
  confirmedOutcomes.set(token, outcome);

  return { outcome, tookSpot: hasPlace };
}

export function newWaitlistConfirmationToken(): string {
  return `wl-${Math.random().toString(36).slice(2, 10)}`;
}

export const WAITLIST_CONFIRMATION_LINK_STATE_LABELS: Record<WaitlistConfirmationLinkState, string> = {
  fresh: 'Fresh',
  'confirmed-reserved': 'Already confirmed, with a spot',
  'confirmed-regular': 'Already confirmed, regular pricing',
  invalid: 'Not valid',
  'opening-fails': 'Fails on opening',
};

export const WAITLIST_CONFIRMATION_PRESS_OUTCOME_LABELS: Record<
  WaitlistConfirmationPressOutcome,
  string
> = {
  'follows-places': 'Follows the places left',
  'link-replaced': 'Link replaced meanwhile',
  fails: 'Fails',
};
