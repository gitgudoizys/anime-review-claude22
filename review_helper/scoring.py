"""Numbers: episode statistics, bingeability, rewatchability and "which shows did I rate nearby?"."""
from __future__ import annotations
import re
from datetime import datetime
from math import pow

DATE_FMT = "%d/%m/%Y"
SCORE_SPLIT = re.compile(r"[\s;,]+")


# ---------------------------------------------------------------- input helpers
def parse_scores(text: str) -> list[float]:
    """'8.5, 9.0, 7' (the clipboard format of the old script) – also accepts spaces / new lines."""
    out = []
    for tok in SCORE_SPLIT.split(text.strip()):
        if tok:
            out.append(float(tok))
    return out


def normalize_date(s: str) -> str:
    """Accepts 13/12/2024, 13.12.2024, 13-12-2024, 1/2/2024 and returns zero-padded DD/MM/YYYY."""
    d = parse_date(s)
    return d.strftime(DATE_FMT)


def parse_date(s: str) -> datetime:
    s = re.sub(r"[.\-\s]+", "/", s.strip().strip("/"))
    return datetime.strptime(s, DATE_FMT)


def calc_days(start: str, end: str) -> int:
    """Inclusive number of days, exactly like the original (end - start + 1)."""
    return (parse_date(end) - parse_date(start)).days + 1


# ---------------------------------------------------------------- statistics
def episode_stats(scores: list[float]) -> dict:
    n = len(scores)
    avg = round(sum(scores) / n, 2)
    variance = sum((s - avg) ** 2 for s in scores) / n  # same (rounded-avg based) formula as the original
    return {
        "episodes": n,
        "avg": avg,
        "deviation": round(variance ** 0.5, 2),
        "nine_plus": [i + 1 for i, s in enumerate(scores) if s >= 9],
        "tens": [i + 1 for i, s in enumerate(scores) if s == 10],
        "min": min(scores),
        "max": max(scores),
    }


def split_installments(scores: list[float], counts: list[int]) -> list[list[float]]:
    out, pos = [], 0
    for c in counts:
        out.append(scores[pos:pos + c])
        pos += c
    return out


def boundaries_to_counts(boundaries: list[int]) -> list[int]:
    """Legacy input '0, 12, 24' -> [12, 12]."""
    return [b - a for a, b in zip(boundaries, boundaries[1:])]


def parse_structure(text: str) -> list[int]:
    """Accepts either the old cumulative form '0, 12, 24' or plain counts '12, 12'."""
    nums = [int(t) for t in SCORE_SPLIT.split(text.strip()) if t]
    if len(nums) >= 2 and nums[0] == 0:
        return boundaries_to_counts(nums)
    return nums


def name_installments(types: list[str]) -> list[str]:
    """Same naming rules as the original: Season N (skipping the number a 'Part' group used),
    'Season X Part Y' taken verbatim, OVA N, Movie N."""
    season = ova = movie = 0
    names = []
    for i, t in enumerate(types):
        t = t.strip()
        low = t.lower()
        if "Season" in t and "Part" not in t:
            if i > 0 and "Part" in types[i - 1]:
                season += 1
            season += 1
            names.append(f"Season {season}")
        elif "Part" in t:
            bits = t.split()
            names.append(f"Season {bits[1]} Part {bits[3]}")
        elif low == "ova":
            ova += 1
            names.append(f"OVA {ova}")
        elif low == "movie":
            movie += 1
            names.append(f"Movie {movie}")
        else:
            raise ValueError(f"Unknown installment type: {t!r}")
    return names


def weighted_average(values: list[float], weights: list[int]) -> float:
    total = sum(weights)
    return round(sum(v * w for v, w in zip(values, weights)) / total, 2) if total else 0


# ---------------------------------------------------------------- binge / rewatch
def bingeability(bfactor: float) -> str:
    if bfactor < 0.1:
        return "Bingeability: Non-existent"
    if bfactor <= 1:
        return "Bingeability: Extremely Low"
    if bfactor <= 1.9:
        return "Bingeability: Low"
    if bfactor < 3.5:
        return "Bingeability: Moderate"
    if bfactor <= 5:
        return "Bingeability: High"
    if bfactor < 8:
        return "Bingeability: Extremely High"
    return "Bingeability: Ludicrous"


