import type pg from "pg";

const PAID_THROUGH_OF_CLIENT = `
  select paid_through from app.coaching_subscriptions
  where client_id = $1
`;

export class SubscriptionRecords {
  constructor(private readonly pool: pg.Pool) {}

  async paidThroughOf(clientId: string): Promise<Date> {
    const result = await this.pool.query<{ paid_through: Date }>(
      PAID_THROUGH_OF_CLIENT,
      [clientId],
    );
    const row = result.rows[0];

    if (!row) {
      throw new Error(`Client ${clientId} has no coaching subscription.`);
    }

    return row.paid_through;
  }
}
