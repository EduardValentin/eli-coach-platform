import {
  MeasurementHistory,
  type ClientProfileReading,
  type MeasurementRecord,
  type CoachingFactsSnapshot,
  type ReadClientMeasurementHistoryUseCase,
  type ReadClientProfileUseCase,
  type UpdateClientProfileAsCoachUseCase,
} from "~/bounded-contexts/clients/client-profile/domain/client-profile";
import { describe, expect, it, vi } from "vitest";
import type {
  ResolvedSession,
  SessionAccount,
} from "~/bounded-contexts/access/public/session";

import { createRequestArgs } from "~/composition-root/test-support/request-args";

import { ClientProfileController } from "./client-profile-controller.server";

const CLIENT_ID = "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22";
const FIRST_ENTRY_ID = "0f5c7e1a-2b3d-4c5e-8f9a-1b2c3d4e5f60";
const SECOND_ENTRY_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const FRONT_PHOTO_ID = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";

const COACH: SessionAccount = {
  authSubjectId: "user_eli",
  id: "acct_eli",
  role: "COACH",
};

const CLIENT_SESSION: ResolvedSession = {
  account: { ...COACH, role: "CLIENT" },
  kind: "authenticated",
};

const ANONYMOUS_SESSION: ResolvedSession = { kind: "anonymous" };

const IDENTITY: ClientProfileReading["identity"] = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Popescu",
  email: "ana@example.com",
  dateOfBirth: "1994-03-14",
  gender: "female",
  country: "RO",
  phone: "+40712345678",
};

const IDENTITY_VIEW = {
  firstName: "Ana",
  lastName: "Popescu",
  email: "ana@example.com",
  dateOfBirth: "1994-03-14",
  gender: "female",
  country: "RO",
  phone: "+40712345678",
};

const OTHER_FACTS: Omit<CoachingFactsSnapshot, "allergens"> = {
  heightCm: 168,
  trainingDays: 3,
  sessionMinutes: 60,
  equipment: ["Full gym"],
  trainingPlace: "Gym",
  limitations: "",
  level: "beginner",
  primaryGoal: "Lose fat",
  goalWeightKg: 62,
  activityLevel: "Mostly sitting",
  cycleMode: "adapted",
  dietaryRestrictions: "None",
};

const EDITED_COACHING = { ...OTHER_FACTS, allergens: ["Milk", "kiwi"] };

const COACHING: CoachingFactsSnapshot = { ...OTHER_FACTS, allergens: null };

const SEEDED_READING: ClientProfileReading = {
  identity: IDENTITY,
  coaching: COACHING,
  coachNotes: "Prefers mornings.",
  preferences: { preferredCheckInWeekday: "monday", preferredChannel: "email" },
  avatarId: "avatar-7",
  startingWeightKg: 64.5,
  currentWeightKg: 63.8,
};

type UpdateResult = Awaited<
  ReturnType<UpdateClientProfileAsCoachUseCase["execute"]>
>;

