"""Local web server: JSON API for the logic + static files for the UI. Everything stays on your machine."""
from __future__ import annotations
import re
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory

from . import analysis, config, furui, music, pillars, renamer, reviews, scoring, wizard
from .config import ROOT
from .database import Database, append_block, render_block
from .scenes import parse_scenes

WEB = ROOT / "web"
app = Flask(__name__, static_folder=None)
_db: Database | None = None


def db() -> Database:
    global _db
    path = config.resolve(config.load()["database"])
    if _db is None or _db.path != path:
        _db = Database(path)
    return _db.fresh()


@app.errorhandler(Exception)
def on_error(e):
    code = getattr(e, "code", None)
    if isinstance(code, int) and code < 500:
        return jsonify(error=str(getattr(e, "description", e))), code
    if isinstance(e, (ValueError, KeyError, FileNotFoundError, FileExistsError, IndexError, TypeError)):
        msg = f"Missing field: {e}" if isinstance(e, KeyError) else str(e)
        return jsonify(error=msg), 400
    app.logger.exception(e)
    return jsonify(error=f"{type(e).__name__}: {e}"), 500


@app.after_request
def no_cache(resp):
    resp.headers["Cache-Control"] = "no-store"
    return resp


# ---------------------------------------------------------------- pages
@app.get("/")
def index():
    return send_from_directory(WEB, "index.html")


@app.get("/static/<path:p>")
def static_files(p):
    return send_from_directory(WEB, p)


# ---------------------------------------------------------------- settings
@app.get("/api/config")
def get_config():
    cfg = config.load()
    path = config.resolve(cfg["database"])
    return jsonify(config=cfg, database_path=str(path), database_exists=path.exists())


@app.post("/api/config")
def set_config():
    global _db
    cfg = config.save(request.get_json(force=True))
    _db = None
    return jsonify(config=cfg)


# ---------------------------------------------------------------- library
@app.get("/api/asps")
def asps_api():
    return jsonify(furui.load(db().shows))

@app.get("/api/dashboard")
def dashboard():
    from . import music_cache
    data = analysis.dashboard(db())
    music_cache.add_scores(data["shows"])
    return jsonify(data)


@app.get("/api/shows")
def shows():
    return jsonify([analysis.summary(s) for s in db().shows])


@app.get("/api/show")
def show():
    s = db().get(request.args["name"])
    if not s:
        return jsonify(error="No such show."), 404
    a = analysis.analyze_show(s)
    a["tags"] = pillars.load()
    a["raw"] = [{"installment": r.installment, "cells": r.cells} for r in s.rows]
    return jsonify(a)


@app.get("/api/vesperglass")
def vesperglass():
    return jsonify(analysis.vesperglass_windows(db()))


@app.get("/api/rating-garden")
def rating_garden():
    return jsonify(analysis.garden_ratings(db()))


@app.get("/api/ratings")
def ratings():
    return jsonify(scoring.rating_points(db()))


@app.get("/api/close")
def close():
    return jsonify(scoring.find_close_shows(db(), float(request.args["score"]), float(request.args.get("threshold", 1.0))))


@app.get("/api/field")
def field():
    a = request.args
    return jsonify(text=analysis.search_field(db(), a["series"], a["installment"], a["header"]))


@app.get("/api/search")
def search():
    """Free-text search over reviews of every show (new) – returns episode-level snippets."""
    q = request.args.get("q", "").strip().lower()
    if len(q) < 2:
        return jsonify([])
    out = []
    for s in db().shows:
        for r in s.rows:
            for col in ("Review", "Arcs", "Music", "History"):
                text = r.cells.get(col, "")
                i = text.lower().find(q)
                if i >= 0:
                    out.append({"show": s.name, "installment": r.installment, "column": col,
                                "snippet": text[max(0, i - 70):i + 110].replace("\n", " ")})
                    break
    return jsonify(out[:60])


