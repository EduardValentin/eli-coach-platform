import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  FormSentEmail,
  formSentSubject,
  formSentText,
  type FormSentEmailProps,
} from "./form-sent-email.server";

const WHEN = "Thursday, 24 December 2026";
const FORM_URL =
  "https://evoa.fit/coach/clients/7c9e6679-7425-40de-944b-e07fc1f90ae7/check-in-forms/0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01";
const FOOTER =
  "You received this email because a client sent a check-in form on the Evoa site.";

function propsWith(
  overrides: Partial<FormSentEmailProps> = {},
): FormSentEmailProps {
  return {
    clientName: "Maria Ionescu",
    when: WHEN,
    pain: "none",
    formUrl: FORM_URL,
    currentYear: 2026,
    ...overrides,
  };
}

function renderHtml(props: FormSentEmailProps): string {
  return renderToStaticMarkup(<FormSentEmail {...props} />);
}

function detailLabelsOf(text: string): string[] {
  return [...text.matchAll(/^([A-Z]+): /gm)].map(([, label]) => label ?? "");
}

describe("form sent email", () => {
  it.each(["reported", "none"] as const)(
    "names who sent it in its subject and its title, the same with pain %s",
    (pain) => {
      // arrange
      const props = propsWith({ pain });

      // act
      const subject = formSentSubject(props);
      const html = renderHtml(props);

      // assert
      expect(subject).toBe("Maria Ionescu sent her check-in form");
      expect(html).toContain(
        "<title>Maria Ionescu sent her check-in form</title>",
      );
      expect(html).toContain('lang="en"');
    },
  );

  it("calls a client with no name to show Your client", () => {
    // arrange
    const props = propsWith({ clientName: "" });

    // act
    const subject = formSentSubject(props);
    const html = renderHtml(props);
    const text = formSentText(props);

    // assert
    expect(subject).toBe("Your client sent her check-in form");
    expect(html).toContain("<title>Your client sent her check-in form</title>");
    expect(html).toContain(">Your client<");
    expect(text).toContain("WHO: Your client");
  });

  it("announces the form and names who sent it and when", () => {
    // arrange
    const props = propsWith();

    // act
    const html = renderHtml(props);

    // assert
    expect(html).toContain("CHECK-IN FORM — SENT");
    expect(html).toMatch(/<h1[^>]*>A new check-in form\.<\/h1>/);
    expect(html).toContain(">Here is who sent it and when.<");
    expect(html).toContain(">WHO<");
    expect(html).toContain(">Maria Ionescu<");
    expect(html).toContain(">WHEN<");
    expect(html).toContain(`>${WHEN}<`);
  });

  it("says she reported pain in a last PAIN row, and nothing more of it", () => {
    // arrange
    const props = propsWith({ pain: "reported" });

    // act
    const html = renderHtml(props);
    const text = formSentText(props);

    // assert
    expect(detailLabelsOf(text)).toEqual(["WHO", "WHEN", "PAIN"]);
    expect(html.indexOf(">WHO<")).toBeLessThan(html.indexOf(">WHEN<"));
    expect(html.indexOf(">WHEN<")).toBeLessThan(html.indexOf(">PAIN<"));
    expect(html).toContain(">She reported pain or discomfort.<");
    expect(html.match(/pain/gi)).toHaveLength(2);
    expect(text.match(/pain/gi)).toHaveLength(2);
  });

  it("mentions pain nowhere when she reported none", () => {
    // arrange
    const props = propsWith({ pain: "none" });

    // act
    const html = renderHtml(props);
    const text = formSentText(props);

    // assert
    expect(detailLabelsOf(text)).toEqual(["WHO", "WHEN"]);
    expect(html).not.toMatch(/pain/i);
    expect(text).not.toMatch(/pain/i);
  });

  it("links the coach to the form's page", () => {
    // arrange
    const props = propsWith();

    // act
    const html = renderHtml(props);

    // assert
    expect(html).toMatch(
      new RegExp(`<a href="${FORM_URL}"[^>]*>Open her check-in form</a>`),
    );
  });

  it("says why the coach got it and credits the year", () => {
    // arrange
    const props = propsWith();

    // act
    const html = renderHtml(props);

    // assert
    expect(html).toContain(FOOTER);
    expect(html).toContain("© 2026 Evoa Fitness");
  });

  it("reads in plain text as the approved block, with pain", () => {
    // arrange
    const props = propsWith({ pain: "reported" });

    // act
    const text = formSentText(props);

    // assert
    expect(text).toBe(
      [
        "A new check-in form.",
        "Here is who sent it and when.",
        "",
        "WHO: Maria Ionescu",
        `WHEN: ${WHEN}`,
        "PAIN: She reported pain or discomfort.",
        "",
        `Open her check-in form: ${FORM_URL}`,
        "",
        FOOTER,
        "© 2026 Evoa Fitness",
      ].join("\n"),
    );
  });

  it("reads in plain text as the approved block, without pain", () => {
    // arrange
    const props = propsWith({ pain: "none" });

    // act
    const text = formSentText(props);

    // assert
    expect(text).toBe(
      [
        "A new check-in form.",
        "Here is who sent it and when.",
        "",
        "WHO: Maria Ionescu",
        `WHEN: ${WHEN}`,
        "",
        `Open her check-in form: ${FORM_URL}`,
        "",
        FOOTER,
        "© 2026 Evoa Fitness",
      ].join("\n"),
    );
  });
});
