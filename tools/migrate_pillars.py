"""One-off: converts the `pillars` dict (ANSI colours) of legacy/TableAnimeFormatting.py into data/pillars.json."""
import ast, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = (ROOT / "legacy" / "TableAnimeFormatting.py").read_text(encoding="utf-8")
start = src.index("pillars = {")
end = src.index("\nreset = ", start)
legacy = ast.literal_eval(src[start + len("pillars = "):end].strip())

KNOWN = {(255, 129, 119): "shallow", (255, 250, 102): "shallow-comedy", (123, 109, 216): "meaningful",
         (125, 206, 217): "meaningful-comedy", (2, 188, 63): "slow"}
ALIAS = {"Humour": "Humor", "Fan-service": "Fan-service Toleration", "Worldbuilding": "World-building"}
sys.path.insert(0, str(ROOT))
from review_helper.pillars import DEFAULT_TAGS

tags, out = dict(DEFAULT_TAGS), {}
for show, seasons in legacy.items():
    for season, cats in seasons.items():
        for cat, ansi in cats.items():
            r, g, b = map(int, re.search(r"38;2;(\d+);(\d+);(\d+)m", ansi).groups())
            tag = KNOWN.get((r, g, b))
            if not tag:
                tag = f"custom-{r:02x}{g:02x}{b:02x}"
                tags[tag] = {"label": "custom", "color": f"#{r:02x}{g:02x}{b:02x}"}
            out.setdefault(show, {}).setdefault(season.lstrip("- ").strip(), {})[ALIAS.get(cat, cat)] = tag
(ROOT / "data").mkdir(exist_ok=True)
(ROOT / "data" / "pillars.json").write_text(json.dumps({"tags": tags, "map": out}, indent=1, ensure_ascii=False), encoding="utf-8")
print(f"{sum(len(c) for s in out.values() for c in s.values())} tagged categories across {len(out)} shows; {len(tags)} tags")
