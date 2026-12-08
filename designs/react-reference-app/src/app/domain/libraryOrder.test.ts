import { describe, expect, it } from 'vitest';
import { exercise } from '../../test/programFixtures';
import { inLibraryOrder } from './libraryOrder';

describe('inLibraryOrder', () => {
  it.each([
    {
      scenario: 'by name, whatever her library was stored in',
      library: [exercise('e23', { name: 'Stationary bike' }), exercise('e25', { name: 'Rowing machine' }), exercise('e14', { name: 'Bike Intervals' })],
      expected: ['e14', 'e25', 'e23'],
    },
    {
      scenario: 'by name ignoring case',
      library: [exercise('e1', { name: 'treadmill walk' }), exercise('e2', { name: 'Bike Intervals' }), exercise('e3', { name: 'rowing machine' })],
      expected: ['e2', 'e3', 'e1'],
    },
    {
      scenario: 'by id when two names differ only in case',
      library: [exercise('e9', { name: 'Burpee' }), exercise('e4', { name: 'burpee' })],
      expected: ['e4', 'e9'],
    },
  ])('lists her library $scenario', ({ library, expected }) => {
    // arrange
    const stored = library;

    // act
    const ordered = inLibraryOrder(stored);

    // assert
    expect(ordered.map(item => item.id)).toEqual(expected);
  });

  it('leaves the library it was given in its own order', () => {
    // arrange
    const library = [exercise('e23', { name: 'Stationary bike' }), exercise('e14', { name: 'Bike Intervals' })];

    // act
    inLibraryOrder(library);

    // assert
    expect(library.map(item => item.id)).toEqual(['e23', 'e14']);
  });
});
