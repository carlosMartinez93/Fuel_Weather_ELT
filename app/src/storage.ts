import AsyncStorage from '@react-native-async-storage/async-storage';

const KEYS = {
  city: 'settings.city.v1',
  car: 'settings.car.v1',
  reminder: 'settings.reminder.v1',
  cache: (path: string) => `cache.v1.${path}`,
};

export interface CarSettings {
  gasolineKmPerL: string;
  ethanolKmPerL: string;
  kmPerMonth: string;
}

export const DEFAULT_CAR: CarSettings = { gasolineKmPerL: '12', ethanolKmPerL: '8,4', kmPerMonth: '1000' };

async function getJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function setJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable: the app still works, it just won't remember.
  }
}

export const storage = {
  getCitySlug: () => getJson<string>(KEYS.city),
  setCitySlug: (slug: string) => setJson(KEYS.city, slug),
  getCar: async () => ({ ...DEFAULT_CAR, ...(await getJson<CarSettings>(KEYS.car)) }),
  setCar: (car: CarSettings) => setJson(KEYS.car, car),
  getReminder: async () => (await getJson<boolean>(KEYS.reminder)) ?? false,
  setReminder: (on: boolean) => setJson(KEYS.reminder, on),
  getCached: <T,>(path: string) => getJson<{ savedAt: string; data: T }>(KEYS.cache(path)),
  setCached: (path: string, data: unknown) => setJson(KEYS.cache(path), { savedAt: new Date().toISOString(), data }),
};
