import type { OwnClientPort } from "./own-client-port";
import type { ProgramIncidentsPort } from "./program-incidents-port";
import type { ProgramStorePort } from "./program-store-port";
import type { RecipeSwapsPort } from "./recipe-swaps-port";
import type { SwapDayReading } from "./swap-day";

type UndoRecipeSwapCommand = {
  authSubjectId: string;
  versionNumber: number;
  day: string;
  placedRecipeId: string;
};

export type UndoRecipeSwapResult = "undone" | "day-passed" | "plan-changed";

type UndoRecipeSwapUseCaseOptions = {
  ownClientPort: OwnClientPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  swapDayReading: SwapDayReading;
  recipeSwapsPort: Pick<RecipeSwapsPort, "remove">;
  programIncidentsPort: Pick<ProgramIncidentsPort, "recipeSwapUndone">;
};

export class UndoRecipeSwapUseCase {
  constructor(private readonly options: UndoRecipeSwapUseCaseOptions) {}

  async execute({
    authSubjectId,
    versionNumber,
    day,
    placedRecipeId,
  }: UndoRecipeSwapCommand): Promise<UndoRecipeSwapResult> {
    const {
      ownClientPort,
      programStorePort,
      swapDayReading,
      recipeSwapsPort,
      programIncidentsPort,
    } = this.options;
    const clientId = await ownClientPort.clientIdOf(authSubjectId);
    const program = clientId
      ? await programStorePort.findByClientId(clientId)
      : null;

    if (!program?.publishedReading()) {
      return "plan-changed";
    }

    const swapDay = await swapDayReading.of({
      clientId: program.clientId,
      day,
    });

    if (!swapDay) {
      return "day-passed";
    }

    const swap = { versionNumber, day: swapDay.day.toIso(), placedRecipeId };
    const removed = await recipeSwapsPort.remove({
      ...swap,
      programId: program.id,
    });

    if (removed) {
      programIncidentsPort.recipeSwapUndone({
        ...swap,
        clientId: program.clientId,
      });
    }

    return "undone";
  }
}
