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
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);

describe("public header during the waiting list integration", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOn();
    await rig.provisionCoach();
  });

  afterEach(async () => {
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  it("shows a signed-in coach her portal link and Sign Out", async () => {
    // arrange
    // act
    const response = await rig.requestAs(COACH_SESSION, "/");

    // assert
    const texts = textNodesOf(await visibleDocument(response));

    expect(response.status).toBe(200);
    expect(texts).toContain("Coach Portal");
    expect(texts).toContain("Sign Out");
  });

  it("shows an anonymous visitor neither a portal link, Sign Out nor Sign In", async () => {
    // arrange
    // act
    const response = await suite.request(new Request(suite.url("/")));

    // assert
    const texts = textNodesOf(await visibleDocument(response));

    expect(response.status).toBe(200);
    expect(texts).not.toContain("Coach Portal");
    expect(texts).not.toContain("Sign Out");
    expect(texts).not.toContain("Sign In");
  });
});
