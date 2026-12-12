-- Fails if a weekly price distribution is not ordered p10 <= median <= p90.
select *
from {{ ref('app_fct_city_weekly_prices') }}
where not (p10_price <= median_price and median_price <= p90_price)
