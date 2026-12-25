// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { TURNSTILE_TEST_RESPONSE_TOKEN } from "~/shared/submission-checks/bot-detection-settings";
import { ELI_COACH_CONTACT_EMAIL } from "~/shared/brand";
import { sendVisitorEvent } from "~/shared/visitor-analytics/visitor-events";
import { EMAIL_SUBADDRESS_REFUSED_MESSAGE } from "~/shared/submission-checks/email-address-copy";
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
import { useState } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";

import { RECORDING_BLOCK } from "~/shared/visitor-analytics/recording-marks";
import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";

import { clientAction as joinWaitlist } from "~/bounded-contexts/sales/waitlist/adapters/inbound/http/waitlist";
import type { WaitlistPresentation } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import { WaitlistEmailForm } from "./email-form";
import { launchWaitlistConfetti } from "./confetti";
import { WAITLIST_API_PATH, waitlistApiUrl } from "./api-client";

vi.mock("./confetti", () => ({
  launchWaitlistConfetti: vi.fn(),
}));

vi.mock("~/shared/visitor-analytics/visitor-events", () => ({
  sendVisitorEvent: vi.fn(),
}));

const STATIC_BOT_DETECTION = {
  provider: "static",
  token: TURNSTILE_TEST_RESPONSE_TOKEN,
} satisfies BotDetectionConfig;

const TURNSTILE_BOT_DETECTION = {
  provider: "turnstile",
  siteKey: "turnstile-site-key",
} satisfies BotDetectionConfig;

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.resetAllMocks();
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  vi.mocked(launchWaitlistConfetti).mockClear();
});

function renderForm(options?: {
  botDetection?: BotDetectionConfig;
  mode?: WaitlistPresentation["mode"];
  placement?: "Hero" | "Footer" | "Pricing";
  variant?: "dark" | "light";
}) {
  const router = createMemoryRouter(
    [
      {
        element: (
          <WaitlistEmailForm
            botDetection={options?.botDetection ?? STATIC_BOT_DETECTION}
            mode={options?.mode ?? "open"}
            placement={options?.placement ?? "Hero"}
            variant={options?.variant ?? "dark"}
          />
        ),
        path: "/",
      },
      {
        action: frameworkModeAction(joinWaitlist),
        path: WAITLIST_API_PATH,
      },
    ],
    { initialEntries: ["/"] },
  );

  return render(<RouterProvider router={router} />);
}

function getBotDetectionResponseInput() {
  return screen.getByTestId("bot-detection-response");
}

function getEmailInput() {
  return screen.getByRole("textbox", { name: /\S/ });
}

function getWaitlistForm() {
  const form = getEmailInput().closest("form");

  if (!form) {
    throw new Error("Expected the email input to belong to a form.");
  }

  return form;
}

function getSubmitButton() {
  return within(getWaitlistForm()).getByRole("button", {
    name: /\S/,
  }) as HTMLButtonElement;
}

function mockWaitlistSubmit(
  response: Parameters<typeof HttpResponse.json>[0],
  init?: ResponseInit,
) {
  server.use(
    http.post(waitlistApiUrl(), () => HttpResponse.json(response, init)),
  );
}

async function typeEmailAndSubmit() {
  const user = userEvent.setup();

  await user.type(getEmailInput(), "eli@example.com");
  await waitFor(() => {
    expect(getBotDetectionResponseInput()).toHaveValue(
      TURNSTILE_TEST_RESPONSE_TOKEN,
    );
  });
  await user.click(getSubmitButton());
}

function refusedSignup(code: string) {
  return HttpResponse.json({
    success: false,
    error: { code, message: "api-error" },
  });
}

function FormWithChangingProps() {
  const [hasChanged, setHasChanged] = useState(false);

  return (
    <>
      <WaitlistEmailForm
        botDetection={STATIC_BOT_DETECTION}
        mode={hasChanged ? "closed" : "open"}
        placement={hasChanged ? "Pricing" : "Footer"}
        variant={hasChanged ? "light" : "dark"}
      />
      <button onClick={() => setHasChanged(true)} type="button">
        Change props
      </button>
    </>
  );
}

