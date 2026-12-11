import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LetterEmail, type LetterEmailViewModel } from "./letter-email.server";

const VIEW_MODEL: LetterEmailViewModel = {
  actionUrl: "https://evoa.fit/app/client/program",
  contactEmail: "contact@evoa.fit",
  copy: {
    body: "The body sentence.",
    buttonLabel: "Open it",
    greeting: "Hi Sofia,",
    heading: "The heading",
    signoff: "— Eli",
    subject: "The subject",
  },
  currentYear: 2026,
};

function render(): string {
  return renderToStaticMarkup(<LetterEmail {...VIEW_MODEL} />);
}

describe("LetterEmail", () => {
  it("renders the heading as the only h1, then the greeting, body and sign-off", () => {
    // arrange
    const viewModel = VIEW_MODEL;

    // act
    const html = render();

    // assert
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>The heading<\/h1>/);
    for (const line of [
      viewModel.copy.greeting,
      viewModel.copy.body,
      viewModel.copy.signoff,
    ]) {
      expect(html).toContain(line);
    }
  });

  it("links the button to the action url", () => {
    // arrange
    const viewModel = VIEW_MODEL;

    // act
    const html = render();

    // assert
    expect(html).toMatch(
      new RegExp(`<a[^>]*href="${viewModel.actionUrl}"[^>]*>Open it</a>`),
    );
  });

  it("links Contact to the contact address and credits Evoa Fitness for the year", () => {
    // arrange
    const viewModel = VIEW_MODEL;

    // act
    const html = render();

    // assert
    expect(html).toMatch(
      new RegExp(
        `<a[^>]*href="mailto:${viewModel.contactEmail}"[^>]*>Contact</a>`,
      ),
    );
    expect(html).toContain("© 2026 Evoa Fitness");
  });

  it("is english and titled with the subject", () => {
    // arrange
    const viewModel = VIEW_MODEL;

    // act
    const html = render();

    // assert
    expect(html).toContain('lang="en"');
    expect(html).toContain(`<title>${viewModel.copy.subject}</title>`);
  });
});
