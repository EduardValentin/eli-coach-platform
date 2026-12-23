// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  createMemoryRouter,
  RouterProvider,
  useLoaderData,
} from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { clientAction } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/client/own-check-in-form-submission";
import type { CheckInFormDraft } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-answers";
import type { OwnCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import type { OwnCheckInFormPageView } from "~/bounded-contexts/programs/check-in-forms/public/unfinished-check-in-form";
import {
  CHECK_IN_FORMS_API_PATHS,
  CLIENT_CHECK_IN_FORM_PATH,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import { CheckInFormScreen } from "./check-in-form-screen";

type User = ReturnType<typeof userEvent.setup>;

type SentRequest = {
  url: URL;
  contentType: string | null;
  body: {
    sendId: string;
    timeZone: string;
    answers: Record<string, unknown>;
    attachments: string[];
  };
};

type KeptRequest = { sendId: string; answers: Record<string, unknown> };

type Unfinished = OwnCheckInFormPageView["unfinished"];

const PROGRAM_PATH = "/client/program";
const CHECK_INS_PATH = "/client/checkins";
const SENT_FORMS_PATH = "/client/program/check-in-forms";
const HER_TIME_ZONE = "Europe/Bucharest";

const SEND_ID = "5f1c3a8e-7b2d-4e6f-9a0b-1c2d3e4f5a6b";

const OPEN: OwnCheckInFormView = {
  state: "form",
  now: "2026-12-08T12:00:00.000Z",
  dayOne: "2026-12-04T12:00:00.000Z",
  nextWeeklyCall: null,
  sentForms: [],
};

const SENT_FOR_THIS_PLAN_WEEK: OwnCheckInFormView = {
  ...OPEN,
  sentForms: [
    { weeklyCallId: null, planWeek: 1, sentAt: "2026-12-08T10:00:00.000Z" },
  ],
};

const SENT_FOR_THE_14_DECEMBER_CALL: OwnCheckInFormView = {
  ...OPEN,
  nextWeeklyCall: {
    id: "call-14-december",
    startsAt: "2026-12-14T08:00:00.000Z",
  },
  sentForms: [
    {
      weeklyCallId: "call-14-december",
      planWeek: 1,
      sentAt: "2026-12-08T10:00:00.000Z",
    },
  ],
};

const OVERALL = /^How did you feel overall\?/;
const ENERGY = /^How was your energy\?/;
const SLEEP = /^How did you sleep\?/;
const SESSIONS = /^Sessions done/;
const WENT_WELL = /^What went well\?/;
const WAS_HARD = /^What was hard or did not work\?/;
const PAIN = /^Any pain or discomfort\?/;
const WHERE = /^Where do you feel it\?/;
const WHEN = /^When do you feel it\?/;
const NUTRITION = /^How easy was the nutrition guidance to follow\?/;
const NUTRITION_COMMENT = /^Comment on nutrition/;
const ANYTHING_ELSE = /^Anything else for your coach\?/;

const SEND = "Send to my coach";
const SENDING = "Sending…";
const NOT_SENT =
  "Your check-in form was not sent. Check your connection and try again.";
const CONFIRMED = "Your coach has your check-in form";
const RATING_PROBLEM = "Choose a number from 1 to 5.";
const SESSIONS_PROBLEM = "Enter a whole number from 0 to 99.";
const MISSING_TEXT = "Write a few words.";
const MISSING_PAIN = "Choose yes or no.";
const SAVING = "Saving…";
const SAVED = "Saved";
const NOT_SAVED = "Not saved yet. We'll keep trying.";
const CHANGES_NOT_SAVED =
  "You already sent your check-in form, so these changes are not saved.";
const NOT_AVAILABLE =
  "This check-in form is not available, so these changes are not saved.";
const PROGRAM_PAGE = "Program page";
const DEBOUNCE_MS = 400;
const RETRY_MS = 15_000;

const EMPTY_ANSWERS: CheckInFormDraft = {
  overallFeeling: null,
  energy: null,
  sleep: null,
  sessionsDone: null,
  wentWell: "",
  wasHard: "",
  pain: null,
  painWhere: "",
  painWhen: "",
  nutritionEase: null,
  nutritionComment: "",
  anythingElse: "",
};

const KEPT_ANSWERS: CheckInFormDraft = {
  overallFeeling: 4,
  energy: 2,
  sleep: null,
  sessionsDone: 150,
  wentWell: "",
  wasHard: "Sleep on Tuesday.",
  pain: true,
  painWhere: "Left knee",
  painWhen: "On squats",
  nutritionEase: 3,
  nutritionComment: "",
  anythingElse: "Thanks for the plan.",
};

const VALID_ANSWERS = {
  overallFeeling: 4,
  energy: 3,
  sleep: 5,
  sessionsDone: 3,
  wentWell: "Kept every session.",
  wasHard: "Sleep on Tuesday.",
  pain: false,
  painWhere: "",
  painWhen: "",
  nutritionEase: 4,
  nutritionComment: "",
  anythingElse: "",
};

let sentRequests: SentRequest[] = [];
let keptRequests: KeptRequest[] = [];
let requestOrder: ("keep" | "send")[] = [];

function keepHandler(...responses: (() => Response | Promise<Response>)[]) {
  let index = 0;

  return http.put(
    `*${CHECK_IN_FORMS_API_PATHS.unfinished}`,
    async ({ request }) => {
      keptRequests.push((await request.json()) as KeptRequest);
      requestOrder.push("keep");
      const respond = responses[Math.min(index, responses.length - 1)];
      index += 1;

      return respond ? respond() : kept();
    },
  );
}

const server = setupServer(keepHandler());

function answerKeeps(...responses: (() => Response | Promise<Response>)[]) {
  server.use(keepHandler(...responses));
}

function kept() {
  return new HttpResponse(null, { status: 204 });
}

function answerSends(...responses: (() => Response | Promise<Response>)[]) {
  let index = 0;

  server.use(
    http.post(
      `*${CHECK_IN_FORMS_API_PATHS.submissions}`,
      async ({ request }) => {
        requestOrder.push("send");
        sentRequests.push({
          url: new URL(request.url),
          contentType: request.headers.get("Content-Type"),
          body: (await request.json()) as SentRequest["body"],
        });
        const respond = responses[Math.min(index, responses.length - 1)];
        index += 1;

        return respond ? respond() : HttpResponse.json({ status: "sent" });
      },
    ),
  );
}

function sent() {
  return HttpResponse.json({ status: "sent" });
}

function serverFailure() {
  return new HttpResponse("Internal Server Error", { status: 500 });
}

function pageViewOf(
  form: OwnCheckInFormView,
  unfinished: Unfinished = null,
): OwnCheckInFormPageView {
  return {
    form,
    sendId: form.state === "no-form" ? null : SEND_ID,
    unfinished,
  };
}

function CheckInFormRoute() {
  return (
    <CheckInFormScreen
      checkInCallsHref={CHECK_INS_PATH}
      programHref={PROGRAM_PATH}
      sentFormsHref={SENT_FORMS_PATH}
      view={useLoaderData<OwnCheckInFormPageView>()}
    />
  );
}

function renderScreen(
  form: OwnCheckInFormView,
  options: { unfinished?: Unfinished; formOnReload?: OwnCheckInFormView } = {},
) {
  const opened = pageViewOf(form, options.unfinished);
  const reloaded = pageViewOf(options.formOnReload ?? form, options.unfinished);
  const router = createMemoryRouter(
    [
      {
        Component: CheckInFormRoute,
        id: "check-in-form",
        loader: () => reloaded,
        path: CLIENT_CHECK_IN_FORM_PATH,
      },
      {
        Component: () => <p>{PROGRAM_PAGE}</p>,
        path: PROGRAM_PATH,
      },
      {
        action: frameworkModeAction(clientAction),
        path: CHECK_IN_FORMS_API_PATHS.submissions,
      },
    ],
    {
      hydrationData: { loaderData: { "check-in-form": opened } },
      initialEntries: [CLIENT_CHECK_IN_FORM_PATH],
    },
  );

  render(<RouterProvider router={router} />);

  return router;
}

function herTimeZoneIs(timeZone: string) {
  const actual = new Intl.DateTimeFormat().resolvedOptions();

  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    ...actual,
    timeZone,
  });
}

