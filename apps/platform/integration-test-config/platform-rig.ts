import type { ApiIntegrationTestSuite } from "./api-integration-test-suite";
import { mintSessionToken } from "./clerk-session";
import { clerkVerifiesApiKey } from "./wire-mock/expectations/clerk-backend-api";

export type AccountSession = { sessionId: string; subjectId: string };

export const COACH_SESSION: AccountSession = {
  sessionId: "sess_platformrigcoach",
  subjectId: "user_platformrigcoach",
};

export const OTHER_COACH_SESSION: AccountSession = {
  sessionId: "sess_platformrigothercoach",
  subjectId: "user_platformrigothercoach",
};

export const CLIENT_SESSION: AccountSession = {
  sessionId: "sess_platformrigclient",
  subjectId: "user_platformrigclient",
};

const COACH_API_KEY_SECRET = "ak_platformrigcoach";

const WAITLIST_MODE_FLAG = "WAITLIST_MODE";
const STORE_PAID_PRODUCTS_FLAG = "STORE_PAID_PRODUCTS";

/**
 * The state a case sets on the running instance before it drives an entry
 * point: its clock, its waiting-list mode, its paid-products offer and the
 * accounts it signs in as. The mode, the offer, the client account and a
 * second coach account are written straight to Postgres, as an operator would
 * set them; no entry point exists for any of them.
 */
export class PlatformRig {
  private heldInstant: Date | null = null;

  constructor(readonly suite: ApiIntegrationTestSuite) {}

  now(): Date {
    return this.heldInstant ?? new Date();
  }

  async holdClock(instant: Date): Promise<void> {
    this.heldInstant = instant;
    await this.suite.setServerClock(instant);
  }

  releaseClock(): void {
    this.heldInstant = null;
  }

  async switchWaitlistModeOff(): Promise<void> {
    await this.suite.postgres.executeSql({
      sql: "update app.feature_flags set enabled = false, updated_at = now() where name = $1",
      values: [WAITLIST_MODE_FLAG],
    });
  }

  async switchWaitlistModeOn(): Promise<void> {
    await this.suite.postgres.executeSql({
      sql: "update app.feature_flags set enabled = true, updated_at = now() where name = $1",
      values: [WAITLIST_MODE_FLAG],
    });
  }

  async switchPaidProductsOff(): Promise<void> {
    await this.suite.postgres.executeSql({
      sql: "update app.feature_flags set enabled = false, updated_at = now() where name = $1",
      values: [STORE_PAID_PRODUCTS_FLAG],
    });
  }

  async switchPaidProductsOn(): Promise<void> {
    await this.suite.postgres.executeSql({
      sql: "update app.feature_flags set enabled = true, updated_at = now() where name = $1",
      values: [STORE_PAID_PRODUCTS_FLAG],
    });
  }

  async provisionCoach(): Promise<void> {
    const response = await this.requestAs(COACH_SESSION, "/api/account");

    if (!response.ok) {
      throw new Error(`Provisioning the coach answered ${response.status}.`);
    }
  }

  async provisionClient(): Promise<void> {
    await this.insertAccount(CLIENT_SESSION, "CLIENT");
  }

  async provisionOtherCoach(): Promise<void> {
    await this.insertAccount(OTHER_COACH_SESSION, "COACH");
  }

  async authorizeStorePublishing(): Promise<string> {
    await this.suite.wireMock.stub(
      clerkVerifiesApiKey({
        secret: COACH_API_KEY_SECRET,
        subjectId: COACH_SESSION.subjectId,
      }),
    );
    await this.insertAccount(COACH_SESSION, "COACH");

    return `Bearer ${COACH_API_KEY_SECRET}`;
  }

  async requestAs(
    session: AccountSession,
    target: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const token = mintSessionToken({ ...session, issuedAt: this.now() });
    const headers = new Headers(init.headers);
    headers.set("authorization", `Bearer ${token}`);

    return this.suite.request(
      new Request(this.suite.url(target), { ...init, headers }),
    );
  }

  private async insertAccount(
    session: AccountSession,
    role: "CLIENT" | "COACH",
  ): Promise<void> {
    await this.suite.postgres.executeSql({
      sql: "insert into app.accounts (id, auth_subject_id, role) values (gen_random_uuid(), $1, $2)",
      values: [session.subjectId, role],
    });
  }
}
