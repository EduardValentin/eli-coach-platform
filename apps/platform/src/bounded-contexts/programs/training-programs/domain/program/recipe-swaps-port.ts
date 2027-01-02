export type StoredRecipeSwap = {
  programId: string;
  versionNumber: number;
  /** An ISO calendar day, as CalendarDay.toIso gives it. */
  day: string;
  placedRecipeId: string;
  alternativeId: string;
  swappedAt: Date;
};

export type RecipeSwapKey = Pick<
  StoredRecipeSwap,
  "programId" | "versionNumber" | "day" | "placedRecipeId"
>;

export interface RecipeSwapsPort {
  listOf(programId: string): Promise<StoredRecipeSwap[]>;
  /** Swapping the same recipe on the same day again replaces the alternative. */
  record(swap: StoredRecipeSwap): Promise<void>;
  /** Removing a swap that is not there changes nothing. */
  remove(key: RecipeSwapKey): Promise<void>;
}
