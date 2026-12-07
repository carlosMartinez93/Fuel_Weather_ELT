# POC BigQuery -> Snowflake: Step 1, diagnosis

Scope: `dbt/agro_elt` on `main` at `eee2790`. Nothing here was run against a warehouse; it is a static read of the code.

## Inventory

| Object | Type | Materialization | Reads from |
|---|---|---|---|
| `bronze_weather_daily` | source (Python MERGE) | table, `cluster by location_key` | Open-Meteo |
| `ingestion_state` | table (Python) | table | - |
| `basedosdados.br_anp_precos_combustiveis.microdados` | source (BigQuery public dataset) | external to the project | Base dos Dados |
| `bronze_locations` | seed (5 rows) | table, `latitude/longitude: float64` | csv |
| `silver_weather_daily` | model | view | bronze_weather_daily |
| `silver_prices_weekly` | model | incremental, `merge`, `full_refresh=false`, `on_schema_change=fail` | microdados |
| `gold_dim_location` | model | table | seed |
| `gold_dim_date` | model | table | silver_weather_daily |
| `gold_fct_weather_daily` | model | table | silver_weather_daily |
| `gold_fct_fuel_prices` | model | table | silver_prices_weekly |
| `gold_fct_weather_price` | model | table | fct_weather_daily, dim_location, fct_fuel_prices |
| `gold_corr_rain_price` | model | table | gold_fct_weather_price |
| 2 singular tests, ~35 generic tests | tests | - | - |

No `packages.yml` (dbt_utils is not installed). No macros. dbt-core 1.8.7.

## Source data types (bronze)

| Column | BigQuery | Snowflake target | Note |
|---|---|---|---|
| date | DATE | DATE | |
| location_key, source | STRING | VARCHAR | |
| latitude, longitude, temp_*, precip_sum | FLOAT64 | FLOAT | keep FLOAT, not NUMBER, to match BQ arithmetic |
| ingested_at | TIMESTAMP (UTC) | TIMESTAMP_NTZ (UTC by convention) or TIMESTAMP_TZ | Snowflake default TIMESTAMP is NTZ; decide in step 3 |
| microdados.preco_venda | FLOAT64 (to confirm in step 3) | FLOAT | if loaded as NUMBER, `avg()` rounds to scale and breaks validation |

## BigQuery-specific SQL found

Effort: L = rename/one-liner, M = needs a macro or semantic check, H = needs a design decision.

| # | Where | BigQuery | Snowflake | Effort | Risk |
|---|---|---|---|---|---|
| 1 | `sources.yml` | `database: basedosdados` (public BQ dataset) | does not exist; must export a filtered snapshot and load it | **H** | results only match if both sides read the same snapshot |
| 2 | `silver_prices_weekly`, `gold_fct_weather_price` | `date_trunc(d, week(monday))` | `date_trunc('week', d)` follows `WEEK_START` param (0 = Monday, ISO) | M | `dbt.date_trunc('week', ..)` renders `week` = **Sunday** on BigQuery; do not use it |
| 3 | `silver_prices_weekly` | `approx_quantiles(x, 2)[offset(1)]` | `median(x)` (exact) or `approx_percentile(x, 0.5)` | **H** | approximations differ by engine: median will not match exactly |
| 4 | `silver_prices_weekly`, `gold_fct_weather_price` | `date_sub(d, interval n day)` | `dateadd(day, -n, d)` / `dbt.dateadd` | L | |
| 5 | `gold_fct_weather_price` | `date_diff(a, b, day)` | `datediff(day, b, a)` / `dbt.datediff(b, a, 'day')` | L | argument order is reversed: silent sign flip if translated by hand |
| 6 | `gold_fct_weather_price` | `cross join unnest(generate_array(0, 8)) as lag_weeks` | `lateral flatten(array_generate_range(0, 9))` or `dbt_utils.generate_series(9)` | M | FLATTEN returns VARIANT, needs a cast |
| 7 | `gold_fct_weather_price` | named `window w as (...)` | not supported, inline the OVER clause | L | |
| 8 | `gold_corr_rain_price` | `extract(isoweek from d)` | `weekiso(d)` / `extract(weekiso from d)` | L | |
| 9 | `gold_dim_date` | `format_date('%Y-%m', d)` | `to_char(d, 'YYYY-MM')` | L | |
| 10 | `silver_weather_daily` | `cast(x as float64)`, `as string` | `float`, `varchar` / `dbt.type_float()`, `dbt.type_string()` | L | `string` works in Snowflake, `float64` does not |
| 11 | `dbt_project.yml` seed | `column_types: float64` | `float` | L | |
| 12 | `silver_prices_weekly` | incremental `merge` + `full_refresh=false` | same strategy exists in dbt-snowflake | L | first build is a full build anyway; the 28-day window depends on `{{ this }}` |
| 13 | `profiles.yml` | `type: bigquery`, oauth, `maximum_bytes_billed` | `type: snowflake`, key-pair auth, warehouse/role | L | `maximum_bytes_billed` has no equivalent: the cost guard becomes the resource monitor |
| 14 | `bronze_ddl.sql` | `cluster by location_key` | clustering key not needed at this size | L | |
| 15 | `ingestion/*.py`, `scripts/validate_prices_vs_anp.py` | google-cloud-bigquery client, BQ MERGE | snowflake-connector + `write_pandas` | M | **out of POC scope**, but the client will pay it |

Items from the brief that are **not present**: `SAFE_CAST`, `STRUCT`, `SELECT * EXCEPT`, `partition_by`. Unquoted identifiers will be upper-cased by Snowflake; nothing in the project relies on case.

Things that already work as-is: `using (location_key)`, `corr`, `pow`, `sqrt`, `upper`, `row_number`, `having`, `concat(cast(.. as string), ..)` in the unique tests, `loaded_at_field`.

## Effort summary

- L: 11 items, M: 3 (items 2, 6, 15), H: 2 (items 1 and 3).
- The SQL dialect is the small part. The real work is item 1 (no access to the public dataset) and item 3 (an approximate function that cannot match across engines).
- Estimate for steps 4 (conversion), excluding ingestion: 0.5 to 1 day. [guess, based on 7 models and no macros]
