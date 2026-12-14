// Run with: npm test  (Node's built-in test runner, no extra dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareFuels, parseDecimal } from '../src/logic.ts';

test('ethanol wins when its cost per km is lower', () => {
  const r = compareFuels({ gasolinePrice: 6.3, ethanolPrice: 4.1, gasolineKmPerL: 12, ethanolKmPerL: 8.5, kmPerMonth: 1000 });
  assert.ok(r);
  assert.equal(r.best, 'ethanol');
  assert.ok(Math.abs(r.gasolineCostPerKm - 0.525) < 1e-9);
  assert.ok(r.monthlySaving > 40 && r.monthlySaving < 50);
});

test('gasoline wins when ethanol is above the break-even ratio', () => {
  const r = compareFuels({ gasolinePrice: 6.0, ethanolPrice: 4.5, gasolineKmPerL: 12, ethanolKmPerL: 8.4, kmPerMonth: 0 });
  assert.ok(r);
  assert.equal(r.best, 'gasoline');
  assert.ok(Math.abs(r.breakEvenRatio - 0.7) < 1e-9);
  assert.equal(r.monthlySaving, 0);
});

test('invalid input returns null', () => {
  assert.equal(compareFuels({ gasolinePrice: 0, ethanolPrice: 4, gasolineKmPerL: 12, ethanolKmPerL: 8, kmPerMonth: 1 }), null);
  assert.equal(compareFuels({ gasolinePrice: 6, ethanolPrice: Number.NaN, gasolineKmPerL: 12, ethanolKmPerL: 8, kmPerMonth: 1 }), null);
});

test('parseDecimal accepts Brazilian and dot decimals', () => {
  assert.equal(parseDecimal('6,29'), 6.29);
  assert.equal(parseDecimal(' 12.5 '), 12.5);
  assert.ok(Number.isNaN(parseDecimal('abc')));
  assert.ok(Number.isNaN(parseDecimal('')));
});
