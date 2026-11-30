# Source mastery requirement branch integrity · 0.1051.0

The read-only #476 skill formula coverage backlog previously validated
that each `reqs[].branch` was a nonempty string, but did not check whether
it was a canonical mastery branch identifier. A future record containing
whitespace, case changes, punctuation or a prototype-like key could be
misclassified as merely source-cap-limited rather than reported as
malformed source data.

The audit now requires a lower-case ASCII mastery-branch identifier
matching `^[a-z][a-z0-9_]*$`, before source class cap checks.
Unrecognized but *well-formed* names still remain source-cap-limited;
they are not interpreted as gameplay evidence or silently repaired.

Current snapshot: **180 explicit requirements across 571 skill records**;
every requirement name matches this source format. Ten new Node regression
groups cover real data, well-formed candidate and limited paths,
case/whitespace, malformed IDs and types, mixed prerequisites, empty
requirements and source immutability.

This is developer-only data validation. No game formula, skill availability
in Hero Book, D1, Worker, account data or saved build is modified.
All output remains source-only and requires full Node + Chromium,
protected merge and read-only production acceptance.
