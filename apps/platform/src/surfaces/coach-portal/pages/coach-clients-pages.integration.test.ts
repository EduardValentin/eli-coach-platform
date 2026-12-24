import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { coachCheckInFormPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  CheckInFormsJourney,
  endAnasCoaching,
  expectStatus,
  VALID_ANSWERS,
} from "~integration-test-config/check-in-forms-journey";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import {
  ClientProfileJourney,
  coachAvatarApi,
} from "~integration-test-config/client-profile-journey";
import {
  ANA,
  SubscriptionsJourney,
} from "~integration-test-config/subscriptions-journey";
import { ClientsJourney } from "~integration-test-config/clients-journey";
import {
  CLIENT_SESSION,
  COACH_SESSION,
  PlatformRig,
  type AccountSession,
} from "~integration-test-config/platform-rig";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import {
  stripeSubscriptionObject,
  SubscriptionLifecycleJourney,
} from "~integration-test-config/subscription-lifecycle-journey";
import { ExerciseLibraryJourney } from "~integration-test-config/exercise-library-journey";
import { smallWebp } from "~integration-test-config/sample-images";
import {
  BACK_SQUAT,
  beginnerPlan,
  clientSessionOf,
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const clients = new ClientsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const profiles = new ClientProfileJourney(rig);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);
const forms = new CheckInFormsJourney(rig);

const CLIENTS_PAGE = "/coach/clients";
const UNKNOWN_CLIENT_ID = "0b8d2f7e-2f55-4d3e-9d7c-7d7a3f1c2b10";

const ADMITTED_CLIENT: AccountSession = {
  sessionId: "sess_clients_page_client",
  subjectId: "user_clients_page_client",
};

const ANA_OWN = clientSessionOf(ANA);
const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const PAIN_ANSWERS = {
  ...VALID_ANSWERS,
  pain: true,
  painWhere: "Left knee, below the kneecap.",
  painWhen: "Walking down the stairs.",
};
const DECEMBER_8 = new Date("2026-12-08T12:00:00.000Z");
const DECEMBER_22 = new Date("2026-12-22T12:00:00.000Z");

