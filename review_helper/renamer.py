"""File renamers: episode files -> 'Show [1x03].mkv' and soundtrack files -> '[8.50] Title, #03.flac'.
Both work as plan -> apply, so you always see what will happen before a single file is touched."""
from __future__ import annotations
import os
import re
import string
import sys
from pathlib import Path

VIDEO_EXT = {".mkv", ".mp4", ".avi", ".webm", ".m4v"}
SUB_EXT = {".srt", ".ass", ".ssa", ".vtt"}
AUDIO_EXT = {".flac", ".mp3", ".m4a", ".ogg", ".opus", ".wav", ".aac"}
_WIN_BAD = re.compile(r'[<>:"/\\|?*\x00-\x1f]+')


# ------------------------------------------------------------------ helpers
def sanitize(s: str) -> str:
    """Strip characters Windows does not allow in names, and collapse whitespace (same as the old script)."""
    s = re.sub(r'[\"/:]+', "-", s)
    return re.sub(r"\s+", " ", s).strip()


def safe_filename(name: str) -> str:
    return _WIN_BAD.sub("-", name).strip().rstrip(".")


def natural_key(s: str):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", s)]


def resolve_folder(text: str) -> Path:
    """Accepts pasted paths in any common form: "quoted", file:///C:/…, %USERPROFILE%\\…, ~/…, trailing slashes."""
    t = str(text).strip().strip('"').strip("'").strip()
    if t.lower().startswith("file:///"):
        from urllib.parse import unquote
        t = unquote(t[8:] if re.match(r"file:///[A-Za-z]:", t, re.I) else t[7:])
    t = os.path.expandvars(os.path.expanduser(t))
    p = Path(t)
    if not os.path.isdir(_long(str(p))):
        raise FileNotFoundError(f"That is not a folder (or this program cannot see it): {p}")
    return p


def _long(path: str) -> str:
    """Windows silently fails on paths over 260 characters unless they carry the \\\\?\\ prefix – and release-group
    file names easily get there. Everything below goes through this."""
    if os.name != "nt" or path.startswith("\\\\?\\"):
        return path
    full = os.path.abspath(path)
    return "\\\\?\\UNC\\" + full[2:] if full.startswith("\\\\") else "\\\\?\\" + full


def scan(folder: Path):
    """(files, subdirs) using DirEntry (no extra stat call per file, so no path-length trouble)."""
    files, dirs = [], []
    with os.scandir(_long(str(folder))) as it:
        for e in it:
            try:
                if e.is_file():
                    files.append(folder / e.name)
                elif e.is_dir():
                    dirs.append(e.name)
            except OSError:
                continue
    return files, dirs


def explain_empty(folder: Path, wanted: str) -> str:
    """Why nothing matched, in words – this is what you see instead of a bare 'no files found'."""
    from collections import Counter
    files, dirs = scan(folder)
    msg = [f"No {wanted} files in {folder}."]
    exts = Counter(f.suffix.lower() or "(no extension)" for f in files)
    msg.append(f"I can see {len(files)} file(s) and {len(dirs)} subfolder(s) there." + (
        " Extensions present: " + ", ".join(f"{e} ×{c}" for e, c in exts.most_common(8)) + "." if files else ""))
    hits = []
    for d in dirs[:40]:
        try:
            sub_files, _ = scan(folder / d)
        except OSError:
            continue
        c = sum(1 for f in sub_files if f.suffix.lower() in VIDEO_EXT | SUB_EXT | AUDIO_EXT)
        if c:
            hits.append(f"'{d}' ({c} media files)")
    if hits:
        msg.append("Media files are inside subfolders – pick one of them instead: " + ", ".join(hits[:6]) + ".")
    elif not files:
        msg.append("If Explorer shows files here, check the folder path for a typo or a different drive.")
    return " ".join(msg)


def list_dir(path: str) -> dict:
    """Tiny folder browser for the UI."""
    if not path.strip():
        if os.name == "nt":
            return {"path": "", "parent": None, "dirs": [f"{d}:\\" for d in string.ascii_uppercase if Path(f"{d}:\\").exists()],
                    "files": 0}
        path = str(Path.home())
    p = resolve_folder(path)
    files, dirs = scan(p)
    dirs = sorted((d for d in dirs if not d.startswith(".")), key=natural_key)
    media = sum(1 for f in files if f.suffix.lower() in VIDEO_EXT | SUB_EXT | AUDIO_EXT)
    return {"path": str(p), "parent": str(p.parent) if p.parent != p else None, "dirs": dirs, "files": len(files), "media": media}


