import type { ProductCode } from './types';

export const PRODUCT_LABEL: Record<ProductCode, string> = {
  gasoline: 'Gasolina comum',
  ethanol: 'Etanol',
  diesel_s10: 'Diesel S10',
  diesel: 'Diesel',
  gasoline_premium: 'Gasolina aditivada',
  cng: 'GNV',
};

export const PRODUCT_UNIT: Record<ProductCode, string> = {
  gasoline: '/L',
  ethanol: '/L',
  diesel_s10: '/L',
  diesel: '/L',
  gasoline_premium: '/L',
  cng: '/m³',
};

export const PRODUCT_ORDER: ProductCode[] = [
  'gasoline',
  'ethanol',
  'diesel_s10',
  'diesel',
  'gasoline_premium',
  'cng',
];

export function brl(value: number | null | undefined, digits = 2): string {
  if (value == null || Number.isNaN(value)) return '–';
  return `R$ ${value.toFixed(digits).replace('.', ',')}`;
}

export function pct(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '–';
  const sign = value > 0 ? '+' : '';
  return `${sign}${(value * 100).toFixed(1).replace('.', ',')}%`;
}

/** "2026-12-01" -> "01/12" (or "01/12/2026" with year). */
export function shortDate(iso: string | null | undefined, withYear = false): string {
  if (!iso) return '–';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return withYear ? `${d}/${m}/${y}` : `${d}/${m}`;
}

/** Whole days between an ISO date and today. */
export function daysAgo(iso: string | null | undefined, today = new Date()): number | null {
  if (!iso) return null;
  const then = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return Math.max(0, Math.round((today.getTime() - then.getTime()) / 86_400_000));
}

/** Lowercase, no accents: used to search city names. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
}
