import { describe, expect, it } from "vitest";

import { ClientSettings } from "./client-settings";
import type { ClientSettingsSourcePort } from "./client-settings-source-port";
import { ReadCheckInWeekdayUseCase } from "./read-check-in-weekday-use-case";
import type { Weekday } from "./weekdays";

const UPDATED_AT = new Date("2026-11-20T08:00:00.000Z");

function settingsWith(preferredCheckInWeekday: Weekday | null) {
  return ClientSettings.reconstitute({
    clientId: "client-1",
    unitPreference: { weightUnit: "kg", heightUnit: "cm" },
    preferredCheckInWeekday,
    preferredChannel: null,
    updatedAt: UPDATED_AT,
  });
}

function readCheckInWeekdayUseCaseOver(stored: ClientSettings | null) {
  const askedClientIds: string[] = [];
  const clientSettingsSourcePort: ClientSettingsSourcePort = {
    findByClientId: async (clientId) => {
      askedClientIds.push(clientId);

      return stored;
    },
  };

  return {
    readCheckInWeekdayUseCase: new ReadCheckInWeekdayUseCase({
      clientSettingsSourcePort,
    }),
    askedClientIds,
  };
}

describe("ReadCheckInWeekdayUseCase", () => {
  it("answers the check-in weekday she prefers, reading her settings", async () => {
    // arrange
    const { readCheckInWeekdayUseCase, askedClientIds } =
      readCheckInWeekdayUseCaseOver(settingsWith("thursday"));

    // act
    const weekday = await readCheckInWeekdayUseCase.execute("client-1");

    // assert
    expect(weekday).toBe("thursday");
    expect(askedClientIds).toEqual(["client-1"]);
  });

  it("answers none when she has not chosen a check-in weekday", async () => {
    // arrange
    const { readCheckInWeekdayUseCase } = readCheckInWeekdayUseCaseOver(
      settingsWith(null),
    );

    // act
    const weekday = await readCheckInWeekdayUseCase.execute("client-1");

    // assert
    expect(weekday).toBeNull();
  });

  it("answers none when she has no settings yet", async () => {
    // arrange
    const { readCheckInWeekdayUseCase } = readCheckInWeekdayUseCaseOver(null);

    // act
    const weekday = await readCheckInWeekdayUseCase.execute("client-1");

    // assert
    expect(weekday).toBeNull();
  });
});
