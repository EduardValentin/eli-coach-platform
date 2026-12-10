import { useEffect, useMemo, useRef, useState } from 'react';
import { render } from '@react-email/render';
import { TZDate } from '@date-fns/tz';
import {
  WaitlistConfirmation,
  type WaitlistReducedPricing,
} from '../../email-templates/WaitlistConfirmation';
import {
  WaitlistOutcome,
  type WaitlistOutcomeVariant,
} from '../../email-templates/WaitlistOutcome';
import {
  StoreDelivery,
  type StoreDeliveryVariant,
} from '../../email-templates/StoreDelivery';
import { StoreOrder, type StoreOrderVariant } from '../../email-templates/StoreOrder';
import { ClientInvitation } from '../../email-templates/ClientInvitation';
import { DetailsRequest } from '../../email-templates/DetailsRequest';
import {
  ProgramPublished,
  type ProgramPublishedVariant,
} from '../../email-templates/ProgramPublished';
import {
  AssessmentCallVisitorConfirmation,
  type AssessmentCallEmailVariant,
} from '../../email-templates/AssessmentCallVisitorConfirmation';
import { AssessmentCallCoachNotification } from '../../email-templates/AssessmentCallCoachNotification';
import {
  PaymentLink,
  type PaymentLinkVariant,
} from '../../email-templates/PaymentLink';
import { RefundDue } from '../../email-templates/RefundDue';
import { CheckinRequested } from '../../email-templates/CheckinRequested';
import { CheckinWithdrawn } from '../../email-templates/CheckinWithdrawn';
import { CheckinApproved } from '../../email-templates/CheckinApproved';
import { CheckinDeclined } from '../../email-templates/CheckinDeclined';
import { CheckinScheduled } from '../../email-templates/CheckinScheduled';
import { CheckinScheduleCancelled } from '../../email-templates/CheckinScheduleCancelled';
import { CheckinApprovedByClient } from '../../email-templates/CheckinApprovedByClient';
import { CheckinDeclinedByClient } from '../../email-templates/CheckinDeclinedByClient';
import { CheckinNewTime } from '../../email-templates/CheckinNewTime';
import { CheckinNewTimeAccepted } from '../../email-templates/CheckinNewTimeAccepted';
import { CheckinNewTimeDeclined } from '../../email-templates/CheckinNewTimeDeclined';
import { CheckinCancelled } from '../../email-templates/CheckinCancelled';
import { CheckinSeriesSetUp } from '../../email-templates/CheckinSeriesSetUp';
import { CheckinSeriesChanged } from '../../email-templates/CheckinSeriesChanged';
import { CheckinSeriesStopped } from '../../email-templates/CheckinSeriesStopped';
import { newWaitlistConfirmationToken } from '../services/waitlistService';
import { WEEKDAY_NAMES, weekStartsBetween } from '../domain/checkinSeries';

type TemplateKey =
  | 'waitlist-confirmation'
  | 'waitlist-outcome'
  | 'store-delivery'
  | 'store-order'
  | 'client-invitation'
  | 'details-request'
  | 'program-published'
  | 'payment-link'
  | 'assessment-call-visitor'
  | 'assessment-call-coach'
  | 'refund-due'
  | 'checkin-requested'
  | 'checkin-withdrawn'
  | 'checkin-approved'
  | 'checkin-declined'
  | 'checkin-scheduled'
  | 'checkin-schedule-cancelled'
  | 'checkin-approved-by-client'
  | 'checkin-declined-by-client'
  | 'checkin-new-time'
  | 'checkin-new-time-accepted'
  | 'checkin-new-time-declined'
  | 'checkin-cancelled'
  | 'checkin-series-set-up'
  | 'checkin-series-changed'
  | 'checkin-series-stopped';

type TemplateOption = {
  key: TemplateKey;
  label: string;
  variants: { value: string; label: string }[];
};

const SAMPLE_VISITOR_PHONE = '+40712345678';
const SAMPLE_CHECKIN_NOTE = 'My knee felt sore after Tuesday.';
const SAMPLE_COACH_NOTE = 'How is the training feeling so far?';
const SAMPLE_COACH_TIME_ZONE = 'Europe/Bucharest';
const SAMPLE_CLIENT_TIME_ZONE = 'Europe/London';
const SAMPLE_CHECKIN_HOUR = 18;
const SAMPLE_CHECKIN_DAYS_AHEAD = 3;
const WEEKEND_DAYS = [0, 6];

