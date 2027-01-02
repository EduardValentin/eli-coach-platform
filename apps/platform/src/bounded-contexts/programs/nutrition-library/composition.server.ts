import type { DatabaseClient } from "~/shared/database";
import { createUnitOfWork } from "~/shared/database/index.server";
import {
  CreateFoodUseCase,
  CreateRecipeUseCase,
  CreateSwapGroupUseCase,
  DeleteSwapGroupUseCase,
  EditFoodUseCase,
  EditRecipeUseCase,
  EditSwapGroupUseCase,
  FindFoodUseCase,
  FindRecipeUseCase,
  ListFoodsUseCase,
  ListPlaceableNutritionUseCase,
  ListRecipesUseCase,
  ListSwapGroupsUseCase,
  NutritionOwnership,
  OpenPlacedRecipePhotoUseCase,
  OpenRecipePhotoUseCase,
  ReadPlacedRecipePhotoIdUseCase,
  RECIPE_PHOTO_RENDITION,
  ReadFoodAllergensByIdsUseCase,
  ReadFoodAllergensUseCase,
  RecipeLibraryReading,
  RecipePhotoSaving,
  RecordNutritionUsageUseCase,
  StartRecipeUseCase,
  type RecipePhotoRenditionsPort,
  type RecipePhotoStorePort,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import type { ClockPort } from "~/bounded-contexts/programs/nutrition-library/domain/clock-port";

import { FoodLibraryController } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/coach/food-library-controller.server";
import { RecipeLibraryController } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/coach/recipe-library-controller.server";
import { SwapGroupLibraryController } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/coach/swap-group-library-controller.server";
import { PostgresFoodLibraryRepository } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/foods/postgres-food-library-repository.server";
import { RandomFoodIdsAdapter } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/foods/random-food-ids-adapter.server";
import { RandomRecipeIdsAdapter } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/recipes/random-recipe-ids-adapter.server";
import { RandomRecipePhotoIdsAdapter } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/recipes/random-recipe-photo-ids-adapter.server";
import { PostgresRecipeLibraryRepository } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/recipes/postgres-recipe-library-repository.server";
import { PostgresSwapGroupLibraryRepository } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/swap-groups/postgres-swap-group-library-repository.server";
import { RandomSwapGroupIdsAdapter } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/swap-groups/random-swap-group-ids-adapter.server";
import { PostgresNutritionTagsRepository } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/tags/postgres-nutrition-tags-repository.server";
import { PostgresNutritionUsageRepository } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/usages/postgres-nutrition-usage-repository.server";
import type { NutritionLibraryFeature } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/context.server";
import type { LoggerPort } from "~/shared/logging/logger-port.server";
import { NutritionLibraryIncidentsAdapter } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/logging/nutrition-library-incidents-adapter.server";
import { createRecipePhotoRenditionsAdapter } from "./adapters/outbound/persistence/create-recipe-photo-renditions-adapter.server";
import { createRecipePhotoStoreAdapter } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/create-recipe-photo-store-adapter.server";
import type { RecipePhotosConfig } from "~/bounded-contexts/programs/nutrition-library/config.server";
import { NutritionUsageFacadeAdapter } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/facades/nutrition-usage-facade-adapter.server";
import { PlaceableNutritionFacadeAdapter } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/facades/placeable-nutrition-facade-adapter.server";
import { RecipePhotosFacadeAdapter } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/facades/recipe-photos-facade-adapter.server";
import type { NutritionUsageFacade } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-usage-facade";
import type { PlaceableNutritionFacade } from "~/bounded-contexts/programs/nutrition-library/public/placeable-nutrition-facade";
import type { RecipePhotosFacade } from "~/bounded-contexts/programs/nutrition-library/public/recipe-photos-facade";

type RecipePhotoFiles = {
  recipePhotoRenditionsPort: RecipePhotoRenditionsPort;
  recipePhotoStorePort: RecipePhotoStorePort;
};

type NutritionLibraryFacadesComposition = {
  handles: {
    placeableNutritionFacade: PlaceableNutritionFacade;
    nutritionUsageFacade: NutritionUsageFacade;
    recipePhotosFacade: RecipePhotosFacade;
  };
};

type NutritionLibraryFeatureHandles = RecipePhotoFiles & {
  clockPort: ClockPort;
  database: DatabaseClient;
  loggerPort: LoggerPort;
};

export function composeNutritionLibraryFeature(
  handles: NutritionLibraryFeatureHandles,
): NutritionLibraryFeature {
  const nutritionLibraryIncidentsAdapter = new NutritionLibraryIncidentsAdapter(
    handles.loggerPort,
  );
  const postgresFoodLibraryRepository = new PostgresFoodLibraryRepository(
    handles.database,
  );
  const postgresRecipeLibraryRepository = new PostgresRecipeLibraryRepository(
    handles.database,
  );
  const postgresSwapGroupLibraryRepository =
    new PostgresSwapGroupLibraryRepository(handles.database);
  const postgresNutritionTagsRepository = new PostgresNutritionTagsRepository(
    handles.database,
  );
  const writeHandles = {
    clockPort: handles.clockPort,
    nutritionLibraryIncidentsPort: nutritionLibraryIncidentsAdapter,
  };
  const recipeReads = {
    recipeLibraryPort: postgresRecipeLibraryRepository,
    foodLibraryPort: postgresFoodLibraryRepository,
    nutritionTagsPort: postgresNutritionTagsRepository,
  };
  const photos = new RecipePhotoSaving({
    recipePhotoRenditionsPort: handles.recipePhotoRenditionsPort,
    recipePhotoIdsPort: new RandomRecipePhotoIdsAdapter(),
    recipePhotoStorePort: handles.recipePhotoStorePort,
    nutritionLibraryIncidentsPort: nutritionLibraryIncidentsAdapter,
  });

  return {
    foodLibraryController: new FoodLibraryController({
      listFoodsUseCase: new ListFoodsUseCase({
        foodLibraryPort: postgresFoodLibraryRepository,
        nutritionTagsPort: postgresNutritionTagsRepository,
      }),
      findFoodUseCase: new FindFoodUseCase({
        foodLibraryPort: postgresFoodLibraryRepository,
        nutritionTagsPort: postgresNutritionTagsRepository,
      }),
      createFoodUseCase: new CreateFoodUseCase({
        foodLibraryPort: postgresFoodLibraryRepository,
        nutritionTagsPort: postgresNutritionTagsRepository,
        ...writeHandles,
        foodIdsPort: new RandomFoodIdsAdapter(),
      }),
      editFoodUseCase: new EditFoodUseCase({
        foodLibraryPort: postgresFoodLibraryRepository,
        nutritionTagsPort: postgresNutritionTagsRepository,
        ...writeHandles,
      }),
    }),
    recipeLibraryController: new RecipeLibraryController({
      listRecipesUseCase: new ListRecipesUseCase({
        recipeLibraryReading: new RecipeLibraryReading(recipeReads),
      }),
      startRecipeUseCase: new StartRecipeUseCase(recipeReads),
      findRecipeUseCase: new FindRecipeUseCase(recipeReads),
      createRecipeUseCase: new CreateRecipeUseCase({
        ...recipeReads,
        ...writeHandles,
        recipeIdsPort: new RandomRecipeIdsAdapter(),
        photos,
      }),
      editRecipeUseCase: new EditRecipeUseCase({
        ...recipeReads,
        ...writeHandles,
        photos,
      }),
      openRecipePhotoUseCase: new OpenRecipePhotoUseCase({
        recipeLibraryPort: postgresRecipeLibraryRepository,
        recipePhotoStorePort: handles.recipePhotoStorePort,
      }),
    }),
    swapGroupLibraryController: new SwapGroupLibraryController({
      listSwapGroupsUseCase: new ListSwapGroupsUseCase({
        swapGroupLibraryPort: postgresSwapGroupLibraryRepository,
      }),
      createSwapGroupUseCase: new CreateSwapGroupUseCase({
        swapGroupLibraryPort: postgresSwapGroupLibraryRepository,
        foodLibraryPort: postgresFoodLibraryRepository,
        ...writeHandles,
        swapGroupIdsPort: new RandomSwapGroupIdsAdapter(),
      }),
      editSwapGroupUseCase: new EditSwapGroupUseCase({
        swapGroupLibraryPort: postgresSwapGroupLibraryRepository,
        foodLibraryPort: postgresFoodLibraryRepository,
        ...writeHandles,
      }),
      deleteSwapGroupUseCase: new DeleteSwapGroupUseCase({
        swapGroupLibraryPort: postgresSwapGroupLibraryRepository,
        nutritionLibraryIncidentsPort: nutritionLibraryIncidentsAdapter,
      }),
    }),
  };
}

export function composeNutritionLibraryFacades(handles: {
  database: DatabaseClient;
  recipePhotoStorePort: RecipePhotoStorePort;
}): NutritionLibraryFacadesComposition {
  const postgresFoodLibraryRepository = new PostgresFoodLibraryRepository(
    handles.database,
  );
  const postgresRecipeLibraryRepository = new PostgresRecipeLibraryRepository(
    handles.database,
  );
  const nutritionOwnership = new NutritionOwnership({
    foodLibraryPort: postgresFoodLibraryRepository,
    recipeLibraryPort: postgresRecipeLibraryRepository,
  });
  const unitOfWork = createUnitOfWork(handles.database);

  return {
    handles: {
      placeableNutritionFacade: new PlaceableNutritionFacadeAdapter({
        listPlaceableNutritionUseCase: new ListPlaceableNutritionUseCase({
          recipeLibraryReading: new RecipeLibraryReading({
            recipeLibraryPort: postgresRecipeLibraryRepository,
            foodLibraryPort: postgresFoodLibraryRepository,
            nutritionTagsPort: new PostgresNutritionTagsRepository(
              handles.database,
            ),
          }),
        }),
        nutritionOwnership,
        readFoodAllergensUseCase: new ReadFoodAllergensUseCase({
          foodLibraryPort: postgresFoodLibraryRepository,
        }),
        readFoodAllergensByIdsUseCase: new ReadFoodAllergensByIdsUseCase({
          foodLibraryPort: postgresFoodLibraryRepository,
        }),
        unitOfWork,
      }),
      nutritionUsageFacade: new NutritionUsageFacadeAdapter({
        recordNutritionUsageUseCase: new RecordNutritionUsageUseCase({
          nutritionOwnership,
          nutritionUsagePort: new PostgresNutritionUsageRepository(
            handles.database,
          ),
        }),
        unitOfWork,
      }),
      recipePhotosFacade: new RecipePhotosFacadeAdapter({
        readPlacedRecipePhotoIdUseCase: new ReadPlacedRecipePhotoIdUseCase({
          recipeLibraryPort: postgresRecipeLibraryRepository,
        }),
        openPlacedRecipePhotoUseCase: new OpenPlacedRecipePhotoUseCase({
          recipeLibraryPort: postgresRecipeLibraryRepository,
          recipePhotoStorePort: handles.recipePhotoStorePort,
        }),
        unitOfWork,
      }),
    },
  };
}

export function composeRecipePhotoFiles(
  config: RecipePhotosConfig,
): RecipePhotoFiles {
  return {
    recipePhotoRenditionsPort: createRecipePhotoRenditionsAdapter(
      RECIPE_PHOTO_RENDITION,
    ),
    recipePhotoStorePort: createRecipePhotoStoreAdapter(
      config.RECIPE_PHOTO_ROOT,
    ),
  };
}
