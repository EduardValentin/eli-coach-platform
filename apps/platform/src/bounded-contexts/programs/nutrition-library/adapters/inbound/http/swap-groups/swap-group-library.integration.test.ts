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
  FoodLibraryJourney,
  VISITOR,
  type FoodRow,
} from "~integration-test-config/food-library-journey";
import {
  CLIENT_SESSION,
  COACH_SESSION,
  OTHER_COACH_SESSION,
  PlatformRig,
  type AccountSession,
} from "~integration-test-config/platform-rig";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import {
  SWAP_GROUPS_API,
  SwapGroupLibraryJourney,
  type SwapGroupFields,
} from "~integration-test-config/swap-group-library-journey";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const foodLibrary = new FoodLibraryJourney(rig);
const swapGroups = new SwapGroupLibraryJourney(rig);

const CREATED_AT = new Date("2026-12-27T09:00:00.000Z");
const EDITED_AT = new Date("2026-12-28T10:30:00.000Z");
const UNKNOWN_ID = "9e8d7c6b-5a49-4382-9716-a5b4c3d2e1f0";
const NOT_A_UUID = "not-a-group";

type Foods = {
  apple: FoodRow;
  banana: FoodRow;
  cherry: FoodRow;
  archived: FoodRow;
  othersMango: FoodRow;
};

type Problem = {
  problem: string;
  fieldsWith: (foods: Foods) => Partial<SwapGroupFields>;
  problems: Record<string, string>;
};

const PROBLEMS: Problem[] = [
  {
    problem: "no name",
    fieldsWith: () => ({ name: "   " }),
    problems: { name: "missing" },
  },
  {
    problem: "a name of 81 characters",
    fieldsWith: () => ({ name: "n".repeat(81) }),
    problems: { name: "too-long" },
  },
  {
    problem: "another group's name, recased and spaced",
    fieldsWith: () => ({ name: "  DAIRY " }),
    problems: { name: "taken" },
  },
  {
    problem: "an unknown food",
    fieldsWith: ({ banana }) => ({ foodIds: [banana.id, UNKNOWN_ID] }),
    problems: { foodIds: "unknown" },
  },
  {
    problem: "an archived food",
    fieldsWith: ({ banana, archived }) => ({
      foodIds: [banana.id, archived.id],
    }),
    problems: { foodIds: "unknown" },
  },
  {
    problem: "another coach's food",
    fieldsWith: ({ banana, othersMango }) => ({
      foodIds: [banana.id, othersMango.id],
    }),
    problems: { foodIds: "unknown" },
  },
];

const MALFORMED_BODIES: [string, unknown][] = [
  ["a body that is not JSON", "{"],
  ["a body missing its foods", { name: "Fruit" }],
  ["a food that is not text", { name: "Fruit", foodIds: [3] }],
];

let foods: Foods;

