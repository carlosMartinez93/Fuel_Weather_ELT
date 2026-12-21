"""
One-off backfill of ANP station-level prices since 2022 into `bronze_anp_station_prices`.

Reads the URLs in ingestion/anp_history_files.txt (semester zips and monthly CSVs),
parses each one with the same code as the weekly job and upserts it with the same
MERGE, so it is safe to rerun and it never duplicates rows. Products other than the
ones the app uses are kept in Bronze; dbt filters them.

Env vars: GCP_PROJECT_ID, BQ_DATASET (required).
Usage:
  python ingestion/anp_backfill.py                 # all files in the manifest
  python ingestion/anp_backfill.py --only 2025     # only URLs containing "2025"
  python ingestion/anp_backfill.py --dry-run --file local.zip
"""

from __future__ import annotations

import argparse
import io
import os
import sys
import zipfile
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import anp_latest_prices as anp  # noqa: E402

MANIFEST = Path(__file__).resolve().parent / "anp_history_files.txt"


def read_manifest(path: Path = MANIFEST) -> list[str]:
    return [line.strip() for line in path.read_text(encoding="utf-8").splitlines()
            if line.strip() and not line.lstrip().startswith("#")]


def csv_payloads(raw: bytes, name: str) -> list[tuple[str, bytes]]:
    """A file is either a CSV or a zip with one or more CSVs inside."""
    if raw[:2] == b"PK":
        with zipfile.ZipFile(io.BytesIO(raw)) as zf:
            members = [m for m in zf.namelist() if m.lower().endswith(".csv")]
            if not members:
                raise ValueError(f"{name}: zip has no CSV inside")
            return [(m, zf.read(m)) for m in members]
    return [(name, raw)]


def parse(raw: bytes, name: str) -> pd.DataFrame:
    frames = [anp.normalize(anp.read_anp_csv(data), os.path.basename(member))
              for member, data in csv_payloads(raw, name)]
    return pd.concat(frames, ignore_index=True)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", help="Process only URLs containing this text")
    parser.add_argument("--file", action="append", help="Local file(s) instead of the manifest")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    timeout = int(os.environ.get("ANP_TIMEOUT", "300"))
    sources = args.file or [u for u in read_manifest() if not args.only or args.only in u]
    client = None
    if not args.dry_run:
        from google.cloud import bigquery

        client = bigquery.Client(project=os.environ["GCP_PROJECT_ID"])

    total, failed = 0, []
    for src in sources:
        try:
            raw = Path(src).read_bytes() if args.file else anp.download(src, timeout)
        except RuntimeError as err:  # gov.br unreachable from this runner: keep going, report at the end
            print(f"SKIPPED {src}: {err}")
            failed.append(src)
            continue
        df = parse(raw, os.path.basename(src))
        total += len(df)
        print(f"{os.path.basename(src)}: {len(df)} rows, {df['collected_on'].min()} to {df['collected_on'].max()}")
        if not args.dry_run:
            anp.load(df, client)
    print(f"Done: {total} rows from {len(sources) - len(failed)} of {len(sources)} files")
    if failed:
        print("Rerun later for the skipped files (rows are upserted, so a full rerun is safe too).")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
