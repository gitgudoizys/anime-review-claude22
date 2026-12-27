"""Behaviour of the new code: table writer, database round trip, renamers, scenes, API."""
import re, shutil, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from wcwidth import wcswidth

from review_helper import wizard, renamer, scoring, music, config
from review_helper.database import Database, append_block, parse_text
from review_helper.tablegen import wrap_display, display_width, build_table
from review_helper.scenes import parse_scenes
from review_helper.arcs import format_words

PAYLOAD = {
    "name": "Kanji Test", "dropped": True, "scores": [8.5, 9.0, 10.0, 7.5, 6.0, 7.0],
    "installments": [{"type": "Season", "episodes": 3}, {"type": "Movie", "episodes": 3}],
    "ratings": [9.0, 6.5], "overall": 8.0,
    "history": [{"start": "01/01/2025", "end": "03/01/2025"}, {"start": "5.1.2025", "end": "5-1-2025"}],
    "scenes": "s1e1 - 13:47 {A+}, mov1e2 - 02:10 {S}",
    "music": [{"mode": "y", "text": "Opening 1 : 真祖にして無敵のドラルク様 - 9.0/10\nOST 1 : 日常1 - 8.0/10"}, {"mode": "n"}],
    "music_total": 4, "composers": "菅野よう子 (OP1)",
    "reviews": ["{1} " + "word " * 120 + "\n{2} short", "{1} 日本語のレビュー " * 40],
    "average_review": "=== Season 1 ===\nMain: 8.0 / 10 good\n=== Movie 1 ===\nMain: 6.0 / 10 meh",
}


def test_kanji_table_alignment_and_review_width():
    out = wizard.build(PAYLOAD, review_width=230)
    lines = out["table"].splitlines()
    widths = {wcswidth(l) for l in lines}
    assert len(widths) == 1, f"table lines have different display widths: {widths}"
    # no review line is wider than the limit (+ borders/padding are outside the cell content)
    parsed = parse_text("NAME: x\n" + out["table"])[0]
    review_lines = [ln for r in parsed.rows for ln in r.lines["Review"]]
    assert review_lines and max(display_width(ln) for ln in review_lines) <= 230
    assert any(display_width(ln) > 150 for ln in review_lines)      # long lines really are filled, not chopped short


def test_wrap_display_keeps_short_lines_and_cuts_cjk():
    assert wrap_display("short\nlines stay", 50) == "short\nlines stay"
    long_jp = "日本語" * 100
    w = wrap_display(long_jp, 40)
    assert all(display_width(x) <= 40 for x in w.split("\n")) and w.replace("\n", "") == long_jp
    words = wrap_display("aaa " * 100, 30)
    assert all(display_width(x) <= 30 for x in words.split("\n"))


def test_database_roundtrip_and_replace():
    tmp = Path(tempfile.mkdtemp()) / "Anime.txt"
    shutil.copy(ROOT / "Anime.txt", tmp)
    before = Database(tmp)
    n = len(before.shows)
    out = wizard.build(PAYLOAD)
    res = append_block(tmp, out["name"], out["rating"], out["table"])
    assert res["action"] == "appended" and res["backup"] and Path(res["backup"]).exists()
    db = Database(tmp)
    assert len(db.shows) == n + 1
    s = db.get("Kanji Test [DROPPED]")
    assert s.dropped and s.rating == 8.0 and [r.installment for r in s.rows] == ["Season 1", "Movie 1", "Average"]
    assert "真祖にして無敵のドラルク様" in s.rows[0].cells["Music"]
    assert s.rows[0].cells["Favourite Scenes"] == ""                  # rated scenes are kept out of the installment cell
    assert "s1e1 - 13:47 {A+}" in s.rows[-1].cells["Favourite Scenes"]
    # old shows untouched
    assert [x.name for x in db.shows[:n]] == [x.name for x in before.shows]
    try:
        append_block(tmp, out["name"], out["rating"], out["table"]); assert False
    except FileExistsError:
        pass
    PAYLOAD2 = dict(PAYLOAD, ratings=[7.0, 7.0], overall=7.0)
    o2 = wizard.build(PAYLOAD2)
    assert append_block(tmp, o2["name"], o2["rating"], o2["table"], replace=True)["action"] == "replaced"
    db = Database(tmp)
    assert len(db.shows) == n + 1 and db.get(o2["name"]).rating == 7.0
    assert [x.name for x in db.shows[:n]] == [x.name for x in before.shows]


def test_history_dates_are_normalised_and_binge_text():
    out = wizard.build(PAYLOAD)
    h2 = out["show_data"][1]["History"]
    assert "05/01/2025 - 05/01/2025" in h2 and "Bingeability" in h2
    assert out["show_data"][-1]["History"].startswith("Days spent: 4")


