// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import {
  useSearchParamsWriter,
  useTypedSearchText,
} from "./use-search-params-writer";

afterEach(() => {
  cleanup();
});

function SearchParamsProbe() {
  const { replaceSearchParams, searchParams, writeSearchParams } =
    useSearchParamsWriter();

  return (
    <div>
      <button
        onClick={() => writeSearchParams((params) => params.set("type", "a"))}
        type="button"
      >
        set type
      </button>
      <button
        onClick={() => replaceSearchParams((params) => params.set("page", "2"))}
        type="button"
      >
        replace page
      </button>
      <button
        onClick={() => writeSearchParams((params) => params.set("goal", "b"))}
        type="button"
      >
        set goal
      </button>
      <button
        onClick={() => writeSearchParams((params) => params.delete("type"))}
        type="button"
      >
        clear type
      </button>
      <p>search: {searchParams.toString()}</p>
    </div>
  );
}

function renderProbe(url = "/") {
  const router = createMemoryRouter(
    [{ Component: SearchParamsProbe, path: "/" }],
    { initialEntries: [url] },
  );

  return { ...render(<RouterProvider router={router} />), router };
}

describe("search params writer", () => {
  it("writes a revision into the URL", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderProbe();

    // act
    await user.click(screen.getByRole("button", { name: "set type" }));

    // assert
    expect(router.state.location.search).toBe("?type=a");
  });

  it("leaves the URL alone when a revision changes nothing", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderProbe("/?goal=b");
    const originalKey = router.state.location.key;

    // act
    await user.click(screen.getByRole("button", { name: "clear type" }));

    // assert
    expect(router.state.location.search).toBe("?goal=b");
    expect(router.state.location.key).toBe(originalKey);
  });

  it("builds a second revision on the first when both land in one render", async () => {
    // arrange
    const { router } = renderProbe();

    await screen.findByRole("button", { name: "set type" });

    // act
    // `fireEvent` rather than `userEvent`: the point is two revisions reaching
    // React in one batch, which awaited interactions never produce.
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "set type" }));
      fireEvent.click(screen.getByRole("button", { name: "set goal" }));
    });

    // assert
    expect(router.state.location.search).toBe("?type=a&goal=b");
  });

  it("accepts the same revision again after a navigation was interrupted", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderProbe();

    await screen.findByRole("button", { name: "set type" });

    // act
    // The interruption settles on the search the revision started from, so the
    // URL never registers that anything happened.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "set type" }));
      await router.navigate("/");
    });
    expect(router.state.location.search).toBe("");

    await user.click(screen.getByRole("button", { name: "set type" }));

    // assert
    expect(router.state.location.search).toBe("?type=a");
  });
});

describe("search params replacer", () => {
  it("writes a revision into the URL without stacking a history entry", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderProbe();
    const entriesBefore = router.state.location.key;

    // act
    await user.click(screen.getByRole("button", { name: "replace page" }));

    // assert
    expect(router.state.location.search).toBe("?page=2");
    expect(router.state.location.key).not.toBe(entriesBefore);
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("leaves the URL alone when a replacement changes nothing", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderProbe("/?page=2");
    const originalKey = router.state.location.key;

    // act
    await user.click(screen.getByRole("button", { name: "replace page" }));

    // assert
    expect(router.state.location.search).toBe("?page=2");
    expect(router.state.location.key).toBe(originalKey);
  });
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
