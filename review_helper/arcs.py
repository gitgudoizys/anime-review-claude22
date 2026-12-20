"""Arc blocks for the Arcs column (per installment) and the arc ranking / MVP summary (Average row)."""
from __future__ import annotations
import re
from collections import Counter

from .reviews import mvp_in_range, mvp_counts_in_range


def format_words(words: list[str]) -> str:
    """'Slayer [x3], Elf Girl' – the old helper was broken (it reset its list every loop); this is what it meant."""
    counts = Counter(words)
    pieces = []
    for w in dict.fromkeys(words):
        if not w or w == "None":
            continue
        pieces.append(f"{w} [x{counts[w]}]" if counts[w] > 1 else w)
    return ", ".join(pieces) if pieces else "None"


def parse_arc_counts(text: str, offset: int, episodes: int) -> list[int]:
    """'4, 8' (episodes per arc) or the old cumulative form '0, 4, 12' / '12, 16, 24' -> list of counts."""
    nums = [int(t) for t in re.findall(r"\d+", text or "")]
    if len(nums) >= 2 and nums == sorted(nums) and nums[0] in (0, offset) and nums[-1] in (episodes, offset + episodes) \
            and len(set(nums)) == len(nums):
        return [b - a for a, b in zip(nums, nums[1:])]
    return nums


def _parse_floats(x) -> list[float]:
    if isinstance(x, (list, tuple)):
        return [float(v) for v in x]
    return [float(t) for t in re.findall(r"-?\d+(?:\.\d+)?", x or "")]


def build_installment_arcs(scores: list[float], offset: int, episodes: int, spec: dict,
                           mvp_by_episode: dict) -> tuple[str, list[str], list[str], list[dict]]:
    counts = parse_arc_counts(spec.get("counts", ""), offset, episodes)
    arcs = spec.get("arcs", [])
    if not counts or not arcs:
        return "No information available.", [], [], []
    if sum(counts) != episodes:
        raise ValueError(f"The arcs of this installment add up to {sum(counts)} episodes, but it has {episodes}.")
    if len(arcs) < len(counts):
        raise ValueError(f"{len(counts)} arc lengths given but only {len(arcs)} arc names/reviews.")
    given = _parse_floats(spec.get("ratings"))
    blocks, names, mvps, struct = [], [], [], []
    for k, n in enumerate(counts):
        lo, hi = offset + sum(counts[:k]), offset + sum(counts[:k + 1])
        arc_scores = scores[lo:hi]
        avg = round(sum(arc_scores) / len(arc_scores), 2)
        rating = given[k] if k < len(given) else avg
        a = arcs[k]
        name, mvp, content = a.get("name", "").strip() or f"Arc {k + 1}", a.get("mvp", "").strip() or "None", (a.get("review") or "").strip()
        start, end = lo + 1, hi
        names.append(f"{name} [{start} - {end}]")
        mvps.append(mvp)
        struct.append({"name": name, "start": start, "end": end, "rating": rating, "avg": avg, "mvp": mvp,
                       "mvps": [{"name": n, "count": c} for n, c in mvp_counts_in_range(mvp_by_episode, start, end)]})
        blocks.append(f"=== {name} ({start} - {end}): {rating}/10 (AVG: {avg}) ===\n"
                      f"Official MVP of the arc: {mvp}.\n{mvp_in_range(mvp_by_episode, start, end)}\n{content}\n")
    return "\n".join(blocks), names, mvps, struct


def build_average_arcs(arcnames: list[str], ranking_text: str, show_mvp: str, arcmvps: list[str],
                       mvp_counts: dict) -> tuple[str, list[dict]]:
    if not arcnames:
        return "No information available.", []
    ranking = [int(t) for t in re.findall(r"\d+", ranking_text or "")] or list(range(1, len(arcnames) + 1))
    bad = [r for r in ranking if not 1 <= r <= len(arcnames)]
    if bad:
        raise ValueError(f"Arc ranking contains {bad}, but there are only {len(arcnames)} arcs.")
    ranked = [f"{i + 1}. {arcnames[r - 1]}" for i, r in enumerate(ranking)]
    by_count = [f" : {i + 1} : {n}: {c}." for i, (n, c) in enumerate(sorted(mvp_counts.items(), key=lambda x: -x[1]))]
    ranking_list = [{"rank": i + 1, "name": arcnames[r - 1]} for i, r in enumerate(ranking)]
    return ("** Arcs ** \n" + "\n".join(ranked) +
            f"\n\n** MVPs: **\n- Official MVP: {show_mvp or 'None'}\n"
            f"- Official MVPs by count: {format_words(arcmvps)}.\n- MVPs by count:\n" + "\n".join(by_count), ranking_list)
