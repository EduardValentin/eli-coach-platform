export type ConfirmationLinkState = "valid" | "replaced" | "undelivered";

export type IssuedConfirmationLink = {
  createdAt: Date;
  state: ConfirmationLinkState;
};

type ConfirmationLinkProps = {
  id: string;
  entryId: number;
  tokenSha256: string;
  state: ConfirmationLinkState;
  createdAt: Date;
  expiresAt: Date;
};

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
export const CONFIRMATION_LINK_VALIDITY_DAYS = 30;
const CONFIRMATION_LINK_VALIDITY = CONFIRMATION_LINK_VALIDITY_DAYS * DAY;
const CONFIRMATION_EMAIL_COOLDOWN = 5 * MINUTE;
const CONFIRMATION_EMAIL_DAILY_WINDOW = DAY;
const CONFIRMATION_EMAILS_PER_DAILY_WINDOW = 5;
const COUNTED_STATES: readonly ConfirmationLinkState[] = ["valid", "replaced"];

export class ConfirmationLink {
  readonly id: string;
  readonly entryId: number;
  readonly tokenSha256: string;
  readonly state: ConfirmationLinkState;
  readonly createdAt: Date;
  readonly expiresAt: Date;

  private constructor(props: ConfirmationLinkProps) {
    this.id = props.id;
    this.entryId = props.entryId;
    this.tokenSha256 = props.tokenSha256;
    this.state = props.state;
    this.createdAt = props.createdAt;
    this.expiresAt = props.expiresAt;
  }

  static reconstitute(props: ConfirmationLinkProps): ConfirmationLink {
    return new ConfirmationLink(props);
  }

  static issued(input: {
    id: string;
    entryId: number;
    tokenSha256: string;
    at: Date;
  }): ConfirmationLink {
    return new ConfirmationLink({
      createdAt: input.at,
      entryId: input.entryId,
      expiresAt: new Date(input.at.getTime() + CONFIRMATION_LINK_VALIDITY),
      id: input.id,
      state: "valid",
      tokenSha256: input.tokenSha256,
    });
  }

  /**
   * A send that failed leaves its link undelivered, and an undelivered link
   * holds no place in either limit, so a visitor whose email never arrived can
   * ask again at once.
   */
  static allowsAnotherEmail(
    earlierLinks: readonly IssuedConfirmationLink[],
    now: Date,
  ): boolean {
    const sentInLastDay = earlierLinks.filter(
      (link) =>
        COUNTED_STATES.includes(link.state) &&
        now.getTime() - link.createdAt.getTime() <
          CONFIRMATION_EMAIL_DAILY_WINDOW,
    );
    const sentDuringCooldown = sentInLastDay.some(
      (link) =>
        now.getTime() - link.createdAt.getTime() < CONFIRMATION_EMAIL_COOLDOWN,
    );

    return (
      !sentDuringCooldown &&
      sentInLastDay.length < CONFIRMATION_EMAILS_PER_DAILY_WINDOW
    );
  }

  isUsable(now: Date): boolean {
    return this.state === "valid" && now < this.expiresAt;
  }
}
