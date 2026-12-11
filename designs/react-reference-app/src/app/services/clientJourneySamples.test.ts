import { describe, expect, it } from 'vitest';
import type { PrototypeMode } from '../context/AppContext';
import {
  isBeforeStage,
  JOURNEY_STAGES,
  type JourneyStage,
} from '../domain/journey';
import { measurementDueLine } from '../domain/measurementSchedule';
import { addMonths, subDays } from 'date-fns';
import {
  cancellationRule,
  deriveStatus,
  needsRefund,
  outstandingRefundCents,
} from '../domain/coachingSubscription';
import {
  seedJourney,
  seedRosterJourneys,
  type JourneySeed,
  type PrototypeMeasurementsDue,
  type PrototypeSeededPhotos,
} from './clientJourneySamples';

const NOW = new Date(2026, 8, 21, 12, 0, 0);

function submittedJourney(prototypeMode: PrototypeMode) {
  return journeyAt('submitted', prototypeMode);
}

function journeyAt(
  stage: JourneyStage,
  prototypeMode: PrototypeMode,
  measurementsDue: PrototypeMeasurementsDue = 'none',
  seededPhotos: PrototypeSeededPhotos = 'none',
) {
  return seedJourney({
    callId: 'ac-seed-measurements',
    identity: {
      firstName: 'Ana',
      lastName: 'Popescu',
      dateOfBirth: '1994-03-14',
      email: 'ana@example.com',
      gender: 'female',
      country: 'RO',
    },
    stage,
    startPath: 'immediate',
    subscriptionStatus: 'active',
    pricing: 'regular',
    bookingNotes: null,
    invitationStanding: 'sent',
    prototypeMode,
    measurementsDue,
    lifeStage: 'none',
    seededPhotos,
    seededAvatar: 'none',
    refund: 'none',
    paymentProblem: false,
    cardOnFile: 'visa',
    daysSincePayment: 'stage',
    paidThroughStanding: 'ahead',
    now: NOW,
  });
}

describe('seeding a submitted client measurements', () => {
  it('seeds only the entry written at submission in MVP mode', () => {
    // act
    const journey = submittedJourney('mvp');

    // assert
    expect(journey.measurements).toHaveLength(1);
    expect(journey.measurements[0]).toMatchObject({
      weightKg: 66.1,
      waistCm: 74,
      hipsCm: 98,
    });
    expect(journey.measurements[0].recordedAt).toEqual(
      journey.onboarding.submittedAt,
    );
  });

  it('seeds the weekly history in post-MVP mode, the submission entry last', () => {
    // act
    const journey = submittedJourney('post-mvp');

    // assert
    expect(journey.measurements.map((entry) => entry.waistCm)).toEqual([
      76.5, 75.5, 74,
    ]);
    expect(journey.measurements.at(-1)?.recordedAt).toEqual(
      journey.onboarding.submittedAt,
    );
  });
});

describe('seeding when her measurements are due', () => {
  it('seeds entries without photos and no photo consent', () => {
    // act
    const journey = submittedJourney('post-mvp');

    // assert
    expect(journey.measurements.map((entry) => entry.photos)).toEqual([
      {},
      {},
      {},
    ]);
    expect(journey.progressPhotosConsentedAt).toBeNull();
  });

  it('keeps her dashboard quiet by default', () => {
    // act
    const journey = journeyAt('program-ready', 'mvp', 'none');

    // assert
    expect(measurementDueLine(journey.measurements, NOW)).toBeNull();
  });

  it('ages her history so the weekly weigh-in is due', () => {
    // act
    const journey = journeyAt('program-ready', 'post-mvp', 'weigh-in');

    // assert
    expect(measurementDueLine(journey.measurements, NOW)).toBe('weigh-in');
  });

  it('ages her history so measurements and photos are due', () => {
    // act
    const journey = journeyAt('program-ready', 'mvp', 'measurements');

    // assert
    expect(measurementDueLine(journey.measurements, NOW)).toBe('measurements');
  });
});

describe('seeding progress photos', () => {
  it('gives the latest entry all three views and leaves the earlier ones bare', () => {
    // act
    const journey = journeyAt('submitted', 'post-mvp', 'none', 'latest');

    // assert
    const [first, second, latest] = journey.measurements;
    expect(first.photos).toEqual({});
    expect(second.photos).toEqual({});
    expect(Object.keys(latest.photos)).toEqual(['front', 'side', 'back']);
    expect(latest.photos.front?.url).toMatch(/^\/media\/.+\.svg$/);
  });

  it('seeds no photos unless asked', () => {
    // act
    const journey = journeyAt('submitted', 'mvp', 'none', 'none');

    // assert
    expect(journey.measurements.map((entry) => entry.photos)).toEqual([{}]);
  });
});

