// Pure functions, no React: easy to test (see tests/logic.test.ts).

export interface FuelChoiceInput {
  gasolinePrice: number;
  ethanolPrice: number;
  gasolineKmPerL: number;
  ethanolKmPerL: number;
  kmPerMonth: number;
}

export interface FuelChoice {
  best: 'gasoline' | 'ethanol' | 'tie';
  gasolineCostPerKm: number;
  ethanolCostPerKm: number;
  /** Ethanol price / gasoline price. The rule of thumb says ethanol pays off below 0.70. */
  priceRatio: number;
  /** Ratio below which ethanol is cheaper for THIS car (ethanol km/L / gasoline km/L). */
  breakEvenRatio: number;
  monthlySaving: number;
}

export function compareFuels(i: FuelChoiceInput): FuelChoice | null {
  const values = [i.gasolinePrice, i.ethanolPrice, i.gasolineKmPerL, i.ethanolKmPerL];
  if (values.some((v) => !Number.isFinite(v) || v <= 0)) return null;
  const gasolineCostPerKm = i.gasolinePrice / i.gasolineKmPerL;
  const ethanolCostPerKm = i.ethanolPrice / i.ethanolKmPerL;
  const diff = gasolineCostPerKm - ethanolCostPerKm;
  const km = Number.isFinite(i.kmPerMonth) && i.kmPerMonth > 0 ? i.kmPerMonth : 0;
  const best = Math.abs(diff) < 0.001 ? 'tie' : diff > 0 ? 'ethanol' : 'gasoline';
  return {
    best,
    gasolineCostPerKm,
    ethanolCostPerKm,
    priceRatio: i.ethanolPrice / i.gasolinePrice,
    breakEvenRatio: i.ethanolKmPerL / i.gasolineKmPerL,
    monthlySaving: Math.abs(diff) * km,
  };
}

/** Accepts "6,29", "6.29", " 6,2 " -> number; anything else -> NaN. */
export function parseDecimal(text: string): number {
  const cleaned = text.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return Number.NaN;
  return Number(cleaned);
}
