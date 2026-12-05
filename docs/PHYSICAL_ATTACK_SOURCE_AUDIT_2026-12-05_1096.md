# Physical ATK: current source replay and the obsolete #386 TODO

Audit date: **2026-12-05 UTC**. Repository baseline: `c8544886` / 0.1095.0.
This is an audit of published calculation code and existing observations,
not a new measurement from the game client or server.

## Result

The remaining `test.todo` in
[`current-os-incredible-strength-source.test.mjs`](../tests/current-os-incredible-strength-source.test.mjs)
described an old defect, already fixed in 0.596.0.
[Issue #386](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/386)
is closed as completed. Its complete equipment regression already produces
**219 / 266 maximum ATK**, rather than the old **231 / 281**.
No runtime formula changes are needed to resolve this TODO.

The current official numerical kernel agrees with Studio's base physical
weapon attack on **72,853 / 72,853 vectors**, with **zero differences**.
The obsolete marker is replaced by executable profession/level checks and
fixed answers from the independently executed primary source.

## Current primary evidence

The official homepage and its current
[`index-xhLiMLVy.js`](https://pandorasaga-os.com/assets/index-xhLiMLVy.js)
were fetched again during this audit. The index references
[`BuildCalculator-B87CSUEA.js`](https://pandorasaga-os.com/assets/BuildCalculator-B87CSUEA.js),
which returned HTTP 200, **39,952 bytes**, SHA-256:

```text
1ad55520bdc9a9acd6323e03e1e2da8c7d10b4d5ee4c7e7c80463b92585cb455
```

The bytes match the asset inspected for the
[0.1095 elemental rounding audit](OS_ELEMENTAL_ROUNDING_AUDIT_2026-12-05.md).
Fresh official JSON requests also returned HTTP 200. Only the stated fields
were compared here; this does not assert equality of every catalog field.

| Source | Compared with the repository | Differences |
| --- | --- | ---: |
| [items.json](https://pandorasaga-os.com/gamedata/items.json) | Every item ID: `id`, `W`, `PEN`, `kind`, `slot`, `effects` | 0 |
| [tables.json](https://pandorasaga-os.com/gamedata/tables.json) | `weaponPlus` | 0 |
| [skills.json](https://pandorasaga-os.com/gamedata/skills.json) | Complete records `910110001`, `900050002`, `320001001` | 0 |

Downloaded JSON SHA-256 values, in the same order:

```text
items:  69490f016960cfc52fe4a9df2b95d5f775738817df3f219f9e574075a5c9766e
tables: c2f3166886fd8bab90c6c67775fbb0740bfd67faa0483950c6a7d42b22baf8bb
skills: b2b95b6df2ad6d33a9cf9131e70c38903c2c76a88f57569be91ccc9d4262f3ed
```

## Reproducible base-attack comparison

[`audit-os-physical-attack-1096.mjs`](../scripts/audit-os-physical-attack-1096.mjs)
accepts a local source path. It makes no network requests and writes no files.
It checks the complete asset's SHA-256 before executing the pure numerical
prefix, from `const y=` up to `function Fe(`, in a Node VM. React, imported
modules, the source UI and its network code are not loaded.

```sh
curl --fail --location --output /tmp/BuildCalculator-B87CSUEA.js \
  https://pandorasaga-os.com/assets/BuildCalculator-B87CSUEA.js
node scripts/audit-os-physical-attack-1096.mjs \
  --source /tmp/BuildCalculator-B87CSUEA.js
```

The independent source function `pt` is compared with Studio's
`weaponAttackPreview`. The expected answer comes from the executed primary
function, not from a rewritten copy of Studio's equation.

| Dimension | Inputs |
| --- | --- |
| Weapon | All 179 current catalog records with `slot: 'weapon'` and a nonnegative integer `W` |
| STR | 1, 19, 20, 49, 50, 59, 60, 69, 70, 71, 72, 79, 80, 89, 90, 99, 100, 109, 110, 119, 120, 129, 130, 139, 140, 149, 150, 159, 160, 169, 170, 179, 180, 189, 190, 199, 200 |
| Physical refinement | Every grade from +0 through +10, with the current `weaponPlus` table |
| Additional modifiers | None: no racial effect, gear effect, active skill, honor, guild or mounted modifier |
| Comparison | Primary `damage_rate` equals Studio `known` |
| Result | `179 × 37 × 11 = 72,853`; zero mismatches |

The source receives explicit level 45, AGI 72, DEX 40 and mastery 56. Those
values do not enter its base maximum-ATK stage. High STR values are numerical
boundary controls; they do not establish that every equipment/STR combination
is a legal current-server build.

The shared base stage uses `floor(floor(STR / 10)² / 2)` as the weapon percentage.
It applies that percentage to the unrefined `W`, floors the scaled weapon,
then adds `floor(STR / 2)` and the physical refinement. Current refinement is
`floor(W × ratio / 100) + flat`. The source also has a 32,000 upper cap; none
of these current-catalog vectors reaches that cap, so this audit makes no
claim about Studio's behavior above it.

## #386: full historical input and the MIN/MAX distinction

The complete historical fixture is retained in
[`actual-game-client-enkidu-dragoon-attack.test.mjs`](../tests/actual-game-client-enkidu-dragoon-attack.test.mjs).
It includes Enkidu / Dragoon 45, Strong Arms, all 13 equipped entries, their
refinement grades, ten socketed souls, gems, allocation and trained mastery.
It obtains STR 72, W90 spear `1483` at +8, physical refinement 39, and flat
equipment ATK 11. Its source-backed stages are:

```text
base = 36 + 111 + 39 = 186
Strong Arms = floor(186 × 12 / 100) = 22
maximum = 186 + 22 + 11 = 219
War Cry = 10 + floor(186 × 20 / 100) = 47
buffed maximum = 219 + 47 = 266
```

These are already-recorded client observations from #386. The replay also
supplies the explicit flat 11 and matching racial 12% to primary `pt`, which
returns maximum 219. It does not claim that the official web UI automatically
models the entire historical character or selects War Cry.

The primary **web** minimum for that input is **187**. The observed
**client-sheet** minimum is **189**, and Studio intentionally uses the
separate general character-sheet algorithm validated in
[Issue #238](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/238),
closed as completed in 0.599.0. That algorithm floors the PEN/mastery
percentage before flooring the loss from maximum; the published web kernel
uses nearest-even rounding for the intermediate percentage. The existing
41 client ranges and 250 synthetic controls remain intact. Replacing the
client-sheet formula with the web minimum would reintroduce a known mismatch.

## Comparison with Remaked and remaining scope

The current published
[Remaked `js/calc.js`](https://github.com/bonaqu/Pandora-Saga-Simulator-remaked/blob/bonaqu_projects/js/calc.js)
was read directly. Its `Calc('ATK')` still applies the STR percentage to
`W + refinement`, uses the old high-refinement table, caps its STR percentage
table at 90%, and uses `ceil` for War Cry. Those archival stages must not
replace the current OS base model or the observed #386 corrections.

There is a separate, reproducible difference for equipment percentages:
current primary `pt` sums `EP_DAMAGERATE_SCALE` values and floors the resulting
percentage once; Studio retains Remaked's separate `ceil` for each equipment
source. With explicit STR72, W90, physical +8, base186, and no racial/buff
modifier:

| Current catalog equipment | Primary web MAX | Studio MAX |
| --- | ---: | ---: |
| Ring `19011`, +2% | 189 | 190 |
| Ring `19011` and necklace `20009`, +2% each | 193 | 194 |

This is a demonstrated difference between the two published models, not a
new client/server observation. The base-only replay deliberately excludes
these modifiers. Their character-sheet rounding and stacking need a separate
source audit before changing runtime behavior. No coefficient has been fitted
to the historical Enkidu result, and no new game-client tests are requested.

[Issue #98](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/98)
remains an independent accuracy/evasion confidence task. Its current
AGI10/DEX7 Scout transcription and Legacy confidence labels are unaffected.

## Executable regressions and validation

The replacement test checks all **28 professions** at levels **19, 20, 45,
55**. Incredible Strength is available only in the current three-class
source set, from level 20; adding or removing that on-hit passive never
changes physical ATK. These are source-gate planning controls, not evidence
that advanced professions are reachable at every test level.

A second test pins 12 independently replayed primary answers around STR
thresholds and physical refinement, including spears, a sword, a wand and
a staff. It does not duplicate the full existing Enkidu fixture.

Local validation:

```sh
node --test \
  tests/current-os-incredible-strength-source.test.mjs \
  tests/actual-game-client-enkidu-dragoon-attack.test.mjs \
  tests/actual-game-client-minimum-atk-2026-11-10.test.mjs \
  tests/physical-attack-wands-staves.test.mjs \
  tests/combat-core-remaked.test.mjs
```

- The five focused physical-attack test files passed **37/37**, with zero
  failures and zero TODO markers in that run.
- The pinned offline replay passed **72,853/72,853** base-attack vectors.
- The audit CLI's help, missing-argument and wrong-SHA controls passed;
  an unreviewed asset was rejected before execution.
- Historical 219/266 maxima, 189/229 minima, the +0 control, weapon PEN
  controls and physical/magical wand/staff refinement checks still passed.

The physical-ATK portion of 0.1096 changes tests, audit documentation and the
offline audit tool. It does not change physical-ATK runtime, catalog data or
production D1. The separate [mastery restoration](BUILD_MASTERY_STATE_AUDIT_2026-12-05.md)
and [aura composition](OS_AURA_COMPOSITION_AUDIT_2026-12-05.md) fixes are
documented independently.

## Release-wide catalog readback

The [complete 17-dataset source readback](OS_SOURCE_READBACK_2026-12-05_1096.json)
was run at `2026-12-05T20:48:09.934Z`. It found 15 exact matches, two differing
datasets and zero unavailable sources. Metadata fingerprints stayed stable
between the two reads; all 12 declared collection counts matched.

The two differences are the previously recorded metadata `warnings` list
and six local `items.*.unobtainable` fields absent upstream (`15911307`,
`15912305`, `15913305`, `15914305`, `15915305`, `15918109`). They do not alter
the physical-attack fields compared above. This audit records the differences
without changing catalog entries or claiming all 17 datasets are identical.
