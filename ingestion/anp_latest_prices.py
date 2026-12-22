"""
Weekly ingestion of ANP station-level fuel prices (last 4 weeks) -> BigQuery Bronze.

Why this exists
- The Base dos Dados mirror lags the ANP survey by roughly 7 weeks. That is fine
  for the rainfall study, but an app that shows "this week's price" needs fresher data.
- ANP publishes the last 4 weeks of its price survey (LPC), by gas station, as CSV files.
  This script downloads them and upserts them into `bronze_anp_station_prices`.

Key: (cnpj, product_raw, collected_on). Reruns update rows instead of duplicating them.

Env vars: GCP_PROJECT_ID (required), BQ_DATASET (required), ANP_TIMEOUT (optional, seconds).
Run with --dry-run --file path.csv to parse a local file without touching BigQuery.
"""

from __future__ import annotations

import argparse
import io
import os
import sys
import time
from datetime import datetime, timezone

import socket

import pandas as pd
import requests
import urllib3.util.connection as urllib3_connection

# GitHub runners have no IPv6 route, and www.gov.br publishes AAAA records, so a failed
# IPv4 attempt used to surface as a misleading "Network is unreachable" (Errno 101).
# Use IPv4 only, so errors show the real cause. Note: gov.br also refuses connections
# from some runner IPs for a while; the workflows tolerate that (see pages.yml, ci.yml).
urllib3_connection.allowed_gai_family = lambda: socket.AF_INET

ANP_BASE = "https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/qus"
ANP_FILES = [
    f"{ANP_BASE}/ultimas-4-semanas-gasolina-etanol.csv",
    f"{ANP_BASE}/ultimas-4-semanas-diesel-gnv.csv",
]

RENAME = {
    "Estado - Sigla": "state",
    "Municipio": "city_name",
    "Revenda": "station_name",
    "CNPJ da Revenda": "cnpj",
    "Nome da Rua": "street",
    "Numero Rua": "street_number",
    "Complemento": "complement",
    "Bairro": "district",
    "Cep": "zip_code",
    "Produto": "product_raw",
    "Data da Coleta": "collected_on",
    "Valor de Venda": "sale_price",
    "Unidade de Medida": "unit",
    "Bandeira": "brand",
}

TARGET_TABLE = "bronze_anp_station_prices"
STAGING_TABLE = "_stg_anp_station_prices"


def read_anp_csv(raw: bytes) -> pd.DataFrame:
    """Parse one ANP CSV (';' separated, Brazilian decimal comma, dd/mm/yyyy dates)."""
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin-1")  # older ANP files
    df = pd.read_csv(io.StringIO(text), sep=";", dtype=str)
    df.columns = [c.strip() for c in df.columns]
    missing = [c for c in RENAME if c not in df.columns]
    if missing:
        raise ValueError(f"ANP file layout changed, missing columns: {missing}")
    return df


def normalize(df: pd.DataFrame, source_file: str) -> pd.DataFrame:
    """Keep the columns the app needs, with clean types."""
    out = df[list(RENAME)].rename(columns=RENAME).copy()
    for col in out.columns:
        out[col] = out[col].astype("string").str.strip()
    out["cnpj"] = out["cnpj"].str.replace(r"\D", "", regex=True)
    out["zip_code"] = out["zip_code"].str.replace(r"\D", "", regex=True)
    out["product_raw"] = out["product_raw"].str.upper()
    out["collected_on"] = pd.to_datetime(out["collected_on"], format="%d/%m/%Y", errors="coerce").dt.date
    out["sale_price"] = pd.to_numeric(
        out["sale_price"].str.replace(".", "", regex=False).str.replace(",", ".", regex=False),
        errors="coerce",
    )
    out = out.dropna(subset=["cnpj", "product_raw", "collected_on", "sale_price"])
    out = out[out["cnpj"].str.len() == 14]
    # Same station, product and day can appear twice in a file: keep one row.
    out = out.drop_duplicates(subset=["cnpj", "product_raw", "collected_on"], keep="last")
    out["source_file"] = source_file
    out["ingested_at"] = datetime.now(timezone.utc)
    return out.reset_index(drop=True)


def download(url: str, timeout: int, attempts: int = 4, backoff: float = 15.0) -> bytes:
    """GET with retries: gov.br sometimes refuses connections from CI runners for a minute or two."""
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            resp = requests.get(url, timeout=timeout, headers={"User-Agent": "fuel-weather-elt/1.0"})
            resp.raise_for_status()
            return resp.content
        except (requests.ConnectionError, requests.Timeout, requests.HTTPError) as err:
            status = getattr(getattr(err, "response", None), "status_code", None)
            if status is not None and 400 <= status < 500 and status != 429:
                raise  # a 404 will not fix itself
            last_error = err
            if attempt < attempts:
                wait = backoff * attempt
                print(f"Download failed ({err.__class__.__name__}), retry {attempt}/{attempts - 1} in {wait:.0f}s: {url}")
                time.sleep(wait)
    raise RuntimeError(f"Could not download {url} after {attempts} attempts") from last_error