function sampleCheckinStart(): Date {
  const today = new TZDate(Date.now(), SAMPLE_COACH_TIME_ZONE);
  const startOn = (daysAhead: number) =>
    new TZDate(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + daysAhead,
      SAMPLE_CHECKIN_HOUR,
      SAMPLE_COACH_TIME_ZONE,
    );
  let daysAhead = SAMPLE_CHECKIN_DAYS_AHEAD;
  while (WEEKEND_DAYS.includes(startOn(daysAhead).getDay())) daysAhead += 1;

  return new Date(startOn(daysAhead).getTime());
}

const SAMPLE_CHECKIN_START = sampleCheckinStart();
const SAMPLE_CHECKIN_MINUTES = 60;

function googleCalendarStamp(instant: Date): string {
  return instant.toISOString().replace(/[-:]|\.\d{3}/g, '');
}

function sampleCheckinCalendarUrl(withWhom: string): string {
  const endsAt = new Date(SAMPLE_CHECKIN_START.getTime() + SAMPLE_CHECKIN_MINUTES * 60_000);
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Check-in with ${withWhom}`,
    dates: `${googleCalendarStamp(SAMPLE_CHECKIN_START)}/${googleCalendarStamp(endsAt)}`,
  });

  return `https://calendar.google.com/calendar/render?${query}`;
}

const SAMPLE_SERIES = { weekday: 'Wednesday', hour: 18 } as const;
const SAMPLE_SERIES_NOTICE_MS = 24 * 60 * 60_000;
const WEEK_MS = 7 * 24 * 60 * 60_000;

function sampleSeriesFirstWeek(): Date {
  const from = new Date(Date.now() + SAMPLE_SERIES_NOTICE_MS);
  const [first] = weekStartsBetween(
    {
      weekday: WEEKDAY_NAMES.indexOf(SAMPLE_SERIES.weekday),
      hour: SAMPLE_SERIES.hour,
      timeZone: SAMPLE_COACH_TIME_ZONE,
    },
    { from, until: new Date(from.getTime() + WEEK_MS) },
  );

  return first;
}

const SAMPLE_SERIES_FIRST_WEEK = sampleSeriesFirstWeek();

const SAMPLE_EARLIER_CHECKIN_START = new Date(SAMPLE_CHECKIN_START.getTime() - 24 * 60 * 60_000);
const SAMPLE_NEW_TIME_NOTE = 'I am travelling that Wednesday. Could we do Thursday instead?';

type SampleRecipient = {
  who: string;
  timeZone: string;
  checkinsUrl: string;
  joinUrl: string;
  googleCalendarUrl: string;
};

function sampleRecipient(variant: string): SampleRecipient {
  const origin = window.location.origin;
  if (variant === 'to-coach') {
    return {
      who: 'Jane Doe',
      timeZone: SAMPLE_COACH_TIME_ZONE,
      checkinsUrl: `${origin}/coach/checkins`,
      joinUrl: `${origin}/coach/checkins/ci-demo/join`,
      googleCalendarUrl: sampleCheckinCalendarUrl('Jane Doe'),
    };
  }

  return {
    who: 'Eli',
    timeZone: SAMPLE_CLIENT_TIME_ZONE,
    checkinsUrl: `${origin}/portal/checkins`,
    joinUrl: `${origin}/portal/checkins/ci-demo/join`,
    googleCalendarUrl: sampleCheckinCalendarUrl('Eli'),
  };
}

const RECIPIENT_VARIANTS = [
  { value: 'to-client', label: 'To the client' },
  { value: 'to-coach', label: 'To the coach' },
];

const CLIENT_ONLY_VARIANTS = [{ value: 'to-client', label: 'To the client' }];

