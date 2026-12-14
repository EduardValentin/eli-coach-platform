import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { createClerkClient, type ClerkClient } from "@clerk/backend";
import { chromium, request, type APIRequestContext } from "@playwright/test";
import type pg from "pg";

import { deleteAccount } from "../support/account-records";
import { answerOf } from "../support/api-answers";
import { createdEmailRegistry } from "../support/clerk-users";
import { createE2eDatabasePool } from "../support/database";
import { loadE2eEnvironment, requireEnv, requireRealEnv } from "../support/env";
import { cleanUpRun } from "../support/run-cleanup";
import {
  PRODUCTS_PATH,
  StoreProductRequests,
} from "../support/store-product-requests";
import { ParityFailure, ParityScript, type ParityRun } from "./parity-run";
import {
  PUBLISH_HAND_OFF,
  SETUP_HAND_OFF,
  type HandOff,
  type PublishedProduct,
} from "./store-hand-off";
import {
  publicationMetadataOf,
  type PrototypeProduct,
} from "./store-seed-products";

type SeedExtra = { slugs: string[]; paidProductsWereOn: boolean | null };
type SeedRun = ParityRun<SeedExtra>;

// The prototype's first plan and first free resource, which the Store rows
// compare against.
const SEEDED_PRODUCT_IDS = ["fat-loss-30", "hormone-harmony-ebook"];
const PROTOTYPE_STORE_MODULE = "src/app/context/StoreContext.tsx";

const SEED_FOLDER = "store-seed";
const RECORD_FILE = "run.json";

const script = new ParityScript({
  name: "store-seed",
  emailInfix: "store-seed",
  missingEnvSuffix: ".",
});

const RETIRED = 200;

const PAID_PRODUCTS_FLAG = "STORE_PAID_PRODUCTS";

const READ_FLAG = "select enabled from app.feature_flags where name = $1";

const WRITE_FLAG =
  "update app.feature_flags set enabled = $2, updated_at = now() where name = $1";

const UNRETIRED_PRODUCT_IDS = `
  select id from app.products
  where slug = any($1) and lifecycle_status <> 'archived'
`;

// A retired product keeps its slug, so every run publishes under its own.
function seededSlugOf(productId: string, runId: string): string {
  return `${productId}-${runId}`;
}

function recordFileIn(outDirectory: string): string {
  return resolve(outDirectory, SEED_FOLDER, RECORD_FILE);
}

function beginRun(outDirectory: string): SeedRun {
  const file = recordFileIn(outDirectory);

  if (existsSync(file)) {
    throw new ParityFailure(
      `${file} holds a seed that was not cleaned up; run clean-up with {"record":"${file}"} first.`,
    );
  }

  return script.createRun(file, (runId) => ({
    slugs: SEEDED_PRODUCT_IDS.map((id) => seededSlugOf(id, runId)),
    paidProductsWereOn: null,
  }));
}