def merge_sql(project: str, dataset: str) -> str:
    cols = list(RENAME.values()) + ["source_file", "ingested_at"]
    updates = ",\n      ".join(f"{c} = S.{c}" for c in cols if c not in ("cnpj", "product_raw", "collected_on"))
    return f"""
    MERGE `{project}.{dataset}.{TARGET_TABLE}` T
    USING `{project}.{dataset}.{STAGING_TABLE}` S
    ON T.cnpj = S.cnpj AND T.product_raw = S.product_raw AND T.collected_on = S.collected_on
    WHEN MATCHED THEN UPDATE SET
      {updates}
    WHEN NOT MATCHED THEN INSERT ({", ".join(cols)})
    VALUES ({", ".join("S." + c for c in cols)})
    """


def ddl_sql(project: str, dataset: str) -> str:
    return f"""
    create table if not exists `{project}.{dataset}.{TARGET_TABLE}` (
      state string, city_name string, station_name string, cnpj string,
      street string, street_number string, complement string, district string, zip_code string,
      product_raw string, collected_on date, sale_price float64, unit string, brand string,
      source_file string, ingested_at timestamp
    )
    partition by collected_on
    cluster by state, city_name
    """


def ensure_no_partition_expiration(client, project: str, dataset: str) -> None:
    """The dataset may carry a default partition expiration (BigQuery sandbox projects get 60
    days). It applies to this date-partitioned table and silently drops older partitions, so
    history would vanish right after a backfill. Clear it on the table and log the settings."""
    ds = client.get_dataset(f"{project}.{dataset}")
    table = client.get_table(f"{project}.{dataset}.{TARGET_TABLE}")
    tp = table.time_partitioning
    print(
        f"{dataset}: default_partition_expiration_ms={ds.default_partition_expiration_ms}, "
        f"default_table_expiration_ms={ds.default_table_expiration_ms}; "
        f"{TARGET_TABLE}: partition_expiration_ms={tp.expiration_ms if tp else None}, expires={table.expires}"
    )
    if (tp and tp.expiration_ms) or table.expires:
        try:
            client.query(
            f"alter table `{project}.{dataset}.{TARGET_TABLE}` "
                "set options (partition_expiration_days = null, expiration_timestamp = null)"
            ).result()
            print(f"Cleared partition/table expiration on {TARGET_TABLE}")
        except Exception as exc:  # e.g. BigQuery sandbox projects cannot lift the limit
            print(f"::warning::Could not clear expiration on {TARGET_TABLE}: {exc}")


def load(df: pd.DataFrame, client=None) -> None:
    """Upsert a normalized frame into the Bronze table (staging load + MERGE)."""
    from google.cloud import bigquery  # imported here so --dry-run needs no GCP libs

    project = os.environ["GCP_PROJECT_ID"]
    dataset = os.environ["BQ_DATASET"]
    client = client or bigquery.Client(project=project)
    client.query(ddl_sql(project, dataset)).result()
    ensure_no_partition_expiration(client, project, dataset)
    job = client.load_table_from_dataframe(
        df,
        f"{project}.{dataset}.{STAGING_TABLE}",
        job_config=bigquery.LoadJobConfig(write_disposition="WRITE_TRUNCATE"),
    )
    job.result()
    client.query(merge_sql(project, dataset)).result()
    print(f"Merged {len(df)} rows into {dataset}.{TARGET_TABLE}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    parser.add_argument("--file", action="append", help="Local CSV instead of downloading (repeatable)")
    parser.add_argument("--dry-run", action="store_true", help="Parse only, do not load into BigQuery")
    args = parser.parse_args(argv)

    timeout = int(os.environ.get("ANP_TIMEOUT", "120"))
    frames = []
    sources = args.file or ANP_FILES
    for src in sources:
        raw = open(src, "rb").read() if args.file else download(src, timeout)
        frames.append(normalize(read_anp_csv(raw), os.path.basename(src)))
    df = pd.concat(frames, ignore_index=True)
    if df.empty:
        raise RuntimeError("ANP files had no valid rows")

    print(
        f"Parsed {len(df)} rows, {df['cnpj'].nunique()} stations, "
        f"dates {df['collected_on'].min()} to {df['collected_on'].max()}"
    )
    if not args.dry_run:
        load(df)
    return 0


if __name__ == "__main__":
    sys.exit(main())
