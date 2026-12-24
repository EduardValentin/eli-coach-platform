// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureAxe } from "vitest-axe";

import { coachClientPath } from "~/bounded-contexts/clients/clients/public/paths";
import type { ClientSentCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import {
  checkInFormAttachmentPath,
  coachCheckInFormPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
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

beforeEach(() => {
  viewerIsIn("Europe/Bucharest");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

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
        path: address,
      },
    ],
    { initialEntries: [address] },
  );
  const rendered = render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1 });

  return rendered;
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
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual([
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
