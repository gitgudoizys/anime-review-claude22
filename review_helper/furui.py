"""Old per-episode asps tallies (Furui.txt, "pluses/minuses"), linked to Anime.txt."""
import re
from difflib import SequenceMatcher
from pathlib import Path
from .analysis import analyze_show

FILE = Path(__file__).resolve().parent.parent / "Furui.txt"
COLUMNS = {"main": "Main", "sp": "Story / Plot", "np": "Non-plot", "humor": "Humor", "humour": "Humor",
           "fs": "Fan-service Toleration", "dia": "Dialogue", "wb": "World-building", "char": "Characters",
           "vis": "Visuals", "sound": "Sound", "enj": "Enjoyment"}


def key(text):
    return re.sub(r"[^a-z0-9]", "", re.sub(r"\[.*?\]", "", text.lower()))


def pair(cell):
    plus, _, minus = cell.partition("/")
    return [int(plus.strip() or 0), int(minus.strip() or 0)]


def parse(text):
    tables, name, table, columns = [], None, None, []
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("* "):
            name, table = line[2:].strip(), None
            continue
        head = re.match(r"((?:Season|Movie|OVA) \d+)\s*\(episodes (\d+) to \d+\)", line)
        if head:
            # numbering restarting at 1 with no new heading means the show's name is missing
            if head[2] == "1" and any(t["name"] == name for t in tables):
                name = None
            table = {"name": name, "installment": head[1], "episodes": [], "ovr": None}
            tables.append(table)
            continue
        parts = [p.strip() for p in line.split("|")]
        if not table or len(parts) < 2:
            continue
        if parts[0] == "Episode":
            columns = [COLUMNS.get(p.lower()) for p in parts[1:]]
        elif parts[0].startswith("asps") or parts[0] == "OVR":
            cells = {c: pair(v) for c, v in zip(columns, parts[1:]) if c}
            if parts[0] == "OVR":
                table["ovr"] = cells
            else:
                table["episodes"].append(cells)
    return tables


def find(name, shows):
    wanted = key(name or "")
    if not wanted:
        return None
    exact = next((s for s in shows if key(s["title"]) == wanted), None) or next((s for s in shows if wanted in key(s["title"])), None)
    if exact:
        return exact
    ratio = lambda s: SequenceMatcher(None, wanted, key(s["title"])).ratio()   # forgives spelling slips
    best = max(shows, key=ratio, default=None)
    return best if best and ratio(best) > 0.85 else None


def load(database_shows):
    if not FILE.exists():
        return []
    tables = parse(FILE.read_text(encoding="utf-8-sig"))
    known = [analyze_show(s) for s in database_shows]
    out = []
    for table in tables:
        show, inst = find(table["name"], known), None
        if show:
            inst = next((i for i in show["installments"] if i["installment"] == table["installment"]), None)
            if not inst:   # e.g. a film filed as "Season 3": match on episode count
                taken = {t["installment"] for t in tables if t["name"] == table["name"]}
                same = [i for i in show["installments"] if i["installment"] not in taken and len(i["scores"]) == len(table["episodes"])]
                inst = same[0] if len(same) == 1 else None
        label = inst["installment"] if inst else table["installment"]
        found = ((show or {}).get("average") or {}).get("categories", {}).get(label, {}) if inst else {}
        mismatch = []
        for column, value in (table["ovr"] or {}).items():
            total = [sum(e[column][k] for e in table["episodes"]) for k in (0, 1)]
            if total != value:
                mismatch.append(f"{column}: rows add to {total[0]}/{total[1]}, OVR says {value[0]}/{value[1]}")
        out.append({"show": show["name"] if show else None, "title": show["title"] if show else table["name"] or "Unnamed table",
                    "installment": label, "episodes": table["episodes"], "mismatch": mismatch,
                    "scores": inst["scores"] if inst and len(inst["scores"]) == len(table["episodes"]) else [],
                    "cats": {c: v["score"] for c, v in found.items() if v.get("score") is not None}})
    return out
