import { Upload, type LucideIcon } from "lucide-react";
import {
  useId,
  useState,
  type ChangeEvent,
  type DragEvent,
  type Ref,
} from "react";

import { cn } from "../lib/cn";
import { describedByOf } from "../lib/described-by";
import { buttonVariants } from "./button";

type PickerCommon = {
  accept: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

type FilePickerProps = PickerCommon & {
  onFileChosen: (file: File) => void;
};

type HiddenFileInputProps = PickerCommon & {
  onFilesPicked: (files: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  ref?: Ref<HTMLInputElement>;
  hintId?: string;
  label?: string;
  labelledBy?: string;
};

function takeChosenFiles(event: ChangeEvent<HTMLInputElement>): File[] {
  const files = Array.from(event.target.files ?? []);
  event.target.value = "";

  return files;
}

function HiddenFileInput(props: HiddenFileInputProps) {
  return (
    <input
      accept={props.accept}
      aria-describedby={describedByOf(props.hintId, props["aria-describedby"])}
      aria-invalid={props["aria-invalid"]}
      aria-label={props.label}
      aria-labelledby={props.labelledBy}
      className="sr-only"
      disabled={props.disabled}
      multiple={props.multiple}
      onChange={(event) => {
        const files = takeChosenFiles(event);
        if (files.length > 0) props.onFilesPicked(files);
      }}
      ref={props.ref}
      type="file"
    />
  );
}

type FileDropzoneProps = PickerCommon & {
  prompt: string;
  hint: string;
  disabled?: boolean;
  ref?: Ref<HTMLInputElement>;
} & (
    | { multiple?: false; onFileChosen: (file: File) => void }
    | { multiple: true; onFilesChosen: (files: File[]) => void }
  );

export function FileDropzone({
  prompt,
  hint,
  disabled = false,
  ...picker
}: FileDropzoneProps) {
  const promptId = useId();
  const hintId = useId();
  const [draggingOver, setDragging] = useState(false);
  const dragging = draggingOver && !disabled;
  const invalid = picker["aria-invalid"] === true;

  const hand = (files: File[]) => {
    if (picker.multiple) {
      picker.onFilesChosen(files);
      return;
    }
    const [first] = files;
    if (first) picker.onFileChosen(first);
  };

  const allowDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (disabled) {
      event.dataTransfer.dropEffect = "none";
      return;
    }
    setDragging(true);
  };

  const leave = (event: DragEvent<HTMLLabelElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    setDragging(false);
  };

  const drop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (disabled) return;
    setDragging(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) hand(files);
  };

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- dropping is a pointer shortcut; the file input inside is the keyboard path
    <label
      className={cn(
        "flex flex-col items-center gap-2 rounded-field border border-dashed bg-surface-quiet px-4 py-8 text-center transition-colors",
        {
          "cursor-not-allowed opacity-60": disabled,
          "cursor-pointer hover:bg-surface-muted": !disabled,
          "border-control-border-soft": !dragging && !invalid,
          "border-feedback-danger": !dragging && invalid,
          "border-primary bg-primary-soft hover:bg-primary-soft": dragging,
        },
      )}
      data-chip-control=""
      data-dragging={dragging ? "" : undefined}
      onDragEnter={allowDrop}
      onDragLeave={leave}
      onDragOver={allowDrop}
      onDrop={drop}
    >
      <HiddenFileInput
        accept={picker.accept}
        aria-describedby={picker["aria-describedby"]}
        aria-invalid={picker["aria-invalid"]}
        disabled={disabled}
        hintId={hintId}
        labelledBy={promptId}
        multiple={picker.multiple}
        onFilesPicked={hand}
        ref={picker.ref}
      />
      <span
        aria-hidden="true"
        className="flex size-10 items-center justify-center rounded-full bg-surface-base text-text-secondary shadow-card"
      >
        <Upload className="size-5" />
      </span>
      <span className="text-sm font-medium text-text-primary" id={promptId}>
        {prompt}
      </span>
      <span className="text-sm text-text-secondary" id={hintId}>
        {hint}
      </span>
    </label>
  );
}

type FilePickerButtonSize = "xs" | "sm";

type FilePickerButtonProps = FilePickerProps & {
  children: string;
  size?: FilePickerButtonSize;
  icon?: LucideIcon;
};

export function FilePickerButton({
  children,
  size = "xs",
  icon: Icon,
  ...picker
}: FilePickerButtonProps) {
  return (
    <label
      className={buttonVariants({
        className: "cursor-pointer",
        size,
        variant: "outline",
      })}
      data-chip-control=""
    >
      <HiddenFileInput
        accept={picker.accept}
        aria-describedby={picker["aria-describedby"]}
        aria-invalid={picker["aria-invalid"]}
        label={children}
        onFilesPicked={([first]) => {
          if (first) picker.onFileChosen(first);
        }}
      />
      {Icon && <Icon aria-hidden="true" size={16} />}
      <span aria-hidden="true">{children}</span>
    </label>
  );
}
