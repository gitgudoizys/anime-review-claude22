# Review Helper

Anime review tables, without the Python shell. A small local web app: it reads your `Anime.txt`, draws it as
graphs, and replaces the old question-by-question script with a keyboard-friendly wizard that produces the
**exact same grid table** (same columns, same `tabulate` call) you already paste into `Anime.txt`.

Nothing leaves your computer: it is a Flask server bound to `127.0.0.1`, and Chart.js is bundled (no CDN).

```
pip install -r requirements.txt
python run.py            # opens http://127.0.0.1:8799  (Windows: double-click start.bat)
```

The original script is untouched in `legacy/TableAnimeFormatting.py`.

## Where did each old command go?

| Old command | Now |
|---|---|
| `t` Table | **New review** – an 8-step wizard (Scores · Ratings · Watching · Scenes · Music · Reviews · Arcs · Finish), auto-saved as a draft |
| `s` Search (`Series; Season 1; Review`) | **Calibrate → Look something up** (same syntax) and a search box inside the Ratings step |
| "close to X" confirm loops | A live panel + number-line ladder next to the rating box; also **Calibrate → Rating ladder** |
| Average-review comparison with `pillars` colours | Scatter chart + match list in the Reviews step; colours are now tags you can edit on a show's page (`data/pillars.json`) |
| `uw` Unwinder | **Tools → Unwinder** (any pasted table) and the *Stored text* section of every show page |
| `f` Review formatting | **Tools → Review templates**, and "Insert template" buttons inside the wizard |
| `fs` Format scenes (listed in the old menu, but never implemented) | **Tools → Format scenes**, and Step 4 |
| music formatter (`f` per installment) | Built into Step 5, also **Tools → Music formatter** |
| `rf` file renamers (episodes, music) | **Tools → File renamers** – with a folder browser and a preview before anything is renamed |
| `output.txt` | "Save output.txt", or **Add to Anime.txt** directly (a copy goes to `backups/` first) |

New: dashboard (ranking, official-vs-average scatter, exact 0→10 episode-score distribution, volatility range
chart, category spread, music and pace charts), library with full-text search, per-show pages (every card folds away;
episode curve with ±σ band and grade-coloured favourite-scene stars – click a point to read that episode's review;
arcs with an MVP pie per arc; scenes coloured C- → S++; bingeability meters; category radar; music; history), and a
calibrate page whose graph shows all your overall ratings and zooms in on the score you type, plus a compare view
where you can pick individual seasons (even two seasons of the same show).

## Checking scores and drop decisions

**Dashboard → ASP rating trends** compares each category’s ASPs in `Furui.txt` with its score in the matching
installment of the **Average review** in `Anime.txt`. For example, the Story / Plot chart uses the Story / Plot
score you wrote for each season or movie. Each installment gets one dot. Missing scores and incomplete ASP tables
are skipped. An explicit zero counts.

The default counts every ASP once and divides by episodes so you can compare runs of different lengths.
Choose **Net ASPs per episode** to subtract negative points from positive ones before dividing, or
**ASPs per installment** to check the relationship using raw totals.

* Select a category to see its scatter plot and the three largest gaps from the fitted line within the rating scale.
  Click a dot or gap to open the review. A gap of +1.50 means you rated it 1.50 points above the line.
* Pearson r measures linear association. Spearman’s rank ρ compares the ordering. Both range from −1 to +1.
  A dash means fewer than three pairs or no variation. Small samples and multiple seasons of the same show
  can sway the trend. A gap can prompt you to reread your notes. By itself it cannot establish bias.
* On a **show page** or under **New review → Reviews → Average review → Check ASP trends**, the comparison
  leaves out every installment of that show. Enter your category ratings first and include an `aspsN:` line
  for every episode, even an empty one for zero points. You’ll see how your ratings compare with the trend
  for other shows wherever their data covers your ASP value. This check never changes your scores.

**Anatomy of a Fall** shows running averages against estimated runtime. Every scored episode gets equal weight because
the database has no episode durations. The drop rate counts dropped shows among all shows with scores.
A label such as **Ep 3 · 12.5%** means three of 24 episodes watched. Select a label to open the review.
Use **Set lengths** for new drops or different cuts. The browser saves overrides locally without editing reviews.
A drop with no known full length counts toward the rate and stays off the axis until you enter the length.

