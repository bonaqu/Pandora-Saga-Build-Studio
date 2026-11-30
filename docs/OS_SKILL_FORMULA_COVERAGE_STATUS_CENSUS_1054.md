# Whole-source formula coverage status census integrity · 0.1054.0

The #476 formula-coverage backlog previously treated only the two
unmodeled status names as interesting and passed the incoming
`coverage.summary.statuses` through unchanged. A future status rename,
unknown status, stale summary or malformed identity hidden in an
already-modeled skill could quietly distort gap totals, while an
incomplete summary could look like a complete source census.

All source skill keys/IDs and effect-array shapes are now checked before
selecting backlog rows; every coverage row must use one of the eight
known statuses. Every supplied status count (full or partial) must
exactly match **independently recounted rows**, and unknown status keys
are never allowed. Existing deliberately minimal synthetic fixtures may
omit counters or provide a correct subset; the resulting report always
emits eight independently computed counts, never forwarding partial or
forged input as a full census. A false partial count is rejected. Unknown statuses always fail closed.

The current checked-in snapshot has 571 skills; no source skill,
classification or formula coefficient is changed. Twelve Node regression
groups cover whole-source snapshots, all statuses, status count drift,
partial/extra counters, malformed values, invalid nonbacklog IDs,
duplicates and deterministic immutability.

This checks developer reporting consistency; it is NOT game-client
proof of hit, damage, trigger, target resistance or rounding.
No source JSON, Worker, D1, account or saved build is modified.
Full Node, Chromium, protected merge and read-only production acceptance
remain mandatory.
