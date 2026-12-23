// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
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

import { clientAction as addAttachment } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/attachments/check-in-form-attachments";
import { clientAction as removeAttachment } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/attachments/check-in-form-attachment";
import { clientAction as sendForm } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/client/own-check-in-form-submission";
import type { CheckInFormDraft } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-answers";
import type {
  KeptFileView,
  OwnCheckInFormPageView,
} from "~/bounded-contexts/programs/check-in-forms/public/unfinished-check-in-form";
import {
  CHECK_IN_FORMS_API_PATHS,
  CLIENT_CHECK_IN_FORM_PATH,
  checkInFormAttachmentPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import { CheckInFormScreen } from "./check-in-form-screen";

type User = ReturnType<typeof userEvent.setup>;

type AddRequest = {
  url: URL;
  attachmentId: string;
  sendId: string;
  fileName: string;
};

type SentRequest = {
  sendId: string;
  answers: Record<string, unknown>;
  attachments: string[];
};

type Answer = Response | Promise<Response>;

const SEND_ID = "5f1c3a8e-7b2d-4e6f-9a0b-1c2d3e4f5a6b";

const OPEN: OwnCheckInFormPageView = {
  form: {
    state: "form",
    now: "2026-12-08T12:00:00.000Z",
    dayOne: "2026-12-04T12:00:00.000Z",
    nextWeeklyCall: null,
    sentForms: [],
  },
  sendId: SEND_ID,
  unfinished: null,
};

const NO_ANSWERS: CheckInFormDraft = {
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

const KEPT_PHOTO: KeptFileView = {
  id: "7a0e2b4c-1d3f-4a5b-8c6d-9e0f1a2b3c4d",
  kind: "image",
  name: "kept-page.jpg",
  sizeBytes: 2048,
};

const KEPT_PDF: KeptFileView = {
  id: "8b1f3c5d-2e4a-4b6c-9d7e-0f1a2b3c4d5e",
  kind: "pdf",
  name: "kept-log.pdf",
  sizeBytes: 3072,
};

const MIB = 1024 * 1024;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const PICKER = "Add photos or a PDF";
const CAPTION = /^Photos of your log pages/;
const SEND = "Send to my coach";
const SENDING = "Sending…";
const CONFIRMED = "Your coach has your check-in form";
const NOT_SENT =
  "Your check-in form was not sent. Check your connection and try again.";
const ADDED = "Added";
const WAITING = "Waiting to upload";
const FAILED = "Upload failed.";
const TRY_AGAIN = "Try again";
const TEN_AT_MOST = "A check-in form takes 10 files at most.";
const NOT_REMOVED = "Not removed. Check your connection and try again.";

const OVERALL = /^How did you feel overall\?/;
const ENERGY = /^How was your energy\?/;
const SLEEP = /^How did you sleep\?/;
const SESSIONS = /^Sessions done/;
const WENT_WELL = /^What went well\?/;
const WAS_HARD = /^What was hard or did not work\?/;
const PAIN = /^Any pain or discomfort\?/;
const NUTRITION = /^How easy was the nutrition guidance to follow\?/;
const ANYTHING_ELSE = /^Anything else for your coach\?/;

const server = setupServer(
  http.put(
    `*${CHECK_IN_FORMS_API_PATHS.unfinished}`,
    () => new HttpResponse(null, { status: 204 }),
  ),
);

let addRequests: AddRequest[] = [];
let removalRequests: URL[] = [];
let sentRequests: SentRequest[] = [];
let attachmentIds = new Map<string, string>();
let pickedFiles = new Map<string, File>();

function deferred() {
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });

  return { released, release };
}

function picked(file: File): File {
  pickedFiles.set(file.name, file);

  return file;
}

function photo(name: string, size = 2048): File {
  return picked(new File([new Uint8Array(size)], name, { type: "image/jpeg" }));
}

function pdf(name: string): File {
  return picked(new File(["%PDF-1.7"], name, { type: "application/pdf" }));
}

function wordDocument(name: string): File {
  return picked(
    new File(["word"], name, {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }),
  );
}

function partOf(body: string, name: string): string {
  const match = new RegExp(
    `name="${name}"(?:; filename="([^"]*)")?\\r\\n(?:Content-Type: [^\\r]*\\r\\n)?\\r\\n([^\\r]*)`,
  ).exec(body);

  return match?.[1] ?? match?.[2] ?? "";
}

function oversizedPhoto(name: string): File {
  const file = photo(name, 1);
  Object.defineProperty(file, "size", { value: 10 * MIB + 1 });

  return file;
}

function added(file: File, id: string): Response {
  attachmentIds.set(file.name, id);

  return HttpResponse.json(
    {
      status: "added",
      attachment: {
        id,
        kind: file.type === "application/pdf" ? "pdf" : "image",
        name: file.name,
        sizeBytes: file.size,
      },
    },
    { status: 201 },
  );
}

function refused(refusal: string, status: number): Response {
  return HttpResponse.json({ status: "refused", refusal }, { status });
}

function idOf(name: string): string {
  const id = attachmentIds.get(name);
  if (!id) throw new Error(`${name} was never added`);

  return id;
}

function answerAdds(
  ...answers: ((file: File, attachmentId: string) => Answer)[]
) {
  let index = 0;

  server.use(
    http.post(
      `*${CHECK_IN_FORMS_API_PATHS.attachments}`,
      async ({ request }) => {
        const body = await request.text();
        const fileName = partOf(body, "file");
        const attachmentId = partOf(body, "attachmentId");
        addRequests.push({
          url: new URL(request.url),
          attachmentId,
          sendId: partOf(body, "sendId"),
          fileName,
        });
        const file = pickedFiles.get(fileName);
        if (!file) throw new Error(`${fileName} was never picked`);
        const answer = answers[Math.min(index, answers.length - 1)] ?? added;
        index += 1;

        return answer(file, attachmentId);
      },
    ),
  );
}

function answerRemovals(answer: () => Answer) {
  server.use(
    http.delete(
      `*${CHECK_IN_FORMS_API_PATHS.attachments}/:attachmentId`,
      ({ request }) => {
        removalRequests.push(new URL(request.url));

        return answer();
      },
    ),
  );
}

