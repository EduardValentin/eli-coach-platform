import { randomUUID } from "node:crypto";
import type { VisitorGender } from "~/bounded-contexts/scheduling/public/visitor";
import {
  ONBOARDING_FORMS,
  type OnboardingAnswersByForm,
  type OnboardingFormAnswers,
} from "~/bounded-contexts/clients/client-profile/domain/client-onboarding";
import {
  clientAllergensNamed,
  CoachingFacts,
  type CoachingSeed,
} from "~/bounded-contexts/clients/client-profile/domain/client-profile";
import type pg from "pg";

import { recordSubmittedPhotoConsent } from "./client-profiles";
import {
  daysBefore,
  inTransaction,
  insertInvitedClientRecords,
  insertPaidClientRecords,
  type ClientIdentity,
  type InvitationSeed,
  type PaidClient,
  type PaidClientIdentity,
  type PaidClientSeed,
  type StartChoice,
} from "./paid-clients";
import type { PreferenceReadings } from "./preference-rows";

export type SubmittedClient = PaidClient & { submittedAt: Date };

export type QuestionId = { formId: string; fieldId: string };

export type DetailRequestSeed = {
  questions: readonly QuestionId[];
  note: string;
};

export type ClientState =
  | "invited-pending"
  | "invited-expired"
  | "invited-email-failed"
  | "onboarding"
  | "awaiting-review"
  | "in-review"
  | "needs-details"
  | "approved";

export type ReviewState =
  "awaiting-review" | "in-review" | "needs-details" | "approved";

export type SubmissionProfile = "flagged" | "manual-screening";

export type OnboardingSubmission = {
  identity: ClientIdentity;
  client: PaidClient;
  submittedAt: Date;
};

export type UnmeasuredSubmissionSeed = {
  photoConsent: PhotoConsentAtOnboarding;
  now: Date;
};

export type ProfiledClientSeed = { profile: SubmissionProfile; now: Date };

export type PhotoConsentAtOnboarding = "given" | "not-given";

type FirstMeasurements = {
  weightKg: number;
  waistCm: number;
  hipsCm: number;
  thighCm: number;
  armCm: number;
};

type BookingContact = { phone: string; notes: string };

type SubmissionSeed = {
  clientId: string;
  answers: OnboardingAnswersByForm;
  submittedAt: Date;
  measurements: FirstMeasurements | null;
  progressPhotosConsentedAt: Date | null;
};

type ProfileSeed = {
  identity: Pick<PaidClientIdentity, "gender" | "dateOfBirth">;
  answersFrom: (answers: OnboardingAnswersByForm) => OnboardingAnswersByForm;
  measurements: FirstMeasurements | null;
  bookingContact: BookingContact | null;
};

export type ClientStateSeed = {
  identity: PaidClientIdentity;
  start: StartChoice;
  now: Date;
  dayOne?: Date;
  invitation?: Omit<InvitationSeed, "standing">;
};

export const FIRST_MEASUREMENTS: FirstMeasurements = {
  weightKg: 66.1,
  waistCm: 74,
  hipsCm: 98,
  thighCm: 57,
  armCm: 28,
};

export const BONE_OR_JOINT_PROBLEM_LIST =
  "Right shoulder aches on overhead pressing.";

export const SLEEP_HOURS = "6–7 hours";

export const SAMPLE_DETAIL_REQUEST: DetailRequestSeed = {
  questions: [
    { formId: "nutrition-lifestyle", fieldId: "sleepHours" },
    { formId: "safety-screening", fieldId: "boneOrJointProblemList" },
  ],
  note: "Two quick things before I build your plan — tell me a little more about your sleep and about that shoulder.",
};

export const CHRONIC_CONDITION_LIST = "Hypothyroidism, treated since 2019.";

const SUBMITTED_HEIGHT_CM = 165;

const SUBMITTED_GOAL_WEIGHT_KG = 62;

const SUBMITTED_ALLERGENS = ["Milk", "kiwi"];

export const BOOKING_CONTACT: BookingContact = {
  phone: "+40712345678",
  notes: "Knee surgery in 2021, cleared for training since.",
};

const SUBMISSION_PROFILES: Record<SubmissionProfile, ProfileSeed> = {
  flagged: {
    identity: { gender: "female", dateOfBirth: "1994-03-14" },
    answersFrom: flaggedAnswersFrom,
    measurements: FIRST_MEASUREMENTS,
    bookingContact: BOOKING_CONTACT,
  },
  "manual-screening": {
    identity: { gender: "male", dateOfBirth: "1950-01-01" },
    answersFrom: manualScreeningAnswersFrom,
    measurements: null,
    bookingContact: null,
  },
};

