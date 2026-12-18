import { createContext, type RouterContext } from "react-router";

import type { OwnCheckInFormController } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/client/own-check-in-form-controller.server";

export type CheckInFormsFeature = {
  ownCheckInFormController: OwnCheckInFormController;
};

export const checkInFormsContext: RouterContext<CheckInFormsFeature> =
  createContext<CheckInFormsFeature>();