describe("coach clients pages integration", () => {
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

  describe("the clients list", () => {
    it("lists a paid client as Invited with her bundle and join date", async () => {
      // arrange
      await sales.payForCall();

      // act
      const response = await rig.requestAs(COACH_SESSION, CLIENTS_PAGE);

      // assert
      const texts = textNodesOf(await visibleDocument(response));

      expect(response.status).toBe(200);
      expect(texts).toContain("Clients");
      expect(texts).toContain("Ana Popescu");
      expect(texts).toContain(ANA.email);
      expect(texts).toContain("Invited");
      expect(texts).toContain("3 months");
    });

    it("lists a client who has sent her onboarding as Awaiting review", async () => {
      // arrange
      await onboarding.admit(ANA, ADMITTED_CLIENT);
      await onboarding.submit(ADMITTED_CLIENT);

      // act
      const response = await rig.requestAs(COACH_SESSION, CLIENTS_PAGE);

      // assert
      const texts = textNodesOf(await visibleDocument(response));

      expect(response.status).toBe(200);
      expect(texts).toContain("Ana Popescu");
      expect(texts).toContain("Awaiting review");
      expect(texts).not.toContain("Invited");
    });

    it("keeps a client whose coaching ended on the list as Inactive", async () => {
      // arrange
      await onboarding.admit(ANA, ADMITTED_CLIENT);
      await lifecycle.deliverEvent({
        id: "evt_clients_page_deleted",
        type: "customer.subscription.deleted",
        object: stripeSubscriptionObject({
          status: "canceled",
          ended_at: toUnixSeconds(rig.now()),
        }),
      });

      // act
      const response = await rig.requestAs(COACH_SESSION, CLIENTS_PAGE);

      // assert
      const texts = textNodesOf(await visibleDocument(response));

      expect(response.status).toBe(200);
      expect(texts).toContain("Ana Popescu");
      expect(texts).toContain("Inactive");
      expect(texts).not.toContain("Onboarding");
    });

    it("lists a client whose cancellation is scheduled as Cancelled", async () => {
      // arrange
      await onboarding.admit(ANA, ADMITTED_CLIENT);
      await lifecycle.deliverEvent({
        id: "evt_clients_page_scheduled",
        type: "customer.subscription.updated",
        object: stripeSubscriptionObject({
          cancel_at: toUnixSeconds(new Date("2027-01-21T08:00:00.000Z")),
        }),
        previousAttributes: { cancel_at: null },
      });

      // act
      const response = await rig.requestAs(COACH_SESSION, CLIENTS_PAGE);

      // assert
      const texts = textNodesOf(await visibleDocument(response));

      expect(texts).toContain("Ana Popescu");
      expect(texts).toContain("Cancelled");
      expect(texts).not.toContain("Onboarding");
    });

    it("shows a client's picture beside her name once she has one", async () => {
      // arrange
      await onboarding.admit(ANA, ADMITTED_CLIENT);
      const clientId = await onboarding.clientIdOf(ADMITTED_CLIENT);
      await profiles.uploadAvatar(COACH_SESSION, coachAvatarApi(clientId), {
        bytes: await smallWebp(),
        fileName: "ana.webp",
        mimeType: "image/webp",
      });

      // act
      const response = await rig.requestAs(COACH_SESSION, CLIENTS_PAGE);

      // assert
      const page = await visibleDocument(response);
      const avatar = await profiles.avatarRowOf(clientId);

      expect(response.status).toBe(200);
      expect(page).toMatch(
        new RegExp(
          `src="[^"]*/api/client-profile/avatar/${clientId}\\?v=${avatar?.avatarId}"`,
        ),
      );
    });

    it("says no one has paid yet while the roster is empty", async () => {
      // arrange, act
      const response = await rig.requestAs(COACH_SESSION, CLIENTS_PAGE);

      // assert
      const texts = textNodesOf(await visibleDocument(response));

      expect(response.status).toBe(200);
      expect(texts).toContain("No clients yet");
      expect(texts).toContain(
        "Clients appear here once they pay for a bundle.",
      );
    });

    it("keeps a CLIENT out", async () => {
      // arrange
      await rig.provisionClient();

      // act
      const response = await rig.requestAs(CLIENT_SESSION, CLIENTS_PAGE);

      // assert
      expect(response.status).toBe(403);
    });

    it("sends an anonymous visitor to sign in", async () => {
      // arrange, act
      const response = await suite.request(
        new Request(suite.url(CLIENTS_PAGE)),
      );

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toContain(
        encodeURIComponent(CLIENTS_PAGE),
      );
    });

    it("sends an anonymous data request to sign in with the page, not the data URL, as the return address", async () => {
      // arrange, act
      const response = await suite.request(
        new Request(suite.url(`${CLIENTS_PAGE}.data`)),
      );

      // assert
      expect(response.status).toBe(202);
      const encodedRedirect = await response.text();
      expect(encodedRedirect).toContain("/sign-in");
      expect(encodedRedirect).toContain(encodeURIComponent(CLIENTS_PAGE));
      expect(encodedRedirect).not.toContain(".data");
    });

    it("answers a coach's data request for the clients page", async () => {
      // arrange, act
      const response = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}.data`,
      );

      // assert
      expect(response.status).toBe(200);
    });

    it("is offered from the coach sidebar", async () => {
      // arrange, act
      const dashboard = await visibleDocument(
        await rig.requestAs(COACH_SESSION, "/coach"),
      );

      // assert
      expect(dashboard).toContain(`href="${CLIENTS_PAGE}"`);
    });
  });

  describe("a client's page", () => {
    it("reads an invited client's identity in her profile widget, the collapsed assessment call, invitation, subscription and the panel line before she has answered", async () => {
      // arrange
      const { callId } = await sales.payForCall();
      const clientId = await clients.clientIdPaidFor(callId);

      // act
      const response = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}/${clientId}`,
      );

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(page).toContain("<title>Ana Popescu | Evoa</title>");
      expect(texts).toContain("Ana Popescu");
      expect(texts).toContain("Back to Clients");
      expect(
        ["Age", "Gender", "Country"].map((label) => readingOf(page, label)),
      ).toEqual(["32 (14 Mar 1994)", "Female", "Romania"]);
      expect(page).toMatch(/<a[^>]*href="tel:\+40712345678"/);
      expect(texts).toContain("Assessment call");
      expect(page).toMatch(
        /<button[^>]*aria-expanded="false"[^>]*>(?:(?!<\/button>)[\s\S])*Assessment call/,
      );
      expect(readingOf(page, "Call")).toBeUndefined();
      expect(readingOf(page, "Reduced price")).toBe("No");
      expect(texts).toContain("Invited 21 October · expires 20 November");
      expect(texts).toContain("Re-send invitation");
      expect(texts).toContain("Invited");
      expect(texts).toContain("Her answers are not in yet.");
      expect(texts).toContain("3 months");
      expect(texts).toContain("21 October");
      expect(texts).toContain("Immediate start");
      expect(texts).toContain("Starts when her program is delivered");
      expect(texts).toContain("She has not sent any measurements yet.");
    });

    it("reads a submitted client's identity and her answers for review, without an invitation once her account exists", async () => {
      // arrange
      await onboarding.admit(ANA, ADMITTED_CLIENT);
      await onboarding.submit(ADMITTED_CLIENT);
      const clientId = await onboarding.clientIdOf(ADMITTED_CLIENT);

      // act
      const response = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}/${clientId}`,
      );

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(readingOf(page, "Gender")).toBe("Female");
      expect(readingOf(page, "Country")).toBe("Romania");
      expect(texts).toContain("Awaiting review");
      expect(texts).toContain("Review answers");
      expect(texts).toContain("Approve answers");
      expect(texts).not.toContain("Re-send invitation");
      expect(texts).not.toContain("Her answers are not in yet.");
      expect(scheduleActionOf(page)).toBeDefined();
      expect(scheduleActionOf(page)).not.toContain('aria-disabled="true"');
    });

    it("holds Schedule check-in back for a client whose coaching runs but who has not sent her onboarding", async () => {
      // arrange
      await onboarding.admit(ANA, ADMITTED_CLIENT);
      const clientId = await onboarding.clientIdOf(ADMITTED_CLIENT);

      // act
      const response = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}/${clientId}`,
      );

      // assert
      const page = await visibleDocument(response);

      expect(response.status).toBe(200);
      expect(textNodesOf(page)).toContain("Schedule check-in");
      expect(scheduleActionOf(page)).toContain('aria-disabled="true"');
    });

    it("keeps a submitted client's answers readable but offers no review step once her coaching has ended", async () => {
      // arrange
      await onboarding.admit(ANA, ADMITTED_CLIENT);
      await onboarding.submit(ADMITTED_CLIENT);
      const clientId = await onboarding.clientIdOf(ADMITTED_CLIENT);
      await lifecycle.deliverEvent({
        id: "evt_client_page_deleted",
        type: "customer.subscription.deleted",
        object: stripeSubscriptionObject({
          status: "canceled",
          ended_at: toUnixSeconds(rig.now()),
        }),
      });

      // act
      const response = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}/${clientId}`,
      );

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(texts).toContain("Inactive");
      expect(texts).toContain("Ended on");
      expect(texts).toContain("Answers");
      expect(texts).not.toContain("Review answers");
      expect(texts).not.toContain("Approve answers");
      expect(texts).toContain("Resources");
      expect(texts).not.toContain("Schedule check-in");
    });

    it("offers no invitation re-send for an invited client whose coaching has ended", async () => {
      // arrange
      const { callId } = await sales.payForCall();
      const clientId = await clients.clientIdPaidFor(callId);
      await lifecycle.deliverEvent({
        id: "evt_client_page_invited_deleted",
        type: "customer.subscription.deleted",
        object: stripeSubscriptionObject({
          status: "canceled",
          ended_at: toUnixSeconds(rig.now()),
        }),
      });

      // act
      const response = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}/${clientId}`,
      );

      // assert
      const texts = textNodesOf(await visibleDocument(response));

      expect(response.status).toBe(200);
      expect(texts).toContain("Invitation");
      expect(texts).toContain("Inactive");
      expect(texts).not.toContain("Re-send invitation");
    });

    it("folds an approved client's onboarding under the measurements and links to her profile", async () => {
      // arrange
      await onboarding.admit(ANA, ADMITTED_CLIENT);
      await onboarding.submit(ADMITTED_CLIENT);
      const clientId = await onboarding.clientIdOf(ADMITTED_CLIENT);
      await onboarding.approve(COACH_SESSION, clientId);

      // act
      const response = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}/${clientId}`,
      );

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(texts).toContain("View profile");
      expect(page).toMatch(
        new RegExp(`href="[^"]*${CLIENTS_PAGE}/${clientId}/profile"`),
      );
      expect(texts).not.toContain("Review answers");
      expect(texts.indexOf("Measurements")).toBeLessThan(
        texts.indexOf("Onboarding"),
      );
      expect(texts.indexOf("Onboarding")).toBeLessThan(
        texts.indexOf("Assessment call"),
      );
    });
    it("answers 404 for a client no one paid for and for an id that is not one", async () => {
      // arrange
      await sales.payForCall();

      // act
      const unknown = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}/${UNKNOWN_CLIENT_ID}`,
      );
      const malformed = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}/client-1`,
      );

      // assert
      expect(unknown.status).toBe(404);
      expect(textNodesOf(await visibleDocument(unknown))).toContain(
        "Client not found",
      );
      expect(malformed.status).toBe(404);
    });

    it("keeps a CLIENT out", async () => {
      // arrange
      await rig.provisionClient();
      const { callId } = await sales.payForCall();
      const clientId = await clients.clientIdPaidFor(callId);

      // act
      const response = await rig.requestAs(
        CLIENT_SESSION,
        `${CLIENTS_PAGE}/${clientId}`,
      );

      // assert
      expect(response.status).toBe(403);
    });

    it("sends an anonymous visitor to sign in", async () => {
      // arrange
      const { callId } = await sales.payForCall();
      const clientId = await clients.clientIdPaidFor(callId);

      // act
      const response = await suite.request(
        new Request(suite.url(`${CLIENTS_PAGE}/${clientId}`)),
      );

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toContain("/sign-in");
    });
  });

  describe("the check-in forms on a client's page", () => {
    it("says forms start once her program is published", async () => {
      // arrange
      const { callId } = await sales.payForCall();
      const clientId = await clients.clientIdPaidFor(callId);

      // act
      const texts = textNodesOf(await clientPage(clientId));

      // assert
      expect(texts).toContain("Check-in forms");
      expect(texts).toContain(
        "No check-in form yet. Forms start once her program is published.",
      );
    });

    it("lists a sent form by its date with a link to it, and says nothing is due yet", async () => {
      // arrange
      const { clientId, formId } = await anaSentOnDecember8();

      // act
      const page = await clientPage(clientId);

      // assert
      const texts = textNodesOf(page);
      expect(texts).toContain("Tuesday, 8 December 2026");
      expect(page).toContain(
        `href="${coachCheckInFormPath({ clientId, formId })}"`,
      );
      expect(texts).not.toContain("Due");
    });

    it("has a form due 14 days after her last one", async () => {
      // arrange
      const { clientId } = await anaSentOnDecember8();
      await rig.holdClock(DECEMBER_22);

      // act
      const texts = textNodesOf(await clientPage(clientId));

      // assert
      expect(texts).toContain("Due");
      expect(texts).toContain("since 22 December");
      expect(texts).toContain("Tuesday, 8 December 2026");
    });

    it("keeps her sent form listed and has nothing due once her coaching has ended", async () => {
      // arrange
      const { clientId, formId } = await anaSentOnDecember8();
      await rig.holdClock(DECEMBER_22);
      await endAnasCoaching(rig, lifecycle);

      // act
      const page = await clientPage(clientId);

      // assert
      expect(page).toContain(
        `href="${coachCheckInFormPath({ clientId, formId })}"`,
      );
      expect(textNodesOf(page)).not.toContain("Due");
    });

    it.each([
      { name: "while her coaching runs", arrangeCoaching: async () => {} },
      {
        name: "once her coaching has ended",
        arrangeCoaching: () => endAnasCoaching(rig, lifecycle),
      },
    ])(
      "says a form sent with pain is new and reports pain, without where or when it hurts, $name",
      async ({ arrangeCoaching }) => {
        // arrange
        const { clientId, formId } = await anaSentOnDecember8(PAIN_ANSWERS);
        await arrangeCoaching();

        // act
        const response = await forms.openClientPageData(
          COACH_SESSION,
          clientId,
        );

        // assert
        const body = await response.clone().text();
        const view = await forms.clientFormsIn(response);
        expect(view.forms).toEqual([
          {
            id: formId,
            sentAt: expect.any(String),
            isNew: true,
            reportsPain: true,
          },
        ]);
        expect(body).not.toContain(PAIN_ANSWERS.painWhere);
        expect(body).not.toContain(PAIN_ANSWERS.painWhen);
      },
    );

    it("shows nothing of a form she started and has not sent", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const before = textNodesOf(await clientPage(clientId));
      const kept = await forms.keepUnfinished(ANA_OWN, {
        sendId,
        answers: VALID_ANSWERS,
      });

      // act
      const page = await clientPage(clientId);

      // assert
      expect(kept.ok).toBe(true);
      expect(await forms.unfinishedFormRowOf(clientId)).not.toBeNull();
      expect(textNodesOf(page)).toEqual(before);
      expect(before).toContain("18 December.");
      expect(page).not.toContain(`${CLIENTS_PAGE}/${clientId}/check-in-forms/`);
    });
  });

  describe("a client's profile page", () => {
    it("reads an approved client's identity, coaching facts and preferences", async () => {
      // arrange
      await onboarding.admit(ANA, ADMITTED_CLIENT);
      await onboarding.submit(ADMITTED_CLIENT);
      const clientId = await onboarding.clientIdOf(ADMITTED_CLIENT);
      await onboarding.approve(COACH_SESSION, clientId);

      // act
      const response = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}/${clientId}/profile`,
      );

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(texts).toContain("Profile");
      expect(texts).toContain(`${ANA.firstName} ${ANA.lastName}`);
      expect(texts).toContain("About her");
      expect(texts).toContain("Coaching");
      expect(texts).toContain("Preferences");
      expect(texts).toContain("Upload picture");
      expect(texts).toContain(ANA.email);
      expect(texts).not.toContain(
        "These fill in once her answers are approved.",
      );
    });

    it("says a submitted client's coaching facts fill in once her answers are approved", async () => {
      // arrange
      await onboarding.admit(ANA, ADMITTED_CLIENT);
      await onboarding.submit(ADMITTED_CLIENT);
      const clientId = await onboarding.clientIdOf(ADMITTED_CLIENT);

      // act
      const response = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}/${clientId}/profile`,
      );

      // assert
      const texts = textNodesOf(await visibleDocument(response));

      expect(response.status).toBe(200);
      expect(texts).toContain("These fill in once her answers are approved.");
      expect(texts).not.toContain("Preferences");
    });

    it("answers 404 for a client no one paid for", async () => {
      // arrange, act
      const response = await rig.requestAs(
        COACH_SESSION,
        `${CLIENTS_PAGE}/${UNKNOWN_CLIENT_ID}/profile`,
      );

      // assert
      expect(response.status).toBe(404);
    });

    it("keeps a CLIENT out", async () => {
      // arrange
      await rig.provisionClient();

      // act
      const response = await rig.requestAs(
        CLIENT_SESSION,
        `${CLIENTS_PAGE}/${UNKNOWN_CLIENT_ID}/profile`,
      );

      // assert
      expect(response.status).toBe(403);
    });
  });
});