describe("swap group library integration", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
    await rig.provisionOtherCoach();
    foods = {
      apple: await addFood(COACH_SESSION, "Apple"),
      banana: await addFood(COACH_SESSION, "banana"),
      cherry: await addFood(COACH_SESSION, "Cherry"),
      archived: await addFood(COACH_SESSION, "Dragon fruit"),
      othersMango: await addFood(OTHER_COACH_SESSION, "Mango"),
    };
    await foodLibrary.archive(foods.archived.id);
  });

  afterEach(async () => {
    rig.releaseClock();
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  describe("creating a swap group", () => {
    it("stores the trimmed name and the foods as the signed-in coach's group and answers its id", async () => {
      // arrange
      await rig.holdClock(CREATED_AT);

      // act
      const response = await swapGroups.create(COACH_SESSION, {
        name: "  Fruit  ",
        foodIds: [foods.banana.id, foods.apple.id],
      });

      // assert
      expect(response.status).toBe(200);
      const answer = await response.json();
      expect(answer).toEqual({
        status: "saved",
        swapGroupId: expect.any(String),
      });
      expect(await swapGroups.swapGroupRows()).toEqual([
        {
          id: answer.swapGroupId,
          name: "Fruit",
          ownerSubjectId: COACH_SESSION.subjectId,
          foodNames: ["Apple", "banana"],
          createdAt: CREATED_AT,
          updatedAt: CREATED_AT,
        },
      ]);
    });

    it("stores a group with one food", async () => {
      // arrange
      const fields = { name: "Fruit", foodIds: [foods.apple.id] };

      // act
      const response = await swapGroups.create(COACH_SESSION, fields);

      // assert
      expect(response.status).toBe(200);
      expect(await storedGroups()).toEqual([["Fruit", ["Apple"]]]);
    });

    it("stores a group with no foods", async () => {
      // arrange
      const fields = { name: "Fruit", foodIds: [] };

      // act
      const response = await swapGroups.create(COACH_SESSION, fields);

      // assert
      expect(response.status).toBe(200);
      expect(await storedGroups()).toEqual([["Fruit", []]]);
    });

    it("moves a food of another group into the new one", async () => {
      // arrange
      await createGroup("Fruit", [foods.apple, foods.banana]);

      // act
      const response = await swapGroups.create(COACH_SESSION, {
        name: "Snacks",
        foodIds: [foods.apple.id],
      });

      // assert
      expect(response.status).toBe(200);
      expect(await storedGroups()).toEqual([
        ["Fruit", ["banana"]],
        ["Snacks", ["Apple"]],
      ]);
    });

    it.each(PROBLEMS)(
      "refuses $problem with 422 and its code, leaving every group as it was",
      async ({ fieldsWith, problems }) => {
        // arrange
        const dairy = await createGroup("Dairy", [foods.banana]);

        // act
        const response = await swapGroups.create(COACH_SESSION, {
          name: "Fruit",
          foodIds: [foods.apple.id],
          ...fieldsWith(foods),
        });

        // assert
        expect(response.status).toBe(422);
        expect(await response.json()).toEqual({ problems });
        expect(await swapGroups.swapGroupRows()).toEqual([dairy]);
      },
    );

    it("keeps one of two groups created at once under the same name and refuses the other as taken", async () => {
      // arrange
      const names = ["Fruit", " fruit"];

      // act
      const responses = await Promise.all(
        names.map((name) =>
          swapGroups.create(COACH_SESSION, { name, foodIds: [] }),
        ),
      );

      // assert
      expect(responses.map(({ status }) => status).sort()).toEqual([200, 422]);
      const refused = responses.find(({ status }) => status === 422);
      expect(await refused?.json()).toEqual({ problems: { name: "taken" } });
      expect(await swapGroups.swapGroupRows()).toHaveLength(1);
    });

    it.each(MALFORMED_BODIES)("answers 400 to %s", async (_case, body) => {
      // arrange
      const malformed = body;

      // act
      const response = await swapGroups.create(COACH_SESSION, malformed);

      // assert
      expect(response.status).toBe(400);
      expect(await swapGroups.swapGroupRows()).toEqual([]);
    });
  });

  describe("editing a swap group", () => {
    it("changes the name, writes exactly the chosen foods and keeps the moment it was created", async () => {
      // arrange
      await rig.holdClock(CREATED_AT);
      const fruit = await createGroup("Fruit", [foods.apple, foods.banana]);
      await rig.holdClock(EDITED_AT);

      // act
      const response = await swapGroups.edit(COACH_SESSION, fruit.id, {
        name: " Snacks ",
        foodIds: [foods.cherry.id, foods.banana.id],
      });

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "saved",
        swapGroupId: fruit.id,
      });
      expect(await swapGroups.swapGroupRows()).toEqual([
        {
          ...fruit,
          name: "Snacks",
          foodNames: ["banana", "Cherry"],
          updatedAt: EDITED_AT,
        },
      ]);
    });

    it("keeps its own name when only the letter case changes", async () => {
      // arrange
      const fruit = await createGroup("Fruit", [foods.apple]);

      // act
      const response = await swapGroups.edit(COACH_SESSION, fruit.id, {
        name: "FRUIT",
        foodIds: [foods.apple.id],
      });

      // assert
      expect(response.status).toBe(200);
      expect(await storedGroups()).toEqual([["FRUIT", ["Apple"]]]);
    });

    it("empties a group saved with no foods", async () => {
      // arrange
      const fruit = await createGroup("Fruit", [foods.apple, foods.banana]);

      // act
      const response = await swapGroups.edit(COACH_SESSION, fruit.id, {
        name: "Fruit",
        foodIds: [],
      });

      // assert
      expect(response.status).toBe(200);
      expect(await storedGroups()).toEqual([["Fruit", []]]);
    });

    it("moves chosen foods out of the groups they were in, which stay with what is left", async () => {
      // arrange
      await createGroup("Breakfast", [foods.apple, foods.banana]);
      await createGroup("Dessert", [foods.cherry]);
      const snacks = await createGroup("Snacks", []);

      // act
      const response = await swapGroups.edit(COACH_SESSION, snacks.id, {
        name: "Snacks",
        foodIds: [foods.apple.id, foods.cherry.id],
      });

      // assert
      expect(response.status).toBe(200);
      expect(await storedGroups()).toEqual([
        ["Breakfast", ["banana"]],
        ["Dessert", []],
        ["Snacks", ["Apple", "Cherry"]],
      ]);
    });

    it("keeps an archived food in the group it was in", async () => {
      // arrange
      const fruit = await createGroup("Fruit", [foods.apple, foods.cherry]);
      await foodLibrary.archive(foods.cherry.id);

      // act
      const response = await swapGroups.edit(COACH_SESSION, fruit.id, {
        name: "Fruit",
        foodIds: [foods.banana.id],
      });

      // assert
      expect(response.status).toBe(200);
      expect(await storedGroups()).toEqual([["Fruit", ["banana", "Cherry"]]]);
    });

    it("saves both of two groups that claim the same foods at once, leaving each food in one", async () => {
      // arrange
      const fruit = await createGroup("Fruit", []);
      const snacks = await createGroup("Snacks", []);
      const claimed = [foods.apple.id, foods.banana.id, foods.cherry.id];

      // act
      const responses = await Promise.all([
        swapGroups.edit(COACH_SESSION, fruit.id, {
          name: "Fruit",
          foodIds: claimed,
        }),
        swapGroups.edit(COACH_SESSION, snacks.id, {
          name: "Snacks",
          foodIds: [...claimed].reverse(),
        }),
      ]);

      // assert
      expect(responses.map(({ status }) => status)).toEqual([200, 200]);
      const placed = (await storedGroups()).flatMap(([, names]) => names);
      expect(placed.sort()).toEqual(["Apple", "Cherry", "banana"]);
    });

    it.each(PROBLEMS)(
      "refuses $problem with 422 and its code, leaving every group as it was",
      async ({ fieldsWith, problems }) => {
        // arrange
        const dairy = await createGroup("Dairy", [foods.banana]);
        const fruit = await createGroup("Fruit", [foods.apple]);

        // act
        const response = await swapGroups.edit(COACH_SESSION, fruit.id, {
          name: "Fruit",
          foodIds: [foods.cherry.id],
          ...fieldsWith(foods),
        });

        // assert
        expect(response.status).toBe(422);
        expect(await response.json()).toEqual({ problems });
        expect(await swapGroups.swapGroupRows()).toEqual([dairy, fruit]);
      },
    );

    it.each(MALFORMED_BODIES)(
      "answers 400 to %s, leaving the group as it was",
      async (_case, body) => {
        // arrange
        const fruit = await createGroup("Fruit", [foods.apple]);

        // act
        const response = await swapGroups.edit(COACH_SESSION, fruit.id, body);

        // assert
        expect(response.status).toBe(400);
        expect(await swapGroups.swapGroupRows()).toEqual([fruit]);
      },
    );

    it.each([
      ["an unknown group", UNKNOWN_ID],
      ["an id that is not a uuid", NOT_A_UUID],
    ])("answers 404 for %s", async (_case, swapGroupId) => {
      // arrange
      const fruit = await createGroup("Fruit", [foods.apple]);

      // act
      const response = await swapGroups.edit(COACH_SESSION, swapGroupId, {
        name: "Snacks",
        foodIds: [foods.apple.id],
      });

      // assert
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ status: "not-found" });
      expect(await swapGroups.swapGroupRows()).toEqual([fruit]);
    });
  });

  describe("deleting a swap group", () => {
    it("removes the group and keeps every food", async () => {
      // arrange
      const fruit = await createGroup("Fruit", [foods.apple, foods.banana]);
      const snacks = await createGroup("Snacks", [foods.cherry]);
      const foodsBefore = await foodLibrary.foodRows();

      // act
      const response = await swapGroups.delete(COACH_SESSION, fruit.id);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "deleted" });
      expect(await swapGroups.swapGroupRows()).toEqual([snacks]);
      expect(await foodLibrary.foodRows()).toEqual(foodsBefore);
    });

    it.each([
      ["an unknown group", UNKNOWN_ID],
      ["an id that is not a uuid", NOT_A_UUID],
    ])("answers 404 for %s", async (_case, swapGroupId) => {
      // arrange
      const fruit = await createGroup("Fruit", [foods.apple]);

      // act
      const response = await swapGroups.delete(COACH_SESSION, swapGroupId);

      // assert
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ status: "not-found" });
      expect(await swapGroups.swapGroupRows()).toEqual([fruit]);
    });
  });

  describe("the coach's Nutrition page", () => {
    it("shows each food's group, a dash for a food in none, and no group of another coach", async () => {
      // arrange
      await createGroup("Fruit", [foods.apple, foods.cherry]);
      await createGroup("Snacks", []);
      await swapGroups.createAccepted(OTHER_COACH_SESSION, {
        name: "Tropical",
        foodIds: [foods.othersMango.id],
      });

      // act
      const response = await foodLibrary.openLibrary(COACH_SESSION);

      // assert
      expect(response.status).toBe(200);
      const page = textNodesOf(await visibleDocument(response))
        .filter((text) => text.length > 0)
        .join(" ");
      expect(page).toContain(
        [
          "Apple Carb 52 0.3g 14g 0.2g Not checked Fruit",
          "banana Carb 52 0.3g 14g 0.2g Not checked —",
          "Cherry Carb 52 0.3g 14g 0.2g Not checked Fruit",
        ].join(" "),
      );
      expect(page).not.toContain("Tropical");
    });

    it("lists her groups and their foods A to Z whatever the letter case, leaving out archived foods", async () => {
      // arrange
      const snacks = await createGroup("Snacks", []);
      const fruit = await createGroup("fruit", [
        foods.cherry,
        foods.banana,
        foods.apple,
      ]);
      const dairy = await createGroup("Dairy", []);
      await swapGroups.createAccepted(OTHER_COACH_SESSION, {
        name: "Tropical",
        foodIds: [foods.othersMango.id],
      });
      await foodLibrary.archive(foods.apple.id);

      // act
      const listed = await swapGroups.swapGroupsOnLibraryPage(COACH_SESSION);

      // assert
      expect(listed).toEqual([
        { id: dairy.id, name: "Dairy", foodIds: [] },
        {
          id: fruit.id,
          name: "fruit",
          foodIds: [foods.banana.id, foods.cherry.id],
        },
        { id: snacks.id, name: "Snacks", foodIds: [] },
      ]);
    });
  });

  describe("whose groups they are", () => {
    it("stores a name another coach's group already has as her own", async () => {
      // arrange
      await swapGroups.createAccepted(OTHER_COACH_SESSION, {
        name: "Fruit",
        foodIds: [foods.othersMango.id],
      });

      // act
      const response = await swapGroups.create(COACH_SESSION, {
        name: "fruit",
        foodIds: [foods.apple.id],
      });

      // assert
      expect(response.status).toBe(200);
      const rows = await swapGroups.swapGroupRows();
      expect(
        rows.map(({ ownerSubjectId, foodNames }) => [
          ownerSubjectId,
          foodNames,
        ]),
      ).toEqual([
        [COACH_SESSION.subjectId, ["Apple"]],
        [OTHER_COACH_SESSION.subjectId, ["Mango"]],
      ]);
    });

    it("answers 404 to editing and deleting another coach's group, leaving it as it was", async () => {
      // arrange
      const others = await swapGroups.createAccepted(OTHER_COACH_SESSION, {
        name: "Fruit",
        foodIds: [foods.othersMango.id],
      });

      // act
      const answers = [
        await swapGroups.edit(COACH_SESSION, others.id, {
          name: "Snacks",
          foodIds: [foods.apple.id],
        }),
        await swapGroups.delete(COACH_SESSION, others.id),
      ];

      // assert
      expect(answers.map(({ status }) => status)).toEqual([404, 404]);
      expect(await swapGroups.swapGroupRows()).toEqual([others]);
    });
  });

  describe("who may write", () => {
    it.each([
      { who: "a signed-in client", requester: CLIENT_SESSION, status: 403 },
      { who: "a signed-out visitor", requester: VISITOR, status: 401 },
    ] as const)(
      "refuses $who on every swap group endpoint",
      async ({ requester, status }) => {
        // arrange
        await rig.provisionClient();
        const fruit = await createGroup("Fruit", [foods.apple]);
        const fields = { name: "Snacks", foodIds: [] };

        // act
        const answers = await Promise.all([
          swapGroups.create(requester, fields),
          swapGroups.edit(requester, fruit.id, fields),
          swapGroups.delete(requester, fruit.id),
        ]);

        // assert
        expect(answers.map((answer) => answer.status)).toEqual([
          status,
          status,
          status,
        ]);
        expect(await swapGroups.swapGroupRows()).toEqual([fruit]);
      },
    );
  });

  it.each([
    ["GET", SWAP_GROUPS_API, "POST"],
    ["PUT", SWAP_GROUPS_API, "POST"],
    ["GET", `${SWAP_GROUPS_API}/${UNKNOWN_ID}`, "PUT, DELETE"],
    ["POST", `${SWAP_GROUPS_API}/${UNKNOWN_ID}`, "PUT, DELETE"],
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

function addFood(coach: AccountSession, name: string): Promise<FoodRow> {
  return foodLibrary.createAccepted(coach, {
    name,
    category: "carb",
    icon: "apple",
    kcal: 52,
    protein: 0.3,
    carb: 14,
    fat: 0.2,
    defaultPortionGrams: 100,
    allergens: null,
    tagIds: [],
  });
}

function createGroup(name: string, members: readonly FoodRow[]) {
  return swapGroups.createAccepted(COACH_SESSION, {
    name,
    foodIds: members.map(({ id }) => id),
  });
}

async function storedGroups(): Promise<[string, string[]][]> {
  const rows = await swapGroups.swapGroupRows();

  return rows.map(({ name, foodNames }) => [name, foodNames]);
}