const TEMPLATES: TemplateOption[] = [
  {
    key: 'waitlist-confirmation',
    label: 'Waitlist confirmation',
    variants: [
      { value: 'offered', label: 'Spot free at sending' },
      { value: 'not-offered', label: 'None free' },
    ],
  },
  {
    key: 'waitlist-outcome',
    label: 'Waitlist outcome',
    variants: [
      { value: 'reduced', label: 'Reduced-price signup' },
      { value: 'regular', label: 'Joined without reduced pricing' },
    ],
  },
  {
    key: 'store-delivery',
    label: 'Store delivery',
    variants: [
      { value: 'single', label: 'Single resource' },
      { value: 'multiple', label: 'Multiple resources' },
    ],
  },
  {
    key: 'store-order',
    label: 'Store order',
    variants: [
      { value: 'paid-and-free', label: 'Plans and a free resource (EUR)' },
      { value: 'paid-only', label: 'One plan (USD)' },
    ],
  },
  {
    key: 'client-invitation',
    label: 'Client invitation',
    variants: [{ value: 'invitation', label: 'Invitation' }],
  },
  {
    key: 'details-request',
    label: 'Details request',
    variants: [{ value: 'request', label: 'Request for more details' }],
  },
  {
    key: 'program-published',
    label: 'Program published',
    variants: [
      { value: 'first', label: 'First version' },
      { value: 'later', label: 'Later version' },
    ],
  },
  {
    key: 'payment-link',
    label: 'Payment link',
    variants: [
      { value: 'regular', label: 'Regular pricing' },
      { value: 'reduced', label: 'Reduced pricing' },
    ],
  },
  {
    key: 'assessment-call-visitor',
    label: 'Assessment call — visitor',
    variants: [
      { value: 'with-notes', label: 'With a shared note' },
      { value: 'without-notes', label: 'Without a shared note' },
    ],
  },
  {
    key: 'assessment-call-coach',
    label: 'Assessment call — coach',
    variants: [
      { value: 'with-notes', label: 'With a shared note and a phone' },
      { value: 'without-notes', label: 'Without a shared note or a phone' },
    ],
  },
  {
    key: 'refund-due',
    label: 'Refund due — coach',
    variants: [{ value: 'full-refund', label: 'Full refund' }],
  },
  {
    key: 'checkin-requested',
    label: 'Check-in requested',
    variants: [
      { value: 'with-note', label: 'With a note' },
      { value: 'without-note', label: 'Without a note' },
    ],
  },
  {
    key: 'checkin-withdrawn',
    label: 'Check-in withdrawn',
    variants: [{ value: 'withdrawn', label: 'Withdrawn' }],
  },
  {
    key: 'checkin-approved',
    label: 'Check-in approved',
    variants: [{ value: 'approved', label: 'Approved' }],
  },
  {
    key: 'checkin-declined',
    label: 'Check-in declined',
    variants: [{ value: 'declined', label: 'Declined' }],
  },
  {
    key: 'checkin-scheduled',
    label: 'Check-in scheduled',
    variants: [
      { value: 'with-note', label: 'With a note' },
      { value: 'without-note', label: 'Without a note' },
    ],
  },
  {
    key: 'checkin-schedule-cancelled',
    label: 'Check-in request cancelled',
    variants: [{ value: 'cancelled', label: 'Cancelled' }],
  },
  {
    key: 'checkin-approved-by-client',
    label: 'Check-in approved — coach',
    variants: [{ value: 'approved', label: 'Approved' }],
  },
  {
    key: 'checkin-declined-by-client',
    label: 'Check-in declined — coach',
    variants: [{ value: 'declined', label: 'Declined' }],
  },
  {
    key: 'checkin-new-time',
    label: 'Check-in new time',
    variants: [
      { value: 'to-client', label: 'To the client, with a note' },
      { value: 'to-coach', label: 'To the coach, without a note' },
    ],
  },
  {
    key: 'checkin-new-time-accepted',
    label: 'Check-in new time accepted',
    variants: RECIPIENT_VARIANTS,
  },
  {
    key: 'checkin-new-time-declined',
    label: 'Check-in new time declined',
    variants: RECIPIENT_VARIANTS,
  },
  {
    key: 'checkin-cancelled',
    label: 'Check-in cancelled',
    variants: RECIPIENT_VARIANTS,
  },
  {
    key: 'checkin-series-set-up',
    label: 'Weekly check-in set up',
    variants: CLIENT_ONLY_VARIANTS,
  },
  {
    key: 'checkin-series-changed',
    label: 'Weekly check-in changed',
    variants: CLIENT_ONLY_VARIANTS,
  },
  {
    key: 'checkin-series-stopped',
    label: 'Weekly check-in stopped',
    variants: CLIENT_ONLY_VARIANTS,
  },
];

