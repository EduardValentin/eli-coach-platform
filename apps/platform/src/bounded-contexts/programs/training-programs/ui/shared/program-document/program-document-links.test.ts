import { afterEach, describe, expect, it, vi } from "vitest";

const SERVED_UNDER_BASE_PATH =
  "/eli-coach-platform/assets/program-document-abc.css";

afterEach(() => {
  vi.doUnmock("./program-document.css?url");
  vi.resetModules();
});

async function stylesheetHrefBuiltAs(address: string) {
  vi.doMock("./program-document.css?url", () => ({ default: address }));
  const { registerAppBasePath } = await import("~/shared/http/base-path");
  registerAppBasePath("/eli-coach-platform");
  const { programDocumentLinks } = await import("./program-document-links");

  return programDocumentLinks()[0];
}

describe("the document's stylesheet link under the app's base path", () => {
  it("prefixes the address the server build holds, from the app's root", async () => {
    // arrange
    const serverAddress = "/assets/program-document-abc.css";

    // act
    const link = await stylesheetHrefBuiltAs(serverAddress);

    // assert
    expect(link).toEqual({ rel: "stylesheet", href: SERVED_UNDER_BASE_PATH });
  });

  it("keeps the browser's address, resolved beside its chunk, to the same path", async () => {
    // arrange
    const browserAddress = `https://evoa.example${SERVED_UNDER_BASE_PATH}`;

    // act
    const link = await stylesheetHrefBuiltAs(browserAddress);

    // assert
    expect(link).toEqual({ rel: "stylesheet", href: SERVED_UNDER_BASE_PATH });
  });
});
