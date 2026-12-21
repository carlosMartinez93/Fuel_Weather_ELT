"""
Export the app marts to static JSON files served by GitHub Pages.

Layout (under --out, default site/data/v1):
  meta.json                 generation time, latest collection date, sources
  cities.json               [{slug, name, state, n_stations, last_collected_on}]
  cities/<slug>.json        weekly series per product + latest station prices
  states.json               weekly series per state and product, plus Brazil as "BR" (web dashboard)

The app only ever reads these files: no credentials in the app, no query cost per user.

Usage:
  python scripts/export_app_json.py                  # reads BigQuery (GCP_PROJECT_ID, BQ_DATASET)
  python scripts/export_app_json.py --from-dir DIR   # reads cities.csv, weekly.csv, stations.csv (tests)
"""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
from datetime import date, datetime, timezone
from pathlib import Path

import pandas as pd

SCHEMA_VERSION = 1
WEEKS_IN_SERIES = 52  # per city file (app sparkline and dashboard city chart)
STATES_SCHEMA_VERSION = 2  # columnar layout, see build_states_payload
PRODUCTS = ["gasoline", "ethanol", "diesel_s10", "diesel", "gasoline_premium", "cng"]

QUERIES = {
    "cities": "select city_slug, city_name, state, n_stations, last_collected_on from `{ds}.app_dim_city`",
    "weekly": (
        "select city_slug, product, week_start, p10_price, median_price, p90_price, n_stations, "
        "median_change_vs_prev_week from `{ds}.app_fct_city_weekly_prices` "
        "where week_start >= date_sub(current_date(), interval 53 week)"
    ),
    "states": (
        "select state, product, week_start, p10_price, median_price, p90_price, n_stations "
        "from `{ds}.app_fct_state_weekly_prices`"
    ),
    "stations": (
        "select cnpj, product, city_slug, station_name, brand, address, district, sale_price, collected_on "
        "from `{ds}.app_station_latest_prices`"
    ),
}


def _clean(value):
    """JSON-safe scalar: dates to ISO strings, NaN to None, numpy to Python."""
    if value is None:
        return None
    if isinstance(value, float) and math.isnan(value):
        return None
    if isinstance(value, (date, datetime, pd.Timestamp)):
        return pd.Timestamp(value).date().isoformat()
    if hasattr(value, "item"):
        return _clean(value.item())
    if value is pd.NA:
        return None
    return value


def _title(text):
    if not isinstance(text, str):
        return text
    return text.title() if text.isupper() else text


def load_from_bigquery() -> dict[str, pd.DataFrame]:
    from google.cloud import bigquery

    project = os.environ["GCP_PROJECT_ID"]
    ds = f"{project}.{os.environ['BQ_DATASET']}"
    client = bigquery.Client(project=project)
    return {name: client.query(sql.format(ds=ds)).to_dataframe() for name, sql in QUERIES.items()}


def load_from_dir(path: Path) -> dict[str, pd.DataFrame]:
    return {name: pd.read_csv(path / f"{name}.csv", dtype={"cnpj": str}) for name in QUERIES}


def build_city_payload(slug: str, city: dict, weekly: pd.DataFrame, stations: pd.DataFrame) -> dict:
    products = {}
    for product, grp in weekly.groupby("product"):
        grp = grp.sort_values("week_start").tail(WEEKS_IN_SERIES)
        series = [
            {
                "week": _clean(r.week_start),
                "p10": _clean(r.p10_price),
                "median": _clean(r.median_price),
                "p90": _clean(r.p90_price),
                "n": _clean(r.n_stations),
            }
            for r in grp.itertuples()
        ]
        last = grp.iloc[-1]
        products[product] = {
            "latest": series[-1],
            "change_vs_prev_week": _clean(last.median_change_vs_prev_week),
            "series": series,
        }
    station_rows = [
        {
            "cnpj": r.cnpj,
            "name": _title(_clean(r.station_name)),
            "brand": _title(_clean(r.brand)),
            "address": _title(_clean(r.address)),
            "district": _title(_clean(r.district)),
            "product": r.product,
            "price": _clean(r.sale_price),
            "collected_on": _clean(r.collected_on),
        }
        for r in stations.sort_values(["product", "sale_price"]).itertuples()
    ]
    return {
        "schema_version": SCHEMA_VERSION,
        "city": city,
        "products": {p: products[p] for p in PRODUCTS if p in products},
        "stations": station_rows,
    }


def build_states_payload(states: pd.DataFrame) -> dict:
    """Columnar layout, aligned to one shared week axis, so years of history stay small:

    {"schema_version": 2, "weeks": ["2022-01-03", ...],
     "states": {"BR": {"gasoline": {"median": [...], "p10": [...], "p90": [...], "n": [...]}}}}

    A week with no data for a state/product is null in every array.
    """
    payload: dict = {"schema_version": STATES_SCHEMA_VERSION, "weeks": [], "states": {}}
    if states.empty:
        return payload
    weeks = sorted({_clean(w) for w in states["week_start"]})
    pos = {w: i for i, w in enumerate(weeks)}
    payload["weeks"] = weeks
    cols = {"median": "median_price", "p10": "p10_price", "p90": "p90_price", "n": "n_stations"}
    for (state, product), grp in states.groupby(["state", "product"]):
        arrays = {k: [None] * len(weeks) for k in cols}
        for r in grp.itertuples():
            i = pos[_clean(r.week_start)]
            for k, c in cols.items():
                arrays[k][i] = _clean(getattr(r, c))
        payload["states"].setdefault(state, {})[product] = arrays
    return payload


def export(frames: dict[str, pd.DataFrame], out: Path) -> dict:
    if out.exists():
        shutil.rmtree(out)
    (out / "cities").mkdir(parents=True)

    cities_df = frames["cities"].sort_values(["state", "city_name"])
    weekly = frames["weekly"]
    stations = frames["stations"]
    weekly_by_city = dict(tuple(weekly.groupby("city_slug")))
    stations_by_city = dict(tuple(stations.groupby("city_slug")))

    index = []
    for r in cities_df.itertuples():
        if r.city_slug not in weekly_by_city:
            continue
        city = {
            "slug": r.city_slug,
            "name": _clean(r.city_name),
            "state": r.state,
            "n_stations": _clean(r.n_stations),
            "last_collected_on": _clean(r.last_collected_on),
        }
        index.append(city)
        payload = build_city_payload(
            r.city_slug,
            city,
            weekly_by_city[r.city_slug],
            stations_by_city.get(r.city_slug, stations.iloc[0:0]),
        )
        (out / "cities" / f"{r.city_slug}.json").write_text(
            json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
        )

    latest = max((c["last_collected_on"] for c in index if c["last_collected_on"]), default=None)
    meta = {
        "schema_version": SCHEMA_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "latest_collection": latest,
        "n_cities": len(index),
        "sources": [
            "ANP - Levantamento de Precos de Combustiveis (dados abertos, ultimas 4 semanas)",
            "Base dos Dados - br_anp_precos_combustiveis.microdados (historico)",
        ],
    }
    (out / "states.json").write_text(
        json.dumps(build_states_payload(frames["states"]), ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    (out / "cities.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


def main(argv=None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="site/data/v1")
    parser.add_argument("--from-dir", help="Read CSV fixtures instead of BigQuery")
    args = parser.parse_args(argv)
    frames = load_from_dir(Path(args.from_dir)) if args.from_dir else load_from_bigquery()
    meta = export(frames, Path(args.out))
    print(json.dumps(meta, ensure_ascii=False))
    if meta["n_cities"] == 0:
        raise SystemExit("No cities exported: refusing to publish an empty dataset")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
