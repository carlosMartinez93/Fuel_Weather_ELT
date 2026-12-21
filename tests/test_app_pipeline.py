import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "ingestion"))
sys.path.insert(0, str(ROOT / "scripts"))

import anp_latest_prices as anp  # noqa: E402
import export_app_json as exp  # noqa: E402

FIX = ROOT / "tests" / "fixtures"


def test_anp_parse_and_normalize():
    raw = (FIX / "anp" / "sample.csv").read_bytes()
    df = anp.normalize(anp.read_anp_csv(raw), "sample.csv")
    # duplicate row collapsed, row without price dropped
    assert len(df) == 2
    row = df[df["city_name"] == "RIO DE JANEIRO"].iloc[0]
    assert row["cnpj"] == "12345678000190"
    assert abs(row["sale_price"] - 6.29) < 1e-9
    assert str(row["collected_on"]) == "2026-12-01"
    assert row["product_raw"] == "GASOLINA"


def test_anp_layout_change_is_loud():
    import pytest

    with pytest.raises(ValueError, match="layout changed"):
        anp.read_anp_csv(b"a;b\n1;2\n")


def test_export_writes_city_files(tmp_path):
    frames = exp.load_from_dir(FIX / "app_marts")
    meta = exp.export(frames, tmp_path)
    assert meta["n_cities"] == 2  # city without weekly data is skipped
    assert meta["latest_collection"] == "2026-12-02"

    index = json.loads((tmp_path / "cities.json").read_text(encoding="utf-8"))
    assert {c["slug"] for c in index} == {"rj-rio-de-janeiro", "rj-niteroi"}

    rio = json.loads((tmp_path / "cities" / "rj-rio-de-janeiro.json").read_text(encoding="utf-8"))
    gas = rio["products"]["gasoline"]
    assert gas["latest"]["median"] == 6.39
    assert gas["change_vs_prev_week"] == 0.0159
    assert [p["week"] for p in gas["series"]] == ["2026-11-23", "2026-11-30"]
    assert rio["stations"][0]["price"] == 6.09  # sorted cheapest first
    assert rio["stations"][0]["name"] == "Posto Barato"

    niteroi = json.loads((tmp_path / "cities" / "rj-niteroi.json").read_text(encoding="utf-8"))
    assert niteroi["stations"] == []
    assert niteroi["city"]["name"] == "Niterói"


def test_export_writes_states(tmp_path):
    exp.export(exp.load_from_dir(FIX / "app_marts"), tmp_path)
    states = json.loads((tmp_path / "states.json").read_text(encoding="utf-8"))
    assert states["weeks"] == ["2026-11-23", "2026-11-30"]
    br = states["states"]["BR"]["gasoline"]
    assert [p["week"] for p in br] == ["2026-11-23", "2026-11-30"]
    assert br[-1]["median"] == 6.35
    assert states["states"]["RJ"]["ethanol"][0]["n"] == 200


def test_download_retries_then_succeeds(monkeypatch):
    import requests

    calls = {"n": 0}

    class Resp:
        content = b"ok"
        status_code = 200

        def raise_for_status(self):
            pass

    def fake_get(*_a, **_k):
        calls["n"] += 1
        if calls["n"] < 3:
            raise requests.ConnectionError("Network is unreachable")
        return Resp()

    monkeypatch.setattr(anp.requests, "get", fake_get)
    monkeypatch.setattr(anp.time, "sleep", lambda _s: None)
    assert anp.download("https://example.test/x.csv", timeout=1) == b"ok"
    assert calls["n"] == 3


def test_download_gives_up(monkeypatch):
    import pytest
    import requests

    def fake_get(*_a, **_k):
        raise requests.ConnectionError("down")

    monkeypatch.setattr(anp.requests, "get", fake_get)
    monkeypatch.setattr(anp.time, "sleep", lambda _s: None)
    with pytest.raises(RuntimeError, match="after 4 attempts"):
        anp.download("https://example.test/x.csv", timeout=1)
