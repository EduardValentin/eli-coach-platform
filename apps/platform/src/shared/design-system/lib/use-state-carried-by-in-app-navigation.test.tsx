// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useStateCarriedByInAppNavigation } from "./use-state-carried-by-in-app-navigation";

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

function CarriedState() {
  return <output>{JSON.stringify(useStateCarriedByInAppNavigation())}</output>;
}

describe("useStateCarriedByInAppNavigation", () => {
  it("reads the state the navigation carried and keeps it when the address changes", async () => {
    // arrange
    const router = createMemoryRouter([
      { Component: () => null, path: "/" },
      { Component: CarriedState, path: "/editor" },
    ]);
    render(<RouterProvider router={router} />);

    // act
    await act(() => router.navigate("/editor", { state: "carried" }));
    await act(() => router.navigate("/editor#name"));

    // assert
    expect(router.state.location.state).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent('"carried"');
  });

  it("ignores the state the browser kept for a page the server rendered", async () => {
    // arrange
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(pageWithState(null));
    const onRecoverableError = vi.fn();

    // act
    const root = await act(() =>
      hydrateRoot(container, pageWithState("kept"), { onRecoverableError }),
    );

    // assert
    expect(screen.getByRole("status")).toHaveTextContent("null");
    expect(onRecoverableError).not.toHaveBeenCalled();
    act(() => root.unmount());
  });
});

function pageWithState(state: unknown) {
  return (
    <MemoryRouter initialEntries={[{ pathname: "/editor", state }]}>
      <CarriedState />
    </MemoryRouter>
  );
}
