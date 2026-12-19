import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import {
  CLIENT_SESSION,
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import {
  ANA,
  SubscriptionsJourney,
} from "~integration-test-config/subscriptions-journey";
import {
  clientSessionOf,
  PREFILLED_BEGINNER_SETUP,
  SIGNED_OUT,
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";
import { templateText } from "~/bounded-contexts/programs/training-programs/domain/program/program-templates";
import { standardGuideTexts } from "~/bounded-contexts/programs/training-programs/domain/program/program-texts";
import type {
  GuideTexts,
  ProgramContent,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const programs = new TrainingProgramsJourney(rig, onboarding);

const ANA_CLIENT = clientSessionOf(ANA);

const UTC = "UTC";

const VERSION_ONE_PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");

const VERSION_TWO_STARTED_AT = new Date("2026-12-16T12:00:00.000Z");

const VERSION_THREE_STARTED_AT = new Date("2026-12-18T12:00:00.000Z");

type TextChanges = {
  guideTexts: GuideTexts;
  changeNote: string;
  content?: ProgramContent;
};

describe("a version's guide texts and change note", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
  });

  afterEach(async () => {
    rig.releaseClock();
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  it("stores the eight standard guide texts and an empty change note in a new program's draft", async () => {
    // arrange
    const clientId = await programs.approvedClient(ANA_CLIENT);

    // act
    await programs.start(clientId, PREFILLED_BEGINNER_SETUP);

    // assert
    const [draft] = await programs.versionRowsOf(clientId);
    expect(draft?.guideTexts).toEqual(standardGuideTexts("en"));
    expect(draft?.changeNote).toBe("");
  });

  it("stores the Romanian standards in a new Romanian program's draft", async () => {
    // arrange
    const clientId = await programs.approvedClient(ANA_CLIENT);

    // act
    await programs.start(clientId, {
      ...PREFILLED_BEGINNER_SETUP,
      language: "ro",
    });

    // assert
    const [draft] = await programs.versionRowsOf(clientId);
    expect(draft?.guideTexts).toEqual(standardGuideTexts("ro"));
    expect(draft?.guideTexts).not.toEqual(standardGuideTexts("en"));
    const { blocks } = (await draftContentOf(clientId)).plan;
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      expect(block.introText).toBe(templateText(`block.${block.type}`, "ro"));
      expect(block.missedDayNote).toBe(templateText("missedDay", "ro"));
    }
  });

  it("stores a draft saved with every kind of text as sent", async () => {
    // arrange
    const clientId = await startedClient();
    const content = await draftContentOf(clientId);
    const [firstBlock, ...otherBlocks] = content.plan.blocks;
    if (!firstBlock) throw new Error("The draft holds no block.");
    const written: ProgramContent = {
      header: { title: "Strong spring", focus: "Legs", personalNote: "Hi Ana" },
      plan: {
        blocks: [
          {
            ...firstBlock,
            introText: "Block intro",
            clientNote: "Block note",
            split: { ...firstBlock.split, text: "Split text" },
            missedDayNote: "Missed a day",
          },
          ...otherBlocks,
        ],
      },
      nutritionNotes: "Eat well",
      lifestyleNotes: "Sleep well",
    };
    const guideTexts = { ...standardGuideTexts("en"), warmUp: "My warm-up" };

    // act
    const response = await saveDraftWith(clientId, {
      content: written,
      guideTexts,
      changeNote: "",
    });

    // assert
    expect(response.status).toBe(200);
    const [row] = await programs.versionRowsOf(clientId);
    expect(row).toMatchObject({ content: written, guideTexts, changeNote: "" });
  });

  it("never stores a change note for a version 1 draft", async () => {
    // arrange
    const clientId = await startedClient();

    // act
    const response = await saveDraftWith(clientId, {
      guideTexts: {},
      changeNote: "Why",
    });

    // assert
    expect(response.status).toBe(200);
    const [row] = await programs.versionRowsOf(clientId);
    expect(row?.changeNote).toBe("");
  });

  it("publishes version 2's change note with it and starts the draft of version 3 with its guide texts and without the note", async () => {
    // arrange
    const clientId = await publishedOnFriday();
    const guideTexts = { warmUp: "Version two's warm-up" };
    await publishVersionTwo(clientId, { guideTexts, changeNote: "Why" });

    // act
    await rig.holdClock(VERSION_THREE_STARTED_AT);
    const response = await programs.startVersion(clientId, COACH_SESSION);

    // assert
    expect(response.status).toBe(200);
    const [, versionTwo, versionThree] = await programs.versionRowsOf(clientId);
    expect(versionTwo).toMatchObject({
      number: 2,
      status: "published",
      guideTexts,
      changeNote: "Why",
    });
    expect(versionThree).toMatchObject({
      number: 3,
      status: "draft",
      guideTexts,
      changeNote: "",
    });
  });

  it("leaves version 1's row as it was while version 2 is saved and published", async () => {
    // arrange
    const clientId = await publishedOnFriday();
    const [versionOneBefore] = await programs.versionRowsOf(clientId);

    // act
    await publishVersionTwo(clientId, {
      guideTexts: { warmUp: "Mine" },
      changeNote: "Why",
    });

    // assert
    const [versionOneAfter] = await programs.versionRowsOf(clientId);
    expect(versionOneAfter).toEqual({
      ...versionOneBefore,
      status: "superseded",
    });
  });

  it("keeps the guide texts she did not edit unset in a draft stored without any", async () => {
    // arrange
    const clientId = await startedClient();
    await programs.storeDraftWithoutGuideTexts(clientId);

    // act
    const response = await saveDraftWith(clientId, {
      guideTexts: { progression: "Mine" },
      changeNote: "",
    });

    // assert
    expect(response.status).toBe(200);
    const [row] = await programs.versionRowsOf(clientId);
    expect(row?.guideTexts).toEqual({ progression: "Mine" });
  });

  it("keeps a cleared guide text cleared when it is saved, published and carried into the next version", async () => {
    // arrange
    const clientId = await publishedOnFriday();
    const cleared = { ...standardGuideTexts("en"), warmUp: "" };
    await rig.holdClock(VERSION_TWO_STARTED_AT);
    await programs.startVersion(clientId, COACH_SESSION);
    await saveDraftWith(clientId, { guideTexts: cleared, changeNote: "" });
    const [, savedDraft] = await programs.versionRowsOf(clientId);
    await publishAt(clientId, VERSION_TWO_STARTED_AT);
    const [, published] = await programs.versionRowsOf(clientId);

    // act
    await rig.holdClock(VERSION_THREE_STARTED_AT);
    await programs.startVersion(clientId, COACH_SESSION);

    // assert
    const [, , next] = await programs.versionRowsOf(clientId);
    expect(
      [savedDraft, published, next].map((row) => row?.guideTexts.warmUp),
    ).toEqual(["", "", ""]);
  });

  it.each([
    ["no guide texts", { changeNote: "" }],
    ["no change note", { guideTexts: {} }],
    [
      "a guide text it does not have",
      { guideTexts: { unknown: "x" }, changeNote: "" },
    ],
    [
      "a guide text that is not text",
      { guideTexts: { warmUp: 5 }, changeNote: "" },
    ],
  ])("refuses a save with %s and changes nothing", async (_case, texts) => {
    // arrange
    const clientId = await startedClient();
    const before = await programs.versionRowsOf(clientId);

    // act
    const response = await sendSave(clientId, texts);

    // assert
    expect(response.status).toBe(400);
    expect(await programs.versionRowsOf(clientId)).toEqual(before);
  });

  it("refuses a save carrying texts when no draft exists and changes nothing", async () => {
    // arrange
    const clientId = await publishedOnFriday();
    const [published] = await programs.versionRowsOf(clientId);
    const before = await programs.versionRowsOf(clientId);

    // act
    const refused = await programs.saveDraft(COACH_SESSION, clientId, {
      content: published?.content,
      guideTexts: { warmUp: "Mine" },
      changeNote: "Why",
      level: "beginner",
      language: "en",
      updatedAt: VERSION_ONE_PUBLISHED_AT.toISOString(),
    });

    // assert
    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ error: "not-a-draft" });
    expect(await programs.versionRowsOf(clientId)).toEqual(before);
  });

  it.each([
    ["a client account", CLIENT_SESSION, 403],
    ["a signed-out visitor", SIGNED_OUT, 302],
  ] as const)(
    "refuses a save carrying texts from %s and changes nothing",
    async (_case, requester, status) => {
      // arrange
      const clientId = await startedClient();
      await rig.provisionClient();
      const before = await programs.versionRowsOf(clientId);

      // act
      const response = await sendSave(
        clientId,
        { guideTexts: { warmUp: "Mine" }, changeNote: "" },
        requester,
      );

      // assert
      expect(response.status).toBe(status);
      expect(await programs.versionRowsOf(clientId)).toEqual(before);
    },
  );

  describe("the Texts address", () => {
    it("serves the draft with its texts written in place", async () => {
      // arrange
      const clientId = await startedClient();

      // act
      const response = await programs.openTexts(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      expect(response.status).toBe(200);
      expect(page).toContain(
        "<title>Texts · Overview · Ana Popescu | Evoa</title>",
      );
      const texts = textNodesOf(page);
      expect(
        texts.slice(texts.indexOf("Nutrition"), texts.indexOf("Nutrition") + 2),
      ).toEqual(["Nutrition", "(optional)"]);
      expect(page).toContain(
        "e.g. protein at every meal, two litres of water a day",
      );
    });

    it.each([
      ["with no program", "no-program", COACH_SESSION],
      ["with no draft", "published", COACH_SESSION],
      ["for a client account", "draft", CLIENT_SESSION],
      ["signed out", "draft", SIGNED_OUT],
    ] as const)(
      "behaves as the builder's address %s",
      async (_case, state, requester) => {
        // arrange
        const clientId = await clientWhoseProgramIs(state);
        if (requester === CLIENT_SESSION) await rig.provisionClient();
        const builder = await programs.openBuilder(requester, clientId);

        // act
        const texts = await programs.openTexts(requester, clientId);

        // assert
        expect(texts.status).toBe(builder.status);
        expect(destinationOf(texts)).toBe(destinationOf(builder));
        if (state === "no-program") {
          expect(textNodesOf(await visibleDocument(texts))).toContain(
            "No program yet",
          );
        }
      },
    );
  });
});

