-- One row per city that has at least one price in the last 26 weeks.
{{ config(materialized='table') }}

with directory as (
  select
    {{ city_slug('nome', 'sigla_uf') }} as city_slug,
    id_municipio,
    nome as city_name
  from {{ source('basedosdados_directories', 'municipio') }}
),

cities as (
  select
    city_slug,
    any_value(state) as state,
    any_value(city_name_raw) as city_name_raw,
    max(collected_on) as last_collected_on,
    count(distinct cnpj) as n_stations
  from {{ ref('app_stg_station_prices') }}
  group by 1
)

select
  c.city_slug,
  d.id_municipio,
  coalesce(d.city_name, initcap(lower(c.city_name_raw))) as city_name,
  c.state,
  c.last_collected_on,
  c.n_stations
from cities c
left join directory d using (city_slug)
