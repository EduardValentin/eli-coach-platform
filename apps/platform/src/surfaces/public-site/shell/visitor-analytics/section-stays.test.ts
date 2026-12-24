import { describe, expect, it } from "vitest";

import { createSectionStays, type SectionStays } from "./section-stays";

describe("section stays", () => {
  it("makes Hero current without a reached signal", () => {
    // arrange
    const stays = createSectionStays();
    stays.middleMovedTo({ section: "Hero", at: 0 });

    // act
    const events = stays.holdElapsed(1000);

    // assert
    expect(events).toEqual([]);
  });

  it("reports a section reached once", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Hero", at: 0 });

    // act
    const onFirstVisit = makeCurrent(stays, { section: "Workouts", at: 5000 });
    makeCurrent(stays, { section: "Nutrition", at: 10_000 });
    const onReturn = makeCurrent(stays, { section: "Workouts", at: 20_000 });

    // assert
    expect(onFirstVisit).toEqual([
      { name: "Section time: Hero", data: { seconds: 5 } },
      { name: "Section reached: Workouts" },
    ]);
    expect(onReturn).toEqual([
      { name: "Section time: Nutrition", data: { seconds: 10 } },
    ]);
  });

  it("counts the hold toward the previous section", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Workouts", at: 0 });
    stays.middleMovedTo({ section: "Nutrition", at: 2500 });

    // act
    const events = stays.holdElapsed(3500);

    // assert
    expect(events).toContainEqual({
      name: "Section time: Workouts",
      data: { seconds: 3 },
    });
  });

  it("ignores a section passed in under a second", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Hero", at: 0 });
    stays.middleMovedTo({ section: "Workouts", at: 5000 });
    stays.middleMovedTo({ section: "Nutrition", at: 5400 });

    // act
    const events = [...stays.holdElapsed(6400), ...stays.left(60_000)];

    // assert
    expect(events).toEqual([
      { name: "Section time: Hero", data: { seconds: 6 } },
      { name: "Section reached: Nutrition" },
      { name: "Section time: Nutrition", data: { seconds: 53 } },
    ]);
  });

  it("omits stays under 2 seconds", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Workouts", at: 0 });

    // act
    const events = makeCurrent(stays, { section: "Nutrition", at: 1999 });

    // assert
    expect(events).toEqual([{ name: "Section reached: Nutrition" }]);
  });

  it("reports a stay of 2 seconds", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Workouts", at: 0 });

    // act
    const events = makeCurrent(stays, { section: "Nutrition", at: 2000 });

    // assert
    expect(events).toContainEqual({
      name: "Section time: Workouts",
      data: { seconds: 2 },
    });
  });

  it("caps seconds at 600", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Workouts", at: 0 });

    // act
    const events = stays.hidden(3_600_000);

    // assert
    expect(events).toEqual([
      { name: "Section time: Workouts", data: { seconds: 600 } },
    ]);
  });

  it("sends no Hero time when hidden", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Hero", at: 0 });

    // act
    const events = stays.hidden(30_000);

    // assert
    expect(events).toEqual([]);
  });

  it("sends the current section's time when hidden", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Workouts", at: 0 });

    // act
    const events = stays.hidden(8999);

    // assert
    expect(events).toEqual([
      { name: "Section time: Workouts", data: { seconds: 8 } },
    ]);
  });

  it("restarts the stay when shown", () => {
    // arrange
    const stays = createSectionStays();
    stays.middleMovedTo({ section: "Workouts", at: 0 });
    stays.holdElapsed(1000);
    const whenHidden = stays.hidden(5000);
    stays.shown(60_000);
    stays.middleMovedTo({ section: "Nutrition", at: 63_000 });

    // act
    const afterShown = stays.holdElapsed(64_000);

    // assert
    expect(whenHidden).toEqual([
      { name: "Section time: Workouts", data: { seconds: 4 } },
    ]);
    expect(afterShown).toEqual([
      { name: "Section time: Workouts", data: { seconds: 4 } },
      { name: "Section reached: Nutrition" },
    ]);
  });

  it("keeps a hold that was pending when the tab was hidden", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Hero", at: 0 });
    stays.middleMovedTo({ section: "Workouts", at: 5000 });
    stays.hidden(5500);
    stays.shown(60_000);

    // act
    const events = stays.holdElapsed(61_000);

    // assert
    expect(events).toEqual([{ name: "Section reached: Workouts" }]);
  });

  it("sends nothing for a tab hidden twice in a row", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Workouts", at: 0 });
    stays.hidden(5000);

    // act
    const events = [...stays.hidden(9000), ...stays.left(12_000)];

    // assert
    expect(events).toEqual([]);
  });

  it("keeps the current section when the middle line is on none", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Workouts", at: 0 });
    stays.middleMovedTo({ section: null, at: 4000 });

    // act
    const events = makeCurrent(stays, { section: "Nutrition", at: 9000 });

    // assert
    expect(events).toEqual([
      { name: "Section time: Workouts", data: { seconds: 9 } },
      { name: "Section reached: Nutrition" },
    ]);
  });

  it("cancels a pending hold when the middle line moves onto no section", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Workouts", at: 0 });
    stays.middleMovedTo({ section: "Nutrition", at: 4000 });
    stays.middleMovedTo({ section: null, at: 4500 });

    // act
    const events = [...stays.holdElapsed(5500), ...stays.left(7000)];

    // assert
    expect(events).toEqual([
      { name: "Section time: Workouts", data: { seconds: 7 } },
    ]);
  });

  it("cancels a pending hold when the middle line returns to the current section", () => {
    // arrange
    const stays = createSectionStays();
    makeCurrent(stays, { section: "Workouts", at: 0 });
    stays.middleMovedTo({ section: "Nutrition", at: 4000 });
    stays.middleMovedTo({ section: "Workouts", at: 4500 });

    // act
    const events = [...stays.holdElapsed(5500), ...stays.left(7000)];

    // assert
    expect(events).toEqual([
      { name: "Section time: Workouts", data: { seconds: 7 } },
    ]);
  });

  it("stops after 20 section-time signals", () => {
    // arrange
    const stays = createSectionStays();
    const events = [];

    // act
    for (let visit = 0; visit < 30; visit += 1) {
      events.push(
        ...makeCurrent(stays, {
          section: visit % 2 === 0 ? "Workouts" : "Nutrition",
          at: visit * 5000,
        }),
      );
    }
    events.push(...stays.left(500_000));

    // assert
    expect(
      events.filter(({ name }) => name.startsWith("Section time: ")),
    ).toHaveLength(20);
  });

  it("reports the current section's time on leaving, except Hero", () => {
    // arrange
    const onHero = createSectionStays();
    const onWorkouts = createSectionStays();
    makeCurrent(onHero, { section: "Hero", at: 0 });
    makeCurrent(onWorkouts, { section: "Workouts", at: 0 });

    // act
    const leavingHero = onHero.left(10_000);
    const leavingWorkouts = onWorkouts.left(10_000);

    // assert
    expect(leavingHero).toEqual([]);
    expect(leavingWorkouts).toEqual([
      { name: "Section time: Workouts", data: { seconds: 10 } },
    ]);
  });
});

// The section takes the middle line a second before `at`, so it is current from `at`.
function makeCurrent(
  stays: SectionStays,
  arrival: { section: string; at: number },
) {
  stays.middleMovedTo({ section: arrival.section, at: arrival.at - 1000 });

  return stays.holdElapsed(arrival.at);
}