function question(name: RegExp): HTMLElement {
  return screen.getByRole("group", { name });
}

async function choose(user: User, name: RegExp, option: string) {
  await user.click(within(question(name)).getByRole("radio", { name: option }));
}

async function typeInto(user: User, name: RegExp, text: string) {
  const field = screen.getByRole("textbox", { name });
  await user.clear(field);
  await user.type(field, text);
}

async function typeSessions(user: User, text: string) {
  const field = screen.getByRole("spinbutton", { name: SESSIONS });
  await user.clear(field);
  if (text !== "") await user.type(field, text);
}

async function fillValidForm(user: User) {
  await choose(user, OVERALL, "4");
  await choose(user, ENERGY, "3");
  await choose(user, SLEEP, "5");
  await typeSessions(user, "3");
  await typeInto(user, WENT_WELL, "Kept every session.");
  await typeInto(user, WAS_HARD, "Sleep on Tuesday.");
  await choose(user, PAIN, "No");
  await choose(user, NUTRITION, "4");
}

async function send(user: User) {
  await user.click(screen.getByRole("button", { name: SEND }));
}

function sendButton(): HTMLElement | null {
  return screen.queryByRole("button", { name: SEND });
}

function expectEntriesKept() {
  expect(
    within(question(OVERALL)).getByRole("radio", { name: "4" }),
  ).toBeChecked();
  expect(screen.getByRole("spinbutton", { name: SESSIONS })).toHaveValue(3);
  expect(screen.getByRole("textbox", { name: WENT_WELL })).toHaveValue(
    "Kept every session.",
  );
  expect(
    within(question(PAIN)).getByRole("radio", { name: "No" }),
  ).toBeChecked();
}

function descriptionOf(element: HTMLElement): string {
  return (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter((id) => id !== "")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");
}

function visibleSaveLine(text: string): HTMLElement | null {
  return (
    screen
      .queryAllByText(text)
      .find((element) => element.closest('[role="status"]') === null) ?? null
  );
}

function saveAnnouncer(): HTMLElement | undefined {
  return screen
    .queryAllByRole("status")
    .find(
      (region) =>
        region.classList.contains("sr-only") && region.closest("form") === null,
    );
}

function settle(ms: number) {
  return act(() => new Promise((resolve) => setTimeout(resolve, ms)));
}

function precedes(first: HTMLElement, second: HTMLElement): boolean {
  return Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  );
});

