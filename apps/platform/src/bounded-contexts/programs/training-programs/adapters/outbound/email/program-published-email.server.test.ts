import { describe, expect, it } from "vitest";

import { createProgramPublishedEmailContent } from "./program-published-email.server";

const PROGRAM_URL = "https://evoa.fit/app/client/program";

function contentFor(publication: "first" | "later") {
  return createProgramPublishedEmailContent({
    clientFirstName: "Sofia",
    contactEmail: "contact@evoa.fit",
    currentYear: 2026,
    programUrl: PROGRAM_URL,
    publication,
  });
}

const VARIANTS = [
  {
    publication: "first",
    subject: "Your program is ready",
    heading: "Your program is ready",
    body: "I've built your program from your answers. It's in your portal now, week by week, with how to do each exercise.",
  },
  {
    publication: "later",
    subject: "Eli updated your program",
    heading: "Your program was updated",
    body: "I've made changes to your program. Your portal now shows the updated plan, so follow that one from here on.",
  },
] as const;

function escapeHtml(text: string): string {
  return text.replaceAll("'", "&#x27;");
}

describe("createProgramPublishedEmailContent", () => {
  it.each(VARIANTS)(
    "says the approved words for the $publication version",
    ({ publication, subject, heading, body }) => {
      // arrange
      const expectedLines = ["Hi Sofia,", body, "See your program", "— Eli"];

      // act
      const content = contentFor(publication);

      // assert
      expect(content.subject).toBe(subject);
      expect(content.html).toContain(`<title>${subject}</title>`);
      expect(content.html).toMatch(new RegExp(`<h1[^>]*>${heading}</h1>`));
      for (const line of expectedLines) {
        expect(content.html).toContain(escapeHtml(line));
      }
      expect(content.text).toContain(heading);
      for (const line of expectedLines) {
        expect(content.text).toContain(line);
      }
    },
  );

  it.each(VARIANTS)(
    "links See your program to her program page in the $publication version, in html and text",
    ({ publication }) => {
      // arrange
      const publicationOrder = publication;

      // act
      const content = contentFor(publicationOrder);

      // assert
      expect(content.html).toMatch(
        new RegExp(`<a[^>]*href="${PROGRAM_URL}"[^>]*>See your program</a>`),
      );
      expect(content.text).toContain(`See your program: ${PROGRAM_URL}`);
    },
  );

  it.each(VARIANTS)(
    "carries no version number or program content in the $publication version",
    ({ publication }) => {
      // arrange
      const publicationOrder = publication;

      // act
      const content = contentFor(publicationOrder);

      // assert
      for (const body of [content.html, content.text]) {
        expect(body).not.toMatch(/version/i);
        expect(body).not.toMatch(/\bv\d/i);
      }
    },
  );
});
