import { describe, expect, it } from "vitest";

import { examplePublishedPage } from "~test-support/published-program-page";

import { documentWordingOf } from "./document-wording";
import {
  documentPageTitleOf,
  documentTitleOf,
  versionNumberOf,
  type ProgramDocumentContent,
} from "./program-document";

function documentTitled(title: string): ProgramDocumentContent {
  const { plan, reading } = examplePublishedPage();

  return {
    plan: { ...plan, versionNumber: 2 },
    reading: {
      ...reading,
      content: {
        ...reading.content,
        header: { ...reading.content.header, title },
      },
    },
    changeNote: "",
    clientName: "Ana Pop",
    clientFirstName: "Ana",
    appAddress: "https://evoa.example",
  };
}

describe("versionNumberOf", () => {
  it("reads a plain positive whole number", () => {
    // arrange
    const text = "7";

    // act
    const version = versionNumberOf(text);

    // assert
    expect(version).toBe(7);
  });

  it.each([
    "0",
    "-1",
    "1.5",
    "1.0",
    "01",
    "1e1",
    "1e0",
    "abc",
    " 1",
    "%20",
    "1234567",
    "99999999999999999999",
    "",
    undefined,
  ])("reads nothing from %j", (text) => {
    // arrange
    const address = text;

    // act
    const version = versionNumberOf(address);

    // assert
    expect(version).toBeNull();
  });
});

describe("documentTitleOf", () => {
  it("titles a document with no written title and no first name Your training program", () => {
    // arrange
    const storedTitle = "  ";

    // act
    const title = documentTitleOf(storedTitle, " ", "en");

    // assert
    expect(title).toBe("Your training program");
  });

  it("titles a Romanian document with the Romanian standard title, with and without her first name", () => {
    // arrange
    const { title } = documentWordingOf("ro");

    // act
    const withName = documentTitleOf("", "Ana", "ro");
    const withoutName = documentTitleOf("", " ", "ro");
    const stored = documentTitleOf("Planul Anei", "Ana", "ro");

    // assert
    expect(withName).toBe(title.standardFor("Ana"));
    expect(withoutName).toBe(title.standard);
    expect(stored).toBe("Planul Anei");
  });
});

describe("documentPageTitleOf", () => {
  it("names the version's title and number", () => {
    // arrange
    const document = documentTitled("Building your base");

    // act
    const title = documentPageTitleOf(document);

    // assert
    expect(title).toBe("Building your base · Version 2 | Evoa");
  });

  it("names her standard title when the version has none", () => {
    // arrange
    const document = documentTitled("");

    // act
    const title = documentPageTitleOf(document);

    // assert
    expect(title).toBe("Ana's training program · Version 2 | Evoa");
  });

  it("names a Romanian document with the Romanian standard title and version", () => {
    // arrange
    const english = documentTitled("");
    const romanian = {
      ...english,
      reading: { ...english.reading, language: "ro" as const },
    };
    const { title } = documentWordingOf("ro");

    // act
    const pageTitle = documentPageTitleOf(romanian);

    // assert
    expect(pageTitle).toBe(
      `${title.standardFor("Ana")} · ${title.version(2)} | Evoa`,
    );
  });

  it("names a Romanian document for a client with no first name with the Romanian standard title", () => {
    // arrange
    const english = documentTitled("");
    const romanian = {
      ...english,
      reading: { ...english.reading, language: "ro" as const },
      clientFirstName: " ",
    };
    const { title } = documentWordingOf("ro");

    // act
    const pageTitle = documentPageTitleOf(romanian);

    // assert
    expect(pageTitle).toBe(`${title.standard} · ${title.version(2)} | Evoa`);
  });

  it("names the page when there is no document", () => {
    // arrange
    const document = null;

    // act
    const title = documentPageTitleOf(document);

    // assert
    expect(title).toBe("Program document | Evoa");
  });
});
