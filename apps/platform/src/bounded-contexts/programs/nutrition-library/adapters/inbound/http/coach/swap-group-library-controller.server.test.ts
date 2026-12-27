import {
  SwapGroup,
  type CreateSwapGroupResult,
  type CreateSwapGroupUseCase,
  type DeleteSwapGroupResult,
  type DeleteSwapGroupUseCase,
  type EditSwapGroupResult,
  type EditSwapGroupUseCase,
  type ListSwapGroupsUseCase,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import { describe, expect, it, vi } from "vitest";
import type {
  ResolvedSession,
  SessionAccount,
} from "~/bounded-contexts/access/public/session";

import { createRequestArgs } from "~/composition-root/test-support/request-args";

import { SwapGroupLibraryController } from "./swap-group-library-controller.server";

const SWAP_GROUP_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const APPLE_ID = "3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f";
const NOT_A_UUID = "not-a-group";
const MAX_BYTES = 64 * 1024;
const AT = new Date("2026-12-27T09:00:00.000Z");

const COACH: SessionAccount = {
  authSubjectId: "user_eli",
  id: "acct_eli",
  role: "COACH",
};

const CLIENT_SESSION: ResolvedSession = {
  account: { authSubjectId: "user_ana", id: "acct_ana", role: "CLIENT" },
  kind: "authenticated",
};

const ANONYMOUS_SESSION: ResolvedSession = { kind: "anonymous" };

const REFUSED_SESSIONS: [string, ResolvedSession, number][] = [
  ["a signed-in client", CLIENT_SESSION, 403],
  ["a signed-out visitor", ANONYMOUS_SESSION, 401],
];

const FRUIT_REQUEST = { name: "Fruit", foodIds: [APPLE_ID] };

const FRUIT = SwapGroup.reconstitute({
  id: SWAP_GROUP_ID,
  ownerAccountId: COACH.id,
  ...FRUIT_REQUEST,
  createdAt: AT,
  updatedAt: AT,
});

function createController() {
  const listSwapGroups = {
    execute: vi.fn(async () => ({
      status: "listed" as const,
      swapGroups: [FRUIT],
    })),
  };
  const createSwapGroup = {
    execute: vi.fn(async (): Promise<CreateSwapGroupResult> => ({
      status: "created",
      swapGroup: FRUIT,
    })),
  };
  const editSwapGroup = {
    execute: vi.fn(async (): Promise<EditSwapGroupResult> => ({
      status: "edited",
      swapGroup: FRUIT,
    })),
  };
  const deleteSwapGroup = {
    execute: vi.fn(async (): Promise<DeleteSwapGroupResult> => ({
      status: "deleted",
    })),
  };
  const controller = new SwapGroupLibraryController({
    listSwapGroupsUseCase: listSwapGroups as unknown as ListSwapGroupsUseCase,
    createSwapGroupUseCase:
      createSwapGroup as unknown as CreateSwapGroupUseCase,
    editSwapGroupUseCase: editSwapGroup as unknown as EditSwapGroupUseCase,
    deleteSwapGroupUseCase:
      deleteSwapGroup as unknown as DeleteSwapGroupUseCase,
  });

  return {
    controller,
    listSwapGroups,
    createSwapGroup,
    editSwapGroup,
    deleteSwapGroup,
  };
}

function argsFor(
  options: { session?: ResolvedSession; request?: Request } = {},
) {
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
  return new Request("https://evoa.fit/api/coach/swap-groups", {
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method,
  });
}

function deleteRequest(): Request {
  return new Request("https://evoa.fit/api/coach/swap-groups", {
    method: "DELETE",
  });
}

function bodyOfBytes(bytes: number): string {
  return JSON.stringify(FRUIT_REQUEST).padEnd(bytes, " ");
}

async function captureThrown(thunk: () => unknown): Promise<unknown> {
  try {
    await thunk();
    return undefined;
  } catch (thrown) {
    return thrown;
  }
}

describe("SwapGroupLibraryController#list", () => {
  it("presents the signed-in coach's groups with their foods", async () => {
    // arrange
    const { controller, listSwapGroups } = createController();

    // act
    const library = await controller.list(argsFor());

    // assert
    expect(library).toEqual({
      swapGroups: [{ id: SWAP_GROUP_ID, ...FRUIT_REQUEST }],
    });
    expect(listSwapGroups.execute).toHaveBeenCalledWith(COACH.id);
  });

  it("refuses a signed-in client", async () => {
    // arrange
    const { controller, listSwapGroups } = createController();

    // act
    const thrown = await captureThrown(() =>
      controller.list(argsFor({ session: CLIENT_SESSION })),
    );

    // assert
    expect((thrown as Response).status).toBe(403);
    expect(listSwapGroups.execute).not.toHaveBeenCalled();
  });
});

describe("SwapGroupLibraryController#create", () => {
  it("creates the group for the signed-in coach and answers its id", async () => {
    // arrange
    const { controller, createSwapGroup } = createController();

    // act
    const response = await controller.create(
      argsFor({ request: jsonRequest("POST", FRUIT_REQUEST) }),
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "saved",
      swapGroupId: SWAP_GROUP_ID,
    });
    expect(createSwapGroup.execute).toHaveBeenCalledWith({
      ownerAccountId: COACH.id,
      draft: FRUIT_REQUEST,
    });
  });

  it("answers 422 with the problems of a draft that breaks a rule", async () => {
    // arrange
    const { controller, createSwapGroup } = createController();
    createSwapGroup.execute.mockResolvedValueOnce({
      status: "invalid",
      problems: { name: "taken", foodIds: "unknown" },
    });

    // act
    const response = await controller.create(
      argsFor({ request: jsonRequest("POST", FRUIT_REQUEST) }),
    );

    // assert
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      problems: { name: "taken", foodIds: "unknown" },
    });
  });

  it("reads a body of 64 KiB", async () => {
    // arrange
    const { controller } = createController();

    // act
    const response = await controller.create(
      argsFor({ request: jsonRequest("POST", bodyOfBytes(MAX_BYTES)) }),
    );

    // assert
    expect(response.status).toBe(200);
  });

  it.each([
    ["a body that is not JSON", "{"],
    ["a body missing its foods", { name: "Fruit" }],
    ["a food that is not text", { name: "Fruit", foodIds: [3] }],
    ["a body over 64 KiB", bodyOfBytes(MAX_BYTES + 1)],
  ])("answers 400 to %s without creating", async (_case, body) => {
    // arrange
    const { controller, createSwapGroup } = createController();

    // act
    const response = await controller.create(
      argsFor({ request: jsonRequest("POST", body) }),
    );

    // assert
    expect(response.status).toBe(400);
    expect(createSwapGroup.execute).not.toHaveBeenCalled();
  });

  it("answers 500 when the creation failed", async () => {
    // arrange
    const { controller, createSwapGroup } = createController();
    createSwapGroup.execute.mockResolvedValueOnce({ status: "failed" });

    // act
    const response = await controller.create(
      argsFor({ request: jsonRequest("POST", FRUIT_REQUEST) }),
    );

    // assert
    expect(response.status).toBe(500);
  });

  it.each(REFUSED_SESSIONS)("refuses %s", async (_case, session, status) => {
    // arrange
    const { controller, createSwapGroup } = createController();

    // act
    const thrown = await captureThrown(() =>
      controller.create(
        argsFor({ session, request: jsonRequest("POST", FRUIT_REQUEST) }),
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(status);
    expect(createSwapGroup.execute).not.toHaveBeenCalled();
  });
});