beforeEach(() => {
  herTimeZoneIs(HER_TIME_ZONE);
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  sentRequests = [];
  keptRequests = [];
  requestOrder = [];
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

describe("the check-in form", () => {
  it("asks the twelve answers and nothing about her cycle, body weight or measurements", async () => {
    // arrange
    const user = userEvent.setup();
    renderScreen(OPEN);

    // act
    await choose(user, PAIN, "Yes");

    // assert
    const form = screen.getByRole("form", { name: "Check-in form" });
    expect(within(form).getAllByRole("radiogroup")).toHaveLength(5);
    expect(within(form).getAllByRole("spinbutton")).toHaveLength(1);
    expect(within(form).getAllByRole("textbox")).toHaveLength(6);
    expect(form).not.toHaveTextContent(/cycle|period|\bweight\b|measurement/i);
    expect(form.querySelectorAll('input[type="file"]')).toHaveLength(1);
  });

  it("names every question, groups each 1-to-5 answer and the pain answer, and marks the required ones", async () => {
    // arrange
    const user = userEvent.setup();
    renderScreen(OPEN);

    // act
    await choose(user, PAIN, "Yes");

    // assert
    for (const [name, ends] of [
      [OVERALL, "Very low Great"],
      [ENERGY, "Very low Very high"],
      [SLEEP, "Very badly Very well"],
      [NUTRITION, "Very hard Very easy"],
    ] as const) {
      expect(question(name)).toHaveAccessibleDescription(ends);
      expect(
        within(question(name)).getByRole("radiogroup", { name }),
      ).toBeRequired();
      expect(
        within(question(name))
          .getAllByRole("radio")
          .map((option) => option.textContent),
      ).toEqual(["1", "2", "3", "4", "5"]);
    }
    expect(
      within(question(PAIN))
        .getAllByRole("radio")
        .map((option) => option.textContent),
    ).toEqual(["Yes", "No"]);
    expect(within(question(PAIN)).getByRole("radiogroup")).toBeRequired();
    expect(screen.getByRole("spinbutton", { name: SESSIONS })).toBeRequired();
    for (const name of [WENT_WELL, WAS_HARD, WHERE, WHEN]) {
      expect(screen.getByRole("textbox", { name })).toBeRequired();
    }
    for (const name of [NUTRITION_COMMENT, ANYTHING_ELSE]) {
      expect(screen.getByRole("textbox", { name })).not.toBeRequired();
    }
  });

  it("shows no planned number of sessions", () => {
    // arrange
    renderScreen(OPEN);

    // act
    const sessions = screen.getByRole("spinbutton", { name: SESSIONS });

    // assert
    expect(sessions).toHaveValue(null);
    expect(sessions).toHaveAccessibleDescription(
      "The number of training sessions you did since your last check-in form.",
    );
    expect(document.body).not.toHaveTextContent(/planned|\bof \d+\b/i);
  });

  it("brings in where and when right after the pain answer on yes and takes them away on no", async () => {
    // arrange
    const user = userEvent.setup();
    renderScreen(OPEN);
    expect(screen.queryByRole("textbox", { name: WHERE })).toBeNull();

    // act
    await choose(user, PAIN, "Yes");
    const where = screen.getByRole("textbox", { name: WHERE });
    const when = screen.getByRole("textbox", { name: WHEN });
    const shownInOrder =
      precedes(question(PAIN), where) &&
      precedes(where, when) &&
      precedes(when, question(NUTRITION));
    await choose(user, PAIN, "No");

    // assert
    expect(shownInOrder).toBe(true);
    expect(screen.queryByRole("textbox", { name: WHERE })).toBeNull();
    expect(screen.queryByRole("textbox", { name: WHEN })).toBeNull();
  });

  it("explains every problem at its own field at once, keeps every entry and moves focus to the first field with a problem", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(sent);
    renderScreen(OPEN);
    await choose(user, ENERGY, "3");
    await typeInto(user, WENT_WELL, "Kept every session.");

    // act
    await send(user);

    // assert
    expect(question(OVERALL)).toHaveAccessibleDescription(
      `Very low Great ${RATING_PROBLEM}`,
    );
    expect(question(SLEEP)).toHaveAccessibleDescription(
      `Very badly Very well ${RATING_PROBLEM}`,
    );
    expect(question(NUTRITION)).toHaveAccessibleDescription(
      `Very hard Very easy ${RATING_PROBLEM}`,
    );
    expect(question(PAIN)).toHaveAccessibleDescription(MISSING_PAIN);
    expect(
      screen.getByRole("spinbutton", { name: SESSIONS }),
    ).toHaveAccessibleDescription(
      `The number of training sessions you did since your last check-in form. ${SESSIONS_PROBLEM}`,
    );
    expect(
      screen.getByRole("textbox", { name: WAS_HARD }),
    ).toHaveAccessibleDescription(MISSING_TEXT);
    expect(screen.getByRole("textbox", { name: WAS_HARD })).toBeInvalid();
    expect(question(ENERGY)).toHaveAccessibleDescription("Very low Very high");
    expect(
      screen.getByRole("textbox", { name: WENT_WELL }),
    ).not.toHaveAccessibleDescription();
    expect(
      within(question(ENERGY)).getByRole("radio", { name: "3" }),
    ).toBeChecked();
    expect(screen.getByRole("textbox", { name: WENT_WELL })).toHaveValue(
      "Kept every session.",
    );
    expect(
      within(question(OVERALL)).getByRole("radio", { name: "1" }),
    ).toHaveFocus();
    expect(sentRequests).toEqual([]);
  });

  it("asks for where and when at the empty one when pain is yes, and for neither when pain is no", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(sent);
    renderScreen(OPEN);
    await fillValidForm(user);
    await choose(user, PAIN, "Yes");
    await typeInto(user, WHERE, "Left knee");

    // act
    await send(user);
    const askedForWhen = screen.getByRole("textbox", { name: WHEN });
    const whenDescription = descriptionOf(askedForWhen);
    const whereDescription = descriptionOf(
      screen.getByRole("textbox", { name: WHERE }),
    );
    const focusedAfterRefusal = document.activeElement;
    await choose(user, PAIN, "No");
    await send(user);

    // assert
    expect(whenDescription).toBe(MISSING_TEXT);
    expect(whereDescription).toBe("");
    expect(focusedAfterRefusal).toBe(askedForWhen);
    await screen.findByText(CONFIRMED);
    expect(sentRequests.map(({ body }) => body.answers)).toEqual([
      { ...VALID_ANSWERS, pain: false, painWhere: "", painWhen: "" },
    ]);
  });

  it("explains 2.5 sessions at the field and sends 1e1 as 10 and 007 as 7", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(serverFailure, sent);
    renderScreen(OPEN);
    await fillValidForm(user);
    await typeSessions(user, "2.5");

    // act
    await send(user);
    const sessions = screen.getByRole("spinbutton", { name: SESSIONS });
    const refusedDescription = descriptionOf(sessions);
    const focusedAfterRefusal = document.activeElement;
    await typeSessions(user, "1e1");
    await send(user);
    await screen.findByText(NOT_SENT);
    await typeSessions(user, "007");
    await send(user);

    // assert
    expect(refusedDescription).toBe(
      `The number of training sessions you did since your last check-in form. ${SESSIONS_PROBLEM}`,
    );
    expect(focusedAfterRefusal).toBe(sessions);
    await screen.findByText(CONFIRMED);
    expect(sentRequests.map(({ body }) => body.answers.sessionsDone)).toEqual([
      10, 7,
    ]);
  });

  it("sends -0 sessions as 0 and asks for sessions done when the field is empty", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(sent);
    renderScreen(OPEN);
    await fillValidForm(user);
    await typeSessions(user, "");

    // act
    await send(user);
    const emptyDescription = descriptionOf(
      screen.getByRole("spinbutton", { name: SESSIONS }),
    );
    await typeSessions(user, "-0");
    await send(user);

    // assert
    expect(emptyDescription).toBe(
      `The number of training sessions you did since your last check-in form. ${SESSIONS_PROBLEM}`,
    );
    await screen.findByText(CONFIRMED);
    expect(sentRequests.map(({ body }) => body.answers.sessionsDone)).toEqual([
      0,
    ]);
  });

  it("sends her answers, her time zone and one send identity as JSON to the submissions address, with no answer in any address", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(sent);
    const router = renderScreen(OPEN);
    await fillValidForm(user);

    // act
    await send(user);

    // assert
    await screen.findByText(CONFIRMED);
    expect(sentRequests).toHaveLength(1);
    const [request] = sentRequests;
    expect(request?.url.pathname).toBe(CHECK_IN_FORMS_API_PATHS.submissions);
    expect(request?.url.search).toBe("");
    expect(request?.contentType).toContain("application/json");
    expect(request?.body).toEqual({
      sendId: SEND_ID,
      timeZone: HER_TIME_ZONE,
      answers: VALID_ANSWERS,
      attachments: [],
    });
    expect(router.state.location.pathname).toBe(CLIENT_CHECK_IN_FORM_PATH);
    expect(router.state.location.search).toBe("");
    expect(router.state.location.hash).toBe("");
  });

  it("shows that her coach has her form, with a link to /client/checkins and no way to start another form", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(sent);
    renderScreen(OPEN);
    await fillValidForm(user);

    // act
    await send(user);

    // assert
    const confirmation = await screen.findByRole("status");
    await within(confirmation).findByText(CONFIRMED);
    expect(confirmation).toHaveTextContent(
      "Want to talk it through? Ask for a check-in call.",
    );
    expect(
      within(confirmation).getByRole("link", { name: "Go to check-in calls" }),
    ).toHaveAttribute("href", CHECK_INS_PATH);
    expect(
      within(confirmation).getByRole("link", {
        name: "See your sent check-in forms",
      }),
    ).toHaveAttribute("href", SENT_FORMS_PATH);
    expect(
      screen.getAllByRole("link").map((link) => link.textContent?.trim()),
    ).toEqual([
      "Program",
      "Go to check-in calls",
      "See your sent check-in forms",
    ]);
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows the server's problems at their fields and keeps every entry", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(() =>
      HttpResponse.json(
        {
          status: "invalid",
          problems: [
            { field: "sleep", message: RATING_PROBLEM },
            { field: "wentWell", message: "Use 2,000 characters or fewer." },
          ],
        },
        { status: 422 },
      ),
    );
    renderScreen(OPEN);
    await fillValidForm(user);

    // act
    await send(user);

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("textbox", { name: WENT_WELL }),
      ).toHaveAccessibleDescription("Use 2,000 characters or fewer."),
    );
    expect(question(SLEEP)).toHaveAccessibleDescription(
      `Very badly Very well ${RATING_PROBLEM}`,
    );
    expect(
      within(question(SLEEP)).getByRole("radio", { name: "1" }),
    ).toHaveFocus();
    expectEntriesKept();
    expect(screen.queryByText(CONFIRMED)).toBeNull();
  });

  it.each([
    ["the server fails", serverFailure],
    ["the connection drops", () => HttpResponse.error()],
    [
      "the answer is a refusal of the request",
      () => HttpResponse.json({ status: "malformed" }, { status: 400 }),
    ],
    [
      "the answer is unreadable",
      () =>
        new HttpResponse("<html>not json</html>", {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
    ],
  ])(
    "tells her the form was not sent and keeps every entry when %s",
    async (_case, failure) => {
      // arrange
      const user = userEvent.setup();
      answerSends(failure);
      renderScreen(OPEN);
      await fillValidForm(user);

      // act
      await send(user);

      // assert
      expect(await screen.findByRole("alert")).toHaveTextContent(NOT_SENT);
      expectEntriesKept();
      expect(sendButton()).toBeEnabled();
      expect(screen.queryByText(CONFIRMED)).toBeNull();
    },
  );

  it("stores the form once when she sends again after a failure, with the same send identity", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(serverFailure, sent);
    renderScreen(OPEN);
    await fillValidForm(user);
    await send(user);
    await screen.findByText(NOT_SENT);

    // act
    await send(user);

    // assert
    await screen.findByText(CONFIRMED);
    const [first, second] = sentRequests;
    expect(sentRequests).toHaveLength(2);
    expect(second?.body.sendId).toBe(first?.body.sendId);
  });

  it("tells her this turn's form is already sent, with when she can send next, and keeps every entry", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(() =>
      HttpResponse.json(
        {
          status: "already-sent",
          nextSend: { kind: "plan-week", day: "2026-12-11" },
        },
        { status: 409 },
      ),
    );
    renderScreen(OPEN);
    await fillValidForm(user);

    // act
    await send(user);

    // assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You already sent your check-in form, so this one was not sent. You can send the next one from 11 December.",
    );
    expectEntriesKept();
    expect(sendButton()).toBeInTheDocument();
  });

  it("tells her this turn's form is already sent, with no next send when there is none, and keeps every entry", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(() =>
      HttpResponse.json(
        { status: "already-sent", nextSend: null },
        { status: 409 },
      ),
    );
    renderScreen(OPEN);
    await fillValidForm(user);

    // act
    await send(user);

    // assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /^You already sent your check-in form, so this one was not sent\.$/,
    );
    expectEntriesKept();
    expect(sendButton()).toBeInTheDocument();
  });

  it("sends once when she activates the send control twice", async () => {
    // arrange
    const user = userEvent.setup();
    let answer: (response: Response) => void = () => {};
    answerSends(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    renderScreen(OPEN);
    await fillValidForm(user);

    // act
    await user.dblClick(screen.getByRole("button", { name: SEND }));
    const whileSending = await screen.findByRole("button", { name: SENDING });
    const disabledWhileSending = whileSending.getAttribute("aria-disabled");
    await user.click(whileSending);
    await user.keyboard("{Enter}");
    answer(sent());

    // assert
    expect(disabledWhileSending).toBe("true");
    await screen.findByText(CONFIRMED);
    expect(sentRequests).toHaveLength(1);
  });

  it.each([
    ["the send fails", serverFailure],
    [
      "her turn's form is already sent",
      () =>
        HttpResponse.json(
          {
            status: "already-sent",
            nextSend: { kind: "plan-week", day: "2026-12-11" },
          },
          { status: 409 },
        ),
    ],
  ])(
    "keeps keyboard focus on the send control while sending and after %s",
    async (_case, refusal) => {
      // arrange
      const user = userEvent.setup();
      let answer: (response: Response) => void = () => {};
      answerSends(
        () =>
          new Promise<Response>((resolve) => {
            answer = resolve;
          }),
      );
      renderScreen(OPEN);
      await fillValidForm(user);
      sendButton()?.focus();

      // act
      await user.keyboard("{Enter}");
      const whileSending = await screen.findByRole("button", { name: SENDING });
      const focusedWhileSending = whileSending.matches(":focus:enabled");
      answer(await refusal());
      await screen.findByRole("alert");

      // assert
      expect(focusedWhileSending).toBe(true);
      expect(screen.getByRole("button", { name: SEND })).toHaveFocus();
    },
  );

  it("posts rather than gets, so a send before the page is ready puts no answer in an address", () => {
    // arrange
    renderScreen(OPEN);

    // act
    const form = screen.getByRole("form", { name: "Check-in form" });

    // assert
    expect(form).toHaveAttribute("method", "post");
  });

  it("writes nothing to the browser's local or session storage", async () => {
    // arrange
    const user = userEvent.setup();
    const written = vi.spyOn(Storage.prototype, "setItem");
    answerSends(serverFailure, sent);
    renderScreen(OPEN);
    await fillValidForm(user);

    // act
    await send(user);
    await screen.findByText(NOT_SENT);
    await send(user);
    await screen.findByText(CONFIRMED);

    // assert
    expect(written).not.toHaveBeenCalled();
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });

  it.each([
    [
      "her weekly check-in call",
      SENT_FOR_THE_14_DECEMBER_CALL,
      "You can send the next one after your check-in call on Monday, 14 December 2026 at 10:00 AM — Europe/Bucharest (GMT+2).",
    ],
    [
      "her plan week",
      SENT_FOR_THIS_PLAN_WEEK,
      "You can send the next one from 11 December.",
    ],
  ])(
    "shows no fields and no send control, and when she can send next, while her turn's form is sent for %s",
    async (_case, view, nextSend) => {
      // arrange
      renderScreen(view);

      // act
      const title = await screen.findByText("Your check-in form is sent");

      // assert
      expect(title).toBeInTheDocument();
      expect(screen.getByText(nextSend)).toBeInTheDocument();
      expect(screen.queryByRole("radiogroup")).toBeNull();
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
      expect(
        screen.getAllByRole("link").map((link) => link.textContent?.trim()),
      ).toEqual(["Program", "See your sent check-in forms"]);
      expect(
        screen.getByRole("link", { name: "See your sent check-in forms" }),
      ).toHaveAttribute("href", SENT_FORMS_PATH);
    },
  );

  it("shows that there is no form yet, without fields or a send control, before publication", () => {
    // arrange
    renderScreen({ state: "no-form" });

    // act
    const title = screen.getByText("No check-in form yet");

    // assert
    expect(title).toBeInTheDocument();
    expect(
      screen.getByText(
        "You can send your first check-in form once your coach publishes your program.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(
      screen.getAllByRole("link").map((link) => link.textContent?.trim()),
    ).toEqual(["Program"]);
  });

  it("is operated by keyboard alone in reading order", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(sent);
    renderScreen(OPEN);
    const focused: string[] = [];
    const note = () =>
      focused.push(
        `${document.activeElement?.getAttribute("role") ?? document.activeElement?.tagName.toLowerCase()}:${document.activeElement?.textContent?.trim() ?? ""}`,
      );

    // act
    await user.tab();
    note();
    await user.tab();
    note();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight} ");
    await user.tab();
    note();
    await user.keyboard("{ArrowRight}{ArrowRight} ");
    await user.tab();
    note();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight} ");
    await user.tab();
    note();
    await user.keyboard("3");
    await user.tab();
    note();
    await user.keyboard("Kept every session.");
    await user.tab();
    note();
    await user.keyboard("Sleep on Tuesday.");
    await user.tab();
    note();
    await user.keyboard("{ArrowRight} ");
    await user.tab();
    note();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight} ");
    await user.tab();
    note();
    await user.tab();
    note();
    await user.tab();
    note();
    await user.tab();
    note();
    await user.keyboard("{Enter}");

    // assert
    expect(focused).toEqual([
      "a:Program",
      "radio:1",
      "radio:1",
      "radio:1",
      "input:",
      "textarea:",
      "textarea:",
      "radio:Yes",
      "radio:1",
      "textarea:",
      "textarea:",
      "input:",
      `button:${SEND}`,
    ]);
    await screen.findByText(CONFIRMED);
    expect(sentRequests.map(({ body }) => body.answers)).toEqual([
      VALID_ANSWERS,
    ]);
  });

  it("has one h1 and announces the confirmation", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(sent);
    renderScreen(OPEN);
    const [status] = screen.getAllByRole("status");
    const emptyBeforeSending = status.textContent;
    await fillValidForm(user);

    // act
    await send(user);

    // assert
    expect(emptyBeforeSending).toBe("");
    await within(status).findByText(CONFIRMED);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "Check-in form",
    ]);
    expect(headings[0]).toHaveFocus();
  });
});

