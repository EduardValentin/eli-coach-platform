import {
  ANA,
  FIRST_PURCHASE,
  type SubscriptionsJourney,
  type Purchase,
  type Visitor,
} from "./subscriptions-journey";
import type { PhotoPart, ProgressPhotoView } from "./measurements-journey";
import type { AccountSession, PlatformRig } from "./platform-rig";
import { clerkServesUser } from "./wire-mock/expectations/clerk-backend-api";

export type OnboardingFormAnswers = Record<string, unknown>;

export type OnboardingAnswers = Record<string, OnboardingFormAnswers>;

export type ClientProfileRow = {
  heightCm: string | null;
  trainingDaysPerWeek: number | null;
  sessionMinutes: number | null;
  equipment: string[] | null;
  trainingPlace: string | null;
  limitations: string | null;
  level: string | null;
  primaryGoal: string | null;
  goalWeightKg: string | null;
  activityLevel: string | null;
  cycleMode: string | null;
  dietaryRestrictions: string | null;
  allergens: string[] | null;
  allergensInOwnWords: string[] | null;
  coachNotes: string | null;
  coachingSeededAt: Date | null;
  progressPhotosConsentedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ClientSettingsRow = {
  weightUnit: string;
  heightUnit: string;
  preferredCheckInWeekday: string | null;
  preferredChannel: string | null;
  updatedAt: Date;
};

export type ReviewStampColumns = {
  reviewOpenedAt: Date | null;
  detailsRequestedAt: Date | null;
  detailsAnsweredAt: Date | null;
  answersApprovedAt: Date | null;
};

export type ReviewStampComparison = {
  recorded: ReviewStampColumns | undefined;
  derivedFromReviewRows: ReviewStampColumns;
};

type ReviewRow = { openedAt: Date; approvedAt: Date | null };

type DetailRequestMoments = { askedAt: Date; answeredAt: Date | null };

export type OnboardingConsentInstants = {
  specialCategoryAt: string | null;
  disclaimerAt: string | null;
  progressPhotosAt: string | null;
};

export type OnboardingSubmission = {
  answers: OnboardingAnswers;
  consents: OnboardingConsentInstants;
};

export type SubmissionPhotos = Partial<Record<ProgressPhotoView, PhotoPart>>;

export const CLIENT_PORTAL = "/client";
export const SUBMISSION_API = "/api/client-onboarding/submission";
export const APPROVALS_API = "/api/client-onboarding/approvals";
export const REGULAR_LAST_PERIOD_START = "2026-09-08";

const CONSENT_GIVEN_AT = new Date("2020-01-01T00:00:00.000Z");

export class ClientOnboardingJourney {
  constructor(
    private readonly rig: PlatformRig,
    private readonly sales: SubscriptionsJourney,
  ) {}

  async admit(
    visitor: Visitor,
    session: AccountSession,
    purchase: Purchase = FIRST_PURCHASE,
  ): Promise<void> {
    await this.sales.payForCall(visitor, purchase);
    await this.bindInvitedClient(session, visitor);
  }

  async bindInvitedClient(
    session: AccountSession,
    visitor: Visitor = ANA,
  ): Promise<void> {
    const [invitation] = await this.rig.suite.postgres.queryRows<{
      id: string;
    }>({
      sql: "select id from app.account_invitations where email = $1",
      values: [visitor.email],
    });

    if (!invitation) {
      throw new Error("The payment invited no one.");
    }

    await this.rig.suite.wireMock.stub(
      clerkServesUser(session.subjectId, { invitationId: invitation.id }),
    );
    const firstRequest = await this.rig.requestAs(session, CLIENT_PORTAL);

    if (firstRequest.status !== 302) {
      throw new Error(
        `Her first signed-in request answered ${firstRequest.status}.`,
      );
    }
  }

  async submit(session: AccountSession): Promise<void> {
    await this.submitWith(session, regularSubmission());
  }

  async submitWith(
    session: AccountSession,
    submission: OnboardingSubmission,
  ): Promise<void> {
    const response = await this.sendSubmission(session, submission);

    if (response.status !== 200) {
      throw new Error(`Her submission answered ${response.status}.`);
    }
  }

  async approve(coach: AccountSession, clientId: string): Promise<void> {
    const response = await this.rig.requestAs(coach, APPROVALS_API, {
      body: JSON.stringify({ clientId }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });

    if (response.status !== 200) {
      throw new Error(`Approving her answers answered ${response.status}.`);
    }
  }

  async sendSubmission(
    session: AccountSession,
    submission: OnboardingSubmission,
    photos: SubmissionPhotos = {},
  ): Promise<Response> {
    return this.rig.requestAs(session, SUBMISSION_API, {
      body: submissionForm(submission, photos),
      method: "POST",
    });
  }

  async profileRowOf(clientId: string): Promise<ClientProfileRow | undefined> {
    const [row] = await this.rig.suite.postgres.queryRows<ClientProfileRow>({
      sql: 'select height_cm as "heightCm", training_days_per_week as "trainingDaysPerWeek", session_minutes as "sessionMinutes", equipment, training_place as "trainingPlace", limitations, level, primary_goal as "primaryGoal", goal_weight_kg as "goalWeightKg", activity_level as "activityLevel", cycle_mode as "cycleMode", dietary_restrictions as "dietaryRestrictions", allergens, allergens_in_own_words as "allergensInOwnWords", coach_notes as "coachNotes", coaching_seeded_at as "coachingSeededAt", progress_photos_consented_at as "progressPhotosConsentedAt", created_at as "createdAt", updated_at as "updatedAt" from app.client_profiles where client_id = $1',
      values: [clientId],
    });

    return row;
  }

  async settingsRowOf(
    clientId: string,
  ): Promise<ClientSettingsRow | undefined> {
    const [row] = await this.rig.suite.postgres.queryRows<ClientSettingsRow>({
      sql: 'select weight_unit as "weightUnit", height_unit as "heightUnit", preferred_check_in_weekday as "preferredCheckInWeekday", preferred_channel as "preferredChannel", updated_at as "updatedAt" from app.client_settings where client_id = $1',
      values: [clientId],
    });

    return row;
  }

  async reviewStampsOf(
    clientId: string,
  ): Promise<ReviewStampColumns | undefined> {
    const [row] = await this.rig.suite.postgres.queryRows<ReviewStampColumns>({
      sql: 'select review_opened_at as "reviewOpenedAt", details_requested_at as "detailsRequestedAt", details_answered_at as "detailsAnsweredAt", answers_approved_at as "answersApprovedAt" from app.clients where id = $1',
      values: [clientId],
    });

    return row;
  }

  async reviewStampComparisonOf(
    clientId: string,
  ): Promise<ReviewStampComparison> {
    const [recorded, [review], [latestRequest]] = await Promise.all([
      this.reviewStampsOf(clientId),
      this.rig.suite.postgres.queryRows<ReviewRow>({
        sql: 'select opened_at as "openedAt", approved_at as "approvedAt" from app.client_onboarding_reviews where client_id = $1',
        values: [clientId],
      }),
      this.rig.suite.postgres.queryRows<DetailRequestMoments>({
        sql: 'select asked_at as "askedAt", answered_at as "answeredAt" from app.client_onboarding_detail_requests where client_id = $1 order by asked_at desc limit 1',
        values: [clientId],
      }),
    ]);

    return {
      recorded,
      derivedFromReviewRows: {
        reviewOpenedAt: review?.openedAt ?? null,
        detailsRequestedAt: latestRequest?.askedAt ?? null,
        detailsAnsweredAt: latestRequest?.answeredAt ?? null,
        answersApprovedAt: review?.approvedAt ?? null,
      },
    };
  }

  async clientIdOf(session: AccountSession): Promise<string> {
    const [client] = await this.rig.suite.postgres.queryRows<{ id: string }>({
      sql: "select id from app.clients where auth_subject_id = $1",
      values: [session.subjectId],
    });

    if (!client) {
      throw new Error("No client row exists for that session.");
    }

    return client.id;
  }
}

export function regularSubmission(): OnboardingSubmission {
  return {
    answers: completeAnswers(REGULAR_LAST_PERIOD_START),
    consents: givenConsents(),
  };
}

/** The regular answers, reporting these allergies. */
export function submissionReportingAllergies(
  allergies: readonly string[],
): OnboardingSubmission {
  const submission = regularSubmission();

  return {
    ...submission,
    answers: {
      ...submission.answers,
      "nutrition-lifestyle": {
        ...submission.answers["nutrition-lifestyle"],
        allergiesOrIntolerances: "Yes",
        allergiesOrIntolerancesList: [...allergies],
      },
    },
  };
}

export function givenConsents(): OnboardingConsentInstants {
  return {
    specialCategoryAt: CONSENT_GIVEN_AT.toISOString(),
    disclaimerAt: CONSENT_GIVEN_AT.toISOString(),
    progressPhotosAt: null,
  };
}

export function completeAnswers(lastPeriodStart: string): OnboardingAnswers {
  return {
    "goal-availability": {
      weight: 66.1,
      height: 165,
      goalWeight: 62,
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
      boneOrJointProblemList: "Right shoulder aches on overhead pressing.",
      doctorProhibitedActivity: "No",
      parqDeclaration: true,
    },
    "cycle-context": {
      cycleRegularity: "Yes, and it's regular",
      cycleLength: 29,
      lastPeriodStart,
      hormonalContraception: "None",
      lifeStage: ["None of these"],
      perimenopauseOrMenopause: "No",
      gynaecologicalCondition: "No",
      recurringSymptoms: ["Fatigue", "Appetite changes"],
    },
    "nutrition-lifestyle": {
      eatingStyle: "No restrictions",
      allergiesOrIntolerances: "Yes",
      allergiesOrIntolerancesList: ["Milk", "kiwi"],
      mealsPerDay: "Three",
      snacksPerDay: "One",
      firstMeal: "7–9am",
      lastMeal: "6–8pm",
      energyDips: "Sometimes",
      energyDipsWhen: ["Afternoon"],
      jobType: "Mostly sitting",
      sleepHours: "6–7 hours",
      eatingOutFrequency: "Bring food from home",
      cookingSetup: "I do",
      cookingTime: "15–30 minutes",
      waterPerDay: "2–5 glasses",
      nutritionGoal: "Stop skipping meals when work gets busy.",
      checkInDay: "Monday",
      checkInChannel: "Email",
    },
    measurements: { waist: 74, hips: 98 },
  };
}

function submissionForm(
  submission: OnboardingSubmission,
  photos: SubmissionPhotos,
): FormData {
  const form = new FormData();
  form.set("submission", JSON.stringify(submission));

  for (const [view, photo] of Object.entries(photos)) {
    form.set(
      view,
      new File([new Uint8Array(photo.bytes)], photo.fileName, {
        type: photo.mimeType,
      }),
    );
  }

  return form;
}