# ---------------------------------------------------------------- wizard helpers
@app.post("/api/wizard/structure")
def w_structure():
    d = request.get_json(force=True)
    scores = scoring.parse_scores(d.get("scores", "")) if isinstance(d.get("scores"), str) else d.get("scores", [])
    counts = d.get("counts")
    if isinstance(counts, str):
        counts = scoring.parse_structure(counts)
    insts = d.get("installments")
    if not counts:
        counts = [int(i["episodes"]) for i in insts] if insts else [len(scores)]
    insts = insts or [{"type": "Season", "episodes": c} for c in counts]
    for i, c in zip(insts, counts):
        i["episodes"] = c
    if sum(counts) != len(scores):
        return jsonify(scores=scores, counts=counts, error=f"{sum(counts)} episodes in the installments vs {len(scores)} scores.")
    names = scoring.name_installments(wizard.installment_types(insts))
    chunks = scoring.split_installments(scores, counts)
    return jsonify(scores=scores, counts=counts, installments=insts, names=names,
                   stats=[scoring.episode_stats(c) for c in chunks])


@app.post("/api/wizard/history")
def w_history():
    d = request.get_json(force=True)
    watches = [(float(w["score"]), scoring.normalize_date(w["date"])) for w in d.get("watches", []) if w.get("date") and w.get("score") not in (None, "")]
    start = scoring.normalize_date(d["start"]) if d.get("start") else None
    end = scoring.normalize_date(d["end"]) if d.get("end") else None
    text, days = scoring.history_text(int(d["episodes"]), start, end, watches or None, float(d.get("newest") or 0))
    return jsonify(text=text, days=days, episodes_per_day=round(int(d["episodes"]) / days, 2) if days else None)


@app.post("/api/wizard/scenes")
def w_scenes():
    d = request.get_json(force=True)
    return jsonify(parse_scenes(d.get("text", ""), d.get("name", "Anime"), d.get("installments", [])))


@app.post("/api/wizard/reviews")
def w_reviews():
    d = request.get_json(force=True)
    counts = d.get("counts", [])
    bounds = [0]
    for c in counts:
        bounds.append(bounds[-1] + int(c))
    names, name = d.get("names"), d.get("show_name", "")
    result = reviews.analyze_reviews(d.get("texts", []), bounds, names, name)
    if "average_review" in d:
        result["drafts"] = furui.draft_reviews(result["tallies"], bounds, names or [], name, d["average_review"])
    return jsonify(result)


@app.post("/api/wizard/rewatch")
def w_rewatch():
    """Rewatchability of the whole show (earlier overall ratings + dates)."""
    d = request.get_json(force=True)
    watches = [(float(w["score"]), scoring.normalize_date(w["date"])) for w in d.get("watches", []) if w.get("date") and w.get("score") not in (None, "")]
    if not watches:
        raise ValueError("Add at least one earlier watch (rating and date).")
    r, label = scoring.calculate_rewatchability(float(d["newest"]), scoring.normalize_date(d["end_date"]), watches)
    return jsonify(label=label, factor=round(float(r), 2))


@app.post("/api/wizard/calibration")
def w_calibration():
    d = request.get_json(force=True)
    return jsonify(reviews.calibration(db(), d.get("text", ""), float(d.get("threshold", 1.0)), d.get("exclude")))


@app.post("/api/wizard/music-format")
def w_music():
    d = request.get_json(force=True)
    return jsonify(music.format_tracks(d.get("platform", "y"), d.get("tracks", ""), d.get("ratings", ""),
                                       d.get("remove", ""), int(d["song_count"]) if d.get("song_count") else None,
                                       bool(d.get("strip_numbers"))))


@app.post("/api/wizard/build")
def w_build():
    out = wizard.build(request.get_json(force=True), config.load()["review_width"])
    out["block"] = render_block(out["name"], out["rating"], out["table"])
    out["exists"] = db().get(out["name"]) is not None
    return jsonify(out)


