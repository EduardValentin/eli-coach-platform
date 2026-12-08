import { describe, expect, it } from "vitest";

import {
  clerkSignInSettled,
  submitUntilAdvanced,
  type PortalStep,
} from "./account-portal";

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

type ScriptedStep = {
  movesOnAtSubmit: number;
  moveSeenInTime: boolean;
};

// A field belongs to its step: once the step has moved on, filling it again
// can only wait for a field that never returns.
function scriptedStep({ movesOnAtSubmit, moveSeenInTime }: ScriptedStep) {
  const actions: string[] = [];
  let submits = 0;
  const movedOn = () => submits >= movesOnAtSubmit;
  const step: PortalStep = {
    fill: async () => {
      actions.push("fill");
      if (movedOn()) throw new Error("the field left with its step");
    },
    submit: async () => {
      actions.push("submit");
      submits += 1;
    },
    waitForAdvance: async () => movedOn() && moveSeenInTime,
    hasAdvanced: async () => movedOn(),
    untilClerkAnswered: async () => {},
  };

  return { step, actions };
}

describe("submitUntilAdvanced", () => {
  it("submits once when the step moves on within the wait", async () => {
    // arrange
    const { step, actions } = scriptedStep({
      movesOnAtSubmit: 1,
      moveSeenInTime: true,
    });

    // act
    const advanced = await submitUntilAdvanced(step);

    // assert
    expect({ advanced, actions }).toEqual({
      advanced: true,
      actions: ["fill", "submit"],
    });
  });

  it("fills a step only once Clerk has answered everything the page asked", async () => {
    // arrange
    const { step, actions } = scriptedStep({
      movesOnAtSubmit: 1,
      moveSeenInTime: true,
    });
    const stepWithClerkStillAnswering: PortalStep = {
      ...step,
      untilClerkAnswered: async () => {
        actions.push("Clerk answered");
      },
    };

    // act
    const advanced = await submitUntilAdvanced(stepWithClerkStillAnswering);

    // assert
    expect({ advanced, actions }).toEqual({
      advanced: true,
      actions: ["Clerk answered", "fill", "submit"],
    });
  });

  it("fills and submits again while the step stays where it was", async () => {
    // arrange
    const { step, actions } = scriptedStep({
      movesOnAtSubmit: 2,
      moveSeenInTime: true,
    });

    // act
    const advanced = await submitUntilAdvanced(step);

    // assert
    expect({ advanced, actions }).toEqual({
      advanced: true,
      actions: ["fill", "submit", "fill", "submit"],
    });
  });

  it("fills nothing more once the step moved on after its wait ran out", async () => {
    // arrange
    const { step, actions } = scriptedStep({
      movesOnAtSubmit: 1,
      moveSeenInTime: false,
    });

    // act
    const advanced = await submitUntilAdvanced(step);

    // assert
    expect({ advanced, actions }).toEqual({
      advanced: true,
      actions: ["fill", "submit"],
    });
  });

  it("gives up after four submits when the step never moves on", async () => {
    // arrange
    const { step, actions } = scriptedStep({
      movesOnAtSubmit: Number.POSITIVE_INFINITY,
      moveSeenInTime: true,
    });

    // act
    const advanced = await submitUntilAdvanced(step);

    // assert
    expect({
      advanced,
      submits: actions.filter((a) => a === "submit"),
    }).toEqual({
      advanced: false,
      submits: ["submit", "submit", "submit", "submit"],
    });
  });
});
