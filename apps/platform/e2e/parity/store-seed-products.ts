import { randomUUID } from "node:crypto";

import {
  CREATOR_NAME,
  DOWNLOAD_FIELD,
} from "../support/store-product-requests";

export type PrototypeProduct = {
  id: string;
  title: string;
  description: string;
  longDescription: string;
  priceEUR: number | null;
  priceUSD: number | null;
  categories: string[];
  goals: string[];
  includes: string[];
};

const CENTS_PER_UNIT = 100;

const TYPE_SLUGS: ReadonlyMap<string, string> = new Map([
  ["Workouts", "workouts"],
  ["Nutrition Plans", "nutrition-plans"],
  ["E-Books", "e-books"],
]);

const GOAL_SLUGS: ReadonlyMap<string, string> = new Map([
  ["Muscle Building", "muscle-building"],
  ["Fat Loss", "fat-loss"],
  ["Wellness", "wellness"],
  ["Hormonal Balance", "hormonal-balance"],
]);

function slugsOf(
  labels: readonly string[],
  taxonomy: ReadonlyMap<string, string>,
): string[] {
  return labels.map((label) => {
    const slug = taxonomy.get(label);

    if (!slug) {
      throw new Error(`The Store taxonomy holds no "${label}".`);
    }

    return slug;
  });
}

function pricingOf({ priceEUR, priceUSD }: PrototypeProduct) {
  if (priceEUR === null || priceUSD === null) {
    return { kind: "free" as const };
  }

  return {
    kind: "paid" as const,
    eurCents: Math.round(priceEUR * CENTS_PER_UNIT),
    usdCents: Math.round(priceUSD * CENTS_PER_UNIT),
  };
}

export function publicationMetadataOf(product: PrototypeProduct, slug: string) {
  return {
    slug,
    idempotencyKey: randomUUID(),
    title: product.title,
    creatorName: CREATOR_NAME,
    cardSummary: product.description,
    detailDescription: product.longDescription,
    includedItems: product.includes,
    coverAlt: product.title,
    typeSlugs: slugsOf(product.categories, TYPE_SLUGS),
    goalSlugs: slugsOf(product.goals, GOAL_SLUGS),
    downloads: [
      { field: DOWNLOAD_FIELD, customerFilename: `${product.id}.pdf` },
    ],
    pricing: pricingOf(product),
  };
}