const INVITED_STATES: ReadonlySet<ClientState> = new Set([
  "invited-pending",
  "invited-expired",
  "invited-email-failed",
]);

const LAST_PERIOD_DAYS_AGO = 10;

const INSERT_SUBMISSION = `
  insert into app.client_onboarding_submissions (
    client_id, answers, special_category_consented_at, disclaimer_consented_at,
    progress_photos_consented_at, submitted_at
  )
  values ($1, $2, $3, $3, $4, $3)
`;
const INSERT_FIRST_MEASUREMENTS = `
  insert into app.client_measurements (
    id, client_id, recorded_at, weight_kg, waist_cm, hips_cm, thigh_cm, arm_cm
  )
  values (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7)
`;
const STAMP_SUBMISSION = `
  update app.clients
  set welcome_seen_at = $2, onboarding_submitted_at = $2
  where id = $1
`;
const RECORD_BOOKING_CONTACT = `
  with client as (
    update app.clients set phone = $2 where id = $1
    returning assessment_call_id
  )
  update app.assessment_calls
  set phone = $2, visitor_notes = $3
  where id = (select assessment_call_id from client)
`;
const RECORD_REVIEW_OPENED = `
  insert into app.client_onboarding_reviews (client_id, opened_at)
  values ($1, now())
  on conflict (client_id)
  do update set opened_at = coalesce(
    app.client_onboarding_reviews.opened_at,
    excluded.opened_at
  )
`;
const RECORD_DETAIL_REQUEST = `
  insert into app.client_onboarding_detail_requests (
    id, client_id, question_ids, note, asked_at
  )
  values (gen_random_uuid(), $1, $2, $3, now())
`;
const RECORD_APPROVAL = `
  insert into app.client_onboarding_reviews (client_id, opened_at, approved_at)
  values ($1, now(), now())
  on conflict (client_id)
  do update set
    opened_at = coalesce(app.client_onboarding_reviews.opened_at, now()),
    approved_at = now()
`;
const PROJECT_REVIEW_STAMPS = `
  update app.clients as client
  set
    review_opened_at = review.opened_at,
    answers_approved_at = review.approved_at,
    details_requested_at = latest_request.asked_at,
    details_answered_at = latest_request.answered_at
  from app.client_onboarding_reviews as review
  left join lateral (
    select asked_at, answered_at
    from app.client_onboarding_detail_requests as request
    where request.client_id = review.client_id
    order by asked_at desc
    limit 1
  ) as latest_request on true
  where client.id = review.client_id and client.id = $1
`;
const SEED_COACHING = `
  update app.client_profiles
  set
    height_cm = $2,
    training_days_per_week = $3,
    session_minutes = $4,
    equipment = $5,
    training_place = $6,
    limitations = $7,
    level = $8,
    primary_goal = $9,
    goal_weight_kg = $10,
    activity_level = $11,
    cycle_mode = $12,
    dietary_restrictions = $13,
    allergens = $14,
    allergens_in_own_words = $15,
    coaching_seeded_at = $16,
    updated_at = $16
  where client_id = $1 and coaching_seeded_at is null
`;
const SEED_PREFERENCES = `
  update app.client_settings
  set
    preferred_check_in_weekday = $2,
    preferred_channel = $3,
    updated_at = $4
  where client_id = $1
`;

export async function insertSubmittedClientRecords(
  pool: pg.Pool,
  identity: PaidClientIdentity,
  seed: PaidClientSeed,
): Promise<SubmittedClient> {
  const client = await insertPaidClientRecords(pool, identity, seed);

  return recordOnboardingSubmitted(pool, {
    identity,
    client,
    submittedAt: seed.now,
  });
}

export async function recordOnboardingSubmitted(
  pool: pg.Pool,
  { identity, client, submittedAt }: OnboardingSubmission,
): Promise<SubmittedClient> {
  await recordSubmission(pool, {
    clientId: client.clientId,
    answers: submittedAnswersFor(identity, submittedAt),
    submittedAt,
    measurements: FIRST_MEASUREMENTS,
    progressPhotosConsentedAt: null,
  });
  await recordSubmittedPhotoConsent(pool, client.clientId);

  return { ...client, submittedAt };
}

