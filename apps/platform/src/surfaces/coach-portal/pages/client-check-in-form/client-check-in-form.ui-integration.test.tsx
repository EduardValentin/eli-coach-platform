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
import { configureAxe } from "vitest-axe";

import { coachClientPath } from "~/bounded-contexts/clients/clients/public/paths";
import { clientAction as recordOpening } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/coach/coach-check-in-form-opening";
import type {
  ClientCheckInFormsView,
  ClientSentCheckInFormView,
} from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import {
  checkInFormAttachmentPath,
  COACH_CHECK_IN_FORM_OPENING_API_ROUTE,
  COACH_CHECK_IN_FORM_ROUTE_SEGMENT,
  coachCheckInFormOpeningPath,
  coachCheckInFormPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { CheckInFormsSection } from "~/bounded-contexts/programs/check-in-forms/ui/coach/check-in-forms-section";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";
import { viewerIsIn } from "~test-support/program-reader";

import CoachClientCheckInFormRoute, {
  ErrorBoundary,
} from "./client-check-in-form";

type SentForm = Extract<ClientSentCheckInFormView, { state: "form" }>;

const axe = configureAxe({ rules: { "color-contrast": { enabled: false } } });

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const FORM_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const CLIENT = { clientId: CLIENT_ID, firstName: "Ana", lastName: "Popescu" };

const FORM: SentForm = {
  state: "form",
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
    anythingElse: null,
  },
  files: [
    {
      id: "photo-1",
      kind: "image",
      name: "IMG_2041.jpg",
      sizeBytes: 1_153_434,
    },
    { id: "photo-2", kind: "image", name: "IMG_2042.jpg", sizeBytes: 943_718 },
    { id: "pdf-1", kind: "pdf", name: "log-week-10.pdf", sizeBytes: 2_516_582 },
  ],
};

const FORM_WITHOUT_PAIN: SentForm = {
  ...FORM,
  answers: { ...FORM.answers, pain: false, painWhere: null, painWhen: null },
};

const OPENING_PATH = coachCheckInFormOpeningPath({
  clientId: CLIENT_ID,
  formId: FORM_ID,
});
const OPENING_URL = `*${OPENING_PATH}`;
const OPENING_ROUTE = {
  action: frameworkModeAction(recordOpening),
  path: `/${COACH_CHECK_IN_FORM_OPENING_API_ROUTE}`,
};

const FORM_ROUTE_PATH = `/coach/${COACH_CHECK_IN_FORM_ROUTE_SEGMENT}`;

const recordedOpenings: string[] = [];
const server = setupServer(
  http.post(OPENING_URL, ({ request }) => {
    recordedOpenings.push(new URL(request.url).pathname);

    return HttpResponse.json({ status: "recorded" });
  }),
);

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

beforeEach(() => {
  recordedOpenings.length = 0;
  viewerIsIn("Europe/Bucharest");
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.restoreAllMocks();
});

afterAll(() => {
  server.close();
});

function sectionTitles(): (string | null)[] {
  return screen
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.textContent);
}

function answerTo(label: string, region: string): string | null | undefined {
  return within(screen.getByRole("region", { name: region })).getByText(label, {
    selector: "dt",
  }).nextElementSibling?.textContent;
}

async function renderPage(
  load: () => { client: typeof CLIENT; form: ClientSentCheckInFormView },
) {
  const address = coachCheckInFormPath({
    clientId: CLIENT_ID,
    formId: FORM_ID,
  });
  const router = createMemoryRouter(
    [
      {
        Component: CoachClientCheckInFormRoute,
        ErrorBoundary,
        loader: load,
        path: FORM_ROUTE_PATH,
      },
      OPENING_ROUTE,
    ],
    { initialEntries: [address] },
  );
  const rendered = render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1 });

  return rendered;
}

function ClientPage() {
  const view = useLoaderData<ClientCheckInFormsView>();

  return (
    <CheckInFormsSection
      client={{ clientId: CLIENT_ID, gender: "female" }}
      view={view}
    />
  );
}

function renderClientAndFormPages(loadForms: () => ClientCheckInFormsView) {
  const router = createMemoryRouter(
    [
      {
        Component: ClientPage,
        loader: loadForms,
        path: coachClientPath(CLIENT_ID),
      },
      {
        Component: CoachClientCheckInFormRoute,
        loader: () => ({ client: CLIENT, form: FORM_WITHOUT_PAIN }),
        path: FORM_ROUTE_PATH,
      },
      OPENING_ROUTE,
    ],
    { initialEntries: [coachClientPath(CLIENT_ID)] },
  );

  return render(<RouterProvider router={router} />);
}

/** Long enough for a stray second request or a late error to show. */
async function settled(): Promise<void> {
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
}

