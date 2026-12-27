import { test } from "../support/fixtures";
import {
  FIRST_BLOCK_SESSIONS,
  SESSION_LIBRARY,
  WARM_UP_LIBRARY,
} from "../support/session-library";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;

const [TRAINING_DAY] = FIRST_BLOCK_SESSIONS;

const FOCUS = "Focus until the next check-in";
const PERSONAL_NOTE = "Note from Eli";
const WARM_UP = "Warm-up";

const FOCUS_TEXT = "Squat depth and steady sleep";
const NOTE_TEXT = "Welcome aboard, we start slowly and build from there.";
const WARM_UP_LINE = "Then walk for **five** easy minutes.";
const WARM_UP_LINE_READ = "Then walk for five easy minutes.";
const WARM_UP_BOLD_WORD = "five";

test(
  "the coach writes a focus, a note and a warm-up line in the Texts tab, finds them after a reload, publishes, and the client reads them on her program and in her document",
  { tag: "@critical" },
  async ({
    clientProgram,
    coachProgramPage,
    exerciseRequests,
    page,
    programBuilder,
    programDocument,
    programSeed,
    provisionCoach,
    provisionSubmittedClient,
    publicNav,
    signIn,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await provisionCoach();
    const client = await provisionSubmittedClient("immediate", "approved");
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      ...WARM_UP_LIBRARY,
    ]);
    await programSeed.readyDraftFor(client.clientId);
    await setTallDesktopViewport(page);
    await programBuilder.open(client.clientId);
    await programBuilder.expectOpenFor(client.fullName, client.clientId);

    // act
    await programBuilder.openTexts();
    await programBuilder.writeText(FOCUS, FOCUS_TEXT);
    await programBuilder.finishText(FOCUS);
    await programBuilder.writeText(PERSONAL_NOTE, NOTE_TEXT);
    await programBuilder.finishText(PERSONAL_NOTE);
    await programBuilder.writeText(WARM_UP, WARM_UP_LINE);
    await programBuilder.finishText(WARM_UP);

    // assert
    await programBuilder.expectText(FOCUS, FOCUS_TEXT);
    await programBuilder.expectText(PERSONAL_NOTE, NOTE_TEXT);
    await programBuilder.expectText(WARM_UP, WARM_UP_LINE_READ);
    await programBuilder.expectBoldWord(WARM_UP_LINE_READ, WARM_UP_BOLD_WORD);
    await programBuilder.expectTextsProgress("Overview", "All texts ready");
    await programBuilder.expectSaved();

    // act
    await page.reload();

    // assert
    await programBuilder.expectText(FOCUS, FOCUS_TEXT);
    await programBuilder.expectText(PERSONAL_NOTE, NOTE_TEXT);
    await programBuilder.expectText(WARM_UP, WARM_UP_LINE_READ);
    await programBuilder.expectBoldWord(WARM_UP_LINE_READ, WARM_UP_BOLD_WORD);

    // act
    await programBuilder.openPublishDialog();
    await programBuilder.publishAsOffered();
    await coachProgramPage.expectPublishedToast(1);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await clientProgram.open();
    await clientProgram.chooseDay({
      weekday: TRAINING_DAY.weekday,
      session: TRAINING_DAY.name,
    });

    // assert
    await clientProgram.expectWarmUpGuide(WARM_UP_LINE_READ, WARM_UP_BOLD_WORD);

    // act
    await clientProgram.openDocument();

    // assert
    await programDocument.expectText(FOCUS_TEXT);
    await programDocument.expectText(NOTE_TEXT);
    await programDocument.expectText(WARM_UP_LINE_READ);
    await programDocument.expectBoldWord(WARM_UP_LINE_READ, WARM_UP_BOLD_WORD);
  },
);
