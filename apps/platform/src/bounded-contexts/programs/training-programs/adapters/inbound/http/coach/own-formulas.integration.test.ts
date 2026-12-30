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
import {
  ClientOnboardingJourney,
  regularSubmission,
} from "~integration-test-config/client-onboarding-journey";
import {
  CLIENT_SESSION,
  COACH_SESSION,
  OTHER_COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  ANA,
  FIRST_PURCHASE,
  SECOND_PURCHASE,
  SubscriptionsJourney,
  type Visitor,
} from "~integration-test-config/subscriptions-journey";
import {
  clientSessionOf,
  OWN_FORMULAS_API,
  PREFILLED_BEGINNER_SETUP,
  SIGNED_OUT,
  STRENGTH_CLIENTS_FORMULA,
  TrainingProgramsJourney,
  type ClientAdmission,
} from "~integration-test-config/training-programs-journey";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const programs = new TrainingProgramsJourney(rig, onboarding);

const UNKNOWN_ID = "9e8d7c6b-5a49-4382-9716-a5b4c3d2e1f0";
const NOT_A_UUID = "not-a-formula";

const MARIA: Visitor = {
  email: "maria@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const PROBLEMS: [string, Record<string, unknown>, Record<string, string>][] = [
  ["no name", { name: "   " }, { name: "missing" }],
  ["a name of 81 characters", { name: "n".repeat(81) }, { name: "too-long" }],
  [
    "another formula's name, recased and spaced",
    { name: " strength CLIENTS " },
    { name: "taken" },
  ],
  [
    "a number above the limit",
    { weightMultiplier: 10000.01 },
    { weightMultiplier: "out-of-range" },
  ],
  [
    "a number of three decimals",
    { heightMultiplier: 6.255 },
    { heightMultiplier: "too-precise" },
  ],
];

const ENDURANCE_CLIENTS = {
  name: "Endurance clients",
  weightMultiplier: 9.5,
  heightMultiplier: 5,
  ageMultiplier: -3.25,
  constant: 20,
};

