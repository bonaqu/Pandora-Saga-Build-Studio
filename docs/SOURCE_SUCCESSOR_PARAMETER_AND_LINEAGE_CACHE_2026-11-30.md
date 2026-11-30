# Read-only successor parameters and live lineage invalidation — 2026.11.30.1056

Related: [#476](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/476).

The Encyclopedia already presents source predecessor links and class-scoped successor links. Release 0.1055.0 added source-only cost/timing differences when inspecting a child skill. This release adds the reciprocal view **on the preceding skill's page** using the same strict `prerequisiteParameterComparison`: changed `mana` (MP), `cast` (seconds) and `cooldown` (seconds). Confirmed 10 catalog pairs, with class membership checked and unknown game mechanics explicitly left unverified. No new damage coefficient is inferred.

The lineage navigation index previously cached by the `skills` object identity alone. In-place owner changes to `prereq`, `learnable`, `id`, or class assignment produced stale 'Next skill' links. The new `skillLineageRevision` fingerprints just source lineage and class-assignment fields and rebuilds the navigator only when those change. Source names, descriptions and effect values do not falsely invalidate the relation index. A mismatched skill-map key and record ID is rejected.

Eight Node regression groups cover all 571 source records, reciprocal current pairs, live edits in the same object, parent re-linking, class changes, invalid IDs, value edits and RU/EN. No changes to Worker, D1, catalog JSON, saving, character calculations or the Hero Book. Full PR Node/Chromium, postmerge Pages and read-only D1 acceptance are mandatory.
