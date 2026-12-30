import { describe, expect, test } from "vitest";

import { EVOA_FITNESS_PRIVACY_EMAIL } from "~/shared/brand";

import {
  PRIVACY_POLICY,
  PRIVACY_POLICY_VERSION,
  WAITLIST_MARKETING_CONSENT,
  WAITLIST_MARKETING_CONSENT_VERSION,
  type LegalDocument,
  type LegalDocumentSection,
  type LegalLink,
  type LegalText,
} from "./index";

const EXPECTED_SECTION_IDS = [
  "about-this-policy",
  "controller-and-contact",
  "personal-data-and-purposes",
  "accounts-and-authentication",
  "waitlist-and-marketing",
  "coaching-platform",
  "measurements-photos-and-shared-files",
  "cycle-and-health-data",
  "store-purchases-and-payments",
  "free-store-resources",
  "anonymous-cart",
  "abuse-prevention",
  "email-delivery",
  "visitor-analytics",
  "hosting-recipients-and-transfers",
  "retention",
  "security",
  "your-rights",
  "complaints",
  "policy-changes",
] as const;

function documentLinks(document: LegalDocument): LegalLink[] {
  return document.sections.flatMap((section) =>
    section.blocks.flatMap((block) => {
      const texts =
        block.kind === "paragraph"
          ? [block.content]
          : block.items.map((item) =>
              "term" in item ? item.description : item,
            );

      return texts
        .flat()
        .filter(
          (fragment): fragment is LegalLink => typeof fragment !== "string",
        );
    }),
  );
}

function readableText(text: LegalText): string {
  return text
    .map((fragment) =>
      typeof fragment === "string" ? fragment : fragment.label,
    )
    .join("");
}

function sectionText(sectionId: string): string {
  const sections: readonly LegalDocumentSection[] = PRIVACY_POLICY.sections;

  return sections
    .filter((section) => section.id === sectionId)
    .flatMap((section) => section.blocks)
    .flatMap((block) => {
      if (block.kind === "paragraph") {
        return [readableText(block.content)];
      }

      return block.items.map((item) =>
        "term" in item
          ? `${item.term}: ${readableText(item.description)}`
          : readableText(item),
      );
    })
    .join(" ");
}

function hasOnlyNonEmptyFragments(text: LegalText): boolean {
  return (
    text.length > 0 &&
    text.every((fragment) =>
      typeof fragment === "string"
        ? fragment.trim().length > 0
        : fragment.label.trim().length > 0,
    )
  );
}

