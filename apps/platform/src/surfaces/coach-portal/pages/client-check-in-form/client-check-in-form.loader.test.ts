import { describe, expect, it, vi } from "vitest";

import {
  clientsContext,
  type ClientsFeature,
} from "~/bounded-contexts/clients/public/request-context";
import type { ClientSentCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import {
  checkInFormsContext,
  type CheckInFormsFeature,
} from "~/bounded-contexts/programs/public/request-context";
import {
  contextEntry,
  createRequestArgs,
} from "~/composition-root/test-support/request-args";

import { headers, loader, meta } from "./client-check-in-form";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const FORM_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

const CLIENT = { clientId: CLIENT_ID, firstName: "Ana", lastName: "Popescu" };

const FORM: ClientSentCheckInFormView = {
  state: "form",
  sentAt: "2026-12-08T16:42:00.000Z",
  answers: {
    overallFeeling: 4,
    energy: 3,
    sleep: 5,
    sessionsDone: 3,
    wentWell: "Every session.",
    wasHard: "Mornings.",
    pain: false,
    painWhere: null,
    painWhen: null,
    nutritionEase: 2,
    nutritionComment: null,
    anythingElse: null,
  },
  files: [],
};

describe("coach client check-in form page loader", () => {
  it("reads the client and the form the address names, marked not to be stored", async () => {
    // arrange
    const { args, loadClient, loadForm } = routeArguments();

    // act
    const loaded = await loader(args);

    // assert
    expect(loaded.data).toEqual({ client: CLIENT, form: FORM });
    expect(loaded.init?.status).toBe(200);
    expect(cacheControlOf(loaded)).toBe("private, no-store");
    expect(loadClient).toHaveBeenCalledWith(args, CLIENT_ID);
    expect(loadForm).toHaveBeenCalledWith(args, {
      clientId: CLIENT_ID,
      formId: FORM_ID,
    });
  });

  it("answers 404 with the client for a form that is not found, marked not to be stored", async () => {
    // arrange
    const { args, loadForm } = routeArguments();
    loadForm.mockResolvedValue({ state: "not-found" });

    // act
    const loaded = await loader(args);

    // assert
    expect(loaded.data).toEqual({
      client: CLIENT,
      form: { state: "not-found" },
    });
    expect(loaded.init?.status).toBe(404);
    expect(cacheControlOf(loaded)).toBe("private, no-store");
  });

  it("leaves the 404 an unknown client raises alone", async () => {
    // arrange
    const { args, loadClient } = routeArguments();
    loadClient.mockRejectedValue(new Response("Not Found", { status: 404 }));

    // act
    const loading = loader(args);

    // assert
    await expect(loading).rejects.toMatchObject({ status: 404 });
  });

  it("answers the page with the headers of what it loaded", () => {
    // arrange
    const loaderHeaders = new Headers({ "Cache-Control": "private, no-store" });

    // act
    const answered = headers({ loaderHeaders } as Parameters<
      typeof headers
    >[0]);

    // assert
    expect(answered).toBe(loaderHeaders);
  });
});

describe("coach client check-in form page meta", () => {
  it.each([
    {
      name: "her form by her first name",
      loaderData: { client: CLIENT, form: FORM },
      title: "Ana’s check-in form | Evoa",
    },
    {
      name: "a form that is not found by no name",
      loaderData: { client: CLIENT, form: { state: "not-found" } },
      title: "Check-in form | Evoa",
    },
    {
      name: "a page that did not load by no name",
      loaderData: undefined,
      title: "Check-in form | Evoa",
    },
  ])("titles $name", ({ loaderData, title }) => {
    // arrange
    const args = { loaderData } as Parameters<typeof meta>[0];

    // act
    const descriptors = meta(args);

    // assert
    expect(descriptors).toEqual([{ title }]);
  });
});

function cacheControlOf(answer: { init?: ResponseInit | null }) {
  return new Headers(answer.init?.headers).get("Cache-Control");
}

function routeArguments() {
  const loadClient = vi.fn().mockResolvedValue(CLIENT);
  const loadForm = vi
    .fn<() => Promise<ClientSentCheckInFormView>>()
    .mockResolvedValue(FORM);
  const args = createRequestArgs({
    contexts: [
      contextEntry(clientsContext, {
        coachClientsController: { loadClient },
      } as unknown as ClientsFeature),
      contextEntry(checkInFormsContext, {
        coachCheckInFormsController: { loadClientCheckInForm: loadForm },
      } as unknown as CheckInFormsFeature),
    ],
    params: { clientId: CLIENT_ID, formId: FORM_ID },
  });

  return { args, loadClient, loadForm };
}
