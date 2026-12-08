import { describe, expect, it } from "vitest";

import { answersPathItself } from "./client-check-ins-page";

const JOIN_PATH = "/client/checkins/3b7ce6e3/join";

describe("answersPathItself", () => {
  it("takes the app's own answer for the path", () => {
    // arrange
    const answer = { url: `http://localhost:3101${JOIN_PATH}`, status: 404 };

    // act
    const answered = answersPathItself(JOIN_PATH, answer);

    // assert
    expect(answered).toBe(true);
  });

  it("takes an unexpected success for the path, so the journey still sees it", () => {
    // arrange
    const answer = { url: `http://localhost:3101${JOIN_PATH}`, status: 200 };

    // act
    const answered = answersPathItself(JOIN_PATH, answer);

    // assert
    expect(answered).toBe(true);
  });

  it.each([
    ["a Clerk handshake redirect", `${JOIN_PATH}`, 307],
    ["a return from the handshake", `${JOIN_PATH}?__clerk_handshake=eyJ`, 307],
    ["a redirect to sign in", `${JOIN_PATH}`, 302],
  ])("passes over %s", (_label, pathAndQuery, status) => {
    // arrange
    const answer = { url: `http://localhost:3101${pathAndQuery}`, status };

    // act
    const answered = answersPathItself(JOIN_PATH, answer);

    // assert
    expect(answered).toBe(false);
  });

  it("passes over Clerk's hosted sign-in page", () => {
    // arrange
    const answer = {
      url: "https://instance.accounts.dev/sign-in?redirect_url=x",
      status: 200,
    };

    // act
    const answered = answersPathItself(JOIN_PATH, answer);

    // assert
    expect(answered).toBe(false);
  });
});
