import { describe, expect, it, vi } from "vitest";

import {
  createEmailAcceptance,
  type EmailSubaddressPolicy,
} from "~/shared/submission-checks/email-address";
import { ConfirmationLink } from "./confirmation-link";
import type { ConfirmationLinkLookupPort } from "./confirmation-link-lookup-port";
import type { ConfirmationLinksPort } from "./confirmation-links-port";
import { ConfirmWaitlistEntryUseCase } from "./confirm-waitlist-entry-use-case";
import { FoundConfirmationLink } from "./found-confirmation-link";
import { GetWaitlistUseCase } from "./get-waitlist-use-case";
import { JoinWaitlistUseCase } from "./join-waitlist-use-case";
import { ResolveConfirmationLinkUseCase } from "./resolve-confirmation-link-use-case";
import {
  Waitlist,
  type WaitlistAdSource,
  type WaitlistConsentVersions,
  type WaitlistOffer,
} from "./waitlist";
import type {
  WaitlistEmailDelivery,
  WaitlistEmailsPort,
} from "./waitlist-emails-port";
import type {
  WaitlistEntriesPort,
  WaitlistRegistration,
} from "./waitlist-entries-port";
import type { WaitlistModePort } from "./waitlist-mode-port";

const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} satisfies WaitlistOffer;
const consentVersions = {
  privacyPolicyVersion: "privacy-policy-test-v1",
  marketingConsentVersion: "marketing-consent-test-v1",
} satisfies WaitlistConsentVersions;
const NOW = new Date("2026-12-09T10:00:00.000Z");
const ENTRY_ID = 7;
const RAW_TOKEN = "raw-confirmation-token";
const TOKEN_SHA256 = "b".repeat(64);
const LINK_ID = "4b0b6f0e-2f7a-4a4b-9b39-4a3f0f1d5c11";
const issuedLink = ConfirmationLink.issued({
  at: NOW,
  entryId: ENTRY_ID,
  id: LINK_ID,
  tokenSha256: TOKEN_SHA256,
});
const READY = FoundConfirmationLink.reconstitute({
  entry: { status: "unconfirmed" },
  link: issuedLink,
});

function createWaitlistIncidents() {
  return {
    confirmationDeliveryFailed: vi.fn(),
    earlierLinksReplacementFailed: vi.fn(),
    outcomeDeliveryFailed: vi.fn(),
    promoSignupsReadFailed: vi.fn(),
    waitlistModeReadFailed: vi.fn(),
  };
}

const adSource: WaitlistAdSource = {
  utmSource: "instagram",
  utmMedium: "paid",
  utmCampaign: "launch",
  utmContent: null,
  utmTerm: null,
};

function enabledWaitlistMode(): WaitlistModePort {
  return { isEnabled: vi.fn().mockResolvedValue(true) };
}

function disabledWaitlistMode(): WaitlistModePort {
  return { isEnabled: vi.fn().mockResolvedValue(false) };
}

function createWaitlist(): Waitlist {
  return Waitlist.configure({ offer: activeOffer });
}

function registration(
  status: WaitlistRegistration["status"],
): WaitlistRegistration {
  return { entryId: ENTRY_ID, status };
}

function createWaitlistEntries(
  waitlistEntriesPort?: Partial<WaitlistEntriesPort>,
) {
  return {
    confirm: vi.fn().mockResolvedValue({ status: "not_found" }),
    countReducedPricingAllocations: vi.fn().mockResolvedValue(0),
    register: vi.fn().mockResolvedValue(registration("registered")),
    ...waitlistEntriesPort,
  } satisfies WaitlistEntriesPort;
}

function createConfirmationLinks(
  confirmationLinksPort?: Partial<ConfirmationLinksPort>,
) {
  return {
    findByTokenSha256: vi.fn().mockResolvedValue(null),
    issue: vi.fn().mockResolvedValue({ status: "issued", link: issuedLink }),
    markUndelivered: vi.fn().mockResolvedValue(undefined),
    replaceEarlierLinks: vi.fn().mockResolvedValue(undefined),
    ...confirmationLinksPort,
  } satisfies ConfirmationLinksPort;
}

