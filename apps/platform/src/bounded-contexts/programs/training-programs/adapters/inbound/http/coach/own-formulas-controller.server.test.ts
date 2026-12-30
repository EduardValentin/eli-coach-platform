import {
  OwnFormula,
  type CreateOwnFormulaResult,
  type CreateOwnFormulaUseCase,
  type DeleteOwnFormulaResult,
  type DeleteOwnFormulaUseCase,
  type EditOwnFormulaResult,
  type EditOwnFormulaUseCase,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import { describe, expect, it, vi } from "vitest";
import type {
  ResolvedSession,
  SessionAccount,
} from "~/bounded-contexts/access/public/session";

import { createRequestArgs } from "~/composition-root/test-support/request-args";

import { OwnFormulasController } from "./own-formulas-controller.server";

const FORMULA_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const NOT_A_UUID = "not-a-formula";
const MAX_BYTES = 4 * 1024;
const AT = new Date("2026-12-27T09:00:00.000Z");

const COACH: SessionAccount = {
  authSubjectId: "user_eli",
  id: "acct_eli",
  role: "COACH",
};

const REFUSED_SESSIONS: [string, ResolvedSession, number][] = [
  [
    "a signed-in client",
    {
      account: { authSubjectId: "user_ana", id: "acct_ana", role: "CLIENT" },
      kind: "authenticated",
    },
    403,
  ],
  ["a signed-out visitor", { kind: "anonymous" }, 401],
];

const FORMULA_REQUEST = {
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6.25,
  ageMultiplier: -4,
  constant: 0,
};

const FORMULA = OwnFormula.reconstitute({
  id: FORMULA_ID,
  ownerAccountId: COACH.id,
  ...FORMULA_REQUEST,
  createdAt: AT,
  updatedAt: AT,
});

const SAVED_ANSWER = {
  status: "saved",
  formula: { id: FORMULA_ID, ...FORMULA_REQUEST },
};

const UNREADABLE_BODIES: [string, unknown][] = [
  ["a body that is not JSON", "{"],
  ["a body missing its numbers", { name: "Strength clients" }],
  ["a number sent as text", { ...FORMULA_REQUEST, constant: "0" }],
  ["a body over 4 KiB", bodyOfBytes(MAX_BYTES + 1)],
];

function createController() {
  const createOwnFormula = {
    execute: vi.fn(async (): Promise<CreateOwnFormulaResult> => ({
      status: "created",
      formula: FORMULA,
    })),
  };
  const editOwnFormula = {
    execute: vi.fn(async (): Promise<EditOwnFormulaResult> => ({
      status: "edited",
      formula: FORMULA,
    })),
  };
  const deleteOwnFormula = {
    execute: vi.fn(async (): Promise<DeleteOwnFormulaResult> => ({
      status: "deleted",
    })),
  };
  const controller = new OwnFormulasController({
    createOwnFormulaUseCase:
      createOwnFormula as unknown as CreateOwnFormulaUseCase,
    editOwnFormulaUseCase: editOwnFormula as unknown as EditOwnFormulaUseCase,
    deleteOwnFormulaUseCase:
      deleteOwnFormula as unknown as DeleteOwnFormulaUseCase,
  });

  return { controller, createOwnFormula, editOwnFormula, deleteOwnFormula };
}

function argsFor(options: { session?: ResolvedSession; request: Request }) {
  const portal = {
    appBasePath: "/app",
    publicAppUrl: "https://evoa.fit",
    signInUrl: "https://accounts.evoa.fit/sign-in",
  };

  return createRequestArgs({
    portal,
    session: options.session ?? { account: COACH, kind: "authenticated" },
    request: options.request,
  });
}

function jsonRequest(method: "POST" | "PUT", body: unknown): Request {
  return new Request("https://evoa.fit/api/coach/resting-rate-formulas", {
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method,
  });
}

function deleteRequest(): Request {
  return new Request("https://evoa.fit/api/coach/resting-rate-formulas", {
    method: "DELETE",
  });
}

function bodyOfBytes(bytes: number): string {
  return JSON.stringify(FORMULA_REQUEST).padEnd(bytes, " ");
}

async function captureThrown(thunk: () => unknown): Promise<unknown> {
  try {
    await thunk();
    return undefined;
  } catch (thrown) {
    return thrown;
  }
}

describe("OwnFormulasController#create", () => {
  it("creates the formula for the signed-in coach, whatever owner the body names, and answers the whole formula", async () => {
    // arrange
    const { controller, createOwnFormula } = createController();

    // act
    const response = await controller.create(
      argsFor({
        request: jsonRequest("POST", {
          ...FORMULA_REQUEST,
          ownerAccountId: "acct_other",
        }),
      }),
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(SAVED_ANSWER);
    expect(createOwnFormula.execute).toHaveBeenCalledWith({
      ownerAccountId: COACH.id,
      draft: FORMULA_REQUEST,
    });
  });

  it("answers 422 with the problems of a draft that breaks a rule", async () => {
    // arrange
    const { controller, createOwnFormula } = createController();
    const problems = {
      name: "taken",
      weightMultiplier: "out-of-range",
      heightMultiplier: "too-precise",
      ageMultiplier: "out-of-range",
      constant: "too-precise",
    } as const;
    createOwnFormula.execute.mockResolvedValueOnce({
      status: "invalid",
      problems,
    });

    // act
    const response = await controller.create(
      argsFor({ request: jsonRequest("POST", FORMULA_REQUEST) }),
    );

    // assert
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ problems });
  });

  it.each(UNREADABLE_BODIES)(
    "answers 400 to %s without creating",
    async (_case, body) => {
      // arrange
      const { controller, createOwnFormula } = createController();

      // act
      const response = await controller.create(
        argsFor({ request: jsonRequest("POST", body) }),
      );

      // assert
      expect(response.status).toBe(400);
      expect(createOwnFormula.execute).not.toHaveBeenCalled();
    },
  );

  it("answers 500 when the creation failed", async () => {
    // arrange
    const { controller, createOwnFormula } = createController();
    createOwnFormula.execute.mockResolvedValueOnce({ status: "failed" });

    // act
    const response = await controller.create(
      argsFor({ request: jsonRequest("POST", FORMULA_REQUEST) }),
    );

    // assert
    expect(response.status).toBe(500);
  });

  it.each(REFUSED_SESSIONS)("refuses %s", async (_case, session, status) => {
    // arrange
    const { controller, createOwnFormula } = createController();

    // act
    const thrown = await captureThrown(() =>
      controller.create(
        argsFor({ session, request: jsonRequest("POST", FORMULA_REQUEST) }),
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(status);
    expect(createOwnFormula.execute).not.toHaveBeenCalled();
  });
});

describe("OwnFormulasController#edit", () => {
  it("edits the signed-in coach's formula and answers the whole formula", async () => {
    // arrange
    const { controller, editOwnFormula } = createController();

    // act
    const response = await controller.edit(
      argsFor({ request: jsonRequest("PUT", FORMULA_REQUEST) }),
      FORMULA_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(SAVED_ANSWER);
    expect(editOwnFormula.execute).toHaveBeenCalledWith({
      ownerAccountId: COACH.id,
      formulaId: FORMULA_ID,
      draft: FORMULA_REQUEST,
    });
  });

  it("answers 422 with the problems of a draft that breaks a rule", async () => {
    // arrange
    const { controller, editOwnFormula } = createController();
    editOwnFormula.execute.mockResolvedValueOnce({
      status: "invalid",
      problems: { name: "too-long" },
    });

    // act
    const response = await controller.edit(
      argsFor({ request: jsonRequest("PUT", FORMULA_REQUEST) }),
      FORMULA_ID,
    );

    // assert
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ problems: { name: "too-long" } });
  });

  it("answers 404 for a formula she does not have", async () => {
    // arrange
    const { controller, editOwnFormula } = createController();
    editOwnFormula.execute.mockResolvedValueOnce({ status: "not-found" });

    // act
    const response = await controller.edit(
      argsFor({ request: jsonRequest("PUT", FORMULA_REQUEST) }),
      FORMULA_ID,
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "not-found" });
  });

  it.each([
    ["an id that is not a uuid", NOT_A_UUID],
    ["no id", undefined],
  ])("answers 404 for %s without editing", async (_case, formulaId) => {
    // arrange
    const { controller, editOwnFormula } = createController();

    // act
    const response = await controller.edit(
      argsFor({ request: jsonRequest("PUT", FORMULA_REQUEST) }),
      formulaId,
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "not-found" });
    expect(editOwnFormula.execute).not.toHaveBeenCalled();
  });

  it.each(UNREADABLE_BODIES)(
    "answers 400 to %s without editing",
    async (_case, body) => {
      // arrange
      const { controller, editOwnFormula } = createController();

      // act
      const response = await controller.edit(
        argsFor({ request: jsonRequest("PUT", body) }),
        FORMULA_ID,
      );

      // assert
      expect(response.status).toBe(400);
      expect(editOwnFormula.execute).not.toHaveBeenCalled();
    },
  );

  it("answers 500 when the edit failed", async () => {
    // arrange
    const { controller, editOwnFormula } = createController();
    editOwnFormula.execute.mockResolvedValueOnce({ status: "failed" });

    // act
    const response = await controller.edit(
      argsFor({ request: jsonRequest("PUT", FORMULA_REQUEST) }),
      FORMULA_ID,
    );

    // assert
    expect(response.status).toBe(500);
  });

  it.each(REFUSED_SESSIONS)("refuses %s", async (_case, session, status) => {
    // arrange
    const { controller, editOwnFormula } = createController();

    // act
    const thrown = await captureThrown(() =>
      controller.edit(
        argsFor({ session, request: jsonRequest("PUT", FORMULA_REQUEST) }),
        FORMULA_ID,
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(status);
    expect(editOwnFormula.execute).not.toHaveBeenCalled();
  });
});

describe("OwnFormulasController#delete", () => {
  it("deletes the signed-in coach's formula", async () => {
    // arrange
    const { controller, deleteOwnFormula } = createController();

    // act
    const response = await controller.delete(
      argsFor({ request: deleteRequest() }),
      FORMULA_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "deleted" });
    expect(deleteOwnFormula.execute).toHaveBeenCalledWith({
      ownerAccountId: COACH.id,
      formulaId: FORMULA_ID,
    });
  });

  it("answers 404 for a formula she does not have", async () => {
    // arrange
    const { controller, deleteOwnFormula } = createController();
    deleteOwnFormula.execute.mockResolvedValueOnce({ status: "not-found" });

    // act
    const response = await controller.delete(
      argsFor({ request: deleteRequest() }),
      FORMULA_ID,
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "not-found" });
  });

  it("answers 404 for an id that is not a uuid without deleting", async () => {
    // arrange
    const { controller, deleteOwnFormula } = createController();

    // act
    const response = await controller.delete(
      argsFor({ request: deleteRequest() }),
      NOT_A_UUID,
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "not-found" });
    expect(deleteOwnFormula.execute).not.toHaveBeenCalled();
  });

  it("answers 500 when the deletion failed", async () => {
    // arrange
    const { controller, deleteOwnFormula } = createController();
    deleteOwnFormula.execute.mockResolvedValueOnce({ status: "failed" });

    // act
    const response = await controller.delete(
      argsFor({ request: deleteRequest() }),
      FORMULA_ID,
    );

    // assert
    expect(response.status).toBe(500);
  });

  it.each(REFUSED_SESSIONS)("refuses %s", async (_case, session, status) => {
    // arrange
    const { controller, deleteOwnFormula } = createController();

    // act
    const thrown = await captureThrown(() =>
      controller.delete(
        argsFor({ session, request: deleteRequest() }),
        FORMULA_ID,
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(status);
    expect(deleteOwnFormula.execute).not.toHaveBeenCalled();
  });
});