@app.post("/api/save")
def save():
    d = request.get_json(force=True)
    cfg = config.load()
    target = d.get("target", "output")
    if target == "output":
        p = config.resolve(cfg["output"])
        p.write_text(d["table"], encoding="utf-8")
        return jsonify(saved=str(p))
    res = append_block(config.resolve(cfg["database"]), d["name"], d["rating"], d["table"],
                       backup=cfg["backup_on_save"], replace=(target == "replace"))
    return jsonify(saved=str(config.resolve(cfg["database"])), **res)


@app.get("/api/template")
def template():
    """The old 'f' mode: skeleton for the per-episode review syntax, the Average review and the song list."""
    a = request.args
    start, count, songs = int(a.get("start", 0)), int(a.get("count", 12)), int(a.get("songs", 0))
    names = [n for n in a.get("names", "").split("|") if n]
    ep = "\n".join(f"{{{k + 1}}} \nmvp{start + k + 1}: \nasps{start + k + 1}: " for k in range(count))
    head = "=== {} ===\nStory / Plot: \nNon-plot: \nDialogue: \nWorld-building: \nCharacters: \nHumor: \nFan-service Toleration: \nVisuals: \nSound: \nEnjoyment: \nMain: "
    labels = [n if re.match(r"^(Season|Movie|OVA) \d+$", n) else "Season X" for n in names] or ["Season 1"]
    return jsonify(episodes=ep, average="\n\n".join(head.format(n) for n in labels),
                   songs="\n".join(f"{i + 1} - " for i in range(songs)))


# ---------------------------------------------------------------- tags
@app.get("/api/pillars")
def get_pillars():
    return jsonify(pillars.load())


@app.post("/api/pillars")
def set_pillar():
    d = request.get_json(force=True)
    return jsonify(pillars.set_tag(d["show"], d["season"], d["category"], d.get("tag")))


# ---------------------------------------------------------------- file tools
@app.get("/api/fs")
def fs():
    return jsonify(renamer.list_dir(request.args.get("path", "")))


@app.post("/api/rename/plan")
def rename_plan():
    d = request.get_json(force=True)
    if d["kind"] == "music":
        return jsonify(renamer.plan_music(d["folder"], d.get("mode", "1"), d.get("ost", "")))
    return jsonify(renamer.plan_video(d["folder"], d["show"], int(d["season"]), d.get("language", "")))


@app.post("/api/rename/apply")
def rename_apply():
    d = request.get_json(force=True)
    return jsonify(results=renamer.apply(d["folder"], d["items"]))


@app.get("/api/file")
def read_file():
    """Read one of the scratch files from settings (listexample / output) so tools can load them with one click."""
    kind = request.args.get("kind", "listexample")
    if kind not in ("listexample", "output"):
        return jsonify(error="Unknown file."), 400
    p = config.resolve(config.load()[kind])
    if not p.exists():
        return jsonify(error=f"{p} does not exist yet."), 404
    return jsonify(text=p.read_text(encoding="utf-8-sig"), path=str(p))


@app.post("/api/unwind")
def unwind():
    """The old 'uw' mode: paste any table (even one that is not in the database yet) and read it unwound."""
    from .database import parse_text
    text = request.get_json(force=True).get("text", "")
    if "NAME:" not in text:
        text = "NAME: pasted table\n" + text
    shows = parse_text(text)
    if not shows or not shows[0].rows:
        return jsonify(error="No table found in that text."), 400
    return jsonify(rows=[{"installment": r.installment, "cells": r.cells} for r in shows[0].rows])


@app.get("/api/clipboard")
def clipboard():
    try:
        import pyperclip
        return jsonify(text=pyperclip.paste())
    except Exception as e:  # pyperclip missing or no clipboard mechanism
        return jsonify(error=f"Server-side clipboard unavailable ({e}). Use Ctrl+V instead."), 501
