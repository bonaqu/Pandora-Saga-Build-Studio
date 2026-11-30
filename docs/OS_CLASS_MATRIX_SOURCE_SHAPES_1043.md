# Whole-source integrity for the 28 × Lv1–55 synthetic skill matrix · 0.1043.0

The existing class-level Skill Effects audit already evaluates 28 current
classes across 55 levels with fixed synthetic mastery/weapon configurations,
and deliberately labels its totals **source-contract only**. Previously
it could complete a green matrix while an unrelated, unused skill source
had an invalid effect vector or mismatched skill identity: those rows
would never be touched by the preview loop.

The matrix now runs the same canonical source-shape validator as the
formula-coverage and execution-graph audits before any class scenario.
It checks all skill record IDs, EP family labels, directions and entire
FV1/FV2 vectors, not only currently modeled skills. The exported report
includes the original source census (skills, effects, distinct EP names)
so reports can be compared without claiming server combat verification.

The published source remains 571 skills, 1,076 source effects and 283
EP families. Seven new Node regression groups include the full real
28 × 55 matrix, malformed unused skill vectors, unsafe finite inputs,
forged family/direction labels, noncanonical skill IDs, a future
well-formed signed fractional family and the valid zero-effect case.
The existing two synthetic fixture helpers gain the canonical `funcs: []`
field required by the shared contract.

This is developer-side read-only validation. It does NOT generate
game-client damage, change availability gates, source JSON, Hero Book,
D1, Worker, account data or saved builds. A model marked unverified
remains unverified. Full exact-head Node+Chromium and independent
read-only production acceptance are still required.