function createConfirmationLinkLookup(found: FoundConfirmationLink | null) {
  return {
    findByTokenSha256: vi.fn().mockResolvedValue(found),
  } satisfies ConfirmationLinkLookupPort;
}

function createWaitlistEmails(
  delivery: () => Promise<WaitlistEmailDelivery> = async () => "sent",
) {
  return {
    sendConfirmation: vi.fn(delivery),
    sendOutcome: vi.fn(delivery),
  } satisfies WaitlistEmailsPort;
}

const clockPort = { now: () => NOW };
const tokenGeneratorPort = {
  create: () => ({ rawToken: RAW_TOKEN, sha256: TOKEN_SHA256 }),
};
const tokenHasherPort = { sha256: vi.fn(() => TOKEN_SHA256) };

function createJoinWaitlist(options: {
  confirmationLinksPort?: ConfirmationLinksPort;
  emailSubaddresses?: EmailSubaddressPolicy;
  incidents?: ReturnType<typeof createWaitlistIncidents>;
  waitlistEmailsPort?: WaitlistEmailsPort;
  waitlistEntriesPort?: WaitlistEntriesPort;
}): JoinWaitlistUseCase {
  return new JoinWaitlistUseCase({
    clockPort,
    confirmationLinkIdsPort: { generate: () => LINK_ID },
    confirmationLinkTokenGeneratorPort: tokenGeneratorPort,
    confirmationLinksPort:
      options.confirmationLinksPort ?? createConfirmationLinks(),
    consentVersionsPort: { current: () => consentVersions },
    emailAcceptancePort: createEmailAcceptance(
      options.emailSubaddresses ?? "allowed",
    ),
    waitlist: createWaitlist(),
    waitlistEmailsPort: options.waitlistEmailsPort ?? createWaitlistEmails(),
    waitlistEntriesPort: options.waitlistEntriesPort ?? createWaitlistEntries(),
    waitlistIncidentsPort: options.incidents ?? createWaitlistIncidents(),
  });
}

