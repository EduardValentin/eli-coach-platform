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
import { chromium, request, type APIRequestContext } from "@playwright/test";
import type pg from "pg";

import { answerOf } from "../support/api-answers";
import {
  createdEmailRegistry,
  recordCreatedEmail,
} from "../support/clerk-users";
import { createE2eDatabasePool } from "../support/database";
import { loadE2eEnvironment, requireEnv, requireRealEnv } from "../support/env";
import { cleanUpRun } from "../support/run-cleanup";
import { resolveRunId, runEmailPrefix } from "../support/run-id";
import {
  fileOf,
  japaneseMenuPdf,
  stretchingPhotoWebp,
} from "../support/sample-resources";
import {
  DOWNLOAD_FIELD,
  publicationMetadataOf,
  type PrototypeProduct,
} from "./store-seed-products";

type SeedRecord = {
  runId: string;
  slugs: string[];
  coachAuthSubjectId: string | null;
};

type PublishedProduct = { title: string; slug: string };

// The prototype's first plan and first free resource, which the Store rows
// compare against.
const SEEDED_PRODUCT_IDS = ["fat-loss-30", "hormone-harmony-ebook"];
const PROTOTYPE_STORE_MODULE = "src/app/context/StoreContext.tsx";

const SEED_FOLDER = "store-seed";
const RECORD_FILE = "run.json";
const LOG_PREFIX = "[store-seed]";

const PRODUCTS_PATH = "/api/management/store/products";
const PUBLISHED = 201;
const RETIRED = 200;

const INSERT_ACCOUNT =
  "INSERT INTO app.accounts (id, auth_subject_id, role) VALUES (gen_random_uuid(), $1, $2)";
const DELETE_ACCOUNT = "delete from app.accounts where auth_subject_id = $1";
const UNRETIRED_PRODUCT_IDS = `
  select id from app.products
  where slug = any($1) and lifecycle_status <> 'archived'
`;

class SeedFailure extends Error {}

// A retired product keeps its slug, so every run publishes under its own.
function seededSlugOf(productId: string, runId: string): string {
  return `${productId}-${runId}`;
}

function log(message: string): void {
  process.stderr.write(`${LOG_PREFIX} ${message}\n`);
}

function requireSeedEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new SeedFailure(`${name} is not set.`);
  }

  return value;
}

class SeedRun {
  private constructor(
    readonly file: string,
    readonly record: SeedRecord,
  ) {}

  static begin(outDirectory: string): SeedRun {
    const folder = resolve(outDirectory, SEED_FOLDER);
    const file = resolve(folder, RECORD_FILE);

    if (existsSync(file)) {
      throw new SeedFailure(
        `${file} holds a seed that was not cleaned up; run clean-up with {"record":"${file}"} first.`,
      );
    }

    mkdirSync(folder, { recursive: true });
    const runId = resolveRunId();
    const run = new SeedRun(file, {
      runId,
      slugs: SEEDED_PRODUCT_IDS.map((id) => seededSlugOf(id, runId)),
      coachAuthSubjectId: null,
    });
    run.save();

    return run;
  }

  static fromPublishOutput(publishOutput: string): SeedRun {
    const { record } = JSON.parse(publishOutput) as { record?: string };

    if (!record) {
      throw new SeedFailure("The publish output names no record.");
    }

    return new SeedRun(
      record,
      JSON.parse(readFileSync(record, "utf8")) as SeedRecord,
    );
  }

  get handOff(): string {
    return JSON.stringify({ record: this.file });
  }

  slugOf(productId: string): string {
    return seededSlugOf(productId, this.record.runId);
  }

  mintEmail(): string {
    const email = `${runEmailPrefix(this.record.runId)}store-seed-${randomUUID().slice(0, 8)}+clerk_test@evoa.fit`;
    recordCreatedEmail(email, this.record.runId);

    return email;
  }

  recordCoach(authSubjectId: string): void {
    this.record.coachAuthSubjectId = authSubjectId;
    this.save();
  }

  finish(): void {
    rmSync(dirname(this.file), { recursive: true, force: true });
  }

