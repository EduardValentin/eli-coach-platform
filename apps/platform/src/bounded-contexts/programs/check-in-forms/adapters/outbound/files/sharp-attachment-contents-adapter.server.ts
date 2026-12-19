import type {
  AttachmentContents,
  AttachmentContentsPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form/attachment-contents-port";

import type { FileTypeReaderPort } from "~/shared/documents/file-type-reader-port.server";
import { openAcceptedImage } from "~/shared/images/sharp-renditions.server";

const LONGEST_EDGE_PIXELS = 2400;
const JPEG_QUALITY = 82;
const PAGE_BACKGROUND = "#ffffff";
const IMAGE_EXTENSIONS: readonly string[] = ["jpg", "png", "webp"];
const WRONG_KIND: AttachmentContents = {
  status: "refused",
  refusal: "wrong-kind",
};
const UNREADABLE: AttachmentContents = {
  status: "refused",
  refusal: "unreadable",
};

export class SharpAttachmentContentsAdapter implements AttachmentContentsPort {
  constructor(private readonly fileTypeReaderPort: FileTypeReaderPort) {}

  async prepare(bytes: Uint8Array): Promise<AttachmentContents> {
    const extension = await this.fileTypeReaderPort.extensionOf(bytes);

    if (extension === "pdf") {
      return { status: "accepted", kind: "pdf", bytes };
    }

    if (extension === null || !IMAGE_EXTENSIONS.includes(extension)) {
      return WRONG_KIND;
    }

    return savedAgain(bytes);
  }
}

async function savedAgain(bytes: Uint8Array): Promise<AttachmentContents> {
  try {
    const photo = await openAcceptedImage(bytes);

    if (photo === null) {
      return WRONG_KIND;
    }

    return {
      status: "accepted",
      kind: "image",
      bytes: await photo.fitInside(LONGEST_EDGE_PIXELS, {
        format: "jpeg",
        quality: JPEG_QUALITY,
        flattenOn: PAGE_BACKGROUND,
      }),
    };
  } catch {
    return UNREADABLE;
  }
}
