import { randomUUID } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { createClerkClient } from "@clerk/backend";
import {
  clerk,
  clerkSetup,
  setupClerkTestingToken,
} from "@clerk/testing/playwright";
import { chromium, type Browser, type Page } from "@playwright/test";
import {
  programBuilderPath,
  programPagePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import { insertAccount } from "../e2e/support/account-records";
import { holdAppRequestsWhileClerkWritesCookies } from "../e2e/support/clerk-cookie-writes";
import { deleteRecordedClerkUsers } from "../e2e/support/clerk-users";
import { createE2eDatabasePool } from "../e2e/support/database";
import { requireEnv } from "../e2e/support/env";
import { ExerciseRequests } from "../e2e/support/exercise-requests";
import { FoodRequests } from "../e2e/support/food-requests";
import { ProgramRecords } from "../e2e/support/program-records";
import {
  ProgramRequests,
  PREFILLED_PROGRAM_SETUP,
} from "../e2e/support/program-requests";
import { ProgramSeed } from "../e2e/support/program-seed";
import { RecipeRequests } from "../e2e/support/recipe-requests";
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
const baseURL = `http://localhost:${port}`;
const secretKey = requireEnv("CLERK_SECRET_KEY");
if (!secretKey.startsWith("sk_test_"))
  throw new Error("Use a Clerk test instance.");
const { users } = createClerkClient({ secretKey });

async function createUser() {
  const email = `local-${randomUUID()}+clerk_test@example.com`;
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

async function signIn(browser: Browser, email: string, clientId?: string) {
  const role = clientId ? "client" : "coach";
  const session = join(
    directory,
    clientId ? `client-${clientId}.json` : "coach.json",
  );
  const page = await browser.newPage({ baseURL });
  await setupClerkTestingToken({ page });
  const reportTimedOutHold = (message: string) => console.warn(message);
  await holdAppRequestsWhileClerkWritesCookies(page, {
    appUrl: baseURL,
    reportTimedOutHold,
  });
  await page.goto("/store");
  await clerk.signIn({ page, emailAddress: email });
  const response = await page.goto("/" + role);
  if (!response?.ok() || !page.url().startsWith(baseURL + "/" + role))
    throw new Error(
      `${role} sign-in failed. If the local database was replaced, run pnpm dev:down for this environment and start it again.`,
    );
  await page.context().storageState({ path: session });
  console.log(`Playwright ${role} storage state: ${session}`);
  return page;
}

async function addClient(
  pool: Pool,
  page: Page,
  options: ReturnType<typeof seedOptions>,
) {
  if (!options.client) return;
  const user = await createUser();
  await insertAccount(pool, user.id, "CLIENT");
  const { clientId } = await provisionClient(
    pool,
    options.client === "active" ? "approved" : options.client,
    {
      email: user.email,
      authSubjectId: user.id,
      scenarioTag: randomUUID().slice(0, 8),
      start: options.client === "active" ? "immediate" : "waiting",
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
      foodRequests: new FoodRequests(page.request),
      recipeRequests: new RecipeRequests(page.request),
      wallClock: new WallClock(),
    }).publishedWithNutritionFor(clientId);
    console.log(baseURL + programPagePath(clientId));
  }
  return { email: user.email, clientId };
}

async function seed() {
  const options = seedOptions(args);
  await clerkSetup();
  const browser = await chromium.launch();
  const pool = createE2eDatabasePool(requireEnv("DATABASE_NAME"));
  try {
    const email = await coachEmail(pool);
    console.log(`Coach: ${email}  ${baseURL}/coach`);
    const coach = await signIn(browser, email);
    const client = await addClient(pool, coach, options);
    if (client) await signIn(browser, client.email, client.clientId);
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
