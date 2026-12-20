import { crc32 } from "node:zlib";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { createFileTypeReaderAdapter } from "~/shared/documents/create-file-type-reader-adapter.server";
import type { AttachmentContents } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form/attachment-contents-port";

import { SharpAttachmentContentsAdapter } from "./sharp-attachment-contents-adapter.server";

const PNG_IHDR_WIDTH_OFFSET = 16;
const PNG_IHDR_HEIGHT_OFFSET = 20;
const PNG_IHDR_TYPE_OFFSET = 12;
const PNG_IHDR_CRC_OFFSET = 29;
const GIF_89A_HEADER = Buffer.from(
  "GIF89a\x01\x00\x01\x00\x00\x00\x00;",
  "binary",
);

function solidImage(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 3, background: "#336699" },
  });
}

async function cameraJpeg(photo: {
  width: number;
  height: number;
  orientation: number;
}): Promise<Buffer> {
  return solidImage(photo.width, photo.height)
    .jpeg()
    .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1" } })
    .withMetadata({ orientation: photo.orientation })
    .toBuffer();
}

async function pngDeclaringDimensions(
  width: number,
  height: number,
): Promise<Buffer> {
  const png = Buffer.from(await solidImage(8, 8).png().toBuffer());

  png.writeUInt32BE(width, PNG_IHDR_WIDTH_OFFSET);
  png.writeUInt32BE(height, PNG_IHDR_HEIGHT_OFFSET);
  png.writeUInt32BE(
    crc32(png.subarray(PNG_IHDR_TYPE_OFFSET, PNG_IHDR_CRC_OFFSET)),
    PNG_IHDR_CRC_OFFSET,
  );

  return png;
}

async function factsOf(contents: AttachmentContents) {
  if (contents.status !== "accepted") {
    throw new Error("Expected the file to be accepted.");
  }
  const metadata = await sharp(contents.bytes).metadata();

  return {
    format: metadata.format,
    width: metadata.width,
    height: metadata.height,
    hasExif: metadata.exif !== undefined,
  };
}

function adapter() {
  return new SharpAttachmentContentsAdapter(createFileTypeReaderAdapter());
}

describe("SharpAttachmentContentsAdapter", () => {
  it("saves a 4000x3000 camera JPEG again upright, inside 2400 px, without its location", async () => {
    // arrange
    const photo = await cameraJpeg({
      width: 4000,
      height: 3000,
      orientation: 6,
    });

    // act
    const contents = await adapter().prepare(photo);

    // assert
    expect(contents).toMatchObject({ status: "accepted", kind: "image" });
    expect(await factsOf(contents)).toEqual({
      format: "jpeg",
      width: 1800,
      height: 2400,
      hasExif: false,
    });
  });

  it("saves a 4000x3000 PNG as a 2400x1800 JPEG", async () => {
    // arrange
    const png = await solidImage(4000, 3000).png().toBuffer();

    // act
    const contents = await adapter().prepare(png);

    // assert
    expect(contents).toMatchObject({ status: "accepted", kind: "image" });
    expect(await factsOf(contents)).toEqual({
      format: "jpeg",
      width: 2400,
      height: 1800,
      hasExif: false,
    });
  });

  it("saves a 640x480 WebP as a JPEG of the same size", async () => {
    // arrange
    const webp = await solidImage(640, 480).webp().toBuffer();

    // act
    const contents = await adapter().prepare(webp);

    // assert
    expect(contents).toMatchObject({ status: "accepted", kind: "image" });
    expect(await factsOf(contents)).toEqual({
      format: "jpeg",
      width: 640,
      height: 480,
      hasExif: false,
    });
  });

  it("saves a transparent PNG on a white background and without colour profile, XMP or orientation", async () => {
    // arrange
    const transparentPage = await sharp({
      create: {
        width: 40,
        height: 30,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();

    // act
    const contents = await adapter().prepare(transparentPage);

    // assert
    if (contents.status !== "accepted") {
      throw new Error("Expected the file to be accepted.");
    }
    const saved = sharp(contents.bytes);
    const { data } = await saved.raw().toBuffer({ resolveWithObject: true });
    const metadata = await sharp(contents.bytes).metadata();
    expect([...data.subarray(0, 3)]).toEqual([255, 255, 255]);
    expect(metadata.icc).toBeUndefined();
    expect(metadata.xmp).toBeUndefined();
    expect(metadata.orientation).toBeUndefined();
  });

  it("keeps a PDF byte for byte", async () => {
    // arrange
    const pdf = Buffer.from(
      "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n",
    );

    // act
    const contents = await adapter().prepare(pdf);

    // assert
    expect(contents).toEqual({ status: "accepted", kind: "pdf", bytes: pdf });
  });

  it.each([
    ["text", Buffer.from("not a photo")],
    ["no bytes", Buffer.alloc(0)],
    ["a GIF", GIF_89A_HEADER],
  ])("refuses %s as the wrong kind", async (_name, bytes) => {
    // arrange
    const file = bytes;

    // act
    const contents = await adapter().prepare(file);

    // assert
    expect(contents).toEqual({ status: "refused", refusal: "wrong-kind" });
  });

  it("refuses a JPEG cut off after its header as unreadable", async () => {
    // arrange
    const whole = await cameraJpeg({ width: 400, height: 300, orientation: 1 });

    // act
    const contents = await adapter().prepare(whole.subarray(0, 200));

    // assert
    expect(contents).toEqual({ status: "refused", refusal: "unreadable" });
  });

  it("refuses a PNG declaring more than 60 megapixels as unreadable", async () => {
    // arrange
    const oversized = await pngDeclaringDimensions(20_000, 20_000);

    // act
    const contents = await adapter().prepare(oversized);

    // assert
    expect(contents).toEqual({ status: "refused", refusal: "unreadable" });
  });
});
