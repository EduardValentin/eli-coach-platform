import { appUrl } from "~/shared/http/base-path";
import { cn, usePreviewUrl } from "~/shared/design-system/lib";
import { Lightbox } from "~/shared/design-system/overlays";
import {
  Button,
  FileRow,
  FileSize,
  IconActionButton,
  InlineProblem,
  ItemVisual,
  linkVariants,
  Progress,
} from "~/shared/design-system/primitives";
import { FileImage, FileText, X } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useFetcher } from "react-router";

import { attachmentNotFoundSchema } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";
import { checkInFormAttachmentPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { FILE_NAME_CONTROL_CLASS } from "~/bounded-contexts/programs/check-in-forms/ui/shared/sent-form/file-name-control";

import { CHECK_IN_FORM_COPY } from "../check-in-form-copy";
import type { LogPage } from "./log-page-list";

type LogPageRowProps = {
  page: LogPage;
  uploadFraction: number;
  disabled: boolean;
  onLeave: (key: string) => void;
  onRetry: (key: string) => void;
  onRemovalStarted: (key: string) => void;
  onRemovalFailed: (key: string) => void;
  removeRef: (button: HTMLButtonElement | null) => void;
};

type RemovalCallbacks = Pick<
  LogPageRowProps,
  "onLeave" | "onRemovalStarted" | "onRemovalFailed"
>;

type AddedPage = LogPage & { attachment: NonNullable<LogPage["attachment"]> };

const COPY = CHECK_IN_FORM_COPY.logPages;

const PDF_TYPE = "application/pdf";

function isPdf(page: LogPage): boolean {
  return page.attachment
    ? page.attachment.kind === "pdf"
    : page.file?.type === PDF_TYPE;
}

function addedOf(page: LogPage): AddedPage | null {
  return (page.state === "added" || page.state === "removing") &&
    page.attachment
    ? { ...page, attachment: page.attachment }
    : null;
}

function addressOf(page: AddedPage): string {
  return appUrl(checkInFormAttachmentPath(page.attachment.id));
}

function PhotoPreview({ name, src }: { name: string; src?: string }) {
  return (
    <ItemVisual
      className="size-full"
      icon={FileImage}
      iconSize={20}
      name={name}
      photo={src ? { src, alt: "" } : undefined}
    />
  );
}

function PickedPhotoPreview({ file, name }: { file: File; name: string }) {
  return <PhotoPreview name={name} src={usePreviewUrl(file)} />;
}

function LogPagePreview({ page }: { page: LogPage }) {
  if (isPdf(page)) return <FileText className="size-5" />;
  if (page.state === "refused") return <FileImage className="size-5" />;
  if (page.file) {
    return <PickedPhotoPreview file={page.file} name={page.name} />;
  }

  return (
    <PhotoPreview
      name={page.name}
      src={appUrl(checkInFormAttachmentPath(page.attachmentId))}
    />
  );
}

function PhotoName({ id, page }: { id: string; page: AddedPage }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        className={cn(
          linkVariants({ variant: "underlined" }),
          FILE_NAME_CONTROL_CLASS,
        )}
        id={id}
        onClick={() => setOpen(true)}
        type="button"
      >
        {page.name}
      </button>
      <Lightbox
        currentKey={open ? page.attachment.id : null}
        description={COPY.lightbox.description}
        labels={COPY.lightbox}
        onCurrentKeyChange={(key) => setOpen(key !== null)}
        photos={[
          {
            key: page.attachment.id,
            src: addressOf(page),
            alt: page.name,
            label: page.name,
          },
        ]}
      />
    </>
  );
}

function LogPageName({ id, page }: { id: string; page: LogPage }) {
  const added = addedOf(page);
  if (!added) return <span id={id}>{page.name}</span>;
  if (added.attachment.kind === "image") {
    return <PhotoName id={id} page={added} />;
  }

  return (
    <a
      className={cn(
        linkVariants({ variant: "underlined" }),
        FILE_NAME_CONTROL_CLASS,
      )}
      download
      href={addressOf(added)}
      id={id}
    >
      {page.name}
    </a>
  );
}

