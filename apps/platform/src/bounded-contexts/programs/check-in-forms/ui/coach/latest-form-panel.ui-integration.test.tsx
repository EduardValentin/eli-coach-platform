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
import type { ComponentProps } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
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
import { configureAxe } from "vitest-axe";

import { clientAction as recordOpening } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/coach/coach-check-in-form-opening";
import {
  clientLoader as readLatestForm,
  shouldRevalidate as latestFormIsReadOnOpening,
} from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/coach/coach-latest-check-in-form";
import type { ClientLatestCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import {
  COACH_CHECK_IN_FORM_OPENING_API_ROUTE,
  COACH_LATEST_CHECK_IN_FORM_API_ROUTE,
  coachCheckInFormOpeningPath,
  coachLatestCheckInFormPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import {
  frameworkModeAction,
  frameworkModeLoader,
} from "~/composition-root/test-support/framework-mode-action";
import { viewerIsIn } from "~test-support/program-reader";

import { LatestFormPanel } from "./latest-form-panel";
import { useLatestFormPanel } from "./use-latest-form-panel";

type PanelProps = ComponentProps<typeof LatestFormPanel>;
type Presentation = PanelProps["presentation"];
type PanelClient = PanelProps["client"];
type SentForm = Extract<ClientLatestCheckInFormView, { state: "form" }>;
type Answer = () => Response | Promise<Response>;
type User = ReturnType<typeof userEvent.setup>;

const axe = configureAxe({ rules: { "color-contrast": { enabled: false } } });

const PANEL_NAME = "Latest check-in form";
const LOADING = "Loading the check-in form…";
const READ_FAILED = "The check-in form could not be loaded.";

const CLIENT: PanelClient = {
  clientId: "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11",
  firstName: "Ana",
  gender: "female",
};

const NONE_SENT: { gender: PanelClient["gender"]; line: string }[] = [
  { gender: "female", line: "She has not sent a check-in form yet." },
  { gender: "male", line: "He has not sent a check-in form yet." },
  {
    gender: "prefer_not_to_say",
    line: "They have not sent a check-in form yet.",
  },
];

const FORM: SentForm = {
  state: "form",
  formId: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  sentAt: "2026-12-08T16:42:00.000Z",
  answers: {
    overallFeeling: 4,
    energy: 3,
    sleep: 5,
    sessionsDone: 3,
    wentWell: "Every session done.",
    wasHard: "Early mornings.",
    pain: true,
    painWhere: "Left knee",
    painWhen: "Going down stairs",
    nutritionEase: 2,
    nutritionComment: null,
    anythingElse: "Away next week.",
  },
  files: [
    { id: "photo-1", kind: "image", name: "page-1.png", sizeBytes: 943_718 },
    { id: "pdf-1", kind: "pdf", name: "log-week-10.pdf", sizeBytes: 2_516_582 },
  ],
};

const FORM_WITHOUT_PAIN: SentForm = {
  ...FORM,
  answers: { ...FORM.answers, pain: false, painWhere: null, painWhen: null },
};

const NEWER_FORM: SentForm = {
  ...FORM_WITHOUT_PAIN,
  formId: "7b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  sentAt: "2026-12-22T09:05:00.000Z",
};

const PARTS = [
  "Pain reported",
  "How the week felt",
  "Training",
  "Nutrition and notes",
  "Log pages",
];

let latestFormReads = 0;
const recordedOpenings: string[] = [];
const server = setupServer();

function answerLatestForm(answer: Answer) {
  server.use(
    http.get(`*${coachLatestCheckInFormPath(CLIENT.clientId)}`, () => {
      latestFormReads += 1;

      return answer();
    }),
  );
}

function answerOpenings(answer: Answer) {
  server.use(
    http.post(`*/${COACH_CHECK_IN_FORM_OPENING_API_ROUTE}`, ({ request }) => {
      recordedOpenings.push(new URL(request.url).pathname);

      return answer();
    }),
  );
}

function sent(view: ClientLatestCheckInFormView): Answer {
  return () => HttpResponse.json(view);
}

const FAILURES: { failure: string; answer: Answer }[] = [
  {
    failure: "the server fails",
    answer: () => new HttpResponse(null, { status: 500 }),
  },
  { failure: "the coach is offline", answer: () => HttpResponse.error() },
  {
    failure: "the client is no longer there",
    // The framework hands a plain-text answer to the fetcher as a string.
    answer: () => HttpResponse.json("Not Found", { status: 404 }),
  },
];

function heldUntil(answer: Answer) {
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });

  return {
    answer: async () => {
      await released;

      return answer();
    },
    release,
  };
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

beforeEach(() => {
  latestFormReads = 0;
  recordedOpenings.length = 0;
  viewerIsIn("Europe/Bucharest");
  answerLatestForm(sent(FORM));
  answerOpenings(() => HttpResponse.json({ status: "recorded" }));
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.restoreAllMocks();
});

afterAll(() => {
  server.close();
});

type BuilderProps = Pick<PanelProps, "client" | "presentation">;

function Builder({ client, presentation }: BuilderProps) {
  const panel = useLatestFormPanel(client.clientId);

  return (
    <>
      <button aria-pressed={panel.open} onClick={panel.toggle} type="button">
        Open the form
      </button>
      {panel.open && (
        <LatestFormPanel
          client={client}
          onClose={panel.close}
          onRetry={panel.retry}
          presentation={presentation}
          reading={panel.reading}
        />
      )}
    </>
  );
}

function renderBuilder(presentation: Presentation, client: PanelClient) {
  const router = createMemoryRouter([
    {
      element: <Builder client={client} presentation={presentation} />,
      path: "/",
    },
    {
      loader: frameworkModeLoader(readLatestForm),
      path: `/${COACH_LATEST_CHECK_IN_FORM_API_ROUTE}`,
      shouldRevalidate: latestFormIsReadOnOpening,
    },
    {
      action: frameworkModeAction(recordOpening),
      path: `/${COACH_CHECK_IN_FORM_OPENING_API_ROUTE}`,
    },
  ]);

  return render(<RouterProvider router={router} />);
}

function toggle(): HTMLElement {
  return screen.getByRole("button", { name: "Open the form" });
}

const PANEL_ROLES: Record<Presentation, "complementary" | "dialog"> = {
  pane: "complementary",
  drawer: "dialog",
};

const CLOSINGS: Record<Presentation, (user: User) => Promise<void>> = {
  pane: (user) => user.click(toggle()),
  drawer: (user) => user.keyboard("{Escape}"),
};

function findPanel(presentation: Presentation): Promise<HTMLElement> {
  return screen.findByRole(PANEL_ROLES[presentation], { name: PANEL_NAME });
}

function queryPanel(presentation: Presentation): HTMLElement | null {
  return screen.queryByRole(PANEL_ROLES[presentation], { name: PANEL_NAME });
}

function bodyOf(panel: HTMLElement): HTMLElement {
  return within(panel).getByRole("group", { name: PANEL_NAME });
}

function partTitles(panel: HTMLElement): (string | null)[] {
  return within(panel)
    .getAllByRole("region")
    .map((part) => within(part).getByRole("heading", { level: 3 }).textContent);
}

function openingPathOf({ formId }: SentForm): string {
  return coachCheckInFormOpeningPath({ clientId: CLIENT.clientId, formId });
}

async function openPanel(
  presentation: Presentation,
  client: PanelClient = CLIENT,
) {
  const user = userEvent.setup();
  const rendered = renderBuilder(presentation, client);
  await user.click(toggle());

  return { ...rendered, user, panel: await findPanel(presentation) };
}

/** Long enough for a stray opening request to show. */
async function settled(): Promise<void> {
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
}

async function openForm(presentation: Presentation, form: SentForm = FORM) {
  answerLatestForm(sent(form));
  const opened = await openPanel(presentation);
  await within(opened.panel).findByRole("heading", { name: "Training" });

  return opened;
}

describe.each<Presentation>(["pane", "drawer"])(
  "the latest check-in form in a %s",
  (presentation) => {
    it("says the form is being read until it is there", async () => {
      // arrange
      const read = heldUntil(sent(FORM));
      answerLatestForm(read.answer);

      // act
      const { panel } = await openPanel(presentation);

      // assert
      expect(within(panel).getByRole("status")).toHaveTextContent(LOADING);
      expect(within(panel).queryByText(/^Sent /)).not.toBeInTheDocument();
      read.release();
      await within(panel).findByRole("heading", { name: "Training" });
      expect(within(panel).queryByRole("status")).not.toBeInTheDocument();
    });

    it("shows when the form was sent, the reported pain first, her answers and her files", async () => {
      // arrange, act
      const { panel } = await openForm(presentation);

      // assert
      expect(
        within(panel).getByText("Sent Tuesday, 8 December 2026 at 6:42 PM"),
      ).toBeInTheDocument();
      expect(partTitles(panel)).toEqual(PARTS);
      const body = within(bodyOf(panel));
      expect(body.getAllByText("Left knee")).not.toHaveLength(0);
      expect(body.getByText("Every session done.")).toBeInTheDocument();
      expect(body.getByText("Away next week.")).toBeInTheDocument();
      expect(body.getByText("Not answered")).toBeInTheDocument();
      expect(
        body.getByRole("button", { name: /^page-1\.png/ }),
      ).toBeInTheDocument();
      expect(
        body.getByRole("link", { name: "Download log-week-10.pdf" }),
      ).toHaveAttribute("download", "log-week-10.pdf");
    });

    it("shows no pain flag for a form without pain", async () => {
      // arrange, act
      const { panel } = await openForm(presentation, FORM_WITHOUT_PAIN);

      // assert
      expect(partTitles(panel)).toEqual(PARTS.slice(1));
    });

    it.each(NONE_SENT)(
      "says no form is sent yet, in the pronoun of a client whose gender is $gender",
      async ({ gender, line }) => {
        // arrange
        answerLatestForm(sent({ state: "none-sent" }));

        // act
        const { panel } = await openPanel(presentation, { ...CLIENT, gender });

        // assert
        expect(await within(panel).findByText(line)).toHaveRole("status");
        expect(within(panel).queryByText(/^Sent /)).not.toBeInTheDocument();
        expect(recordedOpenings).toEqual([]);
      },
    );

    it.each(FAILURES)(
      "says the form could not be loaded when $failure, and reads it on trying again",
      async ({ answer }) => {
        // arrange
        answerLatestForm(answer);
        const { panel, user } = await openPanel(presentation);
        const alert = await within(panel).findByRole("alert");
        expect(alert).toHaveTextContent(READ_FAILED);
        answerLatestForm(sent(FORM));

        // act
        await user.click(
          within(alert).getByRole("button", { name: "Try again" }),
        );

        // assert
        expect(bodyOf(panel)).toHaveFocus();
        await within(panel).findByRole("heading", { name: "Training" });
        expect(within(panel).queryByRole("alert")).not.toBeInTheDocument();
        expect(latestFormReads).toBe(2);
      },
    );

    it.each(FAILURES)(
      "shows the form and no problem when $failure as the opening is recorded",
      async ({ answer }) => {
        // arrange
        answerOpenings(answer);

        // act
        const { panel } = await openForm(presentation);

        // assert
        await waitFor(() =>
          expect(recordedOpenings).toEqual([openingPathOf(FORM)]),
        );
        expect(partTitles(panel)).toEqual(PARTS);
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(latestFormReads).toBe(1);
      },
    );

    it("reads the form again on the next opening, showing one sent meanwhile", async () => {
      // arrange
      const { user } = await openForm(presentation);
      await waitFor(() =>
        expect(recordedOpenings).toEqual([openingPathOf(FORM)]),
      );
      await CLOSINGS[presentation](user);
      await waitFor(() => expect(queryPanel(presentation)).toBeNull());
      answerLatestForm(sent(NEWER_FORM));

      // act
      await user.click(toggle());

      // assert
      const reopened = await findPanel(presentation);
      expect(
        await within(reopened).findByText(
          "Sent Tuesday, 22 December 2026 at 11:05 AM",
        ),
      ).toBeInTheDocument();
      expect(
        within(reopened).queryByText(/8 December/),
      ).not.toBeInTheDocument();
      expect(latestFormReads).toBe(2);
      await waitFor(() =>
        expect(recordedOpenings).toEqual([
          openingPathOf(FORM),
          openingPathOf(NEWER_FORM),
        ]),
      );
    });

    it("records no opening when it is closed before the form is read", async () => {
      // arrange
      const read = heldUntil(sent(FORM));
      answerLatestForm(read.answer);
      const { user } = await openPanel(presentation);
      await waitFor(() => expect(latestFormReads).toBe(1));

      // act
      await CLOSINGS[presentation](user);
      read.release();
      await settled();

      // assert
      expect(queryPanel(presentation)).toBeNull();
      expect(recordedOpenings).toEqual([]);
    });

    it("passes the axe check with a form shown", async () => {
      // arrange
      await openForm(presentation);

      // act
      const { violations } = await axe(document.body);

      // assert
      expect(violations).toEqual([]);
    });
  },
);

describe("the latest check-in form pane", () => {
  it("is a region beside the draft named by its heading, closed only from its control", async () => {
    // arrange, act
    const { panel } = await openForm("pane");

    // assert
    expect(
      within(panel).getByRole("heading", { level: 2, name: PANEL_NAME }),
    ).toBeInTheDocument();
    expect(
      within(panel).queryByRole("button", { name: "Close" }),
    ).not.toBeInTheDocument();
    expect(toggle()).toHaveFocus();
    expect(toggle()).toHaveAttribute("aria-pressed", "true");
  });

  it("closes from its control, leaving focus there", async () => {
    // arrange
    const { user } = await openForm("pane");

    // act
    await user.click(toggle());

    // assert
    expect(queryPanel("pane")).toBeNull();
    expect(toggle()).toHaveFocus();
    expect(toggle()).toHaveAttribute("aria-pressed", "false");
  });
});

describe("the latest check-in form drawer", () => {
  it("is a dialog named by its title that takes focus into the form", async () => {
    // arrange, act
    const { panel } = await openForm("drawer");

    // assert
    expect(
      within(panel).getByRole("heading", { level: 2, name: PANEL_NAME }),
    ).toBeInTheDocument();
    expect(bodyOf(panel)).toHaveFocus();
  });

  it("keeps focus in the form from loading to the form shown", async () => {
    // arrange
    const read = heldUntil(sent(FORM));
    answerLatestForm(read.answer);
    const { panel } = await openPanel("drawer");
    const body = bodyOf(panel);
    expect(body).toHaveFocus();

    // act
    read.release();
    await within(panel).findByRole("heading", { name: "Training" });

    // assert
    expect(bodyOf(panel)).toBe(body);
    expect(body).toHaveFocus();
  });

  it.each<{ way: string; close: (user: User) => Promise<void> }>([
    { way: "Escape", close: CLOSINGS.drawer },
    {
      way: "its close button",
      close: (user) =>
        user.click(screen.getByRole("button", { name: "Close" })),
    },
  ])(
    "closes on $way, returning focus to the control that opened it",
    async ({ close }) => {
      // arrange
      const { user } = await openForm("drawer");

      // act
      await close(user);

      // assert
      await waitFor(() => expect(queryPanel("drawer")).toBeNull());
      expect(toggle()).toHaveFocus();
      expect(toggle()).toHaveAttribute("aria-pressed", "false");
    },
  );
});
