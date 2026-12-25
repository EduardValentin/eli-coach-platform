// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { appendRecorderScript, isRecorderInDocument } from "./recorder-script";

const RECORDER = {
  src: "/_va/recorder.js",
  websiteId: "6f1c2c1e-3b0a-4d58-9a51-0c7a5f1d2e3b",
};

beforeEach(() => {
  window.name = "";
});

afterEach(() => {
  document.head.replaceChildren();
  window.name = "";
});

describe("recorder script", () => {
  it("is appended to the head with its address and website id", () => {
    // arrange
    expect(isRecorderInDocument()).toBe(false);

    // act
    appendRecorderScript(RECORDER);

    // assert
    const [script, ...others] = scriptsInHead();
    expect(others).toEqual([]);
    expect(script?.getAttribute("src")).toBe(RECORDER.src);
    expect(script?.getAttribute("data-website-id")).toBe(RECORDER.websiteId);
    expect(script?.async).toBe(true);
    expect(isRecorderInDocument()).toBe(true);
  });

  it("is appended once however often it is asked for", () => {
    // act
    appendRecorderScript(RECORDER);
    appendRecorderScript(RECORDER);

    // assert
    expect(scriptsInHead()).toHaveLength(1);
  });

  it("is not appended in the window the dashboard opens with Umami disabled", () => {
    // arrange
    window.name = "umami.disabled";

    // act
    appendRecorderScript(RECORDER);

    // assert
    expect(scriptsInHead()).toEqual([]);
    expect(isRecorderInDocument()).toBe(false);
  });
});

function scriptsInHead(): HTMLScriptElement[] {
  return Array.from(document.head.querySelectorAll("script"));
}
