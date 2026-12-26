import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { createRandomUuid } from "./random-uuid";

describe("createRandomUuid", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns a version 4 UUID the store API accepts", () => {
    const uuid = createRandomUuid();

    expect(z.uuid().safeParse(uuid).success).toBe(true);
    expect(uuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("returns a different UUID on each call", () => {
    expect(createRandomUuid()).not.toBe(createRandomUuid());
  });

  it("works on a page the browser does not treat as secure, where crypto.randomUUID is missing", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: globalThis.crypto.getRandomValues.bind(
        globalThis.crypto,
      ),
    });

    expect(z.uuid().safeParse(createRandomUuid()).success).toBe(true);
  });
});
