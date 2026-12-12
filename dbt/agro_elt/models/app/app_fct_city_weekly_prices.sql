-- Weekly price distribution by city and product. Weeks start on Monday.
-- Grain: (city_slug, product, week_start).
{{ config(materialized='table') }}

with weekly as (
  select
    city_slug,
    product,
    date_trunc(collected_on, week(monday)) as week_start,
    approx_quantiles(sale_price, 10) as deciles,
    avg(sale_price) as avg_price,
    count(*) as n_obs,
    count(distinct cnpj) as n_stations
  from {{ ref('app_stg_station_prices') }}
  group by 1, 2, 3
)

select
  concat(city_slug, '|', product, '|', cast(week_start as string)) as row_key,
  city_slug,
  product,
  week_start,
  round(deciles[offset(1)], 3) as p10_price,
  round(deciles[offset(5)], 3) as median_price,
  round(deciles[offset(9)], 3) as p90_price,
  round(avg_price, 3) as avg_price,
  n_obs,
  n_stations,
  round(
    safe_divide(
      deciles[offset(5)],
      lag(deciles[offset(5)]) over (partition by city_slug, product order by week_start)
    ) - 1,
    4
  ) as median_change_vs_prev_week
from weekly
