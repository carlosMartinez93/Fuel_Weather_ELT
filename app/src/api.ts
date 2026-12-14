import { DATA_BASE_URL } from './config';
import { storage } from './storage';
import type { CityData, CitySummary, Meta } from './types';

export interface Fetched<T> {
  data: T;
  /** true when the network failed and we are showing the last saved copy. */
  offline: boolean;
}

async function fetchJson<T>(path: string): Promise<Fetched<T>> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    const res = await fetch(`${DATA_BASE_URL}/${path}`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as T;
    await storage.setCached(path, data);
    return { data, offline: false };
  } catch (err) {
    const cached = await storage.getCached<T>(path);
    if (cached) return { data: cached.data, offline: true };
    throw err;
  }
}

export const api = {
  meta: () => fetchJson<Meta>('meta.json'),
  cities: () => fetchJson<CitySummary[]>('cities.json'),
  city: (slug: string) => fetchJson<CityData>(`cities/${encodeURIComponent(slug)}.json`),
};