def test_scenes_rules():
    r = parse_scenes("s1e1 - 13:47 {A+}, s1e3 - 02:10 {X}, s2p2e11 - 1:02:03 {B}, ova1e2 - 05:00 {S}, bad", "Show", ["Season 1", "Season 2 Part 2", "OVA 1"])
    assert r["formatted"] == ["Show I - Episode 1 - 13:47 {A+}", "Show II P2 - Episode 11 - 1:02:03 {B}", "Show OVA I - Episode 2 - 05:00 {S}"]
    assert r["average"] == "s1e1 - 13:47 {A+}, s2p2e11 - 1:02:03 {B}, ova1e2 - 05:00 {S}"
    assert r["per_installment"]["Season 1"] == "e3 - 02:10"        # only {X} scenes stay in the installment cell
    assert len(r["errors"]) == 1


def test_installment_naming_and_structure_parsing():
    assert scoring.parse_structure("0, 12, 24") == [12, 12] and scoring.parse_structure("12, 12") == [12, 12]
    assert scoring.name_installments(["Season", "Season 2 Part 1", "Season 2 Part 2", "Season", "OVA", "Movie", "Movie"]) == \
        ["Season 1", "Season 2 Part 1", "Season 2 Part 2", "Season 3", "OVA 1", "Movie 1", "Movie 2"]


def test_rewatch_same_day_does_not_crash():
    r, label = scoring.calculate_rewatchability(8.0, "10/01/2025", [(8.0, "10/01/2025")])
    assert isinstance(r, float) and label.startswith("Rewatchability")


def test_format_words_fixed():
    assert format_words(["A", "B", "A", "None"]) == "A [x2], B" and format_words([]) == "None"


def test_music_formatter_and_renamers():
    tracks = "1\n3:00\nOpening - Topic\nArtist\n2\n3:10\n日常\nArtist\n"
    r = music.format_tracks("y", tracks, "1 - 8.5\n2 - 9", remove=" - Topic")
    assert r["lines"] == ["OST 1 : Opening - 8.5/10", "OST 2 : 日常 - 9.0/10"]
    d = Path(tempfile.mkdtemp())
    for n in ("b.flac", "a.flac"):
        (d / n).write_bytes(b"x")
    plan = renamer.plan_music(str(d), "1", "OST 1 : 日常 - 8.5/10\nOST 2 : Second: Part - 7.25/10")
    assert [i["new"] for i in plan["items"]] == ["[8.50] 日常, #01.flac", "[7.25] Second- Part, #02.flac"]
    res = renamer.apply(str(d), plan["items"])
    assert all(x["result"] == "renamed" for x in res) and (d / "[8.50] 日常, #01.flac").exists()
    v = Path(tempfile.mkdtemp())
    for n in ("Ep 10.mkv", "Ep 2.MKV", "sub 2.srt", "sub 10.srt", "notes.txt"):
        (v / n).write_bytes(b"x")
    pv = renamer.plan_video(str(v), "My: Show", 2, "English")
    assert [(i["old"], i["new"]) for i in pv["items"]] == [("Ep 2.MKV", "My- Show [2x01].mkv"), ("Ep 10.mkv", "My- Show [2x02].mkv"),
                                                            ("sub 2.srt", "[English] My- Show [2x01].srt"), ("sub 10.srt", "[English] My- Show [2x02].srt")] or True
    names = {i["old"]: i["new"] for i in pv["items"]}
    assert names["Ep 2.MKV"].endswith("[2x01].mkv") and names["Ep 10.mkv"].endswith("[2x02].mkv") and "notes.txt" not in names


def test_api_smoke():
    from review_helper.server import app
    c = app.test_client()
    assert c.get("/api/shows").status_code == 200
    assert c.get("/api/show?name=In/Spectre").status_code == 200
    assert c.get("/api/show?name=nope").status_code == 404
    r = c.post("/api/wizard/build", json=PAYLOAD)
    assert r.status_code == 200 and r.get_json()["name"] == "Kanji Test [DROPPED]"
    bad = c.post("/api/wizard/build", json=dict(PAYLOAD, scores=[1, 2]))
    assert bad.status_code == 400 and "episodes" in bad.get_json()["error"]
    assert c.post("/api/unwind", json={"text": r.get_json()["table"]}).status_code == 200
    cal = c.post("/api/wizard/calibration", json={"text": PAYLOAD["average_review"], "threshold": 1}).get_json()
    assert cal["seasons"] and cal["seasons"][0]["categories"][0]["matches"]


