import type { ProgramLanguage } from "~/bounded-contexts/programs/training-programs/domain/program";
import { documentWordingOf } from "~/bounded-contexts/programs/training-programs/public/document-wording";

import { test } from "../support/fixtures";
import { EVIDENCE_PARTS } from "../support/program-document-page";
import {
  CARDIO_EXERCISE,
  CARDIO_SESSION,
  FIRST_BLOCK_SESSIONS,
  SESSION_LIBRARY,
  SUPERSET_SESSION,
  WARM_UP_LIBRARY,
} from "../support/session-library";
import {
  expectNoHorizontalScroll,
  setPhoneViewport,
  setTallDesktopViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;

const PHONE_HEIGHT = 844;
const NARROW_PHONE_WIDTH = 360;
const NARROW_SCREEN_WIDTH = 640;
const A4_VIEWPORT = { height: 1123, width: 794 };

const SESSIONS_THAT_FIT_A_PRINTED_PAGE = [
  ...FIRST_BLOCK_SESSIONS.map(({ name }) => name),
  CARDIO_SESSION,
];

const LANGUAGES: readonly {
  code: ProgramLanguage;
  chosenAs: string;
  title: string;
}[] = [
  { code: "en", chosenAs: "English", title: "English" },
  { code: "ro", chosenAs: "Romanian", title: "Romanian" },
];

for (const { code, chosenAs, title } of LANGUAGES) {
  test(
    `the coach publishes a program in ${title}, and the client's document fits a phone and a printed page`,
    { tag: "@completeness" },
    async ({
      clientProgram,
      coachProgramPage,
      exerciseRequests,
      libraryPanel,
      page,
      programBuilder,
      programDocument,
      programSeed,
      provisionCoach,
      provisionSubmittedClient,
      publicNav,
      sessionCard,
      signIn,
      signInAsCoach,
    }) => {
      test.setTimeout(JOURNEY_TIMEOUT_MS);
      const wording = documentWordingOf(code);
      const captureEveryPart = async (
        medium: "phone" | "print",
      ): Promise<void> => {
        for (const part of EVIDENCE_PARTS) {
          await programDocument.captureEvidence(
            part,
            `gen-305-${code}-${part}-${medium}`,
          );
        }
      };

      // arrange
      await provisionCoach();
      const client = await provisionSubmittedClient("immediate", "approved");
      await page.goto("/store");
      await signInAsCoach();
      await exerciseRequests.createManyAccepted([
        ...SESSION_LIBRARY,
        ...WARM_UP_LIBRARY,
        CARDIO_EXERCISE,
      ]);
      await programSeed.filledDraftFor(client.clientId);
      await setTallDesktopViewport(page);
      await programBuilder.open(client.clientId);
      await programBuilder.chooseLanguage(chosenAs);
      await programBuilder.openBlockFromSections(1, "Foundation");
      await programBuilder.openStrengthDay(SUPERSET_SESSION.name);
      await sessionCard.openLibraryFor("C · Accessories");
      await libraryPanel.add("Lateral raise");
      await libraryPanel.add("Calf raise");
      await sessionCard.chooseFromActions(
        "Lateral raise",
        "Superset with next",
      );
      await sessionCard.expectSuperset("C1 and C2");
      await sessionCard.expectActionsFocused("Lateral raise");
      await programBuilder.chooseDayKind("Saturday", "Cardio");
      await programBuilder.openCardioDay("Saturday");
      await programBuilder.chooseCardioPreset(CARDIO_SESSION);
      await programBuilder.expectSaved();
      await programBuilder.openPublishDialog();
      await programBuilder.publishAsOffered();
      await coachProgramPage.expectPublishedToast(1);
      await page.goto("/");
      await publicNav.signOut();
      await page.goto("/store");
      await signIn();
      await clientProgram.open();

      // act
      await clientProgram.openDocument();

      // assert
      await programDocument.expectLanguage(code);
      await programDocument.expectHeading(wording.glance.heading);
      await programDocument.expectColumnHeading("RIR");

      // act
      await setPhoneViewport(page);
      await page.setViewportSize({
        height: PHONE_HEIGHT,
        width: NARROW_PHONE_WIDTH,
      });

      // assert
      await expectNoHorizontalScroll(page);
      await programDocument.expectNothingClipped();

      // act
      await captureEveryPart("phone");
      await page.setViewportSize({
        height: PHONE_HEIGHT,
        width: NARROW_SCREEN_WIDTH,
      });

      // assert
      await programDocument.expectNothingClipped();

      // act
      await page.setViewportSize(A4_VIEWPORT);
      await page.emulateMedia({ media: "print" });

      // assert
      await programDocument.expectNothingClipped();
      await programDocument.expectDayPagesFitAPrintedPage(
        SESSIONS_THAT_FIT_A_PRINTED_PAGE,
      );
      await captureEveryPart("print");
    },
  );
}