describe('seeding a client profile', () => {
  it('opens her profile from her booking with no coaching facts or preferences before approval', () => {
    // arrange
    const stagesBefore = JOURNEY_STAGES.filter((stage) => isBeforeStage(stage, 'approved'));

    // act
    const journeys = stagesBefore.map((stage) => journeyAt(stage, 'mvp'));

    // assert
    for (const journey of journeys) {
      expect(journey.profile.identity.firstName).toBe('Ana');
      expect(journey.profile.coaching).toBeNull();
      expect(journey.settings).toEqual({ preferredCheckInWeekday: null, preferredChannel: null });
    }
  });

  it('fills her coaching facts and preferences from her answers from approval on', () => {
    // arrange
    const stagesFrom = JOURNEY_STAGES.filter((stage) => !isBeforeStage(stage, 'approved'));

    // act
    const journeys = stagesFrom.map((stage) => journeyAt(stage, 'post-mvp'));

    // assert
    for (const journey of journeys) {
      expect(journey.profile.coaching).toMatchObject({
        heightCm: 165,
        trainingDays: 3,
        sessionMinutes: 60,
        trainingPlace: 'Gym',
        limitations: 'Right shoulder aches on overhead pressing.',
        level: 'beginner',
        primaryGoal: 'Lose fat',
        goalWeightKg: 62,
        activityLevel: 'Mostly sitting',
        cycleMode: 'adapted',
        dietaryRestrictions: 'Lactose, mild',
      });
      expect(journey.settings).toEqual({ preferredCheckInWeekday: 'mon', preferredChannel: 'email' });
    }
  });
});

describe('seeding the roster clients', () => {
  it('replaces the old mock roster with journeys spread over the stages', () => {
    // act
    const journeys = seedRosterJourneys('post-mvp', NOW);

    // assert
    expect(journeys.map((journey) => [journey.callId, journey.profile.identity.firstName, journey.stage])).toEqual([
      ['c2', 'Jessica', 'program-ready'],
      ['c3', 'Emma', 'approved'],
      ['c4', 'Sarah', 'submitted'],
      ['c5', 'Mia', 'invited'],
    ]);
  });
});

function subscriptionSeededWith(overrides: Partial<JourneySeed>) {
  const journey = seedJourney({
    callId: 'ac-seed-subscription',
    identity: {
      firstName: 'Ana',
      lastName: 'Popescu',
      dateOfBirth: '1994-03-14',
      email: 'ana@example.com',
      gender: 'female',
      country: 'RO',
    },
    stage: 'submitted',
    startPath: 'immediate',
    subscriptionStatus: 'active',
    pricing: 'regular',
    bookingNotes: null,
    invitationStanding: 'sent',
    prototypeMode: 'mvp',
    measurementsDue: 'none',
    lifeStage: 'none',
    seededPhotos: 'none',
    seededAvatar: 'none',
    refund: 'none',
    paymentProblem: false,
    cardOnFile: 'visa',
    daysSincePayment: 'stage',
    paidThroughStanding: 'ahead',
    now: NOW,
    ...overrides,
  });

  if (!journey.subscription) throw new Error('expected a subscription');

  return journey.subscription;
}

