import { describe, expect, it } from "vitest";

import { createFormDueEmailContent } from "./form-due-email.server";

const FORM_URL = "https://evoa.fit/app/client/program/check-in-form";
const BODY =
  "It's time for your check-in form. Tell me how your training, food and energy have been, so I can see how your plan is working for you.";

function content() {
  return createFormDueEmailContent({
    clientFirstName: "Sofia",
    contactEmail: "contact@evoa.fit",
    currentYear: 2026,
    formUrl: FORM_URL,
  });
}

function escapeHtml(text: string): string {
  return text.replaceAll("'", "&#x27;");
}

describe("createFormDueEmailContent", () => {
  it("says the approved words in html and text", () => {
    // act
    const { subject, html, text } = content();

    // assert
    expect(subject).toBe("Your check-in form is due");
    expect(html).toContain("<title>Your check-in form is due</title>");
    expect(html).toMatch(/<h1[^>]*>Your check-in form is due<\/h1>/);
    expect(text).toContain("Your check-in form is due");
    for (const line of ["Hi Sofia,", BODY, "— Eli"]) {
      expect(html).toContain(`>${escapeHtml(line)}<`);
      expect(text.split("\n")).toContain(line);
    }
  });

  it("links Open your check-in form to her form in html and text", () => {
    // act
    const { html, text } = content();

    // assert
    expect(html).toMatch(
      new RegExp(`<a[^>]*href="${FORM_URL}"[^>]*>Open your check-in form</a>`),
    );
    expect(text).toContain(`Open your check-in form: ${FORM_URL}`);
  });
});
