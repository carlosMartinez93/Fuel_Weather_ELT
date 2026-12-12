export type ProductCode =
  | 'gasoline'
  | 'ethanol'
  | 'diesel_s10'
  | 'diesel'
  | 'gasoline_premium'
  | 'cng';

export interface CitySummary {
  slug: string;
  name: string;
  state: string;
  n_stations: number;
  last_collected_on: string | null;
}

export interface WeekPoint {
  week: string;
  p10: number;
  median: number;
  p90: number;
  n: number;
}

export interface ProductData {
  latest: WeekPoint;
  change_vs_prev_week: number | null;
  series: WeekPoint[];
}

export interface Station {
  cnpj: string;
  name: string;
  brand: string | null;
  address: string | null;
  district: string | null;
  product: ProductCode;
  price: number;
  collected_on: string;
}

export interface CityData {
  schema_version: number;
  city: CitySummary;
  products: Partial<Record<ProductCode, ProductData>>;
  stations: Station[];
}

export interface Meta {
  schema_version: number;
  generated_at: string;
  latest_collection: string | null;
  n_cities: number;
  sources: string[];
}
