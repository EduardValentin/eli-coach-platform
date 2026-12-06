import { describe, expect, it } from "vitest";

import { clerkSignInSettled } from "./account-portal";

const SETTLED = [
  { name: "__clerk_db_jwt", value: "dvb_one" },
  { name: "__clerk_db_jwt_0ocFdLKf", value: "dvb_one" },
  { name: "__client_uat", value: "1796569339" },
  { name: "__client_uat_0ocFdLKf", value: "1796569339" },
  { name: "__session", value: "eyJ.token" },
  { name: "__session_0ocFdLKf", value: "eyJ.token" },
];

describe("clerkSignInSettled", () => {
  it("holds once Clerk has written every suffixed cookie of the signed-in session", () => {
    // arrange
    const cookies = SETTLED;

    // act
    const settled = clerkSignInSettled(cookies);

    // assert
    expect(settled).toBe(true);
  });

  it.each([
    ["the suffixed session", "__session_0ocFdLKf"],
    ["the suffixed development browser", "__clerk_db_jwt_0ocFdLKf"],
    ["the suffixed client activity", "__client_uat_0ocFdLKf"],
  ])("does not hold while %s is missing", (_label, missing) => {
    // arrange
    const cookies = SETTLED.filter(({ name }) => name !== missing);

    // act
    const settled = clerkSignInSettled(cookies);

    // assert
    expect(settled).toBe(false);
  });

  it("does not hold while the suffixed client activity still marks a signed-out visitor", () => {
    // arrange
    const cookies = SETTLED.map((cookie) =>
      cookie.name === "__client_uat_0ocFdLKf"
        ? { ...cookie, value: "0" }
        : cookie,
    );

    // act
    const settled = clerkSignInSettled(cookies);

    // assert
    expect(settled).toBe(false);
  });
});
