# Saved-build validation and capacity audit · 6 December 2026

## Confirmed failures in 0.1101.0

The audit ran actual application functions and the actual Worker at
`bb7a64edc3368a1341fa0c8e85b64b55bff7ccc5`, with synthetic accounts and
in-memory SQLite. No production account or D1 write was used.

| Path | Observed behavior before this change | Consequence |
| --- | --- | --- |
| Save a new hero before choosing race/class | `saveBuild` returns true, renames the draft, adds a library row and selects it; the Worker returns HTTP 400 `Invalid character` | An invalid saved row appears locally and the player receives a connection-failure explanation |
| Save a new build or copy with 200 local records | `saveBuild` creates record 201; the Worker returns HTTP 413 `Library limit reached` | The ordinary save path ignores the limit already enforced by shared-library import, and reports a connection problem |
| Two new IDs compete for the last server slot | A competing insert occurs after the preliminary count; the original INSERT still succeeds | The actual SQL admits 201 live records for one account |
| Retry the same ID while another request fills the last slot with that ID | The first lookup sees no row; the subsequent preliminary count sees 200 | The request incorrectly returns 413 instead of reaching idempotent retry or conflict handling |
| Refresh uploads two missing local records, one rejected and one accepted | A later successful PUT replaces the first failure status; recovery/revocation notices can also replace it | The final status can claim cloud success while an earlier local record remains unsaved |

The fourth interleaving was found during independent review of the initial
correction. Its dedicated real-SQLite regression first returned HTTP 413
instead of the expected 200. Removing the separate count makes the atomic
statement authoritative for both new insertion and concurrent same-ID retries.

Existing save tests covered ID reuse, storage rollback, account gates and
creation dates. Existing capacity handling covered shared-library imports.
They did not execute ordinary saving with an incomplete hero or a full
library. The previous Worker tests exercised revision/tombstone races but
did not interleave another insert at the capacity boundary.

## Client behavior

[The application](../pandora-studio-app.js) validates race, class and level
before changing the draft name, library, selected ID, revision generation or
storage. All three values must be integers within the stored-hero schema.
The level boundary is the existing
[`PandoraLevelProgression.CEILING`](../pandora-studio-level-progression.js),
120, matching the Worker. It is intentionally independent of the current
owner-configured UI maximum: an otherwise valid historical hero must remain
saveable after a progression change.

A new ID requires fewer than 200 local records. The 200th save succeeds; a
201st new save, Enter save or copy returns false and retains the current
draft and active build. Overwriting an existing local ID remains allowed at
capacity. An unknown overwrite ID is treated as a new save and cannot bypass
the limit. Existing records, including recovery copies, are never removed to
make room.

The copy button now calls the same new-save path directly. Its former
temporary removal of the active ID was redundant because it supplies no
overwrite ID, and would change storage before validation. Save-and-create
continues only when saving returns true. Storage failure still restores the
previous name and library, retains the open hero, and sends no cloud PUT.

This is validation of persistence identity and capacity. No gameplay values,
allocation formulas, item data, souls or buffs are normalized by this change.
Existing historical rows are not repaired or uploaded automatically.

## Permanent cloud rejections and copy

The Worker adds stable reasons without changing the existing HTTP status or
removing its error field:

| HTTP | Reason | Meaning |
| --- | --- | --- |
| 400 | `invalid_character` | The required stored-character fields are invalid |
| 413 | `library_limit` | Inserting a new live ID would exceed this account's capacity |
| 413 | `build_too_large` | The request or final stored build exceeds its established size boundary |

The client distinguishes these reasons from a transient connection failure.
It describes the local save accurately and asks the player to check the hero,
free library space, or recognizes that the build is too large. It never
announces a cloud save for a rejected response. Server diagnostics are not
displayed as player copy.

Pages and Worker may deploy separately. For a compatible older Worker with no
`reason`, the client recognizes only its exact existing error messages with
their corresponding HTTP status. An unrelated 413, an unknown reason, or a
500 carrying a permanent-error reason is not reclassified. Account and
generation checks still prevent a late refusal from replacing a newer result
or another account's status.

The authored RU/EN notices use the existing
[locale registry](../pandora-studio-ui-locale.js) and its owner-editable
`guideedit.book.*` pattern:

- `statusBuildIncomplete`;
- `statusCloudInvalidBuild`;
- `statusCloudCapacity`;
- `statusCloudBuildTooLarge`.

The already existing `statusSharedLimit` text is reused for local capacity
rejection. Its key is retained. Browser-storage quota failure retains its
separate existing message. Default copy stays in JS, with the same optional
D1 override/CAS/Undo mechanism; this work does not publish editorial D1 rows.

## Complete refresh and import outcomes

Independent review reproduced another reachable failure using the actual
reconciler: a historical local hero with `job:null` receives HTTP 400, then a
valid outgoing hero receives HTTP 200. Both writes belong to the same
generation. The former per-PUT status handling ended with “Saved to cloud”,
concealing the rejected first record. The same issue exists for capacity,
payload-size and connection failures. Shared imports already counted partial
success, but their final generic notice discarded the specific reason.

Both callers now use one `collectCloudBuildBatch` helper. The existing
`putCloudBuild` still returns a boolean and owns the error-to-authored-copy
mapping. An optional notification callback lets the batch collect those same
notices without publishing success for only one record. After every result,
the helper checks whether its caller still owns the context.

