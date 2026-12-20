"""Music formatter: a soundtrack track list (YouTube Music / Spotify / Fandom) + your ratings ->
'OST 3 : Title - 8.5/10' lines for every track rated 7.0 or higher."""
from __future__ import annotations
import re

DEFAULT_RATING = 5.5      # tracks you did not rate count as 5.5 and are therefore left out
MIN_WORTHY = 7.0


def _clean_lines(text: str) -> list[str]:
    return [ln.strip() for ln in (text or "").splitlines()]


def split_combined(text: str) -> tuple[str, str]:
    """The old listexample.txt held 'track list --- ratings' in one file."""
    if re.search(r"^---\s*$", text or "", re.M):
        a, b = re.split(r"^---\s*$", text, maxsplit=1, flags=re.M)
        return a, b
    return text, ""


def parse_track_list(platform: str, text: str) -> list[dict]:
    """platform: 'y' = YouTube Music (number / duration / title / artist per track),
    's' = Spotify (number / title / views), 'f' = Fandom (number <TAB> title)."""
    lines = _clean_lines(text)
    tracks, i = [], 0
    while i < len(lines):
        if not lines[i]:
            i += 1
            continue
        if platform == "y":
            if i + 3 > len(lines) - 1:
                raise ValueError(f"Track block starting at line {i + 1} is incomplete (needs 4 lines).")
            tracks.append({"track_number": int(lines[i]), "duration": lines[i + 1],
                           "song_name": lines[i + 2], "artist_name": lines[i + 3]})
            i += 4
        elif platform == "s":
            if i + 2 > len(lines) - 1:
                raise ValueError(f"Track block starting at line {i + 1} is incomplete (needs 3 lines).")
            tracks.append({"track_number": int(lines[i]), "song_name": lines[i + 1], "views": lines[i + 2]})
            i += 3
        elif platform == "f":
            parts = lines[i].split("\t") if "\t" in lines[i] else lines[i].split(None, 1)
            tracks.append({"track_number": int(parts[0].strip()), "song_name": parts[1].strip()})
            i += 1
        else:
            raise ValueError("Platform must be y (YouTube Music), s (Spotify) or f (Fandom).")
    return tracks


def parse_ratings(text: str) -> dict[int, float]:
    out = {}
    for ln in _clean_lines(text):
        if " - " not in ln:
            continue
        num, rating = ln.split(" - ", 1)
        rating = rating.strip()
        if rating in ("", "X"):
            continue
        out[int(num)] = float(rating)
    return out


def format_tracks(platform: str, tracks_text: str, ratings_text: str, remove: str = "",
                  song_count: int | None = None, strip_leading_numbers: bool = False) -> dict:
    """Returns {'lines': [...], 'warnings': [...], 'count': n}."""
    if not ratings_text.strip():
        tracks_text, ratings_text = split_combined(tracks_text)
    tracks = parse_track_list(platform, tracks_text)
    ratings = parse_ratings(ratings_text)

    words = [w.strip() for w in re.split(r"\s,\s|\n", remove or "")]
    if "01" in words and song_count:         # old special tokens: strip 01..NN / 1..N everywhere
        words += [f"0{i + 1}" if i < 9 else f"{i + 1}" for i in range(song_count)]
    if "1" in words and song_count:
        words += [f"{i + 1}" for i in range(song_count)]

    lines, warnings = [], []
    for t in tracks:
        name = t["song_name"]
        for w in words:
            name = name.replace(w, "").strip()
        if strip_leading_numbers:
            name = re.sub(r"^\s*\d{1,3}[\s.\-_)]+", "", name).strip()
        rating = ratings.get(t["track_number"], DEFAULT_RATING)
        if rating >= MIN_WORTHY:
            lines.append(f"OST {t['track_number']} : {name} - {rating}/10")
        for ch in (":", "|"):
            if ch in name:
                warnings.append(f"Track {t['track_number']} ('{name}') contains the character '{ch}', which can break the table/parser.")
    return {"lines": lines, "warnings": warnings, "count": len(lines), "tracks": len(tracks)}


def count_lines(text: str) -> int:
    return sum(1 for ln in (text or "").splitlines() if ln.strip() and ln.strip() != "stop")
