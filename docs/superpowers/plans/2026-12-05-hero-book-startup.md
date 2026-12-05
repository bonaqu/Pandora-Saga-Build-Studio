# Hero Book startup recovery and performance verification

> **For agentic workers:** Use superpowers:executing-plans for this authorized continuation. Independent review and measurement run alongside implementation.

**Goal:** Finish the preserved 0.1093 Hero Book lazy-loading change, verify its real behavior and measure the startup resource reduction against published 0.1092.

**Architecture:** Keep the existing same-origin, release-pinned, single-flight loader. The portrait and authenticated saved-build comparison share its module. Optional loading must preserve the current character, D1 gate, library, navigation and language.

**Tech Stack:** Browser JavaScript, Node tests, Playwright Chromium, protected GitHub PR checks.

**Spec:** Existing `AGENTS.md`, `docs/ONLINE_ONLY_D1_RECOVERY.md`, `docs/APPROVED_UI_UX_GUIDELINES.md`, and the recovered `perf/1093-hero-book-js-on-demand` branch.

## Global constraints

- No production D1 writes or unconfirmed gameplay changes.
- Preserve RU/EN copy, owner CAS, account isolation and the mandatory online gate.
- Require full Node and Chromium on the exact final PR head, followed by Pages/Worker/D1 read-only acceptance.
- Keep the existing work and reconcile the squashed 0.1092 baseline without replaying completed releases.
- Report local benchmark timing as local evidence, without extrapolating a production speed percentage.

## Review focus

- Keyboard and close actions during an unresolved module request.
- Network rejection, incomplete initialization and timeout followed by retry.
- Late completion after navigation or a change to the current character.
- First use in saved-build A/B before the portrait, including account departure.
- RU/EN language changes and focus continuity during loading/error/retry.

## Task 1: Recover and validate the preserved implementation

**Files:** `pandora-studio-hero-book-loader.js`, `pandora-studio-app.js`, `tests/hero-book-lazy-1093.test.mjs`, `tests/browser-hero-book-lazy-1093.mjs`, existing comparison tests.

**Interfaces:** `PandoraHeroBookLoader.ensure()` returns the initialized `PandoraStageAttributes`; `ready()` is true only with `render`, `summaryRows` and `bookPages`.

- [x] Compare the saved tree with published 0.1092 and merge the protected baseline into the existing branch.
- [x] Run focused Node tests and identify the original failing assertions before edits.
- [x] Reproduce concrete runtime defects and add behavioral tests for those defects.
- [x] Fix their causes without changing calculation models or public data.
- [x] Run focused Node and real Chromium scenarios until the recovered feature works.

## Task 2: Measure the actual startup change

**Files:** `scripts/benchmark-startup-revisions.mjs`, `docs/STARTUP_PERFORMANCE_2026-12-05.md`.

**Interfaces:** Accept baseline/candidate checkout paths and a trial count; emit comparable request/byte/timing measurements from isolated browser contexts and local read-only fixtures.

- [x] Measure initial JS/CSS requests and bytes plus startup and first-open timings across repeated runs.
- [x] Record environment, source revisions, median/range, conditions and practical limits.
- [x] Cross-check reported resource sizes against the actual tracked files.

## Task 3: Complete delivery

**Files:** Existing release metadata and changelog, PR description and verification records.

- [x] Review the complete branch and resolve concrete findings.
- [x] Pass release/source/asset/locale checks and full local Node/Chromium as appropriate.
- [x] Publish the changes to the existing branch and open a PR into `bonaqu_projects`.
- [x] Verify both required CI checks on the final head before merging.
- [x] Confirm deployed Pages release and read-only Worker/D1 acceptance; verify temporary branch cleanup.

## Verification checkpoint before PR publication

- Independent reviews found and resolved keyboard focus ownership, delayed owner-history defaults and detached timeout-script execution defects.
- Final runtime passed 4,485 Node tests, with 0 failures and 1 existing TODO. The full Chromium run is pending at this checkpoint; targeted Book/timeout/focus, owner history, A/B and search scenarios passed.
- Resource measurement and reproducible final source manifests are in [the performance report](../../STARTUP_PERFORMANCE_2026-12-05.md): 176,226 fewer initial JS bytes; no consistent startup timing gain established.
- Read-only source audit found five source/local item unobtainable differences and a diagnostic warning-list difference. No catalog data or D1 write was performed. Asset gaps are 275 confirmed upstream404s; EN-name audit retains57 missing source names and1 Cyrillic source name.
- This checkpoint predates PR publication; the completed acceptance record follows.

## Completed release acceptance

- [PR #975](https://github.com/bonaqu/Pandora-Saga-Build-Studio/pull/975) merged as `80334cea18f2c544cb81af2404e10791d6ee8371` after the final head `0e16dc234cdc4baa95418828b7a6d5f3c65909d9` passed both required checks.
- [Full Node CI](https://github.com/bonaqu/Pandora-Saga-Build-Studio/actions/runs/47547015956): 4,485 passed, 0 failed, 1 existing TODO. [Full real Chromium CI](https://github.com/bonaqu/Pandora-Saga-Build-Studio/actions/runs/47547015970): 100 isolated flows, including the corrected 66-screen visual acceptance and owner entry. Direct fixture calls and visual readiness waits were adapted without weakening assertions.
- [Pages deployment](https://github.com/bonaqu/Pandora-Saga-Build-Studio/actions/runs/47547683375) and [production read-only acceptance](https://github.com/bonaqu/Pandora-Saga-Build-Studio/actions/runs/47547684202) succeeded: release `2026.12.05.1093`, Worker/D1 `200 / ok`, 16/16 datasets, 0 missing RU blurbs, 2,734 SHA-256 verified editorial rows, no production D1 writes.
- The independent OS-source advisory could not reach its 17 datasets from the GitHub runner. The separate working-environment audit completed with 15 matches, 2 differences and no unreachable files; it retained the known five item flags and diagnostic-warning difference without changing the catalog. D1/repository parity and upstream availability are separate checks.
- Remote branch cleanup was verified after merge: only `bonaqu_projects` remained before preparing the next release.
