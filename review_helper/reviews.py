"""Per-episode shorthand and the consistency check against past reviews.

Review input understood (same as the old script):
    {1}                      <- episode marker inside the review text
    mvp1: Slayer. Elf Girl   <- MVPs of global episode 1, separated by '.'
    asps1: main++-, np--+    <- plus/minus tally per category of global episode 1
"""
from __future__ import annotations
import re
from collections import defaultdict

from tabulate import tabulate

from .analysis import CATEGORIES, category_scores
from . import pillars

CAT_KEYS = ["main", "sp", "np", "humor", "fs", "dia", "wb", "char", "vis", "sound", "enj"]


def format_count(plus: int, minus: int) -> str:
    if plus == 0 and minus == 0:
        return "/"
    if plus == 0:
        return f"/{minus}"
    if minus == 0:
        return f"{plus}/"
    return f"{plus}/{minus}"


def parse_review_input(text: str) -> dict:
    """Splits pasted review text into the real review, the asps tallies and the MVP lines."""
    content, tallies, mvps = [], {}, defaultdict(list)
    for line in (text or "").splitlines():
        if line == "stop":              # old sentinel – harmless to keep
            break
        s = line.lstrip()
        if s.startswith("asps"):
            parts = s.split(":", 1)
            if len(parts) != 2:
                continue
            digits = "".join(ch for ch in parts[0] if ch.isdigit())
            if not digits:
                continue
            ep = int(digits)
            tallies.setdefault(ep, {k: [0, 0] for k in CAT_KEYS})
            for tok in parts[1].split(","):
                m = re.match(r"([a-zA-Z]+)([+\-]+)", tok.strip())
                if m:
                    key = m.group(1).lower()
                    if key == "humour":      # accept the British spelling
                        key = "humor"
                    if key in CAT_KEYS:
                        tallies[ep][key][0] += m.group(2).count("+")
                        tallies[ep][key][1] += m.group(2).count("-")
        elif s.startswith("mvp"):
            m = re.match(r"mvp(\d+): (.+)", s)
            if m:
                for name in [n.strip() for n in m.group(2).split(".") if n.strip()]:
                    mvps[int(m.group(1))].append(name)
        else:
            content.append(line)
    body = "\n".join(content).strip("\n")
    return {"content": body if body.strip() else "", "tallies": tallies, "mvps": dict(mvps)}


def analyze_reviews(texts: list[str], boundaries: list[int], names: list[str] | None = None, show_name: str = "") -> dict:
    """texts: one review per installment, boundaries: cumulative episode numbers [0, 12, 24]."""
    tallies, mvp_by_ep, mvp_counts, contents = {}, defaultdict(list), defaultdict(int), []
    for t in texts:
        p = parse_review_input(t)
        contents.append(p["content"])
        for ep, cats in p["tallies"].items():
            tallies.setdefault(ep, {k: [0, 0] for k in CAT_KEYS})
            for k, (a, b) in cats.items():
                tallies[ep][k][0] += a
                tallies[ep][k][1] += b
        for ep, mvp_names in p["mvps"].items():
            for who in mvp_names:
                mvp_counts[who] += 1
                mvp_by_ep[ep].append(who)
    tables = []
    for idx in range(len(boundaries) - 1):
        start, end = boundaries[idx] + 1, boundaries[idx + 1]
        eps = [e for e in sorted(tallies) if start <= e <= end]
        if not eps:
            continue
        total = {k: [0, 0] for k in CAT_KEYS}
        rows = []
        for e in eps:
            cells = []
            for k in CAT_KEYS:
                plus, minus = tallies[e][k]
                total[k][0] += plus
                total[k][1] += minus
                cells.append({"plus": plus, "minus": minus, "text": format_count(plus, minus)})
            rows.append({"label": f"asps{e}", "episode": e, "cells": cells})
        rows.append({"label": "OVR", "episode": None, "cells": [
            {"plus": a, "minus": b, "text": format_count(a, b)} for a, b in (total[k] for k in CAT_KEYS)]})
        tb = {"installment_index": idx, "start": start, "end": end, "keys": CAT_KEYS, "rows": rows}
        nm = names[idx] if names and idx < len(names) else f"Installment {idx + 1}"
        tb["title"] = f"{nm} (episodes {start} to {end}):"
        tb["text"] = tally_text(tb, tb["title"])
        tables.append(tb)
    full = ("* " + show_name + "\n" if show_name else "") + "\n\n".join(t["text"] for t in tables)
    return {"full_text": full, "contents": contents, "tallies": {int(k): v for k, v in tallies.items()}, "tables": tables,
            "mvp_by_episode": {int(k): v for k, v in mvp_by_ep.items()}, "mvp_counts": dict(mvp_counts)}


def mvp_counts_in_range(mvp_by_episode: dict, start: int, end: int) -> list[tuple[str, int]]:
    counts = defaultdict(int)
    for ep in range(start, end + 1):
        for n in mvp_by_episode.get(ep, []):
            counts[n] += 1
    return sorted(counts.items(), key=lambda x: -x[1])


def mvp_in_range(mvp_by_episode: dict, start: int, end: int) -> str:
    top = mvp_counts_in_range(mvp_by_episode, start, end)[:4]
    return "MVPs of the arc: " + ", ".join(f"{n}: {c}" for n, c in top)


def tally_text(tb: dict, title: str) -> str:
    """The exact layout of the old script's console output (tabulate 'presto')."""
    rows = [[r["label"]] + [c["text"] for c in r["cells"]] for r in tb["rows"]]
    return f"{title}\n" + tabulate(rows, headers=["Episode"] + tb["keys"], tablefmt="presto")


def calibration(db, new_review: str, threshold: float = 1.0, exclude: str | None = None) -> dict:
    """Which past shows scored the same category within +-threshold? (The 'Average review' comparison.)"""
    new = category_scores(new_review)
    tags = pillars.load()
    result = []
    for nkey, nvals in new.items():
        label = {"s": "Season", "m": "Movie", "o": "OVA"}[nkey[0]] + " " + nkey[1:]
        cats = []
        for i, cat in enumerate(CATEGORIES):
            n = nvals[i]
            if n is None:
                continue
            matches = []
            for show in db.shows:
                if exclude and show.name == exclude:
                    continue
                avg = show.average
                if not avg or not avg.cells.get("Review"):
                    continue
                for okey, ovals in category_scores(avg.cells["Review"]).items():
                    o = ovals[i]
                    if o is None or abs(n - o) > threshold:
                        continue
                    olabel = {"s": "Season", "m": "Movie", "o": "OVA"}[okey[0]] + " " + okey[1:]
                    diff = round(abs(n - o), 2)
                    tag = tags["map"].get(show.name, {}).get(olabel, {}).get(cat)
                    matches.append({"show": show.name, "season": olabel, "score": o, "diff": diff,
                                    "dir": "higher" if o > n else ("lower" if o < n else "same"), "tag": tag})
            matches.sort(key=lambda m: -m["score"])
            cats.append({"category": cat, "score": n, "matches": matches})
        result.append({"key": nkey, "label": label, "categories": cats})
    return {"seasons": result, "tags": tags["tags"]}
