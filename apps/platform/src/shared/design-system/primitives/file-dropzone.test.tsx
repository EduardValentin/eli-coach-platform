// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Camera } from "lucide-react";
import { createRef, type ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FileDropzone, FilePickerButton } from "./file-dropzone";

afterEach(() => {
  cleanup();
});

const ACCEPT = ".pdf,application/pdf";

const PROMPT = "Drop a file here or choose one";

const HINT = "PDF up to 25 MB";

function pdfNamed(name: string): File {
  return new File(["%PDF-1.7"], name, { type: "application/pdf" });
}

function dragOut(zone: HTMLElement, { towards }: { towards: Element }) {
  fireEvent(
    zone,
    new MouseEvent("dragleave", { bubbles: true, relatedTarget: towards }),
  );
}

type SingleFileDropzoneProps = Extract<
  ComponentProps<typeof FileDropzone>,
  { multiple?: false }
>;

function renderDropzone(overrides: Partial<SingleFileDropzoneProps> = {}) {
  const onFileChosen = vi.fn();
  render(
    <>
      <FileDropzone
        accept={ACCEPT}
        hint={HINT}
        onFileChosen={onFileChosen}
        prompt={PROMPT}
        {...overrides}
      />
      <p id="file-error">That file is too large.</p>
    </>,
  );

  return {
    onFileChosen,
    input: screen.getByLabelText(PROMPT),
    zone: screen.getByText(PROMPT).closest("label") as HTMLLabelElement,
  };
}