describe("the coach's page of a client's check-in form", () => {
  it("names the client in the way back and says when the form was sent, in the coach's zone", async () => {
    // arrange, act
    await renderPage(() => ({ client: CLIENT, form: FORM }));

    // assert
    const [back] = screen.getAllByRole("link");
    expect(back).toHaveTextContent("Back to Ana Popescu");
    expect(back).toHaveAttribute("href", coachClientPath(CLIENT_ID));
    expect(
      screen.getByRole("heading", { level: 1, name: "Check-in form" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sent Tuesday, 8 December 2026 at 6:42 PM"),
    ).toBeInTheDocument();
    expect(sectionTitles()).toEqual([
      "Pain reported",
      "How the week felt",
      "Training",
      "Nutrition and notes",
      "Log pages",
    ]);
  });

  it.each([
    ["page-1.png", "page-1.jpg"],
    ["Scan 8.12.WEBP", "Scan 8.12.jpg"],
    ["log page", "log page.jpg"],
    ["IMG_2041.JPEG", "IMG_2041.JPEG"],
  ])(
    "downloads the photo she named %s as the JPEG it is stored as, %s",
    async (name, savedAs) => {
      // arrange
      const photo = { ...FORM.files[0], name };

      // act
      await renderPage(() => ({
        client: CLIENT,
        form: { ...FORM, files: [photo] },
      }));

      // assert
      expect(
        screen.getByRole("link", { name: `Download ${name}` }),
      ).toHaveAttribute("download", savedAs);
    },
  );

  it("offers every file's download under its own name, next after the file's name by keyboard", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(() => ({ client: CLIENT, form: FORM }));
    const rows = within(
      screen.getByRole("list", { name: "Log pages" }),
    ).getAllByRole("listitem");
    const visited: (string | null)[] = [];

    // act
    within(rows[0]!)
      .getByRole("button", { name: "IMG_2041.jpg, opens in the photo viewer" })
      .focus();
    for (let step = 0; step < 5; step += 1) {
      await user.tab();
      const focused = document.activeElement;
      visited.push(
        focused?.getAttribute("aria-label") ?? focused?.textContent ?? null,
      );
    }

    // assert
    expect(visited).toEqual([
      "Download IMG_2041.jpg",
      "IMG_2042.jpg, opens in the photo viewer",
      "Download IMG_2042.jpg",
      "log-week-10.pdf, downloads the PDF",
      "Download log-week-10.pdf",
    ]);
    for (const file of FORM.files) {
      const download = screen.getByRole("link", {
        name: `Download ${file.name}`,
      });
      expect(download).toHaveAttribute("download", file.name);
      expect(download).toHaveAttribute(
        "href",
        checkInFormAttachmentPath(file.id),
      );
    }
  });

  it("opens a photo in the viewer, which says who can see it", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(() => ({ client: CLIENT, form: FORM }));
    const opener = screen.getByRole("button", {
      name: "IMG_2041.jpg, opens in the photo viewer",
    });

    // act
    await user.click(opener);
    const dialog = await screen.findByRole("dialog");
    const description = within(dialog).queryByText(
      "Only you and Ana can see these log pages.",
    );
    const text = dialog.textContent;
    await user.keyboard("{Escape}");

    // assert
    expect(description).not.toBeNull();
    expect(text).toContain("1 of 2");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("flags reported pain before the answers with where and when, and keeps them in Training", async () => {
    // arrange, act
    await renderPage(() => ({ client: CLIENT, form: FORM }));

    // assert
    expect(sectionTitles().slice(0, 2)).toEqual([
      "Pain reported",
      "How the week felt",
    ]);
    expect(answerTo("Where", "Pain reported")).toBe("Left knee");
    expect(answerTo("When", "Pain reported")).toBe("Going down stairs");
    expect(answerTo("Any pain or discomfort?", "Training")).toBe("Yes");
    expect(answerTo("Where do you feel it?", "Training")).toBe("Left knee");
    expect(answerTo("When do you feel it?", "Training")).toBe(
      "Going down stairs",
    );
  });

  it("reads the flag as ordinary content, not as an alert or a status", async () => {
    // arrange, act
    await renderPage(() => ({ client: CLIENT, form: FORM }));

    // assert
    expect(
      screen.getByRole("region", { name: "Pain reported" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows no flag on a form without pain", async () => {
    // arrange, act
    await renderPage(() => ({ client: CLIENT, form: FORM_WITHOUT_PAIN }));

    // assert
    expect(
      screen.queryByRole("region", { name: "Pain reported" }),
    ).not.toBeInTheDocument();
    expect(sectionTitles()[0]).toBe("How the week felt");
  });

  it("shows the longest where and when in the flag in full, line breaks included", async () => {
    // arrange
    const painWhere = `${"knee ".repeat(50)}\n${"k".repeat(249)}`;
    const painWhen = `${"stairs\n".repeat(71)}all`;
    expect([painWhere.length, painWhen.length]).toEqual([500, 500]);

    // act
    await renderPage(() => ({
      client: CLIENT,
      form: { ...FORM, answers: { ...FORM.answers, painWhere, painWhen } },
    }));

    // assert
    expect(answerTo("Where", "Pain reported")).toBe(painWhere);
    expect(answerTo("When", "Pain reported")).toBe(painWhen);
    expect(
      within(screen.getByRole("region", { name: "Pain reported" })).getByText(
        (_, element) =>
          element?.tagName === "SPAN" && element.textContent === painWhen,
      ),
    ).toHaveClass("whitespace-pre-line", "wrap-anywhere");
  });

  it("reports the opening once, also after the page's data is read again", async () => {
    // arrange
    const load = vi.fn(() => ({ client: CLIENT, form: { ...FORM } }));

    // act
    await renderPage(load);

    // assert
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await settled();
    expect(recordedOpenings).toEqual([OPENING_PATH]);
  });

  it("reports no opening of a form that is not found", async () => {
    // arrange, act
    await renderPage(() => ({ client: CLIENT, form: { state: "not-found" } }));

    // assert
    await settled();
    expect(recordedOpenings).toEqual([]);
  });

  it("clears the new mark when she goes back before the opening is answered", async () => {
    // arrange
    const user = userEvent.setup();
    let releaseAnswer = () => {};
    const answerReleased = new Promise<void>((resolve) => {
      releaseAnswer = resolve;
    });
    const requested = vi.fn();
    let isNew = true;
    server.use(
      http.post(OPENING_URL, async () => {
        requested();
        await answerReleased;
        isNew = false;

        return HttpResponse.json({ status: "recorded" });
      }),
    );
    renderClientAndFormPages(() => ({
      forms: [{ id: FORM_ID, sentAt: FORM.sentAt, isNew, reportsPain: false }],
      expectation: { status: "nothing-due" },
    }));

    // act
    await user.click(
      await screen.findByRole("link", { name: "Tuesday, 8 December 2026 New" }),
    );
    await user.click(await screen.findByRole("link", { name: /Ana Popescu$/ }));
    await screen.findByRole("link", { name: "Tuesday, 8 December 2026 New" });
    await waitFor(() => expect(requested).toHaveBeenCalledOnce());
    releaseAnswer();

    // assert
    expect(
      await screen.findByRole("link", { name: "Tuesday, 8 December 2026" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("New")).not.toBeInTheDocument();
  });

  it("keeps the form readable and shows no error when the opening cannot be recorded", async () => {
    // arrange
    const answered = vi.fn();
    server.events.on("response:mocked", answered);
    server.use(
      http.post(
        OPENING_URL,
        () => new HttpResponse("Internal Server Error", { status: 500 }),
      ),
    );

    // act
    const { container } = await renderPage(() => ({
      client: CLIENT,
      form: FORM,
    }));
    const textBefore = container.textContent;
    await waitFor(() => expect(answered).toHaveBeenCalledOnce());
    await settled();
    server.events.removeAllListeners();

    // assert
    expect(container.textContent).toBe(textBefore);
    expect(sectionTitles()).toHaveLength(5);
    expect(document.body).not.toHaveTextContent(/error|wrong|try again/i);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says a form is not found without naming anyone, and leads to the client", async () => {
    // arrange, act
    await renderPage(() => ({ client: CLIENT, form: { state: "not-found" } }));

    // assert
    const alert = screen.getByRole("alert");
    expect(
      within(alert).getByRole("heading", {
        level: 1,
        name: "Check-in form not found",
      }),
    ).toBeInTheDocument();
    expect(alert).toHaveTextContent(
      "It may not exist, or the link may be wrong.",
    );
    expect(screen.getByRole("link", { name: "Go to client" })).toHaveAttribute(
      "href",
      coachClientPath(CLIENT_ID),
    );
    expect(document.body).not.toHaveTextContent(/Ana|Popescu/);
  });

  it("says the client is not found when nobody on the roster has the id", async () => {
    // arrange
    vi.spyOn(console, "error").mockImplementation(() => {});

    // act
    await renderPage(() => {
      throw new Response("Not Found", { status: 404 });
    });

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Client not found" }),
    ).toBeInTheDocument();
  });

  it("passes the axe check, with the form and without one", async () => {
    // arrange
    const withForm = await renderPage(() => ({ client: CLIENT, form: FORM }));

    // act
    const formCheck = await axe(withForm.container);
    withForm.unmount();
    const withoutForm = await renderPage(() => ({
      client: CLIENT,
      form: { state: "not-found" },
    }));
    const notFoundCheck = await axe(withoutForm.container);

    // assert
    expect(formCheck.violations).toEqual([]);
    expect(notFoundCheck.violations).toEqual([]);
  });
});