describe("SwapGroupLibraryController#edit", () => {
  it("edits the signed-in coach's group and answers its id", async () => {
    // arrange
    const { controller, editSwapGroup } = createController();

    // act
    const response = await controller.edit(
      argsFor({ request: jsonRequest("PUT", FRUIT_REQUEST) }),
      SWAP_GROUP_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "saved",
      swapGroupId: SWAP_GROUP_ID,
    });
    expect(editSwapGroup.execute).toHaveBeenCalledWith({
      ownerAccountId: COACH.id,
      swapGroupId: SWAP_GROUP_ID,
      draft: FRUIT_REQUEST,
    });
  });

  it("answers 422 with the problems of a draft that breaks a rule", async () => {
    // arrange
    const { controller, editSwapGroup } = createController();
    editSwapGroup.execute.mockResolvedValueOnce({
      status: "invalid",
      problems: { name: "too-long" },
    });

    // act
    const response = await controller.edit(
      argsFor({ request: jsonRequest("PUT", FRUIT_REQUEST) }),
      SWAP_GROUP_ID,
    );

    // assert
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ problems: { name: "too-long" } });
  });

  it("answers 404 for an unknown group", async () => {
    // arrange
    const { controller, editSwapGroup } = createController();
    editSwapGroup.execute.mockResolvedValueOnce({ status: "not-found" });

    // act
    const response = await controller.edit(
      argsFor({ request: jsonRequest("PUT", FRUIT_REQUEST) }),
      SWAP_GROUP_ID,
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "not-found" });
  });

  it.each([
    ["an id that is not a uuid", NOT_A_UUID],
    ["no id", undefined],
  ])("answers 404 for %s without editing", async (_case, swapGroupId) => {
    // arrange
    const { controller, editSwapGroup } = createController();

    // act
    const response = await controller.edit(
      argsFor({ request: jsonRequest("PUT", FRUIT_REQUEST) }),
      swapGroupId,
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "not-found" });
    expect(editSwapGroup.execute).not.toHaveBeenCalled();
  });

  it.each([
    ["a malformed body", { name: "Fruit" }],
    ["a body over 64 KiB", bodyOfBytes(MAX_BYTES + 1)],
  ])("answers 400 to %s without editing", async (_case, body) => {
    // arrange
    const { controller, editSwapGroup } = createController();

    // act
    const response = await controller.edit(
      argsFor({ request: jsonRequest("PUT", body) }),
      SWAP_GROUP_ID,
    );

    // assert
    expect(response.status).toBe(400);
    expect(editSwapGroup.execute).not.toHaveBeenCalled();
  });

  it("answers 500 when the edit failed", async () => {
    // arrange
    const { controller, editSwapGroup } = createController();
    editSwapGroup.execute.mockResolvedValueOnce({ status: "failed" });

    // act
    const response = await controller.edit(
      argsFor({ request: jsonRequest("PUT", FRUIT_REQUEST) }),
      SWAP_GROUP_ID,
    );

    // assert
    expect(response.status).toBe(500);
  });

  it.each(REFUSED_SESSIONS)("refuses %s", async (_case, session, status) => {
    // arrange
    const { controller, editSwapGroup } = createController();

    // act
    const thrown = await captureThrown(() =>
      controller.edit(
        argsFor({ session, request: jsonRequest("PUT", FRUIT_REQUEST) }),
        SWAP_GROUP_ID,
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(status);
    expect(editSwapGroup.execute).not.toHaveBeenCalled();
  });
});