describe("her unfinished check-in form", () => {
  it("keeps her answers with one save to her account while she types, and says saved once", async () => {
    // arrange
    const user = userEvent.setup();
    renderScreen(OPEN);
    const announcedBefore = saveAnnouncer()?.textContent;

    // act
    await typeInto(user, WENT_WELL, "Kept every session.");
    const savingShown = visibleSaveLine(SAVING) !== null;
    await waitFor(() => expect(visibleSaveLine(SAVED)).not.toBeNull());
    const announcedAfterTheFirstSave = saveAnnouncer()?.textContent;
    await choose(user, ENERGY, "3");
    await waitFor(() => expect(keptRequests).toHaveLength(2));
    await waitFor(() => expect(visibleSaveLine(SAVED)).not.toBeNull());

    // assert
    expect(announcedBefore).toBe("");
    expect(savingShown).toBe(true);
    expect(keptRequests[0]).toEqual({
      sendId: SEND_ID,
      answers: { ...EMPTY_ANSWERS, wentWell: "Kept every session." },
    });
    expect(keptRequests[1]?.answers).toEqual({
      ...EMPTY_ANSWERS,
      wentWell: "Kept every session.",
      energy: 3,
    });
    expect(announcedAfterTheFirstSave).toBe(SAVED);
    expect(saveAnnouncer()).toHaveTextContent(new RegExp(`^${SAVED}$`));
    expect(saveAnnouncer()?.textContent).toBe(announcedAfterTheFirstSave);
  });

  it("tells her once that her answers are not saved yet, keeps her entry, and says saved when a retry 15 seconds on succeeds", async () => {
    // arrange
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    answerKeeps(serverFailure, serverFailure, kept);
    renderScreen(OPEN);

    // act
    await typeInto(user, WENT_WELL, "Kept every session.");
    await waitFor(() => expect(visibleSaveLine(NOT_SAVED)).not.toBeNull());
    const announcedOnTheFailure = saveAnnouncer()?.textContent;
    await act(() => vi.advanceTimersByTimeAsync(RETRY_MS));
    await waitFor(() => expect(keptRequests).toHaveLength(2));
    const lineAfterAFailedRetry = visibleSaveLine(NOT_SAVED);
    const announcedAfterAFailedRetry = saveAnnouncer()?.textContent;
    await act(() => vi.advanceTimersByTimeAsync(RETRY_MS));

    // assert
    expect(announcedOnTheFailure).toBe(NOT_SAVED);
    expect(lineAfterAFailedRetry).not.toBeNull();
    expect(announcedAfterAFailedRetry).toBe(announcedOnTheFailure);
    expect(screen.getByRole("textbox", { name: WENT_WELL })).toHaveValue(
      "Kept every session.",
    );
    await waitFor(() => expect(visibleSaveLine(SAVED)).not.toBeNull());
    expect(saveAnnouncer()).toHaveTextContent(new RegExp(`^${SAVED}$`));
    expect(keptRequests).toHaveLength(3);
  });

  it("opens with her kept answers in place, the pain follow-up open, no problem shown, saved, and no save made", async () => {
    // arrange
    const unfinished = { answers: KEPT_ANSWERS, files: [] };

    // act
    renderScreen(OPEN, { unfinished });
    await settle(DEBOUNCE_MS + 100);

    // assert
    expect(
      within(question(OVERALL)).getByRole("radio", { name: "4" }),
    ).toBeChecked();
    expect(
      within(question(ENERGY)).getByRole("radio", { name: "2" }),
    ).toBeChecked();
    expect(
      within(question(SLEEP)).queryByRole("radio", { checked: true }),
    ).toBeNull();
    expect(screen.getByRole("spinbutton", { name: SESSIONS })).toHaveValue(150);
    expect(screen.getByRole("textbox", { name: WENT_WELL })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: WAS_HARD })).toHaveValue(
      "Sleep on Tuesday.",
    );
    expect(
      within(question(PAIN)).getByRole("radio", { name: "Yes" }),
    ).toBeChecked();
    expect(screen.getByRole("textbox", { name: WHERE })).toHaveValue(
      "Left knee",
    );
    expect(screen.getByRole("textbox", { name: WHEN })).toHaveValue(
      "On squats",
    );
    expect(
      within(question(NUTRITION)).getByRole("radio", { name: "3" }),
    ).toBeChecked();
    expect(screen.getByRole("textbox", { name: ANYTHING_ELSE })).toHaveValue(
      "Thanks for the plan.",
    );
    expect(document.body).not.toHaveTextContent(
      new RegExp(`${RATING_PROBLEM}|${SESSIONS_PROBLEM}|${MISSING_TEXT}`),
    );
    expect(visibleSaveLine(SAVED)).not.toBeNull();
    expect(saveAnnouncer()?.textContent).toBe("");
    expect(keptRequests).toEqual([]);
  });

  it("brings back where and when empty, as saved, when she turns her kept pain answer to no and back to yes", async () => {
    // arrange
    const user = userEvent.setup();
    renderScreen(OPEN, { unfinished: { answers: KEPT_ANSWERS, files: [] } });

    // act
    await choose(user, PAIN, "No");
    await settle(DEBOUNCE_MS + 100);
    await choose(user, PAIN, "Yes");
    await settle(DEBOUNCE_MS + 100);

    // assert
    expect(screen.getByRole("textbox", { name: WHERE })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: WHEN })).toHaveValue("");
    expect(keptRequests.at(-1)?.answers).toMatchObject({
      pain: true,
      painWhere: "",
      painWhen: "",
    });
  });

  it("shows the problems of her kept answers when she sends them", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(sent);
    renderScreen(OPEN, { unfinished: { answers: KEPT_ANSWERS, files: [] } });

    // act
    await send(user);

    // assert
    expect(question(SLEEP)).toHaveAccessibleDescription(
      `Very badly Very well ${RATING_PROBLEM}`,
    );
    expect(
      screen.getByRole("spinbutton", { name: SESSIONS }),
    ).toHaveAccessibleDescription(
      `The number of training sessions you did since your last check-in form. ${SESSIONS_PROBLEM}`,
    );
    expect(
      screen.getByRole("textbox", { name: WENT_WELL }),
    ).toHaveAccessibleDescription(MISSING_TEXT);
    expect(sentRequests).toEqual([]);
  });

  it("makes no save after her send when she sends within 400 ms of a change, and confirms with no alert", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(sent);
    renderScreen(OPEN);
    await fillValidForm(user);

    // act
    await send(user);
    await screen.findByText(CONFIRMED);
    await settle(DEBOUNCE_MS + 100);

    // assert
    expect(requestOrder.at(-1)).toBe("send");
    expect(requestOrder.filter((kind) => kind === "send")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("saves what she types while her send is on the way when the send fails", async () => {
    // arrange
    const user = userEvent.setup();
    let answerSend: (response: Response) => void = () => {};
    answerSends(
      () =>
        new Promise<Response>((resolve) => {
          answerSend = resolve;
        }),
    );
    renderScreen(OPEN);
    await fillValidForm(user);
    await send(user);

    // act
    await typeInto(user, ANYTHING_ELSE, "Back on Monday.");
    answerSend(serverFailure());
    await screen.findByText(NOT_SENT);
    await settle(DEBOUNCE_MS + 100);

    // assert
    expect(keptRequests.at(-1)?.answers).toMatchObject({
      anythingElse: "Back on Monday.",
    });
  });

  it("does not tell her the changes are not saved when her own send was stored but its answer was lost, and confirms when she sends again", async () => {
    // arrange
    const user = userEvent.setup();
    answerKeeps(() =>
      requestOrder.includes("send")
        ? HttpResponse.json({ status: "already-sent" }, { status: 409 })
        : kept(),
    );
    answerSends(serverFailure, sent);
    renderScreen(OPEN);
    await fillValidForm(user);
    await send(user);
    await screen.findByText(NOT_SENT);
    await waitFor(() => expect(requestOrder.at(-1)).toBe("keep"));
    await settle(100);

    // assert
    expect(screen.queryByText(CHANGES_NOT_SAVED)).toBeNull();
    expect(screen.getAllByRole("alert")).toHaveLength(1);

    // act
    await send(user);

    // assert
    expect(await screen.findByText(CONFIRMED)).toBeInTheDocument();
    expect(screen.queryByText(CHANGES_NOT_SAVED)).toBeNull();
  });

  it("tells her the changes are not saved when this form was sent elsewhere, keeps her entries and saves no more", async () => {
    // arrange
    const user = userEvent.setup();
    answerKeeps(() =>
      HttpResponse.json({ status: "already-sent" }, { status: 409 }),
    );
    renderScreen(OPEN);
    await typeInto(user, WENT_WELL, "Kept every session.");

    // act
    const alert = await screen.findByRole("alert");
    await typeInto(user, WAS_HARD, "Sleep on Tuesday.");
    await settle(DEBOUNCE_MS + 100);

    // assert
    expect(alert).toHaveTextContent(new RegExp(`^${CHANGES_NOT_SAVED}$`));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: WENT_WELL })).toHaveValue(
      "Kept every session.",
    );
    expect(screen.getByRole("textbox", { name: WAS_HARD })).toHaveValue(
      "Sleep on Tuesday.",
    );
    expect(visibleSaveLine(SAVED)).toBeNull();
    expect(visibleSaveLine(SAVING)).toBeNull();
    expect(keptRequests).toHaveLength(1);
    expect(sendButton()).toBeEnabled();
  });

  it("tells her when she can send next when the refreshed form shows this turn's form sent, and keeps the fields", async () => {
    // arrange
    const user = userEvent.setup();
    answerKeeps(() =>
      HttpResponse.json({ status: "already-sent" }, { status: 409 }),
    );
    renderScreen(OPEN, { formOnReload: SENT_FOR_THIS_PLAN_WEEK });

    // act
    await typeInto(user, WENT_WELL, "Kept every session.");

    // assert
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        `${CHANGES_NOT_SAVED} You can send the next one from 11 December.`,
      ),
    );
    expect(screen.getByRole("textbox", { name: WENT_WELL })).toHaveValue(
      "Kept every session.",
    );
    expect(screen.queryByText("Your check-in form is sent")).toBeNull();
  });

  it("tells her the form is not available when a save is refused for that", async () => {
    // arrange
    const user = userEvent.setup();
    answerKeeps(() =>
      HttpResponse.json({ status: "unavailable" }, { status: 403 }),
    );
    renderScreen(OPEN);

    // act
    await typeInto(user, WENT_WELL, "Kept every session.");

    // assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      new RegExp(`^${NOT_AVAILABLE}$`),
    );
    expect(screen.getByRole("textbox", { name: WENT_WELL })).toHaveValue(
      "Kept every session.",
    );
  });

  it("still saves her last change when she leaves the page within 400 ms of it", async () => {
    // arrange
    const user = userEvent.setup();
    const router = renderScreen(OPEN);

    // act
    await user.type(screen.getByRole("textbox", { name: WENT_WELL }), "K");
    await act(() => router.navigate(PROGRAM_PATH));

    // assert
    expect(screen.getByText(PROGRAM_PAGE)).toBeInTheDocument();
    await waitFor(
      () =>
        expect(keptRequests.map(({ answers }) => answers.wentWell)).toEqual([
          "K",
        ]),
      { timeout: DEBOUNCE_MS / 2 },
    );
  });

  it("writes nothing to the browser's storage after a failed save or a kept one", async () => {
    // arrange
    const user = userEvent.setup();
    const written = vi.spyOn(Storage.prototype, "setItem");
    answerKeeps(serverFailure, kept);
    renderScreen(OPEN);

    // act
    await typeInto(user, WENT_WELL, "Kept every session.");
    await waitFor(() => expect(visibleSaveLine(NOT_SAVED)).not.toBeNull());
    const storedAfterTheFailure = localStorage.length + sessionStorage.length;
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(visibleSaveLine(SAVED)).not.toBeNull());

    // assert
    expect(storedAfterTheFailure).toBe(0);
    expect(written).not.toHaveBeenCalled();
    expect(localStorage.length === 0 && sessionStorage.length === 0).toBe(true);
  });

  it.each([
    ["the no-form notice", { state: "no-form" } as const],
    ["the sent notice", SENT_FOR_THIS_PLAN_WEEK],
  ])("has no save line on %s", (_case, form) => {
    // arrange
    renderScreen(form);

    // act
    const announcer = saveAnnouncer();

    // assert
    expect(announcer).toBeUndefined();
    expect(visibleSaveLine(SAVED)).toBeNull();
  });

  it("has no save line on the confirmation", async () => {
    // arrange
    const user = userEvent.setup();
    answerSends(sent);
    renderScreen(OPEN);
    await fillValidForm(user);
    await waitFor(() => expect(visibleSaveLine(SAVED)).not.toBeNull());

    // act
    await send(user);
    await screen.findByText(CONFIRMED);

    // assert
    expect(saveAnnouncer()).toBeUndefined();
    expect(visibleSaveLine(SAVED)).toBeNull();
    expect(visibleSaveLine(SAVING)).toBeNull();
  });
});