  private save(): void {
    writeFileSync(this.file, `${JSON.stringify(this.record, null, 2)}\n`);
  }
}

async function readPrototypeProducts(
  prototypeUrl: string,
): Promise<PrototypeProduct[]> {
  const browser = await chromium.launch();

  try {
    const page = await browser.newPage();
    await page.goto(prototypeUrl);
    const moduleUrl = new URL(PROTOTYPE_STORE_MODULE, page.url()).href;
    const found = await page.evaluate(
      async ({ url, ids }) => {
        const store = await import(url);

        return ids.map(
          (id) =>
            (store.STORE_PRODUCTS as { id: string }[]).find(
              (product) => product.id === id,
            ) ?? null,
        );
      },
      { url: moduleUrl, ids: SEEDED_PRODUCT_IDS },
    );

    return found.map((product, index) => {
      if (!product) {
        throw new SeedFailure(
          `The prototype's store holds no ${SEEDED_PRODUCT_IDS[index]}.`,
        );
      }

      return product as PrototypeProduct;
    });
  } finally {
    await browser.close();
  }
}

// Playwright's call log in a request error repeats the request headers.
function withoutSecret(error: unknown, secret: string): SeedFailure {
  const message = error instanceof Error ? error.message : String(error);

  return new SeedFailure(message.replaceAll(secret, "<store api key>"));
}

// The key lives only for one action, so no secret outlasts the process.
async function withManagementApi<Result>(
  clerk: ClerkClient,
  {
    realUrl,
    coachAuthSubjectId,
  }: { realUrl: string; coachAuthSubjectId: string },
  work: (management: APIRequestContext) => Promise<Result>,
): Promise<Result> {
  const apiKey = await clerk.apiKeys.create({
    name: "parity store seed",
    subject: coachAuthSubjectId,
  });

  const { secret } = apiKey;

  try {
    if (!secret) {
      throw new SeedFailure("Clerk issued the API key without its secret.");
    }

    const management = await request.newContext({
      baseURL: realUrl,
      extraHTTPHeaders: { Authorization: `Bearer ${secret}` },
    });

    try {
      return await work(management);
    } catch (error) {
      throw withoutSecret(error, secret);
    } finally {
      await management.dispose();
    }
  } finally {
    await clerk.apiKeys.delete(apiKey.id);
  }
}

async function publishProduct(
  management: APIRequestContext,
  { product, slug }: { product: PrototypeProduct; slug: string },
): Promise<void> {
  const parts = new FormData();
  parts.append(
    "metadata",
    JSON.stringify(publicationMetadataOf(product, slug)),
  );
  parts.append("cover", fileOf(await stretchingPhotoWebp()));
  parts.append(DOWNLOAD_FIELD, fileOf(japaneseMenuPdf()));
  const answer = await answerOf(
    await management.post(PRODUCTS_PATH, { multipart: parts }),
  );

  if (answer.status !== PUBLISHED) {
    throw new SeedFailure(
      `Publishing ${product.title} answered ${answer.status}: ${JSON.stringify(answer.body).slice(0, 500)}`,
    );
  }

  log(`published ${product.title} as ${slug}`);
}

async function retireProduct(
  management: APIRequestContext,
  productId: number,
): Promise<void> {
  const answer = await answerOf(
    await management.patch(`${PRODUCTS_PATH}/${productId}`),
  );

  if (answer.status !== RETIRED) {
    throw new SeedFailure(
      `Retiring product ${productId} answered ${answer.status}: ${JSON.stringify(answer.body).slice(0, 500)}`,
    );
  }
}

async function unretiredProductIds(
  pool: pg.Pool,
  slugs: readonly string[],
): Promise<number[]> {
  const { rows } = await pool.query<{ id: number }>(UNRETIRED_PRODUCT_IDS, [
    slugs,
  ]);

  return rows.map(({ id }) => id);
}