# ------------------------------------------------------------------ soundtrack files
_OST = re.compile(r"OST\s+(\d+(?:\.\d+)?)\s*:\s*(.+?)\s*-\s*([\d.]+/\d+)")


def parse_mapping(lines) -> tuple[dict, list[str]]:
    mapping, bad = {}, []
    for ln in lines:
        m = _OST.match(ln)
        if not m:
            if ln.strip():
                bad.append(ln)
            continue
        num = float(m.group(1)) if len(m.group(1)) >= 3 else int(m.group(1))
        mapping[num] = (sanitize(m.group(2)), sanitize(m.group(3)))
    return mapping, bad


def _music_name(track, title, rating, ext, pad_rating):
    rating = rating[:-3]
    if pad_rating and rating.endswith("5") and len(rating) < 4:
        rating += "0"
    if float(track).is_integer():
        return f"[{rating}] {title}, #{int(track):02d}{ext}"
    return f"[{rating}] {title}, #{track:.1f}{ext}"


def mode_solo(files, mapping):
    """Solo Mission: ignore file names, pair files (sorted) with the OST list in order."""
    for f, (track, (title, rating)) in zip(sorted(files, key=lambda p: natural_key(p.name)), list(mapping.items())):
        yield f, f.with_name(_music_name(track, title, rating, f.suffix.lower(), pad_rating=True))


def mode_coop(files, mapping):
    """Co-op Replay: only rename files whose name starts with the track number."""
    for f in files:
        m = re.match(r"^(\d+)", f.name)
        if not m or int(m.group(1)) not in mapping:
            continue
        title, rating = mapping[int(m.group(1))]
        yield f, f.with_name(_music_name(int(m.group(1)), title, rating, f.suffix.lower(), pad_rating=False))


def plan_music(folder: str, mode: str, ost_text: str) -> dict:
    d = resolve_folder(folder)
    mapping, bad = parse_mapping(ost_text.splitlines())
    if not mapping:
        raise ValueError("No valid 'OST 3 : Title - 7.75/10' lines found.")
    files = [p for p in scan(d)[0] if p.suffix.lower() in AUDIO_EXT]
    if not files:
        raise ValueError(explain_empty(d, ".flac / .mp3 / .m4a / .ogg / .opus / .wav / .aac"))
    warnings = [f"Skipped (not an OST line): {b}" for b in bad]
    if mode == "1" and len(files) != len(mapping):
        warnings.append(f"{len(files)} files vs {len(mapping)} OST entries – pairing stops at the shorter list.")
    it = mode_solo(files, mapping) if mode == "1" else mode_coop(files, mapping)
    return {"folder": str(d), "items": _finish(it), "warnings": warnings}


# ------------------------------------------------------------------ episode files
def plan_video(folder: str, show: str, season: int, language: str = "") -> dict:
    d = resolve_folder(folder)
    show = sanitize(show)
    subs = vids = 1
    pairs = []
    for f in sorted(scan(d)[0], key=lambda p: natural_key(p.name)):
        ext = f.suffix.lower()
        if ext in SUB_EXT:
            new = f"[{language}] {show} [{season}x{subs:02d}]{ext}" if language else f"{show} [{season}x{subs:02d}]{ext}"
            subs += 1
        elif ext in VIDEO_EXT:
            new = f"{show} [{season}x{vids:02d}]{ext}"
            vids += 1
        else:
            continue
        pairs.append((f, f.with_name(safe_filename(new))))
    if not pairs:
        raise ValueError(explain_empty(d, ".mkv / .mp4 / .srt (also .avi .webm .m4v .ass .ssa .vtt)"))
    return {"folder": str(d), "items": _finish(iter(pairs)), "warnings": []}


# ------------------------------------------------------------------ shared
def _finish(pairs) -> list[dict]:
    items = []
    for old, new in pairs:
        new = new.with_name(safe_filename(new.name))
        status = "same" if old.name == new.name else ("exists" if os.path.exists(_long(str(new))) else "ok")
        items.append({"old": old.name, "new": new.name, "status": status})
    return items


def apply(folder: str, items: list[dict]) -> list[dict]:
    d = resolve_folder(folder)
    done = []
    for it in items:
        src, dst = str(d / it["old"]), str(d / it["new"])
        if it.get("status") != "ok":
            done.append({**it, "result": "skipped"})
        elif not os.path.exists(_long(src)):
            done.append({**it, "result": "missing"})
        elif os.path.exists(_long(dst)):
            done.append({**it, "result": "exists"})
        else:
            try:
                os.rename(_long(src), _long(dst))
                done.append({**it, "result": "renamed"})
            except OSError as e:
                done.append({**it, "result": f"error: {e}"})
    return done
