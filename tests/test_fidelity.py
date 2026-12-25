"""The new code must behave like the old script wherever the old script was correct."""
import random, re, sys
from pathlib import Path
from datetime import datetime, timedelta

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tests.legacy_loader import load
from review_helper import scoring, analysis, reviews, renamer
from review_helper.database import Database

L = load()
DB = Database(Path(__file__).resolve().parent.parent / "Anime.txt")


def test_bingeability():
    x = 0.0
    while x < 12:
        old = L["bingeability"](x).replace("Ludicruous", "Ludicrous")
        assert scoring.bingeability(x) == old, x
        x += 0.05


def test_rewatchability_matches_legacy():
    rnd = random.Random(7)
    for _ in range(400):
        n = rnd.randint(1, 4)
        end = datetime(2025, 1, 1) + timedelta(days=rnd.randint(0, 300))
        watches = [(round(rnd.uniform(3, 10) * 4) / 4, (end - timedelta(days=rnd.randint(10, 1500))).strftime("%d/%m/%Y"))
                   for _ in range(n)]
        newest = round(rnd.uniform(3, 10) * 4) / 4
        endstr = end.strftime("%d/%m/%Y")
        r_old, lab_old = L["calculate_rewatchability_with_dates"](newest, [endstr], watches)
        r_new, lab_new = scoring.calculate_rewatchability(newest, endstr, watches)
        assert abs(r_old - r_new) < 1e-9 and lab_old == lab_new, (watches, newest)


def test_close_shows_rule():
    import io
    text = (Path(__file__).resolve().parent.parent / "Anime.txt").read_text(encoding="utf-8")
    legacy_data = L["parse_table"](text.splitlines())
    for target in (2.0, 5.5, 6.7, 7.0, 7.86, 8.5, 9.3):
        old = {(s, i, round(sc, 4)) for s, i, sc in L["find_shows_by_score"](legacy_data, target, 1.0)}
        new = {(r["show"], r["installment"], round(r["score"], 4)) for r in scoring.find_close_shows(DB, target, 1.0)}
        assert old == new, (target, old ^ new)


def test_database_cells_equal_legacy_parse():
    text = (Path(__file__).resolve().parent.parent / "Anime.txt").read_text(encoding="utf-8")
    legacy = L["parse_table"](text.splitlines())
    assert list(legacy) == [s.name for s in DB.shows]
    for show in DB.shows:
        old_rows = legacy[show.name]
        assert len(old_rows) == len(show.rows), show.name
        for o, n in zip(old_rows, show.rows):
            for col, val in o.items():
                mine = " ".join(n.lines.get(col, []))
                assert " ".join(val.split()) == " ".join(mine.split()), (show.name, n.installment, col)


def test_category_extraction_matches_legacy():
    # The legacy script starts with Main and groups Humor and Fan-service before Dialogue.
    legacy_order = ["Main", "Story / Plot", "Non-plot", "Humor", "Fan-service Toleration",
                    "Dialogue", "World-building", "Characters", "Visuals", "Sound", "Enjoyment"]
    checked = 0
    for show in DB.shows:
        avg = show.average
        if avg and avg.cells["Review"].startswith("="):
            flat = " ".join(avg.lines["Review"])
            old = L["extract_ratings_by_season"](L["format_show_review"](flat))
            new = {k: v for k, v in analysis.category_scores(avg.cells["Review"]).items() if k[0] in "sm"}
            assert old.keys() == new.keys(), show.name
            for k in old:   # the new parser may find MORE (e.g. "4.25/10" without spaces), never less or different
                actual = dict(zip(analysis.CATEGORIES, new[k], strict=True))
                for category, score in zip(legacy_order, old[k], strict=True):
                    assert score is None or score == actual[category], (show.name, k, category, score, actual[category])
            checked += 1
    assert checked >= 15


def test_format_count_and_mapping_and_names():
    for p in range(3):
        for m in range(3):
            assert reviews.format_count(p, m) == L["format_count"](p, m)
    lines = ["OST 1 : Title One - 7.5/10", "OST 2 : 変なやつ - 8.0/10", "OST 3.5 : Half - 9.25/10", "garbage", "OST 12 : Twelve - 10.0/10"]
    old = L["parse_mapping"](lines)
    new = renamer.parse_mapping(lines)[0]
    assert old == new
    files = [Path(f"/m/{n}.flac") for n in ("b", "a", "c", "d")]
    o = [(a.name, b.name) for a, b in L["mode_solo"](files, old)]
    n = [(a.name, b.name) for a, b in renamer.mode_solo(files, new)]
    assert o == n


def test_text_wrapper_identical():
    t = "8.75, [8.5, 9.0, 10.0, 7.5, 6.25, 9.0, 9.0, 8.5, 7.25, 8.75, 10.0, 9.25, 8.5, 9.0, 10.0, 7.5]\n+-1.18p\n"
    from review_helper.tablegen import text_wrapper
    assert text_wrapper(t, 71) == L["text_wrapper"](t, 71)


if __name__ == "__main__":
    fails = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            try:
                fn(); print("PASS", name)
            except Exception as e:
                fails += 1; print("FAIL", name, "->", repr(e)[:300])
    sys.exit(1 if fails else 0)