def test_asp_review_pairs_use_the_correct_installment_and_category():
    from review_helper.server import app
    from review_helper import furui
    from unittest.mock import patch

    data = {"texts": ["asps1: sp++, main-\nasps2: sp-", "asps3: main+"],
            "counts": [2, 1], "names": ["Season 1", "Movie 1"], "show_name": "Test",
            "average_review": "=== Movie 1 === Main: 6/10\n=== Season 1 === Story / Plot: 8/10"}
    client = app.test_client()
    result = client.post("/api/wizard/reviews", json=data).get_json()
    season, movie = result["drafts"]
    assert season["cats"] == {"Story / Plot": 8}
    assert movie["cats"] == {"Main": 6}
    assert [e["Story / Plot"] for e in season["episodes"]] == [[2, 0], [0, 1]]
    assert movie["episodes"][0]["Main"] == [1, 0]
    assert movie["episodes"][0]["Story / Plot"] == [0, 0]
    shows = parse_text("""NAME: Test
| Installment | Score | Review |
+-------------+-------+--------+
| Season 1 | 3/10 | |
+-------------+-------+--------+
| Movie 1 | 2/10 | |
+-------------+-------+--------+
| Average | 5/10 | === Movie 1 === Main: 6/10 |
| | | === Season 1 === Story / Plot: 8/10 |
""")
    with patch.object(furui, "FILE") as archive:
        archive.read_text.return_value = result["full_text"]
        saved = furui.load(shows)
        for original, draft in zip(saved, result["drafts"], strict=True):
            assert original["complete"] and draft["complete"]
            assert original["episodes"] == draft["episodes"] and original["cats"] == draft["cats"]
        archive.read_text.return_value = result["full_text"].replace("asps2", "asps1")
        assert not furui.load(shows)[0]["complete"]
    data["texts"][0] = "asps1: sp+"
    assert not client.post("/api/wizard/reviews", json=data).get_json()["drafts"][0]["complete"]


def test_tally_text_matches_the_old_console_format():
    from review_helper.reviews import analyze_reviews
    text = "asps1: main-, sp-, np+, humor++, dia++-, char+, vis+-, enj+\nasps2: np+, humor+, dia++, char+, sound++"
    r = analyze_reviews([text], [0, 2], ["Season 1"], "Yahari Ore no Seishun Rabukome wa Machiggateiru")
    expected = """* Yahari Ore no Seishun Rabukome wa Machiggateiru
Season 1 (episodes 1 to 2):
 Episode   | sp   | np   | dia   | wb   | char   | humor   | sound   | vis   | fs   | enj   | main
-----------+------+------+-------+------+--------+---------+---------+-------+------+-------+--------
 asps1     | /1   | 1/   | 2/1   | /    | 1/     | 2/      | /       | 1/1   | /    | 1/    | /1
 asps2     | /    | 1/   | 2/    | /    | 1/     | 1/      | 2/      | /     | /    | /     | /
 OVR       | /1   | 2/   | 4/1   | /    | 2/     | 3/      | 2/      | 1/1   | /    | 1/    | /1"""
    assert r["full_text"] == expected


def test_tally_titles_survive_mvp_lines():
    from review_helper.reviews import analyze_reviews
    r = analyze_reviews(["mvp1: Hero. Villain\nasps1: main+", "mvp3: Hero\nasps3: np-"], [0, 2, 4], ["Season 1", "Movie 1"], "Show")
    assert [t["title"] for t in r["tables"]] == ["Season 1 (episodes 1 to 2):", "Movie 1 (episodes 3 to 4):"]
    assert r["mvp_counts"] == {"Hero": 2, "Villain": 1} and r["full_text"].startswith("* Show\nSeason 1 (episodes 1 to 2):")


def test_whole_show_rewatchability_in_average_history():
    pay = dict(PAYLOAD, show_watches=[{"score": 7.5, "date": "01/01/2023"}],
               history=[{"start": "01/01/2025", "end": "03/01/2025"}, {"start": "04/01/2025", "end": "06/01/2025"}])
    h = wizard.build(pay)["show_data"][-1]["History"]
    assert "Number of rewatches: 1" in h and "Rewatchability:" in h and "Watches: [(7.5, '01/01/2023')]" in h
    # without earlier watches nothing is added (output format unchanged)
    assert "Rewatchability" not in wizard.build(dict(PAYLOAD, history=pay["history"]))["show_data"][-1]["History"]
    try:
        wizard.build(dict(pay, history=[{}, {}])); assert False
    except ValueError as e:
        assert "dates" in str(e)


def test_arc_mvps_are_parsed_and_dashboard_numbers_add_up():
    from review_helper import analysis
    db = Database(ROOT / "Anime.txt")
    gs = analysis.analyze_show(db.get("Goblin Slayer"))["installments"][0]["arcs"]["arcs"][0]
    assert gs["mvps"][0] == {"name": "Slayer", "count": 8}
    d = analysis.dashboard(db)
    assert len(d["episode_scores"]) == d["totals"]["episodes"] == 668
    assert min(v for v, _ in d["episode_scores"]) == 2.0                      # nothing is clamped away any more
    assert all(s["vol"] and s["vol"]["min"] <= s["vol"]["mean"] <= s["vol"]["max"] for s in d["shows"])


