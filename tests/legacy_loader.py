"""Loads selected pure functions out of legacy/TableAnimeFormatting.py without executing its prompts."""
import ast, sys, re, os
from pathlib import Path
from collections import defaultdict, Counter
from datetime import datetime
from math import pow
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
WANT = {"bingeability", "calculate_rewatchability_with_dates", "find_shows_by_score", "extract_ratings_by_season",
        "format_show_review", "parse_mapping", "sanitize", "mode_solo", "mode_coop", "parse_table",
        "clean_and_split_row", "format_count", "calc_days", "mvp_in_range", "text_wrapper"}


def load():
    src = (ROOT / "legacy" / "TableAnimeFormatting.py").read_text(encoding="utf-8")
    tree = ast.parse(src)
    keep = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in WANT]
    ns = {"re": re, "sys": sys, "os": os, "Path": Path, "np": np, "pow": pow, "datetime": datetime,
          "defaultdict": defaultdict, "Counter": Counter, "mvp_by_episode": defaultdict(list), "textwrap": __import__("textwrap")}
    exec(compile(ast.Module(body=keep, type_ignores=[]), "legacy", "exec"), ns)
    return ns