function LogPageStatus({
  nameId,
  onRetry,
  page,
  uploadFraction,
}: {
  nameId: string;
  onRetry: () => void;
  page: LogPage;
  uploadFraction: number;
}) {
  switch (page.state) {
    case "added":
    case "removing":
      return (
        <div className="flex flex-wrap items-baseline gap-1 text-sm">
          <FileSize sizeBytes={page.attachment?.sizeBytes ?? 0} />
          <span aria-hidden="true" className="text-text-secondary">
            ·
          </span>
          <span className="text-feedback-success">{COPY.added}</span>
        </div>
      );
    case "uploading":
      return (
        <Progress
          aria-label={COPY.uploadProgress(page.name)}
          value={uploadFraction * 100}
        />
      );
    case "waiting":
      return <p className="text-sm text-text-secondary">{COPY.waiting}</p>;
    case "failed":
      return (
        <>
          <InlineProblem>{COPY.failed}</InlineProblem>
          <Button
            aria-describedby={nameId}
            className="justify-self-start"
            onClick={onRetry}
            size="sm"
            type="button"
            variant="outline"
          >
            {COPY.retry}
          </Button>
        </>
      );
    case "refused":
      return (
        <InlineProblem>
          {page.refusal ? COPY.refusals[page.refusal] : COPY.failed}
        </InlineProblem>
      );
    case "gone":
      return <InlineProblem>{COPY.gone}</InlineProblem>;
  }
}

function useLogPageRemoval(page: LogPage, callbacks: RemovalCallbacks) {
  const { data, state, submit } = useFetcher<unknown>();
  const asked = useRef<{ dataBefore: unknown; answering: boolean } | null>(
    null,
  );

  const settle = useEffectEvent((answer: unknown) => {
    if (
      answer === undefined ||
      attachmentNotFoundSchema.safeParse(answer).success
    ) {
      callbacks.onLeave(page.key);
      return;
    }
    callbacks.onRemovalFailed(page.key);
  });

  useEffect(() => {
    const current = asked.current;
    if (!current) return;
    if (state !== "idle") {
      current.answering = true;
      return;
    }
    if (!current.answering && data === current.dataBefore) return;

    asked.current = null;
    settle(data);
  }, [data, state]);

  return () => {
    const added = addedOf(page);
    if (!added) {
      callbacks.onLeave(page.key);
      return;
    }

    callbacks.onRemovalStarted(page.key);
    asked.current = { dataBefore: data, answering: false };
    void submit(null, {
      action: checkInFormAttachmentPath(added.attachment.id),
      defaultShouldRevalidate: false,
      method: "delete",
    });
  };
}

export function LogPageRow({
  disabled,
  onLeave,
  onRemovalFailed,
  onRemovalStarted,
  onRetry,
  page,
  removeRef,
  uploadFraction,
}: LogPageRowProps) {
  const nameId = useId();
  const remove = useLogPageRemoval(page, {
    onLeave,
    onRemovalFailed,
    onRemovalStarted,
  });
  const blocked = disabled || page.state === "removing";

  return (
    <li aria-labelledby={nameId}>
      <FileRow
        action={
          <IconActionButton
            aria-disabled={blocked || undefined}
            hint={COPY.removeHint}
            icon={X}
            label={COPY.remove(page.name)}
            onClick={() => {
              if (!blocked) remove();
            }}
            ref={removeRef}
            type="button"
          />
        }
        name={<LogPageName id={nameId} page={page} />}
        preview={<LogPagePreview page={page} />}
        status={
          <>
            <LogPageStatus
              nameId={nameId}
              onRetry={() => onRetry(page.key)}
              page={page}
              uploadFraction={uploadFraction}
            />
            {page.notRemoved && (
              <InlineProblem>{COPY.notRemoved}</InlineProblem>
            )}
          </>
        }
      />
    </li>
  );
}
