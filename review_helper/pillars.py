"""Category tags ('shallow+…', 'meaningful+…', …) the old script hard-coded as ANSI colours.
Stored in data/pillars.json and editable from the UI."""
from __future__ import annotations
import json
from pathlib import Path

FILE = Path(__file__).resolve().parent.parent / "data" / "pillars.json"
DEFAULT_TAGS = {
    "shallow": {"label": "shallow+…", "color": "#ff8177"},
    "shallow-comedy": {"label": "shallow+… (comedy)", "color": "#fffa66"},
    "meaningful": {"label": "meaningful+…", "color": "#7b6dd8"},
    "meaningful-comedy": {"label": "meaningful+… (comedy)", "color": "#7dced9"},
    "slow": {"label": "slow+…", "color": "#02bc3f"},
}


def load() -> dict:
    if FILE.exists():
        try:
            data = json.loads(FILE.read_text(encoding="utf-8"))
            data.setdefault("tags", dict(DEFAULT_TAGS))
            data.setdefault("map", {})
            fix = {"Non-Plot": "Non-plot", "Humour": "Humor"}
            for seasons in data["map"].values():
                for k, m in seasons.items():
                    seasons[k] = {fix.get(c, c): t for c, t in m.items()}
            return data
        except ValueError:
            pass
    return {"tags": dict(DEFAULT_TAGS), "map": {}}


def save(data: dict):
    FILE.parent.mkdir(parents=True, exist_ok=True)
    FILE.write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")


def set_tag(show: str, season: str, category: str, tag: str | None) -> dict:
    data = load()
    m = data["map"].setdefault(show, {}).setdefault(season, {})
    if tag:
        m[category] = tag
    else:
        m.pop(category, None)
    save(data)
    return data