describe("the coach's own formulas integration", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
    await rig.provisionOtherCoach();
  });

  afterEach(async () => {
    rig.releaseClock();
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  describe("creating a formula", () => {
    it("answers the whole formula and offers it on the drafts of two different clients", async () => {
      // arrange
      const anasId = await clientWithDraft();
      const mariasId = await clientWithDraft({
        visitor: MARIA,
        purchase: SECOND_PURCHASE,
      });

      // act
      const response = await programs.createOwnFormula(COACH_SESSION, {
        ...STRENGTH_CLIENTS_FORMULA,
        name: "  Strength clients  ",
      });

      // assert
      expect(response.status).toBe(200);
      const answer = await response.json();
      expect(answer).toEqual({
        status: "saved",
        formula: { id: expect.any(String), ...STRENGTH_CLIENTS_FORMULA },
      });
      expect(await listedFor(anasId)).toEqual([answer.formula]);
      expect(await listedFor(mariasId)).toEqual([answer.formula]);
    });

    it.each([
      [
        "four zeros",
        {
          weightMultiplier: 0,
          heightMultiplier: 0,
          ageMultiplier: 0,
          constant: 0,
        },
      ],
      [
        "two decimals and the lowest number allowed",
        {
          weightMultiplier: 6.25,
          heightMultiplier: -0.29,
          ageMultiplier: 1.15,
          constant: -10000,
        },
      ],
    ])("saves %s and lists them as sent", async (_case, numbers) => {
      // arrange
      const clientId = await clientWithDraft();
      const fields = { name: "Strength clients", ...numbers };

      // act
      const response = await programs.createOwnFormula(COACH_SESSION, fields);

      // assert
      expect(response.status).toBe(200);
      expect(await listedFor(clientId)).toEqual([
        { id: expect.any(String), ...fields },
      ]);
    });

    it("lists her formulas A to Z whatever the letter case", async () => {
      // arrange
      const clientId = await clientWithDraft();

      // act
      for (const name of ["Strength", "endurance", "Dance"]) {
        await programs.createdOwnFormula(COACH_SESSION, {
          ...STRENGTH_CLIENTS_FORMULA,
          name,
        });
      }

      // assert
      const listed = await listedFor(clientId);
      expect(listed.map(({ name }) => name)).toEqual([
        "Dance",
        "endurance",
        "Strength",
      ]);
    });

    it.each(PROBLEMS)(
      "refuses %s with 422 and its code, saving nothing",
      async (_case, change, problems) => {
        // arrange
        const clientId = await clientWithDraft();
        const saved = await programs.createdOwnFormula(
          COACH_SESSION,
          STRENGTH_CLIENTS_FORMULA,
        );

        // act
        const response = await programs.createOwnFormula(COACH_SESSION, {
          ...ENDURANCE_CLIENTS,
          ...change,
        });

        // assert
        expect(response.status).toBe(422);
        expect(await response.json()).toEqual({ problems });
        expect(await listedFor(clientId)).toEqual([saved]);
      },
    );

    it("keeps one of two formulas created at once under the same name and refuses the other as taken", async () => {
      // arrange
      const names = ["Strength clients", " strength clients"];

      // act
      const responses = await Promise.all(
        names.map((name) =>
          programs.createOwnFormula(COACH_SESSION, {
            ...STRENGTH_CLIENTS_FORMULA,
            name,
          }),
        ),
      );

      // assert
      expect(responses.map(({ status }) => status).sort()).toEqual([200, 422]);
      const refused = responses.find(({ status }) => status === 422);
      expect(await refused?.json()).toEqual({ problems: { name: "taken" } });
    });

    it("answers 400 to a body it cannot read", async () => {
      // arrange
      const body = { ...STRENGTH_CLIENTS_FORMULA, constant: "-150" };

      // act
      const response = await programs.createOwnFormula(COACH_SESSION, body);

      // assert
      expect(response.status).toBe(400);
    });
  });

  describe("editing a formula", () => {
    it("changes its name and numbers and lists the new values", async () => {
      // arrange
      const clientId = await clientWithDraft();
      const { id } = await programs.createdOwnFormula(
        COACH_SESSION,
        STRENGTH_CLIENTS_FORMULA,
      );

      // act
      const response = await programs.editOwnFormula(
        COACH_SESSION,
        id,
        ENDURANCE_CLIENTS,
      );

      // assert
      const edited = { id, ...ENDURANCE_CLIENTS };
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "saved",
        formula: edited,
      });
      expect(await listedFor(clientId)).toEqual([edited]);
    });

    it("keeps its own name when only the letter case changes", async () => {
      // arrange
      const clientId = await clientWithDraft();
      const { id } = await programs.createdOwnFormula(COACH_SESSION, {
        ...STRENGTH_CLIENTS_FORMULA,
        name: "strength clients",
      });

      // act
      const response = await programs.editOwnFormula(
        COACH_SESSION,
        id,
        STRENGTH_CLIENTS_FORMULA,
      );

      // assert
      expect(response.status).toBe(200);
      expect(await listedFor(clientId)).toEqual([
        { id, ...STRENGTH_CLIENTS_FORMULA },
      ]);
    });

    it("refuses another formula's name as taken and keeps both", async () => {
      // arrange
      const clientId = await clientWithDraft();
      const strength = await programs.createdOwnFormula(
        COACH_SESSION,
        STRENGTH_CLIENTS_FORMULA,
      );
      const endurance = await programs.createdOwnFormula(
        COACH_SESSION,
        ENDURANCE_CLIENTS,
      );

      // act
      const response = await programs.editOwnFormula(
        COACH_SESSION,
        endurance.id,
        { ...ENDURANCE_CLIENTS, name: " STRENGTH clients" },
      );

      // assert
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({ problems: { name: "taken" } });
      expect(await listedFor(clientId)).toEqual([endurance, strength]);
    });
  });

  describe("deleting a formula", () => {
    it("removes it from the list, and answers 404 when it is deleted or edited again", async () => {
      // arrange
      const clientId = await clientWithDraft();
      const strength = await programs.createdOwnFormula(
        COACH_SESSION,
        STRENGTH_CLIENTS_FORMULA,
      );
      const endurance = await programs.createdOwnFormula(
        COACH_SESSION,
        ENDURANCE_CLIENTS,
      );

      // act
      const response = await programs.deleteOwnFormula(
        COACH_SESSION,
        strength.id,
      );
      const again = [
        await programs.deleteOwnFormula(COACH_SESSION, strength.id),
        await programs.editOwnFormula(
          COACH_SESSION,
          strength.id,
          STRENGTH_CLIENTS_FORMULA,
        ),
      ];

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "deleted" });
      expect(again.map(({ status }) => status)).toEqual([404, 404]);
      expect(await listedFor(clientId)).toEqual([endurance]);
    });
  });

  it.each([
    ["an unknown formula", UNKNOWN_ID],
    ["an id that is not a uuid", NOT_A_UUID],
  ])("answers 404 to editing and deleting %s", async (_case, formulaId) => {
    // arrange
    const notFound = { status: "not-found" };

    // act
    const answers = [
      await programs.editOwnFormula(
        COACH_SESSION,
        formulaId,
        ENDURANCE_CLIENTS,
      ),
      await programs.deleteOwnFormula(COACH_SESSION, formulaId),
    ];

    // assert
    expect(answers.map(({ status }) => status)).toEqual([404, 404]);
    expect(await Promise.all(answers.map((answer) => answer.json()))).toEqual([
      notFound,
      notFound,
    ]);
  });

  it("keeps another coach's formula out of her list and out of her reach, and lets both use one name", async () => {
    // arrange
    const clientId = await clientWithDraft();
    const others = await programs.createdOwnFormula(
      OTHER_COACH_SESSION,
      STRENGTH_CLIENTS_FORMULA,
    );
    const hers = await programs.createdOwnFormula(
      COACH_SESSION,
      STRENGTH_CLIENTS_FORMULA,
    );

    // act
    const answers = [
      await programs.editOwnFormula(
        COACH_SESSION,
        others.id,
        ENDURANCE_CLIENTS,
      ),
      await programs.deleteOwnFormula(COACH_SESSION, others.id),
    ];

    // assert
    expect(answers.map(({ status }) => status)).toEqual([404, 404]);
    expect(await listedFor(clientId)).toEqual([hers]);
    expect(
      await programs.ownFormulasInBuilder(OTHER_COACH_SESSION, clientId),
    ).toEqual([others]);
  });

  it.each([
    { who: "a signed-in client", requester: CLIENT_SESSION, status: 403 },
    { who: "a signed-out visitor", requester: SIGNED_OUT, status: 401 },
  ] as const)(
    "refuses $who on every own formula endpoint",
    async ({ requester, status }) => {
      // arrange
      await rig.provisionClient();
      const clientId = await clientWithDraft();
      const saved = await programs.createdOwnFormula(
        COACH_SESSION,
        STRENGTH_CLIENTS_FORMULA,
      );

      // act
      const answers = [
        await programs.createOwnFormula(requester, ENDURANCE_CLIENTS),
        await programs.editOwnFormula(requester, saved.id, ENDURANCE_CLIENTS),
        await programs.deleteOwnFormula(requester, saved.id),
      ];

      // assert
      expect(answers.map((answer) => answer.status)).toEqual([
        status,
        status,
        status,
      ]);
      expect(await listedFor(clientId)).toEqual([saved]);
    },
  );

  it.each([
    ["GET", OWN_FORMULAS_API, "POST"],
    ["PUT", OWN_FORMULAS_API, "POST"],
    ["GET", `${OWN_FORMULAS_API}/${UNKNOWN_ID}`, "PUT, DELETE"],
    ["POST", `${OWN_FORMULAS_API}/${UNKNOWN_ID}`, "PUT, DELETE"],
  ])("answers 405 to %s %s", async (method, target, allowed) => {
    // arrange
    const init = { method };

    // act
    const response = await rig.requestAs(COACH_SESSION, target, init);

    // assert
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe(allowed);
  });
});

async function clientWithDraft(
  admission: ClientAdmission = { visitor: ANA, purchase: FIRST_PURCHASE },
): Promise<string> {
  const clientId = await programs.approvedClient(
    clientSessionOf(admission.visitor),
    regularSubmission(),
    admission,
  );
  await programs.start(clientId, PREFILLED_BEGINNER_SETUP);

  return clientId;
}

function listedFor(clientId: string) {
  return programs.ownFormulasInBuilder(COACH_SESSION, clientId);
}
