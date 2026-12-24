import { describe, expect, it } from "vitest";

import { createFormReminderEmailContent } from "./form-reminder-email.server";

const FORM_URL = "https://evoa.fit/app/client/program/check-in-form";
const BODY =
  "A quick nudge: I haven't had your check-in form yet. It only takes a few minutes, and it shows me how your plan is working for you.";

function content() {
  return createFormReminderEmailContent({
    clientFirstName: "Ana",
    contactEmail: "contact@evoa.fit",
    currentYear: 2026,
    formUrl: FORM_URL,
  });
}

function escapeHtml(text: string): string {
  return text.replaceAll("'", "&#x27;");
}

describe("createFormReminderEmailContent", () => {
  it("says the approved words in html and text", () => {
    // act
    const { subject, html, text } = content();

    // assert
    expect(subject).toBe("Your check-in form is still due");
    expect(html).toContain("<title>Your check-in form is still due</title>");
    expect(html).toMatch(/<h1[^>]*>Your check-in form is still due<\/h1>/);
    expect(text).toContain("Your check-in form is still due");
    for (const line of ["Hi Ana,", BODY, "— Eli"]) {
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

  it("repeats nothing of the form-due email's body", () => {
    // act
    const { html, text } = content();

    // assert
    for (const formDueWords of [
      "time for your check-in form",
      "Tell me how your training, food and energy have been",
    ]) {
      expect(html).not.toContain(formDueWords);
      expect(text).not.toContain(formDueWords);
    }
  });
});
