"""Builds the grid table exactly the way the old script did (same tabulate call, same column order),
plus a display-width-aware wrapper so the Review column stays ~230 columns wide even with kanji."""
from __future__ import annotations
import textwrap
from tabulate import tabulate
from wcwidth import wcswidth, wcwidth

from .database import HEADERS


def display_width(s: str) -> int:
    w = wcswidth(s)
    return w if w >= 0 else len(s)


def text_wrapper(text: str, wide: int) -> str:
    """Identical to the old helper (used for the Ratings and Favourite Scenes columns)."""
    return textwrap.TextWrapper(width=wide, replace_whitespace=False).fill(text)


def wrap_display(text: str, width: int) -> str:
    """Wrap every line longer than `width` display columns at word boundaries. Lines that already fit are
    left alone, so pre-wrapped reviews keep their line breaks. Words/CJK runs wider than a line are cut by character."""
    out: list[str] = []
    for raw in (text or "").split("\n"):
        if display_width(raw) <= width:
            out.append(raw.rstrip())
            continue
        line, lw = "", 0
        for word in raw.split(" "):
            ww = display_width(word)
            while ww > width:                      # a single huge "word" (e.g. Japanese sentence)
                room = width - lw - (1 if line else 0)
                if room < 2:
                    out.append(line)
                    line, lw, room = "", 0, width
                cut, cw = "", 0
                for ch in word:
                    c = max(wcwidth(ch), 0)
                    if cw + c > room:
                        break
                    cut, cw = cut + ch, cw + c
                line = (line + " " + cut) if line else cut
                out.append(line)
                line, lw = "", 0
                word = word[len(cut):]
                ww = display_width(word)
            if not word:
                continue
            if not line:
                line, lw = word, ww
            elif lw + 1 + ww <= width:
                line, lw = line + " " + word, lw + 1 + ww
            else:
                out.append(line)
                line, lw = word, ww
        out.append(line)
    return "\n".join(out)


def build_table(show_data: list[dict], review_width: int = 230) -> str:
    rows = []
    for d in show_data:
        rows.append([
            d["Installment"], d["Score"], d["Episodes"],
            text_wrapper(str(d["Ratings"]), 71),
            d["Arcs"], d["9+ Episodes"], d["10/10 Episodes"], d["Music"],
            text_wrapper(str(d["Favourite Scenes"]), 57),
            wrap_display(d["Review"], review_width),
            d["History"],
        ])
    return tabulate(rows, headers=HEADERS, tablefmt="grid")
