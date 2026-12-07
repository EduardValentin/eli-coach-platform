import { expect, type Locator, type Page } from "@playwright/test";

import { escapedPattern } from "./locator-text";

export type PublishedPlanReading = {
  week: string;
  published: string | RegExp;
  ends: string | RegExp;
};

export class CoachProgramPage {
  constructor(private readonly page: Page) {}

  private get plan(): Locator {
    return this.page.getByRole("region", { name: "Plan", exact: true });
  }

  private get versions(): Locator {
    return this.page.getByRole("region", { name: "Versions", exact: true });
  }

  async expectOpenFor(clientId: string): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/coach/clients/${clientId}/program$`),
    );
    await expect(
      this.page.getByRole("heading", { name: "Program", exact: true }),
    ).toBeVisible();
  }

  async expectPublishedToast(version: number): Promise<void> {
    await expect(
      this.page.getByText(`Version ${version} published`, { exact: true }),
    ).toBeVisible();
  }

  async expectPublished({
    week,
    published,
    ends,
  }: PublishedPlanReading): Promise<void> {
    await expect(this.plan.getByText(week, { exact: true })).toBeVisible();
    await expect(this.plan.getByText(ends)).toBeVisible();
    await expect(
      this.page.getByText(textMatching("Version 1 · published ", published)),
    ).toBeVisible();
  }

  async expectVersionListed(version: number): Promise<void> {
    const listed = this.versions
      .getByRole("listitem")
      .filter({ hasText: `Version ${version}` });

    await expect(listed).toHaveCount(1);
    await expect(listed).toContainText("Published");
  }
}

function textMatching(prefix: string, day: string | RegExp): RegExp {
  const source = typeof day === "string" ? escapedPattern(day) : day.source;

  return new RegExp(`^${escapedPattern(prefix)}(?:${source})$`);
}
