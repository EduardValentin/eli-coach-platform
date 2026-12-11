import { describe, expect, it } from 'vitest';
import { restoredExercisesText, restoredWeeksText } from './restoredWeeks';

describe('restoredWeeksText', () => {
  it('names one week back to the first week of the block', () => {
    // act
    const text = restoredWeeksText([7], 5);

    // assert
    expect(text).toBe("Week 7 is back to week 5's sets.");
  });

  it('joins several weeks with a final and', () => {
    // act
    const text = restoredWeeksText([7, 9], 5);

    // assert
    expect(text).toBe("Weeks 7 and 9 are back to week 5's sets.");
  });

  it('groups a run of three or more weeks as a range', () => {
    // act
    const text = restoredWeeksText([6, 7, 8, 10], 5);

    // assert
    expect(text).toBe("Weeks 6–8 and 10 are back to week 5's sets.");
  });

  it('says nothing when no week went back', () => {
    // act
    const text = restoredWeeksText([], 5);

    // assert
    expect(text).toBe('');
  });
});

describe('restoredExercisesText', () => {
  it('says nothing when no exercise has a week back', () => {
    // act
    const text = restoredExercisesText(0);

    // assert
    expect(text).toBe('');
  });

  it('counts one exercise or several', () => {
    // act
    const texts = [restoredExercisesText(1), restoredExercisesText(3)];

    // assert
    expect(texts).toEqual(['1 exercise has weeks back to the sets it starts from', '3 exercises have weeks back to the sets they start from']);
  });
});