describe("FileDropzone", () => {
  it("hands its file input to a ref, so a caller can focus the picker", () => {
    // arrange
    const picker = createRef<HTMLInputElement>();

    // act
    const { input } = renderDropzone({ ref: picker });

    // assert
    expect(picker.current).toBe(input);
  });

  it("names its file input by the prompt and describes it by the hint", () => {
    // arrange
    // act
    const { input } = renderDropzone();

    // assert
    expect(input).toHaveAttribute("type", "file");
    expect(input).toHaveAttribute("accept", ACCEPT);
    expect(input).toHaveAccessibleDescription(HINT);
    expect(input).toHaveClass("sr-only");
  });

  it("adds a field problem to the hint in the input's description", () => {
    // arrange
    // act
    const { input } = renderDropzone({
      "aria-describedby": "file-error",
      "aria-invalid": true,
    });

    // assert
    expect(input).toHaveAccessibleDescription(
      `${HINT} That file is too large.`,
    );
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("reports the picked file and clears the input so the same file can be picked again", async () => {
    // arrange
    const user = userEvent.setup();
    const { input, onFileChosen } = renderDropzone();
    const plan = pdfNamed("plan.pdf");

    // act
    await user.upload(input, plan);

    // assert
    expect(onFileChosen).toHaveBeenCalledExactlyOnceWith(plan);
    expect(input).toHaveValue("");
  });

  it("is reached from the keyboard and draws the shared focus ring on the zone", async () => {
    // arrange
    const user = userEvent.setup();
    const { input, zone } = renderDropzone();

    // act
    await user.tab();

    // assert
    expect(input).toHaveFocus();
    expect(zone).toHaveAttribute("data-chip-control");
  });

  it("shows the dragging state while a file is held over it", () => {
    // arrange
    const { zone } = renderDropzone();

    // act
    fireEvent.dragEnter(zone);

    // assert
    expect(zone).toHaveAttribute("data-dragging");
    expect(zone).toHaveClass(
      "border-primary",
      "bg-primary-soft",
      "hover:bg-primary-soft",
    );
    expect(zone).not.toHaveClass("border-control-border-soft");
  });

  it("keeps the dragging state while the file moves over its own content", () => {
    // arrange
    const { zone } = renderDropzone();
    fireEvent.dragEnter(zone);

    // act
    dragOut(zone, { towards: screen.getByText(HINT) });

    // assert
    expect(zone).toHaveAttribute("data-dragging");
  });

  it("drops the dragging state when the file leaves the zone", () => {
    // arrange
    const { zone } = renderDropzone();
    fireEvent.dragEnter(zone);

    // act
    dragOut(zone, { towards: document.body });

    // assert
    expect(zone).not.toHaveAttribute("data-dragging");
    expect(zone).toHaveClass("border-control-border-soft");
  });

  it("reports only the first of several dropped files", () => {
    // arrange
    const { onFileChosen, zone } = renderDropzone();
    const first = pdfNamed("first.pdf");
    fireEvent.dragOver(zone);

    // act
    fireEvent.drop(zone, {
      dataTransfer: { files: [first, pdfNamed("second.pdf")] },
    });

    // assert
    expect(onFileChosen).toHaveBeenCalledExactlyOnceWith(first);
    expect(zone).not.toHaveAttribute("data-dragging");
  });

  it("hands over every file picked at once, in order, when it takes several", async () => {
    // arrange
    const user = userEvent.setup();
    const onFilesChosen = vi.fn();
    render(
      <FileDropzone
        accept={ACCEPT}
        hint={HINT}
        multiple
        onFilesChosen={onFilesChosen}
        prompt={PROMPT}
      />,
    );
    const input = screen.getByLabelText(PROMPT);
    const files = [pdfNamed("a.pdf"), pdfNamed("b.pdf"), pdfNamed("c.pdf")];

    // act
    await user.upload(input, files);

    // assert
    expect(input).toHaveAttribute("multiple");
    expect(onFilesChosen).toHaveBeenCalledExactlyOnceWith(files);
  });

  it("hands over every dropped file when it takes several", () => {
    // arrange
    const onFilesChosen = vi.fn();
    render(
      <FileDropzone
        accept={ACCEPT}
        hint={HINT}
        multiple
        onFilesChosen={onFilesChosen}
        prompt={PROMPT}
      />,
    );
    const zone = screen.getByText(PROMPT).closest("label") as HTMLLabelElement;
    const files = [pdfNamed("a.pdf"), pdfNamed("b.pdf")];

    // act
    fireEvent.drop(zone, { dataTransfer: { files } });

    // assert
    expect(onFilesChosen).toHaveBeenCalledExactlyOnceWith(files);
  });

  it("hands over only the first dropped file and takes one pick when it takes one", () => {
    // arrange
    const { input, onFileChosen, zone } = renderDropzone();
    const first = pdfNamed("first.pdf");

    // act
    fireEvent.drop(zone, {
      dataTransfer: { files: [first, pdfNamed("second.pdf")] },
    });

    // assert
    expect(input).not.toHaveAttribute("multiple");
    expect(onFileChosen).toHaveBeenCalledExactlyOnceWith(first);
  });

  it("takes nothing while disabled", () => {
    // arrange
    const { input, onFileChosen, zone } = renderDropzone({ disabled: true });

    // act
    fireEvent.dragEnter(zone);
    const draggingOver = zone.hasAttribute("data-dragging");
    const dropAllowed = fireEvent.drop(zone, {
      dataTransfer: { files: [pdfNamed("a.pdf")] },
    });

    // assert
    expect(dropAllowed).toBe(false);
    expect(input).toBeDisabled();
    expect(draggingOver).toBe(false);
    expect(onFileChosen).not.toHaveBeenCalled();
    expect(zone).toHaveClass("cursor-not-allowed", "opacity-60");
    expect(zone).not.toHaveClass("cursor-pointer", "hover:bg-surface-muted");
  });

  it("frames the zone in the quiet dashed field look at rest", () => {
    // arrange
    // act
    const { zone } = renderDropzone();

    // assert
    expect(zone).toHaveClass(
      "flex",
      "cursor-pointer",
      "flex-col",
      "items-center",
      "gap-2",
      "rounded-field",
      "border",
      "border-dashed",
      "border-control-border-soft",
      "bg-surface-quiet",
      "px-4",
      "py-8",
      "text-center",
      "transition-colors",
      "hover:bg-surface-muted",
    );
  });

  it("outlines the zone in the danger colour while the field has a problem", () => {
    // arrange
    // act
    const { zone } = renderDropzone({ "aria-invalid": true });

    // assert
    expect(zone).toHaveClass("border-feedback-danger");
    expect(zone).not.toHaveClass("border-control-border-soft");
  });
});

describe("FilePickerButton", () => {
  function renderPicker() {
    const onFileChosen = vi.fn();
    render(
      <FilePickerButton accept={ACCEPT} onFileChosen={onFileChosen}>
        Replace
      </FilePickerButton>,
    );

    return { onFileChosen, input: screen.getByLabelText("Replace") };
  }

  it("is a file input named by its visible text, inside an outline extra-small button", () => {
    // arrange
    // act
    const { input } = renderPicker();

    // assert
    const button = input.closest("label");
    expect(input).toHaveAttribute("type", "file");
    expect(input).toHaveAttribute("accept", ACCEPT);
    expect(button).toHaveAttribute("data-chip-control");
    expect(button).toHaveClass(
      "cursor-pointer",
      "border-control-border-soft",
      "h-(--size-control-xs)",
      "rounded-field",
    );
  });

  it("reports the picked file and clears the input", async () => {
    // arrange
    const user = userEvent.setup();
    const { input, onFileChosen } = renderPicker();
    const plan = pdfNamed("plan.pdf");

    // act
    await user.upload(input, plan);

    // assert
    expect(onFileChosen).toHaveBeenCalledExactlyOnceWith(plan);
    expect(input).toHaveValue("");
  });
  it("grows to the small size and leads with its icon when asked", () => {
    // arrange, act
    render(
      <FilePickerButton
        accept={ACCEPT}
        icon={Camera}
        onFileChosen={vi.fn()}
        size="sm"
      >
        Upload picture
      </FilePickerButton>,
    );

    // assert
    const button = screen.getByLabelText("Upload picture").closest("label");
    expect(button).toHaveClass("h-(--size-control-sm)");
    expect(button).not.toHaveClass("h-(--size-control-xs)");
    const icon = button?.querySelector("svg");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon?.nextElementSibling).toHaveTextContent("Upload picture");
  });
});
