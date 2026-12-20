"""Favourite scenes: 's1e1 - 13:47 {A+}, s1p2e3 - 02:10 {S}, ova1e2 - 05:00 {B}, mov1e1 - 99:59 {X}' ->
the pretty list, the 'Average' cell and the per-installment cells.
Rated scenes go into the 'Average' cell only; {X} scenes go into the installment cells only."""
from __future__ import annotations
import re

_TOKEN = re.compile(r"^(?P<id>\S+?)\s*-\s*(?P<time>\d+:\d+(?::\d+)?)\s*(?:\{(?P<note>[^}]*)\})?$")
_ID = re.compile(r"^(?:s(?P<s>\d+)(?:p(?P<p>\d+))?|ova(?P<o>\d+)|mov(?P<m>\d+))e(?P<ep>\d+)$", re.I)


def roman(n: int) -> str:
    vals = [(1000, "M"), (900, "CM"), (500, "D"), (400, "CD"), (100, "C"), (90, "XC"), (50, "L"), (40, "XL"),
            (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")]
    out = ""
    for v, s in vals:
        while n >= v:
            out, n = out + s, n - v
    return out


def parse_scenes(text: str, name: str, installments: list[str]) -> dict:
    text = (text or "").strip()
    if not text:
        return {"formatted": [], "average": "N/A", "per_installment": {i: "N/A" for i in installments},
                "scenes": [], "errors": []}
    per = {i: [] for i in installments}
    formatted, average, scenes, errors = [], [], [], []
    for tok in [t.strip() for t in re.split(r"[,\n]+", text) if t.strip()]:
        m = _TOKEN.match(tok)
        idm = _ID.match(m.group("id")) if m else None
        if not m or not idm:
            errors.append(f"Could not read '{tok}' (expected e.g. s1e4 - 13:47 {{A+}}).")
            continue
        time, note = m.group("time"), (m.group("note") or "").strip()
        ep = int(idm.group("ep"))
        if idm.group("p"):
            kind, season, part = "part", int(idm.group("s")), int(idm.group("p"))
            target = f"Season {season} Part {part}"
            label, clean = f"{name} {roman(season)} P{part}", f"s{season}p{part}e{ep}"
        elif idm.group("s"):
            kind, season, part = "season", int(idm.group("s")), None
            target = f"Season {season}"
            label, clean = f"{name} {roman(season)}", f"s{season}e{ep}"
        elif idm.group("o"):
            kind, season, part = "ova", int(idm.group("o")), None
            target = f"OVA {season}"
            label, clean = f"{name} OVA {roman(season)}", f"ova{season}e{ep}"
        else:
            kind, season, part = "movie", int(idm.group("m")), None
            target = f"Movie {season}"
            label, clean = f"{name} Movie {roman(season)}", f"mov{season}e{ep}"
        braces = f" {{{note}}}" if note else ""
        scenes.append({"id": clean, "ep": ep, "time": time, "grade": note})
        if note != "X":
            formatted.append(f"{label} - Episode {ep} - {time}{braces}")
            average.append(f"{clean} - {time}{braces}")
        dest = target if target in per else None
        if dest is None and kind == "part":      # old behaviour: match on the part number alone
            dest = next((i for i in per if i.startswith("Season") and i.endswith(f"Part {part}")), None)
        if dest is None:
            errors.append(f"No installment called '{target}' for scene '{tok}'.")
        elif note == "X":
            per[dest].append(f"e{ep} - {time}")
    return {"formatted": formatted, "average": ", ".join(average),
            "per_installment": {k: ", ".join(v) for k, v in per.items()}, "scenes": scenes, "errors": errors}