async function anaPublished(): Promise<string> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);

  return programs.beginnerPlanPublishedOn(PUBLISHED_AT, beginnerPlan(squat.id));
}

async function anaSentOnDecember8(answers = VALID_ANSWERS): Promise<{
  clientId: string;
  formId: string;
}> {
  const clientId = await anaPublished();
  await rig.holdClock(DECEMBER_8);
  await expectStatus(forms.send(ANA_OWN, forms.validSend({ answers })), 200);
  const [formId] = await forms.sentFormIdsNewestFirstOf(clientId);
  if (!formId) throw new Error("Her form is not stored.");

  return { clientId, formId };
}

async function clientPage(clientId: string): Promise<string> {
  const response = await rig.requestAs(
    COACH_SESSION,
    `${CLIENTS_PAGE}/${clientId}`,
  );
  if (response.status !== 200) {
    throw new Error(`Her page answered ${response.status}.`);
  }

  return visibleDocument(response);
}

function scheduleActionOf(page: string): string | undefined {
  return /<button(?:(?!<\/button>)[\s\S])*Schedule check-in/.exec(page)?.[0];
}

function readingOf(page: string, label: string): string | undefined {
  const texts = textNodesOf(page);
  const at = texts.indexOf(label);

  return at === -1 ? undefined : texts[at + 1];
}
