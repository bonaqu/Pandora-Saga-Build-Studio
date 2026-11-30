# Whole-source execution-edge reconciliation · 0.1053.0

Issue #476 tracks source-backed formula coverage, not speculative
gameplay semantics. Previously the backlog accepted an execution graph if
its endpoints matched known skill IDs. A graph assembled from a stale or
mutated snapshot could still contain a wrong target, incorrect EP family,
duplicate, missing edge or altered source-effect index and artificially
change the priority of an unmodeled skill.

The backlog now reconstructs **every supported execution-reference
family** directly from the pinned skill EP/FV source and compares each
edge against its source ID, exact positive target ID, EP, and effectIndex.
Both edge counts and individual identities must match. This preserves
the fact that two independent source effects can reference the same ID;
no actual game trigger timing, chance or final damage is inferred.

The current checked-in source contains **571 skills / 112 resolved source
execution edges**, unchanged. Eleven Node regression groups cover the
entire current snapshot, duplicate targets via different source effects,
forged and omitted edges, changed EP/index, incorrect summaries,
stringified IDs, stale source target changes, non-execution EP vectors,
and deterministic read-only operation.

No OS JSON, actual combat formula, saved build, account, Worker or D1
state is touched. Full Node, Chromium, protected merge and independent
read-only production acceptance remain release gates.

## CI compatibility note

Existing small synthetic backlog fixtures intentionally supply only
`graph.summary.skillCount` plus empty links. Requiring a separate
`referenceEdges` summary field would break these valid isolated tests.
The report therefore checks summary `referenceEdges` if supplied,
while *always* checking actual edge cardinality and every source
EP/target/effect index. A new regression verifies that omitting the
redundant summary cannot bypass the strict edge checks.
