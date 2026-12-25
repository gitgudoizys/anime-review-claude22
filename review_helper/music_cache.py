"""Soundtrack sorting score S = p * n^a, cached in data/music_scores.json."""
import json
from pathlib import Path

FILE = Path(__file__).resolve().parent.parent / "data" / "music_scores.json"
WEIGHT = 0.35   # sample size weight constant


def add_scores(shows):
    """Set show["music_score"]; only recalculates when a show's track counts change."""
    try:
        cache = json.loads(FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        cache = {}
    changed = False
    for show in shows:
        worthy, total = show.get("music_worthy"), show.get("music_total")
        if worthy is None or not total:
            continue
        key = [worthy, total, WEIGHT]
        entry = cache.get(show["name"])
        if not entry or entry.get("key") != key:
            entry = cache[show["name"]] = {"key": key, "score": round(worthy / total * total ** WEIGHT, 4)}
            changed = True
        show["music_score"] = entry["score"]
    if changed:
        FILE.parent.mkdir(exist_ok=True)
        FILE.write_text(json.dumps(cache, indent=2, ensure_ascii=False), encoding="utf-8")