A partial outcome retains the confirmed/attempted count, every distinct
failure reason, and any conflict-copy, quarantined-record or pending-revocation
notices. These supplementary notices cannot replace the failure summary.
Batch state stays structured until display, so reopening the library or
switching RU/EN translates the retained reasons and count correctly. Generated
counts are not owner-editable copy; the constituent fixed reasons retain
their existing editable keys. Complete success is reported once, after all
outgoing PUTs succeed.

Refresh captures the initiating owner as well as generation and GET sequence.
An obsolete GET, account switch, later user mutation or closed online gate
stops remaining uploads and prevents stale status updates. Both callers also
recheck immediately after awaiting the collector: independent review found a
microtask boundary where a context could change after the helper's final
check but before the caller painted its result. The regression exercises both
callers across 48 context-switch interleavings. A separate independent matrix
verified 60 interleavings after the correction.

This does not change reconciliation authority, import permissions or what may
be automatically uploaded. Browser-only recovery copies still make no PUT;
failed local snapshots remain present and the current unsaved hero is not
replaced by batch acknowledgements.

## Atomic Worker capacity

[The Worker](../worker/index.js) uses one `INSERT ... SELECT ... ON CONFLICT`
statement. The SELECT allows a candidate only if its owner/ID already exists,
or that owner's count of rows with `deleted_at IS NULL` is below 200. There
is no separate capacity COUNT request. The existing preliminary tombstone
lookup remains, and the SQL still checks tombstones at mutation time.

An existing ID reaches the unchanged update conditions for revision, exact
retry, malformed-record quarantine and creation-date preservation. Thus a
full library can update a valid existing build without admitting a new ID.
The same applies when another request creates that ID after the preliminary
lookup. A different payload at the same revision still returns conflict.

Deleted rows do not consume live capacity, but their IDs remain tombstones
and cannot be reused. Malformed live rows occupy a slot and remain
quarantined. Another account's rows and concurrent inserts do not affect the
current account's limit. If the atomic statement changes no row and the
candidate ID remains absent, the response is the capacity refusal; existing
IDs retain the original deleted/unavailable/stale/conflict handling.

The prior payload boundaries are retained, including the 42,000 UTF-16
character final payload check when the Worker preserves a known server
`createdAt`. Both ASCII and emoji boundaries continue to execute against
SQLite. No table, column, migration or bulk data modification is added.

## Publication evidence

The public runtime-capabilities response adds
`buildLibraryAtomicCapacity:true`. The existing
[Worker deployment workflow](../.github/workflows/deploy-worker-manual.yml)
checks the source and deployed marker, then runs the existing
[read-only build-account probe](../scripts/check-build-account-only-live.mjs)
with `--require-created-at --require-atomic-capacity`.

Ordinary Pages readiness keeps the capability optional and reports its
absence as a warning, preserving compatibility with an independently
deploying Worker. The application does not gate editing on this new marker.
The probe makes only GET requests and uses no real account. Strict acceptance
of a Worker missing the new marker fails before its guest-denial checks;
ordinary readiness still performs those checks.

## Verification before integration

The initial focused Node run had **8 expected failures out of 39** against
the unmodified runtime. The marker/workflow group separately had **2 expected
failures out of 5**. The later same-ID retry regression also failed for its
intended 413-versus-200 mismatch before removing the redundant count.

The final affected Node group passed **109/109** with no failures across 19
existing thematic files. Coverage includes:

- actual `saveBuild` boundaries, unchanged rejected drafts and storage
  rollback in [build-save-workflow](../tests/build-save-workflow.test.mjs);
- actual Worker SQL for 199/200 slots, a concurrent final-slot insert,
  same-ID retry/conflict, full-library overwrite, deleted slots, other
  accounts, malformed records, creation dates and payload size in
  [d1-build-lifecycle](../tests/d1-build-lifecycle.test.mjs);
- permanent reasons, exact legacy compatibility and stale/account response
  ordering in [cloud-save-status-order](../tests/cloud-save-status-order.test.mjs),
  including mixed outcomes in either order, all-success, distinct failures,
  supplementary notices and the collector/caller microtask boundary;
- bilingual owner-editable copy, online/account guards, local recovery,
  storage quota, sharing revocation and strict/compatible deployment probes
  in the existing related tests.

The existing
[Chromium cloud-save-failure scenario](../tests/browser-cloud-save-failure.mjs)
was extended without adding a test entrypoint. Against 0.1101 it failed on
the missing validation response after a real Enter save. With the correction
it passes:

- incomplete hero rejected through Enter and Save New, in RU and EN;
- save-and-create leaves the unfinished hero and prompt open;
- new save/copy/Enter rejected at 200, with unchanged draft and active ID;
- explicit overwrite permitted with 200 records;
- actual UI rendering of invalid/capacity/size refusals and confirmed success
  in both languages, with creation metadata and current hero retained;
- the original transient-503 flow, reload and browser-only conflict recovery,
  with no automatic PUT of a recovery copy;
- real manual Refresh with failure-before-success and success-before-failure,
  retaining partial counts and exact permanent reasons in RU and EN without
  replacing the current draft or changing the rejected local rows.

The batch extension first produced five expected Node failures against the
earlier runtime. Its actual Chromium Refresh also failed against 0.1101 at
the missing partial-count result. The final expanded browser scenario passes
with the same application functions. Independent read-only review verified a
separate 13-vector batch matrix and the 60 microtask interleavings above.

There were no browser page errors. Every external browser request is
intercepted or aborted. All new database execution uses in-memory SQLite.
These are focused local results; they do not claim a full final-head CI run,
publication, a production D1 write, or the absence of unrelated defects.
Version integration, full Node/Chromium acceptance and post-publication
read-only checks belong to the release PR.
