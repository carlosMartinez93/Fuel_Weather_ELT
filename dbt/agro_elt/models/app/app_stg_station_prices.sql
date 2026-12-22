-- Station-level prices for the app and the dashboard, since var('app_history_start').
-- Main source: the direct ANP download (weekly job + one-off backfill since 2022).
-- The Base dos Dados mirror fills gaps, if it has any rows the direct files lack. When both have the same (station, product, day),
-- the direct file wins.
-- Clustered, not partitioned: the production dataset has a default partition expiration,
-- which silently deletes date partitions older than the limit right after they are written.
{{ config(materialized='table', cluster_by=['state', 'product']) }}

with directory as (
  select id_municipio, nome as city_name, sigla_uf as state
  from {{ source('basedosdados_directories', 'municipio') }}
),

mirror as (
  select
    'bd_mirror' as source,
    m.sigla_uf as state,
    d.city_name as city_name_raw,
    m.cnpj_revenda as cnpj,
    m.nome_estabelecimento as station_name,
    m.bandeira_revenda as brand,
    m.endereco_revenda as address,
    m.bairro_revenda as district,
    m.cep_revenda as zip_code,
    {{ app_product_code('m.produto') }} as product,
    m.data_coleta as collected_on,
    m.preco_venda as sale_price
  from {{ source('basedosdados', 'microdados') }} m
  left join directory d using (id_municipio)
  where m.ano >= extract(year from date('{{ var("app_history_start") }}'))
    and m.data_coleta >= date('{{ var("app_history_start") }}')
),

direct as (
  select
    'anp_direct' as source,
    state,
    city_name as city_name_raw,
    cnpj,
    station_name,
    brand,
    trim(concat(coalesce(street, ''), ' ', coalesce(street_number, ''), ' ', coalesce(complement, ''))) as address,
    district,
    zip_code,
    {{ app_product_code('product_raw') }} as product,
    collected_on,
    sale_price
  from {{ source('bronze_app', 'bronze_anp_station_prices') }}
  where collected_on >= date('{{ var("app_history_start") }}')
),

unioned as (
  select * from mirror
  union all
  select * from direct
)

select
  source,
  state,
  {{ city_slug('city_name_raw', 'state') }} as city_slug,
  city_name_raw,
  regexp_replace(cnpj, r'\D', '') as cnpj,
  station_name,
  brand,
  address,
  district,
  zip_code,
  product,
  collected_on,
  sale_price
from unioned
where product is not null
  and city_name_raw is not null
  and sale_price between 1 and 20
qualify row_number() over (
  partition by regexp_replace(cnpj, r'\D', ''), product, collected_on
  order by case source when 'anp_direct' then 0 else 1 end
) = 1
