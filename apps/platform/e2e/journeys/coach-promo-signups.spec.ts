import { insertPromoSignups } from "../support/promo-signup-records";
import { expectLayoutFits } from "../support/layout-fit";
import { expect, test } from "../support/fixtures";

const REDUCED_EMAIL = "ana.reduced@example.com";
const REGULAR_EMAIL = "bea.regular@example.com";
const UNCONFIRMED_EMAIL = "cora.unconfirmed@example.com";
const SIXTY_CHARACTER_EMAIL = `${"a".repeat(48)}@example.com`;

test(
  "the coach signs in from /sign-in during the waitlist, sees her portal link and the promo sign-ups",
  { tag: "@critical" },
  async ({
    accountPortal,
    coachPromoSignups,
    databasePool,
    page,
    provisionAccount,
    publicNav,
    testEmail,
  }) => {
    // arrange
    await provisionAccount("COACH");
    await page.goto("/?ff.WAITLIST_MODE=true");
    await insertPromoSignups(databasePool, [
      {
        email: REDUCED_EMAIL,
        signedUpAt: new Date("2026-12-01T10:00:00Z"),
        status: "reduced-price",
      },
      {
        email: REGULAR_EMAIL,
        signedUpAt: new Date("2026-12-05T10:00:00Z"),
        status: "regular-price",
      },
      {
        email: UNCONFIRMED_EMAIL,
        signedUpAt: new Date("2026-12-09T10:00:00Z"),
        status: "not-confirmed",
      },
    ]);

    // act
    await page.goto("/sign-in");
    await accountPortal.signInWithEmail(testEmail);
    await accountPortal.completeEmailOtp();

    // assert
    await expect(page).toHaveURL(/\/coach$/);

    // act
    await coachPromoSignups.openFromNavigation();

    // assert
    await coachPromoSignups.expectRows([
      UNCONFIRMED_EMAIL,
      REGULAR_EMAIL,
      REDUCED_EMAIL,
    ]);
    await coachPromoSignups.expectRowBadge(REDUCED_EMAIL, "Reduced price");
    await coachPromoSignups.expectRowBadge(REGULAR_EMAIL, "Regular price");
    await coachPromoSignups.expectRowBadge(UNCONFIRMED_EMAIL, "Not confirmed");

    // act
    await coachPromoSignups.chooseStatus("Not confirmed");

    // assert
    await coachPromoSignups.expectRows([UNCONFIRMED_EMAIL]);
    await coachPromoSignups.expectCount("1 sign-up");

    // act
    await page.goto("/");

    // assert
    await publicNav.expectPortalPillVisible("COACH");
    await publicNav.expectSignedIn();
  },
);

test(
  "phone layout fits",
  { tag: "@completeness" },
  async ({
    accountPortal,
    coachPromoSignups,
    databasePool,
    page,
    provisionAccount,
    testEmail,
  }) => {
    // arrange
    await provisionAccount("COACH");
    await insertPromoSignups(databasePool, [
      {
        email: SIXTY_CHARACTER_EMAIL,
        signedUpAt: new Date("2026-12-09T10:00:00Z"),
        status: "regular-price",
      },
    ]);
    await page.goto("/sign-in");
    await accountPortal.signInWithEmail(testEmail);
    await accountPortal.completeEmailOtp();
    await expect(page).toHaveURL(/\/coach$/);
    await page.setViewportSize({ width: 375, height: 812 });

    // act
    await coachPromoSignups.open();

    // assert
    await coachPromoSignups.expectRows([SIXTY_CHARACTER_EMAIL]);
    await coachPromoSignups.expectRowBadge(
      SIXTY_CHARACTER_EMAIL,
      "Regular price",
    );
    await expectLayoutFits(page, page.locator("tbody"));
  },
);
