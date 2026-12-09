import { describe, expect, it } from 'vitest';
import { bundleById, bundlePerMonth, bundleTotal, COACHING_BUNDLES } from './bundles';

describe('coaching bundle prices', () => {
  it('bills the new per-month prices and totals at both price levels', () => {
    const regular = COACHING_BUNDLES.map((b) => [bundlePerMonth(b, 'regular'), bundleTotal(b, 'regular')]);
    const reduced = COACHING_BUNDLES.map((b) => [bundlePerMonth(b, 'reduced'), bundleTotal(b, 'reduced')]);

    expect(regular).toEqual([[159, 159], [143, 429], [133, 798]]);
    expect(reduced).toEqual([[139, 139], [125, 375], [116, 696]]);
  });

  it('keeps the savings badge computed from the one-month price', () => {
    const badge = (id: '3-months' | '6-months', pricing: 'regular' | 'reduced') => {
      const one = bundlePerMonth(bundleById('1-month'), pricing);
      const per = bundlePerMonth(bundleById(id), pricing);
      return Math.floor(((one - per) / one) * 100);
    };

    expect(badge('6-months', 'reduced')).toBe(16);
    expect(badge('3-months', 'reduced')).toBe(10);
  });
});
