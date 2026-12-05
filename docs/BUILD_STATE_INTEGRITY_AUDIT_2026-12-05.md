# Saved and shared build integrity — 0.1095

Audit date: 2026-12-05. Baseline: protected `bonaqu_projects` commit
`3d66e7b0e2f6c8183f77057893d2af0ba00158f2` (0.1094.0).
The changes address reproducible data-loss and calculation defects. They do
not publish catalog data or change the account/owner authorization model.

## Shared builds must retain the saved model inputs

The real `sanitizeSharedState` in
[`pandora-studio-app.js`](../pandora-studio-app.js) omitted three controls
already available in the Hero Book: `mounted`, `priestEncouragement`, and
`resistanceSkillIds`. A received link could therefore calculate a different
hero from the saved sender record. The two switches now accept actual
booleans; resistance IDs must be unique safe integers allowed by the current
source-validated `resistanceSkillChoices(catalog.skills)`. The existing
elemental exclusivity rule and supported Divine Blessing alias remain in
the calculator.

The sanitizer also omitted `soulOwners`. A saved physical item with two
souls and a temporarily selected one-slot capacity was consequently treated
as an old save without ownership. The existing strict migration rejected
the entire soul array because it did not fit. The receiver now preserves
canonical ownership only when it matches the equipped item. This keeps the
inactive socket available if capacity increases later. Foreign ownership,
invalid IDs and malformed owner containers cannot fall back to ownerless
legacy migration. Actual older saves without ownership keep their existing
migration rules.

The receiver still constructs its own sanitized snapshot; it does not
rewrite the sender's saved JSON. Numeric-string stat allocations use the
same parser as the character calculator. The shared input limit of
0–1000 remains; skill-point validation is unchanged.

### Reproduction and regression evidence

- [`vitals-shared-build.test.mjs`](../tests/vitals-shared-build.test.mjs)
  executes the actual sanitizer and calculator. Five new regressions failed
  before the fix. Its strengthened 12-case set includes forged ownership,
  wrong source vectors and numeric-string allocations.
- [`browser-shared-state-fidelity-1095.mjs`](../tests/browser-shared-state-fidelity-1095.mjs)
  uses the actual UI to select the switches and resistance, save a build,
  clear its local library cache, restore it through an authenticated GET,
  publish/read a shared link, and open it under another fixture account.
  It compares the real calculation, reloads, switches RU→EN and increases
  socket capacity from one to two. The sender record stays byte-identical;
  the receiver makes no automatic library PUT. AGI 11 and DEX 23 are
  deliberately asymmetric.
- The new browser scenario passed locally. All HTTP account/share writes
  in this test are intercepted fixtures, never production requests.

## Malformed allocations must not become real character attributes

The former preview performed `Number(value || 0)` before calling the
calculator. JavaScript turns `true`, `[1]`, `"1e0"` and `"0x10"` into numbers.
Consequently, a malformed restored draft could display plausible HP and
point totals. A real Chromium run against the unchanged 0.1094 baseline
displayed HP **908** for the damaged fixture instead of an unknown result.

`PandoraOSCalculator.statAllocationValue` now provides one input contract:

| Input | Result |
| --- | --- |
| Nonnegative safe integer | Accepted unchanged |
| Canonical decimal string, optionally surrounded by whitespace | Accepted as the same integer |
| Missing/null/blank legacy value | Zero, preserving the existing empty-save contract |
| Boolean, array, object, fraction, negative/unsafe integer, non-finite value, exponent/hex notation or noncanonical decimal string | Invalid |

`previewBaseStats` passes the raw allocations into the calculator. Both
stat editors use the same validation, and an invalid allocation pauses the
calculation instead of silently assigning points. Valid historical saves,
over-budget values and legitimate equipment totals above the base-stat cap
are not automatically clamped or rewritten.

A second reproduced path was earlier than the calculator: initial draft,
owner-scoped recovery and saved-build preparation replaced a malformed
entire `stats` container with defaults. All three now retain a non-null
malformed container until explicit recovery. A pre-fix browser run with
`stats: true` displayed HP **901**; the corrected run requires an unknown
result and lists all six fields. Missing/null containers keep the existing
default behavior. Source-only catalog impact review also refuses a hero
with invalid allocations rather than coercing it into a plausible model.

### Explicit recovery, persistence and owner copy

