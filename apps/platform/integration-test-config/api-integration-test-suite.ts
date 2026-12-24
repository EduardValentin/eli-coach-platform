import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { IntegrationTestSuite } from "./integration-test-suite";
import { PlatformServer } from "./platform-server";
import { PostgresContainer } from "./postgres-container";
import { WireMockContainer } from "./wire-mock/wire-mock-container";
import { clerkBackendApiStubs } from "./wire-mock/expectations/clerk-backend-api";
import {
  RESEND_EMAILS_PATH,
  resendAcceptsEveryEmail,
} from "./wire-mock/expectations/resend-emails";
import { stripeApiStubs } from "./wire-mock/expectations/stripe-api";
import { turnstileSiteverifyStubs } from "./wire-mock/expectations/turnstile-siteverify";

export type SentEmailAttachment = {
  contentText: string;
  contentType: string;
  filename: string;
};

/** One send as Resend received it, whether or not Resend accepted it. */
export type SentEmail = {
  attachments: SentEmailAttachment[];
  html: string;
  idempotencyKey: string | null;
  replyTo: string | null;
  subject: string;
  text: string;
  to: string;
};

type ResendWireAttachment = {
  content: { data: number[] };
  content_type: string;
  filename: string;
};

export const CLIENT_MEDIA_KEY_ID = "integration-1";

export type ApiIntegrationTestSuiteOptions = {
  environment?: Record<string, string>;
};

/** A second copy of the application, as a release runs beside the first. */
type AnotherServer = {
  runScheduledWork(): Promise<void>;
  stop(): Promise<void>;
};

/**
 * Nothing here assembles the application. The suite starts the containers,
 * tells a real instance of the production build where each one can be reached,
 * and then talks to it over HTTP — exactly as a deployed instance is
 * configured and exactly as a browser or a webhook sender reaches it.
 */
export class ApiIntegrationTestSuite extends IntegrationTestSuite {
  readonly postgres = new PostgresContainer();
  readonly wireMock = new WireMockContainer([
    ...clerkBackendApiStubs,
    resendAcceptsEveryEmail,
    ...stripeApiStubs,
    ...turnstileSiteverifyStubs,
  ]);
  protected readonly containers = [this.postgres, this.wireMock];

  private server: PlatformServer | null = null;
  private readonly otherServers = new Set<PlatformServer>();
  private heldServerClock: Date | null = null;
  private storeAssetRoot: string | null = null;
  private clientMediaRoot: string | null = null;
  private clientResourceRoot: string | null = null;
  private exerciseVideoRoot: string | null = null;
  private recipePhotoRoot: string | null = null;
  private readonly clientMediaKey = randomBytes(32).toString("base64");

  constructor(private readonly options: ApiIntegrationTestSuiteOptions = {}) {
    super();
  }

  override async start(): Promise<void> {
    this.storeAssetRoot = await mkdtemp(
      join(tmpdir(), "eli-coach-store-assets-integration-"),
    );
    this.clientMediaRoot = await mkdtemp(
      join(tmpdir(), "eli-coach-client-media-integration-"),
    );
    this.clientResourceRoot = await mkdtemp(
      join(tmpdir(), "eli-coach-client-resources-integration-"),
    );
    this.exerciseVideoRoot = await mkdtemp(
      join(tmpdir(), "eli-coach-exercise-videos-integration-"),
    );
    this.recipePhotoRoot = await mkdtemp(
      join(tmpdir(), "eli-coach-recipe-photos-integration-"),
    );
    await super.start();

    this.server = this.newServer();
    await this.server.start();
  }

  /**
   * One more instance of the same build on the same database and third
   * parties, at the clock the case holds. It serves no request of the suite;
   * a case runs its scheduled work, and stops it when done.
   */
  async startAnotherServer(): Promise<AnotherServer> {
    const server = this.newServer();

    await server.start();
    this.otherServers.add(server);

    if (this.heldServerClock) {
      await server.setClock(this.heldServerClock);
    }

    return {
      runScheduledWork: () => server.runScheduledWork(),
      stop: async () => {
        this.otherServers.delete(server);
        await server.stop();
      },
    };
  }

  /**
   * A frozen clock is state like any other, so it is released with the rest of
   * it between cases — a case that never touches the clock always finds the
   * real one.
   */
  override async reset(): Promise<void> {
    this.heldServerClock = null;

    try {
      for (const server of this.runningServers()) {
        await server.resetClock();
      }
    } finally {
      await super.reset();
    }
  }

