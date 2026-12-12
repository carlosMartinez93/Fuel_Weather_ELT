-- Bronze layer DDL (dataset: analytics_engineering; edit the name below to use another one)
-- Fuel prices for the rainfall study are read directly from the Base dos Dados mirror (see dbt sources).
-- The mobile app also uses bronze_anp_station_prices (direct ANP download, see the end of this file).
-- bronze_locations is a dbt seed (see seeds/bronze_locations.csv).

create table if not exists analytics_engineering.bronze_weather_daily (
  date        date      not null,
  location_key string   not null,
  latitude    float64,
  longitude   float64,
  temp_max    float64,
  temp_min    float64,
  precip_sum  float64,
  source      string,
  ingested_at timestamp
)
cluster by location_key;

create table if not exists analytics_engineering.ingestion_state (
  source           string not null,
  entity           string not null,
  last_loaded_date date,
  updated_at       timestamp
);
-- Station-level ANP prices for the mobile app (last 4 weeks, refreshed weekly).
-- ingestion/anp_latest_prices.py also creates it if it does not exist.
create table if not exists analytics_engineering.bronze_anp_station_prices (
  state string, city_name string, station_name string, cnpj string,
  street string, street_number string, complement string, district string, zip_code string,
  product_raw string, collected_on date, sale_price float64, unit string, brand string,
  source_file string, ingested_at timestamp
)
partition by collected_on
cluster by state, city_name;
