import type { DatabaseClient } from "~/shared/database";
import { createUnitOfWork } from "~/shared/database/index.server";
import {
  DiscardProgramDraftUseCase,
  PublishProgramUseCase,
  ReadProgramCardUseCase,
  ReadProgramDraftUseCase,
  ReadProgramPageUseCase,
  ReadProgramSetupUseCase,
  SaveProgramDraftUseCase,
  SettlePaidCoachingUseCase,
  StartProgramUseCase,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { ClockPort } from "~/bounded-contexts/programs/training-programs/domain/clock-port";
import type { ExerciseUsageFacade } from "~/bounded-contexts/programs/exercise-library/public/exercise-usage-facade";
import type { LibraryExercisesFacade } from "~/bounded-contexts/programs/exercise-library/public/library-exercises-facade";
import type { CheckInWeekdayFacade } from "~/bounded-contexts/clients/public/check-in-weekday-facade";
import type { ClientCoachingFacade } from "~/bounded-contexts/clients/public/client-coaching-facade";
import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";
import type { CoachingEndedFacade } from "~/bounded-contexts/sales/public/coaching-ended-facade";
import type { PaidPeriodFacade } from "~/bounded-contexts/sales/public/paid-period-facade";
import type { ProgramWorkStartFacade } from "~/bounded-contexts/sales/public/program-work-start-facade";
import type { LoggerPort } from "~/shared/logging/logger-port.server";

import { CoachProgramController } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/coach-program-controller.server";
import type { TrainingProgramsFeature } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/context.server";
import { ClientsCheckInWeekdayAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-check-in-weekday-adapter.server";
import { ClientsClientCoachingAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-client-coaching-adapter.server";
import { ClientsClientIdentityAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clients/clients-client-identity-adapter.server";
import { ExerciseLibraryExerciseUsageAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/exercise-library/exercise-library-exercise-usage-adapter.server";
import { ExerciseLibraryLibraryExercisesAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/exercise-library/exercise-library-library-exercises-adapter.server";
import { ProgramIncidentsAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/logging/program-incidents-adapter.server";
import { SalesCoachingEndedAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/sales/sales-coaching-ended-adapter.server";
import { SalesPaidCoachingAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/sales/sales-paid-coaching-adapter.server";
import { SalesProgramWorkStartAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/sales/sales-program-work-start-adapter.server";
import { WallClockZonedDaysAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/clock/wall-clock-zoned-days-adapter";
import { PostgresProgramStoreRepository } from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/programs/postgres-program-store-repository.server";
import { RandomProgramIdsAdapter } from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/programs/random-program-ids-adapter.server";

type TrainingProgramsFeatureHandles = {
  libraryExercisesFacade: LibraryExercisesFacade;
  exerciseUsageFacade: ExerciseUsageFacade;
  checkInWeekdayFacade: CheckInWeekdayFacade;
  clientCoachingFacade: ClientCoachingFacade;
  clientLookupFacade: Pick<ClientLookupFacade, "identityOf">;
  clockPort: ClockPort;
  coachingEndedFacade: CoachingEndedFacade;
  paidPeriodFacade: PaidPeriodFacade;
  programWorkStartFacade: ProgramWorkStartFacade;
  database: DatabaseClient;
  loggerPort: LoggerPort;
};

export function composeTrainingProgramsFeature(
  handles: TrainingProgramsFeatureHandles,
): TrainingProgramsFeature {
  const postgresProgramStoreRepository = new PostgresProgramStoreRepository(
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
  const programIncidentsPort = new ProgramIncidentsAdapter(handles.loggerPort);
  const planReads = {
    checkInWeekdayPort: new ClientsCheckInWeekdayAdapter(
      handles.checkInWeekdayFacade,
    ),
    clockPort: handles.clockPort,
  };

  return {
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
      readProgramSetupUseCase: new ReadProgramSetupUseCase(programReads),
      startProgramUseCase: new StartProgramUseCase({
        ...programReads,
        ...exerciseLibrary,
        programIdsPort: new RandomProgramIdsAdapter(),
        clockPort: handles.clockPort,
      }),
      readProgramDraftUseCase: new ReadProgramDraftUseCase({
        ...programReads,
        libraryExercisesPort: exerciseLibrary.libraryExercisesPort,
        programWorkStartPort,
        clockPort: handles.clockPort,
      }),
      saveProgramDraftUseCase: new SaveProgramDraftUseCase({
        ...programReads,
        ...exerciseLibrary,
        clockPort: handles.clockPort,
      }),
      publishProgramUseCase: new PublishProgramUseCase({
        ...programReads,
        programWorkStartPort,
        paidCoachingPort,
        zonedDaysPort: new WallClockZonedDaysAdapter(),
        clockPort: handles.clockPort,
      }),
      discardProgramDraftUseCase: new DiscardProgramDraftUseCase({
        ...programReads,
        exerciseUsagePort: exerciseLibrary.exerciseUsagePort,
      }),
      settlePaidCoachingUseCase: new SettlePaidCoachingUseCase({
        paidCoachingPort,
        programIncidentsPort,
      }),
      unitOfWork: createUnitOfWork(handles.database),
      programIncidentsPort,
    }),
  };
}
