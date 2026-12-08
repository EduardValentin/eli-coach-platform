import {
  closeSync,
  existsSync,
  ftruncateSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

import { test } from "@playwright/test";
import { MAX_EXERCISE_VIDEO_BYTES } from "~/bounded-contexts/programs/exercise-library/domain/exercise";
import {
  LANDSCAPE_SAMPLE_VIDEO_PATH,
  PORTRAIT_SAMPLE_VIDEO_PATH,
} from "~test-support/sample-videos";

import { storageFolderOf, workerSlotOf } from "./worker-slots";

export type SampleVideo = { name: string; path: string };

const MEBIBYTE = 1024 * 1024;

const MULTIPART_ALLOWANCE_BYTES = MEBIBYTE;

const SLOW_UPLOAD_BYTES = 4 * MEBIBYTE;

function sampleAt(path: string): SampleVideo {
  return { name: basename(path), path };
}

export function storedExerciseVideoIds(): string[] {
  const videos = resolve(
    storageFolderOf(workerSlotOf(test.info().parallelIndex), "exerciseVideos"),
    "videos",
  );

  return existsSync(videos) ? readdirSync(videos) : [];
}

export class ExerciseVideoSamples {
  private readonly directory = mkdtempSync(join(tmpdir(), "exercise-videos-"));

  readonly landscape = sampleAt(LANDSCAPE_SAMPLE_VIDEO_PATH);

  readonly portrait = sampleAt(PORTRAIT_SAMPLE_VIDEO_PATH);

  private written(name: string, contents: string | Buffer): SampleVideo {
    const path = join(this.directory, name);
    writeFileSync(path, contents);

    return { name, path };
  }

  private landscapeOf(name: string, byteCount: number): SampleVideo {
    const path = join(this.directory, name);
    const descriptor = openSync(path, "w");

    try {
      writeSync(descriptor, readFileSync(LANDSCAPE_SAMPLE_VIDEO_PATH));
      ftruncateSync(descriptor, byteCount);
    } finally {
      closeSync(descriptor);
    }

    return { name, path };
  }

  notAVideo(): SampleVideo {
    return this.written("squat-notes.txt", "Brace, sit back, drive up.\n");
  }

  textNamedAsVideo(): SampleVideo {
    return this.written("squat-demo.mp4", "Brace, sit back, drive up.\n");
  }

  overTheCap(): SampleVideo {
    return this.landscapeOf("deadlift-demo.mp4", MAX_EXERCISE_VIDEO_BYTES + 1);
  }

  overTheRequestCap(): SampleVideo {
    return this.landscapeOf(
      "deadlift-long-demo.mp4",
      MAX_EXERCISE_VIDEO_BYTES + MULTIPART_ALLOWANCE_BYTES + 1,
    );
  }

  slowToUpload(): SampleVideo {
    return this.landscapeOf("hip-thrust-demo.mp4", SLOW_UPLOAD_BYTES);
  }

  dispose(): void {
    rmSync(this.directory, { force: true, recursive: true });
  }
}