def calculate_rewatchability(newest: float, end_date: str, watches: list[tuple[float, str]]):
    """Port of calculate_rewatchability_with_dates.

    Differences from the old script (all bug fixes):
      * the gap is measured to *this* installment's end date (the old code always used the first
        installment's end date once several had been entered);
      * a rewatch on the very same day no longer divides by zero.
    Returns (rfactor, label).
    """
    scores = tuple(s for s, _ in watches)
    dates = [parse_date(d) for _, d in watches]
    now = parse_date(end_date)

    gaps = [max((now - d).days, 1) for d in dates]
    time_penalties = [1 / (g / 500) for g in gaps]

    diffs = [newest - s for s in scores]
    weighted = [d * p for d, p in zip(diffs, time_penalties)]
    rewatch_weights = [pow(i, 0.5 if d < 0 else 0.75) for i, d in enumerate(diffs, start=1)]
    exp_weighted = [w * rw for w, rw in zip(weighted, rewatch_weights)]

    stability = [pow(abs(d), p) for d, p in zip(diffs, time_penalties)]
    a = sum(stability) / len(stability)
    consistency_bonus = 0.18 * (len(scores) + 1) / pow(a, 1.5) if a > 0 else 0

    high_bonus = 0.0
    allscores = list(scores) + [newest]
    allpen = time_penalties + [1]
    if any(s >= 8 for s in allscores):
        high_bonus = sum((pow(3, s) / 27000) * p for s, p in zip(allscores, allpen))
        high_bonus /= pow(len(scores) + 1, 0.5)
    if newest < 8:
        high_bonus /= 2

    r = sum(exp_weighted) + consistency_bonus + high_bonus
    if r <= -4:
        label = "Rewatchability: None"
    elif r <= -1:
        label = "Rewatchability: Low"
    elif r <= 1:
        label = "Rewatchability: Moderate"
    elif r < 4:
        label = "Rewatchability: High"
    elif r < 8:
        label = "Rewatchability: Extremely High"
    else:
        label = "Rewatchability: Infinite"
    return r, label


def history_text(episodes: int, start: str | None, end: str | None,
                 watches: list[tuple[float, str]] | None, newest: float | None):
    """Builds the History cell of one installment. Returns (text, days|None)."""
    if not start and not watches:
        return "No data available.", None
    if not start or not end:
        raise ValueError("Both a start and an end date are needed for the watch history.")
    days = calc_days(start, end)
    bfactor = episodes / days
    binge = f"{bingeability(bfactor)} ({round(float(bfactor), 2)} episodes per day within time frame: {start} - {end})"
    if watches:
        r, label = calculate_rewatchability(newest, end, watches)
        return f"{label} [{round(float(r), 2)}]\nWatches: {watches}\n{binge}", days
    return f"Rewatchability: Unknown.\n{binge}", days


# ---------------------------------------------------------------- "close shows"
def candidate_rows(db):
    """Rows the old 'close shows' search looked at: a one-installment show contributes only its Average row,
    a longer show contributes every row."""
    for show in db.shows:
        rows = show.rows
        cand = [rows[1]] if len(rows) == 2 else (rows if len(rows) > 2 else [])
        for row in cand:
            if row.score is not None:
                yield show, row


def find_close_shows(db, target: float, threshold: float = 1.0):
    """Which already-reviewed shows/installments are within `threshold` of `target`? Sorted high -> low."""
    out = []
    for show, row in candidate_rows(db):
        if abs(row.score - target) <= threshold:
            diff = row.score - target
            tone = "near" if abs(diff) < 0.5 else ("lower" if diff <= -0.5 else "higher")
            out.append({"show": show.name, "installment": row.installment, "score": row.score,
                        "diff": round(diff, 2), "tone": tone})
    out.sort(key=lambda r: r["score"], reverse=True)
    return out


def rating_points(db):
    """Every score the Calibrate graph can draw (same rows as find_close_shows). overall = the Average row.
    n_installments lets the graph show a multi-season series by its seasons while one-season series keep
    their average, and grow the average dots of 3+ season shows."""
    return [{"show": show.name, "title": show.title, "installment": row.installment, "score": row.score,
             "overall": row.is_average, "dropped": show.dropped, "n_installments": len(show.installments)}
            for show, row in candidate_rows(db)]
