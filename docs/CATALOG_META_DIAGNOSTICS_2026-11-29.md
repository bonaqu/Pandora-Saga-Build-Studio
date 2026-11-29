# Owner catalog diagnostics and numeric integrity · 0.1018.0

## Verified prior evidence (read-only)

GitHub Actions production readiness run [46292246015](https://github.com/bonaqu/Pandora-Saga-Build-Studio/actions/runs/46292246015) read all 17 public game-data files at 2026-11-29T17:55Z. It reported 16 exact matches, 1 difference restricted to `meta.warnings` (array length/type), and zero unavailable files. The 16 matching datasets include skills (571), items (1160), classes (28) and combat progression tables. These are source **values**, not evidence of hidden combat-rounding algorithms.

The UI owner review previously treated `warnings` as an opaque unknown technical field. The new diff reports counts, exact added/removed notice text up to 5 entries per direction, duplicates and order-only changes. Owner confirmation remains required to publish; no automatic D1 mutation is introduced.

The read-only source audit now attaches `diagnosticWarnings`: number of warnings in official and saved copies, multiset additions/removals and order-only differences. This does **not** make a mismatching file equal or silently ignore diagnostic updates.

## Numeric integrity / explicit boundaries

Published W values are integer; `weaponPlus[1..10]` is the canonical table. The current OS STR formula (derived earlier from the active game website's BuildCalculator) remains `floor(W * (100 + floor(floor(STR/10)^2 / 2)) / 100) + floor(STR/2)` plus separately applied physical refinement. This release adds fail-closed checks for values which cannot be represented as safe integer stats, weapon power, result or class HP/MP integer cents. In-range calculations remain unchanged and test fixtures use current recorded coefficients. This is **not** validation of unknown weapon/skill effects or live hit damage.

No production D1 writes, no automatic approval of the remaining warning drift, no new game formulas and no changes to account data.

## CI классификация диагностических изменений (0.1019.0)

- Production run [46294285727](https://github.com/bonaqu/Pandora-Saga-Build-Studio/actions/runs/46294285727) confirmed source notice counts **13 current / 12 stored**, **5 added / 4 removed**, with 16 other matching source datasets; D1 still has complete 16/16 read-only parity and Pages 17/17.
- `meta.warnings` is operational diagnostic content, not verified character damage/attribute values. The source auditor retains the strict `ok:false` and legacy `summary.different=1`, but additionally emits `signals.diagnosticOnly=1` and renders `NOTICE-ONLY` in the CI report. This does **not** silently approve publication or disable verification.
- Changes to `meta.counts`, classes, skills, items, any other source field, malformed diagnostics or source-unavailable states stay `DRIFT`/`UNAVAILABLE` and a GitHub Actions warning. A pure warnings-only change generates an actionable GitHub Actions **notice** instead of the misleading source-outage warning.
- The CLI in strict mode still exits nonzero for every difference including warnings-only; `--observe` remains read-only and nonblocking. No gameplay formulas, D1 data, publisher or client account state changed.
