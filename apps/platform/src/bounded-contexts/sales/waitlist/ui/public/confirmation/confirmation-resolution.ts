import { useCallback, useEffect, useMemo, useState } from "react";
import { useFetcher, type FetcherSubmitFunction } from "react-router";

import { useFragmentToken } from "~/shared/design-system/lib";
import { sendVisitorEvent } from "~/shared/visitor-analytics/visitor-events";
import { WAITLIST_CONFIRMATION_API_PATHS } from "~/bounded-contexts/sales/waitlist/public/paths";
import {
  waitlistConfirmationRequestSchema,
  waitlistConfirmationResolutionSchema,
  waitlistConfirmationSchema,
  type WaitlistConfirmation,
} from "~/bounded-contexts/sales/waitlist/public/waitlist-confirmation";

const CONFIRMATION_STORAGE_KEY = "waitlist:confirmation";

const PRICING_LABELS = {
  regular: "Regular pricing",
  reserved: "Reserved spot",
} as const;

export type ConfirmationOutcome = WaitlistConfirmation["state"];

export type ConfirmationPhase =
  | { kind: "opening" }
  | { kind: "opening-failed" }
  | { kind: "ready"; press: "idle" | "pressing" | "failed" }
  | { kind: "outcome"; outcome: ConfirmationOutcome };

type Submitted = { data: unknown; state: "idle" | "loading" | "submitting" };

export function useWaitlistConfirmation() {
  const token = useFragmentToken(CONFIRMATION_STORAGE_KEY);
  const {
    data: resolutionData,
    state: resolutionState,
    submit: submitResolution,
  } = useFetcher<unknown>();
  const {
    data: confirmationData,
    state: confirmationState,
    submit: submitConfirmation,
  } = useFetcher<unknown>();
  const [openingAttempt, setOpeningAttempt] = useState(0);
  const readable = token !== null && isReadable(token);

  useEffect(() => {
    if (readable) {
      postToken(
        submitResolution,
        WAITLIST_CONFIRMATION_API_PATHS.resolution,
        token,
      );
    }
  }, [openingAttempt, readable, submitResolution, token]);

  const confirmedPricing = confirmedPricingOf(confirmationData);

  useEffect(() => {
    if (confirmedPricing !== null) {
      sendVisitorEvent({
        name: "Waitlist email confirmed",
        data: { pricing: confirmedPricing },
      });
    }
  }, [confirmedPricing]);

  const confirm = useCallback(() => {
    postToken(
      submitConfirmation,
      WAITLIST_CONFIRMATION_API_PATHS.confirmation,
      token,
    );
  }, [submitConfirmation, token]);

  const reopen = useCallback(() => {
    setOpeningAttempt((attempt) => attempt + 1);
  }, []);

  const phase = useMemo(
    () =>
      phaseOf({
        confirmation: { data: confirmationData, state: confirmationState },
        readable,
        resolution: { data: resolutionData, state: resolutionState },
        token,
      }),
    [
      confirmationData,
      confirmationState,
      readable,
      resolutionData,
      resolutionState,
      token,
    ],
  );

  return { confirm, phase, reopen };
}

function phaseOf(input: {
  confirmation: Submitted;
  readable: boolean;
  resolution: Submitted;
  token: string | null;
}): ConfirmationPhase {
  const { confirmation, readable, resolution, token } = input;

  if (token === null) {
    return { kind: "opening" };
  }

  if (!readable) {
    return { kind: "outcome", outcome: "invalid" };
  }

  if (resolution.state === "submitting" || resolution.data === undefined) {
    return { kind: "opening" };
  }

  const resolved = waitlistConfirmationResolutionSchema.safeParse(
    resolution.data,
  );

  if (!resolved.success) {
    return { kind: "opening-failed" };
  }

  if (resolved.data.state !== "ready") {
    return { kind: "outcome", outcome: resolved.data.state };
  }

  if (confirmation.state === "submitting") {
    return { kind: "ready", press: "pressing" };
  }

  if (confirmation.data === undefined) {
    return { kind: "ready", press: "idle" };
  }

  const confirmed = waitlistConfirmationSchema.safeParse(confirmation.data);

  return confirmed.success
    ? { kind: "outcome", outcome: confirmed.data.state }
    : { kind: "ready", press: "failed" };
}

function confirmedPricingOf(confirmationData: unknown) {
  const confirmed = waitlistConfirmationSchema.safeParse(confirmationData);

  return confirmed.success && confirmed.data.state !== "invalid"
    ? PRICING_LABELS[confirmed.data.state]
    : null;
}

function isReadable(token: string): boolean {
  return waitlistConfirmationRequestSchema.safeParse({ token }).success;
}

function postToken(
  submit: FetcherSubmitFunction,
  action: string,
  token: string | null,
) {
  void submit(
    { token },
    { action, encType: "application/json", method: "post" },
  );
}
