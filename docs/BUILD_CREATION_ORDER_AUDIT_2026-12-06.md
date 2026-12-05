# Saved-build creation order audit · 6 December 2026

## Confirmed failure

The 0.1098 application records a build's creation order separately from its
latest save revision, but `libraryApi` serialized only `id`, `name`, `at` and
`data`. Its GET therefore omitted `createdAt`. Reconciliation replaced the
local saved record with that response, including the loss of an already known
creation date.

The isolated reproduction executes the actual Worker and the actual library
reconciler: save A with `createdAt=100, at=100`, save B with
`createdAt=200, at=200`, then overwrite A with `at=300`. Before the correction,
cloud refresh changes A/B into B/A. Both creation dates disappear; there are
zero recovered copies and zero outgoing uploads. The character snapshots
remain intact. This is a persistence/order defect, not lost hero statistics.

The original [creation-order tests](../tests/build-order-640.test.mjs) covered
local sorting and transport order, but supplied dates directly to the merge.
They did not run dates through the Worker serializer first.

## Bounded correction

- [Worker](../worker/index.js): keep a valid optional `createdAt` in the
  existing JSON payload. Missing or invalid optional metadata is omitted;
  an otherwise valid hero is not rejected for that reason. No new table,
  column, migration or bulk repair is introduced.
- [Reconciliation](../pandora-studio-build-library-merge.js): an explicitly
  known cloud date wins. When it is absent or invalid, retain only an already
  known local date for the same ID. If neither exists, omit the field. Invalid
  metadata is removed from a new merged object without mutating either input
  or changing cloud `name`, `data` or `at`.
- [Explicit saves and imports](../pandora-studio-app.js): overwriting a legacy
  record no longer promotes the revision fallback to a claimed creation date.
  New IDs receive a date; confirmed library imports receive sequential dates
  only after the account/capacity checks, when the user confirms the import.
  They are appended after existing builds. Preview/cancel performs no storage
  write or upload, and import does not replace the current hero.

Reconciliation does not upload metadata repairs. Name/hero comparisons still
ignore creation metadata, so missing dates alone do not create conflict
copies. Current-draft, account-scope, generation and acknowledgement handling
remain unchanged.

## Timestamp and SQL boundaries

Known metadata means a nonnegative JavaScript safe integer, including zero.
No string/boolean conversion, wall-clock upper limit, or `createdAt <= at`
condition is introduced. Creation order and revision are independent: the
existing allocator and fixtures can legitimately have `createdAt > at`.

A valid date already stored for the ID remains authoritative during an atomic
SQLite UPSERT. A delayed or older client cannot erase it by omitting the field
or providing another value. An old row with no known date can acquire a valid
date from a later explicit PUT; it is not automatically backfilled on GET.

Equal-revision retries compare the payload with only the top-level
`createdAt` removed. Changes to the hero, name, revision, or nested
`data.createdAt` remain conflicts. The original account, stale-revision,
tombstone and malformed-character guards remain in the SQL statement.
There is no select-then-update window for retaining the stored date.

SQLite may represent integral JSON numbers such as `0.0` and `1e2` as
`real`, even though JavaScript reads them as safe integers. Both numeric JSON
types are accepted only after the safe-range and exact integer-cast checks;
the preserved value is written as an integer. Strings, fractions and unsafe
numbers are not treated as known dates. This also keeps the serialized length
consistent with the browser's representation.

Preserving an existing date can add up to 29 ASCII characters to a submitted
payload without that field. The established 42,000-character limit uses
JavaScript UTF-16 length, whereas SQLite `length` counts Unicode code points.
The query therefore receives the canonical core's JavaScript length and checks
the retained integer field's exact additional length atomically. A result over
the limit returns HTTP 413 and leaves the previous payload/revision intact.
Tests cover both ASCII and emoji at the exact limit and one character beyond.

