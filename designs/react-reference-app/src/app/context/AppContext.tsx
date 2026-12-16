import { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { useLocation } from 'react-router';
import type { PrototypeStoreCheckoutOutcome } from '../services/storeAcquisitionService';
import {
  PROTOTYPE_STORE_ORDER_RESEND_OUTCOMES,
  PROTOTYPE_STORE_PAID_CHECKOUT_OUTCOMES,
  type PrototypeStoreOrderResendOutcome,
  type PrototypeStorePaidCheckoutOutcome,
} from '../services/storeOrderService';
import {
  PROTOTYPE_MEETING_LINK_STATES,
  type PrototypeBookingOutcome,
  type PrototypeCallSettingsSaveOutcome,
  type PrototypeCoachListingOutcome,
  type PrototypeMeetingLinkState,
} from '../services/assessmentCallService';
import {
  CHECKIN_SERVICE_OUTCOMES,
  type CheckinServiceOutcome,
} from '../services/checkinService';
import type {
  PrototypeAccountRole,
  PrototypeSignInOutcome,
} from '../services/authService';
import {
  PROTOTYPE_INVITATION_STANDINGS,
  PROTOTYPE_INVITATION_RESEND_OUTCOMES,
  type PrototypeInvitationStanding,
  type PrototypeInvitationLinkState,
  type PrototypeInvitationResendOutcome,
} from '../services/invitationService';
import type {
  PrototypePaymentLinkOutcome,
  PrototypePaymentLinkState,
} from '../services/paymentLinkService';
import {
  ONBOARDING_CONNECTIONS,
  type OnboardingConnection,
} from '../services/onboardingService';
import {
  MEASUREMENT_SAVE_OUTCOMES,
  PHOTO_PROCESSING_OUTCOMES,
  PHOTO_REMOVAL_OUTCOMES,
  type MeasurementSave,
  type PhotoProcessing,
  type PhotoRemoval,
} from '../services/measurementService';
import {
  PROFILE_SAVE_OUTCOMES,
  type ProfileSave,
} from '../services/clientProfileService';
import {
  PROTOTYPE_PROMO_SIGNUPS,
  type PrototypePromoSignups,
} from '../services/promoSignupService';
import { EXERCISE_SEEDS, type ExerciseSeed } from '../services/exerciseSamples';
import { PROGRAM_SEEDS, seedRequiresProgramReady, type ProgramSeed } from '../services/programSamples';
import { FOOD_SEEDS, type FoodSeed } from '../services/foodSamples';
import { FOOD_SAVE_OUTCOMES, type FoodSaveOutcome } from '../services/foodService';
import { RECIPE_SAVE_OUTCOMES, type RecipeSaveOutcome } from '../services/recipeService';
import { PRINT_DIALOG_OUTCOMES, type PrintDialogOutcome } from '../services/printDialogService';
import { PROGRAM_LOAD_OUTCOMES, type ProgramLoadOutcome } from '../services/programLoadService';
import { PROGRAM_SCOPES, type ProgramScope } from '../services/programScope';
import { BUILDER_WEEK_DATES, type BuilderWeekDates } from '../services/builderWeekDates';
import { DRAFT_SAVE_OUTCOMES, PROGRAM_WRITE_OUTCOMES, type DraftSaveOutcome, type ProgramWriteOutcome } from '../services/programWriteService';
import { RECIPE_PHOTO_UPLOAD_OUTCOMES, type RecipePhotoUpload } from '../services/recipePhotoService';
import {
  EXERCISE_VIDEO_UPLOAD_OUTCOMES,
  type ExerciseVideoUpload,
} from '../services/exerciseVideoService';
import {
  RESOURCE_LOAD_OUTCOMES,
  RESOURCE_MARK_OUTCOMES,
  RESOURCE_SEEDS,
  RESOURCE_UPLOAD_OUTCOMES,
  RESOURCE_WRITE_OUTCOMES,
  type ResourceLoad,
  type ResourceMark,
  type ResourceSeed,
  type ResourceUpload,
  type ResourceWrite,
} from '../services/resourceService';
import {
  PROTOTYPE_CARDS_ON_FILE,
  PROTOTYPE_DAYS_SINCE_PAYMENT,
  PROTOTYPE_LIFE_STAGES,
  PROTOTYPE_PAID_THROUGH_STANDINGS,
  PROTOTYPE_PROGRAM_READY_DAYS,
  PROTOTYPE_MEASUREMENTS_DUE,
  PROTOTYPE_REFUNDS,
  PROTOTYPE_SEEDED_AVATARS,
  PROTOTYPE_SEEDED_PHOTOS,
  type PrototypeCardOnFile,
  type PrototypeDaysSincePayment,
  type PrototypeLifeStage,
  type PrototypePaidThroughStanding,
  type PrototypeProgramReadyDay,
  type PrototypeMeasurementsDue,
  type PrototypeRefund,
  type PrototypeSeededAvatar,
  type PrototypeSeededPhotos,
} from '../services/clientJourneySamples';
import {
  PROTOTYPE_CANCEL_OUTCOMES,
  PROTOTYPE_PAYMENT_PORTAL_OUTCOMES,
  PROTOTYPE_START_NOW_OUTCOMES,
  type PrototypeCancelOutcome,
  type PrototypePaymentPortalOutcome,
  type PrototypeStartNowOutcome,
} from '../services/subscriptionService';
import {
  WAITLIST_CONFIRMATION_LINK_STATES,
  WAITLIST_CONFIRMATION_PRESS_OUTCOMES,
  type WaitlistConfirmationLinkState,
  type WaitlistConfirmationPressOutcome,
} from '../services/waitlistService';
import { optionOrDefault } from '../utils/optionOrDefault';
import {
  isBeforeStage,
  JOURNEY_GENDERS,
  type JourneyGender,
  type JourneyStage,
} from '../domain/journey';
import type {
  SubscriptionStartPath,
  SubscriptionStatus,
} from '../domain/coachingSubscription';

export type PrototypeWaitlistAvailability = 'available' | 'closed' | null;

export const PROTOTYPE_REDUCED_PRICING_PLACES_TOTAL = 10;

// Null when the waitlist cannot be read, so the qualitative availability is
// always derived from this one value and can never contradict the counter.
export type PrototypeReducedPricingPlacesRemaining = number | null;

export function waitlistAvailabilityFor(
  placesRemaining: PrototypeReducedPricingPlacesRemaining,
): PrototypeWaitlistAvailability {
  if (placesRemaining === null) {
    return null;
  }

  if (placesRemaining === 0) {
    return 'closed';
  }

  return 'available';
}

const REDUCED_PRICING_PLACES_REMAINING_BY_AVAILABILITY = {
  available: PROTOTYPE_REDUCED_PRICING_PLACES_TOTAL,
  closed: 0,
  unavailable: null,
} as const satisfies Record<string, PrototypeReducedPricingPlacesRemaining>;

export function reducedPricingPlacesRemainingFor(
  availability: PrototypeWaitlistAvailability,
): PrototypeReducedPricingPlacesRemaining {
  return REDUCED_PRICING_PLACES_REMAINING_BY_AVAILABILITY[availability ?? 'unavailable'];
}

// One session covers both "is anyone signed in" and "as whom". The roles are
// the account roles; `anonymous` is the signed-out visitor, so combinations
// like a signed-out client cannot be expressed.
export type PrototypeSession = 'anonymous' | PrototypeAccountRole;

export type PrototypeMode = 'mvp' | 'post-mvp';

export type JourneyAgeBand = 'adult' | 'under-15' | 'over-69';

export const JOURNEY_AGE_BANDS: readonly JourneyAgeBand[] = [
  'adult',
  'under-15',
  'over-69',
];

export function isSignedIn(session: PrototypeSession): boolean {
  return session !== 'anonymous';
}

export type AppState = {
  prototypeMode: PrototypeMode;
  session: PrototypeSession;
  signInOutcome: PrototypeSignInOutcome;
  hasBundle: boolean;
  isWaitlistMode: boolean;
  isComingSoonMode: boolean;
  nutritionBlockCompleted: boolean;
  nutritionPreferenceConflict: boolean;
  waitlistReducedPricingPlacesRemaining: PrototypeReducedPricingPlacesRemaining;
  waitlistConfirmationLink: WaitlistConfirmationLinkState;
  waitlistConfirmationPress: WaitlistConfirmationPressOutcome;
  isStorePaidProductsOffered: boolean;
  isStoreCatalogEmpty: boolean;
  storeCheckoutOutcome: PrototypeStoreCheckoutOutcome;
  storePaidCheckoutOutcome: PrototypeStorePaidCheckoutOutcome;
  storeOrderResendOutcome: PrototypeStoreOrderResendOutcome;
  isDownloadUnavailable: boolean;
  bookingOutcome: PrototypeBookingOutcome;
  bookingSlotsUnavailable: boolean;
  callSettingsSaveOutcome: PrototypeCallSettingsSaveOutcome;
  coachCallsOutcome: PrototypeCoachListingOutcome;
  journeyStage: JourneyStage;
  journeyStartPath: SubscriptionStartPath;
  journeySubscriptionStatus: SubscriptionStatus;
  journeyGender: JourneyGender;
  journeyAgeBand: JourneyAgeBand;
  journeyConnection: OnboardingConnection;
  journeyReducedPricing: boolean;
  journeyInvitation: PrototypeInvitationStanding;
  journeyMeasurementsDue: PrototypeMeasurementsDue;
  journeyLifeStage: PrototypeLifeStage;
  photoProcessing: PhotoProcessing;
  measurementSave: MeasurementSave;
  photoRemoval: PhotoRemoval;
  profileSave: ProfileSave;
  journeySeededPhotos: PrototypeSeededPhotos;
  journeySeededAvatar: PrototypeSeededAvatar;
  journeyRefund: PrototypeRefund;
  journeyPaymentProblem: boolean;
  journeyCardOnFile: PrototypeCardOnFile;
  journeyDaysSincePayment: PrototypeDaysSincePayment;
  journeyPaidThroughStanding: PrototypePaidThroughStanding;
  journeyProgramReadyDay: PrototypeProgramReadyDay;
  cancelOutcome: PrototypeCancelOutcome;
  startNowOutcome: PrototypeStartNowOutcome;
  paymentPortalOutcome: PrototypePaymentPortalOutcome;
  invitationResendOutcome: PrototypeInvitationResendOutcome;
  clientsRoster: PrototypeClientsRoster;
  promoSignups: PrototypePromoSignups;
  paymentLinkOutcome: PrototypePaymentLinkOutcome;
  paymentLinkState: PrototypePaymentLinkState;
  invitationLinkState: PrototypeInvitationLinkState;
  exerciseSeed: ExerciseSeed;
  programSeed: ProgramSeed;
  programWrite: ProgramWriteOutcome;
  draftSave: DraftSaveOutcome;
  builderWeekDates: BuilderWeekDates;
  programScope: ProgramScope;
  programLoad: ProgramLoadOutcome;
  printDialog: PrintDialogOutcome;
  exerciseVideoUpload: ExerciseVideoUpload;
  foodSeed: FoodSeed;
  foodSave: FoodSaveOutcome;
  recipeSave: RecipeSaveOutcome;
  recipePhotoUpload: RecipePhotoUpload;
  resourceSeed: ResourceSeed;
  resourceLoad: ResourceLoad;
  resourceUpload: ResourceUpload;
  resourceMark: ResourceMark;
  resourceWrite: ResourceWrite;
  checkinService: CheckinServiceOutcome;
  meetingLink: PrototypeMeetingLinkState;
};

type DerivedAppState = {
  waitlistAvailability: PrototypeWaitlistAvailability;
};

type AppContextType = {
  appState: AppState & DerivedAppState;
  setAppState: (state: Partial<AppState>) => void;
};

const defaultState: AppState = {
  prototypeMode: 'mvp',
  session: 'anonymous',
  signInOutcome: 'client',
  hasBundle: false,
  isWaitlistMode: false,
  isComingSoonMode: false,
  nutritionBlockCompleted: false,
  nutritionPreferenceConflict: false,
  waitlistReducedPricingPlacesRemaining: PROTOTYPE_REDUCED_PRICING_PLACES_TOTAL,
  waitlistConfirmationLink: 'fresh',
  waitlistConfirmationPress: 'follows-places',
  isStorePaidProductsOffered: true,
  isStoreCatalogEmpty: false,
  storeCheckoutOutcome: 'success',
  storePaidCheckoutOutcome: 'paid-success',
  storeOrderResendOutcome: 'sent',
  isDownloadUnavailable: false,
  bookingOutcome: 'success',
  bookingSlotsUnavailable: false,
  callSettingsSaveOutcome: 'saved',
  coachCallsOutcome: 'ok',
  journeyStage: 'approved',
  journeyStartPath: 'immediate',
  journeySubscriptionStatus: 'active',
  journeyGender: 'female',
  journeyAgeBand: 'adult',
  journeyConnection: 'working',
  journeyReducedPricing: false,
  journeyInvitation: 'sent',
  journeyMeasurementsDue: 'none',
  journeyLifeStage: 'none',
  photoProcessing: 'works',
  measurementSave: 'works',
  photoRemoval: 'works',
  profileSave: 'works',
  journeySeededPhotos: 'none',
  journeySeededAvatar: 'none',
  journeyRefund: 'none',
  journeyPaymentProblem: false,
  journeyCardOnFile: 'visa',
  journeyDaysSincePayment: 'stage',
  journeyPaidThroughStanding: 'ahead',
  journeyProgramReadyDay: 'yesterday',
  cancelOutcome: 'works',
  startNowOutcome: 'works',
  paymentPortalOutcome: 'works',
  invitationResendOutcome: 'sent',
  clientsRoster: 'seeded',
  promoSignups: 'seeded',
  paymentLinkOutcome: 'sent',
  paymentLinkState: 'valid',
  invitationLinkState: 'valid',
  exerciseSeed: 'seeded',
  programSeed: 'none',
  programWrite: 'works',
  draftSave: 'works',
  builderWeekDates: 'from-today',
  programScope: 'full',
  programLoad: 'ready',
  printDialog: 'opens',
  exerciseVideoUpload: 'works',
  foodSeed: 'seeded',
  foodSave: 'ok',
  recipeSave: 'ok',
  recipePhotoUpload: 'works',
  resourceSeed: 'seeded',
  resourceLoad: 'works',
  resourceUpload: 'works',
  resourceMark: 'works',
  resourceWrite: 'works',
  checkinService: 'works',
  meetingLink: 'none',
};

const validSessions = ['anonymous', 'client', 'coach'] as const;
const validSignInOutcomes = ['client', 'coach', 'provisioning-failure'] as const;
const validStoreCheckoutOutcomes = [
  'success',
  'bot-rejected',
  'delivery-failure',
  'rate-limited-cooldown',
  'rate-limited-daily',
  'server-error',
  'unavailable-product',
] as const;
const validBookingOutcomes = [
  'success',
  'slot_unavailable',
  'booking_refused',
  'invalid_email',
  'server_error',
] as const;
const validCoachListingOutcomes = ['ok', 'unavailable'] as const;
export const PROTOTYPE_CLIENTS_ROSTERS = [
  'seeded',
  'empty',
  'unavailable',
] as const;
export type PrototypeClientsRoster = (typeof PROTOTYPE_CLIENTS_ROSTERS)[number];
const validCallSettingsSaveOutcomes = ['saved', 'server_error'] as const;
const validJourneyStages = [
  'held',
  'payment-link-sent',
  'invited',
  'account-created',
  'onboarding',
  'submitted',
  'reviewing',
  'needs-details',
  'approved',
  'program-ready',
  'review-call-scheduled',
] as const;
const validStartPaths = ['immediate', 'waiting'] as const;
const validSubscriptionStatuses = [
  'not-started',
  'active',
  'cancelled',
  'ended',
] as const;
const validPaymentLinkOutcomes = [
  'sent',
  'delivery-failure',
  'unavailable',
] as const;
const validPaymentLinkStates = ['valid', 'expired', 'used', 'invalid'] as const;
const validInvitationLinkStates = [
  'valid',
  'expired',
  'used',
  'unknown',
] as const;

function parseDevParamsFromURL(): AppState {
  const params = new URLSearchParams(window.location.search);
  const state = { ...defaultState };

  if (params.get('scope') === 'post-mvp') {
    state.prototypeMode = 'post-mvp';
  }

  const session = params.get('session');
  if (session && (validSessions as readonly string[]).includes(session)) {
    state.session = session as PrototypeSession;
  }
  const signInOutcome = params.get('signin');
  if (
    signInOutcome &&
    (validSignInOutcomes as readonly string[]).includes(signInOutcome)
  ) {
    state.signInOutcome = signInOutcome as PrototypeSignInOutcome;
  }
  if (params.has('bundle')) state.hasBundle = params.get('bundle') === '1';
  if (params.has('waitlist')) state.isWaitlistMode = params.get('waitlist') === '1';
  if (params.has('comingsoon')) state.isComingSoonMode = params.get('comingsoon') === '1';
  if (state.prototypeMode === 'post-mvp' && params.has('nblock')) {
    state.nutritionBlockCompleted = params.get('nblock') === '1';
  }
  if (state.prototypeMode === 'post-mvp' && params.has('npref')) {
    state.nutritionPreferenceConflict = params.get('npref') === '1';
  }
  state.waitlistReducedPricingPlacesRemaining = parseReducedPricingPlacesRemaining(params);
  state.waitlistConfirmationLink = optionOrDefault(
    WAITLIST_CONFIRMATION_LINK_STATES,
    params.get('confirmlink'),
    defaultState.waitlistConfirmationLink,
  );
  state.waitlistConfirmationPress = optionOrDefault(
    WAITLIST_CONFIRMATION_PRESS_OUTCOMES,
    params.get('confirmpress'),
    defaultState.waitlistConfirmationPress,
  );
  if (params.has('paidproducts')) {
    state.isStorePaidProductsOffered = params.get('paidproducts') !== '0';
  }
  if (params.has('storeempty')) {
    state.isStoreCatalogEmpty = params.get('storeempty') === '1';
  }
  const checkout = params.get('checkout');
  if (
    checkout &&
    (validStoreCheckoutOutcomes as readonly string[]).includes(checkout)
  ) {
    state.storeCheckoutOutcome = checkout as PrototypeStoreCheckoutOutcome;
  }
  state.storePaidCheckoutOutcome = optionOrDefault(
    PROTOTYPE_STORE_PAID_CHECKOUT_OUTCOMES,
    params.get('paidcheckout'),
    defaultState.storePaidCheckoutOutcome,
  );
  state.storeOrderResendOutcome = optionOrDefault(
    PROTOTYPE_STORE_ORDER_RESEND_OUTCOMES,
    params.get('orderresend'),
    defaultState.storeOrderResendOutcome,
  );
  if (params.has('download')) {
    state.isDownloadUnavailable = params.get('download') === 'unavailable';
  }
  const booking = params.get('booking');
  if (booking && (validBookingOutcomes as readonly string[]).includes(booking)) {
    state.bookingOutcome = booking as PrototypeBookingOutcome;
  }
  if (params.has('bookingslots')) {
    state.bookingSlotsUnavailable = params.get('bookingslots') === 'unavailable';
  }
  const coachCalls = params.get('coachcalls');
  if (
    coachCalls &&
    (validCoachListingOutcomes as readonly string[]).includes(coachCalls)
  ) {
    state.coachCallsOutcome = coachCalls as PrototypeCoachListingOutcome;
  }

  const settingsSave = params.get('callsettingssave');
  if (
    settingsSave &&
    (validCallSettingsSaveOutcomes as readonly string[]).includes(settingsSave)
  ) {
    state.callSettingsSaveOutcome = settingsSave as PrototypeCallSettingsSaveOutcome;
  }

  const journeyStageParam = params.get('jstage');
  const journeyStage =
    journeyStageParam === 'paid' ? 'invited' : journeyStageParam;
  const isPostMvpJourneyStage =
    journeyStage === 'review-call-scheduled';
  if (
    journeyStage &&
    (validJourneyStages as readonly string[]).includes(journeyStage) &&
    (state.prototypeMode === 'post-mvp' || !isPostMvpJourneyStage)
  ) {
    state.journeyStage = journeyStage as JourneyStage;
  }
  const startPath = params.get('jstart');
  if (startPath && (validStartPaths as readonly string[]).includes(startPath)) {
    state.journeyStartPath = startPath as SubscriptionStartPath;
  }
  const subscriptionStatus = params.get('jsub');
  if (
    subscriptionStatus &&
    (validSubscriptionStatuses as readonly string[]).includes(subscriptionStatus)
  ) {
    state.journeySubscriptionStatus = subscriptionStatus as SubscriptionStatus;
  }
  const journeyGender = params.get('jgender');
  if (
    journeyGender &&
    (JOURNEY_GENDERS as readonly string[]).includes(journeyGender)
  ) {
    state.journeyGender = journeyGender as JourneyGender;
  }
  const journeyAgeBand = params.get('jage');
  if (
    journeyAgeBand &&
    (JOURNEY_AGE_BANDS as readonly string[]).includes(journeyAgeBand)
  ) {
    state.journeyAgeBand = journeyAgeBand as JourneyAgeBand;
  }
  const journeyConnection = params.get('jconn');
  if (
    journeyConnection &&
    (ONBOARDING_CONNECTIONS as readonly string[]).includes(journeyConnection)
  ) {
    state.journeyConnection = journeyConnection as OnboardingConnection;
  }
  if (params.has('jreduced')) {
    state.journeyReducedPricing = params.get('jreduced') === '1';
  }
  const journeyInvitation = params.get('jinv');
  if (
    journeyInvitation &&
    (PROTOTYPE_INVITATION_STANDINGS as readonly string[]).includes(journeyInvitation)
  ) {
    state.journeyInvitation = journeyInvitation as PrototypeInvitationStanding;
  }
  state.journeyMeasurementsDue = optionOrDefault(
    PROTOTYPE_MEASUREMENTS_DUE,
    params.get('jdue'),
    defaultState.journeyMeasurementsDue,
  );
  state.journeyLifeStage = optionOrDefault(
    PROTOTYPE_LIFE_STAGES,
    params.get('jlife'),
    defaultState.journeyLifeStage,
  );
  state.photoProcessing = optionOrDefault(
    PHOTO_PROCESSING_OUTCOMES,
    params.get('jphoto'),
    defaultState.photoProcessing,
  );
  state.measurementSave = optionOrDefault(
    MEASUREMENT_SAVE_OUTCOMES,
    params.get('jsave'),
    defaultState.measurementSave,
  );
  state.photoRemoval = optionOrDefault(
    PHOTO_REMOVAL_OUTCOMES,
    params.get('jremove'),
    defaultState.photoRemoval,
  );
  state.profileSave = optionOrDefault(
    PROFILE_SAVE_OUTCOMES,
    params.get('jprofile'),
    defaultState.profileSave,
  );
  state.journeySeededPhotos = optionOrDefault(
    PROTOTYPE_SEEDED_PHOTOS,
    params.get('jphotos'),
    defaultState.journeySeededPhotos,
  );
  state.journeySeededAvatar = optionOrDefault(
    PROTOTYPE_SEEDED_AVATARS,
    params.get('javatar'),
    defaultState.journeySeededAvatar,
  );
  state.journeyRefund = optionOrDefault(
    PROTOTYPE_REFUNDS,
    params.get('jrefund'),
    defaultState.journeyRefund,
  );
  if (state.journeyRefund !== 'none') {
    state.journeySubscriptionStatus = 'ended';
    state.journeyStartPath = 'waiting';
  }
  if (params.has('jpayproblem')) {
    state.journeyPaymentProblem = params.get('jpayproblem') === '1';
  }
  state.journeyCardOnFile = optionOrDefault(
    PROTOTYPE_CARDS_ON_FILE,
    params.get('jcard'),
    defaultState.journeyCardOnFile,
  );
  state.journeyDaysSincePayment = optionOrDefault(
    PROTOTYPE_DAYS_SINCE_PAYMENT,
    params.get('jpaid'),
    defaultState.journeyDaysSincePayment,
  );
  state.journeyPaidThroughStanding = optionOrDefault(
    PROTOTYPE_PAID_THROUGH_STANDINGS,
    params.get('jpaidthrough'),
    defaultState.journeyPaidThroughStanding,
  );
  state.journeyProgramReadyDay = optionOrDefault(
    PROTOTYPE_PROGRAM_READY_DAYS,
    params.get('jready'),
    defaultState.journeyProgramReadyDay,
  );
  state.cancelOutcome = optionOrDefault(
    PROTOTYPE_CANCEL_OUTCOMES,
    params.get('jcancel'),
    defaultState.cancelOutcome,
  );
  state.startNowOutcome = optionOrDefault(
    PROTOTYPE_START_NOW_OUTCOMES,
    params.get('jstartnow'),
    defaultState.startNowOutcome,
  );
  state.paymentPortalOutcome = optionOrDefault(
    PROTOTYPE_PAYMENT_PORTAL_OUTCOMES,
    params.get('jpayportal'),
    defaultState.paymentPortalOutcome,
  );
  const invitationResendOutcome = params.get('jresend');
  if (
    invitationResendOutcome &&
    (PROTOTYPE_INVITATION_RESEND_OUTCOMES as readonly string[]).includes(
      invitationResendOutcome,
    )
  ) {
    state.invitationResendOutcome =
      invitationResendOutcome as PrototypeInvitationResendOutcome;
  }
  const clientsRoster = params.get('jroster');
  if (
    clientsRoster &&
    (PROTOTYPE_CLIENTS_ROSTERS as readonly string[]).includes(clientsRoster)
  ) {
    state.clientsRoster = clientsRoster as PrototypeClientsRoster;
  }
  const promoSignups = params.get('promos');
  if (
    promoSignups &&
    (PROTOTYPE_PROMO_SIGNUPS as readonly string[]).includes(promoSignups)
  ) {
    state.promoSignups = promoSignups as PrototypePromoSignups;
  }
  const paymentLink = params.get('paylink');
  if (
    paymentLink &&
    (validPaymentLinkOutcomes as readonly string[]).includes(paymentLink)
  ) {
    state.paymentLinkOutcome = paymentLink as PrototypePaymentLinkOutcome;
  }
  const paymentLinkState = params.get('paylinkstate');
  if (
    paymentLinkState &&
    (validPaymentLinkStates as readonly string[]).includes(paymentLinkState)
  ) {
    state.paymentLinkState = paymentLinkState as PrototypePaymentLinkState;
  }
  const invitationLinkState = params.get('invitationstate');
  if (
    invitationLinkState &&
    (validInvitationLinkStates as readonly string[]).includes(invitationLinkState)
  ) {
    state.invitationLinkState =
      invitationLinkState as PrototypeInvitationLinkState;
  }
  state.exerciseSeed = optionOrDefault(
    EXERCISE_SEEDS,
    params.get('exseed'),
    defaultState.exerciseSeed,
  );
  state.programSeed = optionOrDefault(
    PROGRAM_SEEDS,
    params.get('pseed'),
    defaultState.programSeed,
  );
  state.programWrite = optionOrDefault(
    PROGRAM_WRITE_OUTCOMES,
    params.get('pwrite'),
    defaultState.programWrite,
  );
  state.draftSave = optionOrDefault(
    DRAFT_SAVE_OUTCOMES,
    params.get('pdraft'),
    defaultState.draftSave,
  );
  state.builderWeekDates = optionOrDefault(
    BUILDER_WEEK_DATES,
    params.get('pweekdates'),
    defaultState.builderWeekDates,
  );
  state.programScope = optionOrDefault(
    PROGRAM_SCOPES,
    params.get('pscope'),
    defaultState.programScope,
  );
  state.programLoad = optionOrDefault(
    PROGRAM_LOAD_OUTCOMES,
    params.get('pload'),
    defaultState.programLoad,
  );
  state.printDialog = optionOrDefault(
    PRINT_DIALOG_OUTCOMES,
    params.get('pprint'),
    defaultState.printDialog,
  );
  if (
    seedRequiresProgramReady(state.programSeed) &&
    isBeforeStage(state.journeyStage, 'program-ready')
  ) {
    state.journeyStage = 'program-ready';
  }
  state.exerciseVideoUpload = optionOrDefault(
    EXERCISE_VIDEO_UPLOAD_OUTCOMES,
    params.get('exupload'),
    defaultState.exerciseVideoUpload,
  );
  state.foodSeed = optionOrDefault(
    FOOD_SEEDS,
    params.get('nutseed'),
    defaultState.foodSeed,
  );
  state.foodSave = optionOrDefault(
    FOOD_SAVE_OUTCOMES,
    params.get('fsave'),
    defaultState.foodSave,
  );
  state.recipeSave = optionOrDefault(
    RECIPE_SAVE_OUTCOMES,
    params.get('rsave'),
    defaultState.recipeSave,
  );
  state.recipePhotoUpload = optionOrDefault(
    RECIPE_PHOTO_UPLOAD_OUTCOMES,
    params.get('rphoto'),
    defaultState.recipePhotoUpload,
  );
  state.resourceSeed = optionOrDefault(
    RESOURCE_SEEDS,
    params.get('rseed'),
    defaultState.resourceSeed,
  );
  state.resourceLoad = optionOrDefault(
    RESOURCE_LOAD_OUTCOMES,
    params.get('rload'),
    defaultState.resourceLoad,
  );
  state.resourceUpload = optionOrDefault(
    RESOURCE_UPLOAD_OUTCOMES,
    params.get('rupload'),
    defaultState.resourceUpload,
  );
  state.resourceMark = optionOrDefault(
    RESOURCE_MARK_OUTCOMES,
    params.get('rmark'),
    defaultState.resourceMark,
  );
  state.resourceWrite = optionOrDefault(
    RESOURCE_WRITE_OUTCOMES,
    params.get('rwrite'),
    defaultState.resourceWrite,
  );
  state.checkinService = optionOrDefault(
    CHECKIN_SERVICE_OUTCOMES,
    params.get('ckservice'),
    defaultState.checkinService,
  );
  state.meetingLink = optionOrDefault(
    PROTOTYPE_MEETING_LINK_STATES,
    params.get('meetlink'),
    defaultState.meetingLink,
  );

  return state;
}

function parseReducedPricingPlacesRemaining(
  params: URLSearchParams,
): PrototypeReducedPricingPlacesRemaining {
  const places = params.get('places');
  if (
    places !== null &&
    /^\d+$/.test(places) &&
    Number(places) <= PROTOTYPE_REDUCED_PRICING_PLACES_TOTAL
  ) {
    return Number(places);
  }

  const availability = params.get('availability');
  if (availability !== null && Object.hasOwn(REDUCED_PRICING_PLACES_REMAINING_BY_AVAILABILITY, availability)) {
    return REDUCED_PRICING_PLACES_REMAINING_BY_AVAILABILITY[
      availability as keyof typeof REDUCED_PRICING_PLACES_REMAINING_BY_AVAILABILITY
    ];
  }

  return defaultState.waitlistReducedPricingPlacesRemaining;
}

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setFullState] = useState<AppState>(() => parseDevParamsFromURL());
  const appState = useMemo(
    () => ({
      ...settings,
      waitlistAvailability: waitlistAvailabilityFor(settings.waitlistReducedPricingPlacesRemaining),
    }),
    [settings],
  );
  const location = useLocation();

  const setAppState = (state: Partial<AppState>) => {
    setFullState(prev => ({ ...prev, ...state }));
  };

  useEffect(() => {
    const url = new URL(window.location.href);

    url.searchParams.delete('scope');
    url.searchParams.delete('session');
    url.searchParams.delete('signin');
    url.searchParams.delete('bundle');
    url.searchParams.delete('waitlist');
    url.searchParams.delete('comingsoon');
    url.searchParams.delete('nblock');
    url.searchParams.delete('npref');
    url.searchParams.delete('availability');
    url.searchParams.delete('places');
    url.searchParams.delete('confirmlink');
    url.searchParams.delete('confirmpress');
    url.searchParams.delete('paidproducts');
    url.searchParams.delete('storeempty');
    url.searchParams.delete('checkout');
    url.searchParams.delete('paidcheckout');
    url.searchParams.delete('orderresend');
    url.searchParams.delete('download');
    url.searchParams.delete('booking');
    url.searchParams.delete('bookingslots');
    url.searchParams.delete('callsettingssave');
    url.searchParams.delete('coachcalls');
    url.searchParams.delete('jstage');
    url.searchParams.delete('jstart');
    url.searchParams.delete('jsub');
    url.searchParams.delete('jgender');
    url.searchParams.delete('jage');
    url.searchParams.delete('jconn');
    url.searchParams.delete('jreduced');
    url.searchParams.delete('jinv');
    url.searchParams.delete('jdue');
    url.searchParams.delete('jlife');
    url.searchParams.delete('jphoto');
    url.searchParams.delete('jsave');
    url.searchParams.delete('jremove');
    url.searchParams.delete('jprofile');
    url.searchParams.delete('jphotos');
    url.searchParams.delete('javatar');
    url.searchParams.delete('jrefund');
    url.searchParams.delete('jpayproblem');
    url.searchParams.delete('jcard');
    url.searchParams.delete('jpaid');
    url.searchParams.delete('jpaidthrough');
    url.searchParams.delete('jready');
    url.searchParams.delete('jcancel');
    url.searchParams.delete('jstartnow');
    url.searchParams.delete('jpayportal');
    url.searchParams.delete('jresend');
    url.searchParams.delete('jroster');
    url.searchParams.delete('paylink');
    url.searchParams.delete('paylinkstate');
    url.searchParams.delete('invitationstate');
    url.searchParams.delete('exseed');
    url.searchParams.delete('pseed');
    url.searchParams.delete('pwrite');
    url.searchParams.delete('pdraft');
    url.searchParams.delete('pweekdates');
    url.searchParams.delete('pscope');
    url.searchParams.delete('pload');
    url.searchParams.delete('pprint');
    url.searchParams.delete('exupload');
    url.searchParams.delete('nutseed');
    url.searchParams.delete('fsave');
    url.searchParams.delete('rsave');
    url.searchParams.delete('rphoto');
    url.searchParams.delete('rseed');
    url.searchParams.delete('rload');
    url.searchParams.delete('rupload');
    url.searchParams.delete('rmark');
    url.searchParams.delete('rwrite');
    url.searchParams.delete('ckservice');
    url.searchParams.delete('meetlink');

    if (appState.prototypeMode === 'post-mvp') {
      url.searchParams.set('scope', 'post-mvp');
    }
    if (isSignedIn(appState.session)) {
      url.searchParams.set('session', appState.session);
    }
    if (appState.signInOutcome !== 'client') {
      url.searchParams.set('signin', appState.signInOutcome);
    }
    if (appState.hasBundle) url.searchParams.set('bundle', '1');
    if (appState.isWaitlistMode) url.searchParams.set('waitlist', '1');
    if (appState.isComingSoonMode) url.searchParams.set('comingsoon', '1');
    if (appState.prototypeMode === 'post-mvp' && appState.nutritionBlockCompleted) {
      url.searchParams.set('nblock', '1');
    }
    if (appState.prototypeMode === 'post-mvp' && appState.nutritionPreferenceConflict) {
      url.searchParams.set('npref', '1');
    }
    if (appState.waitlistReducedPricingPlacesRemaining === null) {
      url.searchParams.set('availability', 'unavailable');
    } else if (appState.waitlistReducedPricingPlacesRemaining === 0) {
      url.searchParams.set('availability', 'closed');
    } else if (appState.waitlistReducedPricingPlacesRemaining !== defaultState.waitlistReducedPricingPlacesRemaining) {
      url.searchParams.set('places', String(appState.waitlistReducedPricingPlacesRemaining));
    }
    if (appState.waitlistConfirmationLink !== defaultState.waitlistConfirmationLink) {
      url.searchParams.set('confirmlink', appState.waitlistConfirmationLink);
    }
    if (appState.waitlistConfirmationPress !== defaultState.waitlistConfirmationPress) {
      url.searchParams.set('confirmpress', appState.waitlistConfirmationPress);
    }
    if (!appState.isStorePaidProductsOffered) url.searchParams.set('paidproducts', '0');
    if (appState.isStoreCatalogEmpty) url.searchParams.set('storeempty', '1');
    if (appState.storeCheckoutOutcome !== 'success') {
      url.searchParams.set('checkout', appState.storeCheckoutOutcome);
    }
    if (appState.storePaidCheckoutOutcome !== defaultState.storePaidCheckoutOutcome) {
      url.searchParams.set('paidcheckout', appState.storePaidCheckoutOutcome);
    }
    if (appState.storeOrderResendOutcome !== defaultState.storeOrderResendOutcome) {
      url.searchParams.set('orderresend', appState.storeOrderResendOutcome);
    }
    if (appState.isDownloadUnavailable) {
      url.searchParams.set('download', 'unavailable');
    }
    if (appState.bookingOutcome !== 'success') {
      url.searchParams.set('booking', appState.bookingOutcome);
    }
    if (appState.bookingSlotsUnavailable) {
      url.searchParams.set('bookingslots', 'unavailable');
    }
    if (appState.callSettingsSaveOutcome !== 'saved') {
      url.searchParams.set('callsettingssave', appState.callSettingsSaveOutcome);
    }
    if (appState.coachCallsOutcome !== 'ok') {
      url.searchParams.set('coachcalls', appState.coachCallsOutcome);
    }
    if (appState.journeyStage !== defaultState.journeyStage) {
      url.searchParams.set('jstage', appState.journeyStage);
    }
    if (appState.journeyStartPath !== defaultState.journeyStartPath) {
      url.searchParams.set('jstart', appState.journeyStartPath);
    }
    if (
      appState.journeySubscriptionStatus !==
      defaultState.journeySubscriptionStatus
    ) {
      url.searchParams.set('jsub', appState.journeySubscriptionStatus);
    }
    if (appState.journeyGender !== defaultState.journeyGender) {
      url.searchParams.set('jgender', appState.journeyGender);
    }
    if (appState.journeyAgeBand !== defaultState.journeyAgeBand) {
      url.searchParams.set('jage', appState.journeyAgeBand);
    }
    if (appState.journeyConnection !== defaultState.journeyConnection) {
      url.searchParams.set('jconn', appState.journeyConnection);
    }
    if (appState.journeyReducedPricing) url.searchParams.set('jreduced', '1');
    if (appState.journeyInvitation !== defaultState.journeyInvitation) {
      url.searchParams.set('jinv', appState.journeyInvitation);
    }
    if (
      appState.journeyMeasurementsDue !== defaultState.journeyMeasurementsDue
    ) {
      url.searchParams.set('jdue', appState.journeyMeasurementsDue);
    }
    if (appState.journeyLifeStage !== defaultState.journeyLifeStage) {
      url.searchParams.set('jlife', appState.journeyLifeStage);
    }
    if (appState.photoProcessing !== defaultState.photoProcessing) {
      url.searchParams.set('jphoto', appState.photoProcessing);
    }
    if (appState.measurementSave !== defaultState.measurementSave) {
      url.searchParams.set('jsave', appState.measurementSave);
    }
    if (appState.photoRemoval !== defaultState.photoRemoval) {
      url.searchParams.set('jremove', appState.photoRemoval);
    }
    if (appState.profileSave !== defaultState.profileSave) {
      url.searchParams.set('jprofile', appState.profileSave);
    }
    if (appState.journeySeededPhotos !== defaultState.journeySeededPhotos) {
      url.searchParams.set('jphotos', appState.journeySeededPhotos);
    }
    if (appState.journeySeededAvatar !== defaultState.journeySeededAvatar) {
      url.searchParams.set('javatar', appState.journeySeededAvatar);
    }
    if (appState.journeyRefund !== defaultState.journeyRefund) {
      url.searchParams.set('jrefund', appState.journeyRefund);
    }
    if (appState.journeyPaymentProblem) url.searchParams.set('jpayproblem', '1');
    if (appState.journeyCardOnFile !== defaultState.journeyCardOnFile) {
      url.searchParams.set('jcard', appState.journeyCardOnFile);
    }
    if (
      appState.journeyDaysSincePayment !== defaultState.journeyDaysSincePayment
    ) {
      url.searchParams.set('jpaid', appState.journeyDaysSincePayment);
    }
    if (appState.journeyPaidThroughStanding !== defaultState.journeyPaidThroughStanding) {
      url.searchParams.set('jpaidthrough', appState.journeyPaidThroughStanding);
    }
    if (appState.journeyProgramReadyDay !== defaultState.journeyProgramReadyDay) {
      url.searchParams.set('jready', appState.journeyProgramReadyDay);
    }
    if (appState.cancelOutcome !== defaultState.cancelOutcome) {
      url.searchParams.set('jcancel', appState.cancelOutcome);
    }
    if (appState.startNowOutcome !== defaultState.startNowOutcome) {
      url.searchParams.set('jstartnow', appState.startNowOutcome);
    }
    if (appState.paymentPortalOutcome !== defaultState.paymentPortalOutcome) {
      url.searchParams.set('jpayportal', appState.paymentPortalOutcome);
    }
    if (
      appState.invitationResendOutcome !== defaultState.invitationResendOutcome
    ) {
      url.searchParams.set('jresend', appState.invitationResendOutcome);
    }
    if (appState.clientsRoster !== defaultState.clientsRoster) {
      url.searchParams.set('jroster', appState.clientsRoster);
    }
    if (appState.promoSignups !== defaultState.promoSignups) {
      url.searchParams.set('promos', appState.promoSignups);
    }
    if (appState.paymentLinkOutcome !== defaultState.paymentLinkOutcome) {
      url.searchParams.set('paylink', appState.paymentLinkOutcome);
    }
    if (appState.paymentLinkState !== defaultState.paymentLinkState) {
      url.searchParams.set('paylinkstate', appState.paymentLinkState);
    }
    if (appState.invitationLinkState !== defaultState.invitationLinkState) {
      url.searchParams.set('invitationstate', appState.invitationLinkState);
    }
    if (appState.exerciseSeed !== defaultState.exerciseSeed) {
      url.searchParams.set('exseed', appState.exerciseSeed);
    }
    if (appState.programSeed !== defaultState.programSeed) {
      url.searchParams.set('pseed', appState.programSeed);
    }
    if (appState.programWrite !== defaultState.programWrite) {
      url.searchParams.set('pwrite', appState.programWrite);
    }
    if (appState.draftSave !== defaultState.draftSave) {
      url.searchParams.set('pdraft', appState.draftSave);
    }
    if (appState.builderWeekDates !== defaultState.builderWeekDates) {
      url.searchParams.set('pweekdates', appState.builderWeekDates);
    }
    if (appState.programScope !== defaultState.programScope) {
      url.searchParams.set('pscope', appState.programScope);
    }
    if (appState.programLoad !== defaultState.programLoad) {
      url.searchParams.set('pload', appState.programLoad);
    }
    if (appState.printDialog !== defaultState.printDialog) {
      url.searchParams.set('pprint', appState.printDialog);
    }
    if (appState.exerciseVideoUpload !== defaultState.exerciseVideoUpload) {
      url.searchParams.set('exupload', appState.exerciseVideoUpload);
    }
    if (appState.foodSeed !== defaultState.foodSeed) {
      url.searchParams.set('nutseed', appState.foodSeed);
    }
    if (appState.foodSave !== defaultState.foodSave) {
      url.searchParams.set('fsave', appState.foodSave);
    }
    if (appState.recipeSave !== defaultState.recipeSave) {
      url.searchParams.set('rsave', appState.recipeSave);
    }
    if (appState.recipePhotoUpload !== defaultState.recipePhotoUpload) {
      url.searchParams.set('rphoto', appState.recipePhotoUpload);
    }
    if (appState.resourceSeed !== defaultState.resourceSeed) {
      url.searchParams.set('rseed', appState.resourceSeed);
    }
    if (appState.resourceLoad !== defaultState.resourceLoad) {
      url.searchParams.set('rload', appState.resourceLoad);
    }
    if (appState.resourceUpload !== defaultState.resourceUpload) {
      url.searchParams.set('rupload', appState.resourceUpload);
    }
    if (appState.resourceMark !== defaultState.resourceMark) {
      url.searchParams.set('rmark', appState.resourceMark);
    }
    if (appState.resourceWrite !== defaultState.resourceWrite) {
      url.searchParams.set('rwrite', appState.resourceWrite);
    }
    if (appState.checkinService !== defaultState.checkinService) {
      url.searchParams.set('ckservice', appState.checkinService);
    }
    if (appState.meetingLink !== defaultState.meetingLink) {
      url.searchParams.set('meetlink', appState.meetingLink);
    }

    const target = url.pathname + url.search + url.hash;
    const current = window.location.pathname + window.location.search + window.location.hash;
    if (target !== current) {
      window.history.replaceState(history.state, '', target);
    }
  }, [appState, location.pathname]);

  return (
    <AppContext.Provider value={{ appState, setAppState }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppState() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppState must be used within AppProvider");
  return ctx;
}
