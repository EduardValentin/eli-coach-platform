import { appUrl } from "~/shared/http/base-path";
import { cn } from "~/shared/design-system/lib";
import { Lightbox, type LightboxPhoto } from "~/shared/design-system/overlays";
import {
  FileRow,
  FileSize,
  linkVariants,
} from "~/shared/design-system/primitives";
import { FileImage, FileText } from "lucide-react";
import { type ReactNode, useState } from "react";

import type { SentCheckInFormFileView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";
import { checkInFormAttachmentPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";

import { FILE_NAME_CONTROL_CLASS } from "./file-name-control";
import { SENT_FORM_COPY } from "./sent-form-copy";
import { type SentFormLayout, SentFormSection } from "./sent-form-section";

const COPY = SENT_FORM_COPY;

const NAME_CLASS = cn(
  linkVariants({ variant: "underlined" }),
  FILE_NAME_CONTROL_CLASS,
  "my-0 inline-block py-0 after:absolute after:inset-0",
);

function addressOf(file: SentCheckInFormFileView): string {
  return appUrl(checkInFormAttachmentPath(file.id));
}

function SentFileName({
  file,
  onOpen,
}: {
  file: SentCheckInFormFileView;
  onOpen: (key: string) => void;
}) {
  const label = (
    <>
      <span>{file.name}</span>
      <span className="sr-only">{COPY.fileActions[file.kind]}</span>
    </>
  );

  if (file.kind === "pdf") {
    return (
      <a
        className={NAME_CLASS}
        data-focus-inset
        download
        href={addressOf(file)}
      >
        {label}
      </a>
    );
  }

  return (
    <button
      className={NAME_CLASS}
      data-focus-inset
      onClick={() => onOpen(file.id)}
      type="button"
    >
      {label}
    </button>
  );
}

export function SentFormFiles({
  files,
  photosPrivacy,
  fileAction,
  ...layout
}: SentFormLayout & {
  files: readonly SentCheckInFormFileView[];
  photosPrivacy: string;
  fileAction?: (file: SentCheckInFormFileView) => ReactNode;
}) {
  const [openPhoto, setOpenPhoto] = useState<string | null>(null);
  const photos: LightboxPhoto[] = files
    .filter((file) => file.kind === "image")
    .map((file) => ({
      key: file.id,
      src: addressOf(file),
      alt: file.name,
      label: file.name,
    }));

  return (
    <SentFormSection {...layout} title={COPY.sections.logPages}>
      {(headingId) =>
        files.length === 0 ? (
          <p className="text-sm text-text-secondary">{COPY.noLogPages}</p>
        ) : (
          <>
            <ul aria-labelledby={headingId} className="space-y-2">
              {files.map((file) => (
                <li key={file.id} className="relative">
                  <FileRow
                    action={fileAction?.(file)}
                    name={<SentFileName file={file} onOpen={setOpenPhoto} />}
                    preview={
                      file.kind === "pdf" ? (
                        <FileText className="size-5" />
                      ) : (
                        <FileImage className="size-5" />
                      )
                    }
                    status={<FileSize sizeBytes={file.sizeBytes} />}
                  />
                </li>
              ))}
            </ul>
            <Lightbox
              currentKey={openPhoto}
              description={photosPrivacy}
              labels={COPY.viewer}
              onCurrentKeyChange={setOpenPhoto}
              photos={photos}
            />
          </>
        )
      }
    </SentFormSection>
  );
}
