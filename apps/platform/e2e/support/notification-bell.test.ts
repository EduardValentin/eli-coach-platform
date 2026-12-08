import { describe, expect, it } from "vitest";

import { answersMarkAllRead } from "./notification-bell";

const APP_URL = "http://localhost:3101";

describe("answersMarkAllRead", () => {
  it.each([
    ["the bell's data request", "/api/notifications/read-all.data"],
    ["the resource route itself", "/api/notifications/read-all"],
  ])("takes the app's answer to %s", (_label, path) => {
    // arrange
    const answered = { method: "POST", url: `${APP_URL}${path}` };

    // act
    const markedAllRead = answersMarkAllRead(answered);

    // assert
    expect(markedAllRead).toBe(true);
  });

  it.each([
    ["a read of the bell", "GET", "/api/notifications.data"],
    [
      "one notification marked read",
      "POST",
      "/api/notifications/4f1c/read.data",
    ],
    ["a page revalidation", "GET", "/client.data"],
  ])("passes over %s", (_label, method, path) => {
    // arrange
    const answered = { method, url: `${APP_URL}${path}` };

    // act
    const markedAllRead = answersMarkAllRead(answered);

    // assert
    expect(markedAllRead).toBe(false);
  });
});