describe('seeding the subscription', () => {
  it('records the bundle price she paid', () => {
    // act
    const subscription = subscriptionSeededWith({});

    // assert
    expect(subscription.amountPaidCents).toBe(42900);
  });

  it('dates the payment from the days since payment', () => {
    // act
    const subscription = subscriptionSeededWith({ daysSincePayment: '14' });

    // assert
    expect(subscription.purchasedAt).toEqual(subDays(NOW, 14));
    expect(cancellationRule(subscription, NOW)).toBe('no-refund');
  });

  it('reaches the full refund on the waiting path within 14 days', () => {
    // act
    const subscription = subscriptionSeededWith({
      startPath: 'waiting',
      daysSincePayment: '13',
    });

    // assert
    expect(cancellationRule(subscription, NOW)).toBe('full-refund');
  });

  it('seeds a cancellation without a refund with access until the bundle runs out', () => {
    // act
    const subscription = subscriptionSeededWith({
      subscriptionStatus: 'cancelled',
      daysSincePayment: '30',
    });

    // assert
    expect(deriveStatus(subscription, NOW)).toBe('cancelled');
    expect(subscription.periodEndsAt).toEqual(
      new Date(2026, 10, 22, 12, 0, 0),
    );
  });

  it('keeps the end date she was told when a client cancelled before her program is delivered', () => {
    // act
    const subscription = subscriptionSeededWith({
      stage: 'program-ready',
      subscriptionStatus: 'cancelled',
    });

    // assert
    expect(subscription.day1).toBeDefined();
    expect(deriveStatus(subscription, NOW)).toBe('cancelled');
    expect(subscription.periodEndsAt).toEqual(
      addMonths(subscription.purchasedAt, 3),
    );
  });

  it('seeds an Active client whose paid-through has passed with day 1 100 days back', () => {
    // act
    const subscription = subscriptionSeededWith({
      stage: 'program-ready',
      startPath: 'waiting',
      paidThroughStanding: 'passed',
    });

    // assert
    expect(subscription.status).toBe('active');
    expect(subscription.day1).toEqual(subDays(NOW, 100));
    expect(subscription.purchasedAt.getTime()).toBeLessThanOrEqual(
      subscription.day1!.getTime(),
    );
    expect(subscription.periodEndsAt!.getTime()).toBeLessThan(NOW.getTime());
    expect(cancellationRule(subscription, NOW)).toBe('no-refund-ends-now');
  });

  it('seeds an ended subscription with the refund still due', () => {
    // act
    const subscription = subscriptionSeededWith({
      startPath: 'waiting',
      refund: 'due',
    });

    // assert
    expect(deriveStatus(subscription, NOW)).toBe('ended');
    expect(subscription.refund).toMatchObject({
      amountCents: 42900,
      reason: 'full-refund',
      refundedCents: 0,
    });
    expect(needsRefund(subscription)).toBe(true);
  });

  it('seeds a refund on the waiting path, the only one that refunds', () => {
    // act
    const subscription = subscriptionSeededWith({
      startPath: 'immediate',
      refund: 'due',
    });

    // assert
    expect(subscription.startPath).toBe('waiting');
    expect(subscription.refund?.reason).toBe('full-refund');
  });

  it('seeds a partly refunded subscription with the rest still due', () => {
    // act
    const subscription = subscriptionSeededWith({ refund: 'part-refunded' });

    // assert
    expect(subscription.refund?.reason).toBe('full-refund');
    expect(outstandingRefundCents(subscription)).toBe(28600);
  });

  it('seeds a settled refund with its date', () => {
    // act
    const subscription = subscriptionSeededWith({ refund: 'refunded' });

    // assert
    expect(needsRefund(subscription)).toBe(false);
    expect(subscription.refund?.refundedAt).toEqual(NOW);
  });

  it('flags the payment problem', () => {
    // act
    const subscription = subscriptionSeededWith({ paymentProblem: true });

    // assert
    expect(subscription.paymentProblem).toBe(true);
  });
});

describe('seeding the day her program became ready', () => {
  function readyJourney(overrides: Partial<JourneySeed>) {
    return seedJourney({
      callId: 'ac-seed-program-ready',
      identity: {
        firstName: 'Ana',
        lastName: 'Popescu',
        dateOfBirth: '1994-03-14',
        email: 'ana@example.com',
        gender: 'female',
        country: 'RO',
      },
      stage: 'program-ready',
      startPath: 'immediate',
      subscriptionStatus: 'active',
      pricing: 'regular',
      bookingNotes: null,
      invitationStanding: 'sent',
      prototypeMode: 'mvp',
      measurementsDue: 'none',
      lifeStage: 'none',
      seededPhotos: 'none',
      seededAvatar: 'none',
      refund: 'none',
      paymentProblem: false,
      cardOnFile: 'visa',
      daysSincePayment: 'stage',
      paidThroughStanding: 'ahead',
      now: NOW,
      ...overrides,
    });
  }

  it('readies her program the day before by default', () => {
    // act
    const journey = readyJourney({});

    // assert
    expect(journey.programReadyAt).toEqual(subDays(NOW, 1));
  });

  it('readies her program on the day it is seeded when asked', () => {
    // act
    const journey = readyJourney({ programReadyDay: 'today' });

    // assert
    expect(journey.programReadyAt).toEqual(NOW);
  });
});
