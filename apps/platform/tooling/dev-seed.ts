import { randomUUID } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { createClerkClient } from "@clerk/backend";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "@playwright/test";
import {
  programBuilderPath,
  programPagePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import { AccountPortal } from "../e2e/support/account-portal";
import { insertAccount } from "../e2e/support/account-records";
import {
  clerkActivityOf,
  holdAppRequestsWhileClerkWritesCookies,
} from "../e2e/support/clerk-cookie-writes";
import { deleteRecordedClerkUsers } from "../e2e/support/clerk-users";
import { createE2eDatabasePool } from "../e2e/support/database";
import { requireEnv } from "../e2e/support/env";
import { ExerciseRequests } from "../e2e/support/exercise-requests";
import { ProgramRecords } from "../e2e/support/program-records";
import {
  ProgramRequests,
  PREFILLED_PROGRAM_SETUP,
} from "../e2e/support/program-requests";
import { ProgramSeed } from "../e2e/support/program-seed";
import { PublicNav } from "../e2e/support/public-nav";
import {
  SESSION_LIBRARY,
  WARM_UP_LIBRARY,
} from "../e2e/support/session-library";
import { provisionClient } from "../e2e/support/submitted-clients";
import { WallClock } from "../e2e/support/wall-clock";
import { seedOptions } from "./dev-seed-options";

const [directory, action, port, ...args] = process.argv.slice(2);
const registry = join(directory, "seed-users");
const coachFile = join(directory, "seed-coach");
const session = join(directory, "coach.json");
const baseURL = `http://localhost:${port}`;
const secretKey = requireEnv("CLERK_SECRET_KEY");
if (!secretKey.startsWith("sk_test_"))
  throw new Error("Use a Clerk test instance.");
const { users } = createClerkClient({ secretKey });

async function createUser() {
  const email = `local-${randomUUID()}+clerk_test@evoa.fit`;
  appendFileSync(registry, email + "\n");
  const user = await users.createUser({ emailAddress: [email] });
  return { email, id: user.id };
}

async function cleanup() {
  const emails = readFileSync(registry, "utf8").trim().split("\n");
  const results = await deleteRecordedClerkUsers(users, emails);
  if (
    results.some(
      (result) =>
        result.outcome !== "deleted" && result.outcome !== "not-found",
    )
  ) {
    throw new Error("Could not remove all local test users. Retry dev:down.");
  }
}

type Pool = ReturnType<typeof createE2eDatabasePool>;
async function coachEmail(pool: Pool) {
  if (existsSync(coachFile)) return readFileSync(coachFile, "utf8");
  const coach = await createUser();
  await insertAccount(pool, coach.id, "COACH");
  writeFileSync(coachFile, coach.email);
  return coach.email;
}

async function signIn(page: Page, email: string) {
  await setupClerkTestingToken({ page });
  const reportTimedOutHold = (message: string) => console.warn(message);
  await holdAppRequestsWhileClerkWritesCookies(page, {
    appUrl: baseURL,
    reportTimedOutHold,
  });
  await page.goto("/store");
  const portal = new AccountPortal(page, {
    activity: clerkActivityOf(page),
    reportTimedOutHold,
  });
  await new PublicNav(page).openSignIn();
  await portal.signInWithEmail(email);
  await portal.completeEmailOtp();
  await page.context().storageState({ path: session });
}

async function addClient(
  pool: Pool,
  page: Page,
  options: ReturnType<typeof seedOptions>,
) {
  if (!options.client) return;
  const user = await createUser();
  const active = options.client === "active";
  const { clientId } = await provisionClient(
    pool,
    options.client === "active" ? "approved" : options.client,
    {
      email: user.email,
      authSubjectId: user.id,
      scenarioTag: randomUUID().slice(0, 8),
      start: active ? "immediate" : "waiting",
      now: new Date(),
    },
  );
  console.log(
    `Client: ${user.email}  ${baseURL}/client\nCoach view: ${baseURL}/coach/clients/${clientId}`,
  );
  const requests = new ProgramRequests(page.request);
  if (options.program === "draft") {
    await requests.startAccepted(clientId, PREFILLED_PROGRAM_SETUP);
    console.log(baseURL + programBuilderPath(clientId));
  }
  if (options.program === "published") {
    const records = new ProgramRecords(pool);
    const library = [...SESSION_LIBRARY, ...WARM_UP_LIBRARY];
    const existing = await records.exerciseIdsByName(
      library.map((item) => item.name),
    );
    await new ExerciseRequests(page.request).createManyAccepted(
      library.filter((item) => !existing.has(item.name)),
    );
    await new ProgramSeed({
      records,
      requests,
      wallClock: new WallClock(),
    }).publishedFor(clientId);
    console.log(baseURL + programPagePath(clientId));
  }
}

async function seed() {
  const options = seedOptions(args);
  await clerkSetup();
  const browser = await chromium.launch();
  const pool = createE2eDatabasePool(requireEnv("DATABASE_NAME"));
  try {
    const page = await browser.newPage({ baseURL });
    const email = await coachEmail(pool);
    console.log(`Coach: ${email}  ${baseURL}/coach`);
    await signIn(page, email);
    console.log(`Playwright storage state: ${session}`);
    await addClient(pool, page, options);
  } finally {
    await browser.close();
    await pool.end();
  }
}

try {
  if (action === "cleanup") await cleanup();
  else await seed();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Local seed failed.");
  process.exitCode = 1;
}