function answerSends(...answers: (() => Answer)[]) {
  let index = 0;

  server.use(
    http.post(
      `*${CHECK_IN_FORMS_API_PATHS.submissions}`,
      async ({ request }) => {
        sentRequests.push((await request.json()) as SentRequest);
        const answer = answers[Math.min(index, answers.length - 1)];
        index += 1;

        return answer ? answer() : HttpResponse.json({ status: "sent" });
      },
    ),
  );
}

function sent() {
  return HttpResponse.json({ status: "sent" });
}

function removed() {
  return new HttpResponse(null, { status: 204 });
}

function notFound() {
  return HttpResponse.json({ status: "not-found" }, { status: 404 });
}

function answersInOrder(...answers: (() => Answer)[]): () => Answer {
  let index = 0;

  return () => {
    const answer = answers[Math.min(index, answers.length - 1)];
    index += 1;

    return answer();
  };
}

/** Every text the status line took, in order, as a screen reader hears each change. */
function spokenBy(status: HTMLElement): () => string[] {
  const before: string[] = [];
  new MutationObserver((records) => {
    for (const record of records) {
      before.push(
        record.type === "characterData"
          ? (record.oldValue ?? "")
          : [...record.removedNodes].map((node) => node.textContent).join(""),
      );
    }
  }).observe(status, {
    characterData: true,
    characterDataOldValue: true,
    childList: true,
    subtree: true,
  });

  return () =>
    [...before, status.textContent ?? ""].filter((text) => text !== "");
}

function keptWith(...files: KeptFileView[]): OwnCheckInFormPageView {
  return { ...OPEN, unfinished: { answers: NO_ANSWERS, files } };
}

function keptFiles(count: number): KeptFileView[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `9c2a4d6e-3f5b-4c7d-8e9f-${String(index).padStart(12, "0")}`,
    kind: "image",
    name: `kept-${index + 1}.jpg`,
    sizeBytes: 2048,
  }));
}

function renderScreen(
  options: { loader?: () => null; view?: OwnCheckInFormPageView } = {},
) {
  const view = options.view ?? OPEN;
  const router = createMemoryRouter(
    [
      {
        loader: options.loader,
        Component: () => (
          <CheckInFormScreen
            checkInCallsHref="/client/checkins"
            programHref="/client/program"
            sentFormsHref="/client/program/check-in-forms"
            view={view}
          />
        ),
        path: CLIENT_CHECK_IN_FORM_PATH,
      },
      {
        action: frameworkModeAction(sendForm),
        path: CHECK_IN_FORMS_API_PATHS.submissions,
      },
      {
        action: frameworkModeAction(addAttachment),
        path: CHECK_IN_FORMS_API_PATHS.attachments,
      },
      {
        action: frameworkModeAction(removeAttachment),
        path: `${CHECK_IN_FORMS_API_PATHS.attachments}/:attachmentId`,
      },
    ],
    { initialEntries: [CLIENT_CHECK_IN_FORM_PATH] },
  );

  render(<RouterProvider router={router} />);

  return router;
}

function picker(): HTMLInputElement {
  return screen.getByLabelText(PICKER);
}

function part(): HTMLElement {
  return screen.getByRole("group", { name: CAPTION });
}

function row(name: string): HTMLElement {
  return within(part()).getByRole("listitem", { name });
}

function queryRow(name: string): HTMLElement | null {
  return within(part()).queryByRole("listitem", { name });
}

async function addFiles(user: User, ...files: File[]) {
  await user.upload(picker(), files);
}

async function untilAdded(...names: string[]) {
  for (const name of names) {
    await within(row(name)).findByText(ADDED);
  }
}

async function remove(user: User, name: string) {
  await user.click(screen.getByRole("button", { name: `Remove ${name}` }));
}

function question(name: RegExp): HTMLElement {
  return screen.getByRole("group", { name });
}

async function choose(user: User, name: RegExp, option: string) {
  await user.click(within(question(name)).getByRole("radio", { name: option }));
}

async function typeInto(user: User, name: RegExp, text: string) {
  await user.type(screen.getByRole("textbox", { name }), text);
}

async function fillValidForm(user: User) {
  await choose(user, OVERALL, "4");
  await choose(user, ENERGY, "3");
  await choose(user, SLEEP, "5");
  await user.type(screen.getByRole("spinbutton", { name: SESSIONS }), "3");
  await typeInto(user, WENT_WELL, "Kept every session.");
  await typeInto(user, WAS_HARD, "Sleep on Tuesday.");
  await choose(user, PAIN, "No");
  await choose(user, NUTRITION, "4");
}

async function send(user: User) {
  await user.click(screen.getByRole("button", { name: SEND }));
}

function expectEntriesKept() {
  expect(
    within(question(OVERALL)).getByRole("radio", { name: "4" }),
  ).toBeChecked();
  expect(screen.getByRole("spinbutton", { name: SESSIONS })).toHaveValue(3);
  expect(screen.getByRole("textbox", { name: WENT_WELL })).toHaveValue(
    "Kept every session.",
  );
}