export async function insertUnmeasuredSubmittedClientRecords(
  pool: pg.Pool,
  identity: PaidClientIdentity,
  { photoConsent, now }: UnmeasuredSubmissionSeed,
): Promise<SubmittedClient> {
  const client = await insertPaidClientRecords(pool, identity, {
    start: "waiting",
    now,
  });
  const submittedAt = now;

  await recordSubmission(pool, {
    clientId: client.clientId,
    answers: submittedAnswersFor(identity, submittedAt),
    submittedAt,
    measurements: null,
    progressPhotosConsentedAt: photoConsent === "given" ? submittedAt : null,
  });
  await recordSubmittedPhotoConsent(pool, client.clientId);

  return { ...client, submittedAt };
}

export async function insertProfiledClientRecords(
  pool: pg.Pool,
  identity: Omit<PaidClientIdentity, "gender" | "dateOfBirth">,
  { profile, now }: ProfiledClientSeed,
): Promise<SubmittedClient> {
  const seed = SUBMISSION_PROFILES[profile];
  const profiled = { ...identity, ...seed.identity };
  const client = await insertPaidClientRecords(pool, profiled, {
    start: "immediate",
    now,
  });
  const submittedAt = now;

  await recordSubmission(pool, {
    clientId: client.clientId,
    answers: seed.answersFrom(submittedAnswersFor(profiled, submittedAt)),
    submittedAt,
    measurements: seed.measurements,
    progressPhotosConsentedAt: null,
  });

  if (seed.bookingContact) {
    await pool.query(RECORD_BOOKING_CONTACT, [
      client.clientId,
      seed.bookingContact.phone,
      seed.bookingContact.notes,
    ]);
  }

  await recordSubmittedPhotoConsent(pool, client.clientId);

  return { ...client, submittedAt };
}

async function recordSubmission(
  pool: pg.Pool,
  submission: SubmissionSeed,
): Promise<void> {
  const { clientId, measurements, submittedAt } = submission;

  await inTransaction(pool, async (connection) => {
    await connection.query(INSERT_SUBMISSION, [
      clientId,
      JSON.stringify(submission.answers),
      submittedAt,
      submission.progressPhotosConsentedAt,
    ]);

    if (measurements) {
      await connection.query(INSERT_FIRST_MEASUREMENTS, [
        clientId,
        submittedAt,
        measurements.weightKg,
        measurements.waistCm,
        measurements.hipsCm,
        measurements.thighCm,
        measurements.armCm,
      ]);
    }

    await connection.query(STAMP_SUBMISSION, [clientId, submittedAt]);
  });
}

function flaggedAnswersFrom(
  answers: OnboardingAnswersByForm,
): OnboardingAnswersByForm {
  return {
    ...answers,
    "safety-screening": {
      ...answers["safety-screening"],
      chronicConditionDiagnosed: "Yes",
      chronicConditionDiagnosedList: CHRONIC_CONDITION_LIST,
    },
    "cycle-context": {
      ...answers["cycle-context"],
      hormonalContraception: "Combined pill",
      lifeStage: ["Pregnant"],
      recurringSymptoms: ["Migraines", "Fatigue"],
    },
  };
}

function manualScreeningAnswersFrom(
  answers: OnboardingAnswersByForm,
): OnboardingAnswersByForm {
  return { ...answers, "safety-screening": {}, measurements: {} };
}

export async function recordReviewOpened(
  pool: pg.Pool,
  clientId: string,
): Promise<void> {
  await inTransaction(pool, async (connection) => {
    await connection.query(RECORD_REVIEW_OPENED, [clientId]);
    await connection.query(PROJECT_REVIEW_STAMPS, [clientId]);
  });
}

export async function recordOpenDetailRequest(
  pool: pg.Pool,
  clientId: string,
  request: DetailRequestSeed,
): Promise<void> {
  requireKnownQuestions(request.questions);

  await inTransaction(pool, async (connection) => {
    await connection.query(RECORD_REVIEW_OPENED, [clientId]);
    await connection.query(RECORD_DETAIL_REQUEST, [
      clientId,
      JSON.stringify(request.questions),
      request.note,
    ]);
    await connection.query(PROJECT_REVIEW_STAMPS, [clientId]);
  });
}

