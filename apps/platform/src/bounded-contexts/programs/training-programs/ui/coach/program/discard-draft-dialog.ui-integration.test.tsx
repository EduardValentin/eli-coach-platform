// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createRef, useState } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { coachClientPath } from "~/bounded-contexts/clients/public/paths";
import { clientAction as discardDraft } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/program-draft-discard";
import {
  programDraftDiscardPath,
  programPagePath,
  TRAINING_PROGRAMS_API_PATHS,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import { DiscardDraftDialog } from "./discard-draft-dialog";
import type { DraftSaving } from "./use-autosaved-draft";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const NOT_DISCARDED =
  "The draft wasn’t discarded and nothing changed. Try again.";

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

function answerDiscard(answer: () => Response | Promise<Response>) {
  server.use(http.post(`*${programDraftDiscardPath(CLIENT_ID)}`, answer));
}

// The builder's side of the dialog: its save state as the dialog leaves it.
function Builder({ basedOnVersion }: { basedOnVersion?: number }) {
  const [open, setOpen] = useState(true);
  const [savingState, setSavingState] = useState("saving");
  const saving: DraftSaving = {
    state: "saving",
    failing: false,
    retrying: false,
    retryNow: () => {},
    saveNow: () => Promise.resolve("saved"),
    reload: () => {},
    storedUpdatedAt: () => "2026-11-23T09:00:00.000Z",
    markChangedElsewhere: () => setSavingState("changed elsewhere"),
    stopSaving: () => setSavingState("stopped"),
  };

  return (
    <>
      <h1>{`Builder, ${savingState}`}</h1>
      <DiscardDraftDialog
        basedOnVersion={basedOnVersion}
        clientId={CLIENT_ID}
        onOpenChange={setOpen}
        open={open}
        returnFocusTo={createRef()}
        saving={saving}
      />
    </>
  );
}

function renderDialog(basedOnVersion?: number) {
  const router = createMemoryRouter(
    [
      {
        Component: () => <Builder basedOnVersion={basedOnVersion} />,
        path: "/builder",
      },
      {
        Component: () => <h1>Client page</h1>,
        path: "/coach/clients/:clientId",
      },
      {
        Component: () => <h1>Program page</h1>,
        path: "/coach/clients/:clientId/program",
      },
      {
        action: frameworkModeAction(discardDraft),
        path: TRAINING_PROGRAMS_API_PATHS.programDraftDiscard,
      },
    ],
    { initialEntries: ["/builder"] },
  );
  render(<RouterProvider router={router} />);

  return userEvent.setup();
}

function confirmation(): HTMLElement {
  return screen.getByRole("dialog", { name: "Discard this draft?" });
}

describe("the discard confirmation", () => {
  it("asks whether to discard, says the whole program goes, and opens on Keep editing", () => {
    // arrange, act
    renderDialog();

    // assert
    expect(confirmation()).toHaveAccessibleDescription(
      "Nothing has been published yet, so the whole program is deleted.",
    );
    expect(
      within(confirmation()).getByRole("button", { name: "Keep editing" }),
    ).toHaveFocus();
    expect(
      within(confirmation()).getByRole("button", { name: "Discard draft" }),
    ).toBeEnabled();
  });

  it("opens the client's page once the draft is discarded", async () => {
    // arrange
    answerDiscard(() =>
      HttpResponse.json({
        status: "discarded",
        redirectTo: coachClientPath(CLIENT_ID),
      }),
    );
    const user = renderDialog();

    // act
    await user.click(
      within(confirmation()).getByRole("button", { name: "Discard draft" }),
    );

    // assert
    expect(
      await screen.findByRole("heading", { name: "Client page" }),
    ).toBeInTheDocument();
  });

  it("says everything changed since the version it was started from is lost", () => {
    // arrange, act
    renderDialog(1);

    // assert
    expect(confirmation()).toHaveAccessibleDescription(
      "Everything you changed since version 1 is lost.",
    );
  });

  it("opens the program page once a later draft is discarded", async () => {
    // arrange
    answerDiscard(() =>
      HttpResponse.json({
        status: "discarded",
        redirectTo: programPagePath(CLIENT_ID),
      }),
    );
    const user = renderDialog(1);

    // act
    await user.click(
      within(confirmation()).getByRole("button", { name: "Discard draft" }),
    );

    // assert
    expect(
      await screen.findByRole("heading", { name: "Program page" }),
    ).toBeInTheDocument();
  });

  it("marks the draft as changed elsewhere when it is no longer a draft, saying nothing failed", async () => {
    // arrange
    answerDiscard(() =>
      HttpResponse.json({ error: "not-a-draft" }, { status: 409 }),
    );
    const user = renderDialog();

    // act
    await user.click(
      within(confirmation()).getByRole("button", { name: "Discard draft" }),
    );

    // assert
    expect(
      await screen.findByText("Builder, changed elsewhere"),
    ).toBeInTheDocument();
    expect(screen.queryByText(NOT_DISCARDED)).not.toBeInTheDocument();
  });

  it("says nothing changed after a failed discard, keeps both buttons, and drops the alert while trying again", async () => {
    // arrange
    answerDiscard(() => new HttpResponse(null, { status: 500 }));
    const user = renderDialog();
    await user.click(
      within(confirmation()).getByRole("button", { name: "Discard draft" }),
    );
    expect(await within(confirmation()).findByRole("alert")).toHaveTextContent(
      NOT_DISCARDED,
    );
    let release: () => void = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    answerDiscard(async () => {
      await released;

      return new HttpResponse(null, { status: 500 });
    });

    // act
    await user.click(
      within(confirmation()).getByRole("button", { name: "Discard draft" }),
    );

    // assert
    expect(
      await within(confirmation()).findByRole("button", {
        name: "Discarding…",
      }),
    ).toHaveAttribute("aria-busy", "true");
    expect(within(confirmation()).queryByRole("alert")).not.toBeInTheDocument();
    release();
  });
});
