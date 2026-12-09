// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { useSearchParamsWriter } from "./use-search-params-writer";
import { useTypedSearchText } from "./use-typed-search-text";

afterEach(() => {
  cleanup();
});

function TypedSearchProbe() {
  const { replaceSearchParams, searchParams } = useSearchParamsWriter();
  const typed = useTypedSearchText(searchParams.get("q") ?? "", (text) =>
    replaceSearchParams((params) => params.set("q", text)),
  );

  return (
    <input
      aria-label="Search"
      onChange={(event) => typed.type(event.target.value)}
      type="search"
      value={typed.text}
    />
  );
}

function renderTypedSearch() {
  let openGate = () => {};
  const gate = new Promise<null>((resolve) => {
    openGate = () => resolve(null);
  });
  let layoutLoads = 0;
  const router = createMemoryRouter(
    [
      {
        children: [{ Component: TypedSearchProbe, path: "/" }],
        loader: () => {
          layoutLoads += 1;

          return layoutLoads === 1 ? null : gate;
        },
      },
    ],
    { initialEntries: ["/"] },
  );

  render(<RouterProvider router={router} />);

  return {
    openGate: () =>
      act(async () => {
        openGate();
      }),
    router,
  };
}

describe("typed search text", () => {
  it("shows every character typed while the URL is still loading", async () => {
    // arrange
    const user = userEvent.setup();
    const { openGate, router } = renderTypedSearch();
    const box = await screen.findByRole("searchbox", { name: "Search" });

    // act
    await user.type(box, "glute");

    // assert
    expect(box).toHaveValue("glute");
    expect(router.state.location.search).toBe("");
  });

  it("ends with the whole typed text in the URL once it loads", async () => {
    // arrange
    const user = userEvent.setup();
    const { openGate, router } = renderTypedSearch();
    const box = await screen.findByRole("searchbox", { name: "Search" });

    // act
    await user.type(box, "glute");
    await openGate();

    // assert
    expect(router.state.location.search).toBe("?q=glute");
    expect(box).toHaveValue("glute");
  });

  it("shows the typed text through a repeated edit while the URL is still loading", async () => {
    // arrange
    const user = userEvent.setup();
    const { openGate, router } = renderTypedSearch();
    const box = await screen.findByRole("searchbox", { name: "Search" });
    const shown: string[] = [];

    // act
    await user.type(box, "ab");
    shown.push((box as HTMLInputElement).value);
    await user.type(box, "{Backspace}");
    shown.push((box as HTMLInputElement).value);
    await user.type(box, "b");
    shown.push((box as HTMLInputElement).value);
    await user.type(box, "{Backspace}");
    shown.push((box as HTMLInputElement).value);
    await user.type(box, "b");
    shown.push((box as HTMLInputElement).value);
    const whileLoading = router.state.location.search;
    await openGate();

    // assert
    expect(shown).toEqual(["ab", "a", "ab", "a", "ab"]);
    expect(whileLoading).toBe("");
    expect(router.state.location.search).toBe("?q=ab");
    expect(box).toHaveValue("ab");
  });

  it("follows the URL when it changes to a text that was never typed", async () => {
    // arrange
    const user = userEvent.setup();
    const { openGate, router } = renderTypedSearch();
    const box = await screen.findByRole("searchbox", { name: "Search" });
    await openGate();
    await user.type(box, "squat");

    // act
    await act(async () => {
      await router.navigate("/?q=lunge");
    });

    // assert
    expect(box).toHaveValue("lunge");
  });

  it("follows the URL back to a text it passed through once the typing has reached the URL", async () => {
    // arrange
    const user = userEvent.setup();
    const { openGate, router } = renderTypedSearch();
    const box = await screen.findByRole("searchbox", { name: "Search" });
    await openGate();
    await user.type(box, "squat");

    // act
    await act(async () => {
      await router.navigate("/");
    });

    // assert
    expect(box).toHaveValue("");
  });
});
