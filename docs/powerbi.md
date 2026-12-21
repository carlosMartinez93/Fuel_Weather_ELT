# Power BI on top of the fuel price marts

The same dbt marts that feed the web dashboard can be read by Power BI Desktop through its native
Google BigQuery connector. Nothing in the pipeline changes: Power BI is just another consumer.

## 1. Connect

1. Power BI Desktop → **Get data** → **Google BigQuery** → sign in with the Google account that has
   access to the GCP project.
2. In the Navigator: your project → `analytics_engineering` → select the tables below.
3. Choose **Import** (not DirectQuery). The marts are small and import keeps the report fast and free.

| Table | Grain | Rows (approx.) | Use |
|---|---|---|---|
| `app_fct_state_weekly_prices` | state × product × week (`state = 'BR'` is Brazil) | ~40k | Brazil and state trends, ranking |
| `app_fct_city_weekly_prices` | city × product × week | ~400k | City trends |
| `app_dim_city` | city | ~420 | City names, state, station count |
| `app_station_latest_prices` | station × product (last 42 days) | ~15k | Cheapest stations table |
| `gold_dim_date` | day | ~1.8k | Calendar (relate on `week_start`) |

Do **not** import `app_stg_station_prices` (millions of station-level rows): everything a report needs
is already aggregated in the marts.

## 2. Model

- `app_dim_city[city_slug]` 1 → * `app_fct_city_weekly_prices[city_slug]`
- `app_dim_city[city_slug]` 1 → * `app_station_latest_prices[city_slug]`
- `gold_dim_date[date_day]` 1 → * `app_fct_state_weekly_prices[week_start]` and `app_fct_city_weekly_prices[week_start]`
- A small product dimension (calculated table) so both facts share one slicer:

```DAX
dim_product =
DATATABLE (
    "product", STRING, "product_label", STRING, "sort", INTEGER,
    {
        { "gasoline", "Gasolina comum", 1 },
        { "ethanol", "Etanol", 2 },
        { "diesel_s10", "Diesel S10", 3 },
        { "diesel", "Diesel", 4 },
        { "gasoline_premium", "Gasolina aditivada", 5 },
        { "cng", "GNV", 6 }
    }
)
```

Relate `dim_product[product]` 1 → * `product` in each fact.

## 3. Measures

Medians cannot be summed or averaged across rows and stay medians, so the measures assume the visual
is sliced to one state (or city), one product and one week, which is how the marts are shaped.

```DAX
Median price =
AVERAGE ( app_fct_state_weekly_prices[median_price] )   -- one row per state/product/week in context

Stations =
SUM ( app_fct_state_weekly_prices[n_stations] )

Median price prev week =
CALCULATE ( [Median price], DATEADD ( gold_dim_date[date_day], -7, DAY ) )

Change vs prev week =
DIVIDE ( [Median price] - [Median price prev week], [Median price prev week] )

Latest week =
CALCULATE ( MAX ( app_fct_state_weekly_prices[week_start] ), ALL ( gold_dim_date ) )

Ethanol / gasoline =
DIVIDE (
    CALCULATE ( [Median price], dim_product[product] = "ethanol" ),
    CALCULATE ( [Median price], dim_product[product] = "gasoline" )
)

Ethanol pays off =
IF ( [Ethanol / gasoline] < 0.7, "Etanol", "Gasolina" )
```

## 4. Suggested pages

1. **Brasil**: cards for gasoline, ethanol and diesel S10 (filter `state = "BR"`, latest week), line chart by week.
2. **Estados**: ranking of `Median price` by state for the latest week, product slicer.
3. **Etanol x gasolina**: `Ethanol / gasoline` by state with a constant line at 70%.
4. **Cidade**: city slicer, weekly trend, and the cheapest stations from `app_station_latest_prices`.

## 5. Refresh and sharing

- The marts refresh on Mondays and Thursdays (`pages.yml`). In Desktop, **Refresh** pulls the new weeks.
- BigQuery is a cloud source, so a scheduled refresh in the Power BI service should not need a gateway.
- *Publish to web* needs a work or school Power BI account. For a portfolio, keep the `.pbix` in this
  folder and add screenshots to the README; the web dashboard is the public link.