async function provisionCoach(
  run: SeedRun,
  { clerk, pool }: { clerk: ClerkClient; pool: pg.Pool },
): Promise<string> {
  const coach = await clerk.users.createUser({
    emailAddress: [run.mintEmail()],
  });

  run.recordCoach(coach.id);
  await pool.query(INSERT_ACCOUNT, [coach.id, "COACH"]);

  return coach.id;
}

async function tearDown(
  run: SeedRun,
  {
    clerk,
    pool,
    realUrl,
  }: { clerk: ClerkClient; pool: pg.Pool; realUrl: string },
): Promise<void> {
  const { runId, slugs, coachAuthSubjectId } = run.record;

  if (coachAuthSubjectId) {
    const productIds = await unretiredProductIds(pool, slugs);

    if (productIds.length > 0) {
      await withManagementApi(
        clerk,
        { realUrl, coachAuthSubjectId },
        async (management) => {
          for (const productId of productIds) {
            await retireProduct(management, productId);
          }
        },
      );
    }

    log(`Products: retired ${productIds.length}`);
  }

  await cleanUpRun(clerk, runId, LOG_PREFIX);

  if (coachAuthSubjectId) {
    const { rowCount } = await pool.query(DELETE_ACCOUNT, [coachAuthSubjectId]);
    log(`Coach account rows: removed ${rowCount ?? 0}`);
  }

  if ((await unretiredProductIds(pool, slugs)).length > 0) {
    throw new SeedFailure(`run ${runId} left a product published.`);
  }

  if (createdEmailRegistry.read(runId).length > 0) {
    throw new SeedFailure(
      `run ${runId} left its Clerk user behind; its registry under e2e/.runtime is kept for the e2e cleanup sweep.`,
    );
  }

  run.finish();
}

function seedContext(): { clerk: ClerkClient; pool: pg.Pool; realUrl: string } {
  loadE2eEnvironment();
  requireRealEnv("CLERK_SECRET_KEY");

  return {
    clerk: createClerkClient({ secretKey: requireEnv("CLERK_SECRET_KEY") }),
    pool: createE2eDatabasePool(requireEnv("DATABASE_NAME")),
    realUrl: requireSeedEnv("PARITY_REAL_URL"),
  };
}

async function publish(): Promise<void> {
  const outDirectory = requireSeedEnv("PARITY_OUT");
  const context = seedContext();
  const run = SeedRun.begin(outDirectory);

  try {
    const products = await readPrototypeProducts(
      requireSeedEnv("PARITY_PROTOTYPE_URL"),
    );
    const coachAuthSubjectId = await provisionCoach(run, context);
    const published: PublishedProduct[] = [];
    await withManagementApi(
      context.clerk,
      { realUrl: context.realUrl, coachAuthSubjectId },
      async (management) => {
        for (const product of products) {
          const slug = run.slugOf(product.id);
          await publishProduct(management, { product, slug });
          published.push({ title: product.title, slug });
        }
      },
    );
    process.stdout.write(
      `${JSON.stringify({ record: run.file, products: published })}\n`,
    );
  } catch (error) {
    log("publish failed; removing what it made");
    await tearDown(run, context).catch((cleanup: unknown) => {
      log(
        `cleanup failed: ${String(cleanup)}; retry with clean-up fed the line on stdout`,
      );
      process.stdout.write(`${run.handOff}\n`);
    });
    throw error;
  } finally {
    await context.pool.end();
  }
}

async function cleanUp(): Promise<void> {
  const run = SeedRun.fromPublishOutput(readFileSync(0, "utf8"));
  const context = seedContext();

  try {
    await tearDown(run, context);
  } finally {
    await context.pool.end();
  }
}

const ACTIONS: Record<string, () => Promise<void>> = {
  publish,
  "clean-up": cleanUp,
};

// The e2e support modules report cleanup through console.log, and stdout is
// reserved for the line clean-up reads.
console.log = (...parts: unknown[]) => console.error(...parts);

const action = ACTIONS[process.argv[2] ?? ""];

if (!action) {
  log("usage: store-seed publish|clean-up");
  process.exit(2);
}

try {
  await action();
} catch (error) {
  log(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
