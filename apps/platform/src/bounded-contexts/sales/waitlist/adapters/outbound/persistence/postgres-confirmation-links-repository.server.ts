import type { DatabaseClient } from "~/shared/database";
import { executorOf } from "~/shared/database/index.server";
import {
  ConfirmationLink,
  type ConfirmationLinkIssue,
  type ConfirmationLinksPort,
  FoundConfirmationLink,
  type WaitlistSignupPricing,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { and, eq, ne, sql } from "drizzle-orm";

import {
  waitlistConfirmationLinksTable,
  waitlistEntriesTable,
} from "./schema.server";

type ConfirmationLinkRow = typeof waitlistConfirmationLinksTable.$inferSelect;

export class PostgresConfirmationLinksRepository implements ConfirmationLinksPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async issue(options: {
    at: Date;
    entryId: number;
    id: string;
    tokenSha256: string;
  }): Promise<ConfirmationLinkIssue> {
    return this.executor.transaction(
      async (transaction) => {
        await transaction.execute(sql`
          select pg_advisory_xact_lock(
            hashtextextended(${`waitlist_confirmation_links:${options.entryId}`}, 0)
          )
        `);

        const earlierLinks = await transaction
          .select({
            createdAt: waitlistConfirmationLinksTable.createdAt,
            state: waitlistConfirmationLinksTable.state,
          })
          .from(waitlistConfirmationLinksTable)
          .where(eq(waitlistConfirmationLinksTable.entryId, options.entryId));

        if (!ConfirmationLink.allowsAnotherEmail(earlierLinks, options.at)) {
          return { status: "limited" };
        }

        const link = ConfirmationLink.issued({
          at: options.at,
          entryId: options.entryId,
          id: options.id,
          tokenSha256: options.tokenSha256,
        });

        await transaction.insert(waitlistConfirmationLinksTable).values({
          createdAt: link.createdAt,
          entryId: link.entryId,
          expiresAt: link.expiresAt,
          id: link.id,
          state: link.state,
          tokenSha256: link.tokenSha256,
        });

        return { status: "issued", link };
      },
      { isolationLevel: "read committed" },
    );
  }

  async replaceEarlierLinks(link: ConfirmationLink): Promise<void> {
    await this.executor
      .update(waitlistConfirmationLinksTable)
      .set({ state: "replaced" })
      .where(
        and(
          eq(waitlistConfirmationLinksTable.entryId, link.entryId),
          ne(waitlistConfirmationLinksTable.id, link.id),
          eq(waitlistConfirmationLinksTable.state, "valid"),
        ),
      );
  }

  async markUndelivered(link: ConfirmationLink): Promise<void> {
    await this.executor
      .update(waitlistConfirmationLinksTable)
      .set({ state: "undelivered" })
      .where(eq(waitlistConfirmationLinksTable.id, link.id));
  }

  async findByTokenSha256(
    tokenSha256: string,
  ): Promise<FoundConfirmationLink | null> {
    const [row] = await this.executor
      .select({
        confirmedAt: waitlistEntriesTable.confirmedAt,
        link: waitlistConfirmationLinksTable,
        pricing: waitlistEntriesTable.pricingEligibility,
      })
      .from(waitlistConfirmationLinksTable)
      .innerJoin(
        waitlistEntriesTable,
        eq(waitlistEntriesTable.id, waitlistConfirmationLinksTable.entryId),
      )
      .where(eq(waitlistConfirmationLinksTable.tokenSha256, tokenSha256))
      .limit(1);

    if (!row) {
      return null;
    }

    return FoundConfirmationLink.reconstitute({
      entry:
        row.confirmedAt === null
          ? { status: "unconfirmed" }
          : { status: "confirmed", pricing: this.pricingOf(row.pricing) },
      link: this.toConfirmationLink(row.link),
    });
  }

  private pricingOf(pricingEligibility: string): WaitlistSignupPricing {
    return pricingEligibility === "reduced" ? "reduced" : "regular";
  }

  private toConfirmationLink(row: ConfirmationLinkRow): ConfirmationLink {
    return ConfirmationLink.reconstitute({
      createdAt: row.createdAt,
      entryId: row.entryId,
      expiresAt: row.expiresAt,
      id: row.id,
      state: row.state,
      tokenSha256: row.tokenSha256,
    });
  }
}
