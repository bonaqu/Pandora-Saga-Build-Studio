# Whole skill-graph class-source safety · 0.1046.0

The skill-coverage backlog now requires exact integer 1 class membership.
The separate source-only execution graph still used truthiness to decide
roots, child assignment and classless targets. A corrupted string or boolean
could therefore be misreported as a plausible source class link.

The graph now validates every checked-in source skill class map (including
unused, disconnected, and unmodeled records) and counts canonical flags.
Only uppercase class-like keys with exactly numeric integer 1 qualify.
Explicitly empty maps remain classless; malformed, absent or prototype-like
keys fail closed. Current catalog: 571 source skills, 5,700 flags,
112 source link equality candidates. Original roots and link counts remain.

Eight new regressions preserve current source counts and known cycles,
reject malformed truthy/falsy membership even on disconnected records,
and preserve empty map semantics. This is NOT a game-client execution
or eligibility proof, and does not change formulas, source JSON, Hero Book,
D1/Worker, accounts or saved builds. Both exact-head Node and Chromium,
plus independent read-only release acceptance, are release gates.
