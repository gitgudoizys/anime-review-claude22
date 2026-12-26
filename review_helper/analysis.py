"""Turns the text cells of the database into structured data the charts can use."""
from __future__ import annotations
import re
from collections import Counter, defaultdict

from .database import Database, Row, Show

CATEGORIES = ["Story / Plot", "Non-plot", "Dialogue", "World-building", "Characters", "Humor", "Fan-service Toleration", "Visuals", "Sound", "Enjoyment", "Main"]
_cat_re = lambda c: "Humou?r" if c == "Humor" else re.escape(c)
_CAT_ALT = "|".join(_cat_re(c) for c in CATEGORIES)
_SECTION = re.compile(r"===\s*((?:Season|Movie|OVA)\s+\d+)\s*===")


def _f(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


# ---------------------------------------------------------------- single cells
def parse_ratings(text: str) -> dict:
    m = re.match(r"^\s*([\d.]+),\s*\[([^\]]*)\]\s*(?:\+-([\d.]+)p)?", text or "")
    if m:
        return {"avg": _f(m.group(1)), "scores": [float(x) for x in m.group(2).split(",") if x.strip()],
                "deviation": _f(m.group(3))}
    m = re.match(r"^\s*([\d.]+)\s*/\s*10", text or "")
    return {"avg": _f(m.group(1)) if m else None, "scores": [], "deviation": None}


def parse_ep_list(text: str) -> list[int]:
    return [int(x) for x in re.findall(r"\d+", text or "")] if (text or "").startswith("[") else []


def parse_ratio(text: str) -> dict | None:
    m = re.match(r"^\s*(\d+)\s*/\s*(\d+)\s*\((\d+)%\)", text or "")
    return {"count": int(m.group(1)), "total": int(m.group(2)), "pct": int(m.group(3))} if m else None


MUSIC_LINE = re.compile(r"^(Opening|Ending|OST|OP|ED)\s*([\d.]+)?\s*:\s*(.*?)\s*-\s*([\d.]+)\s*/\s*10\s*$", re.I)


def parse_music(text: str) -> list[dict]:
    tracks = []
    for ln in (text or "").split("\n"):
        m = MUSIC_LINE.match(ln.strip())
        if m:
            kind = {"op": "Opening", "ed": "Ending"}.get(m.group(1).lower(), m.group(1).capitalize())
            if kind == "Ost":
                kind = "OST"
            tracks.append({"kind": kind, "n": _f(m.group(2)), "title": m.group(3), "rating": float(m.group(4))})
    return tracks


def parse_music_summary(text: str) -> dict:
    out = {"worthy": None, "total": None, "pct": None, "composers": None}
    m = re.search(r"(\d+)\s*/\s*(\d+)\s*worthy(?:,\s*or\s*([\d.]+)%)?", text or "")
    if m:
        out.update(worthy=int(m.group(1)), total=int(m.group(2)),
                   pct=_f(m.group(3)) if m.group(3) else round(int(m.group(1)) * 100 / max(int(m.group(2)), 1), 2))
    c = re.search(r"Composers:\s*(.+)", text or "", re.S)
    if c:
        out["composers"] = " ".join(c.group(1).split())
    return out


_SCENE = re.compile(r"(?P<tag>s\d+p\d+|s\d+|ova\d+|mov\d+)?e(?P<ep>\d+)\s*-\s*(?P<time>[\d:]+)(?:\s*\{(?P<grade>[^}]*)\})?", re.I)


def parse_scenes(text: str) -> list[dict]:
    return [{"tag": m.group("tag"), "ep": int(m.group("ep")), "time": m.group("time"), "grade": m.group("grade")}
            for m in _SCENE.finditer(text or "")]


def parse_episode_reviews(text: str) -> dict:
    """'{1} text\n{2} text' -> {'episodes': {1: 'text', 2: 'text'}, 'general': 'text before the first marker'}"""
    eps, general = {}, []
    for para in (text or "").split("\n"):
        m = re.match(r"^\{(\d+)\}\s*(.*)$", para, re.S)
        if m:
            eps[int(m.group(1))] = m.group(2)
        elif eps:
            last = max(eps)
            eps[last] += "\n" + para
        else:
            general.append(para)
    return {"episodes": eps, "general": "\n".join(general).strip()}


def parse_categories(text: str) -> dict:
    """Average review -> {'Season 1': {'Main': {'score': 8.0, 'text': '…'}, …}, …}"""
    flat = " ".join((text or "").split())
    parts = _SECTION.split(flat)
    out = {}
    for i in range(1, len(parts) - 1, 2):
        label, body = re.sub(r"\s+", " ", parts[i]).strip(), parts[i + 1]
        cats = {}
        for cat in CATEGORIES:
            m = re.search(rf"(?<![\w/-]){_cat_re(cat)}:\s*([\d.]+)\s*/\s*10(.*?)(?=(?:{_CAT_ALT}):|$)", body, re.S | re.I)
            if m:
                cats[cat] = {"score": float(m.group(1)), "text": m.group(2).strip()}
        out[label] = cats
    return out


def garden_ratings(db: Database) -> list[dict]:
    """Keep each official Score with its show and the tags used by the scene grade map."""
    def scenes(row):
        return parse_scenes(row.cells.get("Favourite Scenes", "")) if row else []

    return [
        {"name": show.name, "scenes": scenes(show.average), "installments": [
            {"installment": row.installment, "official": row.score, "scenes": scenes(row)}
            for row in show.installments
        ]}
        for show in db.shows
    ]


def vesperglass_windows(db: Database) -> dict:
    """Build Vesperglass bulk entries in database order, preserving unrated pane positions."""
    windows = []
    skipped = 0
    for show in db.shows:
        average = show.average
        sections = parse_categories(average.cells.get("Review", "")) if average else {}
        for row in show.installments:
            cats = sections.get(row.installment, {})
            overall = row.score
            if not cats or overall is None or not 1 <= overall <= 10:
                skipped += 1
                continue
            panes = [cats.get(name, {}).get("score") for name in CATEGORIES]
            fields = [str(x) if x is not None and 1 <= x <= 10 else "-" for x in panes]
            if all(field == "-" for field in fields):
                skipped += 1
                continue
            windows.append([show.name, row.installment, ", ".join([*fields, str(overall)])])
    return {"windows": windows, "skipped": skipped}


def category_scores(text: str) -> dict[str, list]:
    """Legacy extract_ratings_by_season: {'s1': [11 scores or None], 'm1': …} (used by the consistency check)."""
    res = {}
    for label, cats in parse_categories(text).items():
        kind, num = label.split()
        res[{"Season": "s", "Movie": "m", "OVA": "o"}[kind] + num] = [cats.get(c, {}).get("score") for c in CATEGORIES]
    return res


_ARC = re.compile(r"^===\s*(.+?)\s*\((\d+)\s*-\s*(\d+)\)\s*:\s*([\d.]+)\s*/\s*10\s*\(AVG:\s*([\d.]+)\)\s*===")


def parse_arcs(text: str) -> dict:
    arcs, cur = [], None
    ranking, mvps, official = [], [], None
    for ln in (text or "").split("\n"):
        ln = ln.strip()
        m = _ARC.match(ln)
        if m:
            cur = {"name": m.group(1), "start": int(m.group(2)), "end": int(m.group(3)),
                   "rating": float(m.group(4)), "avg": float(m.group(5)), "mvp": None, "mvps": [], "text": []}
            arcs.append(cur)
            continue
        if cur is not None:
            mm = re.match(r"^Official MVP of the arc:\s*(.*?)\.?$", ln)
            if mm:
                cur["mvp"] = mm.group(1)
                continue
            mv = re.match(r"^MVPs of the arc:\s*(.*)$", ln)
            if mv:   # the table only stores the top four
                cur["mvps"] = [{"name": a.strip(), "count": int(b)} for a, b in re.findall(r"(.+?):\s*(\d+)(?:,\s*|$)", mv.group(1))]
                continue
            cur["text"].append(ln)
        r = re.match(r"^(\d+)\.\s+(.+?)\s*\[(\d+)\s*-\s*(\d+)\]", ln)
        if r:
            ranking.append({"rank": int(r.group(1)), "name": r.group(2), "start": int(r.group(3)), "end": int(r.group(4))})
        c = re.match(r"^:\s*\d+\s*:\s*(.+?):\s*(\d+)\.?$", ln)
        if c:
            mvps.append({"name": c.group(1), "count": int(c.group(2))})
        o = re.match(r"^-\s*Official MVP:\s*(.+)$", ln)
        if o:
            official = o.group(1).strip()
    for a in arcs:
        a["text"] = "\n".join(t for t in a["text"] if t).strip()
    return {"arcs": arcs, "ranking": ranking, "mvps": mvps, "official_mvp": official}


def parse_history(text: str) -> dict:
    t = text or ""
    h = {"days": None, "binge_label": None, "episodes_per_day": None, "rewatches": None,
         "rewatch_label": None, "rewatch_factor": None, "start": None, "end": None, "watches": []}
    if m := re.search(r"Days spent:\s*(\d+)", t):
        h["days"] = int(m.group(1))
    elif m := re.search(r"Days taken:\s*(\d+)", t):
        h["days"] = int(m.group(1))
    if m := re.search(r"Bingeability:\s*([A-Za-z\- ]+?)\s*\(([\d.]+) episodes per day", t):
        h["binge_label"], h["episodes_per_day"] = m.group(1), float(m.group(2))
    elif m := re.search(r"Episodes per day:\s*([\d.]+)", t):
        h["episodes_per_day"] = float(m.group(1))
    if m := re.search(r"Number of rewatches:\s*(\d+)", t):
        h["rewatches"] = int(m.group(1))
    if m := re.search(r"Rewatchability:\s*([A-Za-z ]+?)(?:\s*\[(-?[\d.]+)\])?\s*(?:\n|$)", t):
        label = m.group(1).strip().rstrip(".")
        h["rewatch_label"], h["rewatch_factor"] = label, _f(m.group(2))
    if m := re.search(r"time frame:\s*(\d{2}/\d{2}/\d{4})\s*-\s*(\d{2}/\d{2}/\d{4})", t):
        h["start"], h["end"] = m.group(1), m.group(2)
    elif m := re.search(r"Start date:\s*(\S+)\s*End date:\s*(\S+)", t):
        h["start"], h["end"] = m.group(1), m.group(2)
    if h["days"] is None and h["start"] and h["end"]:
        try:
            from .scoring import calc_days
            h["days"] = calc_days(h["start"], h["end"])
        except ValueError:
            pass
    for sc, d in re.findall(r"\(([\d.]+),\s*'(\d{2}/\d{2}/\d{4})'\)", t):
        h["watches"].append({"score": float(sc), "date": d})
    return h


# ---------------------------------------------------------------- rows & shows
def analyze_row(row: Row) -> dict:
    c = row.cells
    rt = parse_ratings(c.get("Ratings", ""))
    out = {
        "installment": row.installment, "score": row.score, "episodes": _f(c.get("Episodes")),
        "avg": rt["avg"], "scores": rt["scores"], "deviation": rt["deviation"],
        "arcs": parse_arcs(c.get("Arcs", "")), "history": parse_history(c.get("History", "")),
        "scenes": parse_scenes(c.get("Favourite Scenes", "")),
    }
    if out["episodes"] is not None:
        out["episodes"] = int(out["episodes"])
    music = c.get("Music", "")
    if row.is_average:
        out["nine_plus"], out["tens"] = parse_ratio(c.get("9+ Episodes")), parse_ratio(c.get("10/10 Episodes"))
        out["music"] = parse_music_summary(music)
        out["categories"] = parse_categories(c.get("Review", ""))
        out["review_general"] = "" if out["categories"] else c.get("Review", "")
    else:
        out["nine_plus"], out["tens"] = parse_ep_list(c.get("9+ Episodes")), parse_ep_list(c.get("10/10 Episodes"))
        out["tracks"] = parse_music(music)
        out["music_raw"] = music if not out["tracks"] else ""
        rv = parse_episode_reviews(c.get("Review", ""))
        out["review_episodes"], out["review_general"] = rv["episodes"], rv["general"]
    return out


def analyze_show(show: Show) -> dict:
    rows = [analyze_row(r) for r in show.rows]
    inst = [r for r in rows if r["installment"] != "Average"]
    avg = next((r for r in rows if r["installment"] == "Average"), None)
    return {"name": show.name, "title": show.title, "dropped": show.dropped,
            "rating": show.rating if show.rating is not None else (avg or {}).get("score"),
            "installments": inst, "average": avg}


def summary(show: Show) -> dict:
    a = analyze_show(show)
    avg = a["average"] or {}
    inst = a["installments"]
    eps = avg.get("episodes") or sum(i["episodes"] or 0 for i in inst)
    allscores = [s for i in inst for s in i["scores"]]
    music = avg.get("music") or {}
    hist = avg.get("history") or {}
    ep_avg = parse_ratings(avg.get("Ratings", "")).get("avg")
    if ep_avg is None:
        ep_avg = round(sum(allscores) / len(allscores), 2) if allscores else None
    bias = round(a["rating"] - ep_avg, 2) if a["rating"] is not None and ep_avg is not None else None
    cats = avg.get("categories") or {}
    cat_means = {}
    for c in CATEGORIES:
        vals = [season[c]["score"] for season in cats.values() if c in season and season[c].get("score") is not None]
        if vals:
            cat_means[c] = round(sum(vals) / len(vals), 2)
    return {
        "name": show.name, "title": show.title, "dropped": show.dropped, "rating": a["rating"],
        "installments": [{"name": i["installment"], "score": i["score"], "episodes": i["episodes"]} for i in inst],
        "n_installments": len(inst), "episodes": eps,
        "mean_episode_score": round(sum(allscores) / len(allscores), 2) if allscores else None,
        "bias": bias,
        "nine_pct": (avg.get("nine_plus") or {}).get("pct"), "ten_pct": (avg.get("tens") or {}).get("pct"),
        "music_pct": music.get("pct"), "days": hist.get("days"),
        "episodes_per_day": hist.get("episodes_per_day"),
        "rewatch_label": hist.get("rewatch_label"), "rewatch_factor": hist.get("rewatch_factor"),
        "has_categories": bool(cats), "categories": cat_means,
        "installment_scores": [i["scores"] for i in inst],
        "spark": allscores[:150],
    }


def dashboard(db: Database) -> dict:
    shows = [analyze_show(s) for s in db.shows]
    d = {"shows": [], "installments": [], "categories": [], "tracks": [], "composers": [], "episode_scores": []}
    comp = Counter()
    for a in shows:
        avg = a["average"] or {}
        eps = avg.get("episodes") or sum(i["episodes"] or 0 for i in a["installments"])
        music = avg.get("music") or {}
        hist = avg.get("history") or {}
        allsc = [x for i in a["installments"] for x in i["scores"]]
        vol = None
        if allsc:
            mean = sum(allsc) / len(allsc)
            vol = {"min": min(allsc), "max": max(allsc), "mean": round(mean, 3),
                   "sd": round((sum((x - mean) ** 2 for x in allsc) / len(allsc)) ** 0.5, 3), "n": len(allsc)}
        d["shows"].append({"name": a["name"], "title": a["title"], "dropped": a["dropped"], "rating": a["rating"], "vol": vol, "watched": allsc,
                           "music_worthy": music.get("worthy"), "music_total": music.get("total"),
                           "episodes": eps, "n_installments": len(a["installments"]),
                           "nine_pct": (avg.get("nine_plus") or {}).get("pct"),
                           "ten_pct": (avg.get("tens") or {}).get("pct"),
                           "music_pct": music.get("pct"), "days": hist.get("days"),
                           "episodes_per_day": hist.get("episodes_per_day"),
                           "rewatch_label": hist.get("rewatch_label"), "rewatch_factor": hist.get("rewatch_factor")})
        for i in a["installments"]:
            d["installments"].append({"show": a["name"], "title": a["title"], "installment": i["installment"], "official": i["score"],
                                      "nine_pct": round(100 * sum(x >= 9 for x in i["scores"]) / len(i["scores"]), 2) if i["scores"] else None,
                                      "ten_pct": round(100 * sum(x >= 10 for x in i["scores"]) / len(i["scores"]), 2) if i["scores"] else None,
                                      "avg": i["avg"], "episodes_per_day": i["history"].get("episodes_per_day"), "episodes": i["episodes"], "deviation": i["deviation"]})
            d["episode_scores"].extend([sc, 1 if a["dropped"] else 0] for sc in i["scores"])
            for t in i.get("tracks", []):
                d["tracks"].append({"show": a["name"], "installment": i["installment"], **t})
        for season, cats in (avg.get("categories") or {}).items():
            for cat, v in cats.items():
                d["categories"].append({"show": a["name"], "season": season, "category": cat, "score": v["score"]})
        if music.get("composers"):
            for name in re.split(r"\s*\([^)]*\)\s*,?\s*", music["composers"]):
                name = name.strip(" ,.")
                if name and name.lower() not in ("irrelevant",):
                    comp[name] += 1
    d["composers"] = [{"name": n, "count": c} for n, c in comp.most_common() if c >= 2][:15]
    rated = [s["rating"] for s in d["shows"] if s["rating"] is not None]
    d["totals"] = {
        "shows": len(d["shows"]), "dropped": sum(1 for s in d["shows"] if s["dropped"]),
        "installments": len(d["installments"]), "episodes": sum(s["episodes"] or 0 for s in d["shows"]),
        "mean_rating": round(sum(rated) / len(rated), 2) if rated else None,
        "days": sum(s["days"] or 0 for s in d["shows"]), "tracks": len(d["tracks"]),
    }
    d["categories_list"] = CATEGORIES
    return d


# ---------------------------------------------------------------- legacy "search" and "unwinder"
def format_show_review(text: str) -> str:
    """Readable version of an Average review (legacy format_show_review)."""
    out = []
    for label, cats in parse_categories(text).items():
        out.append(f"=== {label} ===")
        for cat, v in cats.items():
            out.append(f"{cat}: {v['score']} / 10")
            if v["text"]:
                out.append(v["text"])
            out.append("")
    return "\n".join(out).strip()


def unwind_music(text: str) -> str:
    return text or ""


def search_field(db: Database, series: str, installment: str, header: str) -> str:
    """Legacy search mode: query 'In/Spectre; Season 1; Review'."""
    show = db.get(series)
    if not show:
        return f"No series found with the name '{series}'."
    row = next((r for r in show.rows if r.installment.lower() == installment.strip().lower()), None)
    if not row:
        return f"Installment '{installment}' not found for series '{series}'."
    header = next((h for h in row.cells if h.lower() == header.strip().lower()), header)
    value = row.cells.get(header)
    if value is None:
        return "No review available for this installment."
    if header == "Review" and row.is_average:
        return format_show_review(value) or value
    if header in ("Review", "Music"):
        return value
    return f"{header} for {series} {installment}:\n{value}"
