import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { SIGN_IN_PATH } from "~/bounded-contexts/access/public/paths";
import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  CLIENT_SESSION,
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);

const CLERK_SIGN_IN_FOR_SIGN_IN_PATH = `https://evoa.fit/sign-in?redirect_url=${encodeURIComponent("https://localhost:3000/sign-in")}`;
const EVIL_QUERY = "?redirect_url=https://evil.example";

describe("sign-in entry point", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
    await rig.provisionClient();
  });

  afterEach(async () => {
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  describe.each([
    ["with the waitlist off", async () => rig.switchWaitlistModeOff()],
    ["with the waitlist on", async () => rig.switchWaitlistModeOn()],
  ])("%s", (_name, arrangeWaitlist) => {
    beforeEach(arrangeWaitlist);

    it("sends an anonymous visitor to Clerk, returning to /sign-in", async () => {
      // arrange, act
      const response = await suite.request(
        new Request(suite.url(SIGN_IN_PATH)),
      );

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(
        CLERK_SIGN_IN_FOR_SIGN_IN_PATH,
      );
    });

    it("ignores a return address in the query", async () => {
      // arrange, act
      const response = await suite.request(
        new Request(suite.url(`${SIGN_IN_PATH}${EVIL_QUERY}`)),
      );

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(
        CLERK_SIGN_IN_FOR_SIGN_IN_PATH,
      );
    });

    it("sends the coach to her portal", async () => {
      // arrange, act
      const response = await rig.requestAs(
        COACH_SESSION,
        `${SIGN_IN_PATH}${EVIL_QUERY}`,
      );

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe("/coach");
    });

    it("sends a client to her portal", async () => {
      // arrange, act
      const response = await rig.requestAs(CLIENT_SESSION, SIGN_IN_PATH);

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe("/client");
    });
  });
});
