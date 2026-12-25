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
import { type ComponentProps, useState } from "react";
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
  checkInFormAttachmentPath,
  COACH_CHECK_IN_FORM_OPENING_API_ROUTE,
  coachCheckInFormOpeningPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";
import { viewerIsIn } from "~test-support/program-reader";

import {
  CoachSentFormReading,
  useCoachSentMoment,
  useReportOpening,
} from "./coach-sent-form-reading";

type ReadingProps = ComponentProps<typeof CoachSentFormReading>;
type SentForm = ReadingProps["form"];
type Presentation = ReadingProps["presentation"];

const axe = configureAxe({ rules: { "color-contrast": { enabled: false } } });

const CLIENT = {
  clientId: "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11",
  firstName: "Ana",
};

const FORM: SentForm = {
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
    anythingElse: null,
  },
  files: [
    { id: "photo-1", kind: "image", name: "page-1.png", sizeBytes: 943_718 },
    { id: "pdf-1", kind: "pdf", name: "log-week-10.pdf", sizeBytes: 2_516_582 },
  ],
};

const NEWER_FORM: SentForm = {
  ...FORM,
  formId: "7b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
};

const PARTS = [
  "Pain reported",
  "How the week felt",
  "Training",
  "Nutrition and notes",
  "Log pages",
];

const recordedOpenings: string[] = [];
const server = setupServer(
  http.post(`*/${COACH_CHECK_IN_FORM_OPENING_API_ROUTE}`, ({ request }) => {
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

function openingPathOf({ formId }: SentForm): string {
  return coachCheckInFormOpeningPath({ clientId: CLIENT.clientId, formId });
}

/** The buttons stand for a reader whose form is read again or replaced. */
function Reader({
  form,
  presentation,
}: Pick<ReadingProps, "form" | "presentation">) {
  const [shown, setShown] = useState(form);
  useReportOpening(CLIENT.clientId, shown.formId);

  return (
    <>
      <h1>{useCoachSentMoment(shown.sentAt)}</h1>
      {presentation === "panel" && <h2>Latest check-in form</h2>}
      <button onClick={() => setShown({ ...shown })} type="button">
        Read again
      </button>
      <button onClick={() => setShown(NEWER_FORM)} type="button">
        Read the newer form
      </button>
      <CoachSentFormReading
        client={CLIENT}
        form={shown}
        presentation={presentation}
      />
    </>
  );
}

async function renderReading(
  presentation: Presentation,
  form: SentForm = FORM,
) {
  const router = createMemoryRouter([
    { element: <Reader form={form} presentation={presentation} />, path: "/" },
    {
      action: frameworkModeAction(recordOpening),
      path: `/${COACH_CHECK_IN_FORM_OPENING_API_ROUTE}`,
    },
  ]);
  const rendered = render(<RouterProvider router={router} />);
  await waitFor(() => expect(recordedOpenings).toEqual([openingPathOf(form)]));

  return rendered;
}

function partTitles(level: number): (string | null)[] {
  return screen
    .getAllByRole("region")
    .map((part) => within(part).getByRole("heading", { level }).textContent);
}

/** Long enough for a stray second request to show. */
async function settled(): Promise<void> {
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
}

describe("the coach's reading of a sent check-in form", () => {
  it.each<{ presentation: Presentation; level: number }>([
    { presentation: "page", level: 2 },
    { presentation: "panel", level: 3 },
  ])(
    "heads its parts at level $level in a $presentation, reported pain first",
    async ({ presentation, level }) => {
      // arrange, act
      await renderReading(presentation);

      // assert
      expect(partTitles(level)).toEqual(PARTS);
    },
  );

  it.each<Presentation>(["page", "panel"])(
    "shows no pain flag in a %s for a form without pain",
    async (presentation) => {
      // arrange, act
      await renderReading(presentation, {
        ...FORM,
        answers: {
          ...FORM.answers,
          pain: false,
          painWhere: null,
          painWhen: null,
        },
      });

      // assert
      expect(
        screen.queryByRole("heading", { name: "Pain reported" }),
      ).not.toBeInTheDocument();
      expect(screen.getAllByRole("region")[0]).toHaveAccessibleName(
        "How the week felt",
      );
    },
  );

  it.each<Presentation>(["page", "panel"])(
    "offers each file's download in a %s, a photo as the JPEG it is stored as",
    async (presentation) => {
      // arrange, act
      await renderReading(presentation);

      // assert
      const photo = screen.getByRole("link", { name: "Download page-1.png" });
      expect(photo).toHaveAttribute("download", "page-1.jpg");
      expect(photo).toHaveAttribute(
        "href",
        checkInFormAttachmentPath("photo-1"),
      );
      const pdf = screen.getByRole("link", {
        name: "Download log-week-10.pdf",
      });
      expect(pdf).toHaveAttribute("download", "log-week-10.pdf");
      expect(pdf).toHaveAttribute("href", checkInFormAttachmentPath("pdf-1"));
    },
  );

  it("reports the opening once for a form, and again only for a different one", async () => {
    // arrange
    const user = userEvent.setup();
    await renderReading("panel");

    // act
    await user.click(screen.getByRole("button", { name: "Read again" }));
    await settled();
    const afterReadingAgain = [...recordedOpenings];
    await user.click(
      screen.getByRole("button", { name: "Read the newer form" }),
    );

    // assert
    expect(afterReadingAgain).toEqual([openingPathOf(FORM)]);
    await waitFor(() =>
      expect(recordedOpenings).toEqual([
        openingPathOf(FORM),
        openingPathOf(NEWER_FORM),
      ]),
    );
  });

  it("says when the form was sent, in the coach's zone", async () => {
    // arrange
    viewerIsIn("America/New_York");

    // act
    await renderReading("panel");

    // assert
    expect(
      screen.getByText("Sent Tuesday, 8 December 2026 at 11:42 AM"),
    ).toBeInTheDocument();
  });

  it.each<Presentation>(["page", "panel"])(
    "passes the axe check in a %s",
    async (presentation) => {
      // arrange
      const { container } = await renderReading(presentation);

      // act
      const { violations } = await axe(container);

      // assert
      expect(violations).toEqual([]);
    },
  );
});