describe("WaitlistEmailForm", () => {
  it.each([STATIC_BOT_DETECTION, TURNSTILE_BOT_DETECTION])(
    "hides the $provider bot check and its token field from analytics",
    (botDetection) => {
      // arrange
      const block = `.${RECORDING_BLOCK}`;

      // act
      renderForm({ botDetection });

      // assert
      const hiddenInputs = Array.from(
        getWaitlistForm().querySelectorAll('input[type="hidden"]'),
      );
      expect(hiddenInputs).toHaveLength(1);
      expect(hiddenInputs[0].closest(block)).not.toBeNull();
      expect(
        screen.getByTestId("bot-detection-widget").closest(block),
      ).not.toBeNull();
    },
  );

  it("shows one consent sentence whose only link is Privacy Policy, before the email field", () => {
    // arrange
    renderForm();
    const form = getWaitlistForm();

    // act
    const links = within(form).getAllByRole("link", { name: /\S/ });
    const notice = screen
      .getByRole("link", { name: "Privacy Policy" })
      .closest("p");
    const emailInput = getEmailInput();

    // assert
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/privacy",
    ]);
    expect(links[0]).toHaveTextContent("Privacy Policy");
    if (!notice) {
      throw new Error("Expected the consent link to sit in a paragraph.");
    }
    expect(notice.textContent).toBe(
      "By joining, you agree to the Evoa Privacy Policy.",
    );
    expect(notice.compareDocumentPosition(emailInput)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("leaves consent privacy navigation to the browser", async () => {
    // arrange
    const user = userEvent.setup();
    const router = createMemoryRouter(
      [
        {
          element: (
            <WaitlistEmailForm
              botDetection={STATIC_BOT_DETECTION}
              mode="open"
              placement="Hero"
              variant="dark"
            />
          ),
          path: "/",
        },
        {
          element: <h1>Privacy page</h1>,
          path: "/privacy",
        },
      ],
      { initialEntries: ["/"] },
    );

    render(<RouterProvider router={router} />);

    const privacyLink = within(getWaitlistForm())
      .getAllByRole("link", { name: /\S/ })
      .find((link) => link.getAttribute("href") === "/privacy");
    const preventDocumentNavigation = (event: MouseEvent) => {
      event.preventDefault();
    };

    if (!privacyLink) {
      throw new Error(
        "Expected the waitlist consent notice to link to the privacy page.",
      );
    }

    document.addEventListener("click", preventDocumentNavigation);

    try {
      // act
      await user.click(privacyLink);

      // assert
      expect(router.state.location.pathname).toBe("/");
    } finally {
      document.removeEventListener("click", preventDocumentNavigation);
    }
  });

  it("enables submit after an email is entered", async () => {
    // arrange
    const user = userEvent.setup();
    renderForm();
    const submitButton = getSubmitButton();
    const wasInitiallyDisabled = submitButton.disabled;

    // act
    await user.type(getEmailInput(), "eli@example.com");

    // assert
    expect(wasInitiallyDisabled).toBe(true);
    expect(submitButton).toBeEnabled();
  });

  it("shows the CTA loading state while submitting", async () => {
    // arrange
    let resolveSubmit: () => void = () => {};
    const submitPromise = new Promise<void>((resolve) => {
      resolveSubmit = resolve;
    });
    const user = userEvent.setup();
    server.use(
      http.post(waitlistApiUrl(), async () => {
        await submitPromise;

        return HttpResponse.json({
          success: true,
        });
      }),
    );

    renderForm();

    // act
    await user.type(getEmailInput(), "eli@example.com");
    await user.click(getSubmitButton());

    // assert
    await waitFor(() => {
      expect(getSubmitButton()).toBeDisabled();
    });

    resolveSubmit();
  });

  it("replaces the form after a successful waitlist API response", async () => {
    // arrange
    mockWaitlistSubmit({
      success: true,
    });

    renderForm();

    // act
    await typeEmailAndSubmit();

    // assert
    await waitFor(() => {
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    });
  });

  it("shows success with confetti and without a toast after a generic signup response", async () => {
    // arrange
    mockWaitlistSubmit({
      success: true,
    });

    renderForm();

    // act
    await typeEmailAndSubmit();

    // assert
    await waitFor(() => {
      expect(launchWaitlistConfetti).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("moves focus to the success message after a successful signup", async () => {
    // arrange
    mockWaitlistSubmit({
      success: true,
    });

    renderForm();

    // act
    await typeEmailAndSubmit();

    // assert
    await waitFor(() => {
      expect(document.activeElement).not.toBe(document.body);
      expect(document.activeElement).toHaveTextContent("One more step.");
    });
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("shows the two-line confirmation prompt after a successful signup", async () => {
    // arrange
    mockWaitlistSubmit({
      success: true,
    });

    renderForm();

    // act
    await typeEmailAndSubmit();

    // assert
    const message = await screen.findByText("One more step.");
    expect(message).toBeInTheDocument();
    expect(
      screen.getByText(
        "Check your inbox and click the link in the email to confirm your spot.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("You're in. Keep an eye on your inbox."),
    ).not.toBeInTheDocument();
  });

  it("launches confetti after a generic signup response from a full waitlist", async () => {
    // arrange
    mockWaitlistSubmit({
      success: true,
    });

    renderForm({ mode: "closed" });
    const user = userEvent.setup();

    // act
    await user.type(getEmailInput(), "eli@example.com");
    await waitFor(() => {
      expect(getBotDetectionResponseInput()).toHaveValue(
        TURNSTILE_TEST_RESPONSE_TOKEN,
      );
    });
    await user.click(getSubmitButton());

    // assert
    await waitFor(() => {
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    });
    expect(launchWaitlistConfetti).toHaveBeenCalledTimes(1);
  });

  it("disables native validation for app-controlled email validation", () => {
    // arrange
    renderForm();

    // act
    const input = getEmailInput();

    // assert
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveAttribute("inputmode", "email");
    expect(input).toHaveAttribute("autocomplete", "email");
    expect(input.closest("form")).toHaveAttribute("novalidate");
  });

  it("renders the configured invisible Turnstile widget inside the waitlist form", () => {
    // arrange
    renderForm({ botDetection: TURNSTILE_BOT_DETECTION });

    // act
    const widget = screen.getByTestId("bot-detection-widget");

    // assert
    expect(widget).toHaveAttribute("data-sitekey", "turnstile-site-key");
    expect(widget).toHaveAttribute("data-action", "waitlist_join");
    expect(widget).toHaveAttribute("data-size", "invisible");
    expect(widget).toHaveAttribute(
      "data-response-field-name",
      "cf-turnstile-response",
    );
    expect(widget?.closest("form")).toBe(getWaitlistForm());
    expect(getBotDetectionResponseInput()).toHaveAttribute("type", "hidden");
  });

  it("prepares the static local bot detection token", async () => {
    // arrange
    renderForm();

    // act
    const responseInput = getBotDetectionResponseInput();

    // assert
    await waitFor(() => {
      expect(responseInput).toHaveValue(TURNSTILE_TEST_RESPONSE_TOKEN);
    });
  });

  it("submits only the email and bot detection token through the waitlist API", async () => {
    // arrange
    let submittedValues: Record<string, FormDataEntryValue> = {};
    server.use(
      http.post(waitlistApiUrl(), async ({ request }) => {
        const formData = await request.formData();

        submittedValues = Object.fromEntries(formData.entries());

        return HttpResponse.json({
          success: true,
        });
      }),
    );

    renderForm();

    // act
    await typeEmailAndSubmit();

    // assert
    await waitFor(() => {
      expect(submittedValues).toEqual({
        "cf-turnstile-response": TURNSTILE_TEST_RESPONSE_TOKEN,
        email: "eli@example.com",
      });
    });
  });

  it("resets bot detection after a server error before the next retry", async () => {
    // arrange
    const user = userEvent.setup();
    let submitCount = 0;
    server.use(
      http.post(waitlistApiUrl(), () => {
        submitCount += 1;

        if (submitCount === 1) {
          return HttpResponse.json({
            success: false,
            error: {
              code: "server_error",
              message: "api-error",
            },
          });
        }

        return HttpResponse.json({
          success: true,
        });
      }),
    );

    renderForm();

    // act
    await user.type(getEmailInput(), "eli@example.com");
    await waitFor(() => {
      expect(getBotDetectionResponseInput()).toHaveValue(
        TURNSTILE_TEST_RESPONSE_TOKEN,
      );
    });
    await user.click(getSubmitButton());

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(getBotDetectionResponseInput()).toHaveValue(
        TURNSTILE_TEST_RESPONSE_TOKEN,
      );
    });

    await user.click(getSubmitButton());

    // assert
    await waitFor(() => {
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    });
    expect(submitCount).toBe(2);
  });

  it("relates invalid email errors to the form control", async () => {
    // arrange
    mockWaitlistSubmit({
      success: false,
      error: {
        code: "invalid_email",
        message: "api-error",
      },
    });

    renderForm();

    // act
    await typeEmailAndSubmit();

    // assert
    const alert = await screen.findByRole("alert");
    const input = getEmailInput();

    expect(alert.id).toBeTruthy();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", alert.id);
  });

  it("shows a refused subaddress as the email control's error", async () => {
    // arrange
    mockWaitlistSubmit(
      {
        success: false,
        error: {
          code: "email_subaddress_refused",
          message: "api-error",
        },
      },
      { status: 400 },
    );

    renderForm();

    // act
    await typeEmailAndSubmit();

    // assert
    const alert = await screen.findByRole("alert");
    const input = getEmailInput();

    expect(alert).toHaveTextContent(EMAIL_SUBADDRESS_REFUSED_MESSAGE);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(EMAIL_SUBADDRESS_REFUSED_MESSAGE);
  });

  it("renders server errors with a support email fallback", async () => {
    // arrange
    mockWaitlistSubmit({
      success: false,
      error: {
        code: "server_error",
        message: "api-error",
      },
    });

    renderForm();

    // act
    await typeEmailAndSubmit();

    // assert
    const alert = await screen.findByRole("alert");
    const supportLink = within(alert).getByRole("link", { name: /\S/ });

    expect(supportLink).toHaveAttribute(
      "href",
      `mailto:${ELI_COACH_CONTACT_EMAIL}`,
    );
  });

  it.each([
    {
      failure: "the server refuses the signup without an answer",
      answer: () => new HttpResponse("Unauthorized", { status: 401 }),
    },
    {
      failure: "the request never reaches the server",
      answer: () => HttpResponse.error(),
    },
  ])(
    "keeps her email, says the signup failed and resets bot detection when $failure",
    async ({ answer }) => {
      // arrange
      server.use(http.post(waitlistApiUrl(), answer));
      renderForm();

      // act
      await typeEmailAndSubmit();

      // assert
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Something went wrong on our end. Try again in a moment.",
      );
      expect(getEmailInput()).toHaveValue("eli@example.com");
      await waitFor(() => {
        expect(getBotDetectionResponseInput()).toHaveValue(
          TURNSTILE_TEST_RESPONSE_TOKEN,
        );
      });
    },
  );

  it("reports the form started once, with its placement, on the first character", async () => {
    // arrange
    const user = userEvent.setup();
    renderForm({ placement: "Hero" });

    // act
    await user.type(getEmailInput(), "a");
    const eventsAfterFirstCharacter = [
      ...vi.mocked(sendVisitorEvent).mock.calls,
    ];
    await user.type(getEmailInput(), "bc");
    await user.clear(getEmailInput());
    await user.type(getEmailInput(), "d");

    // assert
    const started = [
      { name: "Waitlist form started", data: { placement: "Hero" } },
    ];
    expect(eventsAfterFirstCharacter).toEqual([started]);
    expect(vi.mocked(sendVisitorEvent).mock.calls).toEqual([started]);
  });

  it("reports nothing typed", async () => {
    // arrange
    mockWaitlistSubmit({ success: true });
    renderForm();

    // act
    await typeEmailAndSubmit();
    await screen.findByText("One more step.");

    // assert
    expect(sendVisitorEvent).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(vi.mocked(sendVisitorEvent).mock.calls)).not.toMatch(
      /eli|example/,
    );
  });

  it("reports the form submitted once when the success state shows", async () => {
    // arrange
    mockWaitlistSubmit({ success: true });
    const user = userEvent.setup();
    const router = createMemoryRouter([
      { element: <FormWithChangingProps />, path: "/" },
      {
        action: frameworkModeAction(joinWaitlist),
        path: WAITLIST_API_PATH,
      },
    ]);
    render(<RouterProvider router={router} />);

    // act
    await typeEmailAndSubmit();
    await screen.findByText("One more step.");
    await user.click(screen.getByRole("button", { name: "Change props" }));

    // assert
    expect(vi.mocked(sendVisitorEvent).mock.calls).toEqual([
      [{ name: "Waitlist form started", data: { placement: "Footer" } }],
      [{ name: "Waitlist form submitted", data: { placement: "Footer" } }],
    ]);
  });

  it.each([
    {
      failure: "the email is invalid",
      answer: () => refusedSignup("invalid_email"),
    },
    {
      failure: "the email is a refused subaddress",
      answer: () => refusedSignup("email_subaddress_refused"),
    },
    {
      failure: "the server reports an error",
      answer: () => refusedSignup("server_error"),
    },
    {
      failure: "the server refuses the signup without an answer",
      answer: () => new HttpResponse("Unauthorized", { status: 401 }),
    },
    {
      failure: "the request never reaches the server",
      answer: () => HttpResponse.error(),
    },
  ])("reports only the form started when $failure", async ({ answer }) => {
    // arrange
    server.use(http.post(waitlistApiUrl(), answer));
    renderForm({ placement: "Pricing" });

    // act
    await typeEmailAndSubmit();
    await screen.findByRole("alert");

    // assert
    expect(vi.mocked(sendVisitorEvent).mock.calls).toEqual([
      [{ name: "Waitlist form started", data: { placement: "Pricing" } }],
    ]);
  });
});
