import { clientAllergensNamed } from "./allergens";
import {
  CoachingFacts,
  type ClientEquipment,
  type CoachingFactsEntry,
  type CoachingFactsProblems,
  type CoachingFactsResult,
  type CoachingFactsSnapshot,
  type SharedCoachingFacts,
} from "./coaching-facts";

const MAX_COACH_NOTES_LENGTH = 500;

export type ClientProfileSnapshot = {
  clientId: string;
  coaching: CoachingFactsSnapshot | null;
  coachNotes: string | null;
  coachingSeededAt: Date | null;
  progressPhotosConsentedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CoachProfileEdit = {
  coaching: Omit<CoachingFactsEntry, "allergens"> & {
    allergens: string[] | null;
  };
  coachNotes: string | null;
};

export type ClientProfileProblems = CoachingFactsProblems & {
  coachNotes?: "too-long";
};

export type ClientProfileEditResult =
  | { status: "edited"; profile: ClientProfile }
  | { status: "not-seeded" }
  | { status: "invalid"; problems: ClientProfileProblems };

type EquipmentEditResult = ClientProfileEditResult | { status: "unchanged" };

type OpenedClientProfileInput = {
  clientId: string;
  now: Date;
};

type ProfileChange = {
  factsResult: CoachingFactsResult;
  coachNotes: string | null;
  now: Date;
};

export class ClientProfile {
  private constructor(private readonly snapshot: ClientProfileSnapshot) {}

  static opened(input: OpenedClientProfileInput): ClientProfile {
    return new ClientProfile({
      clientId: input.clientId,
      coaching: null,
      coachNotes: null,
      coachingSeededAt: null,
      progressPhotosConsentedAt: null,
      createdAt: input.now,
      updatedAt: input.now,
    });
  }

  static reconstitute(snapshot: ClientProfileSnapshot): ClientProfile {
    return new ClientProfile(snapshot);
  }

  editSharedFacts(
    shared: SharedCoachingFacts,
    now: Date,
  ): ClientProfileEditResult {
    const { coaching, coachNotes } = this.snapshot;

    if (!coaching) {
      return { status: "not-seeded" };
    }

    return this.editedWith({
      factsResult: CoachingFacts.of({ ...coaching, ...shared }),
      coachNotes,
      now,
    });
  }

  editCoachFacts(edit: CoachProfileEdit, now: Date): ClientProfileEditResult {
    if (!this.snapshot.coaching) {
      return { status: "not-seeded" };
    }

    const { allergens } = edit.coaching;

    return this.editedWith({
      factsResult: CoachingFacts.of({
        ...edit.coaching,
        allergens: allergens && clientAllergensNamed(allergens),
      }),
      coachNotes: edit.coachNotes?.trim() || null,
      now,
    });
  }

  editEquipment(
    equipment: readonly ClientEquipment[],
    now: Date,
  ): EquipmentEditResult {
    const { coaching, coachNotes } = this.snapshot;

    if (!coaching) {
      return { status: "not-seeded" };
    }

    if (this.holdsSameEntries(coaching.equipment, equipment)) {
      return { status: "unchanged" };
    }

    return this.editedWith({
      factsResult: CoachingFacts.of({ ...coaching, equipment: [...equipment] }),
      coachNotes,
      now,
    });
  }

  hasPhotoConsent(): boolean {
    return this.snapshot.progressPhotosConsentedAt !== null;
  }

  holdsSameAllergensAs(other: ClientProfile): boolean {
    const held = this.snapshot.coaching?.allergens ?? null;
    const others = other.snapshot.coaching?.allergens ?? null;

    if (held === null || others === null) {
      return held === others;
    }

    return (
      this.holdsSameEntries(held.known, others.known) &&
      this.holdsSameEntries(held.inOwnWords, others.inOwnWords)
    );
  }

  toSnapshot(): ClientProfileSnapshot {
    const { coaching } = this.snapshot;

    return {
      ...this.snapshot,
      coaching: coaching && {
        ...coaching,
        equipment: [...coaching.equipment],
        allergens: coaching.allergens && {
          known: [...coaching.allergens.known],
          inOwnWords: [...coaching.allergens.inOwnWords],
        },
      },
    };
  }

  private holdsSameEntries<Entry>(
    held: readonly Entry[],
    entries: readonly Entry[],
  ): boolean {
    const given = new Set(entries);

    return (
      given.size === new Set(held).size &&
      held.every((entry) => given.has(entry))
    );
  }

  private editedWith(change: ProfileChange): ClientProfileEditResult {
    const problems: ClientProfileProblems = {
      ...(change.factsResult.status === "invalid" &&
        change.factsResult.problems),
      ...((change.coachNotes?.length ?? 0) > MAX_COACH_NOTES_LENGTH && {
        coachNotes: "too-long",
      }),
    };

    if (
      change.factsResult.status === "invalid" ||
      Object.keys(problems).length > 0
    ) {
      return { status: "invalid", problems };
    }

    return {
      status: "edited",
      profile: new ClientProfile({
        ...this.snapshot,
        coaching: change.factsResult.facts.toSnapshot(),
        coachNotes: change.coachNotes,
        updatedAt: change.now,
      }),
    };
  }
}