function precedes(first: HTMLElement, second: HTMLElement): boolean {
  return Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

function setUp(): User {
  return userEvent.setup({ applyAccept: false });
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
  vi.spyOn(URL, "createObjectURL").mockImplementation(
    (file) => `blob:${(file as File).name}`,
  );
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  addRequests = [];
  removalRequests = [];
  sentRequests = [];
  attachmentIds = new Map();
  pickedFiles = new Map();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

describe("the log pages part of the check-in form", () => {
  it("asks for photos or a PDF of her log pages, marked optional, after her note and before send", () => {
    // arrange
    renderScreen();

    // act
    const logPages = part();

    // assert
    expect(logPages).toHaveAccessibleName(
      "Photos of your log pages (optional)",
    );
    expect(
      within(logPages).getByText(
        "Your coach sees the weights and reps you actually did.",
      ),
    ).toBeVisible();
    expect(picker()).toHaveAttribute(
      "accept",
      "image/jpeg,image/png,image/webp,application/pdf",
    );
    expect(picker()).toHaveAttribute("multiple");
    expect(picker()).not.toHaveAttribute("capture");
    expect(picker()).toHaveAccessibleDescription(
      "JPEG, PNG, WebP or PDF, up to 10 MB each, 10 files at most",
    );
    expect(within(logPages).queryByRole("list")).toBeNull();
    expect(
      precedes(screen.getByRole("textbox", { name: ANYTHING_ELSE }), picker()),
    ).toBe(true);
    expect(precedes(picker(), screen.getByRole("button", { name: SEND }))).toBe(
      true,
    );
  });

  it("uploads three picked photos one after the other, in the order picked, under one send identity", async () => {
    // arrange
    const user = setUp();
    const first = deferred();
    answerAdds(async (file, id) => {
      await first.released;

      return added(file, id);
    }, added);
    renderScreen();

    // act
    await addFiles(user, photo("a.jpg"), photo("b.jpg"), photo("c.jpg"));
    await within(row("a.jpg")).findByRole("progressbar");
    const uploadingNamed =
      within(row("a.jpg")).queryByRole("progressbar", {
        name: "Upload progress, a.jpg",
      }) !== null;
    const waiting = [row("b.jpg"), row("c.jpg")].map(
      (waitingRow) => within(waitingRow).queryByText(WAITING) !== null,
    );
    const addsWhileHeld = addRequests.length;
    first.release();
    await untilAdded("a.jpg", "b.jpg", "c.jpg");

    // assert
    expect(uploadingNamed).toBe(true);
    expect(waiting).toEqual([true, true]);
    expect(addsWhileHeld).toBe(1);
    expect(addRequests.map((request) => request.fileName)).toEqual([
      "a.jpg",
      "b.jpg",
      "c.jpg",
    ]);
    const [sendId] = addRequests.map((request) => request.sendId);
    expect(sendId).toBe(SEND_ID);
    expect(addRequests.every((request) => request.sendId === sendId)).toBe(
      true,
    );
    for (const name of ["a.jpg", "b.jpg", "c.jpg"]) {
      expect(row(name)).toHaveTextContent("2 KB");
    }
  });

  it("refuses a Word document and a file over 10 MB in the browser without uploading, and keeps her answers and files", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    renderScreen();
    await fillValidForm(user);
    await addFiles(user, photo("a.jpg"));
    await untilAdded("a.jpg");

    // act
    await addFiles(user, wordDocument("plan.docx"), oversizedPhoto("big.jpg"));

    // assert
    expect(row("plan.docx")).toHaveTextContent("Not a photo or a PDF.");
    expect(row("big.jpg")).toHaveTextContent("Larger than 10 MB.");
    expect(addRequests.map((request) => request.fileName)).toEqual(["a.jpg"]);
    expectEntriesKept();
    expect(row("a.jpg")).toHaveTextContent(ADDED);
  });

  it("shows the server's reason for a file it refuses, with no retry", async () => {
    // arrange
    const user = setUp();
    answerAdds(() => refused("unreadable", 422));
    renderScreen();

    // act
    await addFiles(user, photo("damaged.jpg"));

    // assert
    expect(
      await within(row("damaged.jpg")).findByText("This file cannot be read."),
    ).toBeVisible();
    expect(
      within(row("damaged.jpg")).queryByRole("button", { name: TRY_AGAIN }),
    ).toBeNull();
  });

  it("takes the first two of four files when eight are in and refuses the rest, then disables the picker at ten", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    renderScreen();
    const eight = Array.from({ length: 8 }, (_, index) =>
      photo(`page-${index + 1}.jpg`),
    );
    await addFiles(user, ...eight);
    await untilAdded(...eight.map((file) => file.name));

    // act
    await addFiles(
      user,
      photo("i.jpg"),
      photo("j.jpg"),
      photo("k.jpg"),
      photo("l.jpg"),
    );
    await untilAdded("i.jpg", "j.jpg");

    // assert
    expect(row("k.jpg")).toHaveTextContent(TEN_AT_MOST);
    expect(row("l.jpg")).toHaveTextContent(TEN_AT_MOST);
    expect(addRequests).toHaveLength(10);
    expect(picker()).toBeDisabled();
    expect(picker()).toHaveAccessibleDescription(
      "10 files added. Remove one to add another.",
    );
  });

  it("keeps a file whose upload failed, with a retry that adds it under the same attachment id", async () => {
    // arrange
    const user = setUp();
    answerAdds(() => HttpResponse.error(), added);
    renderScreen();
    await addFiles(user, photo("a.jpg"));
    const retry = await within(row("a.jpg")).findByRole("button", {
      name: TRY_AGAIN,
    });
    const failedShown = within(row("a.jpg")).queryByText(FAILED) !== null;

    // act
    await user.click(retry);

    // assert
    expect(failedShown).toBe(true);
    await untilAdded("a.jpg");
    expect(addRequests).toHaveLength(2);
    const [first, second] = addRequests.map((request) => request.attachmentId);
    expect(first).toMatch(UUID);
    expect(second).toBe(first);
  });

  it("shows a file as failed when the answer is a sign-in page", async () => {
    // arrange
    const user = setUp();
    answerAdds(
      () =>
        new HttpResponse("<html>Sign in</html>", {
          status: 401,
          headers: { "Content-Type": "text/html" },
        }),
    );
    renderScreen();

    // act
    await addFiles(user, photo("a.jpg"));

    // assert
    expect(await within(row("a.jpg")).findByText(FAILED)).toBeVisible();
    expect(
      within(row("a.jpg")).getByRole("button", { name: TRY_AGAIN }),
    ).toBeVisible();
  });

  it("removes an added file on the server and moves focus to the next file's remove button", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerRemovals(removed);
    renderScreen();
    await addFiles(user, photo("a.jpg"), photo("b.jpg"));
    await untilAdded("a.jpg", "b.jpg");

    // act
    await remove(user, "a.jpg");

    // assert
    await waitFor(() => expect(queryRow("a.jpg")).toBeNull());
    expect(removalRequests.map((url) => url.pathname)).toEqual([
      checkInFormAttachmentPath(idOf("a.jpg")),
    ]);
    expect(screen.getByRole("button", { name: "Remove b.jpg" })).toHaveFocus();
  });

  it("moves focus to the picker when the last file is removed", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerRemovals(removed);
    renderScreen();
    await addFiles(user, photo("a.jpg"));
    await untilAdded("a.jpg");

    // act
    await remove(user, "a.jpg");

    // assert
    await waitFor(() => expect(queryRow("a.jpg")).toBeNull());
    expect(picker()).toHaveFocus();
  });

  it("keeps the file and says it was not removed when the server cannot be reached", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerRemovals(() => HttpResponse.error());
    renderScreen();
    await addFiles(user, photo("a.jpg"));
    await untilAdded("a.jpg");

    // act
    await remove(user, "a.jpg");

    // assert
    expect(await within(row("a.jpg")).findByText(NOT_REMOVED)).toBeVisible();
    expect(row("a.jpg")).toHaveTextContent(ADDED);
    expect(within(part()).getByRole("status")).toHaveTextContent(
      "a.jpg was not removed. Try again.",
    );
  });

  it("takes the file's row away when the server says it is already gone", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerRemovals(notFound);
    renderScreen();
    await addFiles(user, photo("a.jpg"));
    await untilAdded("a.jpg");

    // act
    await remove(user, "a.jpg");

    // assert
    await waitFor(() => expect(queryRow("a.jpg")).toBeNull());
  });

  it.each([
    [
      "she is signed out",
      () =>
        new HttpResponse("<html>Sign in</html>", {
          status: 401,
          headers: { "Content-Type": "text/html" },
        }),
    ],
    ["the check-in form is already sent", () => refused("already-sent", 409)],
  ])(
    "keeps the file and says it was not removed when %s",
    async (_case, answer) => {
      // arrange
      const user = setUp();
      answerAdds(added);
      answerRemovals(answer);
      renderScreen();
      await addFiles(user, photo("a.jpg"));
      await untilAdded("a.jpg");

      // act
      await remove(user, "a.jpg");

      // assert
      expect(await within(row("a.jpg")).findByText(NOT_REMOVED)).toBeVisible();
      expect(row("a.jpg")).toHaveTextContent(ADDED);
      expect(within(part()).getByRole("status")).toHaveTextContent(
        "a.jpg was not removed. Try again.",
      );
    },
  );

  it("takes the row away when she tries again after a removal whose answer was lost", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerRemovals(answersInOrder(() => HttpResponse.error(), notFound));
    renderScreen();
    await addFiles(user, photo("a.jpg"));
    await untilAdded("a.jpg");
    await remove(user, "a.jpg");
    await within(row("a.jpg")).findByText(NOT_REMOVED);

    // act
    await remove(user, "a.jpg");

    // assert
    await waitFor(() => expect(queryRow("a.jpg")).toBeNull());
    expect(removalRequests).toHaveLength(2);
  });

  it("holds the send while a removal is on its way, then sends without the removed file", async () => {
    // arrange
    const user = setUp();
    const held = deferred();
    answerAdds(added);
    answerRemovals(async () => {
      await held.released;

      return removed();
    });
    answerSends(sent);
    renderScreen();
    await fillValidForm(user);
    await addFiles(user, photo("a.jpg"), photo("b.jpg"));
    await untilAdded("a.jpg", "b.jpg");
    await remove(user, "a.jpg");

    // act
    await send(user);
    const whileRemoving = (await screen.findByRole("alert")).textContent;
    const sendsWhileRemoving = sentRequests.length;
    held.release();
    await waitFor(() => expect(queryRow("a.jpg")).toBeNull());
    await send(user);

    // assert
    expect(whileRemoving).toBe(
      "a.jpg is still being removed. Wait a moment, then send.",
    );
    expect(sendsWhileRemoving).toBe(0);
    await screen.findByText(CONFIRMED);
    expect(sentRequests.map((request) => request.attachments)).toEqual([
      [idOf("b.jpg")],
    ]);
  });

  it("holds the send while a removal is on its way, and keeps the file and says so when the removal fails", async () => {
    // arrange
    const user = setUp();
    const held = deferred();
    answerAdds(added);
    answerRemovals(async () => {
      await held.released;

      return HttpResponse.error();
    });
    answerSends(sent);
    renderScreen();
    await fillValidForm(user);
    await addFiles(user, photo("a.jpg"));
    await untilAdded("a.jpg");
    await remove(user, "a.jpg");

    // act
    await send(user);
    const sendsWhileRemoving = sentRequests.length;
    held.release();
    await within(row("a.jpg")).findByText(NOT_REMOVED);
    const sendsBeforeSheSendsAgain = sentRequests.length;

    // assert
    expect(sendsWhileRemoving).toBe(0);
    expect(sendsBeforeSheSendsAgain).toBe(0);
    expect(row("a.jpg")).toHaveTextContent(ADDED);
    expect(within(part()).getByRole("status")).toHaveTextContent(
      "a.jpg was not removed. Try again.",
    );
  });

  it("asks the server to remove a file she stopped while it was uploading", async () => {
    // arrange
    const user = setUp();
    const held = deferred();
    answerAdds(async (file, id) => {
      await held.released;

      return added(file, id);
    });
    answerRemovals(notFound);
    renderScreen();
    await addFiles(user, photo("a.jpg"));
    await within(row("a.jpg")).findByRole("progressbar");

    // act
    await remove(user, "a.jpg");
    held.release();

    // assert
    await waitFor(() => expect(removalRequests).toHaveLength(1));
    expect(removalRequests[0]?.pathname).toBe(
      checkInFormAttachmentPath(addRequests[0]?.attachmentId ?? ""),
    );
    expect(queryRow("a.jpg")).toBeNull();
  });

  it("does not reload the page's data when she removes a file", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerRemovals(removed);
    const loads = vi.fn(() => null);
    renderScreen({ loader: loads });
    await screen.findByLabelText(PICKER);
    await addFiles(user, photo("a.jpg"));
    await untilAdded("a.jpg");
    const loadsBefore = loads.mock.calls.length;

    // act
    await remove(user, "a.jpg");
    await waitFor(() => expect(removalRequests).toHaveLength(1));
    await waitFor(() => expect(queryRow("a.jpg")).toBeNull());

    // assert
    expect(loads.mock.calls.length).toBe(loadsBefore);
  });

  it("stops an upload when she removes the file, and does not send it", async () => {
    // arrange
    const user = setUp();
    const held = deferred();
    answerAdds(async (file, id) => {
      if (file.name === "a.jpg") await held.released;

      return added(file, id);
    });
    answerSends(sent);
    renderScreen();
    await fillValidForm(user);
    await addFiles(user, photo("a.jpg"), photo("b.jpg"));
    await within(row("a.jpg")).findByRole("progressbar");

    // act
    await remove(user, "a.jpg");
    await untilAdded("b.jpg");
    held.release();
    await send(user);

    // assert
    await screen.findByText(CONFIRMED);
    expect(sentRequests.map((request) => request.attachments)).toEqual([
      [idOf("b.jpg")],
    ]);
  });

  it("asks the server to remove a failed file it may have stored, and removes a refused file without asking", async () => {
    // arrange
    const user = setUp();
    answerAdds(() => HttpResponse.error());
    answerRemovals(notFound);
    renderScreen();
    await addFiles(user, photo("a.jpg"), wordDocument("plan.docx"));
    await within(row("a.jpg")).findByText(FAILED);

    // act
    await remove(user, "a.jpg");
    await remove(user, "plan.docx");

    // assert
    expect(queryRow("a.jpg")).toBeNull();
    expect(queryRow("plan.docx")).toBeNull();
    await waitFor(() => expect(removalRequests).toHaveLength(1));
    expect(removalRequests[0]?.pathname).toBe(
      checkInFormAttachmentPath(addRequests[0]?.attachmentId ?? ""),
    );
  });

  it("opens an added photo in a dialog and offers an added PDF as a download", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    renderScreen();
    await addFiles(user, photo("a.jpg"), pdf("log.pdf"));
    await untilAdded("a.jpg", "log.pdf");

    const download = within(row("log.pdf")).getByRole("link", {
      name: "log.pdf",
    });

    // act
    await user.click(
      within(row("a.jpg")).getByRole("button", { name: "a.jpg" }),
    );

    // assert
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("img", { name: "a.jpg" })).toHaveAttribute(
      "src",
      expect.stringMatching(
        new RegExp(`${checkInFormAttachmentPath(idOf("a.jpg"))}$`),
      ),
    );
    expect(download.getAttribute("href")).toMatch(
      new RegExp(`${checkInFormAttachmentPath(idOf("log.pdf"))}$`),
    );
    expect(download).toHaveAttribute("download");
  });

  it("holds the send back while a file is uploading and while one has failed, says which, and moves focus there", async () => {
    // arrange
    const user = setUp();
    const held = deferred();
    answerAdds(async (file, id) => {
      if (file.name !== "a.jpg") return added(file, id);
      await held.released;

      return HttpResponse.error();
    });
    answerSends(sent);
    renderScreen();
    await fillValidForm(user);
    await addFiles(user, photo("a.jpg"));
    await within(row("a.jpg")).findByRole("progressbar");

    // act
    await send(user);
    const whileUploading = await screen.findByRole("alert");
    const focusedWhileUploading = whileUploading === document.activeElement;
    const sentenceWhileUploading = whileUploading.textContent;
    await addFiles(user, photo("b.jpg"), photo("c.jpg"));
    await send(user);
    const withTwoMore = screen.getByRole("alert").textContent;
    held.release();
    await within(row("a.jpg")).findByText(FAILED);
    await untilAdded("b.jpg", "c.jpg");
    await send(user);

    // assert
    expect(focusedWhileUploading).toBe(true);
    expect(sentenceWhileUploading).toBe(
      "a.jpg is not up yet. Wait, try again or remove it.",
    );
    expect(withTwoMore).toBe(
      "a.jpg and 2 more are not up yet. Wait, try again or remove them.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "a.jpg is not up yet. Wait, try again or remove it.",
    );
    expect(screen.getByRole("alert")).toHaveFocus();
    expect(part()).toHaveAccessibleDescription(
      "Your coach sees the weights and reps you actually did. a.jpg is not up yet. Wait, try again or remove it.",
    );
    expect(sentRequests).toHaveLength(0);
    expectEntriesKept();
  });

  it("says nothing about files not up yet when her send was refused for an answer, not held back for a file", async () => {
    // arrange
    const user = setUp();
    const held = deferred();
    answerAdds(async (file, id) => {
      await held.released;

      return added(file, id);
    });
    renderScreen();

    // act
    await send(user);
    await addFiles(user, photo("a.jpg"), photo("b.jpg"), photo("c.jpg"));

    // assert
    expect(screen.queryByText(/not up yet/)).toBeNull();
    expect(part()).not.toHaveAccessibleDescription(/not up yet/);
    held.release();
    await untilAdded("a.jpg", "b.jpg", "c.jpg");
    expect(part()).not.toHaveAccessibleDescription(/not up yet/);
  });

  it("sends once the upload finishes, with the added files' ids in list order", async () => {
    // arrange
    const user = setUp();
    const held = deferred();
    answerAdds(async (file, id) => {
      if (file.name === "a.jpg") await held.released;

      return added(file, id);
    });
    answerSends(sent);
    renderScreen();
    await fillValidForm(user);
    await addFiles(user, photo("a.jpg"), photo("b.jpg"));
    await send(user);

    // act
    held.release();
    await untilAdded("a.jpg", "b.jpg");
    await send(user);

    // assert
    await screen.findByText(CONFIRMED);
    expect(sentRequests).toHaveLength(1);
    expect(sentRequests[0]?.attachments).toEqual([
      idOf("a.jpg"),
      idOf("b.jpg"),
    ]);
    expect(sentRequests[0]?.sendId).toBe(addRequests[0]?.sendId);
  });

  it("does not hold the send back for a refused file, and does not send it", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerSends(sent);
    renderScreen();
    await fillValidForm(user);
    await addFiles(user, wordDocument("plan.docx"), photo("a.jpg"));
    await untilAdded("a.jpg");

    // act
    await send(user);

    // assert
    await screen.findByText(CONFIRMED);
    expect(sentRequests.map((request) => request.attachments)).toEqual([
      [idOf("a.jpg")],
    ]);
  });

  it("shows an answer problem at its field and keeps the files added, then sends them without uploading again", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerSends(sent);
    renderScreen();
    await fillValidForm(user);
    await user.clear(screen.getByRole("textbox", { name: WENT_WELL }));
    await addFiles(user, photo("a.jpg"), photo("b.jpg"), pdf("log.pdf"));
    await untilAdded("a.jpg", "b.jpg", "log.pdf");

    // act
    await send(user);
    const problemShown = screen.getByRole("textbox", { name: WENT_WELL });
    const focusedAtProblem = problemShown === document.activeElement;
    await typeInto(user, WENT_WELL, "Kept every session.");
    await send(user);

    // assert
    expect(focusedAtProblem).toBe(true);
    await screen.findByText(CONFIRMED);
    expect(sentRequests.map((request) => request.attachments)).toEqual([
      [idOf("a.jpg"), idOf("b.jpg"), idOf("log.pdf")],
    ]);
    expect(addRequests).toHaveLength(3);
  });

  it("sends a form with no files with an empty list and no question", async () => {
    // arrange
    const user = setUp();
    answerSends(sent);
    renderScreen();
    await fillValidForm(user);

    // act
    await send(user);

    // assert
    await screen.findByText(CONFIRMED);
    expect(sentRequests.map((request) => request.attachments)).toEqual([[]]);
  });

  it("keeps her files when the send fails, and sends them on the next try without uploading again", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerSends(
      () => new HttpResponse("Internal Server Error", { status: 500 }),
      sent,
    );
    renderScreen();
    await fillValidForm(user);
    await addFiles(user, photo("a.jpg"), photo("b.jpg"));
    await untilAdded("a.jpg", "b.jpg");
    await send(user);
    await screen.findByText(NOT_SENT);
    const keptAfterFailure = [row("a.jpg"), row("b.jpg")].map(
      (keptRow) => within(keptRow).queryByText(ADDED) !== null,
    );

    // act
    await send(user);

    // assert
    await screen.findByText(CONFIRMED);
    expect(keptAfterFailure).toEqual([true, true]);
    const listed = [idOf("a.jpg"), idOf("b.jpg")];
    expect(sentRequests.map((request) => request.attachments)).toEqual([
      listed,
      listed,
    ]);
    expect(addRequests).toHaveLength(2);
  });

  it("marks the files the server says are gone, says so at the part, and keeps her answers", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerSends(() =>
      HttpResponse.json(
        {
          status: "invalid",
          problems: [],
          attachmentsProblem: {
            reason: "gone",
            attachmentIds: [idOf("a.jpg")],
          },
        },
        { status: 422 },
      ),
    );
    renderScreen();
    await fillValidForm(user);
    await addFiles(user, photo("a.jpg"), photo("b.jpg"));
    await untilAdded("a.jpg", "b.jpg");

    // act
    await send(user);

    // assert
    expect(
      await within(row("a.jpg")).findByText("No longer there. Add it again."),
    ).toBeVisible();
    const problem = screen.getByRole("alert");
    expect(problem).toHaveTextContent(
      "Some files are no longer there. Add them again or remove them.",
    );
    await waitFor(() => expect(problem).toHaveFocus());
    expect(row("b.jpg")).toHaveTextContent(ADDED);
    expectEntriesKept();
  });

  it("stops saying some files are no longer there once she has removed the gone files", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerRemovals(removed);
    answerSends(() =>
      HttpResponse.json(
        {
          status: "invalid",
          problems: [],
          attachmentsProblem: {
            reason: "gone",
            attachmentIds: [idOf("a.jpg")],
          },
        },
        { status: 422 },
      ),
    );
    renderScreen();
    await fillValidForm(user);
    await addFiles(user, photo("a.jpg"), photo("b.jpg"));
    await untilAdded("a.jpg", "b.jpg");
    await send(user);
    await within(row("a.jpg")).findByText("No longer there. Add it again.");

    // act
    await remove(user, "a.jpg");

    // assert
    await waitFor(() => expect(queryRow("a.jpg")).toBeNull());
    expect(
      screen.queryByText(
        "Some files are no longer there. Add them again or remove them.",
      ),
    ).toBeNull();
  });

  it("switches adding and removing off while the form is being sent", async () => {
    // arrange
    const user = setUp();
    const held = deferred();
    answerAdds(added);
    answerSends(async () => {
      await held.released;

      return sent();
    });
    renderScreen();
    await fillValidForm(user);
    await addFiles(user, photo("a.jpg"));
    await untilAdded("a.jpg");

    // act
    await send(user);
    await screen.findByRole("button", { name: SENDING });

    // assert
    expect(picker()).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Remove a.jpg" }),
    ).toHaveAttribute("aria-disabled", "true");
    held.release();
    await screen.findByText(CONFIRMED);
  });

  it.each([
    [
      "already sent",
      "already-sent",
      409,
      "This check-in form is already sent.",
      "You already sent your check-in form, so these changes are not saved.",
    ],
    [
      "not available",
      "coaching-ended",
      403,
      "This check-in form is not available.",
      "This check-in form is not available, so these changes are not saved.",
    ],
    [
      "not available",
      "no-program",
      403,
      "This check-in form is not available.",
      "This check-in form is not available, so these changes are not saved.",
    ],
  ])(
    "refuses a file when the form is %s, says so in the alert, and disables the picker",
    async (_case, refusal, status, reason, alert) => {
      // arrange
      const user = setUp();
      answerAdds(() => refused(refusal, status));
      renderScreen();

      // act
      await addFiles(user, photo("a.jpg"));

      // assert
      expect(await within(row("a.jpg")).findByText(reason)).toBeVisible();
      expect(
        within(row("a.jpg")).queryByRole("button", { name: TRY_AGAIN }),
      ).toBeNull();
      expect(await screen.findByRole("alert")).toHaveTextContent(alert);
      expect(picker()).toBeDisabled();
    },
  );

  it("announces each file added, failed and refused in one polite status line", async () => {
    // arrange
    const user = setUp();
    answerAdds(added, () => HttpResponse.error());
    renderScreen();
    const status = within(part()).getByRole("status");

    // act
    await addFiles(user, photo("a.jpg"));
    await waitFor(() => expect(status).toHaveTextContent("a.jpg added."));
    await addFiles(user, photo("b.jpg"));
    await waitFor(() =>
      expect(status).toHaveTextContent("b.jpg was not uploaded."),
    );
    await addFiles(user, wordDocument("plan.docx"), oversizedPhoto("big.jpg"));

    // assert
    await waitFor(() =>
      expect(status).toHaveTextContent(
        "plan.docx was not added. Not a photo or a PDF. big.jpg was not added. Larger than 10 MB.",
      ),
    );
    expect(within(part()).getAllByRole("status")).toHaveLength(1);
    expect(status).toHaveClass("sr-only");
  });

  it("tells her an upload started and is halfway up while her focus is on an answer", async () => {
    // arrange
    const user = setUp();
    const held = deferred();
    answerAdds(async (file, id) => {
      await held.released;

      return added(file, id);
    });
    renderScreen();
    const spoken = spokenBy(within(part()).getByRole("status"));
    await addFiles(user, photo("a.jpg"));
    const answer = screen.getByRole("textbox", { name: WENT_WELL });
    await user.click(answer);

    // act
    held.release();
    await untilAdded("a.jpg");

    // assert
    expect(answer).toHaveFocus();
    expect(spoken().map((text) => text.trim())).toEqual(
      expect.arrayContaining([
        "Uploading a.jpg.",
        "a.jpg is halfway up.",
        "a.jpg added.",
      ]),
    );
  });

  it("changes the status line for each outcome even when the words repeat", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    answerRemovals(() => HttpResponse.error());
    renderScreen();
    await addFiles(user, photo("a.jpg"));
    await untilAdded("a.jpg");
    const spoken = spokenBy(within(part()).getByRole("status"));
    await user.click(screen.getByRole("textbox", { name: WENT_WELL }));

    // act
    await remove(user, "a.jpg");
    await within(row("a.jpg")).findByText(NOT_REMOVED);
    const afterFirst = spoken();
    await remove(user, "a.jpg");
    await waitFor(() =>
      expect(spoken().length).toBeGreaterThan(afterFirst.length),
    );

    // assert
    const [first, second] = spoken().slice(-2);
    expect([first?.trim(), second?.trim()]).toEqual([
      "a.jpg was not removed. Try again.",
      "a.jpg was not removed. Try again.",
    ]);
    expect(first).not.toBe(second);
  });

  it("announces each of two files with the same name as it is added", async () => {
    // arrange
    const user = setUp();
    answerAdds(added);
    renderScreen();
    const spoken = spokenBy(within(part()).getByRole("status"));

    // act
    await addFiles(user, photo("a.jpg"), photo("a.jpg"));
    await waitFor(() =>
      expect(within(part()).getAllByText(ADDED)).toHaveLength(2),
    );

    // assert
    expect(
      spoken().filter((text) => text.trim() === "a.jpg added."),
    ).toHaveLength(2);
  });

  it("shows a name with a direction control without it, and then the name the server stored", async () => {
    // arrange
    const user = setUp();
    const held = deferred();
    answerAdds(async (file, id) => {
      await held.released;
      attachmentIds.set(file.name, id);

      return HttpResponse.json(
        {
          status: "added",
          attachment: { id, kind: "pdf", name: "week-3.pdf", sizeBytes: 9 },
        },
        { status: 201 },
      );
    });
    renderScreen();
    await addFiles(user, pdf("week\u202Efdp.exe"));
    const whileUploading = row("weekfdp.exe");

    // act
    held.release();
    await within(
      await within(part()).findByRole("listitem", { name: "week-3.pdf" }),
    ).findByText(ADDED);

    // assert
    expect(whileUploading).toBeInTheDocument();
    expect(part()).not.toHaveTextContent("\u202E");
    expect(
      screen.getByRole("button", { name: "Remove week-3.pdf" }),
    ).toBeVisible();
    expect(within(part()).getByRole("status")).toHaveTextContent(
      "week-3.pdf added.",
    );
  });

  it("names the list, each file and each control by the file's name", async () => {
    // arrange
    const user = setUp();
    const held = deferred();
    answerAdds(async (file, id) => {
      if (file.name === "b.jpg") await held.released;

      return added(file, id);
    });
    renderScreen();

    // act
    await addFiles(user, photo("a.jpg"), photo("b.jpg"));
    await untilAdded("a.jpg");

    // assert
    expect(
      within(part()).getByRole("list", {
        name: "Photos of your log pages (optional)",
      }),
    ).toBeInTheDocument();
    expect(row("a.jpg")).toBeInTheDocument();
    expect(
      within(row("a.jpg")).getByRole("button", { name: "a.jpg" }),
    ).toBeVisible();
    expect(
      within(row("a.jpg")).getByRole("button", { name: "Remove a.jpg" }),
    ).toBeVisible();
    expect(
      await within(row("b.jpg")).findByRole("progressbar", {
        name: "Upload progress, b.jpg",
      }),
    ).toBeInTheDocument();
    expect(
      within(row("b.jpg")).getByRole("button", { name: "Remove b.jpg" }),
    ).toBeVisible();
    held.release();
    await untilAdded("b.jpg");
  });

  it("works by keyboard alone: add, retry, open, remove and send", async () => {
    // arrange
    const user = setUp();
    answerAdds(() => HttpResponse.error(), added);
    answerRemovals(removed);
    answerSends(sent);
    renderScreen();
    await fillValidForm(user);
    screen.getByRole("textbox", { name: ANYTHING_ELSE }).focus();
    const focused: string[] = [];
    const note = () => {
      const active = document.activeElement;
      focused.push(
        active === picker()
          ? PICKER
          : (active?.getAttribute("aria-label") ??
              active?.textContent?.trim() ??
              ""),
      );
    };

    // act
    await user.tab();
    note();
    await user.upload(picker(), [photo("a.jpg"), photo("b.jpg")]);
    await untilAdded("b.jpg");
    await within(row("a.jpg")).findByText(FAILED);
    await user.tab();
    note();
    await user.keyboard("{Enter}");
    await untilAdded("a.jpg");
    note();
    await user.tab();
    note();
    await user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    note();
    await user.tab();
    note();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(queryRow("b.jpg")).toBeNull());
    note();
    await user.tab();
    note();
    await user.keyboard("{Enter}");

    // assert
    expect(focused).toEqual([
      PICKER,
      TRY_AGAIN,
      "Remove a.jpg",
      "b.jpg",
      "b.jpg",
      "Remove b.jpg",
      "Remove a.jpg",
      SEND,
    ]);
    await screen.findByText(CONFIRMED);
    expect(sentRequests.map((request) => request.attachments)).toEqual([
      [idOf("a.jpg")],
    ]);
  });

  it("writes nothing to the browser's local or session storage and puts no file name in any address", async () => {
    // arrange
    const user = setUp();
    const written = vi.spyOn(Storage.prototype, "setItem");
    answerAdds(added);
    answerRemovals(removed);
    answerSends(sent);
    const router = renderScreen({ view: keptWith(KEPT_PHOTO, KEPT_PDF) });
    await fillValidForm(user);
    await addFiles(user, photo("a.jpg"), photo("b.jpg"));
    await untilAdded("a.jpg", "b.jpg");

    // act
    await remove(user, KEPT_PDF.name);
    await waitFor(() => expect(queryRow(KEPT_PDF.name)).toBeNull());
    await remove(user, "b.jpg");
    await waitFor(() => expect(queryRow("b.jpg")).toBeNull());
    await send(user);
    await screen.findByText(CONFIRMED);

    // assert
    expect(written).not.toHaveBeenCalled();
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
    const addresses = [
      ...addRequests.map((request) => request.url),
      ...removalRequests,
    ].map((url) => url.href);
    expect(addresses.join(" ")).not.toMatch(/a\.jpg|b\.jpg|kept-/);
    expect(router.state.location.search).toBe("");
  });

  describe("with files kept from an earlier visit", () => {
    it("shows each kept file added, with its name and size, and says nothing about them", () => {
      // arrange
      renderScreen({ view: keptWith(KEPT_PHOTO, KEPT_PDF) });

      // act
      const rows = within(part()).getAllByRole("listitem");

      // assert
      expect(rows).toHaveLength(2);
      expect(rows[0]).toBe(row(KEPT_PHOTO.name));
      expect(rows[1]).toBe(row(KEPT_PDF.name));
      expect(row(KEPT_PHOTO.name)).toHaveTextContent(`2 KB·${ADDED}`);
      expect(row(KEPT_PDF.name)).toHaveTextContent(`3 KB·${ADDED}`);
      expect(within(part()).getByRole("status")).toHaveTextContent("");
      expect(addRequests).toHaveLength(0);
    });

    it("previews a kept photo from its address, and shows the photo icon when it cannot load", () => {
      // arrange
      vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(
        false,
      );
      renderScreen({ view: keptWith(KEPT_PHOTO) });
      const preview = row(KEPT_PHOTO.name).querySelector("img");
      if (!preview) throw new Error("the kept photo has no preview");
      const src = preview.getAttribute("src");

      // act
      fireEvent.error(preview);

      // assert
      expect(src).toMatch(
        new RegExp(`${checkInFormAttachmentPath(KEPT_PHOTO.id)}$`),
      );
      expect(row(KEPT_PHOTO.name).querySelector("img")).toBeNull();
      expect(row(KEPT_PHOTO.name).querySelector("svg")).not.toBeNull();
    });

    it("opens a kept photo in a dialog and offers a kept PDF as a download, from their addresses", async () => {
      // arrange
      const user = setUp();
      renderScreen({ view: keptWith(KEPT_PHOTO, KEPT_PDF) });
      const download = within(row(KEPT_PDF.name)).getByRole("link", {
        name: KEPT_PDF.name,
      });

      // act
      await user.click(
        within(row(KEPT_PHOTO.name)).getByRole("button", {
          name: KEPT_PHOTO.name,
        }),
      );

      // assert
      const dialog = await screen.findByRole("dialog");
      expect(
        within(dialog).getByRole("img", { name: KEPT_PHOTO.name }),
      ).toHaveAttribute(
        "src",
        expect.stringMatching(
          new RegExp(`${checkInFormAttachmentPath(KEPT_PHOTO.id)}$`),
        ),
      );
      expect(download.getAttribute("href")).toMatch(
        new RegExp(`${checkInFormAttachmentPath(KEPT_PDF.id)}$`),
      );
      expect(download).toHaveAttribute("download");
    });

    it("removes a kept file on the server and takes its row away", async () => {
      // arrange
      const user = setUp();
      answerRemovals(removed);
      renderScreen({ view: keptWith(KEPT_PHOTO, KEPT_PDF) });

      // act
      await remove(user, KEPT_PHOTO.name);

      // assert
      await waitFor(() => expect(queryRow(KEPT_PHOTO.name)).toBeNull());
      expect(removalRequests.map((url) => url.pathname)).toEqual([
        checkInFormAttachmentPath(KEPT_PHOTO.id),
      ]);
      expect(
        screen.getByRole("button", { name: `Remove ${KEPT_PDF.name}` }),
      ).toHaveFocus();
    });

    it("keeps a kept file and says it was not removed when the server cannot be reached", async () => {
      // arrange
      const user = setUp();
      answerRemovals(() => HttpResponse.error());
      renderScreen({ view: keptWith(KEPT_PHOTO) });

      // act
      await remove(user, KEPT_PHOTO.name);

      // assert
      expect(
        await within(row(KEPT_PHOTO.name)).findByText(NOT_REMOVED),
      ).toBeVisible();
      expect(row(KEPT_PHOTO.name)).toHaveTextContent(ADDED);
    });

    it("sends the kept files' ids with the newly added one, in list order", async () => {
      // arrange
      const user = setUp();
      answerAdds(added);
      answerSends(sent);
      renderScreen({ view: keptWith(KEPT_PHOTO, KEPT_PDF) });
      await fillValidForm(user);
      await addFiles(user, photo("a.jpg"));
      await untilAdded("a.jpg");

      // act
      await send(user);

      // assert
      await screen.findByText(CONFIRMED);
      expect(sentRequests[0]?.attachments).toEqual([
        KEPT_PHOTO.id,
        KEPT_PDF.id,
        idOf("a.jpg"),
      ]);
      expect(addRequests.map((request) => request.sendId)).toEqual([SEND_ID]);
    });

    it("disables the picker with ten kept files", () => {
      // arrange
      const view = keptWith(...keptFiles(10));

      // act
      renderScreen({ view });

      // assert
      expect(picker()).toBeDisabled();
      expect(picker()).toHaveAccessibleDescription(
        "10 files added. Remove one to add another.",
      );
    });
  });
});