function initialTemplate(): TemplateOption {
  const requested = new URLSearchParams(window.location.search).get('template');

  return TEMPLATES.find((option) => option.key === requested) ?? TEMPLATES[0];
}

export function EmailPreview() {
  const [template, setTemplate] = useState<TemplateKey>(
    () => initialTemplate().key,
  );
  const [variant, setVariant] = useState<string>(
    () => initialTemplate().variants[0].value,
  );
  const [html, setHtml] = useState<string>('');
  const [iframeHeight, setIframeHeight] = useState<number>(800);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const node = useMemo(() => {
    if (template === 'waitlist-confirmation') {
      return (
        <WaitlistConfirmation
          confirmationUrl={`${window.location.origin}/waitlist/confirm#${newWaitlistConfirmationToken()}`}
          reducedPricing={variant as WaitlistReducedPricing}
        />
      );
    }
    if (template === 'waitlist-outcome') {
      return (
        <WaitlistOutcome
          variant={variant as WaitlistOutcomeVariant}
        />
      );
    }
    if (template === 'store-delivery') {
      return (
        <StoreDelivery
          variant={variant as StoreDeliveryVariant}
          downloadUrl={`${window.location.origin}/downloads`}
        />
      );
    }
    if (template === 'store-order') {
      return (
        <StoreOrder
          variant={variant as StoreOrderVariant}
          downloadUrl={`${window.location.origin}/downloads`}
        />
      );
    }
    if (template === 'client-invitation') {
      return (
        <ClientInvitation
          clientName="Jane"
          coachName="Eli"
          acceptUrl={`${window.location.origin}/invitation#inv-demo`}
        />
      );
    }
    if (template === 'details-request') {
      return (
        <DetailsRequest
          clientName="Jane"
          coachName="Eli"
          portalUrl={`${window.location.origin}/portal`}
        />
      );
    }
    if (template === 'program-published') {
      return (
        <ProgramPublished
          variant={variant as ProgramPublishedVariant}
          clientName="Jane"
          coachName="Eli"
          programUrl={`${window.location.origin}/portal/program`}
        />
      );
    }
    if (template === 'payment-link') {
      return (
        <PaymentLink
          variant={variant as PaymentLinkVariant}
          clientName="Jane"
          coachName="Eli"
          chooseUrl={`${window.location.origin}/select-bundle#pl-preview`}
          termsUrl={`${window.location.origin}/terms`}
        />
      );
    }
    if (template === 'assessment-call-visitor') {
      return (
        <AssessmentCallVisitorConfirmation
          variant={variant as AssessmentCallEmailVariant}
          joinUrl={`${window.location.origin}/book/ac-demo/join`}
        />
      );
    }
    if (template === 'assessment-call-coach') {
      return (
        <AssessmentCallCoachNotification
          variant={variant as AssessmentCallEmailVariant}
          visitorPhone={variant === 'with-notes' ? SAMPLE_VISITOR_PHONE : null}
          joinUrl={`${window.location.origin}/book/ac-demo/join`}
        />
      );
    }
    if (template === 'refund-due') {
      return (
        <RefundDue
          clientPageUrl={`${window.location.origin}/coach/clients/ac-demo-client-1`}
        />
      );
    }
    if (template === 'checkin-requested') {
      return (
        <CheckinRequested
          clientName="Jane Doe"
          note={variant === 'with-note' ? SAMPLE_CHECKIN_NOTE : null}
          startsAt={SAMPLE_CHECKIN_START}
          coachTimeZone={SAMPLE_COACH_TIME_ZONE}
          reviewUrl={`${window.location.origin}/coach/checkins`}
        />
      );
    }
    if (template === 'checkin-withdrawn') {
      return (
        <CheckinWithdrawn
          clientName="Jane Doe"
          startsAt={SAMPLE_CHECKIN_START}
          coachTimeZone={SAMPLE_COACH_TIME_ZONE}
        />
      );
    }
    if (template === 'checkin-approved') {
      return (
        <CheckinApproved
          coachName="Eli"
          startsAt={SAMPLE_CHECKIN_START}
          clientTimeZone={SAMPLE_CLIENT_TIME_ZONE}
          joinUrl={`${window.location.origin}/client/checkins/ci-demo/join`}
          googleCalendarUrl={sampleCheckinCalendarUrl('Eli')}
        />
      );
    }
    if (template === 'checkin-declined') {
      return (
        <CheckinDeclined
          coachName="Eli"
          startsAt={SAMPLE_CHECKIN_START}
          clientTimeZone={SAMPLE_CLIENT_TIME_ZONE}
          checkinsUrl={`${window.location.origin}/client/checkins`}
        />
      );
    }
    if (template === 'checkin-scheduled') {
      return (
        <CheckinScheduled
          coachName="Eli"
          note={variant === 'with-note' ? SAMPLE_COACH_NOTE : null}
          startsAt={SAMPLE_CHECKIN_START}
          clientTimeZone={SAMPLE_CLIENT_TIME_ZONE}
          checkinsUrl={`${window.location.origin}/portal/checkins`}
        />
      );
    }
    if (template === 'checkin-schedule-cancelled') {
      return (
        <CheckinScheduleCancelled
          coachName="Eli"
          startsAt={SAMPLE_CHECKIN_START}
          clientTimeZone={SAMPLE_CLIENT_TIME_ZONE}
        />
      );
    }
    if (template === 'checkin-approved-by-client') {
      return (
        <CheckinApprovedByClient
          clientName="Jane Doe"
          startsAt={SAMPLE_CHECKIN_START}
          coachTimeZone={SAMPLE_COACH_TIME_ZONE}
          joinUrl={`${window.location.origin}/coach/checkins/ci-demo/join`}
          googleCalendarUrl={sampleCheckinCalendarUrl('Jane Doe')}
        />
      );
    }
    if (template === 'checkin-declined-by-client') {
      return (
        <CheckinDeclinedByClient
          clientName="Jane Doe"
          startsAt={SAMPLE_CHECKIN_START}
          coachTimeZone={SAMPLE_COACH_TIME_ZONE}
        />
      );
    }
    const recipient = sampleRecipient(variant);
    if (template === 'checkin-new-time') {
      return (
        <CheckinNewTime
          who={recipient.who}
          note={variant === 'to-client' ? SAMPLE_NEW_TIME_NOTE : null}
          earlierStartsAt={SAMPLE_EARLIER_CHECKIN_START}
          startsAt={SAMPLE_CHECKIN_START}
          timeZone={recipient.timeZone}
          checkinsUrl={recipient.checkinsUrl}
        />
      );
    }
    if (template === 'checkin-new-time-accepted') {
      return (
        <CheckinNewTimeAccepted
          who={recipient.who}
          startsAt={SAMPLE_CHECKIN_START}
          timeZone={recipient.timeZone}
          joinUrl={recipient.joinUrl}
          googleCalendarUrl={recipient.googleCalendarUrl}
        />
      );
    }
    if (template === 'checkin-new-time-declined') {
      return (
        <CheckinNewTimeDeclined
          who={recipient.who}
          startsAt={SAMPLE_CHECKIN_START}
          timeZone={recipient.timeZone}
        />
      );
    }
    if (template === 'checkin-cancelled') {
      return (
        <CheckinCancelled
          who={recipient.who}
          startsAt={SAMPLE_CHECKIN_START}
          timeZone={recipient.timeZone}
        />
      );
    }
    if (template === 'checkin-series-set-up') {
      return (
        <CheckinSeriesSetUp
          coachName="Eli"
          firstStartsAt={SAMPLE_SERIES_FIRST_WEEK}
          clientTimeZone={SAMPLE_CLIENT_TIME_ZONE}
          checkinsUrl={recipient.checkinsUrl}
        />
      );
    }
    if (template === 'checkin-series-changed') {
      return (
        <CheckinSeriesChanged
          coachName="Eli"
          firstStartsAt={SAMPLE_SERIES_FIRST_WEEK}
          clientTimeZone={SAMPLE_CLIENT_TIME_ZONE}
          checkinsUrl={recipient.checkinsUrl}
        />
      );
    }
    if (template === 'checkin-series-stopped') {
      return (
        <CheckinSeriesStopped
          coachName="Eli"
          weekStartsAt={SAMPLE_SERIES_FIRST_WEEK}
          clientTimeZone={SAMPLE_CLIENT_TIME_ZONE}
          checkinsUrl={recipient.checkinsUrl}
        />
      );
    }
    return null;
  }, [template, variant]);

  const selectTemplate = (option: TemplateOption) => {
    setTemplate(option.key);
    setVariant(option.variants[0].value);
  };

  useEffect(() => {
    let cancelled = false;
    if (!node) {
      setHtml('');
      return;
    }
    render(node).then((output) => {
      if (!cancelled) setHtml(output);
    });
    return () => {
      cancelled = true;
    };
  }, [node]);

  const currentTemplate = TEMPLATES.find((t) => t.key === template)!;

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#E8E1DC',
        fontFamily:
          '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif',
        color: '#121212',
      }}
    >
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 10,
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #E5DED9',
          padding: '14px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 16,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h1
            style={{
              margin: 0,
              fontSize: 11,
              letterSpacing: '0.22em',
              textTransform: 'uppercase',
              color: '#C81D6B',
              fontWeight: 600,
            }}
          >
            Email preview
          </h1>
          <span style={{ fontSize: 15, fontWeight: 500, color: '#121212' }}>
            {currentTemplate.label}
          </span>
        </div>

        <fieldset
          style={{
            border: '1px solid #E5DED9',
            borderRadius: 999,
            padding: '4px',
            display: 'inline-flex',
            gap: 0,
            background: '#F8F4F1',
          }}
        >
          <legend
            style={{
              position: 'absolute',
              width: 1,
              height: 1,
              padding: 0,
              margin: -1,
              overflow: 'hidden',
              clip: 'rect(0,0,0,0)',
              whiteSpace: 'nowrap',
              border: 0,
            }}
          >
            Email template
          </legend>
          {TEMPLATES.map((option) => {
            const active = option.key === template;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => selectTemplate(option)}
                style={{
                  border: 'none',
                  borderRadius: 999,
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  background: active ? '#121212' : 'transparent',
                  color: active ? '#ffffff' : '#3A3A3A',
                  transition: 'all 0.2s ease',
                }}
                aria-pressed={active}
              >
                {option.label}
              </button>
            );
          })}
        </fieldset>

        <fieldset
          style={{
            border: '1px solid #E5DED9',
            borderRadius: 999,
            padding: '4px',
            display: 'inline-flex',
            gap: 0,
            background: '#F8F4F1',
          }}
        >
          <legend
            style={{
              position: 'absolute',
              width: 1,
              height: 1,
              padding: 0,
              margin: -1,
              overflow: 'hidden',
              clip: 'rect(0,0,0,0)',
              whiteSpace: 'nowrap',
              border: 0,
            }}
          >
            Email variant
          </legend>
          {currentTemplate.variants.map((v) => {
            const active = v.value === variant;
            return (
              <button
                key={v.value}
                type="button"
                onClick={() => setVariant(v.value)}
                style={{
                  border: 'none',
                  borderRadius: 999,
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  background: active ? '#121212' : 'transparent',
                  color: active ? '#ffffff' : '#3A3A3A',
                  transition: 'all 0.2s ease',
                }}
                aria-pressed={active}
              >
                {v.label}
              </button>
            );
          })}
        </fieldset>
      </header>

      <main
        style={{
          padding: '32px 16px 64px',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 640,
            backgroundColor: '#ffffff',
            borderRadius: 12,
            boxShadow:
              '0 1px 3px rgba(18, 18, 18, 0.06), 0 10px 30px -10px rgba(18, 18, 18, 0.08)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '10px 14px',
              borderBottom: '1px solid #ECE5E1',
              backgroundColor: '#FAF6F3',
              display: 'flex',
              gap: 6,
            }}
            aria-hidden="true"
          >
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 999,
                background: '#E5DED9',
              }}
            />
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 999,
                background: '#E5DED9',
              }}
            />
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 999,
                background: '#E5DED9',
              }}
            />
          </div>
          <iframe
            ref={iframeRef}
            title={`${currentTemplate.label} — ${variant}`}
            srcDoc={html}
            onLoad={() => {
              const doc = iframeRef.current?.contentDocument;
              if (!doc) return;
              const measure = () => {
                const h = doc.documentElement.scrollHeight;
                if (h > 0) setIframeHeight(h);
              };
              measure();
              // Re-measure after fonts finish loading
              doc.fonts?.ready.then(measure).catch(() => {});
              setTimeout(measure, 400);
            }}
            style={{
              width: '100%',
              height: iframeHeight,
              border: 'none',
              display: 'block',
              backgroundColor: '#F4EFEC',
            }}
          />
        </div>
      </main>
    </div>
  );
}

export default EmailPreview;