export async function recordAnswersApproved(
  pool: pg.Pool,
  client: Pick<PaidClient, "clientId" | "gender">,
): Promise<void> {
  await inTransaction(pool, async (connection) => {
    await connection.query(RECORD_APPROVAL, [client.clientId]);
    await connection.query(PROJECT_REVIEW_STAMPS, [client.clientId]);
    await recordCoachingSeeded(
      connection,
      client.clientId,
      approvedCoachingFor(client.gender),
    );
  });
}

async function recordCoachingSeeded(
  connection: pg.PoolClient,
  clientId: string,
  seed: CoachingSeed,
): Promise<void> {
  const { coaching, preferences } = seed;
  const seededAt = new Date();

  await connection.query(SEED_COACHING, [
    clientId,
    coaching.heightCm,
    coaching.trainingDays,
    coaching.sessionMinutes,
    JSON.stringify(coaching.equipment),
    coaching.trainingPlace,
    coaching.limitations,
    coaching.level,
    coaching.primaryGoal,
    coaching.goalWeightKg,
    coaching.activityLevel,
    coaching.cycleMode,
    coaching.dietaryRestrictions,
    coaching.allergens?.known ?? null,
    coaching.allergens?.inOwnWords ?? null,
    seededAt,
  ]);
  await connection.query(SEED_PREFERENCES, [
    clientId,
    preferences.preferredCheckInWeekday,
    preferences.preferredChannel,
    seededAt,
  ]);
}

const CLIENT_FIRST_NAME_BY_STATE: Record<ClientState, string> = {
  "invited-pending": "Bianca",
  "invited-expired": "Bianca",
  "invited-email-failed": "Bianca",
  onboarding: "Carla",
  "awaiting-review": "Dana",
  "in-review": "Elena",
  "needs-details": "Flavia",
  approved: "Gina",
};

export function provisionClient(
  pool: pg.Pool,
  state: ClientState,
  seed: {
    email: string;
    scenarioTag: string;
    now: Date;
    invitation?: ClientStateSeed["invitation"];
    authSubjectId?: string;
    start?: StartChoice;
  },
) {
  return insertClientInState(
    pool,
    {
      identity: {
        authSubjectId: seed.authSubjectId ?? `user_e2e_${randomUUID()}`,
        email: seed.email,
        firstName: CLIENT_FIRST_NAME_BY_STATE[state],
        lastName: `Roster ${seed.scenarioTag}`,
        gender: "female",
        dateOfBirth: "1994-03-14",
      },
      start: seed.start ?? "waiting",
      now: seed.now,
      invitation: seed.invitation,
    },
    state,
  );
}

export async function insertClientInState(
  pool: pg.Pool,
  seed: ClientStateSeed,
  state: ClientState,
): Promise<PaidClient> {
  switch (state) {
    case "invited-pending":
      return insertInvited(pool, seed, "pending");
    case "invited-expired":
      return insertInvited(pool, seed, "expired");
    case "invited-email-failed":
      return insertInvited(pool, seed, "email-failed");
    case "onboarding":
      return insertPaidClientRecords(pool, seed.identity, seed);
    default:
      return insertReviewedClientRecords(pool, seed, state);
  }
}

async function insertInvited(
  pool: pg.Pool,
  seed: ClientStateSeed,
  standing: InvitationSeed["standing"],
): Promise<PaidClient> {
  if (!seed.invitation) {
    throw new Error("An invited client needs an invitation seed.");
  }

  return insertInvitedClientRecords(pool, seed.identity, {
    invitation: { ...seed.invitation, standing },
    start: seed.start,
    now: seed.now,
  });
}

export async function insertReviewedClientRecords(
  pool: pg.Pool,
  seed: ClientStateSeed,
  state: ReviewState,
): Promise<SubmittedClient> {
  const client = await insertSubmittedClientRecords(pool, seed.identity, seed);

  switch (state) {
    case "awaiting-review":
      return client;
    case "in-review":
      await recordReviewOpened(pool, client.clientId);
      return client;
    case "needs-details":
      await recordOpenDetailRequest(
        pool,
        client.clientId,
        SAMPLE_DETAIL_REQUEST,
      );
      return client;
    case "approved":
      await recordAnswersApproved(pool, client);
      return client;
  }
}

function lastPeriodStartOf(submittedAt: Date): string {
  return daysBefore(submittedAt, LAST_PERIOD_DAYS_AGO)
    .toISOString()
    .slice(0, 10);
}

