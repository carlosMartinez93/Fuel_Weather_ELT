-- Fails if a weekly price distribution is not ordered p10 <= median <= p90.
select row_key from {{ ref('app_fct_city_weekly_prices') }}
where not (p10_price <= median_price and median_price <= p90_price)
union all
select row_key from {{ ref('app_fct_state_weekly_prices') }}
where not (p10_price <= median_price and median_price <= p90_price)
