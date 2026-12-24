import { describe, expect, it } from "vitest";

import { buildExternalReferrer, buildPageAddress } from "./page-view";

describe("buildPageAddress", () => {
  it.each([
    { pathname: "/pricing", search: "", address: "/pricing" },
    {
      pathname: "/checkout/complete",
      search: "?session=cs_123&utm_source=mail&x=1",
      address: "/checkout/complete?utm_source=mail",
    },
    {
      pathname: "/store/checkout/complete",
      search: "?session_id=cs_9",
      address: "/store/checkout/complete",
    },
  ])(
    "reduces $pathname$search to $address",
    ({ address, pathname, search }) => {
      // act
      const result = buildPageAddress({ pathname, search });

      // assert
      expect(result).toBe(address);
    },
  );

  it("keeps all five campaign tags, encoded and in a fixed order", () => {
    // act
    const address = buildPageAddress({
      pathname: "/",
      search:
        "?utm_term=a%20b&utm_content=c%26d&utm_source=ig&utm_campaign=launch&utm_medium=social",
    });

    // assert
    const [path, query] = address.split("?");
    expect(path).toBe("/");
    expect([...new URLSearchParams(query)]).toEqual([
      ["utm_source", "ig"],
      ["utm_medium", "social"],
      ["utm_campaign", "launch"],
      ["utm_content", "c&d"],
      ["utm_term", "a b"],
    ]);
  });

  it("leaves out the campaign tags that are absent", () => {
    // act
    const address = buildPageAddress({
      pathname: "/",
      search: "?utm_term=a%20b&utm_source=ig&utm_campaign=launch",
    });

    // assert
    expect([...new URLSearchParams(address.split("?")[1])]).toEqual([
      ["utm_source", "ig"],
      ["utm_campaign", "launch"],
      ["utm_term", "a b"],
    ]);
  });
});

describe("buildExternalReferrer", () => {
  it.each([
    {
      name: "keeps only the origin and path of another site",
      referrer: "https://www.google.com/search?q=evoa#x",
      expected: "https://www.google.com/search",
    },
    {
      name: "names the app a visitor came from",
      referrer: "android-app://com.google.android.gm/",
      expected: "android-app://com.google.android.gm/",
    },
    {
      name: "drops a same-site referrer",
      referrer: "https://evoa.fit/checkout/complete?session=cs_1",
      expected: "",
    },
    { name: "is empty without a referrer", referrer: "", expected: "" },
    {
      name: "is empty for an unparsable referrer",
      referrer: "not a url",
      expected: "",
    },
  ])("$name", ({ expected, referrer }) => {
    // act
    const result = buildExternalReferrer({
      referrer,
      origin: "https://evoa.fit",
    });

    // assert
    expect(result).toBe(expected);
  });
});
