// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, data, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useSettledRequest } from "./use-settled-request";

type Outcome = { status: "saved" | "refused" | "failed" };

const PAGE_ROUTE_ID = "page";

const HTTP_STATUS: Record<Outcome["status"], number> = {
  saved: 200,
  refused: 422,
  failed: 500,
};

afterEach(() => {
  cleanup();
});

function renderProbe(answer: () => Promise<Outcome["status"]>) {
  const onSettled = vi.fn<(outcome: Outcome, namesRead: unknown) => void>();
  const stored = { names: "Oats" };
  const action = vi.fn(async () => {
    const status = await answer();
    stored.names = "Oats, Rice";

    return data({ status }, HTTP_STATUS[status]);
  });

  function Probe() {
    const { pending, send } = useSettledRequest<Outcome>({
      onSettled: (outcome) =>
        onSettled(outcome, router.state.loaderData[PAGE_ROUTE_ID]),
      outcomeOf: (received) => received as Outcome,
      staleStatuses: ["refused"],
    });

    return (
      <>
        <button
          onClick={() =>
            send({ name: "Rice" }, { action: "/foods", method: "post" })
          }
          type="button"
        >
          Save
        </button>
        <p>{pending ? "Pending" : "Idle"}</p>
      </>
    );
  }

  const router = createMemoryRouter([
    {
      Component: Probe,
      id: PAGE_ROUTE_ID,
      loader: () => stored.names,
      path: "/",
    },
    { action, path: "/foods" },
  ]);
  render(<RouterProvider router={router} />);

  return { action, onSettled, user: userEvent.setup() };
}

async function save(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: "Save" }));
}

describe("useSettledRequest", () => {
  it.each(["saved", "refused"] as const)(
    "hands over a %s outcome after the page was read again",
    async (status) => {
      // arrange
      const { onSettled, user } = renderProbe(async () => status);

      // act
      await save(user);

      // assert
      await waitFor(() =>
        expect(onSettled).toHaveBeenCalledExactlyOnceWith(
          { status },
          "Oats, Rice",
        ),
      );
    },
  );

  it("does not read the page again for a refusal the caller does not call stale", async () => {
    // arrange
    const { onSettled, user } = renderProbe(async () => "failed");

    // act
    await save(user);

    // assert
    await waitFor(() =>
      expect(onSettled).toHaveBeenCalledExactlyOnceWith(
        { status: "failed" },
        "Oats",
      ),
    );
  });

  it("settles each of two equal answers", async () => {
    // arrange
    const { onSettled, user } = renderProbe(async () => "refused");
    await save(user);
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));

    // act
    await save(user);

    // assert
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(2));
  });

  it("is pending and sends nothing more until the answer settles", async () => {
    // arrange
    let release: (status: Outcome["status"]) => void = () => {};
    const answered = new Promise<Outcome["status"]>((resolve) => {
      release = resolve;
    });
    const { action, onSettled, user } = renderProbe(() => answered);
    await save(user);
    expect(await screen.findByText("Pending")).toBeInTheDocument();

    // act
    await save(user);
    release("saved");

    // assert
    expect(await screen.findByText("Idle")).toBeInTheDocument();
    expect(action).toHaveBeenCalledOnce();
    expect(onSettled).toHaveBeenCalledOnce();
  });
});