`nextCreationStamp` is shared by ordinary new saves and confirmed imports.
At `Number.MAX_SAFE_INTEGER` no later safe integer exists. The new record
receives a safe tie instead of overflow; it is still saved. Normal local
append order is retained, but a strict order among such synthetic ceiling
ties cannot be reconstructed independently of transport order. No new sorting
protocol is introduced for this boundary.

## Backward compatibility and publication

An old Worker can continue serving a newly published client: known local dates
survive its legacy GET responses. An old client can continue using the new
Worker: omitted or invalid optional dates do not erase the existing valid
server date. A new browser cannot recover an unknown historical date from an
old cloud row; the revision remains an ordering fallback only.

Earlier clients could already promote a revision fallback into a syntactically
valid `createdAt`. That value is indistinguishable from an explicitly known
date without a new provenance protocol. This change does not invent a method
to reconstruct that history or rewrite existing records in bulk.

The Worker advertises `buildLibraryCreatedAt:true`. The existing
[deployment workflow](../.github/workflows/deploy-worker-manual.yml) verifies
the new source marker and requires the deployed marker after its existing
Wrangler upload. Its final
[read-only account probe](../scripts/check-build-account-only-live.mjs) uses
`--require-created-at` for strict deployment acceptance. Ordinary Pages
readiness reports a missing creation-date marker as a warning while retaining
the account-only access checks, because Pages and Worker publish independently.
The application never gates editing on this capability or assumes deployment
order. Existing deployment targets, secrets, migration policy and D1 data are
unchanged.

## Verification

Meaningful regressions were added to existing thematic tests. Before the
runtime fix, the focused Node set reported 11 expected failures out of 29:
lost dates/order, absent Worker metadata, legacy date fabrication, atomic
preservation, final-size handling and the new deployment marker. A separate
save vector reproduced `9007199254740992` for a new copy after a maximum safe
timestamp. A separate real-SQLite vector reproduced loss of an integral
`real` JSON date before its correction.

The final affected Node group passed **78/78** across these 12 existing files:

- `d1-build-lifecycle.test.mjs`, including actual in-memory SQLite alongside
  the existing Map DB fixture, Worker roundtrip into the actual reconciler,
  account isolation, stale/conflicting writes, nested metadata, a concurrent
  creation date/tombstone, malformed JSON, and final payload size;
- `build-order-640.test.mjs`, `build-save-workflow.test.mjs`,
  `build-library-merge.test.mjs`, `cloud-version-reconciliation.test.mjs`;
- `cloud-transfer-transaction.test.mjs`, `build-library-storage-quota.test.mjs`,
  `build-feedback-ux.test.mjs`, `open-build-safety.test.mjs`,
  `library-inline-copy.test.mjs`;
- `worker-runtime-capability-check.test.mjs` and
  `worker-manual-deploy-guard.test.mjs`.

Both existing Chromium scenarios passed after failing for the intended missing
behavior before the correction:

- [Cloud conflicts](../tests/browser-cloud-conflict.mjs): A/B order with a
  legacy Worker, explicit overwrite, manual refresh, reload, a fresh browser,
  preservation of current unsaved hero/active ID, unknown legacy dates and no
  automatic metadata upload. The original conflict-recovery flow also passes.
- [Shared-library import](../tests/browser-shared-library-import.mjs): preview
  at fixture time 1000 and confirmation at 2000 produce creation dates
  2000/2001 for the new copies, with the same values in local storage and
  explicit uploads. Preview/cancel performs neither write; partial cloud
  failure still leaves the new copies saved locally and the current hero
  unchanged.

After integration with 0.1099 and the 0.1100 release metadata, the full local
Node suite passed **4,473/4,473** with zero failures, skipped cases or TODOs.
Both Chromium scenarios passed again on that integrated tree. The import
assertion checks the exact ordered pairs `Import A/2000`, `Import B/2001`.

All browser requests to external services are intercepted. The new SQL runs
only in an in-memory SQLite database. These results do not claim a production
write, deployment or full final-head CI result. Integration, full Node/
Chromium and post-publication read-only acceptance belong to the release PR.
