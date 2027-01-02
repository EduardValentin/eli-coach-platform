import type {
  ClientAllergensReading,
  ClientCoaching,
  ClientCycleFacts,
  ClientNutritionFacts,
  ReadClientAllergensUseCase,
  ReadClientCoachingUseCase,
  ReadClientCycleFactsUseCase,
  ReadClientNutritionFactsUseCase,
  SaveClientEquipmentUseCase,
} from "~/bounded-contexts/clients/client-profile/domain/client-coaching";
import type {
  ClientAllergensDto,
  ClientCoachingDto,
  ClientCoachingFacade,
  ClientCycleFactsDto,
  ClientEquipmentSaveDto,
  ClientEquipmentSaveOutcomeDto,
  ClientNutritionFactsDto,
} from "~/bounded-contexts/clients/public/client-coaching-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type ClientCoachingFacadeAdapterOptions = {
  readClientAllergensUseCase: ReadClientAllergensUseCase;
  readClientCoachingUseCase: ReadClientCoachingUseCase;
  readClientCycleFactsUseCase: ReadClientCycleFactsUseCase;
  readClientNutritionFactsUseCase: ReadClientNutritionFactsUseCase;
  saveClientEquipmentUseCase: SaveClientEquipmentUseCase;
  unitOfWork: UnitOfWork;
};

export class ClientCoachingFacadeAdapter implements ClientCoachingFacade {
  constructor(private readonly options: ClientCoachingFacadeAdapterOptions) {}

  async allergensOf(clientId: string): Promise<ClientAllergensDto> {
    return this.allergensDtoOf(
      await this.options.unitOfWork(() =>
        this.options.readClientAllergensUseCase.execute(clientId),
      ),
    );
  }

  async coachingOf(clientId: string): Promise<ClientCoachingDto> {
    return this.coachingDtoOf(
      await this.options.unitOfWork(() =>
        this.options.readClientCoachingUseCase.execute(clientId),
      ),
    );
  }

  async cycleFactsOf(clientId: string): Promise<ClientCycleFactsDto> {
    return this.cycleFactsDtoOf(
      await this.options.unitOfWork(() =>
        this.options.readClientCycleFactsUseCase.execute(clientId),
      ),
    );
  }

  async nutritionFactsOf(clientId: string): Promise<ClientNutritionFactsDto> {
    return this.nutritionFactsDtoOf(
      await this.options.unitOfWork(() =>
        this.options.readClientNutritionFactsUseCase.execute(clientId),
      ),
    );
  }

  async saveEquipment({
    clientId,
    equipment,
  }: ClientEquipmentSaveDto): Promise<ClientEquipmentSaveOutcomeDto> {
    const { status } = await this.options.unitOfWork(() =>
      this.options.saveClientEquipmentUseCase.execute({ clientId, equipment }),
    );

    return { status };
  }

  private allergensDtoOf(reading: ClientAllergensReading): ClientAllergensDto {
    const { clientId, status } = reading;

    if (status !== "recorded") return { clientId, status };

    return {
      clientId,
      status,
      known: [...reading.known],
      inOwnWords: [...reading.inOwnWords],
    };
  }

  private coachingDtoOf(coaching: ClientCoaching): ClientCoachingDto {
    const { facts } = coaching;

    return {
      clientId: coaching.clientId,
      answersApproved: coaching.answersApproved,
      coachingFacts: facts && {
        primaryGoal: facts.primaryGoal,
        level: facts.level,
        trainingDays: facts.trainingDays,
        sessionMinutes: facts.sessionMinutes,
        equipment: [...facts.equipment],
        trainingPlace: facts.trainingPlace,
        limitations: facts.limitations,
      },
      equipmentOptions: coaching.equipmentOptions.map((option) => ({
        equipment: option.equipment,
        exclusive: option.exclusive,
      })),
      primaryGoalOptions: [...coaching.primaryGoalOptions],
    };
  }

  private cycleFactsDtoOf(facts: ClientCycleFacts): ClientCycleFactsDto {
    return {
      clientId: facts.clientId,
      cycleMode: facts.cycleMode,
      lastPeriodStart: facts.lastPeriodStart,
      cycleLengthDays: facts.cycleLengthDays,
    };
  }

  private nutritionFactsDtoOf(
    facts: ClientNutritionFacts,
  ): ClientNutritionFactsDto {
    const { healthFlags, mealHabits } = facts;

    return {
      clientId: facts.clientId,
      weightKg: facts.weightKg,
      weightRecordedAt: facts.weightRecordedAt,
      heightCm: facts.heightCm,
      activityLevel: facts.activityLevel,
      healthFlags: {
        chronicCondition: healthFlags.chronicCondition,
        chronicMedication: healthFlags.chronicMedication,
        pregnant: healthFlags.pregnant,
        postpartum: healthFlags.postpartum,
        breastfeeding: healthFlags.breastfeeding,
      },
      mealHabits: mealHabits && {
        mainMeals: mealHabits.mainMeals,
        snacks: mealHabits.snacks,
        firstMeal: mealHabits.firstMeal,
        lastMeal: mealHabits.lastMeal,
      },
    };
  }
}