async function settleBackgroundDelivery(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("GetWaitlistUseCase", () => {
  it("returns the persisted mode independently of the places", async () => {
    // arrange
    const getWaitlistUseCase = new GetWaitlistUseCase({
      waitlistModePort: disabledWaitlistMode(),
      waitlistIncidentsPort: createWaitlistIncidents(),
      waitlist: createWaitlist(),
      waitlistEntriesPort: createWaitlistEntries({
        countReducedPricingAllocations: vi.fn().mockResolvedValue(0),
      }),
    });

    // act
    const waitlist = await getWaitlistUseCase.execute();

    // assert
    expect(waitlist).toEqual({
      enabled: false,
      offer: activeOffer,
      reducedPricingPlaces: { remaining: 10, total: 10 },
    });
  });

  it("uses safe waitlist mode without places when feature flags are unreachable", async () => {
    // arrange
    const getWaitlistUseCase = new GetWaitlistUseCase({
      waitlistModePort: {
        isEnabled: vi.fn().mockRejectedValue(new Error("database unavailable")),
      },
      waitlistIncidentsPort: createWaitlistIncidents(),
      waitlist: createWaitlist(),
      waitlistEntriesPort: createWaitlistEntries(),
    });

    // act
    const waitlist = await getWaitlistUseCase.execute();

    // assert
    expect(waitlist).toEqual({
      enabled: true,
      offer: activeOffer,
      reducedPricingPlaces: null,
    });
  });

  it("records a failed feature flag read", async () => {
    // arrange
    const incidents = createWaitlistIncidents();
    const getWaitlistUseCase = new GetWaitlistUseCase({
      waitlistModePort: {
        isEnabled: vi.fn().mockRejectedValue(new Error("database unavailable")),
      },
      waitlistIncidentsPort: incidents,
      waitlist: createWaitlist(),
      waitlistEntriesPort: createWaitlistEntries(),
    });

    // act
    await getWaitlistUseCase.execute();

    // assert
    expect(incidents.waitlistModeReadFailed).toHaveBeenCalledWith();
  });

  it("records nothing when the feature flags are read", async () => {
    // arrange
    const incidents = createWaitlistIncidents();
    const getWaitlistUseCase = new GetWaitlistUseCase({
      waitlistModePort: enabledWaitlistMode(),
      waitlistIncidentsPort: incidents,
      waitlist: createWaitlist(),
      waitlistEntriesPort: createWaitlistEntries(),
    });

    // act
    await getWaitlistUseCase.execute();

    // assert
    expect(incidents.waitlistModeReadFailed).not.toHaveBeenCalled();
  });

  it.each([
    [7, 3],
    [8, 2],
    [10, 0],
  ] as const)(
    "derives the places from one count of %i reduced allocations",
    async (count, remaining) => {
      // arrange
      const getWaitlistUseCase = new GetWaitlistUseCase({
        waitlistModePort: enabledWaitlistMode(),
        waitlistIncidentsPort: createWaitlistIncidents(),
        waitlist: createWaitlist(),
        waitlistEntriesPort: createWaitlistEntries({
          countReducedPricingAllocations: vi.fn().mockResolvedValue(count),
        }),
      });

      // act
      const waitlist = await getWaitlistUseCase.execute();

      // assert
      expect(waitlist).toEqual({
        enabled: true,
        offer: activeOffer,
        reducedPricingPlaces: { remaining, total: 10 },
      });
    },
  );

  it("counts the reduced allocations of the active campaign only", async () => {
    // arrange
    const waitlistEntriesPort = createWaitlistEntries();
    const getWaitlistUseCase = new GetWaitlistUseCase({
      waitlistModePort: enabledWaitlistMode(),
      waitlistIncidentsPort: createWaitlistIncidents(),
      waitlist: createWaitlist(),
      waitlistEntriesPort,
    });

    // act
    await getWaitlistUseCase.execute();

    // assert
    expect(
      waitlistEntriesPort.countReducedPricingAllocations,
    ).toHaveBeenCalledWith({
      campaignSlug: activeOffer.campaignSlug,
    });
  });

  it("returns no places when the count fails", async () => {
    // arrange
    const getWaitlistUseCase = new GetWaitlistUseCase({
      waitlistModePort: disabledWaitlistMode(),
      waitlistIncidentsPort: createWaitlistIncidents(),
      waitlist: createWaitlist(),
      waitlistEntriesPort: createWaitlistEntries({
        countReducedPricingAllocations: vi
          .fn()
          .mockRejectedValue(new Error("database unavailable")),
      }),
    });

    // act
    const waitlist = await getWaitlistUseCase.execute();

    // assert
    expect(waitlist).toEqual({
      enabled: false,
      offer: activeOffer,
      reducedPricingPlaces: null,
    });
  });
});

describe("JoinWaitlistUseCase", () => {
  it("normalizes the email before registering an unconfirmed signup", async () => {
    // arrange
    const waitlistEntriesPort = createWaitlistEntries();
    const joinWaitlistUseCase = createJoinWaitlist({ waitlistEntriesPort });

    // act
    const result = await joinWaitlistUseCase.execute({
      adSource,
      email: " ELI@Example.COM ",
    });

    // assert
    expect(result).toEqual({ status: "registered" });
    expect(waitlistEntriesPort.register).toHaveBeenCalledWith({
      adSource,
      consentVersions,
      normalizedEmail: "eli@example.com",
      offer: activeOffer,
    });
  });

  it("issues a link for the entry with the hash of a new token at the current instant", async () => {
    // arrange
    const confirmationLinksPort = createConfirmationLinks();
    const joinWaitlistUseCase = createJoinWaitlist({ confirmationLinksPort });

    // act
    await joinWaitlistUseCase.execute({ adSource, email: "eli@example.com" });

    // assert
    expect(confirmationLinksPort.issue).toHaveBeenCalledWith({
      at: NOW,
      entryId: ENTRY_ID,
      id: LINK_ID,
      tokenSha256: TOKEN_SHA256,
    });
  });

  it.each([
    [0, "offered"],
    [9, "offered"],
    [10, "not-offered"],
  ] as const)(
    "sends one confirmation email after %i reduced allocations, with reduced pricing %s",
    async (reducedAllocations, reducedPricing) => {
      // arrange
      const waitlistEmailsPort = createWaitlistEmails();
      const joinWaitlistUseCase = createJoinWaitlist({
        waitlistEmailsPort,
        waitlistEntriesPort: createWaitlistEntries({
          countReducedPricingAllocations: vi
            .fn()
            .mockResolvedValue(reducedAllocations),
        }),
      });

      // act
      await joinWaitlistUseCase.execute({ adSource, email: "eli@example.com" });
      await settleBackgroundDelivery();

      // assert
      expect(waitlistEmailsPort.sendConfirmation).toHaveBeenCalledTimes(1);
      expect(waitlistEmailsPort.sendConfirmation).toHaveBeenCalledWith({
        email: "eli@example.com",
        linkId: issuedLink.id,
        rawToken: RAW_TOKEN,
        reducedPricing,
      });
    },
  );

  it("returns before the confirmation email is sent", async () => {
    // arrange
    let finishSending: () => void = () => undefined;
    const waitlistEmailsPort = createWaitlistEmails(
      () =>
        new Promise<WaitlistEmailDelivery>((resolve) => {
          finishSending = () => resolve("sent");
        }),
    );
    const joinWaitlistUseCase = createJoinWaitlist({ waitlistEmailsPort });

    // act
    const result = await joinWaitlistUseCase.execute({
      adSource,
      email: "eli@example.com",
    });
    await settleBackgroundDelivery();

    // assert
    expect(result).toEqual({ status: "registered" });
    expect(waitlistEmailsPort.sendConfirmation).toHaveBeenCalledTimes(1);
    finishSending();
  });

  it("sends a fresh link to an unconfirmed email signing up again", async () => {
    // arrange
    const waitlistEmailsPort = createWaitlistEmails();
    const joinWaitlistUseCase = createJoinWaitlist({
      waitlistEmailsPort,
      waitlistEntriesPort: createWaitlistEntries({
        register: vi
          .fn()
          .mockResolvedValue(registration("already_unconfirmed")),
      }),
    });

    // act
    const result = await joinWaitlistUseCase.execute({
      adSource,
      email: "eli@example.com",
    });
    await settleBackgroundDelivery();

    // assert
    expect(result).toEqual({ status: "already_registered" });
    expect(waitlistEmailsPort.sendConfirmation).toHaveBeenCalledTimes(1);
  });

  it("sends nothing to an unconfirmed email whose new link the limits refuse", async () => {
    // arrange
    const waitlistEmailsPort = createWaitlistEmails();
    const joinWaitlistUseCase = createJoinWaitlist({
      confirmationLinksPort: createConfirmationLinks({
        issue: vi.fn().mockResolvedValue({ status: "limited" }),
      }),
      waitlistEmailsPort,
      waitlistEntriesPort: createWaitlistEntries({
        register: vi
          .fn()
          .mockResolvedValue(registration("already_unconfirmed")),
      }),
    });

    // act
    const result = await joinWaitlistUseCase.execute({
      adSource,
      email: "eli@example.com",
    });
    await settleBackgroundDelivery();

    // assert
    expect(result).toEqual({ status: "already_registered" });
    expect(waitlistEmailsPort.sendConfirmation).not.toHaveBeenCalled();
  });

  it("issues no link and sends nothing to a confirmed email", async () => {
    // arrange
    const confirmationLinksPort = createConfirmationLinks();
    const waitlistEmailsPort = createWaitlistEmails();
    const joinWaitlistUseCase = createJoinWaitlist({
      confirmationLinksPort,
      waitlistEmailsPort,
      waitlistEntriesPort: createWaitlistEntries({
        register: vi.fn().mockResolvedValue(registration("already_confirmed")),
      }),
    });

    // act
    const result = await joinWaitlistUseCase.execute({
      adSource,
      email: "eli@example.com",
    });
    await settleBackgroundDelivery();

    // assert
    expect(result).toEqual({ status: "already_registered" });
    expect(confirmationLinksPort.issue).not.toHaveBeenCalled();
    expect(waitlistEmailsPort.sendConfirmation).not.toHaveBeenCalled();
  });

  it("replaces the earlier links once the send answers sent, without an incident", async () => {
    // arrange
    const confirmationLinksPort = createConfirmationLinks();
    const incidents = createWaitlistIncidents();
    const joinWaitlistUseCase = createJoinWaitlist({
      confirmationLinksPort,
      incidents,
      waitlistEmailsPort: createWaitlistEmails(async () => "sent"),
    });

    // act
    await joinWaitlistUseCase.execute({ adSource, email: "eli@example.com" });
    await settleBackgroundDelivery();

    // assert
    expect(confirmationLinksPort.replaceEarlierLinks).toHaveBeenCalledWith(
      issuedLink,
    );
    expect(confirmationLinksPort.markUndelivered).not.toHaveBeenCalled();
    expect(incidents.confirmationDeliveryFailed).not.toHaveBeenCalled();
  });

  it("reports that the earlier links were not replaced, not a delivery failure, when the replacement throws after a delivered email", async () => {
    // arrange
    const confirmationLinksPort = createConfirmationLinks({
      replaceEarlierLinks: vi
        .fn()
        .mockRejectedValue(new Error("database down")),
    });
    const incidents = createWaitlistIncidents();
    const joinWaitlistUseCase = createJoinWaitlist({
      confirmationLinksPort,
      incidents,
      waitlistEmailsPort: createWaitlistEmails(async () => "sent"),
    });

    // act
    const result = await joinWaitlistUseCase.execute({
      adSource,
      email: "eli@example.com",
    });
    await settleBackgroundDelivery();

    // assert
    expect(result).toEqual({ status: "registered" });
    expect(incidents.earlierLinksReplacementFailed).toHaveBeenCalledTimes(1);
    expect(incidents.confirmationDeliveryFailed).not.toHaveBeenCalled();
    expect(confirmationLinksPort.markUndelivered).not.toHaveBeenCalled();
  });

  it("reports one delivery failure when marking the link undelivered throws", async () => {
    // arrange
    const incidents = createWaitlistIncidents();
    const joinWaitlistUseCase = createJoinWaitlist({
      confirmationLinksPort: createConfirmationLinks({
        markUndelivered: vi.fn().mockRejectedValue(new Error("database down")),
      }),
      incidents,
      waitlistEmailsPort: createWaitlistEmails(async () => "rejected"),
    });

    // act
    await joinWaitlistUseCase.execute({ adSource, email: "eli@example.com" });
    await settleBackgroundDelivery();

    // assert
    expect(incidents.confirmationDeliveryFailed).toHaveBeenCalledTimes(1);
    expect(incidents.earlierLinksReplacementFailed).not.toHaveBeenCalled();
  });

  it.each([
    ["a rejected send", async (): Promise<WaitlistEmailDelivery> => "rejected"],
    [
      "a thrown send",
      async (): Promise<WaitlistEmailDelivery> => {
        throw new Error("provider down");
      },
    ],
    [
      "an unacknowledged send",
      async (): Promise<WaitlistEmailDelivery> => "unacknowledged",
    ],
  ])(
    "marks only the new link undelivered and raises the incident after %s",
    async (_failure, delivery) => {
      // arrange
      const confirmationLinksPort = createConfirmationLinks();
      const incidents = createWaitlistIncidents();
      const joinWaitlistUseCase = createJoinWaitlist({
        confirmationLinksPort,
        incidents,
        waitlistEmailsPort: createWaitlistEmails(delivery),
      });

      // act
      const result = await joinWaitlistUseCase.execute({
        adSource,
        email: "eli@example.com",
      });
      await settleBackgroundDelivery();

      // assert
      expect(result).toEqual({ status: "registered" });
      expect(confirmationLinksPort.markUndelivered).toHaveBeenCalledWith(
        issuedLink,
      );
      expect(confirmationLinksPort.replaceEarlierLinks).not.toHaveBeenCalled();
      expect(incidents.confirmationDeliveryFailed).toHaveBeenCalledTimes(1);
    },
  );

  it("refuses a subaddressed email without registering or sending anything", async () => {
    // arrange
    const waitlistEmailsPort = createWaitlistEmails();
    const waitlistEntriesPort = createWaitlistEntries();
    const joinWaitlistUseCase = createJoinWaitlist({
      emailSubaddresses: "refused",
      waitlistEmailsPort,
      waitlistEntriesPort,
    });

    // act
    const result = await joinWaitlistUseCase.execute({
      adSource,
      email: "Eli+Launch@Example.com",
    });
    await settleBackgroundDelivery();

    // assert
    expect(result).toEqual({ status: "subaddress_refused" });
    expect(waitlistEntriesPort.register).not.toHaveBeenCalled();
    expect(waitlistEmailsPort.sendConfirmation).not.toHaveBeenCalled();
  });

  it("registers a main address where subaddresses are refused", async () => {
    // arrange
    const joinWaitlistUseCase = createJoinWaitlist({
      emailSubaddresses: "refused",
    });

    // act
    const result = await joinWaitlistUseCase.execute({
      adSource,
      email: "eli@example.com",
    });

    // assert
    expect(result).toEqual({ status: "registered" });
  });

  it("registers a subaddressed email as entered where subaddresses are allowed", async () => {
    // arrange
    const waitlistEntriesPort = createWaitlistEntries();
    const joinWaitlistUseCase = createJoinWaitlist({
      emailSubaddresses: "allowed",
      waitlistEntriesPort,
    });

    // act
    const result = await joinWaitlistUseCase.execute({
      adSource,
      email: "Eli+Launch@Example.com",
    });

    // assert
    expect(result).toEqual({ status: "registered" });
    expect(waitlistEntriesPort.register).toHaveBeenCalledWith(
      expect.objectContaining({ normalizedEmail: "eli+launch@example.com" }),
    );
  });
});

function createResolveConfirmationLink(
  found: FoundConfirmationLink | null,
  now: Date = NOW,
) {
  const confirmationLinkLookupPort = createConfirmationLinkLookup(found);

  return {
    confirmationLinkLookupPort,
    resolveConfirmationLinkUseCase: new ResolveConfirmationLinkUseCase({
      clockPort: { now: () => now },
      confirmationLinkLookupPort,
      confirmationLinkTokenHasherPort: tokenHasherPort,
    }),
  };
}

describe("ResolveConfirmationLinkUseCase", () => {
  it.each([
    ["ready", { status: "unconfirmed" }],
    ["reserved", { status: "confirmed", pricing: "reduced" }],
    ["regular", { status: "confirmed", pricing: "regular" }],
  ] as const)("answers %s for a usable link", async (state, entry) => {
    // arrange
    const { resolveConfirmationLinkUseCase } = createResolveConfirmationLink(
      FoundConfirmationLink.reconstitute({ entry, link: issuedLink }),
    );

    // act
    const resolution = await resolveConfirmationLinkUseCase.execute(RAW_TOKEN);

    // assert
    expect(resolution).toEqual({ state });
  });

  it("looks the link up by the hash of the raw token", async () => {
    // arrange
    const { confirmationLinkLookupPort, resolveConfirmationLinkUseCase } =
      createResolveConfirmationLink(null);

    // act
    await resolveConfirmationLinkUseCase.execute(RAW_TOKEN);

    // assert
    expect(tokenHasherPort.sha256).toHaveBeenCalledWith(RAW_TOKEN);
    expect(confirmationLinkLookupPort.findByTokenSha256).toHaveBeenCalledWith(
      TOKEN_SHA256,
    );
  });

  it("answers invalid for a token that matches no link", async () => {
    // arrange
    const { resolveConfirmationLinkUseCase } =
      createResolveConfirmationLink(null);

    // act
    const resolution = await resolveConfirmationLinkUseCase.execute("%%%");

    // assert
    expect(resolution).toEqual({ state: "invalid" });
  });

  it("answers invalid for a link past its 30 days, even when its entry is confirmed", async () => {
    // arrange
    const { resolveConfirmationLinkUseCase } = createResolveConfirmationLink(
      FoundConfirmationLink.reconstitute({
        entry: { status: "confirmed", pricing: "reduced" },
        link: issuedLink,
      }),
      issuedLink.expiresAt,
    );

    // act
    const resolution = await resolveConfirmationLinkUseCase.execute(RAW_TOKEN);

    // assert
    expect(resolution).toEqual({ state: "invalid" });
  });
});

function createConfirmWaitlistEntry(options: {
  confirmationLinkLookupPort?: ConfirmationLinkLookupPort;
  found: FoundConfirmationLink | null;
  incidents?: ReturnType<typeof createWaitlistIncidents>;
  now?: Date;
  waitlistEmailsPort?: WaitlistEmailsPort;
  waitlistEntriesPort?: WaitlistEntriesPort;
}) {
  return new ConfirmWaitlistEntryUseCase({
    clockPort: { now: () => options.now ?? NOW },
    confirmationLinkLookupPort:
      options.confirmationLinkLookupPort ??
      createConfirmationLinkLookup(options.found),
    confirmationLinkTokenHasherPort: tokenHasherPort,
    waitlist: createWaitlist(),
    waitlistEmailsPort: options.waitlistEmailsPort ?? createWaitlistEmails(),
    waitlistEntriesPort: options.waitlistEntriesPort ?? createWaitlistEntries(),
    waitlistIncidentsPort: options.incidents ?? createWaitlistIncidents(),
  });
}

describe("ConfirmWaitlistEntryUseCase", () => {
  it("looks the link up by the hash of the raw token", async () => {
    // arrange
    const confirmationLinkLookupPort = createConfirmationLinkLookup(null);
    const confirmWaitlistEntryUseCase = createConfirmWaitlistEntry({
      confirmationLinkLookupPort,
      found: null,
    });

    // act
    await confirmWaitlistEntryUseCase.execute(RAW_TOKEN);

    // assert
    expect(tokenHasherPort.sha256).toHaveBeenCalledWith(RAW_TOKEN);
    expect(confirmationLinkLookupPort.findByTokenSha256).toHaveBeenCalledWith(
      TOKEN_SHA256,
    );
  });

  it("confirms the entry of a ready link at the current instant", async () => {
    // arrange
    const waitlistEntriesPort = createWaitlistEntries();
    const confirmWaitlistEntryUseCase = createConfirmWaitlistEntry({
      found: READY,
      waitlistEntriesPort,
    });

    // act
    await confirmWaitlistEntryUseCase.execute(RAW_TOKEN);

    // assert
    expect(waitlistEntriesPort.confirm).toHaveBeenCalledWith({
      at: NOW,
      entryId: ENTRY_ID,
    });
  });

  it.each([
    ["reduced", "reserved"],
    ["regular", "regular"],
  ] as const)(
    "sends the %s outcome email once this call made the confirmation",
    async (pricing, state) => {
      // arrange
      const waitlistEmailsPort = createWaitlistEmails();
      const confirmWaitlistEntryUseCase = createConfirmWaitlistEntry({
        found: READY,
        waitlistEmailsPort,
        waitlistEntriesPort: createWaitlistEntries({
          confirm: vi.fn().mockResolvedValue({
            email: "eli@example.com",
            pricing,
            status: "confirmed",
          }),
        }),
      });

      // act
      const confirmation = await confirmWaitlistEntryUseCase.execute(RAW_TOKEN);
      await settleBackgroundDelivery();

      // assert
      expect(confirmation).toEqual({ state });
      expect(waitlistEmailsPort.sendOutcome).toHaveBeenCalledTimes(1);
      expect(waitlistEmailsPort.sendOutcome).toHaveBeenCalledWith({
        email: "eli@example.com",
        entryId: ENTRY_ID,
        offer: activeOffer,
        pricing,
      });
    },
  );

  it.each([
    ["reduced", "reserved"],
    ["regular", "regular"],
  ] as const)(
    "answers the earlier %s outcome without another email when another press confirmed first",
    async (pricing, state) => {
      // arrange
      const waitlistEmailsPort = createWaitlistEmails();
      const confirmWaitlistEntryUseCase = createConfirmWaitlistEntry({
        found: READY,
        waitlistEmailsPort,
        waitlistEntriesPort: createWaitlistEntries({
          confirm: vi
            .fn()
            .mockResolvedValue({ pricing, status: "already_confirmed" }),
        }),
      });

      // act
      const confirmation = await confirmWaitlistEntryUseCase.execute(RAW_TOKEN);
      await settleBackgroundDelivery();

      // assert
      expect(confirmation).toEqual({ state });
      expect(waitlistEmailsPort.sendOutcome).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["reduced", "reserved"],
    ["regular", "regular"],
  ] as const)(
    "answers the %s outcome of an already confirmed link without confirming again",
    async (pricing, state) => {
      // arrange
      const waitlistEmailsPort = createWaitlistEmails();
      const waitlistEntriesPort = createWaitlistEntries();
      const confirmWaitlistEntryUseCase = createConfirmWaitlistEntry({
        found: FoundConfirmationLink.reconstitute({
          entry: { status: "confirmed", pricing },
          link: issuedLink,
        }),
        waitlistEmailsPort,
        waitlistEntriesPort,
      });

      // act
      const confirmation = await confirmWaitlistEntryUseCase.execute(RAW_TOKEN);
      await settleBackgroundDelivery();

      // assert
      expect(confirmation).toEqual({ state });
      expect(waitlistEntriesPort.confirm).not.toHaveBeenCalled();
      expect(waitlistEmailsPort.sendOutcome).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["no link", null, NOW],
    ["an expired link", READY, issuedLink.expiresAt],
  ] as const)(
    "answers invalid without confirming for %s",
    async (_case, found, now) => {
      // arrange
      const waitlistEntriesPort = createWaitlistEntries();
      const confirmWaitlistEntryUseCase = createConfirmWaitlistEntry({
        found,
        now,
        waitlistEntriesPort,
      });

      // act
      const confirmation = await confirmWaitlistEntryUseCase.execute(RAW_TOKEN);

      // assert
      expect(confirmation).toEqual({ state: "invalid" });
      expect(waitlistEntriesPort.confirm).not.toHaveBeenCalled();
    },
  );

  it("answers invalid without an email when the entry no longer exists", async () => {
    // arrange
    const waitlistEmailsPort = createWaitlistEmails();
    const confirmWaitlistEntryUseCase = createConfirmWaitlistEntry({
      found: READY,
      waitlistEmailsPort,
      waitlistEntriesPort: createWaitlistEntries({
        confirm: vi.fn().mockResolvedValue({ status: "not_found" }),
      }),
    });

    // act
    const confirmation = await confirmWaitlistEntryUseCase.execute(RAW_TOKEN);
    await settleBackgroundDelivery();

    // assert
    expect(confirmation).toEqual({ state: "invalid" });
    expect(waitlistEmailsPort.sendOutcome).not.toHaveBeenCalled();
  });

  it("raises no incident when the outcome email is unacknowledged", async () => {
    // arrange
    const incidents = createWaitlistIncidents();
    const confirmWaitlistEntryUseCase = createConfirmWaitlistEntry({
      found: READY,
      incidents,
      waitlistEmailsPort: createWaitlistEmails(async () => "unacknowledged"),
      waitlistEntriesPort: createWaitlistEntries({
        confirm: vi.fn().mockResolvedValue({
          email: "eli@example.com",
          pricing: "reduced",
          status: "confirmed",
        }),
      }),
    });

    // act
    const confirmation = await confirmWaitlistEntryUseCase.execute(RAW_TOKEN);
    await settleBackgroundDelivery();

    // assert
    expect(confirmation).toEqual({ state: "reserved" });
    expect(incidents.outcomeDeliveryFailed).not.toHaveBeenCalled();
  });

  it.each([
    ["a rejected send", async (): Promise<WaitlistEmailDelivery> => "rejected"],
    [
      "a thrown send",
      async (): Promise<WaitlistEmailDelivery> => {
        throw new Error("provider down");
      },
    ],
  ])(
    "keeps the confirmation and raises the incident after %s of the outcome email",
    async (_failure, delivery) => {
      // arrange
      const incidents = createWaitlistIncidents();
      const confirmWaitlistEntryUseCase = createConfirmWaitlistEntry({
        found: READY,
        incidents,
        waitlistEmailsPort: createWaitlistEmails(delivery),
        waitlistEntriesPort: createWaitlistEntries({
          confirm: vi.fn().mockResolvedValue({
            email: "eli@example.com",
            pricing: "reduced",
            status: "confirmed",
          }),
        }),
      });

      // act
      const confirmation = await confirmWaitlistEntryUseCase.execute(RAW_TOKEN);
      await settleBackgroundDelivery();

      // assert
      expect(confirmation).toEqual({ state: "reserved" });
      expect(incidents.outcomeDeliveryFailed).toHaveBeenCalledTimes(1);
    },
  );
});