The bundled drops use the first-season episode counts for
[Misfit](https://en.wikipedia.org/wiki/The_Misfit_of_Demon_King_Academy_season_1),
[Lucifer and the Biscuit Hammer](https://animenewswire.com/anime-series/lucifer-and-the-biscuit-hammer/),
[RErideD](https://play.google.com/store/tv/show/RErideD_Derrida_who_leaps_through_time_Simuldub?hl=en&id=p3lcRzhnREg6drn6IKyt4w),
[Isekai Shikkaku](https://anilist.co/anime/152137),
[Guild Receptionist](https://www.primevideo.com/detail/0SOMFZMK377YTPWMBI3DEXTQ77?tr=se) and
[Takamine-san](https://kadokawa-anime.com/titles/entry-214.html).

**What if you dropped them?** starts at your rounded average drop episode, or episode three if you have no drops.
Choose a kept show and drag the slider or click a bar. The change is the missed average minus the seen average.
**Compare other shows** ranks other kept shows with scores on both sides of the same cutoff.

## Episode fingerprints

In **Library**, open a review and select **Fingerprint →** under **Episode scores**. The arrow back restores
your chosen graph and overlay. Read the disc clockwise from the top. The tick length and outer contour encode
each score, the center shows the mean and the needle selects an episode. Choose a pattern or trait to highlight
the episodes behind it. The selected installment or whole show determines which scores are included.

| Shape | Possible archetypes |
| --- | --- |
| Rising | Slow Burn, Second Wind, Late Bloomer, Staircase, Final Boss |
| Falling | False Dawn, Long Goodbye, The Collapse |
| Peaks and dips | Midseason Abyss, Shooting Star, Twin Peaks |
| Repeated reversals | Heart Monitor, Sawtooth |
| Steady | Fortress, Flatline |
| Distinct story arcs | Anthology |

**Mixed run** means no match cleared the thresholds. **Too early to call** means fewer than six scores.
The thresholds adapt once there are eight other finished shows or installments with at least six scores.
Matches can overlap. Their order reflects the evidence for each pattern. Open **How to read the fingerprint**
for definitions. A dropped show cannot receive Final Boss, and Anthology requires at least three recorded
multi-episode arcs with usable boundaries.

The eleven additional traits are Scene merchant, Clutch finisher, Glass cannon, Pilot merchant, Comfort watch,
All killer, Carried by peaks, Stronger together, Sequel syndrome, Post-climax hangover and Big swings.
The graph explains the evidence for each applicable trait.

Run the graph checks with `node --test tests/*.mjs` on Node 22.7 or newer.

<details>
<summary>Hidden galleries (spoilers)</summary>

### Vesperglass

Click the **shows** count card on the dashboard five times. The count can change as you
add reviews. Click **Refresh windows** to rebuild the gallery from the
configured database. This replaces any gallery edits. Until then, the same browser at the same
address restores your saved windows, order and page, even if you change `Anime.txt`.
The gallery stays in memory while you navigate within the tab. Its animation pauses when
hidden. Clearing site data removes the browser's saved gallery.
The gallery never writes to the review database. Use **Edit list → Download list** to keep a copy.

Each window represents one installment. Hover to see the full show title, installment, overall
score and pane under the pointer. Click a window to inspect or edit it. Missing categories stay
blank. Installments without any categories or a valid Score are skipped.

| Row | Left | Right |
| --- | --- | --- |
| 1 | 1. Story / Plot | 2. Non-plot |
| 2 | 3. Dialogue | 4. World-building |
| 3 | 5. Characters | 6. Humor |
| 4 | 7. Fan-service Toleration | 8. Visuals |
| 5 | 9. Sound | 10. Enjoyment |

**Main** is pane 11 in the crown. The 12th value is the installment's own **Score**.
All ratings round up to whole numbers. A score of 1 glows black, 2 red, 3–7 has no glow,
8–9 glow gold and 10 glows white.

### Rating Garden

Click **The Thinker** on the middle floor of Vesperglass to open Rating Garden.
Use the browser's Back button to return. Each officially rated installment gets one flower. The searchable
**Official ratings** list keeps the original scores. A star (`*`) marks an installment with
at least one S−, S, S+ or S++ favourite scene. Each starred flower has one bee.

Hover over a flower to see the show, installment, score and flower type. Select a flower
or a list entry for details. Scores round up, with tier 1 as the minimum. A 9.99 grows
a tier-9 orchid hydrangea. Only an exact 10 grows the Picotee lisianthus.

Installments from one show share a bed. Single installments grow on the lawn. The garden
leaves space between beds and adds plots when needed. Very long shows can span multiple
rows with matching bows. Drag to rearrange the current plot, or export it as a PNG.
Reopening the tab or choosing **Refresh garden** reloads the database and resets positions.
The garden never edits reviews or ratings.

</details>

## Added in the second round

* **Dashboard.** Episode-score distribution is exact: bars are centred on each 0.25 step from 0 to 10, the counts and mean/median are
  printed under it (the first version lumped everything below 3.0 into the 3.0 bar, which is why it disagreed with other tools).
  Volatility chart: lowest→highest episode per show, ◆ = mean, colour = σ. Music worthiness is a compact lollipop list.
* **Show pages.** Collapsible cards (remembered), reviews in their own card, no clipping of 10s, MVP pie per arc (the table stores each
  arc's top four MVPs, so older shows show up to four slices), scene colours by grade, bingeability meter (per installment and overall,
  with "faster than N% of your other shows").
* **Calibrate.** Zooming dot graph; Compare shows with per-show season picking.
* **New review.** Whole-show rewatches (earlier overall rating + date → a rewatchability factor appended to the Average History);
  preliminary asps tables are copyable in your old console format; pillar-priority category plot you can zoom per category;
  MVPs live in the Arcs step; the Summary adds Average σ, arcs (with pies) and the Average-review radar.
* **File renamers.** Reads folders with `os.scandir` and Windows long-path prefixes (names over 260 characters used to be silently
  invisible to `Path.is_file()`), accepts pasted "Copy as path" strings, and explains *why* when it finds nothing.

## Keyboard

`Enter` next field · `Ctrl+Enter` / `Alt+→` next step · `Alt+←` back · `Alt+V` paste scores from the clipboard (step 1) ·
`/` focus the library filter · ↑/↓ nudge the score in Calibrate.

## Things you told me about

* **Kanji.** Parsing only relies on the `|` separators, never on character positions, and new tables are
  written with `wcwidth`, so Japanese titles stay aligned. (Your existing `Anime.txt` has 119 table lines where
  kanji or ’ made the borders drift; they parse fine and are never rewritten.)
* **~230 characters per Review line.** New reviews are wrapped at 230 *display* columns (Settings → Review width).
  Lines that already fit – e.g. reviews you pasted pre-wrapped – are left exactly as they are.
* **Few clicks.** Everything is reachable with the keyboard, drafts survive a closed tab, and the one thing that
  used to need the clipboard (the per-episode scores) is one shortcut (`Alt+V`) – or just paste into the box.

## Behaviour I changed on purpose (all of these were bugs or crashes)

* Rewatchability measured every installment against the *first* installment's end date and let watches/dates
  leak between installments; it also divided by zero for a same-day rewatch. Fixed (same formula otherwise –
  checked against the old function on 400 random inputs).
* `Watches: [...]]` had a stray bracket; `format_words` ("Official MVPs by count") reset its own list and printed
  nothing useful; mixing known and unknown watch dates crashed. Fixed.
* The `pillars` table used `Humour`, `Fan-service`, `Worldbuilding`, which never matched the real category names
  (`Humor`, `Fan-service Toleration`, `World-building`), so those colours never showed. They are matched now.
* Category scores written as `4.25/10` (no spaces) were silently dropped by the old regex; they are read now.
* Scene ids like `s12e5` / `s1p10e3` only worked for single digits; any number works now. `ova`/`mov` kept.
* The file renamers reused a stale variable between files, followed directory order instead of natural order
  ("Episode 2" before "Episode 10") and could choke on `? * < > |` in titles. Fixed, and nothing happens before you
  confirm a preview.
* Spelling: `Ludicruous` → `Ludicrous` (it does not occur in your database).

Anything not listed above behaves like the old script; `tests/test_fidelity.py` loads the original functions
straight out of `legacy/` and compares them with the new ones (bingeability, rewatchability, close-show selection,
table parsing of all 85 rows, category extraction, music file naming, wrapping).

## Layout

```
run.py  start.bat  requirements.txt
review_helper/   database.py  analysis.py  scoring.py  tablegen.py  wizard.py  reviews.py  scenes.py
                 music.py  arcs.py  renamer.py  pillars.py  config.py  server.py
web/             index.html  css/app.css  js/ (views/…)  vesperglass/  rating-garden/  vendor/chart.umd.js
data/            pillars.json (migrated from the old script)   settings.json (created on first save)
tests/           python tests/test_fidelity.py   python tests/test_app.py   (or: pytest)
                 node --test tests/rating-garden.test.mjs   (Node 22.7+ for garden logic tests)
legacy/          the original script
```
