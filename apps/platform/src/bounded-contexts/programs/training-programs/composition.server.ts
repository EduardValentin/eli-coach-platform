import type { DatabaseClient } from "~/shared/database";
import { createUnitOfWork } from "~/shared/database/index.server";
import {
  AllergenFactsReading,
  AnnounceProgramPublicationUseCase,
  CreateOwnFormulaUseCase,
  DeleteOwnFormulaUseCase,
  DiscardProgramDraftUseCase,
  DismissWhatChangedUseCase,
  EditOwnFormulaUseCase,
  FindPublishedProgramUseCase,
  ListPublishedProgramsUseCase,
  OpenOwnExerciseVideoUseCase,
  OpenOwnRecipePhotoUseCase,
  PublishProgramUseCase,
  ReportProgramPublicationUseCase,
  ReadOwnExerciseUseCase,
  ReadOwnProgramDocumentUseCase,
  ReadOwnProgramUseCase,
  ReadOwnRecipeUseCase,
  ReadProgramCardUseCase,
  ReadProgramDocumentUseCase,
  ReadProgramDraftUseCase,
  ReadProgramPageUseCase,
  ReadProgramSetupUseCase,
  SaveProgramDraftUseCase,
  SettlePaidCoachingUseCase,
  StartNextVersionUseCase,
  StartProgramUseCase,
  SwapDayReading,
  SwapRecipeUseCase,
  UndoRecipeSwapUseCase,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { ClockPort } from "~/bounded-contexts/programs/training-programs/domain/clock-port";
import type { ExerciseUsageFacade } from "~/bounded-contexts/programs/exercise-library/public/exercise-usage-facade";
import type { ExerciseVideosFacade } from "~/bounded-contexts/programs/exercise-library/public/exercise-videos-facade";
import type { LibraryExercisesFacade } from "~/bounded-contexts/programs/exercise-library/public/library-exercises-facade";
import type { NutritionUsageFacade } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-usage-facade";
import type { PlaceableNutritionFacade } from "~/bounded-contexts/programs/nutrition-library/public/placeable-nutrition-facade";
import type { RecipePhotosFacade } from "~/bounded-contexts/programs/nutrition-library/public/recipe-photos-facade";
import type { ClientBellFacade } from "~/bounded-contexts/clients/public/client-bell-facade";
import type { ClientCoachingFacade } from "~/bounded-contexts/clients/public/client-coaching-facade";
import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";
import type { CoachingEndedFacade } from "~/bounded-contexts/sales/public/coaching-ended-facade";
import type { PaidPeriodFacade } from "~/bounded-contexts/sales/public/paid-period-facade";
import type { ProgramWorkStartFacade } from "~/bounded-contexts/sales/public/program-work-start-facade";
import type { PublishedProgramFacade } from "~/bounded-contexts/programs/training-programs/public/published-program-facade";
import type { ProductEmailPort } from "~/shared/email/index.server";
import type { LoggerPort } from "~/shared/logging/logger-port.server";

import { OwnProgramController } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/client/own-program-controller.server";
import { CoachProgramController } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/coach-program-controller.server";
import { OwnFormulasController } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/own-formulas-controller.server";
import type { TrainingProgramsFeature } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/context.server";
import { PublishedProgramFacadeAdapter } from "~/bounded-contexts/programs/training-programs/adapters/inbound/facades/published-program-facade-adapter.server";
import { ClientsClientContactAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-client-contact-adapter.server";
import { ClientsProgramBellAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-program-bell-adapter.server";
import { EmailProgramNotificationsAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/email/email-program-notifications-adapter.server";
import { ClientsClientAllergensAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-client-allergens-adapter.server";
import { ClientsClientCoachingAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-client-coaching-adapter.server";
import { ClientsClientCycleAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-client-cycle-adapter.server";
import { ClientsClientNutritionAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-client-nutrition-adapter.server";
import { ClientsClientTimeZoneAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-client-time-zone-adapter.server";
import { ClientsOwnClientAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-own-client-adapter.server";
import { ClientsClientIdentityAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-client-identity-adapter.server";
import { ExerciseLibraryExerciseUsageAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/exercise-library/exercise-library-exercise-usage-adapter.server";
import { ExerciseLibraryExerciseVideosAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/exercise-library/exercise-library-exercise-videos-adapter.server";
import { ExerciseLibraryLibraryExercisesAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/exercise-library/exercise-library-library-exercises-adapter.server";
import { ProgramIncidentsAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/logging/program-incidents-adapter.server";
import { NutritionLibraryNutritionUsageAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/nutrition-library/nutrition-library-nutrition-usage-adapter.server";
import { NutritionLibraryFoodAllergensAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/nutrition-library/nutrition-library-food-allergens-adapter.server";
import { NutritionLibraryPlaceableNutritionAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/nutrition-library/nutrition-library-placeable-nutrition-adapter.server";
import { NutritionLibraryRecipePhotosAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/nutrition-library/nutrition-library-recipe-photos-adapter.server";
import { SalesCoachingEndedAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/sales/sales-coaching-ended-adapter.server";
import { SalesPaidCoachingAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/sales/sales-paid-coaching-adapter.server";
import { SalesProgramWorkStartAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/sales/sales-program-work-start-adapter.server";
import { WallClockZonedDaysAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clock/wall-clock-zoned-days-adapter";
import { PostgresOwnFormulasRepository } from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/own-formulas/postgres-own-formulas-repository.server";
import { RandomOwnFormulaIdsAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/own-formulas/random-own-formula-ids-adapter.server";
import { PostgresRecipeSwapsRepository } from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/programs/postgres-recipe-swaps-repository.server";
import { PostgresWhatChangedDismissalsRepository } from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/programs/postgres-what-changed-dismissals-repository.server";
import { PostgresProgramStoreRepository } from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/programs/postgres-program-store-repository.server";
import { RandomProgramIdsAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/programs/random-program-ids-adapter.server";

type TrainingProgramsFeatureHandles = {
  libraryExercisesFacade: LibraryExercisesFacade;
  exerciseUsageFacade: ExerciseUsageFacade;
  exerciseVideosFacade: ExerciseVideosFacade;
  placeableNutritionFacade: PlaceableNutritionFacade;
  nutritionUsageFacade: NutritionUsageFacade;
  recipePhotosFacade: RecipePhotosFacade;
  clientCoachingFacade: ClientCoachingFacade;
  clientBellFacade: ClientBellFacade;
  clientLookupFacade: Pick<
    ClientLookupFacade,
    "identityOf" | "reachOf" | "reachOfSubject"
  >;
  clockPort: ClockPort;
  coachingEndedFacade: CoachingEndedFacade;
  paidPeriodFacade: PaidPeriodFacade;
  programWorkStartFacade: ProgramWorkStartFacade;
  database: DatabaseClient;
  loggerPort: LoggerPort;
  productEmailPort: ProductEmailPort;
  publicAppUrl: string;
  appBasePath: string;
  contactEmail: string;
};

type TrainingProgramsFacadesComposition = {
  handles: { publishedProgramFacade: PublishedProgramFacade };
};

export function composeTrainingProgramsFacades(handles: {
  database: DatabaseClient;
}): TrainingProgramsFacadesComposition {
  const programStorePort = new PostgresProgramStoreRepository(handles.database);

  return {
    handles: {
      publishedProgramFacade: new PublishedProgramFacadeAdapter({
        findPublishedProgramUseCase: new FindPublishedProgramUseCase({
          programStorePort,
        }),
        listPublishedProgramsUseCase: new ListPublishedProgramsUseCase({
          programStorePort,
        }),
        unitOfWork: createUnitOfWork(handles.database),
      }),
    },
  };
}

export function composeTrainingProgramsFeature(
  handles: TrainingProgramsFeatureHandles,
): TrainingProgramsFeature {
  const postgresProgramStoreRepository = new PostgresProgramStoreRepository(
    handles.database,
  );
  const postgresWhatChangedDismissalsRepository =
    new PostgresWhatChangedDismissalsRepository(handles.database);
  const postgresRecipeSwapsRepository = new PostgresRecipeSwapsRepository(
    handles.database,
  );
  const postgresOwnFormulasRepository = new PostgresOwnFormulasRepository(
    handles.database,
  );
  const exerciseLibrary = {
    libraryExercisesPort: new ExerciseLibraryLibraryExercisesAdapter(
      handles.libraryExercisesFacade,
    ),
    exerciseUsagePort: new ExerciseLibraryExerciseUsageAdapter(
      handles.exerciseUsageFacade,
    ),
  };
  const placeableNutritionPort = new NutritionLibraryPlaceableNutritionAdapter(
    handles.placeableNutritionFacade,
  );
  const allergenReads = {
    clientAllergensPort: new ClientsClientAllergensAdapter(
      handles.clientCoachingFacade,
    ),
    foodAllergensPort: new NutritionLibraryFoodAllergensAdapter(
      handles.placeableNutritionFacade,
    ),
  };
  const nutritionUsagePort = new NutritionLibraryNutritionUsageAdapter(
    handles.nutritionUsageFacade,
  );
  const programReads = {
    clientIdentityPort: new ClientsClientIdentityAdapter(
      handles.clientLookupFacade,
    ),
    coachingEndedPort: new SalesCoachingEndedAdapter(
      handles.coachingEndedFacade,
    ),
    clientCoachingPort: new ClientsClientCoachingAdapter(
      handles.clientCoachingFacade,
    ),
    programStorePort: postgresProgramStoreRepository,
  };
  const programWorkStartPort = new SalesProgramWorkStartAdapter(
    handles.programWorkStartFacade,
  );
  const paidCoachingPort = new SalesPaidCoachingAdapter(
    handles.paidPeriodFacade,
  );
  const zonedDaysPort = new WallClockZonedDaysAdapter();
  const planReads = {
    clockPort: handles.clockPort,
  };

  const programIncidentsPort = new ProgramIncidentsAdapter(handles.loggerPort);

  const ownClientPort = new ClientsOwnClientAdapter(handles.clientLookupFacade);
  const clientCyclePort = new ClientsClientCycleAdapter(
    handles.clientCoachingFacade,
  );
  const recipePhotosPort = new NutritionLibraryRecipePhotosAdapter(
    handles.recipePhotosFacade,
  );
  const clientTimeZonePort = new ClientsClientTimeZoneAdapter(
    handles.clientLookupFacade,
  );
  const allergenFactsReading = new AllergenFactsReading(allergenReads);
  const swapDayReading = new SwapDayReading({
    clientTimeZonePort,
    zonedDaysPort,
    clockPort: handles.clockPort,
  });

  return {
    ownProgramController: new OwnProgramController({
      readOwnProgramUseCase: new ReadOwnProgramUseCase({
        ...planReads,
        ownClientPort,
        programStorePort: postgresProgramStoreRepository,
        libraryExercisesPort: exerciseLibrary.libraryExercisesPort,
        whatChangedDismissalsPort: postgresWhatChangedDismissalsRepository,
        allergenFactsReading,
        recipeSwapsPort: postgresRecipeSwapsRepository,
      }),
      openOwnExerciseVideoUseCase: new OpenOwnExerciseVideoUseCase({
        ownClientPort,
        coachingEndedPort: programReads.coachingEndedPort,
        programStorePort: postgresProgramStoreRepository,
        exerciseVideosPort: new ExerciseLibraryExerciseVideosAdapter(
          handles.exerciseVideosFacade,
        ),
      }),
      dismissWhatChangedUseCase: new DismissWhatChangedUseCase({
        ownClientPort,
        programStorePort: postgresProgramStoreRepository,
        whatChangedDismissalsPort: postgresWhatChangedDismissalsRepository,
        clockPort: handles.clockPort,
      }),
      readOwnProgramDocumentUseCase: new ReadOwnProgramDocumentUseCase({
        ...planReads,
        ownClientPort,
        clientIdentityPort: programReads.clientIdentityPort,
        programStorePort: postgresProgramStoreRepository,
        libraryExercisesPort: exerciseLibrary.libraryExercisesPort,
      }),
      readOwnExerciseUseCase: new ReadOwnExerciseUseCase({
        ownClientPort,
        programStorePort: postgresProgramStoreRepository,
        libraryExercisesPort: exerciseLibrary.libraryExercisesPort,
      }),
      readOwnRecipeUseCase: new ReadOwnRecipeUseCase({
        ownClientPort,
        programStorePort: postgresProgramStoreRepository,
        recipePhotosPort,
        recipeSwapsPort: postgresRecipeSwapsRepository,
        allergenFactsReading,
      }),
      openOwnRecipePhotoUseCase: new OpenOwnRecipePhotoUseCase({
        ownClientPort,
        coachingEndedPort: programReads.coachingEndedPort,
        programStorePort: postgresProgramStoreRepository,
        recipePhotosPort,
        recipeSwapsPort: postgresRecipeSwapsRepository,
        allergenFactsReading,
      }),
      swapRecipeUseCase: new SwapRecipeUseCase({
        ownClientPort,
        programStorePort: postgresProgramStoreRepository,
        swapDayReading,
        allergenFactsReading,
        zonedDaysPort,
        recipeSwapsPort: postgresRecipeSwapsRepository,
        programIncidentsPort,
        clockPort: handles.clockPort,
      }),
      undoRecipeSwapUseCase: new UndoRecipeSwapUseCase({
        ownClientPort,
        programStorePort: postgresProgramStoreRepository,
        swapDayReading,
        recipeSwapsPort: postgresRecipeSwapsRepository,
        programIncidentsPort,
      }),
      publicAppUrl: handles.publicAppUrl,
      appBasePath: handles.appBasePath,
    }),
    coachProgramController: new CoachProgramController({
      readProgramCardUseCase: new ReadProgramCardUseCase({
        ...programReads,
        ...planReads,
      }),
      readProgramPageUseCase: new ReadProgramPageUseCase({
        ...programReads,
        ...planReads,
        libraryExercisesPort: exerciseLibrary.libraryExercisesPort,
      }),
      readProgramDocumentUseCase: new ReadProgramDocumentUseCase({
        ...programReads,
        ...planReads,
        libraryExercisesPort: exerciseLibrary.libraryExercisesPort,
      }),
      readProgramSetupUseCase: new ReadProgramSetupUseCase(programReads),
      startProgramUseCase: new StartProgramUseCase({
        ...programReads,
        ...exerciseLibrary,
        nutritionUsagePort,
        programIdsPort: new RandomProgramIdsAdapter(),
        clockPort: handles.clockPort,
      }),
      readProgramDraftUseCase: new ReadProgramDraftUseCase({
        ...programReads,
        ...planReads,
        clientNutritionPort: new ClientsClientNutritionAdapter({
          clientLookupFacade: handles.clientLookupFacade,
          clientCoachingFacade: handles.clientCoachingFacade,
        }),
        ...allergenReads,
        clientCyclePort,
        clientTimeZonePort,
        zonedDaysPort,
        libraryExercisesPort: exerciseLibrary.libraryExercisesPort,
        placeableNutritionPort,
        ownFormulasPort: postgresOwnFormulasRepository,
        programWorkStartPort,
      }),
      saveProgramDraftUseCase: new SaveProgramDraftUseCase({
        ...programReads,
        ...exerciseLibrary,
        placeableNutritionPort,
        nutritionUsagePort,
        clockPort: handles.clockPort,
      }),
      publishProgramUseCase: new PublishProgramUseCase({
        ...programReads,
        clientCyclePort,
        programWorkStartPort,
        paidCoachingPort,
        zonedDaysPort,
        clockPort: handles.clockPort,
      }),
      reportProgramPublicationUseCase: new ReportProgramPublicationUseCase({
        ...allergenReads,
        libraryExercisesPort: exerciseLibrary.libraryExercisesPort,
        programIncidentsPort,
      }),
      discardProgramDraftUseCase: new DiscardProgramDraftUseCase({
        ...programReads,
        exerciseUsagePort: exerciseLibrary.exerciseUsagePort,
        nutritionUsagePort,
      }),
      startNextVersionUseCase: new StartNextVersionUseCase({
        ...programReads,
        exerciseUsagePort: exerciseLibrary.exerciseUsagePort,
        nutritionUsagePort,
        clockPort: handles.clockPort,
      }),
      settlePaidCoachingUseCase: new SettlePaidCoachingUseCase({
        paidCoachingPort,
        programIncidentsPort,
      }),
      announceProgramPublicationUseCase: new AnnounceProgramPublicationUseCase({
        clientContactPort: new ClientsClientContactAdapter(
          handles.clientLookupFacade,
        ),
        programNotificationsPort: new EmailProgramNotificationsAdapter(
          handles.productEmailPort,
          {
            appBasePath: handles.appBasePath,
            contactEmail: handles.contactEmail,
            publicAppUrl: handles.publicAppUrl,
          },
        ),
        programBellPort: new ClientsProgramBellAdapter(
          handles.clientBellFacade,
        ),
        programIncidentsPort,
      }),
      unitOfWork: createUnitOfWork(handles.database),
      programIncidentsPort,
      publicAppUrl: handles.publicAppUrl,
      appBasePath: handles.appBasePath,
    }),
    ownFormulasController: new OwnFormulasController({
      createOwnFormulaUseCase: new CreateOwnFormulaUseCase({
        ownFormulasPort: postgresOwnFormulasRepository,
        ownFormulaIdsPort: new RandomOwnFormulaIdsAdapter(),
        clockPort: handles.clockPort,
        programIncidentsPort,
      }),
      editOwnFormulaUseCase: new EditOwnFormulaUseCase({
        ownFormulasPort: postgresOwnFormulasRepository,
        clockPort: handles.clockPort,
        programIncidentsPort,
      }),
      deleteOwnFormulaUseCase: new DeleteOwnFormulaUseCase({
        ownFormulasPort: postgresOwnFormulasRepository,
        programIncidentsPort,
      }),
    }),
  };
}