describe("ClientProfileController load", () => {
  it("hands the coach her identity, coaching facts, notes, preferences, avatar and weights", async () => {
    // arrange
    const { clientProfileController, readClientProfile } = createController({
      reading: SEEDED_READING,
    });

    // act
    const profile = await clientProfileController.load(coachArgs(), CLIENT_ID);

    // assert
    expect(profile).toEqual({
      identity: IDENTITY_VIEW,
      coaching: COACHING,
      coachNotes: "Prefers mornings.",
      preferences: {
        preferredCheckInWeekday: "monday",
        preferredChannel: "email",
      },
      avatarUrl: `/api/client-profile/avatar/${CLIENT_ID}?v=avatar-7`,
      startingWeightKg: 64.5,
      currentWeightKg: 63.8,
    });
    expect(readClientProfile).toHaveBeenCalledWith(CLIENT_ID);
  });

  it("hands the coach her identity alone before her answers are approved", async () => {
    // arrange
    const { clientProfileController } = createController({
      reading: {
        ...SEEDED_READING,
        coaching: null,
        coachNotes: null,
        preferences: { preferredCheckInWeekday: null, preferredChannel: null },
        avatarId: null,
      },
    });

    // act
    const profile = await clientProfileController.load(coachArgs(), CLIENT_ID);

    // assert
    expect(profile).toMatchObject({
      coaching: null,
      coachNotes: null,
      avatarUrl: null,
    });
  });

  it("answers not found to a uuid that is no client", async () => {
    // arrange
    const { clientProfileController } = createController({ reading: null });

    // act
    const thrown = await captureThrown(() =>
      clientProfileController.load(coachArgs(), CLIENT_ID),
    );

    // assert
    expect((thrown as Response).status).toBe(404);
  });

  it("answers not found to an id that is not a uuid without reading any profile", async () => {
    // arrange
    const { clientProfileController, readClientProfile } = createController();

    // act
    const thrown = await captureThrown(() =>
      clientProfileController.load(coachArgs(), "not-a-uuid"),
    );

    // assert
    expect((thrown as Response).status).toBe(404);
    expect(readClientProfile).not.toHaveBeenCalled();
  });

  it("refuses a client account without reading any profile", async () => {
    // arrange
    const { clientProfileController, readClientProfile } = createController();

    // act
    const thrown = await captureThrown(() =>
      clientProfileController.load(
        coachArgs({ session: CLIENT_SESSION }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(403);
    expect(readClientProfile).not.toHaveBeenCalled();
  });

  it("sends an anonymous visitor to sign in without reading any profile", async () => {
    // arrange
    const { clientProfileController, readClientProfile } = createController();

    // act
    const thrown = await captureThrown(() =>
      clientProfileController.load(
        coachArgs({ session: ANONYMOUS_SESSION }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(302);
    expect(readClientProfile).not.toHaveBeenCalled();
  });
});

describe("ClientProfileController save", () => {
  it("saves her coaching facts, her allergens by name and the coach's notes and answers that it is saved", async () => {
    // arrange
    const { clientProfileController, updateClientProfile } = createController({
      update: { status: "saved" },
    });

    // act
    const response = await clientProfileController.save(
      saveArgs({ coaching: EDITED_COACHING, coachNotes: "Moved to mornings." }),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "saved" });
    expect(updateClientProfile).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      edit: { coaching: EDITED_COACHING, coachNotes: "Moved to mornings." },
    });
  });

  it.each([
    [{ status: "not-found" }, 404, { error: "not-found" }],
    [{ status: "not-seeded" }, 409, { error: "not-seeded" }],
    [{ status: "changed-meanwhile" }, 409, { error: "changed-meanwhile" }],
    [
      { status: "invalid", problems: { heightCm: "out-of-range" } },
      422,
      { problems: { heightCm: "out-of-range" } },
    ],
  ] satisfies [UpdateResult, number, unknown][])(
    "answers %o with %d",
    async (update, status, body) => {
      // arrange
      const { clientProfileController } = createController({ update });

      // act
      const response = await clientProfileController.save(
        saveArgs({ coaching: EDITED_COACHING, coachNotes: null }),
        CLIENT_ID,
      );

      // assert
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual(body);
    },
  );

  it("refuses a level the profile does not know without saving anything", async () => {
    // arrange
    const { clientProfileController, updateClientProfile } = createController();

    // act
    const response = await clientProfileController.save(
      saveArgs({
        coaching: { ...EDITED_COACHING, level: "elite" },
        coachNotes: null,
      }),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(400);
    expect(updateClientProfile).not.toHaveBeenCalled();
  });

  it.each([
    ["never asked", null, null],
    ["no allergies", [], []],
    ["names with space around them", ["  PEANUTS "], ["PEANUTS"]],
  ])("hands on her allergens as %s", async (_label, allergens, handedOn) => {
    // arrange
    const { clientProfileController, updateClientProfile } = createController({
      update: { status: "saved" },
    });

    // act
    const response = await clientProfileController.save(
      saveArgs({ coaching: { ...OTHER_FACTS, allergens }, coachNotes: null }),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(updateClientProfile).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      edit: {
        coaching: { ...OTHER_FACTS, allergens: handedOn },
        coachNotes: null,
      },
    });
  });

  it.each([
    ["no allergens key", OTHER_FACTS],
    ["a blank allergen name", { ...OTHER_FACTS, allergens: ["Milk", "  "] }],
    [
      "an allergen name past 200 characters",
      { ...OTHER_FACTS, allergens: ["a".repeat(201)] },
    ],
    [
      "allergens sorted by the sender",
      { ...OTHER_FACTS, allergens: { known: ["milk"], inOwnWords: [] } },
    ],
  ])(
    "refuses a request with %s without saving anything",
    async (_label, coaching) => {
      // arrange
      const { clientProfileController, updateClientProfile } =
        createController();

      // act
      const response = await clientProfileController.save(
        saveArgs({ coaching, coachNotes: null }),
        CLIENT_ID,
      );

      // assert
      expect(response.status).toBe(400);
      expect(updateClientProfile).not.toHaveBeenCalled();
    },
  );

  it("answers not found to an id that is not a uuid without saving anything", async () => {
    // arrange
    const { clientProfileController, updateClientProfile } = createController();

    // act
    const response = await clientProfileController.save(
      saveArgs({ coaching: EDITED_COACHING, coachNotes: null }),
      "not-a-uuid",
    );

    // assert
    expect(response.status).toBe(404);
    expect(updateClientProfile).not.toHaveBeenCalled();
  });

  it("refuses a client account without saving anything", async () => {
    // arrange
    const { clientProfileController, updateClientProfile } = createController();

    // act
    const thrown = await captureThrown(() =>
      clientProfileController.save(
        saveArgs(
          { coaching: EDITED_COACHING, coachNotes: null },
          { session: CLIENT_SESSION },
        ),
        CLIENT_ID,
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(403);
    expect(updateClientProfile).not.toHaveBeenCalled();
  });
});

describe("ClientProfileController load measurements", () => {
  it("hands the coach her entries newest first as rows with their photo ids and never where the photos are stored", async () => {
    // arrange
    const { clientProfileController, readClientMeasurementHistory } =
      createController({
        records: [
          {
            id: FIRST_ENTRY_ID,
            recordedAt: new Date("2026-09-01T09:00:00.000Z"),
            weightKg: 66.1,
            waistCm: 74,
            photos: [],
          },
          {
            id: SECOND_ENTRY_ID,
            recordedAt: new Date("2026-09-29T09:00:00.000Z"),
            weightKg: 64.5,
            waistCm: 72,
            hipsCm: 96.5,
            photos: [
              {
                id: FRONT_PHOTO_ID,
                entryId: SECOND_ENTRY_ID,
                clientId: CLIENT_ID,
                view: "front",
                reference: {
                  storageKey: `${CLIENT_ID}/${SECOND_ENTRY_ID}/${FRONT_PHOTO_ID}.bin`,
                  keyId: "local-1",
                },
                mimeType: "image/jpeg",
                sizeBytes: 182_431,
                createdAt: new Date("2026-09-29T09:00:00.000Z"),
              },
            ],
          },
        ],
      });

    // act
    const rows = await clientProfileController.loadMeasurements(
      coachArgs(),
      CLIENT_ID,
    );

    // assert
    expect(rows).toEqual([
      {
        id: SECOND_ENTRY_ID,
        recordedAt: "2026-09-29T09:00:00.000Z",
        weightKg: 64.5,
        waistCm: 72,
        hipsCm: 96.5,
        thighCm: null,
        armCm: null,
        photos: [{ id: FRONT_PHOTO_ID, view: "front" }],
      },
      {
        id: FIRST_ENTRY_ID,
        recordedAt: "2026-09-01T09:00:00.000Z",
        weightKg: 66.1,
        waistCm: 74,
        hipsCm: null,
        thighCm: null,
        armCm: null,
        photos: [],
      },
    ]);
    expect(readClientMeasurementHistory).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
    });
  });

  it("answers not found to an id that is not a uuid without reading any measurement", async () => {
    // arrange
    const { clientProfileController, readClientMeasurementHistory } =
      createController();

    // act
    const thrown = await captureThrown(() =>
      clientProfileController.loadMeasurements(coachArgs(), "not-a-uuid"),
    );

    // assert
    expect((thrown as Response).status).toBe(404);
    expect(readClientMeasurementHistory).not.toHaveBeenCalled();
  });

  it("refuses a client account without reading any measurement", async () => {
    // arrange
    const { clientProfileController, readClientMeasurementHistory } =
      createController();

    // act
    const thrown = await captureThrown(() =>
      clientProfileController.loadMeasurements(
        coachArgs({ session: CLIENT_SESSION }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(403);
    expect(readClientMeasurementHistory).not.toHaveBeenCalled();
  });
});

function createController(
  options: {
    reading?: ClientProfileReading | null;
    records?: MeasurementRecord[];
    update?: UpdateResult;
  } = {},
) {
  const readClientProfile = vi.fn().mockResolvedValue(options.reading ?? null);
  const updateClientProfile = vi
    .fn()
    .mockResolvedValue(options.update ?? { status: "saved" });
  const readClientMeasurementHistory = vi
    .fn()
    .mockResolvedValue(MeasurementHistory.of(options.records ?? []));
  const clientProfileController = new ClientProfileController({
    readClientMeasurementHistoryUseCase: {
      execute: readClientMeasurementHistory,
    } as unknown as ReadClientMeasurementHistoryUseCase,
    readClientProfileUseCase: {
      execute: readClientProfile,
    } as unknown as ReadClientProfileUseCase,
    updateClientProfileAsCoachUseCase: {
      execute: updateClientProfile,
    } as unknown as UpdateClientProfileAsCoachUseCase,
  });

  return {
    clientProfileController,
    readClientMeasurementHistory,
    readClientProfile,
    updateClientProfile,
  };
}

function coachArgs(options: { session?: ResolvedSession } = {}) {
  return createRequestArgs({
    ...sessionAccess(options.session),
    request: new Request(`https://evoa.fit/coach/clients/${CLIENT_ID}`),
  });
}

function saveArgs(body: unknown, options: { session?: ResolvedSession } = {}) {
  return createRequestArgs({
    ...sessionAccess(options.session),
    request: new Request(
      `https://evoa.fit/api/client-profile/coach/${CLIENT_ID}`,
      {
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
        method: "PUT",
      },
    ),
  });
}

function sessionAccess(session?: ResolvedSession) {
  return {
    portal: {
      appBasePath: "/",
      publicAppUrl: "https://evoa.fit",
      signInUrl: "https://accounts.evoa.fit/sign-in",
    },
    session: session ?? { account: COACH, kind: "authenticated" },
  };
}

async function captureThrown(thunk: () => unknown): Promise<unknown> {
  try {
    await thunk();
    return undefined;
  } catch (thrown) {
    return thrown;
  }
}
