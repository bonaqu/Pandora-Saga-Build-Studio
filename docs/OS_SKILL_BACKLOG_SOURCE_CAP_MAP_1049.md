# Safe source mastery-cap map for coverage backlog · 0.1049.0

The #476 formula-coverage backlog estimates **source-cap candidates**,
not the legality of actual builds. It already rejects strings and other
unsafe values for mastery requirements, but a skill whose `reqs` is an
empty array could be marked as a candidate even when its class had a
missing, empty or corrupted `branchCaps` map: the empty `every()`
requirement check succeeded without ever reading any class cap.

The audit now requires a nonempty object of canonical lower-case
mastery branch names with nonnegative safe integer values **before**
evaluating requirements. A corrupted class map yields
`source-cap-limited`, preserving existing nonblocking source-triage
semantics; it never becomes a positive proof. Valid empty requirements
remain candidate only for structurally valid class caps. All 28 current
checked-in class cap maps pass the tightened check.

Nine new Node regression groups cover the real 571/28 source,
valid zero requirements, missing and corrupt caps, unrelated corrupt
branches, invalid cap keys, threshold boundaries, missing zero-cost
mastery branches and read-only determinism.

No source JSON, Hero Book, combat coefficient, D1, Worker, account or
saved build is modified. Source-cap candidacy remains explicitly
**not** game-client proof. Full Node, Chromium and read-only production
acceptance remain separate release requirements.
