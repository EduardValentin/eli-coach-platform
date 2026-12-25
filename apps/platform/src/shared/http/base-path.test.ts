import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
});

describe("the prefix the server builds URLs under", () => {
  it("is the root until the instance registers one", async () => {
    // arrange
    const { appBasePath, appUrl } = await import("./base-path");

    // act
    const basePath = appBasePath();

    // assert
    expect(basePath).toBe("/");
    expect(appUrl("icon.svg")).toBe("/icon.svg");
  });

  it("is the prefix the instance registered, written without a trailing slash", async () => {
    // arrange
    const { appBasePath, appUrl, registerAppBasePath } =
      await import("./base-path");

    // act
    registerAppBasePath("/eli-coach-platform/");

    // assert
    expect(appBasePath()).toBe("/eli-coach-platform");
    expect(appUrl("/api/store/catalog")).toBe(
      "/eli-coach-platform/api/store/catalog",
    );
    expect(appUrl("icon.svg")).toBe("/eli-coach-platform/icon.svg");
  });

  it("is what the document hands the browser", async () => {
    // arrange
    const { appBasePathDocumentAttribute, registerAppBasePath } =
      await import("./base-path");

    // act
    registerAppBasePath("/eli-coach-platform");

    // assert
    expect(appBasePathDocumentAttribute()).toEqual({
      "data-app-base-path": "/eli-coach-platform",
    });
  });
});

describe("the app's public address", () => {
  it("carries the base path and ends without a slash", async () => {
    // arrange
    const { appAddressOf } = await import("./base-path");
    const options = {
      publicAppUrl: "https://evoa.example",
      appBasePath: "/eli-coach-platform",
    };

    // act
    const address = appAddressOf(options);

    // assert
    expect(address).toBe("https://evoa.example/eli-coach-platform");
  });

  it.each(["/", ""])(
    "is the public address alone under the base path %j",
    async (appBasePath) => {
      // arrange
      const { appAddressOf } = await import("./base-path");
      const options = { publicAppUrl: "https://evoa.example/", appBasePath };

      // act
      const address = appAddressOf(options);

      // assert
      expect(address).toBe("https://evoa.example");
    },
  );
});

describe("the public address of one of the app's paths", () => {
  it("joins the origin, the base path and the path", async () => {
    // arrange
    const { appAddressAt } = await import("./base-path");
    const options = {
      publicAppUrl: "https://evoa.example",
      appBasePath: "/eli-coach-platform",
    };

    // act
    const address = appAddressAt(options, "/client/settings");

    // assert
    expect(address).toBe(
      "https://evoa.example/eli-coach-platform/client/settings",
    );
  });

  it.each([
    ["client/settings", "https://evoa.example/client/settings"],
    [
      "/store?payment=cancelled",
      "https://evoa.example/store?payment=cancelled",
    ],
    ["/", "https://evoa.example/"],
  ])(
    "reads %j under the root base path as %j",
    async (targetPath, expected) => {
      // arrange
      const { appAddressAt } = await import("./base-path");
      const options = {
        publicAppUrl: "https://evoa.example/",
        appBasePath: "/",
      };

      // act
      const address = appAddressAt(options, targetPath);

      // assert
      expect(address).toBe(expected);
    },
  );
});

describe("the path of the app inside its prefix", () => {
  it.each([
    { basePath: "/", pathname: "/pricing", path: "/pricing" },
    { basePath: "/app", pathname: "/app/pricing", path: "/pricing" },
    { basePath: "/app/", pathname: "/app/pricing", path: "/pricing" },
    { basePath: "/app", pathname: "/app", path: "/" },
    { basePath: "/app", pathname: "/app/", path: "/" },
    { basePath: "/app", pathname: "/application", path: "/application" },
  ])(
    "is $path for $pathname under $basePath",
    async ({ basePath, pathname, path }) => {
      // arrange
      const { removeBasePath } = await import("./base-path");

      // act, assert
      expect(removeBasePath(basePath, pathname)).toBe(path);
    },
  );
});
