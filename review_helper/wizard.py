"""Assembles the whole review (all the answers the old script asked one by one) into the table."""
from __future__ import annotations
import re

from . import analysis, scoring, arcs as arcmod
from .music import count_lines
from .reviews import analyze_reviews
from .scenes import parse_scenes
from .tablegen import build_table


def _strip_stop(text: str) -> str:
    lines = (text or "").splitlines()
    if "stop" in lines:
        lines = lines[:lines.index("stop")]
    return "\n".join(lines).strip("\n")


def installment_types(insts: list[dict]) -> list[str]:
    out = []
    for i in insts:
        t = i.get("type", "Season")
        out.append(f"Season {i.get('season', 1)} Part {i.get('part', 1)}" if t == "Season Part" else t)
    return out


def build(payload: dict, review_width: int = 230) -> dict:
    scores = [float(s) for s in payload["scores"]]
    insts = payload["installments"]
    counts = [int(i["episodes"]) for i in insts]
    if not scores:
        raise ValueError("No episode scores yet.")
    if sum(counts) != len(scores):
        raise ValueError(f"The installments add up to {sum(counts)} episodes, but you entered {len(scores)} scores.")
    n = len(insts)
    names = scoring.name_installments(installment_types(insts))
    chunks = scoring.split_installments(scores, counts)
    stats = [scoring.episode_stats(c) for c in chunks]
    boundaries = [0]
    for c in counts:
        boundaries.append(boundaries[-1] + c)
    total_eps = sum(counts)
    warnings: list[str] = []

    # ----- ratings
    given = payload.get("ratings") or []
    ratings = [float(given[i]) if i < len(given) and given[i] not in (None, "") else stats[i]["avg"] for i in range(n)]
    weighted_avg = scoring.weighted_average([s["avg"] for s in stats], counts)
    user_weighted_avg = scoring.weighted_average(ratings, counts)
    overall = payload.get("overall")
    truescore = float(overall) if overall not in (None, "") else user_weighted_avg

    # ----- history
    hist_in = payload.get("history") or []
    histories, days_list, unknown_days, ends = [], [], False, []
    for i in range(n):
        h = hist_in[i] if i < len(hist_in) else {}
        watches = [(float(w["score"]), scoring.normalize_date(w["date"])) for w in h.get("watches", []) if w.get("date")]
        start = scoring.normalize_date(h["start"]) if h.get("start") else None
        end = scoring.normalize_date(h["end"]) if h.get("end") else None
        text, days = scoring.history_text(counts[i], start, end, watches or None, ratings[i])
        histories.append(text)
        ends.append(end)
        if days is None:
            unknown_days = True
        else:
            days_list.append(days)
    show_watches = [(float(w["score"]), scoring.normalize_date(w["date"])) for w in (payload.get("show_watches") or [])
                    if w.get("date") and w.get("score") not in (None, "")]
    rewatches = payload.get("rewatches")
    if rewatches in (None, ""):
        rewatches = max([len(h.get("watches", [])) for h in hist_in] + [len(show_watches)])
    rewatches = int(rewatches)

    # ----- scenes
    name_clean = (payload.get("name") or "").replace("[DROPPED]", "").strip()
    if not name_clean:
        raise ValueError("Give the anime a name.")
    full_name = name_clean + (" [DROPPED]" if payload.get("dropped") else "")
    sc = parse_scenes(payload.get("scenes", ""), name_clean, names)
    warnings += sc["errors"]

    # ----- reviews / mvps
    rev_texts = list(payload.get("reviews") or []) + [""] * n
    rv = analyze_reviews(rev_texts[:n], boundaries)

    # ----- music
    music_in = list(payload.get("music") or []) + [{"mode": "n"}] * n
    music_cells, worthy_lines, any_y = [], 0, False
    for i in range(n):
        m = music_in[i]
        if m.get("mode") == "y":
            any_y = True
            text = _strip_stop(m.get("text", ""))
            worthy_lines += count_lines(text)
            music_cells.append(text)
        else:
            music_cells.append("Unworthy.")
    if any_y:
        total_music = payload.get("music_total")
        if total_music in (None, "", 0):
            raise ValueError("How many OPs, OSTs and EDs were there altogether? (needed for the music percentage)")
        total_music = int(total_music)
        music_percent = f"{worthy_lines}/{total_music} worthy, or {round(worthy_lines * 100 / total_music, 2)}%."
        composers = payload.get("composers") or "Unknown."
    else:
        music_percent, composers = "Unworthy.", "Irrelevant."

    # ----- arcs
    arcs_in = payload.get("arcs") or {}
    arc_cells = ["No information available."] * (n + 1)
    arcnames, arcmvps, arc_struct, arc_ranking = [], [], [], []
    if arcs_in.get("enabled"):
        specs = arcs_in.get("installments") or []
        for i in range(n):
            if i < len(specs):
                cell, nm, mv, st = arcmod.build_installment_arcs(scores, boundaries[i], counts[i], specs[i], rv["mvp_by_episode"])
                arc_cells[i] = cell
                arcnames += nm
                arcmvps += mv
                arc_struct += [{**a, "installment": names[i]} for a in st]
        arc_cells[n], arc_ranking = arcmod.build_average_arcs(arcnames, arcs_in.get("ranking", ""), arcs_in.get("mvp", ""),
                                                 arcmvps, rv["mvp_counts"])

    # ----- assemble rows
    show_data = []
    for i in range(n):
        s = stats[i]
        review = rv["contents"][i] or "No data available."
        show_data.append({
            "Installment": names[i], "Score": f"{ratings[i]}/10", "Episodes": counts[i],
            "Ratings": f"{s['avg']}, {chunks[i]}\n+-{s['deviation']}p\n", "Arcs": arc_cells[i],
            "9+ Episodes": s["nine_plus"], "10/10 Episodes": s["tens"],
            "Favourite Scenes": sc["per_installment"].get(names[i], "N/A") if payload.get("scenes", "").strip() else "N/A",
            "Music": music_cells[i], "Review": review, "History": histories[i],
        })
    t9, t10 = sum(len(s["nine_plus"]) for s in stats), sum(len(s["tens"]) for s in stats)
    if unknown_days:
        avg_history = "No information available."
    else:
        days = sum(days_list)
        avg_history = (f"Days spent: {days}\n{scoring.bingeability(total_eps / days)} "
                       f"({round(total_eps / days, 2)} episodes per day)\nNumber of rewatches: {rewatches}")
    if show_watches:   # whole-show rewatch: earlier overall ratings + dates -> a rewatchability factor for the series
        if unknown_days or not all(ends):
            raise ValueError("Whole-show rewatchability needs the start and finish dates of every installment (Watching step).")
        last_end = max(scoring.parse_date(e) for e in ends).strftime(scoring.DATE_FMT)
        r, label = scoring.calculate_rewatchability(truescore, last_end, show_watches)
        avg_history += f"\n{label} [{round(float(r), 2)}]\nWatches: {show_watches}"
    avg_review = _strip_stop(payload.get("average_review", "")) or "No review available."
    show_data.append({
        "Installment": "Average", "Score": f"{user_weighted_avg}/10", "Episodes": total_eps,
        "Ratings": f"{weighted_avg}/10", "Arcs": arc_cells[n],
        "9+ Episodes": f"{t9}/{total_eps} ({round(t9 / total_eps * 100)}%)",
        "10/10 Episodes": f"{t10}/{total_eps} ({round(t10 / total_eps * 100)}%)",
        "Music": f"{music_percent}\nComposers: {composers}",
        "Favourite Scenes": sc["average"], "Review": avg_review, "History": avg_history,
    })
    for r in show_data[:-1]:
        r["9+ Episodes"], r["10/10 Episodes"] = str(r["9+ Episodes"]), str(r["10/10 Episodes"])

    table = build_table(show_data, review_width)
    return {
        "name": full_name, "rating": truescore, "table": table, "show_data": show_data, "warnings": warnings,
        "derived": {"names": names, "stats": stats, "ratings": ratings, "weighted_avg": weighted_avg,
                    "user_weighted_avg": user_weighted_avg, "tables": rv["tables"], "mvp_counts": rv["mvp_counts"],
                    "all_stats": scoring.episode_stats(scores), "arcs": arc_struct, "arc_ranking": arc_ranking,
                    "categories": analysis.parse_categories(avg_review) if avg_review != "No review available." else {},
                    "counts": counts},
    }
