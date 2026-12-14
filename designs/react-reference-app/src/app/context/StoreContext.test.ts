import { describe, expect, it } from 'vitest';
import { filterChoicesOf, formatStorePrice, listedValuesInDisplayOrder, PRODUCT_GOALS } from './StoreContext';

describe('formatStorePrice', () => {
  it.each([
    [39, 'EUR', '€39.00'],
    [45, 'USD', '$45.00'],
    [1234.5, 'EUR', '€1,234.50'],
    [1234.5, 'USD', '$1,234.50'],
  ] as const)('formats %s %s as %s', (amount, currency, expected) => {
    // arrange
    const price = { amount, currency };

    // act
    const formatted = formatStorePrice(price.amount, price.currency);

    // assert
    expect(formatted).toBe(expected);
  });
});

describe('listedValuesInDisplayOrder', () => {
  it('keeps only the listed values, in the display order', () => {
    // arrange
    const listed = ['Wellness', 'Muscle Building'] as const;

    // act
    const values = listedValuesInDisplayOrder(listed, PRODUCT_GOALS);

    // assert
    expect(values).toEqual(['Muscle Building', 'Wellness']);
  });
});

describe('filterChoicesOf', () => {
  it('offers no choices for a single listed value', () => {
    // arrange
    const listed = ['Fat Loss', 'Fat Loss'] as const;

    // act
    const choices = filterChoicesOf(listed, PRODUCT_GOALS);

    // assert
    expect(choices).toEqual([]);
  });

  it('offers the listed values in display order from two values up', () => {
    // arrange
    const listed = ['Wellness', 'Fat Loss'] as const;

    // act
    const choices = filterChoicesOf(listed, PRODUCT_GOALS);

    // assert
    expect(choices).toEqual(['Fat Loss', 'Wellness']);
  });
});
