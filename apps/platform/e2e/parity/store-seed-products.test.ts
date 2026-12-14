import { describe, expect, it } from "vitest";

import {
  publicationMetadataOf,
  type PrototypeProduct,
} from "./store-seed-products";

const fatLossPlan: PrototypeProduct = {
  id: "fat-loss-30",
  title: "30-Day Fat Loss Plan",
  description: "A comprehensive 4-week protocol.",
  longDescription: "This 30-day plan combines conditioning with rest.",
  priceEUR: 39,
  priceUSD: 45,
  categories: ["Workouts"],
  goals: ["Fat Loss"],
  includes: ["4-Week Workout Calendar", "Video Demonstrations"],
};

const hormoneEbook: PrototypeProduct = {
  id: "hormone-harmony-ebook",
  title: "Hormone Harmony E-Book",
  description: "Learn how to sync your workouts with your cycle.",
  longDescription: "A deep dive into understanding your menstrual cycle.",
  priceEUR: null,
  priceUSD: null,
  categories: ["E-Books"],
  goals: ["Hormonal Balance", "Wellness"],
  includes: ["Cycle Syncing Overview"],
};

const nutritionTipsPdf: PrototypeProduct = {
  id: "nutrition-tips-pdf",
  title: "Nutrition Tips PDF",
  description: "Simple habits for everyday eating.",
  longDescription: "A short guide to building steady eating habits.",
  priceEUR: null,
  priceUSD: null,
  categories: ["Nutrition Plans"],
  goals: ["Wellness", "Fat Loss"],
  includes: ["Habit Checklist"],
};

describe("publicationMetadataOf", () => {
  describe("visible fields", () => {
    it("carries the prototype product's card, detail and included copy", () => {
      // arrange
      const slug = "fat-loss-30-run1";

      // act
      const metadata = publicationMetadataOf(fatLossPlan, slug);

      // assert
      expect(metadata).toMatchObject({
        slug,
        title: "30-Day Fat Loss Plan",
        cardSummary: "A comprehensive 4-week protocol.",
        detailDescription: "This 30-day plan combines conditioning with rest.",
        includedItems: ["4-Week Workout Calendar", "Video Demonstrations"],
        coverAlt: "30-Day Fat Loss Plan",
      });
    });

    it("gives every publication its own idempotency key", () => {
      // arrange
      const slug = "fat-loss-30-run1";

      // act
      const first = publicationMetadataOf(fatLossPlan, slug);
      const second = publicationMetadataOf(fatLossPlan, slug);

      // assert
      expect(first.idempotencyKey).not.toBe(second.idempotencyKey);
    });
  });

  describe("pricing", () => {
    it("prices a paid product in whole cents of both currencies", () => {
      // arrange
      const product = fatLossPlan;

      // act
      const { pricing } = publicationMetadataOf(product, "fat-loss-30-run1");

      // assert
      expect(pricing).toEqual({ kind: "paid", eurCents: 3900, usdCents: 4500 });
    });

    it("publishes a product without a price as free", () => {
      // arrange
      const product = hormoneEbook;

      // act
      const { pricing } = publicationMetadataOf(product, "hormone-run1");

      // assert
      expect(pricing).toEqual({ kind: "free" });
    });
  });

  describe("taxonomy", () => {
    it.each([
      { categories: ["Workouts"], typeSlugs: ["workouts"] },
      { categories: ["Nutrition Plans"], typeSlugs: ["nutrition-plans"] },
      { categories: ["E-Books"], typeSlugs: ["e-books"] },
    ])(
      "maps the type $categories to $typeSlugs",
      ({ categories, typeSlugs }) => {
        // arrange
        const product = { ...fatLossPlan, categories };

        // act
        const metadata = publicationMetadataOf(product, "fat-loss-30-run1");

        // assert
        expect(metadata.typeSlugs).toEqual(typeSlugs);
      },
    );

    it.each([
      { goals: ["Muscle Building"], goalSlugs: ["muscle-building"] },
      { goals: ["Fat Loss"], goalSlugs: ["fat-loss"] },
      {
        goals: ["Hormonal Balance", "Wellness"],
        goalSlugs: ["hormonal-balance", "wellness"],
      },
    ])("maps the goals $goals to $goalSlugs", ({ goals, goalSlugs }) => {
      // arrange
      const product = { ...hormoneEbook, goals };

      // act
      const metadata = publicationMetadataOf(product, "hormone-run1");

      // assert
      expect(metadata.goalSlugs).toEqual(goalSlugs);
    });

    it("keeps a free nutrition plan's type and both goals in the prototype's order", () => {
      // arrange
      const product = nutritionTipsPdf;

      // act
      const metadata = publicationMetadataOf(product, "nutrition-tips-run1");

      // assert
      expect(metadata).toMatchObject({
        typeSlugs: ["nutrition-plans"],
        goalSlugs: ["wellness", "fat-loss"],
        pricing: { kind: "free" },
      });
    });

    it("refuses a label the Store taxonomy does not hold", () => {
      // arrange
      const product = { ...fatLossPlan, goals: ["Flexibility"] };

      // act
      const publish = () => publicationMetadataOf(product, "fat-loss-30-run1");

      // assert
      expect(publish).toThrow(/Flexibility/);
    });
  });
});
