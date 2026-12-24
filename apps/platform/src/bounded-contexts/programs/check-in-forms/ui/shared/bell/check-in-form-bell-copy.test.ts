import { describe, expect, it } from "vitest";

import {
  CLIENT_CHECK_IN_FORM_PATH,
  coachCheckInFormPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";

import { describeCheckInFormNotification } from "./check-in-form-bell-copy";

const COACH = { party: "coach" } as const;
const CLIENT = { party: "client" } as const;
const FORM_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const SENT_FACTS = {
  formId: FORM_ID,
  clientId: CLIENT_ID,
  clientName: "Maria Ionescu",
  pain: "none",
};

function notificationOf(
  kind: string,
  facts: Record<string, string | number> = {},
) {
  return { kind, facts };
}

describe("describeCheckInFormNotification", () => {
  it("describes a due form and leads to it", () => {
    // arrange
    const notification = notificationOf("check-in-form.due");

    // act
    const described = describeCheckInFormNotification(notification, CLIENT);

    // assert
    expect(described).toEqual({
      title: "Your check-in form is due",
      line: "Tell Eli how your training has been going.",
      href: CLIENT_CHECK_IN_FORM_PATH,
    });
  });

  it("describes the reminder of a form still due and leads to the form", () => {
    // arrange
    const notification = notificationOf("check-in-form.reminder");

    // act
    const described = describeCheckInFormNotification(notification, CLIENT);

    // assert
    expect(described).toEqual({
      title: "Your check-in form is still due",
      line: "A few minutes to tell Eli how it's going.",
      href: CLIENT_CHECK_IN_FORM_PATH,
    });
  });

  it.each([
    ["none", "Check-in form sent"],
    ["reported", "Check-in form sent, pain reported"],
  ])(
    "tells the coach who sent a form with pain %s and leads to that form",
    (pain, title) => {
      // arrange
      const notification = notificationOf("check-in-form.sent", {
        ...SENT_FACTS,
        pain,
      });

      // act
      const described = describeCheckInFormNotification(notification, COACH);

      // assert
      expect(described).toEqual({
        title,
        line: "Maria Ionescu sent her check-in form.",
        href: coachCheckInFormPath({ clientId: CLIENT_ID, formId: FORM_ID }),
      });
    },
  );

  it("speaks of the coach's client when a sent form carries no name", () => {
    // arrange
    const notification = notificationOf("check-in-form.sent", {
      ...SENT_FACTS,
      clientName: "",
    });

    // act
    const described = describeCheckInFormNotification(notification, COACH);

    // assert
    expect(described?.line).toBe("Your client sent her check-in form.");
  });

  it("hides a sent notification from the client", () => {
    // arrange
    const notification = notificationOf("check-in-form.sent", SENT_FACTS);

    // act
    const described = describeCheckInFormNotification(notification, CLIENT);

    // assert
    expect(described).toBeNull();
  });

  it("hides a sent notification whose facts are malformed", () => {
    // arrange
    const notification = notificationOf("check-in-form.sent", { formId: "f" });

    // act
    const described = describeCheckInFormNotification(notification, COACH);

    // assert
    expect(described).toBeNull();
  });

  it.each(["check-in.requested", "program.published", "check-in-form.other"])(
    "leaves the kind %s to its own describer",
    (kind) => {
      // arrange
      const notification = notificationOf(kind);

      // act
      const described = describeCheckInFormNotification(notification, COACH);

      // assert
      expect(described).toBeNull();
    },
  );
});
