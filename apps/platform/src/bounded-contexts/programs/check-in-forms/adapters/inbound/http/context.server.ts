import { createContext, type RouterContext } from "react-router";

import type { CheckInFormAttachmentsController } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/attachments/check-in-form-attachments-controller.server";
import type { CoachCheckInFormsController } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/coach/coach-check-in-forms-controller.server";
import type { OwnCheckInFormController } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/client/own-check-in-form-controller.server";
import type { OwnSentCheckInFormsController } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/client/own-sent-check-in-forms-controller.server";

export type CheckInFormsFeature = {
  checkInFormAttachmentsController: CheckInFormAttachmentsController;
  coachCheckInFormsController: CoachCheckInFormsController;
  ownCheckInFormController: OwnCheckInFormController;
  ownSentCheckInFormsController: OwnSentCheckInFormsController;
};

export const checkInFormsContext: RouterContext<CheckInFormsFeature> =
  createContext<CheckInFormsFeature>();
