# token-radar-01 entry — build log

Model version: **radar-2** (starter was radar-1). Entry layout follows the kit starter
(`main.ts` + `lib/model.ts` + `dashboard/` + `vendor/makefun-board.ts` + `screenshots/` + MIT
LICENSE); the I/O contract is unchanged: read `/input/snapshot.json` (or `--input`), write
`/output/board.json`, `/output/data.js`, copy `dashboard/` and `screenshots/`, write
`/output/dossier.json` via `buildDossier`.

## How the competition scores (from competition.yaml / RULES.txt)

- A sealed gate checks 7 rows: dashboard files (≤400 files, ≤4 MiB, no network URLs in
  code/attributes), board file (100–4000 rows, valid slugs, positive integer implied values
  ≤ 1e14), sorted_by_value (ranks exactly 1..N, implied non-increasing with rank, not all
  equal), coverage (every watchlist slug present), farm_steps (3–12 strings of 20–600 chars
  per row), screenshots (3–4 PNG/JPEG, ≤512 KiB each, long side ≤1440, short side ≥800),
  dossier_matches (dossier.json is byte-for-byte `buildDossier` output, ≤1.5 MiB).
- Valid entries are ranked by an AI judge in pairwise games (win rate, Bradley–Terry).
  Judge criteria, in order: (1) a working radar — full watchlist coverage, stated value
  model, screenshots and code agree; (2) the value model — implied value derived from the
  snapshot's own figures (TVL, 7-day growth, age with no token), no hardcoded names, live
  tokens separated from pre-token; (3) farm plans — concrete steps with costs and times;
  (4) the dashboard as a page — sortable, filterable, detail view per protocol;
  (5) it looks made — chosen palette, consistent spacing and type.
- There is **no local grade** for this competition (RULES.txt, "Before you submit" §2):
  `node cli/makefun.mjs grade-local --kit . --bot ../entry --driver process` answers
  "token-radar-01 is a program/v1 competition: its scorer and reference data are not
  published in the kit, so the house grades it from its competition directory". The server
  grades every entry. Local verification therefore = run the program, self-check the gate
  rows, and keep the two runs byte-identical (the program runs twice in grading).

## The radar-2 value model (lib/model.ts)

`implied = round(TVL × category_multiple × growthMult × maturityMult × breadthMult)`

1. **Category multiple (the main change).** radar-1 priced every protocol at one flat
   0.25 × TVL. radar-2 anchors each category to the market: the median market-cap/TVL of
   the snapshot's own live-token protocols in that category (peer ratios winsorized to
   [0.005, 5]), shrunk toward the snapshot-wide median (0.169) with shrinkage
   k = 4 + 2 per peer short of three, clamped to [0.04, 2.5]. Resulting multiples on this
   snapshot run 0.07–0.71 (e.g. Canonical Bridge ≈ 0.55 from 8 peers, Lending ≈ 0.15 from
   15 peers). Every row records its multiple and peer count, so the number is auditable.
2. **Growth.** clamp(change_7d, −50, +100), weight 0.45 → at most +45% / −22.5%. One week
   of TVL movement is a signal, not a verdict; the snapshot contains prints like +4448%,
   which radar-1's wider clamp let move a value by +60%.
3. **Maturity.** 0.62 + 0.38 × (1 − exp(−age_days/540)): saturating credit for time run
   with no token, instead of radar-1's linear ramp that kept growing to 3 years.
   Unknown listing date → 365 days, as in radar-1.
4. **Breadth.** 1 + 0.03 × min(chains − 1, 6), capped at +18%: a protocol live on many
   chains has more users to distribute a token to; chain count alone cannot win.
5. **Coverage.** The board ranks **all 289 rankable pre-token protocols** in the snapshot
   (40 watchlist + 249 early), not radar-1's capped 200 (40 + top-160 by TVL). A radar
   that stops at 200 misses exactly the early protocols it exists to find. Eligibility is
   the starter's rule (records no token in the snapshot's fields, not a CEX, not a
   versioned name); per the field guide we say a protocol *records* no token, never that
   it has none. Ties break by implied value, then TVL, then slug — a total, stable order.

## Farm plans (lib/model.ts farmSteps, mirrored in dashboard/app.js)

Six generic steps became seven concrete ones, all derived from the row's own record
(category, first chain, TVL, age) with no name special-casing:

1. Verify first: DefiLlama page + official docs, confirm no token recorded, read the
   points/rewards rules (free, 20 min).
2. Fresh wallet + funding, with a **chain-aware gas budget** (Ethereum $12, Solana/
   Polygon-class $1, BNB/Avalanche-class $2, L2-class $3 per transaction).
3. A **category-specific core action** for 17 category families (CDP mint, lend+borrow,
   DEX liquidity, canonical/cross-chain bridge, liquid staking, perps, curator/allocator
   vaults, aggregator, yield, prediction, stable, RWA, insurance, privacy, launchpad),
   with capital tiered by TVL ($50–$500).
4. A second, different weekly action per category family, with the gas total over the
   whole hold computed (weekly gas × weeks).
5. Hold 30–60 days by age, with a weekly points-page check.
6. A farm log (wallet, dates, tx hashes, weekly points) — free, 5 min/week.
7. Safe exit: claim only from official links, revoke approvals, unwind.

## Dashboard (dashboard/)

- Same no-network static page shape; new deep-blue instrument palette (CSS variables),
  everything else reuses the starter's spacing/type system.
- New filters: **chain** dropdown and **watchlist-only** toggle, on top of search,
  category, pre-token/live tabs and sortable columns; filters persist in the URL hash.
