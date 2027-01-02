export type RecipePhotoRequest = { recipeId: string; photoId: string };

export type RecipePhotoOpening =
  | {
      status: "opened";
      mediaType: string;
      bytes: AsyncIterable<Uint8Array>;
      sizeBytes: number;
    }
  | { status: "not-found" };

export interface RecipePhotosPort {
  currentPhotoIdOf(recipeId: string): Promise<string | null>;
  open(request: RecipePhotoRequest): Promise<RecipePhotoOpening>;
}
