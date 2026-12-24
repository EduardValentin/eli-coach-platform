import { describe, expect, it } from "vitest";

import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";

import { describeCheckInFormNotification } from "./check-in-form-bell-copy";

describe("describeCheckInFormNotification", () => {
  it("describes a due form and leads to it", () => {
    // arrange
    const notification = { kind: "check-in-form.due" };

    // act
    const described = describeCheckInFormNotification(notification);

    // assert
    expect(described).toEqual({
      title: "Your check-in form is due",
      line: "Tell Eli how your training has been going.",
      href: CLIENT_CHECK_IN_FORM_PATH,
    });
  });

  it("describes the reminder of a form still due and leads to the form", () => {
    // arrange
    const notification = { kind: "check-in-form.reminder" };

    // act
    const described = describeCheckInFormNotification(notification);

    // assert
    expect(described).toEqual({
      title: "Your check-in form is still due",
      line: "A few minutes to tell Eli how it's going.",
      href: CLIENT_CHECK_IN_FORM_PATH,
    });
  });

  it.each(["check-in.requested", "program.published", "check-in-form.other"])(
    "leaves the kind %s to its own describer",
    (kind) => {
      // arrange
      const notification = { kind };

      // act
      const described = describeCheckInFormNotification(notification);

      // assert
      expect(described).toBeNull();
    },
  );
});