/** Where a redirect leads, without the way back it carries. */
function destinationOf(response: Response): string | null {
  const location = response.headers.get("location");
  if (location === null) return null;
  const url = new URL(location, "http://localhost");

  return url.origin + url.pathname;
}

async function clientWhoseProgramIs(
  state: "no-program" | "published" | "draft",
): Promise<string> {
  if (state === "published") return publishedOnFriday();
  if (state === "draft") return startedClient();

  return programs.approvedClient(ANA_CLIENT);
}

async function startedClient(): Promise<string> {
  const clientId = await programs.approvedClient(ANA_CLIENT);
  await programs.start(clientId, PREFILLED_BEGINNER_SETUP);

  return clientId;
}

function publishedOnFriday(): Promise<string> {
  return programs.beginnerPlanPublishedOn(VERSION_ONE_PUBLISHED_AT);
}

async function publishAt(clientId: string, instant: Date): Promise<void> {
  await rig.holdClock(instant);
  const response = await programs.publishStoredDraft(clientId, UTC);

  if (response.status !== 200) {
    throw new Error(
      `Publishing answered ${response.status}: ${await response.text()}`,
    );
  }
}

async function publishVersionTwo(
  clientId: string,
  changes: TextChanges,
): Promise<void> {
  await rig.holdClock(VERSION_TWO_STARTED_AT);
  const start = await programs.startVersion(clientId, COACH_SESSION);

  if (start.status !== 200) {
    throw new Error(`Starting version 2 answered ${start.status}.`);
  }

  const saved = await saveDraftWith(clientId, changes);

  if (saved.status !== 200) {
    throw new Error(`Saving version 2 answered ${saved.status}.`);
  }

  await publishAt(clientId, VERSION_TWO_STARTED_AT);
}

async function draftContentOf(clientId: string): Promise<ProgramContent> {
  const [draft] = await programs.draftRowsOf(clientId);

  if (!draft) throw new Error("Her program holds no draft.");

  return draft.content as ProgramContent;
}

function saveDraftWith(
  clientId: string,
  { content, ...texts }: TextChanges,
): Promise<Response> {
  return sendSave(clientId, texts, COACH_SESSION, content);
}

async function sendSave(
  clientId: string,
  texts: Record<string, unknown>,
  requester: Parameters<typeof programs.saveDraft>[0] = COACH_SESSION,
  content?: ProgramContent,
): Promise<Response> {
  const [program] = await programs.programRowsOf(clientId);
  const [draft] = await programs.draftRowsOf(clientId);

  if (!program || !draft) throw new Error("Her program holds no draft.");

  return programs.saveDraft(requester, clientId, {
    content: content ?? draft.content,
    level: program.level,
    language: program.language,
    updatedAt: draft.updatedAt.toISOString(),
    ...texts,
  });
}
