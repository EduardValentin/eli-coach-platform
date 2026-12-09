import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";

import { createClerkClient, type ClerkClient } from "@clerk/backend";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import {
  chromium,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import type { ProgramContent } from "~/bounded-contexts/programs/training-programs/domain/program";
import {
  programBuilderPath,
  programDraftSavePath,
  programPublicationPath,
  programSetupPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type pg from "pg";

import { AccountPortal } from "../support/account-portal";
import { clerkActivityOf } from "../support/clerk-cookie-writes";
import { answerOf, type ApiAnswer } from "../support/api-answers";
import {
  createdEmailRegistry,
  recordCreatedEmail,
} from "../support/clerk-users";
import { createE2eDatabasePool } from "../support/database";
import { loadE2eEnvironment, requireEnv, requireRealEnv } from "../support/env";
import {
  ExerciseRequests,
  type ExerciseFields,
} from "../support/exercise-requests";
import {
  ExerciseVideoSamples,
  type SampleVideo,
} from "../support/exercise-video-files";
import { ProgramSetupPage } from "../support/program-setup-page";
import { platformDirectory } from "../support/repo-paths";
import { cleanUpRun } from "../support/run-cleanup";
import { resolveRunId, runEmailPrefix } from "../support/run-id";
import { insertReviewedClientRecords } from "../support/submitted-clients";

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
  level: string;
  language: string;
};

type SetupRun = {
  runId: string;
  storageState: string;
  coachAuthSubjectId: string | null;
};

type SeededClients = {
  builderClientId: string;
  readingClientId: string;
  intervalsClientId: string;
  noCardioClientId: string;
  warningsClientId: string;
  endedCoachingClientId: string;
};

type ParityUrls = { real: string; prototype: string };

type ParityCoach = { email: string; authSubjectId: string };

const SETUP_FOLDER = "parity-setup";
const RUN_FILE = "run.json";
const STORAGE_STATE_FILE = "real-storage-state.json";
const LOG_PREFIX = "[parity-setup]";

const INSERT_ACCOUNT =
  "INSERT INTO app.accounts (id, auth_subject_id, role) VALUES (gen_random_uuid(), $1, $2)";
const DELETE_ACCOUNT = "delete from app.accounts where auth_subject_id = $1";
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
const END_COACHING = `
  update app.coaching_subscriptions
  set status = 'ended', cancelled_at = now(), access_ends_at = now()
  where client_id = $1
`;
const DRAFT_UPDATED_AT = `
  select version.updated_at as "updatedAt"
  from app.program_versions version
  join app.programs program on program.id = version.program_id
  where program.client_id = $1 and version.status = 'draft'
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

const SIGN_IN_TIMEOUT_MS = 90_000;
const PAGE_TIMEOUT_MS = 60_000;
const SAVED = 200;
const UNAUTHENTICATED = 401;

class SetupFailure extends Error {}

function log(message: string): void {
  process.stderr.write(`${LOG_PREFIX} ${message}\n`);
}

function requireSetupEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new SetupFailure(`${name} is not set; the capture command sets it.`);
  }

  return value;
}

function exercisesArchivedAfterPublishing(): string[] {
  return (process.env[ARCHIVED_AFTER_PUBLISHING] ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
}

function prototypeDateOfBirth(): string {
  return `${new Date().getFullYear() - DEMO_CLIENT_AGE}-06-15`;
}

function removeStoredExerciseVideos(videoIds: readonly string[]): void {
  const videoRoot = process.env.EXERCISE_VIDEO_ROOT;

  if (!videoRoot) {
    log("Exercise videos: skipped, EXERCISE_VIDEO_ROOT is not set");

    return;
  }

  const stored = videoIds
    .map((videoId) => resolve(platformDirectory, videoRoot, "videos", videoId))
    .filter((path) => existsSync(path));

  for (const path of stored) {
    rmSync(path);
  }

  log(`Exercise videos: removed ${stored.length}`);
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
  log(`Exercises: removed ${rowCount ?? 0}`);
}

class RunRecord {
  private constructor(
    private readonly file: string,
    readonly run: SetupRun,
  ) {}

  static begin(outDirectory: string): RunRecord {
    const folder = resolve(outDirectory, SETUP_FOLDER);
    mkdirSync(folder, { recursive: true });
    const record = new RunRecord(resolve(folder, RUN_FILE), {
      runId: resolveRunId(),
      storageState: resolve(folder, STORAGE_STATE_FILE),
      coachAuthSubjectId: null,
    });
    record.save();

    return record;
  }

  static fromStartOutput(startOutput: string): RunRecord {
    const output = JSON.parse(startOutput) as {
      real?: { storageState?: string };
    };
    const storageState = output.real?.storageState;

    if (!storageState) {
      throw new SetupFailure("The start output names no real storage state.");
    }

    const file = resolve(dirname(storageState), RUN_FILE);

    return new RunRecord(
      file,
      JSON.parse(readFileSync(file, "utf8")) as SetupRun,
    );
  }

  mintEmail(): string {
    const email = `${runEmailPrefix(this.run.runId)}parity-${randomUUID().slice(0, 8)}+clerk_test@evoa.fit`;
    recordCreatedEmail(email, this.run.runId);

    return email;
  }

  recordCoach(authSubjectId: string): void {
    this.run.coachAuthSubjectId = authSubjectId;
    this.save();
  }

  async tearDown(pool: pg.Pool): Promise<void> {
    const { runId, coachAuthSubjectId } = this.run;

    await cleanUpRun(
      createClerkClient({ secretKey: requireEnv("CLERK_SECRET_KEY") }),
      runId,
      LOG_PREFIX,
    );

    if (coachAuthSubjectId) {
      await removeCoachLibrary(pool, coachAuthSubjectId);
      const { rowCount } = await pool.query(DELETE_ACCOUNT, [
        coachAuthSubjectId,
      ]);
      log(`Coach account rows: removed ${rowCount ?? 0}`);
    }

    if (createdEmailRegistry.read(runId).length > 0) {
      throw new SetupFailure(
        `run ${runId} left records behind; its registry under e2e/.runtime is kept for the e2e cleanup sweep.`,
      );
    }

    rmSync(dirname(this.file), { recursive: true, force: true });
  }

  private save(): void {
    writeFileSync(this.file, `${JSON.stringify(this.run, null, 2)}\n`);
  }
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
    const context = await browser.newContext({ baseURL });
    context.setDefaultTimeout(PAGE_TIMEOUT_MS);
    const page = await context.newPage();
    const portal = new AccountPortal(page, {
      activity: clerkActivityOf(page),
      reportTimedOutHold: log,
    });

    await setupClerkTestingToken({ page });
    await page.goto("/coach");
    await portal.signInWithEmail(email);
    await portal.completeEmailOtp();
    await page.waitForURL(/\/coach$/, { timeout: SIGN_IN_TIMEOUT_MS });

    return new CoachSession(context, page);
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

    log("renewing the coach's session token");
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
    await this.page.goto("/coach");
    await this.context.storageState({ path });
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

        const shown =
          program.versions.find(
            (version: { state: string }) => version.state === "published",
          ) ?? program.versions[0];

        return {
          library,
          content: shown.content,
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
      throw new SetupFailure(
        `The reading seed names prototype exercise ${prototypeId}, which the coach's library does not hold.`,
      );
    }

    return libraryId;
  }

  async archiveNamed(
    names: readonly string[],
    session: CoachSession,
  ): Promise<void> {
    const exercises = new ExerciseRequests(session.requests);

    for (const name of names) {
      const exerciseId = this.idsByName.get(name);

      if (!exerciseId) {
        throw new SetupFailure(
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

type LibraryOwner = {
  session: CoachSession;
  pool: pg.Pool;
  coachAuthSubjectId: string;
};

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
    private readonly record: RunRecord,
    private readonly pool: pg.Pool,
  ) {}

  async provisionApprovedDemoClient(): Promise<string> {
    const client = await insertReviewedClientRecords(
      this.pool,
      {
        identity: {
          authSubjectId: `user_e2e_${randomUUID()}`,
          email: this.record.mintEmail(),
          firstName: "Jane",
          lastName: "Doe",
          gender: "female",
          dateOfBirth: prototypeDateOfBirth(),
        },
        start: "immediate",
        now: new Date(),
      },
      "approved",
    );

    return client.clientId;
  }

  async endCoaching(clientId: string): Promise<void> {
    const { rowCount } = await this.pool.query(END_COACHING, [clientId]);

    if (rowCount !== 1) {
      throw new SetupFailure(`Client ${clientId} has no subscription to end.`);
    }
  }

  async draftUpdatedAt(clientId: string): Promise<string> {
    const { rows } = await this.pool.query<{ updatedAt: Date }>(
      DRAFT_UPDATED_AT,
      [clientId],
    );
    const [draft] = rows;

    if (!draft) {
      throw new SetupFailure(`Client ${clientId} has no program draft.`);
    }

    return draft.updatedAt.toISOString();
  }
}

function requireSaved(label: string, answer: ApiAnswer): unknown {
  if (answer.status !== SAVED) {
    throw new SetupFailure(
      `${label} answered ${answer.status}: ${JSON.stringify(answer.body).slice(0, 500)}`,
    );
  }

  return answer.body;
}

async function saveSeedDraft(
  session: CoachSession,
  { clients, clientId }: { clients: ParityClients; clientId: string },
  draft: { seed: PrototypeSeed; library: SampleLibrary },
): Promise<string> {
  const content = withLibraryIds(draft.seed.content, draft.library);
  const updatedAt = await clients.draftUpdatedAt(clientId);
  const saved = requireSaved(
    "Saving the seeded draft",
    await session.answered(async () =>
      answerOf(
        await session.requests.put(programDraftSavePath(clientId), {
          data: {
            content,
            level: draft.seed.level,
            language: draft.seed.language,
            updatedAt,
          },
        }),
      ),
    ),
  ) as { updatedAt: string };

  return saved.updatedAt;
}

async function publishSeedDraft(
  session: CoachSession,
  { clients, clientId }: { clients: ParityClients; clientId: string },
  draft: { seed: PrototypeSeed; library: SampleLibrary },
): Promise<void> {
  const updatedAt = await saveSeedDraft(session, { clients, clientId }, draft);

  requireSaved(
    "Publishing the seeded draft",
    await session.answered(async () =>
      answerOf(
        await session.requests.post(programPublicationPath(clientId), {
          data: {
            updatedAt,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          },
        }),
      ),
    ),
  );
}

async function provisionCoach(
  record: RunRecord,
  { clerk, pool }: { clerk: ClerkClient; pool: pg.Pool },
): Promise<ParityCoach> {
  const email = record.mintEmail();
  const coach = await clerk.users.createUser({ emailAddress: [email] });

  record.recordCoach(coach.id);
  await pool.query(INSERT_ACCOUNT, [coach.id, "COACH"]);

  return { email, authSubjectId: coach.id };
}

async function seed(
  record: RunRecord,
  { urls, pool }: { urls: ParityUrls; pool: pg.Pool },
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
    log(
      `read the prototype's draft-reading, two-versions and draft seeds and ${readingSeed.library.length} sample exercises`,
    );
    const coach = await provisionCoach(record, { clerk, pool });
    const session = await CoachSession.signIn(browser, {
      baseURL: urls.real,
      email: coach.email,
    });
    log("signed in as the coach");
    const clients = new ParityClients(record, pool);
    // Created while the library is empty, so each of its cardio sessions holds
    // a steady segment naming no exercise.
    const noCardioClientId = await clients.provisionApprovedDemoClient();
    await session.createProgramFromPrefilledSetup(noCardioClientId);
    log("created the no-cardio client's program before the library exists");
    const library = await SampleLibrary.create(readingSeed.library, {
      session,
      pool,
      coachAuthSubjectId: coach.authSubjectId,
    });
    log("created the sample exercise library");
    const builderClientId = await clients.provisionApprovedDemoClient();
    await session.createProgramFromPrefilledSetup(builderClientId);
    const readingClientId = await clients.provisionApprovedDemoClient();
    await session.createProgramFromPrefilledSetup(readingClientId);
    const intervalsClientId = await clients.provisionApprovedDemoClient();
    await session.createProgramFromPrefilledSetup(intervalsClientId);
    const warningsClientId = await clients.provisionApprovedDemoClient();
    await session.createProgramFromPrefilledSetup(warningsClientId);
    const endedCoachingClientId = await clients.provisionApprovedDemoClient();
    await session.createProgramFromPrefilledSetup(endedCoachingClientId);
    await clients.endCoaching(endedCoachingClientId);
    log("created the five clients' programs from the prefilled setup");
    await saveSeedDraft(
      session,
      { clients, clientId: warningsClientId },
      {
        seed: {
          ...warningsSeed,
          content: withFixedBlockIds(warningsSeed.content),
        },
        library,
      },
    );
    log(
      "saved the warnings client's draft from the draft seed with fixed block ids, which nothing refuses",
    );
    await publishSeedDraft(
      session,
      { clients, clientId: readingClientId },
      { seed: readingSeed, library },
    );
    log("saved and published the reading client's draft");
    await publishSeedDraft(
      session,
      { clients, clientId: intervalsClientId },
      { seed: intervalsSeed, library },
    );
    log("saved and published the intervals client's draft");
    const archived = exercisesArchivedAfterPublishing();
    await library.archiveNamed(archived, session);
    if (archived.length > 0) log(`archived ${archived.join(", ")}`);
    await session.saveStorageState(record.run.storageState);

    return {
      builderClientId,
      readingClientId,
      intervalsClientId,
      noCardioClientId,
      warningsClientId,
      endedCoachingClientId,
    };
  } finally {
    await browser.close();
  }
}

async function start(): Promise<void> {
  loadE2eEnvironment();
  requireRealEnv("CLERK_PUBLISHABLE_KEY");
  requireRealEnv("CLERK_SECRET_KEY");
  const urls = {
    real: requireSetupEnv("PARITY_REAL_URL"),
    prototype: requireSetupEnv("PARITY_PROTOTYPE_URL"),
  };
  const record = RunRecord.begin(requireSetupEnv("PARITY_OUT"));
  const pool = createE2eDatabasePool(requireEnv("DATABASE_NAME"));

  try {
    await clerkSetup();
    const params = await seed(record, { urls, pool });
    process.stdout.write(
      `${JSON.stringify({ real: { storageState: record.run.storageState }, params, teardown: true })}\n`,
    );
  } catch (error) {
    log("start failed; removing what it made");
    await record.tearDown(pool).catch((cleanup: unknown) => {
      log(`cleanup failed: ${String(cleanup)}`);
    });
    throw error;
  } finally {
    await pool.end();
  }
}

async function stop(): Promise<void> {
  loadE2eEnvironment();
  const record = RunRecord.fromStartOutput(readFileSync(0, "utf8"));
  const pool = createE2eDatabasePool(requireEnv("DATABASE_NAME"));

  try {
    await record.tearDown(pool);
  } finally {
    await pool.end();
  }
}

const ACTIONS: Record<string, () => Promise<void>> = { start, stop };

// The e2e support modules report cleanup through console.log, and the
// capture contract reserves stdout for the start output alone.
console.log = (...parts: unknown[]) => console.error(...parts);

const action = ACTIONS[process.argv[2] ?? ""];

if (!action) {
  log("usage: parity-setup start|stop");
  process.exit(2);
}

try {
  await action();
} catch (error) {
  log(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
