"""Settings, replacing the hard-coded C:\\Users\\Administrator\\... paths of the old script."""
from __future__ import annotations
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SETTINGS_FILE = ROOT / "data" / "settings.json"

DEFAULTS = {
    "database": "Anime.txt",          # the big table database (relative paths are relative to the repo folder)
    "output": "output.txt",           # where "Save output.txt" writes the freshly generated table
    "listexample": "listexample.txt", # scratch file for the music formatter (optional)
    "review_width": 230,              # Review column is wrapped at ~230 display columns
    "backup_on_save": True,           # copy the database to backups/ before every append/replace
}


def load() -> dict:
    cfg = dict(DEFAULTS)
    if SETTINGS_FILE.exists():
        try:
            cfg.update(json.loads(SETTINGS_FILE.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            pass
    return cfg


def save(new: dict) -> dict:
    cfg = load()
    for k in DEFAULTS:
        if k in new:
            cfg[k] = new[k]
    cfg["review_width"] = int(cfg["review_width"])
    cfg["backup_on_save"] = bool(cfg["backup_on_save"])
    SETTINGS_FILE.parent.mkdir(parents=True, exist_ok=True)
    SETTINGS_FILE.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")
    return cfg


def resolve(path_str: str) -> Path:
    p = Path(str(path_str).strip().strip('"'))
    return p if p.is_absolute() else ROOT / p
