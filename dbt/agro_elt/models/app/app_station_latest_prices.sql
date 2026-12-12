-- Latest price per station and product, if collected in the last 42 days.
-- Grain: (cnpj, product).
{{ config(materialized='table') }}

select
  concat(cnpj, '|', product) as row_key,
  cnpj,
  product,
  city_slug,
  station_name,
  brand,
  address,
  district,
  zip_code,
  sale_price,
  collected_on,
  source
from {{ ref('app_stg_station_prices') }}
where collected_on >= date_sub(current_date(), interval 42 day)
qualify row_number() over (partition by cnpj, product order by collected_on desc) = 1
