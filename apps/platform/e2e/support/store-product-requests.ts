import { randomUUID } from "node:crypto";

import type { APIRequestContext } from "@playwright/test";
import type { ProductPricingRequest } from "~/bounded-contexts/sales/store/public/store-management";

import { answerOf, type ApiAnswer } from "./api-answers";
import {
  fileOf,
  japaneseMenuPdf,
  stretchingPhotoWebp,
} from "./sample-resources";

export type StoreProductFields = {
  slug: string;
  title: string;
  pricing: ProductPricingRequest;
};

export type StoreProductMetadata = {
  slug: string;
  idempotencyKey: string;
  title: string;
  creatorName: string;
  cardSummary: string;
  detailDescription: string;
  includedItems: string[];
  coverAlt: string;
  typeSlugs: string[];
  goalSlugs: string[];
  downloads: { field: string; customerFilename: string }[];
  pricing: ProductPricingRequest;
};

type PublishedProductAnswer = { publication: { productId: number } };

export const PRODUCTS_PATH = "/api/management/store/products";

export const DOWNLOAD_FIELD = "file0";

export const CREATOR_NAME = "Eli Lungu";

const PUBLISHED = 201;

export class StoreProductRequests {
  constructor(private readonly request: APIRequestContext) {}

  private metadataOf({
    slug,
    title,
    pricing,
  }: StoreProductFields): StoreProductMetadata {
    return {
      slug,
      idempotencyKey: randomUUID(),
      title,
      creatorName: CREATOR_NAME,
      cardSummary: `A week of guided sessions from ${title}.`,
      detailDescription: `${title} walks through one training week, session by session.`,
      includedItems: ["A printable training week"],
      coverAlt: `Cover of ${title}.`,
      typeSlugs: ["e-books"],
      goalSlugs: ["wellness"],
      downloads: [{ field: DOWNLOAD_FIELD, customerFilename: `${slug}.pdf` }],
      pricing,
    };
  }

  private async publicationPartsOf(
    metadata: StoreProductMetadata,
  ): Promise<FormData> {
    const parts = new FormData();

    parts.append("metadata", JSON.stringify(metadata));
    parts.append("cover", fileOf(await stretchingPhotoWebp()));
    parts.append(DOWNLOAD_FIELD, fileOf(japaneseMenuPdf()));

    return parts;
  }

  private requirePublished(answer: ApiAnswer, attempt: string): void {
    if (answer.status !== PUBLISHED) {
      throw new Error(
        `${attempt} answered ${answer.status}: ${JSON.stringify(answer.body).slice(0, 500)}`,
      );
    }
  }

  async publishMetadataAccepted(
    metadata: StoreProductMetadata,
  ): Promise<number> {
    const answer = await answerOf(
      await this.request.post(PRODUCTS_PATH, {
        multipart: await this.publicationPartsOf(metadata),
      }),
    );

    this.requirePublished(answer, `Publishing ${metadata.title}`);

    return (answer.body as PublishedProductAnswer).publication.productId;
  }

  async publishAccepted(fields: StoreProductFields): Promise<number> {
    return this.publishMetadataAccepted(this.metadataOf(fields));
  }

  async changePricingAccepted(
    productId: number,
    pricing: ProductPricingRequest,
  ): Promise<void> {
    const answer = await answerOf(
      await this.request.post(`${PRODUCTS_PATH}/${productId}/prices`, {
        data: { idempotencyKey: randomUUID(), pricing },
      }),
    );

    this.requirePublished(answer, `Repricing product ${productId}`);
  }
}
