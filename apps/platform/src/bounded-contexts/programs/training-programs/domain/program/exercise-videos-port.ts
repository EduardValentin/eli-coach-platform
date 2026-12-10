export type VideoByteRange =
  | { kind: "from"; start: number; end: number | null }
  | { kind: "suffix"; length: number };

export type ExerciseVideoOpening =
  | {
      status: "opened";
      mediaType: string;
      bytes: AsyncIterable<Uint8Array>;
      sizeBytes: number;
      served: { start: number; end: number } | "whole";
    }
  | { status: "unsatisfiable"; sizeBytes: number }
  | { status: "not-found" };

export type ExerciseVideoRequest = {
  exerciseId: string;
  videoId: string;
  requested: VideoByteRange | null;
};

export interface ExerciseVideosPort {
  open(request: ExerciseVideoRequest): Promise<ExerciseVideoOpening>;
}