  override async stop(): Promise<void> {
    await Promise.all(this.runningServers().map((server) => server.stop()));
    this.otherServers.clear();
    this.server = null;

    if (this.storeAssetRoot) {
      await rm(this.storeAssetRoot, { force: true, recursive: true });
      this.storeAssetRoot = null;
    }

    if (this.clientMediaRoot) {
      await rm(this.clientMediaRoot, { force: true, recursive: true });
      this.clientMediaRoot = null;
    }

    if (this.clientResourceRoot) {
      await rm(this.clientResourceRoot, { force: true, recursive: true });
      this.clientResourceRoot = null;
    }

    if (this.exerciseVideoRoot) {
      await rm(this.exerciseVideoRoot, { force: true, recursive: true });
      this.exerciseVideoRoot = null;
    }

    if (this.recipePhotoRoot) {
      await rm(this.recipePhotoRoot, { force: true, recursive: true });
      this.recipePhotoRoot = null;
    }

    await super.stop();
  }

  async request(request: Request): Promise<Response> {
    return this.requireServer().send(request);
  }

  /**
   * Holds the running instance's wall clock at `instant` until the case ends.
   * The application reads `new Date()` in its own process, so this is where a
   * case says what "now" is for it — the out-of-process equivalent of
   * `vi.useFakeTimers({ toFake: ["Date"] })`. Only `Date` is affected: the
   * instance keeps serving, and every other real input stays real.
   */
  async setServerClock(instant: Date): Promise<void> {
    await this.requireServer().setClock(instant);

    for (const server of this.otherServers) {
      await server.setClock(instant);
    }

    this.heldServerClock = instant;
  }

  /**
   * Runs the instance's scheduled work once, now, and answers when it is done:
   * what its timers do every few minutes, at the moment a case chooses.
   */
  async runScheduledWork(): Promise<void> {
    await this.requireServer().runScheduledWork();
  }

  /** What the running instance has written to its output so far. */
  serverOutput(): string {
    return this.requireServer().output();
  }

  url(target: string): string {
    return `http://localhost${target}`;
  }

  assetRoot(): string {
    if (!this.storeAssetRoot) {
      throw new Error("Integration suite has not been started.");
    }

    return this.storeAssetRoot;
  }

  mediaRoot(): string {
    if (!this.clientMediaRoot) {
      throw new Error("Integration suite has not been started.");
    }

    return this.clientMediaRoot;
  }

  resourceRoot(): string {
    if (!this.clientResourceRoot) {
      throw new Error("Integration suite has not been started.");
    }

    return this.clientResourceRoot;
  }

  videoRoot(): string {
    if (!this.exerciseVideoRoot) {
      throw new Error("Integration suite has not been started.");
    }

    return this.exerciseVideoRoot;
  }

  photoRoot(): string {
    if (!this.recipePhotoRoot) {
      throw new Error("Integration suite has not been started.");
    }

    return this.recipePhotoRoot;
  }

  async sentEmails(): Promise<SentEmail[]> {
    const sends = await this.wireMock.recordedRequests(RESEND_EMAILS_PATH);

    return sends.map((send) => {
      const payload = JSON.parse(send.body) as {
        attachments?: ResendWireAttachment[];
        html: string;
        reply_to?: string;
        subject: string;
        text: string;
        to: string;
      };

      return {
        attachments: (payload.attachments ?? []).map(readWireAttachment),
        html: payload.html,
        idempotencyKey: send.headers["Idempotency-Key"] ?? null,
        replyTo: payload.reply_to ?? null,
        subject: payload.subject,
        text: payload.text,
        to: payload.to,
      };
    });
  }

  protected override settings(): Record<string, string> {
    return {
      ...super.settings(),
      STORE_ASSET_ROOT: this.assetRoot(),
      CLIENT_MEDIA_PROVIDER: "filesystem",
      CLIENT_MEDIA_ROOT: this.mediaRoot(),
      CLIENT_MEDIA_KEY: this.clientMediaKey,
      CLIENT_MEDIA_KEY_ID,
      CLIENT_RESOURCE_ROOT: this.resourceRoot(),
      EXERCISE_VIDEO_ROOT: this.videoRoot(),
      RECIPE_PHOTO_ROOT: this.photoRoot(),
      ...this.options.environment,
    };
  }

  private newServer(): PlatformServer {
    return new PlatformServer({
      // Complete at spawn, containers included: the instance reads its
      // configuration once, when it starts, and nothing reaches inside it
      // afterwards.
      environment: { ...process.env, ...this.settings() },
    });
  }

  private runningServers(): PlatformServer[] {
    return [...(this.server ? [this.server] : []), ...this.otherServers];
  }

  private requireServer(): PlatformServer {
    if (!this.server) {
      throw new Error("Integration suite has not been started.");
    }

    return this.server;
  }
}

function readWireAttachment(
  attachment: ResendWireAttachment,
): SentEmailAttachment {
  return {
    contentText: Buffer.from(attachment.content.data).toString("utf8"),
    contentType: attachment.content_type,
    filename: attachment.filename,
  };
}
