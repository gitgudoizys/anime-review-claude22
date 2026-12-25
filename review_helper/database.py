"""Reading and writing the Anime.txt database (tabulate "grid" tables, one per show).

Parsing never relies on character offsets – only on the '|' separators – so a Music cell that contains
Japanese kanji (double-width characters) can never shift anything.
"""
from __future__ import annotations
import re
import shutil
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

HEADERS = ["Installment", "Score", "Episodes", "Ratings", "Arcs", "9+ Episodes", "10/10 Episodes",
           "Music", "Favourite Scenes", "Review", "History"]
# Columns whose lines were only wrapped by the table writer -> glue back together with a space.
SPACE_JOINED = {"Installment", "Score", "Episodes", "Ratings", "9+ Episodes", "10/10 Episodes", "Favourite Scenes"}
EPISODE_MARK = re.compile(r"^\{\d+\}")
CATEGORY_LINE = re.compile(
    r"^(===|(?:Main|Story / Plot|Non-[Pp]lot|Humou?r|Fan-service Toleration|Dialogue|World-building|"
    r"Characters|Visuals|Sound|Enjoyment):\s*[\d.]+\s*/\s*10)")


def split_row(line: str, headers: list[str]) -> list[str]:
    cells = [c.strip() for c in line.strip()[1:-1].split("|")]
    extra = len(cells) - len(headers)
    if extra > 0:  # a stray '|' inside free text: fold it back into the Review column
        r = headers.index("Review") if "Review" in headers else len(headers) - 1
        cells[r:r + extra + 1] = [" | ".join(c for c in cells[r:r + extra + 1] if c)]
    while len(cells) < len(headers):
        cells.append("")
    return cells


@dataclass
class Row:
    cells: dict[str, str]                 # column -> text, ready to display
    lines: dict[str, list[str]] = field(default_factory=dict)   # column -> original non-empty lines

    @property
    def installment(self) -> str:
        return self.cells.get("Installment", "")

    @property
    def is_average(self) -> bool:
        return self.installment == "Average"

    @property
    def score(self) -> float | None:
        m = re.match(r"\s*([\d.]+)", self.cells.get("Score", ""))
        try:
            return float(m.group(1)) if m else None
        except ValueError:
            return None


@dataclass
class Show:
    name: str
    rating: float | None
    rows: list[Row]

    @property
    def dropped(self) -> bool:
        return "[DROPPED]" in self.name

    @property
    def title(self) -> str:
        return self.name.replace("[DROPPED]", "").strip()

    @property
    def installments(self) -> list[Row]:
        return [r for r in self.rows if not r.is_average]

    @property
    def average(self) -> Row | None:
        return next((r for r in self.rows if r.is_average), None)


def _finish_cell(col: str, lines: list[str]) -> str:
    if col in SPACE_JOINED:
        return " ".join(lines)
    if col == "Review":
        paras: list[str] = []
        for ln in lines:
            if not paras or EPISODE_MARK.match(ln) or CATEGORY_LINE.match(ln):
                paras.append(ln)
            else:
                paras[-1] += " " + ln
        return "\n".join(paras)
    return "\n".join(lines)


def parse_text(text: str) -> list[Show]:
    shows: list[Show] = []
    name = None
    rating = None
    headers: list[str] = list(HEADERS)
    cur: dict[str, list[str]] | None = None
    rows_raw: list[dict[str, list[str]]] = []

    def flush_show():
        nonlocal rows_raw
        if name is None:
            return
        rows = []
        for raw in rows_raw:
            cells = {h: _finish_cell(h, raw.get(h, [])) for h in headers}
            rows.append(Row(cells=cells, lines={k: list(v) for k, v in raw.items()}))
        shows.append(Show(name=name, rating=rating, rows=rows))
        rows_raw = []

    for line in text.splitlines():
        if line.startswith("NAME:"):
            flush_show()
            name, rating, cur = line[5:].strip(), None, None
            continue
        if name is None:
            continue
        if line.startswith("RATING:"):
            m = re.match(r"RATING:\s*([\d.]+)", line)
            rating = float(m.group(1)) if m else None
            continue
        if line.startswith("+"):
            cur = None
            continue
        if not line.strip().startswith("|"):
            continue
        if line.startswith("| Installment"):
            headers = [c.strip() for c in line.strip()[1:-1].split("|")]
            continue
        cells = split_row(line, headers)
        if cur is None:                       # first physical line of a logical row
            cur = {h: [] for h in headers}
            rows_raw.append(cur)
        for h, c in zip(headers, cells):
            if c:
                cur[h].append(c)
    flush_show()
    return shows


class Database:
    def __init__(self, path: Path):
        self.path = Path(path)
        self.shows: list[Show] = []
        self._mtime = None
        self.reload()

    def reload(self):
        if not self.path.exists():
            self.shows, self._mtime = [], None
            return
        self.shows = parse_text(self.path.read_text(encoding="utf-8-sig"))
        self._mtime = self.path.stat().st_mtime

    def fresh(self) -> "Database":
        """Re-read the file if it changed on disk (you can keep editing Anime.txt while the app runs)."""
        cur = self.path.stat().st_mtime if self.path.exists() else None
        if cur != self._mtime:
            self.reload()
        return self

    def get(self, name: str) -> Show | None:
        low = name.strip().lower()
        return next((s for s in self.shows if s.name.lower() == low), None)


# ---------------------------------------------------------------- writing
def render_block(name: str, rating, table: str) -> str:
    return f"NAME: {name}\nRATING: {rating}/10\n{table}\n"


def _backup(path: Path) -> Path | None:
    if not path.exists():
        return None
    folder = path.parent / "backups"
    folder.mkdir(exist_ok=True)
    dest = folder / f"{path.stem}-{datetime.now():%Y%m%d-%H%M%S}{path.suffix}"
    shutil.copy2(path, dest)
    return dest


def append_block(path: Path, name: str, rating, table: str, backup: bool = True, replace: bool = False) -> dict:
    """Append a show to the database. With replace=True an existing block with the same NAME is swapped out."""
    path = Path(path)
    existing = path.read_text(encoding="utf-8-sig") if path.exists() else ""
    nl = "\r\n" if "\r\n" in existing else "\n"
    block = render_block(name, rating, table).replace("\n", nl)
    bak = _backup(path) if backup else None

    pattern = re.compile(rf"^NAME: {re.escape(name)}[ \t]*\r?$", re.M)
    m = pattern.search(existing)
    if m and not replace:
        raise FileExistsError(f"'{name}' is already in the database.")
    if m:
        nxt = re.compile(r"^NAME: ", re.M).search(existing, m.end())
        end = nxt.start() if nxt else len(existing)
        new_text = existing[:m.start()] + block + nl + existing[end:]
        action = "replaced"
    else:
        sep = "" if not existing else (nl * 2 if not existing.endswith(nl) else nl)
        new_text = existing + sep + block
        action = "appended"
    path.write_text(new_text, encoding="utf-8", newline="")
    return {"action": action, "backup": str(bak) if bak else None}