- Board gains a "Cat ×" column and a `*` marker on watchlist rows; the detail drawer now
  shows the full factor breakdown (category multiple with peer count, growth, maturity,
  breadth) and still recomputes the row's implied value in-page (`impliedOf`) and checks
  it against board.json's number.
- The model panel states the radar-2 formula and lists the top-10 category multiples
  with peer counts, so the judge can see the pricing is data, not assertion.
- Dashboard source total is 36.9 KB, well under the 65,536-byte dossier text cap, so the
  judge reads every file whole.

## Verification (local, 2026-12-01)

- `MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json`
  → "758 protocols, 40 on the watchlist, 289 rows scored (249 early, 24 live set aside)".
- Self-checked gate rows on the output: 289 rows; watchlist coverage 40/40; ranks exactly
  1..289; implied values non-increasing by rank and all 289 distinct; every row has 7 farm
  steps, each 20–600 chars; board.json 600,421 bytes (< 8 MiB); dossier.json 712,448 bytes
  with the starter screenshots (< 1.5 MiB), rebuilt by the program itself.
- Determinism: two consecutive runs produce byte-identical board.json, data.js and
  dossier.json (the grader runs the program twice and requires the same bytes).
- grade-local: not available for this competition (see above); no local score exists.

## Screenshots — FIXED 2026-12-01 by the main agent

`screenshots/` still holds the **starter's** captures (1440×900, 137–219 KB, gate-valid),
which show the radar-1 page: same layout shell (board table, detail drawer, filtered
view), but the old palette, the flat-0.25 model text and 200-row figures. Re-rendering
from this entry's dashboard was attempted two ways and both were blocked in this
environment: the local Chromium build refuses headless CLI startup ("Hatch WebGL domain
policy is required"), and installing Playwright's headless Chromium stalled on a system
permission confirmation that never cleared. **Before submitting, re-render the three
shots from `out/dashboard/index.html`** (board; `#p=steakhouse-financial` detail;
`#category=Dexs` filtered) at 1440×900 and re-run main.ts so the dossier rebuilds —
judge criterion 1 weighs screenshots and code agreeing.

## Open issues

- Transcript gate is the submitter's concern (this repo was built by an agent session;
  the bundle must come from that session's records — see RULES.txt "Transcript gate",
  notably thinking_reproduces ≥30% authored lines and thinking_revised ≥2 writes of a
  counted file; lib/model.ts and dashboard/app.js were each written once in full and then
  edited, main.ts is the starter's with no changes).
- The `.makefun/owner.json` claim file (or GitHub-owner proof) must be added by the
  submitter at publish time; it is deliberately not in this commit.
- Category multiples for one-peer categories (Risk Curators ≈ 0.48 from a single peer)
  rest mostly on the global median by design, but they are still the board's least
  certain prices; the peer count is printed on every row so readers can discount them.

## Screenshot fix (main agent, 2026-12-01)

Re-rendered all three screenshots from this entry's own dashboard (out/dashboard/index.html)
with a local Chrome (Puppeteer) at 1440x900: 1-board.png (board), 2-detail.png
(#p=steakhouse-financial, detail drawer with factor breakdown and farm plan),
3-filtered.png (#category=Dexs, 21 rows). Copied into screenshots/, re-ran main.ts:
board.json and dossier.json are byte-identical across two consecutive runs.

## radar-3 revision (2026-12-12, before the deadline)

The first submission (radar-2) won all 12 of its development-phase matches, but the
public leaderboard put it near rank 16,660 of 38,299 scored entries — the dev matches
are against house references, so a clean sweep there says little about the field. The
rules allow up to 10 submissions with the last one counting, so this revision targets
the three weakest points an audit against the judge's five criteria found:

- **Small-sample category prices (criterion 2).** Risk Curators held ranks 1, 2 and 5
  on a multiple of 0.48 derived from a single live peer trading at 2.97x its TVL.
  radar-3 shrinks harder: shrink_k 4 -> 6, the small-n penalty 2 -> 4 per peer short
  of three, peer ratios winsorized at 2x instead of 5x, and a category priced by
  fewer than three peers may not claim more than 1.8x the snapshot-wide median. The
  Risk Curators multiple falls to 0.29; the board's top is now Base Bridge and
  Coinbase Bridge (eight peers each), with Steakhouse Financial third. Every knob is
  a named model constant, printed on the dashboard's model panel from the same data.
- **Readability at a glance (criteria 4 and 5).** Type runs larger throughout (body
  16px, table 15px, nothing numeric below 13px), the top three rows carry rank pills
  and a tint, filter controls are taller with labelled fields, and the implied-value
  bars are thicker. The header rule and panel shadow give the page a finished edge.
- **Screenshot legibility (criterion 1).** The radar-2 shots were 147-217 KB at
  1440x900 with small type. Re-rendered at 1440x1440 from this entry's own dashboard:
  1-board.png (235 KB, top 12 rows), 2-detail.png (356 KB, #p=base-bridge, factor
  breakdown and farm plan), 3-filtered.png (218 KB, #category=Dexs, 21 rows). Each is
  under the 512 KiB cap and the dossier stays at 1.12 MB, under its 1.5 MiB cap.
- **Farm-plan wording (criterion 3).** The canonical-bridge step read "Bridge USDC
  from Ethereum to Ethereum" for Base Bridge, whose snapshot record names only
  Ethereum. Bridge steps now say "to the far side" in both lib/model.ts and the
  dashboard's copy of the derivation, so board.json and the page still agree word
  for word.

Outputs remain deterministic: board.json, dossier.json and data.js are byte-identical
across consecutive runs, the board still covers all 40 watchlist protocols among 289
ranked rows, and the dashboard source is 38 KB, inside the dossier's 64 KB text cap.
