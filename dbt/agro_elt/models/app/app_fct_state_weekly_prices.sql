-- Weekly price distribution by state and for Brazil as a whole ('BR').
-- Computed from station-level prices, so medians are true medians, not medians of city medians.
-- Grain: (state, product, week_start).
{{ config(materialized='table') }}

with prices as (
  select
    state,
    product,
    date_trunc(collected_on, week(monday)) as week_start,
    sale_price,
    cnpj
  from {{ ref('app_stg_station_prices') }}
),

by_state as (
  select
    state, product, week_start,
    approx_quantiles(sale_price, 10) as deciles,
    count(*) as n_obs,
    count(distinct cnpj) as n_stations
  from prices
  group by 1, 2, 3
),

national as (
  select
    'BR' as state, product, week_start,
    approx_quantiles(sale_price, 10) as deciles,
    count(*) as n_obs,
    count(distinct cnpj) as n_stations
  from prices
  group by 2, 3
),

unioned as (
  select * from by_state
  union all
  select * from national
)

select
  concat(state, '|', product, '|', cast(week_start as string)) as row_key,
  state,
  product,
  week_start,
  round(deciles[offset(1)], 3) as p10_price,
  round(deciles[offset(5)], 3) as median_price,
  round(deciles[offset(9)], 3) as p90_price,
  n_obs,
  n_stations
from unioned