describe("SwapGroupLibraryController#delete", () => {
  it("deletes the signed-in coach's group", async () => {
    // arrange
    const { controller, deleteSwapGroup } = createController();

    // act
    const response = await controller.delete(
      argsFor({ request: deleteRequest() }),
      SWAP_GROUP_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "deleted" });
    expect(deleteSwapGroup.execute).toHaveBeenCalledWith({
      ownerAccountId: COACH.id,
      swapGroupId: SWAP_GROUP_ID,
    });
  });

  it("answers 404 for an unknown group", async () => {
    // arrange
    const { controller, deleteSwapGroup } = createController();
    deleteSwapGroup.execute.mockResolvedValueOnce({ status: "not-found" });

    // act
    const response = await controller.delete(
      argsFor({ request: deleteRequest() }),
      SWAP_GROUP_ID,
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "not-found" });
  });

  it("answers 404 for an id that is not a uuid without deleting", async () => {
    // arrange
    const { controller, deleteSwapGroup } = createController();

    // act
    const response = await controller.delete(
      argsFor({ request: deleteRequest() }),
      NOT_A_UUID,
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "not-found" });
    expect(deleteSwapGroup.execute).not.toHaveBeenCalled();
  });

  it("answers 500 when the deletion failed", async () => {
    // arrange
    const { controller, deleteSwapGroup } = createController();
    deleteSwapGroup.execute.mockResolvedValueOnce({ status: "failed" });

    // act
    const response = await controller.delete(
      argsFor({ request: deleteRequest() }),
      SWAP_GROUP_ID,
    );

    // assert
    expect(response.status).toBe(500);
  });

  it.each(REFUSED_SESSIONS)("refuses %s", async (_case, session, status) => {
    // arrange
    const { controller, deleteSwapGroup } = createController();

    // act
    const thrown = await captureThrown(() =>
      controller.delete(
        argsFor({ session, request: deleteRequest() }),
        SWAP_GROUP_ID,
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(status);
    expect(deleteSwapGroup.execute).not.toHaveBeenCalled();
  });
});
