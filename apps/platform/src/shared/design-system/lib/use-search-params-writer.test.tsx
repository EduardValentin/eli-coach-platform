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
import {
  createMemoryRouter,
  Outlet,
  RouterProvider,
  useFetcher,
  useLoaderData,
} from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { useSearchParamsWriter } from "./use-search-params-writer";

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

function SubmittingListingProbe() {
  const { savedCount } = useLoaderData<{ savedCount: number }>();
  const { replaceSearchParams } = useSearchParamsWriter();
  const fetcher = useFetcher();

  return (
    <div>
      <button
        onClick={() =>
          void fetcher.submit(null, { action: "/save", method: "post" })
        }
        type="button"
      >
        save
      </button>
      <button
        onClick={() => replaceSearchParams((params) => params.set("tab", "b"))}
        type="button"
      >
        show tab b
      </button>
      <p>saved: {savedCount}</p>
      <p>save answered: {String(fetcher.data !== undefined)}</p>
    </div>
  );
}

function renderSubmittingListing() {
  let savedCount = 0;
  let heldReads: Promise<void> | null = null;
  let releaseReads = () => {};
  const router = createMemoryRouter(
    [
      {
        Component: Outlet,
        children: [
          {
            Component: SubmittingListingProbe,
            loader: () => {
              const answer = { savedCount };

              return heldReads?.then(() => answer) ?? answer;
            },
            path: "/",
            shouldRevalidate: ({
              currentUrl,
              defaultShouldRevalidate,
              nextUrl,
            }) =>
              currentUrl.search === nextUrl.search && defaultShouldRevalidate,
          },
          {
            action: () => {
              savedCount += 1;
              heldReads = new Promise<void>((resolve) => {
                releaseReads = resolve;
              });

              return { saved: true };
            },
            path: "/save",
          },
        ],
        loader: () => null,
      },
    ],
    { initialEntries: ["/"] },
  );

  render(<RouterProvider router={router} />);

  return {
    releaseReads: () =>
      act(async () => {
        heldReads = null;
        releaseReads();
      }),
    router,
  };
}

describe("a revision made while a submission is answered", () => {
  it("reads the page again once the submission settles, for a page that skips reading on its own parameters", async () => {
    // arrange
    const user = userEvent.setup();
    const { releaseReads } = renderSubmittingListing();

    // act
    await user.click(await screen.findByRole("button", { name: "save" }));
    await screen.findByText("save answered: true");
    await user.click(screen.getByRole("button", { name: "show tab b" }));
    await releaseReads();

    // assert
    expect(await screen.findByText("saved: 1")).toBeInTheDocument();
  });
});
