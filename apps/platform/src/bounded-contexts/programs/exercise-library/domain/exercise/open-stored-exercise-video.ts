import type { ExerciseVideo } from "./exercise-video";
import type {
  ExerciseVideoStorePort,
  RequestedByteRange,
  ServedByteRange,
} from "./exercise-video-store-port";

export type OpenExerciseVideoResult =
  | {
      status: "opened";
      mediaType: string;
      bytes: AsyncIterable<Uint8Array>;
      sizeBytes: number;
      served: ServedByteRange | "whole";
    }
  | { status: "unsatisfiable"; sizeBytes: number }
  | { status: "not-found" };

type StoredVideoOpening = {
  exerciseVideoStorePort: Pick<ExerciseVideoStorePort, "open">;
  video: ExerciseVideo | null | undefined;
  videoId: string;
};

export async function openStoredExerciseVideo(
  { exerciseVideoStorePort, video, videoId }: StoredVideoOpening,
  requested: RequestedByteRange | null,
): Promise<OpenExerciseVideoResult> {
  if (!video?.isStoredAs(videoId)) return { status: "not-found" };

  const opening = await exerciseVideoStorePort.open(video.videoId, requested);

  switch (opening.status) {
    case "missing":
      return { status: "not-found" };
    case "unsatisfiable":
      return opening;
    case "opened":
      return { ...opening, mediaType: video.mediaType };
  }
}