function runFromPublishOutput(publishOutput: string): SeedRun {
  const { record } = JSON.parse(publishOutput) as { record?: string };

  if (!record) {
    throw new ParityFailure("The publish output names no record.");
  }

  return script.readRun<SeedExtra>(record);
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
        throw new ParityFailure(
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
function withoutSecret(error: unknown, secret: string): ParityFailure {
  const message = error instanceof Error ? error.message : String(error);

  return new ParityFailure(message.replaceAll(secret, "<store api key>"));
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
      throw new ParityFailure("Clerk issued the API key without its secret.");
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
  await new StoreProductRequests(management).publishMetadataAccepted(
    publicationMetadataOf(product, slug),
  );

  script.log(`published ${product.title} as ${slug}`);
}

async function retireProduct(
  management: APIRequestContext,
  productId: number,
): Promise<void> {
  const answer = await answerOf(
    await management.patch(`${PRODUCTS_PATH}/${productId}`),
  );

  if (answer.status !== RETIRED) {
    throw new ParityFailure(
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

// The paid rows keep their routes, so the run offers paid products and puts
// the flag back as it found it.
async function offerPaidProducts(run: SeedRun, pool: pg.Pool): Promise<void> {
  const { rows } = await pool.query<{ enabled: boolean }>(READ_FLAG, [
    PAID_PRODUCTS_FLAG,
  ]);
  const wasOn = rows[0]?.enabled ?? null;

  run.update({ paidProductsWereOn: wasOn });
  await pool.query(WRITE_FLAG, [PAID_PRODUCTS_FLAG, true]);
}

async function restorePaidProducts(run: SeedRun, pool: pg.Pool): Promise<void> {
  const { paidProductsWereOn } = run.record;

  if (typeof paidProductsWereOn === "boolean") {
    await pool.query(WRITE_FLAG, [PAID_PRODUCTS_FLAG, paidProductsWereOn]);
  }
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

  await restorePaidProducts(run, pool);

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

    script.log(`Products: retired ${productIds.length}`);
  }

  await cleanUpRun(clerk, runId, script.logPrefix);

  if (coachAuthSubjectId) {
    script.log(
      `Coach account rows: removed ${await deleteAccount(pool, coachAuthSubjectId)}`,
    );
  }

  if ((await unretiredProductIds(pool, slugs)).length > 0) {
    throw new ParityFailure(`run ${runId} left a product published.`);
  }

  if (createdEmailRegistry.read(runId).length > 0) {
    throw new ParityFailure(
      `run ${runId} left its Clerk user behind; its registry under e2e/.runtime is kept for the e2e cleanup sweep.`,
    );
  }

  run.removeFolder();
}

function seedContext(): { clerk: ClerkClient; pool: pg.Pool; realUrl: string } {
  loadE2eEnvironment();
  requireRealEnv("CLERK_SECRET_KEY");

  return {
    clerk: createClerkClient({ secretKey: requireEnv("CLERK_SECRET_KEY") }),
    pool: createE2eDatabasePool(requireEnv("DATABASE_NAME")),
    realUrl: script.requireEnv("PARITY_REAL_URL"),
  };
}

async function publishWith(handOff: HandOff): Promise<void> {
  const outDirectory = script.requireEnv("PARITY_OUT");
  const context = seedContext();
  const run = beginRun(outDirectory);

  try {
    await offerPaidProducts(run, context.pool);
    const products = await readPrototypeProducts(
      script.requireEnv("PARITY_PROTOTYPE_URL"),
    );
    const { authSubjectId: coachAuthSubjectId } = await run.provisionCoach(
      context.clerk,
      context.pool,
    );
    const published: PublishedProduct[] = [];
    await withManagementApi(
      context.clerk,
      { realUrl: context.realUrl, coachAuthSubjectId },
      async (management) => {
        for (const product of products) {
          const slug = seededSlugOf(product.id, run.record.runId);
          await publishProduct(management, { product, slug });
          published.push({ title: product.title, slug });
        }
      },
    );
    process.stdout.write(
      `${JSON.stringify(handOff.published(run, published))}\n`,
    );
  } catch (error) {
    script.log("publish failed; removing what it made");
    await tearDown(run, context).catch((cleanup: unknown) => {
      script.log(
        `cleanup failed: ${String(cleanup)}; retry with clean-up fed the line on stdout`,
      );
      process.stdout.write(`${JSON.stringify(handOff.cleanUpPending(run))}\n`);
    });
    throw error;
  } finally {
    await context.pool.end();
  }
}

async function cleanUpRunOf(run: SeedRun): Promise<void> {
  const context = seedContext();

  try {
    await tearDown(run, context);
  } finally {
    await context.pool.end();
  }
}

await script.run(
  {
    publish: () => publishWith(PUBLISH_HAND_OFF),
    "clean-up": () =>
      cleanUpRunOf(runFromPublishOutput(readFileSync(0, "utf8"))),
    start: () => publishWith(SETUP_HAND_OFF),
    stop: () =>
      cleanUpRunOf(
        script.readRun<SeedExtra>(
          recordFileIn(script.requireEnv("PARITY_OUT")),
        ),
      ),
  },
  "usage: store-seed publish|clean-up|start|stop",
);
