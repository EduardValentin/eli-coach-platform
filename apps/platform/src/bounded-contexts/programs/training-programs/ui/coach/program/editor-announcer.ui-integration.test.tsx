// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import {
  EditorAnnouncerProvider,
  useEditorAnnouncer,
} from "./editor-announcer";

function Announcing({
  label,
  messages,
}: {
  label: string;
  messages: string[];
}) {
  const announce = useEditorAnnouncer();

  return (
    <button onClick={() => messages.forEach(announce)} type="button">
      {label}
    </button>
  );
}

function renderAnnouncers() {
  render(
    <EditorAnnouncerProvider>
      <Announcing label="Remove" messages={["Apple removed"]} />
      <Announcing
        label="Change"
        messages={["Warning cleared.", "Refit the week offered", "Saved"]}
      />
    </EditorAnnouncerProvider>,
  );

  return userEvent.setup();
}

async function announces(message: RegExp) {
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(message),
  );
}

afterEach(cleanup);

describe("the editor announcer", () => {
  it("says one announcement as it was given", async () => {
    // arrange
    const user = renderAnnouncers();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    // act
    await user.click(screen.getByRole("button", { name: "Remove" }));

    // assert
    await announces(/^Apple removed$/);
  });

  it("says announcements made together in order, each as a sentence of its own", async () => {
    // arrange
    const user = renderAnnouncers();

    // act
    await user.click(screen.getByRole("button", { name: "Change" }));

    // assert
    await announces(/^Warning cleared\. Refit the week offered\. Saved$/);
  });

  it("replaces what it said with a later announcement", async () => {
    // arrange
    const user = renderAnnouncers();
    await user.click(screen.getByRole("button", { name: "Change" }));
    await announces(/Saved$/);

    // act
    await user.click(screen.getByRole("button", { name: "Remove" }));

    // assert
    await announces(/^Apple removed$/);
  });
});