function submittedAnswersFor(
  identity: ClientIdentity,
  submittedAt: Date,
): OnboardingAnswersByForm {
  const lastPeriodStart = lastPeriodStartOf(submittedAt);
  const cycleContext: OnboardingFormAnswers =
    identity.gender === "female"
      ? {
          cycleRegularity: "Yes, and it's regular",
          cycleLength: 29,
          lastPeriodStart,
          hormonalContraception: "None",
          lifeStage: ["None of these"],
          perimenopauseOrMenopause: "No",
          gynaecologicalCondition: "No",
          recurringSymptoms: ["Fatigue", "Appetite changes"],
        }
      : {};

  return {
    "goal-availability": {
      weight: FIRST_MEASUREMENTS.weightKg,
      height: SUBMITTED_HEIGHT_CM,
      goalWeight: SUBMITTED_GOAL_WEIGHT_KG,
      primaryGoal: "Lose fat",
      blockers: ["Busy schedule"],
      experienceLevel: "I train regularly, but without a structured plan",
      trainingDaysPerWeek: "3 days",
      minutesPerSession: "45–60 minutes",
      previousPt: "No",
      coachExpectations: "Someone to keep me consistent and honest.",
      lifestyleActivityLevel: "Mostly sitting",
      availableEquipment: ["Full gym", "Dumbbells"],
      trainingPlace: "Gym",
    },
    "safety-screening": {
      heartCondition: "No",
      chestPainOnExertion: "No",
      dizzinessOrFainting: "No",
      chronicConditionDiagnosed: "No",
      chronicConditionMedication: "No",
      boneOrJointProblem: "Yes",
      boneOrJointProblemList: BONE_OR_JOINT_PROBLEM_LIST,
      doctorProhibitedActivity: "No",
      parqDeclaration: true,
    },
    "cycle-context": cycleContext,
    "nutrition-lifestyle": {
      eatingStyle: "No restrictions",
      allergiesOrIntolerances: "Yes",
      allergiesOrIntolerancesList: SUBMITTED_ALLERGENS,
      mealsPerDay: "Three",
      snacksPerDay: "One",
      firstMeal: "7–9am",
      lastMeal: "6–8pm",
      energyDips: "Sometimes",
      energyDipsWhen: ["Afternoon"],
      jobType: "Mostly sitting",
      sleepHours: SLEEP_HOURS,
      eatingOutFrequency: "Bring food from home",
      cookingSetup: "I do",
      cookingTime: "15–30 minutes",
      waterPerDay: "2–5 glasses",
      nutritionGoal: "Stop skipping meals when work gets busy.",
      checkInDay: "Monday",
      checkInChannel: "Email",
    },
    measurements: {
      waist: FIRST_MEASUREMENTS.waistCm,
      hips: FIRST_MEASUREMENTS.hipsCm,
      thigh: FIRST_MEASUREMENTS.thighCm,
      arm: FIRST_MEASUREMENTS.armCm,
    },
  };
}

export const SEEDED_PREFERENCE_READINGS: PreferenceReadings = {
  checkInDay: "Monday",
  channel: "Email",
};

function approvedCoachingFor(gender: VisitorGender): CoachingSeed {
  const coaching = CoachingFacts.seeded({
    heightCm: SUBMITTED_HEIGHT_CM,
    trainingDays: 3,
    sessionMinutes: 60,
    equipment: ["Full gym", "Dumbbells"],
    trainingPlace: "Gym",
    limitations: BONE_OR_JOINT_PROBLEM_LIST,
    level: "beginner",
    primaryGoal: "Lose fat",
    goalWeightKg: SUBMITTED_GOAL_WEIGHT_KG,
    activityLevel: "Mostly sitting",
    cycleMode: gender === "female" ? "adapted" : "general",
    dietaryRestrictions: "None",
    allergens: clientAllergensNamed(SUBMITTED_ALLERGENS),
  });

  return {
    coaching: coaching.toSnapshot(),
    preferences: {
      preferredCheckInWeekday: "monday",
      preferredChannel: "email",
    },
  };
}

function requireKnownQuestions(questions: readonly QuestionId[]): void {
  for (const { formId, fieldId } of questions) {
    const form = ONBOARDING_FORMS.find((candidate) => candidate.id === formId);

    if (!form?.fields.some((field) => field.id === fieldId)) {
      throw new Error(`${formId}/${fieldId} is not an onboarding question.`);
    }
  }
}

export function isInvitedState(state: ClientState): boolean {
  return INVITED_STATES.has(state);
}
