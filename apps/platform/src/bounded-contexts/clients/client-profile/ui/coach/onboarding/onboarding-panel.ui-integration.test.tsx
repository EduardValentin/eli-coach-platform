// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { Toaster } from "~/shared/design-system/toast";
import {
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
import {
  createMemoryRouter,
  RouterProvider,
  useLoaderData,
} from "react-router";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import type {
  OnboardingReviewView,
  ReviewStage,
  SubmittedReview,
} from "~/bounded-contexts/clients/client-profile/public/onboarding-review";
import { CLIENT_ONBOARDING_API_PATHS } from "~/bounded-contexts/clients/client-profile/public/paths";
import { clientAction as approve } from "~/bounded-contexts/clients/client-profile/adapters/inbound/http/onboarding/coach-approvals";
import { clientAction as requestDetails } from "~/bounded-contexts/clients/client-profile/adapters/inbound/http/onboarding/coach-detail-requests";
import { clientAction as openReviewOnServer } from "~/bounded-contexts/clients/client-profile/adapters/inbound/http/onboarding/coach-review-openings";
import { presentSubmittedReview } from "~/bounded-contexts/clients/client-profile/adapters/inbound/http/onboarding/onboarding-review-presenter.server";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import { OnboardingPanel } from "./onboarding-panel";

type ReviewedClient = ComponentProps<typeof OnboardingPanel>["client"];

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const CLIENT = {
  email: "ana@example.com",
  firstName: "Ana",
  gender: "female",
  coachingCancelledOrEnded: false,
} satisfies ReviewedClient;
const PAGE_PATH = "/coach/clients/ana";
const SUBMITTED_AT = new Date("2026-09-28T10:00:00.000Z");
const STATUS_BADGE = "Awaiting review";

const SUBMITTED: SubmittedReview = {
  forms: [
    {
      answered: 2,
      answers: [
        {
          fieldId: "primary-goal",
          flagged: false,
          label: "Primary goal",
          value: "Build strength",
        },
        {
          fieldId: "training-days",
          flagged: false,
          label: "Training days",
          value: "3",
        },
        {
          fieldId: "injuries",
          flagged: false,
          label: "Injuries",
          value: null,
        },
      ],
      formId: "goal-availability",
      title: "Goals and availability",
      total: 3,
    },
    {
      answered: 1,
      answers: [
        {
          fieldId: "heart-condition",
          flagged: true,
          label: "Heart condition",
          value: "Yes",
        },
      ],
      formId: "safety-screening",
      title: "Safety screening",
      total: 1,
    },
  ],
  openRequest: null,
  pregnancyContext: false,
  screening: { outcome: "cleared", yesCount: 0 },
  stage: "awaiting-review",
  withholdsNutritionAdvice: false,
};

const OPEN_REQUEST = {
  askedAt: "2026-09-28T10:00:00.000Z",
  note: "Tell me more about your goal and your heart.",
  questions: [
    { fieldId: "primary-goal", formId: "goal-availability" },
    { fieldId: "heart-condition", formId: "safety-screening" },
  ],
} satisfies SubmittedReview["openRequest"];

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

describe("the onboarding panel on a client page", () => {
  it("says her answers are not in while she has not submitted", async () => {
    // arrange, act
    await renderPanel({ review: reviewView(null) });

    // assert
    expect(screen.getByText(STATUS_BADGE)).toBeInTheDocument();
    expect(screen.getByText("Her answers are not in yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("offers to review or approve answers awaiting review", async () => {
    // arrange, act
    await renderPanel({
      review: reviewView(submittedReviewIn("awaiting-review")),
    });

    // assert
    expect(
      screen.getByRole("heading", { level: 2, name: "Onboarding" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Waist-to-height ratio")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Review answers" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Approve answers" }),
    ).toBeInTheDocument();
  });

  it("offers to continue or approve a review in progress", async () => {
    // arrange, act
    await renderPanel({ review: reviewView(submittedReviewIn("in-review")) });

    // assert
    expect(
      screen.getByRole("button", { name: "Continue review" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Approve answers" }),
    ).toBeInTheDocument();
  });

  it("shows what she was asked again while details are outstanding", async () => {
    // arrange
    const user = await renderPanel({
      review: reviewView({
        ...submittedReviewIn("needs-details"),
        openRequest: OPEN_REQUEST,
      }),
    });

    // act
    await user.click(
      screen.getByRole("button", { name: /^Goals and availability/ }),
    );

    // assert
    expect(
      screen.getByText("Waiting on 2 answers · asked 28 September"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Tell me more about your goal and your heart."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Goals and availability/ }),
    ).toHaveTextContent("1 asked again");
    expect(screen.getAllByText("Asked again")).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: /review/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Approve answers" }),
    ).not.toBeInTheDocument();
  });

  it.each(["awaiting-review", "in-review"] as const)(
    "keeps her %s answers readable but offers no review step once her coaching is cancelled or ended",
    async (stage) => {
      // arrange
      const user = await renderPanel(
        { review: reviewView(submittedReviewIn(stage)) },
        { ...CLIENT, coachingCancelledOrEnded: true },
      );

      // act
      await user.click(
        screen.getByRole("button", { name: /^Goals and availability/ }),
      );

      // assert
      expect(screen.getByText("Answers")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /^Goals and availability/ }),
      ).toHaveAttribute("aria-expanded", "true");
      expect(
        screen.queryByRole("button", { name: /review|approve/i }),
      ).not.toBeInTheDocument();
    },
  );

  it("offers nothing once her answers are approved", async () => {
    // arrange, act
    await renderPanel({ review: reviewView(submittedReviewIn("approved")) });

    // assert
    expect(
      screen.queryByRole("button", { name: /review|approve/i }),
    ).not.toBeInTheDocument();
  });
});

describe("the onboarding panel once her answers are approved", () => {
  it("folds her answers away under its heading, keeping the status and the screening signal in the header", async () => {
    // arrange, act
    await renderPanel({
      review: reviewView({
        ...submittedReviewIn("approved"),
        screening: { outcome: "needs-review", yesCount: 1 },
      }),
    });

    // assert
    expect(screen.getByRole("button", { name: "Onboarding" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(
      screen.queryByRole("heading", { level: 3, name: "Answers" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(STATUS_BADGE)).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: "Safety screening needs a look: 1 yes answer",
      }),
    ).toBeInTheDocument();
  });

  it("opens her answers from its heading", async () => {
    // arrange
    const user = await renderPanel({
      review: reviewView(submittedReviewIn("approved")),
    });

    // act
    await user.click(screen.getByRole("button", { name: "Onboarding" }));

    // assert
    expect(
      screen.getByRole("heading", { level: 3, name: "Answers" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /^Goals and availability/ }),
    ).toBeInTheDocument();
  });

  it("keeps her answers in view while they still await a review", async () => {
    // arrange, act
    await renderPanel({
      review: reviewView(submittedReviewIn("awaiting-review")),
    });

    // assert
    expect(
      screen.getByRole("heading", { level: 3, name: "Answers" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Onboarding" }),
    ).not.toBeInTheDocument();
  });
});

describe("the screening signal beside the panel title", () => {
  it("counts the yes answers when the screening needs a look", async () => {
    // arrange, act
    await renderPanel({
      review: reviewView({
        ...SUBMITTED,
        screening: { outcome: "needs-review", yesCount: 1 },
      }),
    });

    // assert
    expect(
      screen.getByRole("button", {
        name: "Safety screening needs a look: 1 yes answer",
      }),
    ).toBeInTheDocument();
  });

  it("names a manual screening", async () => {
    // arrange, act
    await renderPanel({
      review: reviewView({
        ...SUBMITTED,
        screening: { outcome: "manual", yesCount: 0 },
      }),
    });

    // assert
    expect(
      screen.getByRole("button", {
        name: "Safety screening: manual screening (age)",
      }),
    ).toBeInTheDocument();
  });

  it("joins the screening and nutrition warnings", async () => {
    // arrange, act
    await renderPanel({
      review: reviewView({
        ...SUBMITTED,
        screening: { outcome: "needs-review", yesCount: 2 },
        withholdsNutritionAdvice: true,
      }),
    });

    // assert
    expect(
      screen.getByRole("button", {
        name: "Safety screening needs a look: 2 yes answers. Nutrition advice on hold",
      }),
    ).toBeInTheDocument();
  });

  it("shows no signal when nothing needs a look", async () => {
    // arrange, act
    await renderPanel({ review: reviewView(SUBMITTED) });

    // assert
    expect(
      screen.queryByRole("button", {
        name: /needs a look|manual screening|nutrition advice/i,
      }),
    ).not.toBeInTheDocument();
  });
});

describe("the panel for a client who is not a woman", () => {
  it("says his answers are not in while he has not submitted", async () => {
    // arrange, act
    await renderPanel({ review: reviewView(null) }, withGender("male"));

    // assert
    expect(screen.getByText("His answers are not in yet.")).toBeInTheDocument();
  });

  it("says their answers are not in while they have not submitted", async () => {
    // arrange, act
    await renderPanel(
      { review: reviewView(null) },
      withGender("prefer_not_to_say"),
    );

    // assert
    expect(
      screen.getByText("Their answers are not in yet."),
    ).toBeInTheDocument();
  });

  it("asks which answers the coach wants him to revisit", async () => {
    // arrange
    const user = await renderPanel(
      { review: reviewView(submittedReviewIn("in-review")) },
      withGender("male"),
    );

    // act
    await user.click(screen.getByRole("button", { name: "Continue review" }));

    // assert
    expect(
      screen.getByRole("dialog", {
        description:
          "Tick any answer you want him to revisit, then approve or ask for more details.",
        name: "Review Ana’s answers",
      }),
    ).toBeInTheDocument();
  });

  it("asks which answers the coach wants them to revisit", async () => {
    // arrange
    const user = await renderPanel(
      { review: reviewView(submittedReviewIn("in-review")) },
      withGender("prefer_not_to_say"),
    );

    // act
    await user.click(screen.getByRole("button", { name: "Continue review" }));

    // assert
    expect(
      screen.getByRole("dialog", {
        description:
          "Tick any answer you want them to revisit, then approve or ask for more details.",
        name: "Review Ana’s answers",
      }),
    ).toBeInTheDocument();
  });
});

describe("the answers in the panel", () => {
  it("marks an answer that needs a look and one left unanswered", async () => {
    // arrange
    const user = await renderPanel({ review: reviewView(SUBMITTED) });

    // act
    await user.click(
      screen.getByRole("button", { name: /^Goals and availability/ }),
    );
    await user.click(screen.getByRole("button", { name: /^Safety screening/ }));

    // assert
    expect(
      screen.getByRole("button", { name: /^Goals and availability/ }),
    ).toHaveTextContent("2 of 3 answered");
    expect(
      screen.getByRole("img", { name: "Needs a look" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Not answered")).toBeInTheDocument();
  });

  it.each([
    {
      answer: ["Peanuts", "Sesame", "kiwi"],
      shown: "Peanuts, Sesame, kiwi",
    },
    { answer: "Lactose, mild", shown: "Lactose, mild" },
  ])("reads her allergens as $shown", async ({ answer, shown }) => {
    // arrange
    const user = await renderPanel({
      review: reviewView(reviewOfAllergens(answer)),
    });

    // act
    await user.click(
      screen.getByRole("button", { name: /^Food and daily life/ }),
    );

    // assert
    expect(screen.getByText(shown)).toBeInTheDocument();
  });
});

describe("reviewing her answers", () => {
  it("opens the review when it starts from answers awaiting review", async () => {
    // arrange
    const openings = recordRequests(
      CLIENT_ONBOARDING_API_PATHS.reviewOpenings,
      HttpResponse.json({ outcome: "opened" }),
    );
    const loaded = { review: reviewView(submittedReviewIn("awaiting-review")) };
    const user = await renderPanel(loaded);
    loaded.review = reviewView(submittedReviewIn("in-review"));

    // act
    await user.click(screen.getByRole("button", { name: "Review answers" }));

    // assert
    const dialog = screen.getByRole("dialog", {
      name: "Review Ana’s answers",
    });
    expect(
      within(dialog).getByText(
        "Tick any answer you want her to revisit, then approve or ask for more details.",
      ),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(openings).toEqual([{ clientId: CLIENT_ID }]);
    });
    expect(
      await within(dialog).findByRole("button", { name: "Approve answers" }),
    ).toBeInTheDocument();
  });

  it("does not reopen a review already in progress", async () => {
    // arrange
    const openings = recordRequests(
      CLIENT_ONBOARDING_API_PATHS.reviewOpenings,
      HttpResponse.json({ outcome: "already-open" }),
    );
    const user = await renderPanel({
      review: reviewView(submittedReviewIn("in-review")),
    });

    // act
    await user.click(screen.getByRole("button", { name: "Continue review" }));

    // assert
    expect(
      screen.getByRole("dialog", { name: "Review Ana’s answers" }),
    ).toBeInTheDocument();
    expect(openings).toEqual([]);
  });

  it("asks for details only with a flagged question and a note", async () => {
    // arrange
    const user = await openReview();
    const dialog = screen.getByRole("dialog");
    const askButton = within(dialog).getByRole("button", {
      name: "Ask for more details",
    });

    // act
    await user.click(
      within(dialog).getByRole("checkbox", { name: "Flag Primary goal" }),
    );
    await user.type(
      within(dialog).getByRole("textbox", {
        name: "What is missing? (required)",
      }),
      "   ",
    );

    // assert
    expect(askButton).toBeDisabled();
    await user.type(
      within(dialog).getByRole("textbox", {
        name: "What is missing? (required)",
      }),
      "More, please",
    );
    expect(askButton).toBeEnabled();
  });

  it("counts the flagged questions", async () => {
    // arrange
    const user = await openReview();
    const dialog = screen.getByRole("dialog");

    // act
    await user.click(
      within(dialog).getByRole("checkbox", { name: "Flag Primary goal" }),
    );

    // assert
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "1 question flagged",
    );
    await user.click(
      within(dialog).getByRole("checkbox", { name: "Flag Heart condition" }),
    );
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "2 questions flagged",
    );
  });

  it("sends the flagged questions with the note and confirms the email", async () => {
    // arrange
    const requests = recordRequests(
      CLIENT_ONBOARDING_API_PATHS.detailRequests,
      HttpResponse.json({ outcome: "requested" }),
    );
    const loaded = { review: reviewView(submittedReviewIn("in-review")) };
    const user = await openReview(loaded);
    const dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("checkbox", { name: "Flag Heart condition" }),
    );
    await user.type(
      within(dialog).getByRole("textbox", {
        name: "What is missing? (required)",
      }),
      "  Tell me more about your heart.  ",
    );
    loaded.review = reviewView({
      ...submittedReviewIn("needs-details"),
      openRequest: OPEN_REQUEST,
    });

    // act
    await user.click(
      within(dialog).getByRole("button", { name: "Ask for more details" }),
    );

    // assert
    expect(
      await screen.findByText("Email sent to ana@example.com."),
    ).toBeInTheDocument();
    expect(requests).toEqual([
      {
        clientId: CLIENT_ID,
        note: "Tell me more about your heart.",
        questions: [{ fieldId: "heart-condition", formId: "safety-screening" }],
      },
    ]);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(
      await screen.findByText("Waiting on 2 answers · asked 28 September"),
    ).toBeInTheDocument();
  });

  it("keeps the review open when the request is refused", async () => {
    // arrange
    recordRequests(
      CLIENT_ONBOARDING_API_PATHS.detailRequests,
      HttpResponse.json({ error: "not-in-review" }, { status: 409 }),
    );
    const user = await openReview();
    const dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("checkbox", { name: "Flag Primary goal" }),
    );
    await user.type(
      within(dialog).getByRole("textbox", {
        name: "What is missing? (required)",
      }),
      "More, please",
    );

    // act
    await user.click(
      within(dialog).getByRole("button", { name: "Ask for more details" }),
    );

    // assert
    expect(
      await screen.findByText(
        "That did not go through just now. Try again in a moment.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Review Ana’s answers" }),
    ).toBeInTheDocument();
  });

  it("confirms an approval from the review over the open review", async () => {
    // arrange
    const approvals = recordRequests(
      CLIENT_ONBOARDING_API_PATHS.approvals,
      HttpResponse.json({ outcome: "approved" }),
    );
    const loaded = { review: reviewView(submittedReviewIn("in-review")) };
    const user = await openReview(loaded);
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Approve answers",
      }),
    );
    loaded.review = reviewView(submittedReviewIn("approved"));

    // act
    await user.click(
      within(
        screen.getByRole("dialog", { name: "Approve Ana's answers?" }),
      ).getByRole("button", { name: "Approve" }),
    );

    // assert
    await waitFor(() => {
      expect(approvals).toEqual([{ clientId: CLIENT_ID }]);
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(
      screen.queryByRole("button", { name: "Continue review" }),
    ).not.toBeInTheDocument();
  });

  it("returns to the review when the approval is cancelled", async () => {
    // arrange
    const approvals = recordRequests(
      CLIENT_ONBOARDING_API_PATHS.approvals,
      HttpResponse.json({ outcome: "approved" }),
    );
    const user = await openReview();
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Approve answers",
      }),
    );

    // act
    await user.click(
      within(
        screen.getByRole("dialog", { name: "Approve Ana's answers?" }),
      ).getByRole("button", { name: "Cancel" }),
    );

    // assert
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Approve Ana's answers?" }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("dialog", { name: "Review Ana’s answers" }),
    ).toBeInTheDocument();
    expect(approvals).toEqual([]);
  });

  it("approves from the panel after a confirmation", async () => {
    // arrange
    const approvals = recordRequests(
      CLIENT_ONBOARDING_API_PATHS.approvals,
      HttpResponse.json({ outcome: "approved" }),
    );
    const loaded = { review: reviewView(submittedReviewIn("awaiting-review")) };
    const user = await renderPanel(loaded);
    await user.click(screen.getByRole("button", { name: "Approve answers" }));
    loaded.review = reviewView(submittedReviewIn("approved"));

    // act
    await user.click(screen.getByRole("button", { name: "Approve" }));

    // assert
    await waitFor(() => {
      expect(approvals).toEqual([{ clientId: CLIENT_ID }]);
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Approve answers" }),
      ).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each([
    {
      failure: "her session has ended",
      answer: () => new HttpResponse("Unauthorized", { status: 401 }),
    },
    {
      failure: "the request never reaches the server",
      answer: () => HttpResponse.error(),
    },
  ])(
    "keeps the approval open and says it did not go through when $failure",
    async ({ answer }) => {
      // arrange
      server.use(http.post(CLIENT_ONBOARDING_API_PATHS.approvals, answer));
      const user = await renderPanel({
        review: reviewView(submittedReviewIn("awaiting-review")),
      });
      await user.click(screen.getByRole("button", { name: "Approve answers" }));

      // act
      await user.click(screen.getByRole("button", { name: "Approve" }));

      // assert
      expect(
        await screen.findByText(
          "That did not go through just now. Try again in a moment.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("dialog", { name: "Approve Ana's answers?" }),
      ).toBeInTheDocument();
    },
  );

  it("returns focus to the review action when the review closes", async () => {
    // arrange
    const user = await openReview();

    // act
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: "Continue review" }),
    ).toHaveFocus();
  });
});

function reviewOfAllergens(answer: string | string[]): SubmittedReview {
  return presentSubmittedReview({
    status: "submitted",
    stage: "awaiting-review",
    submission: {
      answers: {
        "goal-availability": {},
        "safety-screening": {},
        "cycle-context": {},
        "nutrition-lifestyle": { allergiesOrIntolerancesList: answer },
        measurements: {},
      },
      consents: {
        specialCategoryAt: SUBMITTED_AT,
        disclaimerAt: SUBMITTED_AT,
        progressPhotosAt: null,
      },
      submittedAt: SUBMITTED_AT,
    },
    screening: { outcome: "cleared", yesCount: 0 },
    withholdsNutritionAdvice: false,
    pregnancyContext: false,
    flaggedQuestions: [],
    forms: [
      {
        formId: "nutrition-lifestyle",
        fieldIds: ["allergiesOrIntolerancesList"],
        answered: 1,
        total: 1,
      },
    ],
    openRequest: null,
    requests: [],
    submittedMeasurement: null,
    statedHeightCm: null,
  });
}

function submittedReviewIn(stage: ReviewStage): SubmittedReview {
  return { ...SUBMITTED, stage };
}

function withGender(gender: ReviewedClient["gender"]) {
  return { ...CLIENT, gender };
}

function reviewView(submitted: SubmittedReview | null): OnboardingReviewView {
  return {
    clientId: CLIENT_ID,
    submittedWaistCm: 76.5,
    statedHeightCm: 170,
    submitted,
  };
}

function recordRequests(path: string, response: Response): unknown[] {
  const requests: unknown[] = [];

  server.use(
    http.post(path, async ({ request }) => {
      requests.push(await request.json());

      return response.clone();
    }),
  );

  return requests;
}

async function openReview(
  loaded = { review: reviewView(submittedReviewIn("in-review")) },
) {
  const user = await renderPanel(loaded);
  await user.click(screen.getByRole("button", { name: "Continue review" }));

  return user;
}

async function renderPanel(
  loaded: { review: OnboardingReviewView },
  client: ReviewedClient = CLIENT,
) {
  const user = userEvent.setup();
  const PanelRoute = () => {
    const review = useLoaderData<OnboardingReviewView>();

    return (
      <>
        <OnboardingPanel
          client={client}
          review={review}
          statusBadge={<span>{STATUS_BADGE}</span>}
        />
        <Toaster />
      </>
    );
  };
  const router = createMemoryRouter(
    [
      {
        Component: PanelRoute,
        loader: () => loaded.review,
        path: PAGE_PATH,
      },
      {
        action: frameworkModeAction(openReviewOnServer),
        path: CLIENT_ONBOARDING_API_PATHS.reviewOpenings,
      },
      {
        action: frameworkModeAction(requestDetails),
        path: CLIENT_ONBOARDING_API_PATHS.detailRequests,
      },
      {
        action: frameworkModeAction(approve),
        path: CLIENT_ONBOARDING_API_PATHS.approvals,
      },
    ],
    { initialEntries: [PAGE_PATH] },
  );

  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 2, name: "Onboarding" });

  return user;
}