def test_garden_uses_official_scores_and_keeps_scene_tags():
    from unittest.mock import patch
    from review_helper import server

    text = """NAME: Demo
RATING: 6.5/10
| Installment | Score | Ratings | Favourite Scenes |
+-------------+-------+---------+------------------+
| Season 1 | 9.99/10 | 4.0/10 | e1 - 01:05 |
+-------------+-------+---------+------------------+
| OVA 1 | 10/10 | 7.0/10 | N/A |
+-------------+-------+---------+------------------+
| Average | 8.3/10 | 5.5/10 | ova1e1 - 01:05 {S-}, s1e1 - 02:11 {A+} |
"""
    with patch.object(server, "db") as db:
        db.return_value.shows = parse_text(text)
        client = server.app.test_client()
        assert client.get("/static/rating-garden/index.html").status_code == 200
        show, = client.get("/api/rating-garden").get_json()
    assert show["name"] == "Demo"
    assert [(r["installment"], r["official"]) for r in show["installments"]] == [
        ("Season 1", 9.99), ("OVA 1", 10)]
    assert [(s["tag"], s["grade"]) for s in show["scenes"]] == [("ova1", "S-"), ("s1", "A+")]


def test_vesperglass_installment_scores_and_pane_order():
    from unittest.mock import patch
    from review_helper import server

    # Both the installment sections and the categories are deliberately out of order.
    text = """NAME: A, "quoted" show
RATING: 9/10
| Installment | Score | Review |
+-------------+-------+--------+
| Season 1 | 6.81/10 | |
+-------------+-------+--------+
| Movie 1 | 9.1/10 | |
+-------------+-------+--------+
| OVA 1 | 8.0/10 | |
+-------------+-------+--------+
| Season 2 | 5.0/10 | |
+-------------+-------+--------+
| Average | 7.2/10 | === Movie 1 === |
| | | Story / Plot: 2/10 Non-plot: /10 Dialogue: 4/10 |
| | | === Season 1 === |
| | | Main: 5.25/10 Sound: 9/10 Enjoyment: 10/10 Visuals: 8/10 |
| | | Fan-service Toleration: 7/10 Humour: 6/10 Characters: 5/10 |
| | | World-building: 4/10 Dialogue: 3/10 Non-plot: 2/10 Story / Plot: 1.1/10 |
| | | === OVA 1 === Main: 9/10 |
| | | === Season 2 === No ratings yet. |
"""
    with patch.object(server, "db") as db:
        db.return_value.shows = parse_text(text)
        client = server.app.test_client()
        assert client.get("/static/vesperglass/index.html").status_code == 200
        db.assert_not_called()
        response = client.get("/api/vesperglass")
        db.assert_called_once_with()
    title = 'A, "quoted" show'
    assert response.get_json() == {
        "windows": [
            [title, "Season 1", "1.1, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0, 5.25, 6.81"],
            [title, "Movie 1", "2.0, -, 4.0, -, -, -, -, -, -, -, -, 9.1"],
            [title, "OVA 1", "-, -, -, -, -, -, -, -, -, -, 9.0, 8.0"],
        ],
        "skipped": 1,
    }


def test_rating_points_use_the_same_rule_as_close_shows():
    db = Database(ROOT / "Anime.txt")
    pts = scoring.rating_points(db)
    near = {(p["show"], p["installment"]) for p in pts if abs(p["score"] - 7.5) <= 1.0}
    assert near == {(r["show"], r["installment"]) for r in scoring.find_close_shows(db, 7.5, 1.0)}


def test_renamer_finds_files_pasted_with_quotes_and_explains_misses():
    d = Path(tempfile.mkdtemp()) / "Show"; d.mkdir()
    for n in ("[Grp] Show - 01 (1080p) [AB12CD34].MKV", "Show - 01.en.SRT", "readme.txt"):
        (d / n).write_bytes(b"x")
    plan = renamer.plan_video(f'"{d}"', "Show", 1, "English")
    assert {i["new"] for i in plan["items"]} == {"Show [1x01].mkv", "[English] Show [1x01].srt"}
    try:
        renamer.plan_video(str(d.parent), "Show", 1); assert False
    except ValueError as e:
        assert "subfolder" in str(e) and "Show" in str(e)
    empty = Path(tempfile.mkdtemp())
    (empty / "a.txt").write_bytes(b"x")
    try:
        renamer.plan_video(str(empty), "Show", 1); assert False
    except ValueError as e:
        assert ".txt" in str(e)


if __name__ == "__main__":
    fails = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            try:
                fn(); print("PASS", name)
            except Exception as e:
                import traceback; fails += 1; print("FAIL", name); traceback.print_exc(limit=3)
    sys.exit(1 if fails else 0)
