# Original game icons

In the owner editor, open **Обновление игрового каталога → Иконки предметов, умений и душ**. The first check reads the current inventory. Confirm **Проверить и обновить иконки** to run a complete comparison on the protected branch. After a successful run the archive can take a few minutes to appear on Pages.

The Worker accepts only an authenticated, fixed refresh request. It uses the catalog credential for a single repository event. The public workflow checks D1 parity and uses the exact catalog stems, including the shared items directory for souls. It resolves the OS cache key from the public site without evaluating remote code. A permission failure leaves a link to run the same workflow manually with the `refresh` option.

- `node scripts/mirror-os-icons.mjs --dry-run` plans unverified files without network access.
- `--retry-404` includes previously unavailable originals. `--limit=90` bounds a batch.
- `--refresh` also compares existing bytes and revises cache keys only for replacements. The bundle preserves existing images on a failed lookup. It distinguishes missing paths, network failures and display aliases.
- Only a protected original-artwork PR with Node and Chromium checks can publish changes. The workflow never writes D1 or modifies the owner's selected artwork.

For release 0.1147 the local inventory contains 963 of 967 item paths, 11 of 11 soul paths and 286 of 547 skill paths. 202 missing skill originals have separate display aliases. The archive covers historical records beyond the current public export. Run `npm run assets:audit` for current numbers.

**Verified counts:** `--dry-run` checks actual files and never falsely marks them as downloaded. The summary distinguishes total expected icons, verified local icons, remaining missing icons and the number planned for the next batch. Each `--limit=N` invocation skips valid cached WebP files and known 404 records unless `--retry-404` is explicit. Even with a partial batch, the importer reconciles the full catalog and preserves every known 404 in `manifest.missing`. Newly introduced catalog icons that were not attempted are truthfully marked `Not attempted`, so the strict source audit will flag their incomplete verification rather than fabricate another HTTP 404.

## Offline integrity audit

Run `npm run assets:audit` after every transfer batch, and `npm run assets:audit:strict` only when you expect all expected original WebP assets to exist. It checks the manifest against actual files without network requests.


## 2026-11-03 verification contract

The checked-in `assets/os-icon-manifest.json` then listed **1437** unique expected paths, **1173** original WebP files and **264** upstream **HTTP 404** records. These 264 are not a download backlog with guaranteed working source URLs. Do not fill gaps with similar-looking but incorrect textures.

`npm run assets:audit` now checks the **entire relationship** from `data/os/{skills,items,souls}.json` through physical, valid RIFF/WebP files to `manifest.icons`, and from absent files to `manifest.missing`. It reports stale missing entries (including an icon that has since been recovered), missing manifest records, duplicate paths, orphaned mappings, unknown catalog entries, changed source counts and corrupt image payloads. Ordinary audit allows known missing originals but rejects inconsistent metadata; `assets:audit:strict` additionally fails while any originals are absent. The Node test suite exercises the standard offline audit; do not treat normal CI green as 100% visual archive coverage.

## 0.339.0 safe retries and partial-batch consistency

Historical snapshot — 1437 expected, 1173 original WebP files, 264 confirmed upstream 404 (260 skills and 4 items). For this snapshot, ordinary `--dry-run` should plan **zero requests**; `--retry-404 --dry-run` plans 264, optionally capped by `--limit=N`. HTTP 404 is not transient, so the downloader does not retry that response three times. A batch does not delete previous valid 404 evidence. A real network update still needs source validation, the archived WebP files committed to GitHub, and `npm run assets:audit` before publishing. Do not turn missing sprites into substitute artwork.
