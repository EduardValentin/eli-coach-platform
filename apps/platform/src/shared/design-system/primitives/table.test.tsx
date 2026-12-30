// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableMessage,
  TableRow,
  type TableSort,
  type TableStackArea,
} from "./table";

afterEach(() => {
  cleanup();
});

function RosterTable(props: { onSort?: () => void; sort?: TableSort }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {props.sort ? (
            <TableHead onSort={props.onSort ?? vi.fn()} sort={props.sort}>
              Client
            </TableHead>
          ) : (
            <TableHead>Client</TableHead>
          )}
          <TableHead>Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Ana Popescu</TableCell>
          <TableCell>View details</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

const LEDGER_COLUMNS = ["Email", "Promo", "Signed up", "Status"];

const LEDGER_CELLS: readonly { area: TableStackArea; text: string }[] = [
  { area: "primary", text: "ana.popescu@example.com" },
  { area: "meta", text: "Launch waitlist" },
  { area: "meta", text: "Dec 12, 2026" },
  { area: "aside", text: "Reduced price" },
];

function StackedLedger() {
  return (
    <Table layout="stack-below-md">
      <TableHeader>
        <TableRow>
          {LEDGER_COLUMNS.map((column) => (
            <TableHead key={column}>{column}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          {LEDGER_CELLS.map((cell) => (
            <TableCell key={cell.text} stackArea={cell.area}>
              {cell.text}
            </TableCell>
          ))}
        </TableRow>
      </TableBody>
    </Table>
  );
}

function StackedTableWithUnplacedCell() {
  return (
    <Table layout="stack-below-md">
      <TableBody>
        <TableRow>
          <TableCell colSpan={4}>No promo sign-ups yet</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

function cellWithText(text: string) {
  return screen.getByText(text, { exact: false, selector: "td" });
}

describe("Table", () => {
  it("reads as a native table of column headers, rows and cells", () => {
    // arrange, act
    render(<RosterTable />);

    // assert
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader")).toHaveLength(2);
    expect(within(table).getAllByRole("row")).toHaveLength(2);
    expect(
      within(table).getByRole("cell", { name: "Ana Popescu" }),
    ).toBeInTheDocument();
  });

  it("scrolls a wide table sideways inside its own frame", () => {
    // arrange, act
    render(<RosterTable />);

    // assert
    expect(screen.getByRole("table").parentElement).toHaveClass(
      "overflow-x-auto",
    );
  });

  it("leaves a column without a sort as a plain header", () => {
    // arrange, act
    render(<RosterTable />);

    // assert
    const header = screen.getByRole("columnheader", { name: "Client" });
    expect(header).not.toHaveAttribute("aria-sort");
    expect(within(header).queryByRole("button")).not.toBeInTheDocument();
  });

  it.each<TableSort>(["ascending", "descending", "none"])(
    "announces a %s sort on its column header",
    (sort) => {
      // arrange, act
      render(<RosterTable sort={sort} />);

      // assert
      expect(
        screen.getByRole("columnheader", { name: "Client" }),
      ).toHaveAttribute("aria-sort", sort);
    },
  );

  it("names the sort button after its column", () => {
    // arrange, act
    render(<RosterTable sort="none" />);

    // assert
    expect(screen.getByRole("button", { name: "Client" })).toBeInTheDocument();
  });

  it("sorts when the header button is pressed", async () => {
    // arrange
    const user = userEvent.setup();
    const onSort = vi.fn();
    render(<RosterTable onSort={onSort} sort="ascending" />);

    // act
    await user.click(screen.getByRole("button", { name: "Client" }));

    // assert
    expect(onSort).toHaveBeenCalledTimes(1);
  });

  it("sorts from the keyboard", async () => {
    // arrange
    const user = userEvent.setup();
    const onSort = vi.fn();
    render(<RosterTable onSort={onSort} sort="none" />);

    // act
    await user.tab();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");

    // assert
    expect(screen.getByRole("button", { name: "Client" })).toHaveFocus();
    expect(onSort).toHaveBeenCalledTimes(2);
  });

  it("marks the sorted column in the interaction colour", () => {
    // arrange, act
    render(<RosterTable sort="descending" />);

    // assert
    expect(screen.getByText("Client")).toHaveClass("text-primary");
  });

  it("keeps an unsorted column's label in the header ink", () => {
    // arrange, act
    render(<RosterTable sort="none" />);

    // assert
    expect(screen.getByText("Client")).not.toHaveClass("text-primary");
  });

  it("gives a message one cell across every column", () => {
    // arrange, act
    render(
      <Table>
        <TableBody>
          <TableMessage colSpan={9}>No foods match</TableMessage>
        </TableBody>
      </Table>,
    );

    // assert
    expect(screen.getAllByRole("row")).toHaveLength(1);
    expect(
      screen.getByRole("cell", { name: "No foods match" }),
    ).toHaveAttribute("colspan", "9");
  });

  it("keeps a message in view at the width of the scrolling container", () => {
    // arrange, act
    render(
      <Table>
        <TableBody>
          <TableMessage colSpan={9}>No foods match</TableMessage>
        </TableBody>
      </Table>,
    );

    // assert
    const message = screen.getByText("No foods match");
    expect(message).toHaveClass("sticky left-0 w-[100cqw]");
    expect(message).toHaveAttribute("data-slot", "table-message");
    expect(message.closest("[data-slot=table-container]")).toHaveClass(
      "has-[[data-slot=table-message]]:@container",
    );
  });

  it("narrows the side padding of a compact column and still announces its sort", () => {
    // arrange, act
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead onSort={vi.fn()} sort="ascending" spacing="compact">
              Protein
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell spacing="compact">31 g</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    // assert
    const head = screen.getByRole("columnheader", { name: "Protein" });
    const cell = screen.getByRole("cell", { name: "31 g" });
    expect(head).toHaveAttribute("aria-sort", "ascending");
    [head, cell].forEach((part) => {
      expect(part).toHaveClass("px-3");
      expect(part).not.toHaveClass("px-6");
      expect(part).not.toHaveAttribute("spacing");
    });
  });

  it("keeps the default table free of roles and stack hooks", () => {
    // arrange, act
    render(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell stackArea="primary">ana.popescu@example.com</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    // assert
    const table = screen.getByRole("table");
    expect(table).not.toHaveAttribute("role");
    expect(table).not.toHaveAttribute("data-layout");
    const cell = cellWithText("ana.popescu@example.com");
    expect(cell).not.toHaveAttribute("role");
    expect(cell).not.toHaveAttribute("data-stack-area");
    expect(cell).not.toHaveClass("max-md:p-0");
    expect(
      document.querySelector('[data-slot="table-stack-separator"]'),
    ).toBeNull();
  });

  it("reads as a table of column headers, rows and cells while stacked", () => {
    // arrange, act
    render(<StackedLedger />);

    // assert
    const table = screen.getByRole("table");
    expect(table).toHaveAttribute("data-layout", "stack-below-md");
    expect(table).toHaveAttribute("role", "table");
    const parts = [
      ...screen.getAllByRole("rowgroup"),
      ...screen.getAllByRole("row"),
      ...screen.getAllByRole("columnheader"),
      ...screen.getAllByRole("cell"),
    ];
    expect(screen.getAllByRole("rowgroup")).toHaveLength(2);
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(
      screen.getAllByRole("columnheader").map((head) => head.textContent),
    ).toEqual(LEDGER_COLUMNS);
    expect(screen.getAllByRole("cell")).toHaveLength(4);
    parts.forEach((part) => expect(part).toHaveAttribute("role"));
  });

  it("hides the header row from sight but not from screen readers below md", () => {
    // arrange, act
    render(<StackedLedger />);

    // assert
    expect(document.querySelector("thead")).toHaveClass("max-md:sr-only");
    LEDGER_COLUMNS.forEach((column) =>
      expect(
        screen.getByRole("columnheader", { name: column }),
      ).toBeInTheDocument(),
    );
  });

  it("places each cell in its stack area", () => {
    // arrange, act
    render(<StackedLedger />);

    // assert
    expect(
      screen
        .getAllByRole("cell")
        .map((cell) => cell.getAttribute("data-stack-area")),
    ).toEqual(LEDGER_CELLS.map((cell) => cell.area));
  });

  it("counts a cell with no stackArea as full", () => {
    // arrange, act
    render(<StackedTableWithUnplacedCell />);

    // assert
    const cell = screen.getByRole("cell");
    expect(cell).toHaveAttribute("data-stack-area", "full");
    expect(cell).toHaveClass("max-md:basis-full", "max-md:p-0");
  });

  it("draws a separator before a meta cell that assistive technology does not read", () => {
    // arrange, act
    render(<StackedLedger />);

    // assert
    const [primary, promo, date, aside] = screen.getAllByRole("cell");
    [promo, date].forEach((meta) => {
      const separator = meta?.firstElementChild;
      expect(separator?.tagName).toBe("SPAN");
      expect(separator).toHaveAttribute("aria-hidden", "true");
      expect(separator?.textContent).toBe(" · ");
    });
    [primary, aside].forEach((cell) =>
      expect(
        cell?.querySelector('[data-slot="table-stack-separator"]'),
      ).toBeNull(),
    );
  });

  it("lets a long primary text break and keeps the aside whole", () => {
    // arrange, act
    render(<StackedLedger />);

    // assert
    const [primary, , , aside] = screen.getAllByRole("cell");
    expect(primary).toHaveClass("max-md:break-all", "max-md:min-w-0");
    expect(aside).toHaveClass("max-md:flex-none", "max-md:whitespace-nowrap");
  });
});