describe("privacy policy content", () => {
  test("publishes the approved document identity and ordered section contract", () => {
    // arrange
    const expectedIdentity = {
      id: "privacy-policy",
      version: "2.6",
      effectiveDate: "2026-12-30",
    };

    // act
    const identity = {
      id: PRIVACY_POLICY.id,
      version: PRIVACY_POLICY.version,
      effectiveDate: PRIVACY_POLICY.effectiveDate,
    };
    const sectionIds = PRIVACY_POLICY.sections.map((section) => section.id);

    // assert
    expect(identity).toEqual(expectedIdentity);
    expect(PRIVACY_POLICY_VERSION).toBe("2.6");
    expect(PRIVACY_POLICY.effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(sectionIds).toEqual(EXPECTED_SECTION_IDS);
    expect(new Set(sectionIds).size).toBe(sectionIds.length);
    expect(sectionIds.every((id) => id.trim().length > 0)).toBe(true);
  });

  test("names the card details kept to show which card is on file, both among the data and where payments are described", () => {
    // arrange
    const sections: readonly LegalDocumentSection[] = PRIVACY_POLICY.sections;
    const cardOnFile =
      "To show you which card is on file, we keep the card brand, its last four digits and expiry date as Stripe reports them; the full card number never reaches us.";

    // act
    const storePurchases = sections
      .flatMap((section) => section.blocks)
      .flatMap((block) => (block.kind === "definition-list" ? block.items : []))
      .find((item) => item.term === "Store purchases");
    const paymentsText = sections
      .filter((section) => section.id === "store-purchases-and-payments")
      .flatMap((section) => section.blocks)
      .flatMap((block) => (block.kind === "paragraph" ? block.content : []))
      .filter((fragment) => typeof fragment === "string")
      .join(" ");

    // assert
    expect(storePurchases?.description.join(" ")).toContain(cardOnFile);
    expect(storePurchases?.description.join(" ")).not.toContain("never stored");
    expect(paymentsText).toContain(cardOnFile);
  });

  test("states its own version and effective date in its opening paragraph", () => {
    // arrange
    const sections: readonly LegalDocumentSection[] = PRIVACY_POLICY.sections;

    // act
    const opening = sections[0]?.blocks[0];
    const text = opening?.kind === "paragraph" ? opening.content.join("") : "";

    // assert
    expect(text).toContain(
      "It is Privacy Policy version 2.6, effective 30 December 2026.",
    );
  });

  test("names the check-in form's answers among what is collected from clients", () => {
    // arrange
    const checkInAnswers =
      "Coaching and training data: For clients: the onboarding profile (name, age, gender), unit preferences, calorie and macro targets, training goals, assigned plans, logged workouts (weights, repetitions, rest times, exercise swaps, personal records), the food swaps you make in your meal plan, check-in schedules, the answers in the check-in forms you send your coach (how you felt, your energy and sleep, the sessions you did, what went well and what was hard, how easy the nutrition guidance was to follow, and your comments), the answers you have entered in a check-in form and not yet sent, the photos or PDF of your log pages that you attach to a check-in form, with each file's name, type, size and the time you added it, and messages exchanged with the coach.";

    // act
    const storedData = sectionText("personal-data-and-purposes");

    // assert
    expect(storedData).toContain(checkInAnswers);
  });

  test("names pain or discomfort she reports, with where and when, as health data under the explicit consent of onboarding, visible only to her and her coach", () => {
    // arrange
    const collected =
      "Menstrual cycle and health data: Only with your explicit consent: cycle regularity, average cycle and period lengths, health conditions, common symptoms, food allergies and intolerances, period log entries with dates, flow intensity, symptoms, and optional notes, and any pain or discomfort you report in a check-in form, sent or not yet sent, with where and when you feel it.";
    const explained =
      "Pain or discomfort you report in a check-in form, sent or not yet sent, with where and when you feel it, is special-category data too. Evoa Fitness processes it only under the explicit consent collected during client onboarding, and it is visible only to you and your coach.";

    // act
    const storedData = sectionText("personal-data-and-purposes");
    const healthSection = sectionText("cycle-and-health-data");

    // assert
    expect(storedData).toContain(collected);
    expect(healthSection).toContain(explained);
  });

  test("puts food allergies and intolerances under the explicit consent of onboarding, used only for safe meals and food swaps", () => {
    // arrange
    const explained =
      "Food allergies and intolerances you give during onboarding are special-category data too. Evoa Fitness processes them only under the same explicit consent, and uses them only to plan meals and food swaps that are safe for you. They are visible only to you and your coach.";
    const sections: readonly LegalDocumentSection[] = PRIVACY_POLICY.sections;

    // act
    const secondBlock = sections.find(
      (section) => section.id === "cycle-and-health-data",
    )?.blocks[1];

    // assert
    expect(secondBlock).toEqual({ kind: "paragraph", content: [explained] });
  });

  test("says sharing cycle data is optional, without calling the allergy answer optional", () => {
    // arrange
    const optional =
      "Sharing your cycle data is optional. You receive the same level of personalized coaching without it, including when you do not currently have an active menstrual cycle.";

    // act
    const healthSection = sectionText("cycle-and-health-data");

    // assert
    expect(healthSection).toContain(optional);
    expect(healthSection).not.toContain("Sharing this data is optional");
  });

  test("names the log page files she attaches to a check-in form among the data it stores", () => {
    // arrange
    const attachments =
      "the photos or PDF of your log pages that you attach to a check-in form, with each file's name, type, size and the time you added it";

    // act
    const storedData = sectionText("personal-data-and-purposes");

    // assert
    expect(storedData).toContain(attachments);
  });

  test("says how her log page files are used, who sees them and where they are stored", () => {
    // arrange
    const use =
      "The photos or PDF of your log pages that you attach to a check-in form are processed so that your coach sees what you did, as part of the coaching service you purchased under Article 6(1)(b) GDPR. They are visible only to you and your coach. A photo is saved without the location your phone adds to it. Anything about your health that you wrote on a page is handled under the explicit consent you gave during onboarding.";

    // act
    const section = sectionText("measurements-photos-and-shared-files");

    // assert
    expect(section).toContain(use);
  });

  test("says when her unsent answers and log page files are deleted", () => {
    // arrange
    const deletion =
      "Answers you enter in a check-in form and do not send, and the files you add to it, are deleted 30 days after you last changed the form, and a file you remove before sending is deleted at once. Files you sent are kept with your check-in form and removed with the rest of your coaching data.";

    // act
    const retention = sectionText("retention");

    // assert
    expect(retention).toContain(deletion);
  });

  test("keeps version 2.6 and its effective date", () => {
    // arrange
    const expected = { version: "2.6", effectiveDate: "2026-12-30" };

    // act
    const actual = {
      version: PRIVACY_POLICY.version,
      effectiveDate: PRIVACY_POLICY.effectiveDate,
    };

    // assert
    expect(actual).toEqual(expected);
  });

  test("says the campaign tags of her link are kept with her first waitlist submission", () => {
    // arrange
    const collected =
      "any campaign tags in the link that brought you to the website (source, medium, campaign, content and term)";
    const explained =
      "If the link that brought you to the website carried campaign tags, Evoa Fitness records them with your first submission, to know which ad or post led to it, on the basis of legitimate interests under Article 6(1)(f) GDPR.";

    // act
    const storedData = sectionText("personal-data-and-purposes");
    const waitlist = sectionText("waitlist-and-marketing");

    // assert
    expect(storedData).toContain(collected);
    expect(waitlist).toContain(explained);
    expect(waitlist).toContain(
      "or change the existing pricing eligibility or campaign tags",
    );
  });

  test("describes the currency preference cookie beside the cart and limits the cart's server promise to the cart", () => {
    // arrange
    const expectedStatements = [
      "The cart's contents do not reach Evoa Fitness, Resend, or another server until the visitor submits a resource request or starts checkout.",
      "When a visitor switches the Store's currency between Romanian lei (RON), euros (EUR) and US dollars (USD), Evoa Fitness sets a currency preference cookie that holds only that choice. The browser sends it with each request so that prices are shown in the chosen currency, and it is used for nothing else.",
      "No currency cookie is set until the visitor switches currency. Until then the Store reads the browser's timezone, in the browser only, to show prices in Romanian lei, euros or US dollars; the timezone is not sent to Evoa Fitness and is not stored. The cookie is strictly necessary to provide the currency choice the visitor requested, so no consent is asked. It expires after one year, or earlier when the visitor clears browser cookies.",
    ];

    // act
    const section = sectionText("anonymous-cart");

    // assert
    for (const statement of expectedStatements) {
      expect(section).toContain(statement);
    }
    expect(section).not.toContain("No cart information reaches");
  });

  test("names body measurements, progress photos and coach-shared files among the data it stores", () => {
    // arrange
    const measurementsAndPhotos =
      "Body measurements and progress photos: For clients: height, weight, and waist, hip, thigh and arm measurements, each with the date you recorded it. Only with your explicit consent: progress photos (front, side and back views) that you attach to a measurement entry.";
    const sharedFiles =
      "Files shared by your coach: For clients: each file your coach adds to your record (a PDF, an image, or a Word or Excel document), with its title, description, tags, file name, type, size, the date it was added, and when you first opened it.";

    // act
    const storedData = sectionText("personal-data-and-purposes");

    // assert
    expect(storedData).toContain(measurementsAndPhotos);
    expect(storedData).toContain(sharedFiles);
  });

  test("says why measurements, photos and shared files are kept, that only the client and her coach see them, and how photo consent is given and withdrawn", () => {
    // arrange
    const expectedStatements = [
      "Your body measurements are processed to follow your progress and adapt your coaching, as part of the coaching service you purchased under Article 6(1)(b) GDPR. They are visible only to you and your coach.",
      "Progress photos are optional. Evoa Fitness stores them only with your explicit consent under Article 6(1)(a) GDPR, which you give in the app before you add your first photo, and uses them only so that you and your coach can follow your progress. They are visible only to you and your coach and are never used for marketing. You receive the same level of coaching without them.",
      `You can remove any progress photo yourself in the app at any time; it is deleted for you and your coach at once. You can also withdraw your consent by emailing ${EVOA_FITNESS_PRIVACY_EMAIL}. Withdrawal deletes your progress photos and does not affect processing that was lawful before withdrawal.`,
      "Your coach can share files with you, such as guides or plans prepared for you. They are stored so that you can read and download them in the app, as part of the coaching service under Article 6(1)(b) GDPR. Each file is visible only to you and your coach. When you first open a file, the platform records it so the file is no longer marked as new.",
    ];

    // act
    const section = sectionText("measurements-photos-and-shared-files");
    const protection = sectionText("security");

    // assert
    for (const statement of expectedStatements) {
      expect(section).toContain(statement);
    }
    expect(protection).toContain(
      "Coaching, cycle, and health data, including your measurements, progress photos, and shared files, is accessible only to you and your coach. Progress photos are encrypted where they are stored.",
    );
  });

  test("keeps measurements, photos and shared files with the host of the application and database, adding no provider", () => {
    // arrange
    const sameHost =
      "Measurements, progress photos, check-in form files, and shared files are stored on the same Hetzner infrastructure in Germany that hosts the application and database. No additional provider stores or processes them.";
    const hetzner =
      "Hetzner: The application, the PostgreSQL database, the files stored on the platform (progress photos, check-in form files and files shared by your coach), and the visitor analytics data are hosted on Hetzner infrastructure in Germany.";

    // act
    const section = sectionText("measurements-photos-and-shared-files");
    const hosting = sectionText("hosting-recipients-and-transfers");

    // assert
    expect(section).toContain(sameHost);
    expect(hosting).toContain(hetzner);
  });

  test("says how long measurements, photos and shared files are kept and how each goes", () => {
    // arrange
    const expectedRules = [
      "Body measurements are kept with your coaching data and removed with it: within 24 months after the coaching relationship ends, or earlier when your account data is erased.",
      "A progress photo is deleted when you remove it in the app, when you withdraw your consent, or when your account data is erased, and at the latest with the rest of your coaching data.",
      "A file shared by your coach is deleted when your coach removes it or when your account data is erased, and at the latest with the rest of your coaching data. After your coaching ends you can no longer open shared files in the app, and they stay on your coach's record of you until they are deleted.",
    ];

    // act
    const retention = sectionText("retention");

    // assert
    for (const rule of expectedRules) {
      expect(retention).toContain(rule);
    }
  });

  test("describes how visits to the public pages are measured, without cookies and on its own server in Germany", () => {
    // act
    const section = sectionText("visitor-analytics");

    // assert
    expect(section).toContain("Umami");
    expect(section).toContain("Germany");
    expect(section).toMatch(/no cookies/i);
    expect(section).toContain("24 months");
    expect(section).toContain(
      "legitimate interests under Article 6(1)(f) GDPR",
    );
  });

  test("says the address of the page a visitor came from is recorded without its query or fragment", () => {
    // act
    const section = sectionText("visitor-analytics");

    // assert
    expect(section).toContain(
      "the address of the page you came from, without its query or fragment",
    );
  });

  test("says which signals about use of the public pages are recorded, without what is typed into forms", () => {
    // arrange
    const signals = [
      "how long a page stays open in view",
      "which sections of the home page are reached and for how long",
      "when the waitlist form is started and sent",
      "when free Store resources are requested and which ones",
      "when a waitlist email address is confirmed",
      "These signals do not include what you type into a form.",
    ];

    // act
    const section = sectionText("visitor-analytics");

    // assert
    for (const signal of signals) {
      expect(section).toContain(signal);
    }
  });

  test("names understanding and improving the public website among its legitimate interests", () => {
    // act
    const purposes = sectionText("personal-data-and-purposes");

    // assert
    expect(purposes).toContain(
      "those interests are operating and protecting a secure, reliable service, and understanding and improving the public website, without overriding the visitor's rights and freedoms.",
    );
  });

  test("says how long visitor analytics records are kept", () => {
    // act
    const retention = sectionText("retention");

    // assert
    expect(retention).toContain(
      "Visitor analytics records are retained for 24 months and then deleted, except replays of visits, which are deleted after 30 days.",
    );
    expect(retention).toContain(
      "Your answer to the optional analytics notice stays in your browser for 6 months, unless you clear your browser storage earlier.",
    );
  });

  test("says visits are replayed only for a visitor who allows it, and what a replay holds", () => {
    // arrange
    const replay =
      "Only if you allow optional analytics in the notice, Umami also keeps a replay of your visit, and where you click and scroll, on the home, pricing, blog, privacy, terms and call booking pages and the Store catalog and product pages. A replay holds those pages as they were shown to you, with your clicks, scrolling and pointer movement. What you type is replaced by asterisks before it leaves your browser, and personal details shown on the booking and Store pages are masked. The client and coach areas are never included. If you decline or do not answer, none of this is collected.";

    // act
    const section = sectionText("visitor-analytics");

    // assert
    expect(section).toContain(replay);
  });

  test("rests replays on consent withdrawable from the footer and says how long they are kept", () => {
    // act
    const section = sectionText("visitor-analytics");

    // assert
    expect(section).toContain(
      'Replays and click and scroll positions are processed only with your consent under Article 6(1)(a) GDPR. You can withdraw it at any time through "Analytics preferences" in the footer, which does not affect processing that was lawful before withdrawal. Replays are deleted after 30 days, and click and scroll positions are kept for 24 months.',
    );
  });

  test("says the answer to the notice stays in the browser for 6 months and is not sent to Evoa Fitness", () => {
    // act
    const section = sectionText("visitor-analytics");

    // assert
    expect(section).toContain(
      "Your answer to the notice is kept in your browser's local storage for 6 months, so that you are not asked again. Keeping it is strictly necessary to remember your choice, and it is not sent to Evoa Fitness.",
    );
    expect(section).not.toContain("stores nothing in your browser");
  });

  test("offers the footer as a way to withdraw consent to optional analytics beside email", () => {
    // arrange
    const footerRoute =
      'You can also withdraw your consent to optional analytics through "Analytics preferences" in the footer.';

    // act
    const contact = sectionText("controller-and-contact");
    const rights = sectionText("your-rights");

    // assert
    expect(contact).toContain(footerRoute);
    expect(rights).toContain(footerRoute);
  });

  test("never uses the word recording, which visitors must not read", () => {
    // act
    const published = JSON.stringify(PRIVACY_POLICY);

    // assert
    expect(published).not.toMatch(/recording/i);
  });

  test("keeps every section and structured content item non-empty", () => {
    // arrange
    const sections: readonly LegalDocumentSection[] = PRIVACY_POLICY.sections;

    // act
    const emptySections = sections.filter(
      (section) =>
        section.heading.trim().length === 0 ||
        section.blocks.length === 0 ||
        section.blocks.some((block) => {
          if (block.kind === "paragraph") {
            return !hasOnlyNonEmptyFragments(block.content);
          }

          return (
            block.items.length === 0 ||
            block.items.some((item) =>
              "term" in item
                ? item.term.trim().length === 0 ||
                  !hasOnlyNonEmptyFragments(item.description)
                : !hasOnlyNonEmptyFragments(item),
            )
          );
        }),
    );
    const blockKinds = sections.flatMap((section) =>
      section.blocks.map((block) => block.kind),
    );

    // assert
    expect(emptySections).toEqual([]);
    expect(blockKinds).toEqual(
      expect.arrayContaining(["paragraph", "list", "definition-list"]),
    );
  });

  test("uses structured links with the expected targets and scopes", () => {
    // arrange
    const expectedLinks = [
      [`mailto:${EVOA_FITNESS_PRIVACY_EMAIL}`, "external"],
      ["https://eur-lex.europa.eu/eli/reg/2016/679/oj", "external"],
      ["https://clerk.com/legal/privacy", "external"],
      ["https://clerk.com/legal/dpa", "external"],
      ["https://stripe.com/privacy", "external"],
      ["https://stripe.com/legal/dpa", "external"],
      ["https://www.cloudflare.com/turnstile-privacy-policy/", "external"],
      ["https://www.cloudflare.com/cloudflare-customer-dpa/", "external"],
      ["https://resend.com/legal/dpa", "external"],
      ["https://resend.com/legal/subprocessors", "external"],
      [
        "https://www.dataprotection.ro/index.jsp?lang=en&page=Transmiterea_plangerilor_catre_ANSPDCP",
        "external",
      ],
      ["/privacy", "internal"],
    ];

    // act
    const links = documentLinks(PRIVACY_POLICY);
    const linkTargets = links.map(({ href, scope }) => [href, scope]);

    // assert
    for (const expectedLink of expectedLinks) {
      expect(linkTargets).toContainEqual(expectedLink);
    }
    for (const link of links) {
      expect(link.label.trim()).not.toHaveLength(0);
      if (link.scope === "external") {
        expect(new URL(link.href).protocol).toMatch(/^(https?:|mailto:)$/);
      } else {
        expect(link.href).toMatch(/^\//);
      }
    }
  });

  test("publishes a versioned, structurally complete waitlist consent notice", () => {
    // arrange
    const expectedVersion = "1.1";

    // act
    const noticeText = [
      WAITLIST_MARKETING_CONSENT.beforePrivacyPolicyLink,
      WAITLIST_MARKETING_CONSENT.privacyPolicyLinkLabel,
      WAITLIST_MARKETING_CONSENT.afterPrivacyPolicyLink,
    ].join("");

    // assert
    expect(WAITLIST_MARKETING_CONSENT_VERSION).toBe(expectedVersion);
    expect(noticeText).toBe(
      "By joining, you agree to the Evoa Privacy Policy.",
    );
  });
});
