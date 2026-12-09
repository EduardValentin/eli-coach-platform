import { randomUUID } from "node:crypto";

import { PaymentLink } from "~/bounded-contexts/sales/subscriptions/domain/payment-link";
import { createTokenGeneratorAdapter } from "~/shared/tokens/create-token-generator-adapter.server";
import type pg from "pg";

const INSERT_PAYMENT_LINK = `
  insert into app.payment_links (
    id, assessment_call_id, token_sha256, state, created_at, expires_at
  ) values ($1, $2, $3, $4, $5, $6)
`;
const DELETE_LINKS_OF_CALLS = `
  delete from app.payment_links
  where assessment_call_id in (
    select id from app.assessment_calls where visitor_email = any($1)
  )
`;

// The token comes from the generator and the row from PaymentLink.issued, the
// pair the coach's "send payment link" request uses, so a minted link resolves
// exactly as a sent one does and needs no mail capture.
export class PaymentLinkFixture {
  constructor(private readonly pool: pg.Pool) {}

  async issueFor(assessmentCallId: string): Promise<string> {
    const { rawToken, sha256 } = createTokenGeneratorAdapter().create();
    const link = PaymentLink.issued({
      id: randomUUID(),
      assessmentCallId,
      tokenSha256: sha256,
      at: new Date(),
    });

    await this.pool.query(INSERT_PAYMENT_LINK, [
      link.id,
      link.assessmentCallId,
      link.tokenSha256,
      link.state,
      link.createdAt,
      link.expiresAt,
    ]);

    return rawToken;
  }

  async removeOfCallsBooked(visitorEmails: readonly string[]): Promise<number> {
    const { rowCount } = await this.pool.query(DELETE_LINKS_OF_CALLS, [
      visitorEmails,
    ]);

    return rowCount ?? 0;
  }
}
