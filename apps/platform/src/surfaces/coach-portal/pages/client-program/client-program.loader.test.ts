import { describe, expect, it, vi } from "vitest";

import {
  trainingProgramsContext,
  type TrainingProgramsFeature,
} from "~/bounded-contexts/programs/public/request-context";
import type { ProgramPageView } from "~/bounded-contexts/programs/training-programs/public/program-page";
import {
  contextEntry,
  createRequestArgs,
} from "~/composition-root/test-support/request-args";

import { loader, meta } from "./client-program";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";

const DRAFT_PAGE: ProgramPageView = {
  state: "draft",
  client: {
    clientId: CLIENT_ID,
    firstName: "Jane",
    lastName: "Doe",
    gender: "female",
  },
  coachingEnded: false,
  versionNumber: 1,
};

describe("coach client program page loader", () => {
  it("reads her program page for the client the address names", async () => {
    // arrange
    const { args, loadProgramPage } = routeArguments();

    // act
    const loaded = await loader(args);

    // assert
    expect(loaded).toEqual(DRAFT_PAGE);
    expect(loadProgramPage).toHaveBeenCalledWith(args, CLIENT_ID);
  });

  it("leaves the 404 an unknown client raises alone", async () => {
    // arrange
    const { args, loadProgramPage } = routeArguments();
    loadProgramPage.mockRejectedValue(
      new Response("Not Found", { status: 404 }),
    );

    // act
    const loading = loader(args);

    // assert
    await expect(loading).rejects.toMatchObject({ status: 404 });
  });
});

describe("coach client program page meta", () => {
  it("titles the page with her first name's program", () => {
    // act
    const descriptors = meta({ loaderData: DRAFT_PAGE } as Parameters<
      typeof meta
    >[0]);

    // assert
    expect(descriptors).toEqual([{ title: "Jane’s program | Evoa" }]);
  });

  it("titles a page that did not load as the program", () => {
    // act
    const descriptors = meta({ loaderData: undefined } as Parameters<
      typeof meta
    >[0]);

    // assert
    expect(descriptors).toEqual([{ title: "Program | Evoa" }]);
  });
});

function routeArguments() {
  const loadProgramPage = vi.fn().mockResolvedValue(DRAFT_PAGE);
  const args = createRequestArgs({
    contexts: [
      contextEntry(trainingProgramsContext, {
        coachProgramController: { loadProgramPage },
      } as unknown as TrainingProgramsFeature),
    ],
    params: { clientId: CLIENT_ID },
    request: new Request(`http://localhost/coach/clients/${CLIENT_ID}/program`),
  });

  return { args, loadProgramPage };
}