The attributes panel explains the problem and offers recovery. Its dialog
lists the affected stat names, focuses a non-action heading, and requires
confirmation before resetting only those invalid allocations to zero.
Cancel/Escape leaves the raw draft unchanged. Other settings, saved library
records and the active saved-build identity are retained.

The confirmation captures the current state and account scope. A changed
hero, changed allocations or switched scope invalidates it. If the existing
transactional local persistence fails, the old stats object is restored and
the dialog offers another attempt. The mandatory online gate applies to
this action too.

Seven new RU/EN authored strings use stable `guideedit.book.stats-ui.*`
keys. Visible text uses the common inline owner editor; transient messages
are available in its existing collapsed panel. Both action captions use
`ownerCaptionActionGuard`, so a double-click edits the text without opening
or confirming recovery. The dialog heading and its accessible name remain
in sync through copy edits and Undo. The immutable published 2734-row
editorial defaults snapshot is unchanged; current source inventory is
audited separately from that archive.

[`browser-attribute-allocation-integrity-1095.mjs`](../tests/browser-attribute-allocation-integrity-1095.mjs)
checks real rendering, malformed fields, cancellation, RU/EN, storage
failure and retry, reload, legacy decimal strings and mobile rendering.
The numeric tests in
[`os-base-numeric-input-997.test.mjs`](../tests/os-base-numeric-input-997.test.mjs)
also exercise the real app preview across all 28 classes, multiple levels
and all six allocation fields. A separate review harness with the actual
`persist`/`PandoraBuildScope` checked stale confirmation, library retention
and rollback of the original storage keys.

## Current source and remaining formula scope

The [complete read-only source report](OS_SOURCE_READBACK_2026-12-05_1095.json)
was captured at **2026-12-05 18:38:43 UTC** against the official
[`/gamedata/` exports](https://pandorasaga-os.com/gamedata/meta.json):
17 resources requested, 15 matching, two different, none unavailable.
The source metadata was stable across the double-read, including file
fingerprints; all 12 declared record counts matched their exports.

The exact remaining differences are the diagnostic `meta.warnings` list
and six `items.*.unobtainable` fields present in the published Studio
snapshot but absent from the current official export. Their item IDs are
`15911307`, `15912305`, `15913305`, `15914305`, `15915305` and `15918109`.
Both item datasets contain 1160 records. This is a recorded source
difference, not an assertion that the catalogs match completely or that
the items have a newly verified acquisition method. No game-data change
is included in this release and the strict comparator is unchanged.

The current official skills export matches all 571 local records, SHA-256
`b2b95b6df2ad6d33a9cf9131e70c38903c2c76a88f57569be91ccc9d4262f3ed`.
Running [`audit-os-skill-formulas.mjs`](../scripts/audit-os-skill-formulas.mjs)
on this catalog gives the following mutually exclusive coverage statuses:

| Status | Records |
| --- | ---: |
| Numeric preview | 74 |
| Coefficient model | 27 |
| Source parameter | 3 |
| Qualitative preview | 98 |
| Passive source | 30 |
| Internal or triggered source | 336 |
| Source access limited | 3 |
| Unmodeled learnable | 0 |

These are coverage categories, not 571 verified final-damage formulas.
The source-access-limited records remain outside ordinary available hero
skills under the current class/mastery constraints. An unmodeled numeric
effect still needs explicit formula evidence before implementation.

The existing localization audit reports 57 missing EN names and one EN
name containing Cyrillic; the current official `strings.en` export matches
the local one. No guessed translations were introduced. The icon audit
finds 1199 present originals, zero corrupt/unverified files, and 275 known
source 404s out of 1474 expected identities. Those source gaps are retained
as explicit limitations rather than replaced with invented game assets.

## Formula work and limits

The same batch corrects a separately reproduced early rounding error in
the existing elemental target model. See the
[primary-source rounding audit](OS_ELEMENTAL_ROUNDING_AUDIT_2026-12-05.md)
for the current OS asset SHA-256, exact stages, 22 matching replay vectors
and the Life Drain result **13 / 66 / 95** (previously **13 / 65 / 95**).
The existing standalone browser fixture verifies that vector without
adding a monster picker or target-hit section to the Hero Book.

These are checks against code, current catalogs and the published OS web
kernel. They do not establish complete parity with the game server or
close the broader character-formula investigation
[#98](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/98).
The mandatory full Node/Chromium checks and postmerge Pages/Worker/D1
read-only acceptance are reported on the release PR and Actions runs;
focused local results alone do not prove a published release.
