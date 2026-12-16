import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { createClerkClient, type ClerkClient } from "@clerk/backend";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import {
  chromium,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import type {
  Block,
  ProgramContent,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import {
  programBuilderPath,
  programSetupPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type pg from "pg";

import { AccountPortal } from "../support/account-portal";
import { clerkActivityOf } from "../support/clerk-cookie-writes";
import type { ApiAnswer } from "../support/api-answers";
import { deleteAccount, insertAccount } from "../support/account-records";
import { createdEmailRegistry } from "../support/clerk-users";
import { createE2eDatabasePool } from "../support/database";
import { loadE2eEnvironment, requireEnv, requireRealEnv } from "../support/env";
import {
  ExerciseRequests,
  type ExerciseFields,
} from "../support/exercise-requests";
import { ProgramRecords } from "../support/program-records";
import { ProgramRequests } from "../support/program-requests";
import {
  exerciseVideosDirectory,
  ExerciseVideoSamples,
  type SampleVideo,
} from "../support/exercise-video-files";
import { ProgramSetupPage } from "../support/program-setup-page";
import { ServerClock } from "../support/server-clock";
import { daysBefore, type StartChoice } from "../support/paid-clients";
import { platformDirectory } from "../support/repo-paths";
import { cleanUpRun } from "../support/run-cleanup";
import {
  insertReviewedClientRecords,
  type ReviewState,
} from "../support/submitted-clients";
import {
  CheckoutFixtures,
  NO_CHECKOUT_FIXTURES,
  removeCheckoutFixtures,
  type CheckoutFixtureRecord,
  type CheckoutParams,
} from "./checkout-fixtures";
import { ParityFailure, ParityScript, type ParityRun } from "./parity-run";
import { readingExercisePicks } from "./reading-exercises";

type PrototypeExercise = {
  id: string;
  name: string;
  cues: string;
  type: string;
  measuredIn: string;
  perSide: boolean;
  equipment: string[];
  difficulty: string;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  pattern?: string;
  role?: string;
  tags: string[];
  videoUrl?: string;
  archivedAt?: string;
};

type PrototypeSeed = {
  library: PrototypeExercise[];
  content: ProgramContent;
  versions: ProgramContent[];
  level: string;
  language: string;
};

type SetupRecord = {
  storageState: string;
  clientAuthSubjectId: string | null;
  serverClockFile: string | null;
} & CheckoutFixtureRecord;

type SetupRun = ParityRun<SetupRecord>;

type SeededClients = CheckoutParams &
  PlanFixtureClients & {
    builderClientId: string;
    readingClientId: string;
    intervalsClientId: string;
    weeklyTargetsClientId: string;
    noCardioClientId: string;
    warningsClientId: string;
    endedCoachingClientId: string;
    videoExerciseId: string;
    noVideoExerciseId: string;
    unusedExerciseId: string;
  };

type PlanFixtureClients = Partial<{
  underWayClientId: string;
  offPlaceClientId: string;
  shortBlockClientId: string;
  dueClientId: string;
  ranOutClientId: string;
}>;

type ParityUrls = { real: string; prototype: string };

type ClientStanding = {
  state: ReviewState;
  start: StartChoice;
  paidAt: Date;
  dayOne?: Date;
};

type DemoClientIdentity = { authSubjectId: string; email: string };

const SETUP_FOLDER = "parity-setup";
const RUN_FILE = "run.json";
const STORAGE_STATE_FILE = "real-storage-state.json";

const script = new ParityScript({
  name: "parity-setup",
  emailInfix: "parity",
  missingEnvSuffix: "; the capture command sets it.",
});

const OWNED_BY_COACH = `owner_account_id = (
    select id from app.accounts where auth_subject_id = $1
  )`;
const EXERCISE_IDS_BY_NAME = `
  select id, name from app.exercises
  where ${OWNED_BY_COACH}
`;
const COACH_EXERCISE_VIDEOS = `
  select video_file_id as "videoId" from app.exercises
  where ${OWNED_BY_COACH} and video_file_id is not null
`;
const DELETE_COACH_EXERCISE_USAGES = `
  delete from app.exercise_program_usages where exercise_id in (
    select id from app.exercises where ${OWNED_BY_COACH}
  )
`;
const DELETE_COACH_EXERCISES = `delete from app.exercises where ${OWNED_BY_COACH}`;
const MIRROR_PROTOTYPE_CARD = `
  insert into app.payment_cards (
    stripe_customer_id, payment_method_id, brand, last_four,
    expiry_month, expiry_year, updated_at
  )
  select subscriptions.stripe_customer_id, $2, 'visa', '4242', 12, 2034, now()
  from app.coaching_subscriptions subscriptions
  join app.clients clients on clients.id = subscriptions.client_id
  where clients.email = $1
`;
const DELETE_CLIENT_CARDS = `
  delete from app.payment_cards where stripe_customer_id in (
    select subscriptions.stripe_customer_id
    from app.coaching_subscriptions subscriptions
    join app.clients clients on clients.id = subscriptions.client_id
    where clients.auth_subject_id = $1
  )
`;
const END_COACHING = `
  update app.coaching_subscriptions
  set status = 'ended', cancelled_at = now(), access_ends_at = now()
  where client_id = $1
`;

// The prototype's demo client: the reading seed fills rows from her equipment,
// and both seeded clients carry her identity, as the map rows' Notes ask.
const DEMO_CLIENT_EQUIPMENT = ["Full gym", "Dumbbells"];
const DEMO_CLIENT_AGE = 28;
const PROTOTYPE_MODULES = {
  programSamples: "src/app/services/programSamples.ts",
  exerciseSamples: "src/app/services/exerciseSamples.ts",
  programOnboarding: "src/app/domain/programOnboarding.ts",
};

// The publish dialog's refused-by-server state answers with a refusal naming
// the warnings draft's first block, so that draft's block ids are known before
// the run: the prefix followed by the block's position.
const WARNINGS_DRAFT_BLOCK_ID_PREFIX = "00000000-0000-4000-8000-";

// The archived reading states are captured in a run of their own, whose setup
// archives these exercises once the reading draft is published.
const ARCHIVED_AFTER_PUBLISHING = "PARITY_ARCHIVED_EXERCISES";

// The rows of a plan under way are captured in runs of their own, one per
// fixture, each dating its plan from "day 1 was N days ago" as the prototype's
// `jready` values do. The setup publishes version 1 with the real app's clock
// moved back N days, so the app must read the same clock file.
const PROGRAM_FIXTURE = "PARITY_PROGRAM";
const SERVER_CLOCK_FILE = "E2E_SERVER_CLOCK_FILE";
const DAY_ONE_DAYS_AGO = {
  "under-way": 35,
  "block-due": 14,
  "after-plan": 96,
} as const;
const OFF_PLACE_FOUNDATION_WEEKS = 6;
const SHORT_BLOCK_WEEKS = 1;

type ProgramFixture = keyof typeof DAY_ONE_DAYS_AGO;

type PlanFixtureRun = { fixture: ProgramFixture; clockFile: string };

// The client rows are captured in runs of their own, signed in as a client:
// the reading client, or a client in one standing with nothing published.
const CLIENT_SESSION = "PARITY_CLIENT";
const READING_CLIENT = "reading";
// The prototype seeds a client on the waiting path, before her program is
// ready, as paid five days ago (`seededPaidAt` in clientJourneySamples.ts).
const PROTOTYPE_WAITING_PAID_DAYS_AGO = 5;
const AWAITING_STANDINGS = {
  "awaiting-submitted": { state: "awaiting-review", start: "immediate" },
  "awaiting-in-review": { state: "in-review", start: "immediate" },
  "awaiting-approved": { state: "approved", start: "immediate" },
  "awaiting-needs-details": { state: "needs-details", start: "immediate" },
  "awaiting-waiting": { state: "in-review", start: "waiting" },
} as const satisfies Record<string, { state: ReviewState; start: StartChoice }>;

// Both paid on the 3-month bundle 100 days ago. The one who chose to wait has
// nothing published, so her bundle length has passed; the other started
// immediately and her day 1 was that day, with no renewal paid since, so her
// paid-through has passed.
const PAID_LONG_AGO_DAYS = 100;
const PAID_LONG_AGO = {
  "waiting-past-bundle": { delivered: false },
  "active-past-paid-through": { delivered: true },
} as const satisfies Record<string, { delivered: boolean }>;

const PROTOTYPE_CARD_PAYMENT_METHOD = "pm_e2e_parity_prototype_card";
const CLIENTS_WITH_CARD: readonly ParityClient[] = [
  READING_CLIENT,
  "waiting-past-bundle",
  "active-past-paid-through",
];

type AwaitingClient = keyof typeof AWAITING_STANDINGS;

type PaidLongAgoClient = keyof typeof PAID_LONG_AGO;

type SeededClient = AwaitingClient | PaidLongAgoClient;

type ParityClient = typeof READING_CLIENT | SeededClient;

const COACH_HOME = "/coach";
const CLIENT_HOME = "/client";

const SIGN_IN_TIMEOUT_MS = 90_000;
const PAGE_TIMEOUT_MS = 60_000;
const SAVED = 200;
const UNAUTHENTICATED = 401;

function exercisesArchivedAfterPublishing(): string[] {
  return (process.env[ARCHIVED_AFTER_PUBLISHING] ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
}

function isProgramFixture(value: string): value is ProgramFixture {
  return Object.hasOwn(DAY_ONE_DAYS_AGO, value);
}

function planFixtureRunOf(value: string | undefined): PlanFixtureRun | null {
  if (!value) return null;
  if (!isProgramFixture(value)) {
    throw new ParityFailure(
      `${PROGRAM_FIXTURE} is "${value}"; use ${Object.keys(DAY_ONE_DAYS_AGO).join(", ")} or leave it unset.`,
    );
  }
  const clockFile = process.env[SERVER_CLOCK_FILE];
  if (!clockFile) {
    throw new ParityFailure(
      `${PROGRAM_FIXTURE} is set, so ${SERVER_CLOCK_FILE} must name the clock file the real app reads; start the app with root \`pnpm dev:e2e\` and the same ${SERVER_CLOCK_FILE}.`,
    );
  }

  return { fixture: value, clockFile };
}

function isAwaitingClient(value: string): value is AwaitingClient {
  return Object.hasOwn(AWAITING_STANDINGS, value);
}

function isPaidLongAgoClient(value: string): value is PaidLongAgoClient {
  return Object.hasOwn(PAID_LONG_AGO, value);
}

function parityClientOf(value: string | undefined): ParityClient | null {
  if (!value) return null;
  if (
    value === READING_CLIENT ||
    isAwaitingClient(value) ||
    isPaidLongAgoClient(value)
  ) {
    return value;
  }

  throw new ParityFailure(
    `${CLIENT_SESSION} is "${value}"; use ${[READING_CLIENT, ...Object.keys(AWAITING_STANDINGS), ...Object.keys(PAID_LONG_AGO)].join(", ")} or leave it unset.`,
  );
}

function standingOf(client: SeededClient, now: Date): ClientStanding {
  if (isPaidLongAgoClient(client)) {
    const paidAt = daysBefore(now, PAID_LONG_AGO_DAYS);

    const delivered = PAID_LONG_AGO[client].delivered;

    return {
      state: "awaiting-review",
      start: delivered ? "immediate" : "waiting",
      paidAt,
      dayOne: delivered ? paidAt : undefined,
    };
  }

  const { state, start } = AWAITING_STANDINGS[client];
  const paidAt =
    start === "waiting"
      ? daysBefore(now, PROTOTYPE_WAITING_PAID_DAYS_AGO)
      : now;

  return { state, start, paidAt };
}

function prototypeDateOfBirth(): string {
  return `${new Date().getFullYear() - DEMO_CLIENT_AGE}-06-15`;
}

function removeStoredExerciseVideos(videoIds: readonly string[]): void {
  const videoRoot = process.env.EXERCISE_VIDEO_ROOT;

  if (!videoRoot) {
    script.log("Exercise videos: skipped, EXERCISE_VIDEO_ROOT is not set");

    return;
  }

  const stored = videoIds
    .map((videoId) =>
      join(
        exerciseVideosDirectory(resolve(platformDirectory, videoRoot)),
        videoId,
      ),
    )
    .filter((path) => existsSync(path));

  for (const path of stored) {
    rmSync(path);
  }

  script.log(`Exercise videos: removed ${stored.length}`);
}

// The coach's account row cannot go while exercises she owns still name it.
async function removeCoachLibrary(
  pool: pg.Pool,
  coachAuthSubjectId: string,
): Promise<void> {
  const videos = await pool.query<{ videoId: string }>(COACH_EXERCISE_VIDEOS, [
    coachAuthSubjectId,
  ]);
  removeStoredExerciseVideos(videos.rows.map(({ videoId }) => videoId));
  await pool.query(DELETE_COACH_EXERCISE_USAGES, [coachAuthSubjectId]);
  const { rowCount } = await pool.query(DELETE_COACH_EXERCISES, [
    coachAuthSubjectId,
  ]);
  script.log(`Exercises: removed ${rowCount ?? 0}`);
}

async function tearDown(run: SetupRun, pool: pg.Pool): Promise<void> {
  const { runId, coachAuthSubjectId, clientAuthSubjectId, serverClockFile } =
    run.record;

  if (serverClockFile) {
    new ServerClock(serverClockFile).reset();
    script.log("Server clock: reset");
  }

  await removeCheckoutFixtures({
    record: run.record,
    pool,
    log: (message) => script.log(message),
  });
  await cleanUpRun(
    createClerkClient({ secretKey: requireEnv("CLERK_SECRET_KEY") }),
    runId,
    script.logPrefix,
  );

  if (clientAuthSubjectId) {
    await pool.query(DELETE_CLIENT_CARDS, [clientAuthSubjectId]);
    script.log(
      `Client account rows: removed ${await deleteAccount(pool, clientAuthSubjectId)}`,
    );
  }

  if (coachAuthSubjectId) {
    await removeCoachLibrary(pool, coachAuthSubjectId);
    script.log(
      `Coach account rows: removed ${await deleteAccount(pool, coachAuthSubjectId)}`,
    );
  }

  if (createdEmailRegistry.read(runId).length > 0) {
    throw new ParityFailure(
      `run ${runId} left records behind; its registry under e2e/.runtime is kept for the e2e cleanup sweep.`,
    );
  }

  run.removeFolder();
}

function beginRun(
  outDirectory: string,
  serverClockFile: string | null,
): SetupRun {
  const folder = resolve(outDirectory, SETUP_FOLDER);

  return script.createRun(resolve(folder, RUN_FILE), () => ({
    storageState: resolve(folder, STORAGE_STATE_FILE),
    clientAuthSubjectId: null,
    serverClockFile,
    ...NO_CHECKOUT_FIXTURES,
  }));
}

function runFromStartOutput(startOutput: string): SetupRun {
  const output = JSON.parse(startOutput) as {
    real?: { storageState?: string };
  };
  const storageState = output.real?.storageState;

  if (!storageState) {
    throw new ParityFailure("The start output names no real storage state.");
  }

  return script.readRun<SetupRecord>(resolve(dirname(storageState), RUN_FILE));
}

async function signedInPage(
  browser: Browser,
  { baseURL, email, home }: { baseURL: string; email: string; home: string },
): Promise<Page> {
  const context = await browser.newContext({ baseURL });
  context.setDefaultTimeout(PAGE_TIMEOUT_MS);
  const page = await context.newPage();
  const portal = new AccountPortal(page, {
    activity: clerkActivityOf(page),
    reportTimedOutHold: (message) => script.log(message),
  });

  await setupClerkTestingToken({ page });
  await page.goto(home);
  await portal.signInWithEmail(email);
  await portal.completeEmailOtp();
  await page.waitForURL((url) => url.pathname === home, {
    timeout: SIGN_IN_TIMEOUT_MS,
  });

  return page;
}

async function saveSignedInState(
  page: Page,
  { home, path }: { home: string; path: string },
): Promise<void> {
  await page.goto(home);
  await page.context().storageState({ path });
}

class CoachSession {
  private constructor(
    private readonly context: BrowserContext,
    private readonly page: Page,
  ) {}

  static async signIn(
    browser: Browser,
    { baseURL, email }: { baseURL: string; email: string },
  ): Promise<CoachSession> {
    const page = await signedInPage(browser, {
      baseURL,
      email,
      home: COACH_HOME,
    });

    return new CoachSession(page.context(), page);
  }

  get requests(): APIRequestContext {
    return this.context.request;
  }

  // A request context does not run Clerk's handshake, so a session token that
  // lapses between two requests answers 401; reloading the signed-in page
  // renews it the way the coach's browser would.
  async answered(request: () => Promise<ApiAnswer>): Promise<ApiAnswer> {
    const answer = await request();

    if (answer.status !== UNAUTHENTICATED) {
      return answer;
    }

    script.log("renewing the coach's session token");
    await this.page.reload();
    await this.page.waitForLoadState("networkidle");

    return request();
  }

  async createProgramFromPrefilledSetup(clientId: string): Promise<void> {
    await this.page.goto(programSetupPath(clientId));
    await this.page.waitForLoadState("networkidle");
    await new ProgramSetupPage(this.page).create();
    await this.page.waitForURL(
      (url) => url.pathname === programBuilderPath(clientId),
    );
  }

  async saveStorageState(path: string): Promise<void> {
    await saveSignedInState(this.page, { home: COACH_HOME, path });
  }
}

async function readPrototypeSeed(
  browser: Browser,
  prototypeUrl: string,
  seedName: string,
): Promise<PrototypeSeed> {
  const page = await browser.newPage();

  try {
    await page.goto(prototypeUrl);
    const modules = Object.fromEntries(
      Object.entries(PROTOTYPE_MODULES).map(([name, path]) => [
        name,
        new URL(path, page.url()).href,
      ]),
    ) as typeof PROTOTYPE_MODULES;

    return await page.evaluate(
      async ({ urls, equipment, seedName }) => {
        const samples = await import(urls.programSamples);
        const exercises = await import(urls.exerciseSamples);
        const onboarding = await import(urls.programOnboarding);
        const library = exercises.exercisesForSeed("seeded");
        const program = samples.programForSeed(
          seedName,
          {
            callId: "parity",
            dayOne: null,
            equipment: onboarding.libraryEquipmentFor(equipment),
          },
          library,
        );

        type SeedVersion = {
          number: number;
          state: string;
          content: ProgramContent;
        };
        const versions = [...(program.versions as SeedVersion[])].sort(
          (first, second) => first.number - second.number,
        );
        const shown =
          versions.find((version) => version.state === "published") ??
          versions[0];

        return {
          library,
          content: shown.content,
          versions: versions.map((version) => version.content),
          level: program.level,
          language: program.language,
        };
      },
      { urls: modules, equipment: DEMO_CLIENT_EQUIPMENT, seedName },
    );
  } finally {
    await page.close();
  }
}

type LibraryOwner = {
  session: CoachSession;
  pool: pg.Pool;
  coachAuthSubjectId: string;
};

class SampleLibrary {
  private constructor(
    private readonly samples: readonly PrototypeExercise[],
    private readonly idsByName: ReadonlyMap<string, string>,
  ) {}

  static async create(
    samples: readonly PrototypeExercise[],
    { session, pool, coachAuthSubjectId }: LibraryOwner,
  ): Promise<SampleLibrary> {
    const exercises = new ExerciseRequests(session.requests);
    const videos = new ExerciseVideoSamples();

    try {
      for (const sample of samples) {
        const video = SampleLibrary.videoFor(sample, videos);
        const fields = SampleLibrary.fieldsOf(sample);

        requireSaved(
          `Creating ${sample.name}`,
          await session.answered(() =>
            video
              ? exercises.createWithVideo(fields, video)
              : exercises.create(fields),
          ),
        );
      }
    } finally {
      videos.dispose();
    }

    const { rows } = await pool.query<{ id: string; name: string }>(
      EXERCISE_IDS_BY_NAME,
      [coachAuthSubjectId],
    );
    const library = new SampleLibrary(
      samples,
      new Map(rows.map((row) => [row.name, row.id])),
    );
    await library.archiveTheArchived(session, exercises);

    return library;
  }

  private static fieldsOf(sample: PrototypeExercise): ExerciseFields {
    return {
      name: sample.name,
      type: sample.type,
      unit: sample.measuredIn,
      perSide: sample.perSide,
      primaryMuscles: sample.primaryMuscles,
      secondaryMuscles: sample.secondaryMuscles,
      equipment: sample.equipment,
      difficulty: sample.difficulty,
      pattern: sample.pattern ?? null,
      role: sample.role ?? null,
      tags: sample.tags,
      cues: sample.cues,
    };
  }

  private static videoFor(
    sample: PrototypeExercise,
    videos: ExerciseVideoSamples,
  ): SampleVideo | null {
    if (!sample.videoUrl) return null;

    return sample.videoUrl.endsWith("portrait.mp4")
      ? videos.portrait
      : videos.landscape;
  }

  libraryIdOf(prototypeId: string): string {
    const sample = this.samples.find(({ id }) => id === prototypeId);
    const libraryId = sample && this.idsByName.get(sample.name);

    if (!libraryId) {
      throw new ParityFailure(
        `The reading seed names prototype exercise ${prototypeId}, which the coach's library does not hold.`,
      );
    }

    return libraryId;
  }

  /** Uploads the landscape sample to the exercise when its sample has no video. */
  async withVideoOn(prototypeId: string, session: CoachSession): Promise<void> {
    const sample = this.samples.find(({ id }) => id === prototypeId);

    if (!sample || sample.videoUrl) return;

    const videos = new ExerciseVideoSamples();

    try {
      requireSaved(
        `Uploading a video to ${sample.name}`,
        await session.answered(() =>
          new ExerciseRequests(session.requests).editWithVideo(
            this.libraryIdOf(prototypeId),
            { fields: SampleLibrary.fieldsOf(sample), video: videos.landscape },
          ),
        ),
      );
    } finally {
      videos.dispose();
    }
  }

  async archiveNamed(
    names: readonly string[],
    session: CoachSession,
  ): Promise<void> {
    const exercises = new ExerciseRequests(session.requests);

    for (const name of names) {
      const exerciseId = this.idsByName.get(name);

      if (!exerciseId) {
        throw new ParityFailure(
          `${ARCHIVED_AFTER_PUBLISHING} names ${name}, which the coach's library does not hold.`,
        );
      }

      requireSaved(
        `Archiving ${name}`,
        await session.answered(() => exercises.archive(exerciseId)),
      );
    }
  }

  private async archiveTheArchived(
    session: CoachSession,
    exercises: ExerciseRequests,
  ): Promise<void> {
    for (const sample of this.samples.filter(({ archivedAt }) => archivedAt)) {
      const exerciseId = this.libraryIdOf(sample.id);

      requireSaved(
        `Archiving ${sample.name}`,
        await session.answered(() => exercises.archive(exerciseId)),
      );
    }
  }
}

function withLibraryIds(
  content: ProgramContent,
  library: SampleLibrary,
): ProgramContent {
  const idOf = (prototypeId: string) => library.libraryIdOf(prototypeId);
  const withId = <Item extends { exerciseId: string }>(item: Item): Item => ({
    ...item,
    exerciseId: idOf(item.exerciseId),
  });

  return {
    ...content,
    plan: {
      blocks: content.plan.blocks.map((block) => ({
        ...block,
        sessions: block.sessions.map((session) => ({
          ...session,
          warmUp: { items: session.warmUp.items.map(withId) },
          coolDown: {
            ...session.coolDown,
            items: session.coolDown.items.map(withId),
          },
          rows: session.rows.map((row) => ({
            ...withId(row),
            substitutions: row.substitutions.map(idOf),
          })),
        })),
        cardioSessions: block.cardioSessions.map((cardio) => ({
          ...cardio,
          segments: cardio.segments.map((segment) =>
            segment.kind === "steady"
              ? withId(segment)
              : { ...segment, items: segment.items.map(withId) },
          ),
        })),
      })),
    },
  };
}

function withFixedBlockIds(content: ProgramContent): ProgramContent {
  const fixedIds = content.plan.blocks.map((block, index) => ({
    seedId: block.id,
    fixedId: `${WARNINGS_DRAFT_BLOCK_ID_PREFIX}${String(index + 1).padStart(12, "0")}`,
  }));
  const text = fixedIds.reduce(
    (json, { seedId, fixedId }) => json.replaceAll(seedId, fixedId),
    JSON.stringify(content),
  );

  return JSON.parse(text) as ProgramContent;
}

class ParityClients {
  constructor(
    private readonly run: SetupRun,
    private readonly pool: pg.Pool,
    private readonly clerk: ClerkClient,
  ) {}

  identityWithoutSignIn(): DemoClientIdentity {
    return {
      authSubjectId: `user_e2e_${randomUUID()}`,
      email: this.run.mintEmail(),
    };
  }

  async createSignInClientIdentity(): Promise<DemoClientIdentity> {
    const email = this.run.mintEmail();
    const user = await this.clerk.users.createUser({ emailAddress: [email] });

    this.run.update({ clientAuthSubjectId: user.id });
    await insertAccount(this.pool, user.id, "CLIENT");

    return { authSubjectId: user.id, email };
  }

  async provisionWithProgram(
    session: CoachSession,
    identity: DemoClientIdentity = this.identityWithoutSignIn(),
    paidAt: Date = new Date(),
  ): Promise<string> {
    const clientId = await this.provisionDemoClient(identity, {
      state: "approved",
      start: "immediate",
      paidAt,
    });
    await session.createProgramFromPrefilledSetup(clientId);

    return clientId;
  }

  async provisionDemoClient(
    { authSubjectId, email }: DemoClientIdentity,
    { state, start, paidAt, dayOne }: ClientStanding,
  ): Promise<string> {
    const client = await insertReviewedClientRecords(
      this.pool,
      {
        identity: {
          authSubjectId,
          email,
          firstName: "Jane",
          lastName: "Doe",
          gender: "female",
          dateOfBirth: prototypeDateOfBirth(),
        },
        start,
        now: paidAt,
        dayOne,
      },
      state,
    );

    return client.clientId;
  }

  async mirrorPrototypeCard(email: string): Promise<void> {
    await this.pool.query(MIRROR_PROTOTYPE_CARD, [
      email,
      PROTOTYPE_CARD_PAYMENT_METHOD,
    ]);
  }

  async endCoaching(clientId: string): Promise<void> {
    const { rowCount } = await this.pool.query(END_COACHING, [clientId]);

    if (rowCount !== 1) {
      throw new ParityFailure(`Client ${clientId} has no subscription to end.`);
    }
  }

  async draftOf(
    clientId: string,
  ): Promise<{ content: ProgramContent; updatedAt: string }> {
    return new ProgramRecords(this.pool).draftOf(clientId);
  }
}

function requireSaved(label: string, answer: ApiAnswer): unknown {
  if (answer.status !== SAVED) {
    throw new ParityFailure(
      `${label} answered ${answer.status}: ${JSON.stringify(answer.body).slice(0, 500)}`,
    );
  }

  return answer.body;
}

class SeededProgram {
  private readonly session: CoachSession;
  private readonly clients: ParityClients;
  private readonly clientId: string;

  constructor(options: {
    session: CoachSession;
    clients: ParityClients;
    clientId: string;
  }) {
    this.session = options.session;
    this.clients = options.clients;
    this.clientId = options.clientId;
  }

  private get programs(): ProgramRequests {
    return new ProgramRequests(this.session.requests);
  }

  async saveDraft(
    seed: PrototypeSeed,
    library: SampleLibrary,
  ): Promise<string> {
    return this.saveContent(withLibraryIds(seed.content, library), seed);
  }

  async publish(seed: PrototypeSeed, library: SampleLibrary): Promise<void> {
    await this.publishAt(await this.saveDraft(seed, library));
  }

  async startVersion(): Promise<void> {
    requireSaved(
      "Starting the next version",
      await this.session.answered(() =>
        this.programs.startVersion(this.clientId),
      ),
    );
  }

  async publishStarted(): Promise<void> {
    await this.publishAt((await this.clients.draftOf(this.clientId)).updatedAt);
  }

  // A started version is a copy of the published one, so its blocks keep the
  // stored ids and origins; only the change is the seed's.
  async saveStarted(
    seed: PrototypeSeed,
    change: (blocks: readonly Block[]) => Block[],
  ): Promise<void> {
    const { content } = await this.clients.draftOf(this.clientId);

    await this.saveContent(
      { ...content, plan: { blocks: change(content.plan.blocks) } },
      seed,
    );
  }

  private async saveContent(
    content: ProgramContent,
    { level, language }: PrototypeSeed,
  ): Promise<string> {
    const { updatedAt } = await this.clients.draftOf(this.clientId);
    const saved = requireSaved(
      "Saving the seeded draft",
      await this.session.answered(() =>
        this.programs.saveDraft(this.clientId, {
          content,
          level,
          language,
          updatedAt,
        }),
      ),
    ) as { updatedAt: string };

    return saved.updatedAt;
  }

  private async publishAt(updatedAt: string): Promise<void> {
    requireSaved(
      "Publishing the seeded draft",
      await this.session.answered(() =>
        this.programs.publish(this.clientId, {
          updatedAt,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      ),
    );
  }
}

function seedVersion(seed: PrototypeSeed, number: number): PrototypeSeed {
  const content = seed.versions[number - 1];

  if (!content) {
    throw new ParityFailure(`The prototype seed has no version ${number}.`);
  }

  return { ...seed, content };
}

function isHypertrophy(block: Block): boolean {
  return block.type === "hypertrophy";
}

type PublishedClient = { clientId: string; program: SeededProgram };

type PlanFixtureOptions = {
  session: CoachSession;
  clients: ParityClients;
  library: SampleLibrary;
  clock: ServerClock;
  readSeed: (seedName: string) => Promise<PrototypeSeed>;
  underWayIdentity: DemoClientIdentity;
};

class PlanFixtures {
  constructor(private readonly options: PlanFixtureOptions) {}

  async seed(fixture: ProgramFixture): Promise<PlanFixtureClients> {
    switch (fixture) {
      case "under-way":
        return this.underWay();
      case "block-due":
        return this.blockDue();
      case "after-plan":
        return this.afterPlan();
    }
  }

  private async underWay(): Promise<PlanFixtureClients> {
    const { clients, readSeed, underWayIdentity } = this.options;
    const versionsSeed = await readSeed("versions-and-draft");
    const offPlaceSeed = await readSeed("draft-off-place");
    const shortBlockSeed = await readSeed("draft-short-block");
    const [underWay, offPlace, shortBlock] = await this.publishedOnDayOne(
      [
        { seed: seedVersion(versionsSeed, 1), identity: underWayIdentity },
        {
          seed: seedVersion(offPlaceSeed, 1),
          identity: clients.identityWithoutSignIn(),
        },
        {
          seed: seedVersion(shortBlockSeed, 1),
          identity: clients.identityWithoutSignIn(),
        },
      ],
      DAY_ONE_DAYS_AGO["under-way"],
    );

    await underWay.program.startVersion();
    await underWay.program.publishStarted();
    await underWay.program.startVersion();
    script.log("published version 2 for the under-way client and started 3");
    await offPlace.program.startVersion();
    await offPlace.program.saveStarted(offPlaceSeed, (blocks) =>
      blocks
        .filter((block) => !isHypertrophy(block))
        .map((block) =>
          block.type === "foundation"
            ? { ...block, weeks: OFF_PLACE_FOUNDATION_WEEKS }
            : block,
        ),
    );
    script.log(
      "started version 2 for the off-place client without Hypertrophy and with Foundation at 6 weeks",
    );
    await shortBlock.program.startVersion();
    await shortBlock.program.saveStarted(shortBlockSeed, (blocks) =>
      blocks.map((block) =>
        isHypertrophy(block) ? { ...block, weeks: SHORT_BLOCK_WEEKS } : block,
      ),
    );
    script.log(
      "started version 2 for the short-block client with Hypertrophy at 1 week",
    );

    return {
      underWayClientId: underWay.clientId,
      offPlaceClientId: offPlace.clientId,
      shortBlockClientId: shortBlock.clientId,
    };
  }

  private async blockDue(): Promise<PlanFixtureClients> {
    const { clients, readSeed } = this.options;
    const [due] = await this.publishedOnDayOne(
      [
        {
          seed: await readSeed("published-reading"),
          identity: clients.identityWithoutSignIn(),
        },
      ],
      DAY_ONE_DAYS_AGO["block-due"],
    );

    return { dueClientId: due.clientId };
  }

  private async afterPlan(): Promise<PlanFixtureClients> {
    const { clients, library, readSeed } = this.options;
    const afterPlanSeed = await readSeed("draft-after-plan");
    const added = withLibraryIds(
      seedVersion(afterPlanSeed, 2).content,
      library,
    ).plan.blocks.at(-1);

    if (!added) {
      throw new ParityFailure(
        "The draft-after-plan seed's draft has no block.",
      );
    }

    const [ranOut] = await this.publishedOnDayOne(
      [
        {
          seed: seedVersion(afterPlanSeed, 1),
          identity: clients.identityWithoutSignIn(),
        },
      ],
      DAY_ONE_DAYS_AGO["after-plan"],
    );

    await ranOut.program.startVersion();
    await ranOut.program.saveStarted(afterPlanSeed, (blocks) => [
      ...blocks,
      added,
    ]);
    script.log(
      "started version 2 for the ran-out client with the seed's block added last",
    );

    return { ranOutClientId: ranOut.clientId };
  }

  // Each client pays on her day 1, the moment her version 1 is published.
  private async publishedOnDayOne(
    published: readonly { seed: PrototypeSeed; identity: DemoClientIdentity }[],
    daysAgo: number,
  ): Promise<PublishedClient[]> {
    const { session, clients, library, clock } = this.options;
    const dayOne = daysBefore(new Date(), daysAgo);
    const seeded: PublishedClient[] = [];

    clock.moveTo(dayOne);
    try {
      for (const { seed, identity } of published) {
        const clientId = await clients.provisionWithProgram(
          session,
          identity,
          dayOne,
        );
        const program = new SeededProgram({ session, clients, clientId });

        await program.publish(seed, library);
        seeded.push({ clientId, program });
      }
    } finally {
      clock.reset();
    }
    script.log(
      `published version 1 for ${seeded.length} client(s) with the server clock moved back ${daysAgo} days`,
    );

    return seeded;
  }
}

async function signInAsClient(
  run: SetupRun,
  options: { browser: Browser; baseURL: string; email: string },
): Promise<void> {
  const page = await signedInPage(options.browser, {
    baseURL: options.baseURL,
    email: options.email,
    home: CLIENT_HOME,
  });

  await saveSignedInState(page, {
    home: CLIENT_HOME,
    path: run.record.storageState,
  });
}

async function seed(
  run: SetupRun,
  pool: pg.Pool,
  {
    urls,
    viewer,
    planFixture,
  }: {
    urls: ParityUrls;
    viewer: ParityClient | null;
    planFixture: PlanFixtureRun | null;
  },
): Promise<SeededClients> {
  const clerk = createClerkClient({
    secretKey: requireEnv("CLERK_SECRET_KEY"),
  });
  const browser = await chromium.launch();

  try {
    const readingSeed = await readPrototypeSeed(
      browser,
      urls.prototype,
      "draft-reading",
    );
    const intervalsSeed = await readPrototypeSeed(
      browser,
      urls.prototype,
      "two-versions",
    );
    const warningsSeed = await readPrototypeSeed(
      browser,
      urls.prototype,
      "draft",
    );
    const weeklyTargetsSeed = await readPrototypeSeed(
      browser,
      urls.prototype,
      "published",
    );
    script.log(
      `read the prototype's draft-reading, two-versions, draft and published seeds and ${readingSeed.library.length} sample exercises`,
    );
    const coach = await run.provisionCoach(clerk, pool);
    const session = await CoachSession.signIn(browser, {
      baseURL: urls.real,
      email: coach.email,
    });
    script.log("signed in as the coach");
    const clients = new ParityClients(run, pool, clerk);
    // Created while the library is empty, so each of its cardio sessions holds
    // a steady segment naming no exercise.
    const noCardioClientId = await clients.provisionWithProgram(session);
    script.log(
      "created the no-cardio client's program before the library exists",
    );
    const library = await SampleLibrary.create(readingSeed.library, {
      session,
      pool,
      coachAuthSubjectId: coach.authSubjectId,
    });
    script.log("created the sample exercise library");
    const exercisePages = readingExercisePicks(
      readingSeed.library,
      readingSeed.content,
    );
    await library.withVideoOn(exercisePages.video, session);
    const builderClientId = await clients.provisionWithProgram(session);
    // With a plan under way, the reading viewer is the under-way client.
    const signedInReader =
      viewer === READING_CLIENT
        ? await clients.createSignInClientIdentity()
        : null;
    const readerIsUnderWay = planFixture?.fixture === "under-way";
    const readingIdentity =
      signedInReader && !readerIsUnderWay
        ? signedInReader
        : clients.identityWithoutSignIn();
    const readingClientId = await clients.provisionWithProgram(
      session,
      readingIdentity,
    );
    const intervalsClientId = await clients.provisionWithProgram(session);
    const weeklyTargetsClientId = await clients.provisionWithProgram(session);
    const warningsClientId = await clients.provisionWithProgram(session);
    const endedCoachingClientId = await clients.provisionWithProgram(session);
    await clients.endCoaching(endedCoachingClientId);
    script.log("created the six clients' programs from the prefilled setup");
    await new SeededProgram({
      session,
      clients,
      clientId: warningsClientId,
    }).saveDraft(
      { ...warningsSeed, content: withFixedBlockIds(warningsSeed.content) },
      library,
    );
    script.log(
      "saved the warnings client's draft from the draft seed with fixed block ids, which nothing refuses",
    );
    await new SeededProgram({
      session,
      clients,
      clientId: readingClientId,
    }).publish(readingSeed, library);
    script.log(
      `saved and published the reading client's draft on ${new Date().toISOString()}, setup timezone ${Intl.DateTimeFormat().resolvedOptions().timeZone}; run the capture with TZ=UTC in the same UTC day`,
    );
    await new SeededProgram({
      session,
      clients,
      clientId: intervalsClientId,
    }).publish(intervalsSeed, library);
    script.log("saved and published the intervals client's draft");
    await new SeededProgram({
      session,
      clients,
      clientId: weeklyTargetsClientId,
    }).publish(weeklyTargetsSeed, library);
    script.log(
      "saved and published the weekly targets client's draft from the published seed",
    );
    const planClients = planFixture
      ? await new PlanFixtures({
          session,
          clients,
          library,
          clock: new ServerClock(planFixture.clockFile),
          readSeed: (seedName) =>
            readPrototypeSeed(browser, urls.prototype, seedName),
          underWayIdentity:
            signedInReader && readerIsUnderWay
              ? signedInReader
              : clients.identityWithoutSignIn(),
        }).seed(planFixture.fixture)
      : {};
    const archived = exercisesArchivedAfterPublishing();
    await library.archiveNamed(archived, session);
    if (archived.length > 0) script.log(`archived ${archived.join(", ")}`);
    const checkout = await new CheckoutFixtures({
      run,
      pool,
      browser,
      realUrl: urls.real,
      log: (message) => script.log(message),
    }).mint();
    await saveViewerSession(run, {
      browser,
      baseURL: urls.real,
      viewer,
      session,
      clients,
      readingEmail: (signedInReader ?? readingIdentity).email,
    });

    return {
      ...checkout,
      ...planClients,
      builderClientId,
      readingClientId,
      intervalsClientId,
      weeklyTargetsClientId,
      noCardioClientId,
      warningsClientId,
      endedCoachingClientId,
      videoExerciseId: library.libraryIdOf(exercisePages.video),
      noVideoExerciseId: library.libraryIdOf(exercisePages.noVideo),
      unusedExerciseId: library.libraryIdOf(exercisePages.unused),
    };
  } finally {
    await browser.close();
  }
}

async function saveViewerSession(
  run: SetupRun,
  {
    browser,
    baseURL,
    viewer,
    session,
    clients,
    readingEmail,
  }: {
    browser: Browser;
    baseURL: string;
    viewer: ParityClient | null;
    session: CoachSession;
    clients: ParityClients;
    readingEmail: string;
  },
): Promise<void> {
  if (viewer === null) {
    await session.saveStorageState(run.record.storageState);

    return;
  }

  const email =
    viewer === READING_CLIENT
      ? readingEmail
      : await provisionSeededClient(clients, viewer);
  if (CLIENTS_WITH_CARD.includes(viewer)) {
    await clients.mirrorPrototypeCard(email);
    script.log(`mirrored the prototype's card for the ${viewer} client`);
  }
  await signInAsClient(run, { browser, baseURL, email });
  script.log(`signed in as the ${viewer} client`);
}

async function provisionSeededClient(
  clients: ParityClients,
  client: SeededClient,
): Promise<string> {
  const identity = await clients.createSignInClientIdentity();
  await clients.provisionDemoClient(identity, standingOf(client, new Date()));
  script.log(`created the ${client} client, with nothing published`);

  return identity.email;
}

async function start(): Promise<void> {
  const planFixture = planFixtureRunOf(process.env[PROGRAM_FIXTURE]);
  loadE2eEnvironment();
  const viewer = parityClientOf(process.env[CLIENT_SESSION]);
  requireRealEnv("CLERK_PUBLISHABLE_KEY");
  requireRealEnv("CLERK_SECRET_KEY");
  const urls = {
    real: script.requireEnv("PARITY_REAL_URL"),
    prototype: script.requireEnv("PARITY_PROTOTYPE_URL"),
  };
  const run = beginRun(
    script.requireEnv("PARITY_OUT"),
    planFixture?.clockFile ?? null,
  );
  const pool = createE2eDatabasePool(requireEnv("DATABASE_NAME"));

  try {
    await clerkSetup();
    const params = await seed(run, pool, { urls, viewer, planFixture });
    process.stdout.write(
      `${JSON.stringify({ real: { storageState: run.record.storageState }, params, teardown: true })}\n`,
    );
  } catch (error) {
    script.log("start failed; removing what it made");
    await tearDown(run, pool).catch((cleanup: unknown) => {
      script.log(`cleanup failed: ${String(cleanup)}`);
    });
    throw error;
  } finally {
    await pool.end();
  }
}

async function stop(): Promise<void> {
  loadE2eEnvironment();
  const run = runFromStartOutput(readFileSync(0, "utf8"));
  const pool = createE2eDatabasePool(requireEnv("DATABASE_NAME"));

  try {
    await tearDown(run, pool);
  } finally {
    await pool.end();
  }
}

await script.run({ start, stop }, "usage: parity-setup start|stop");
