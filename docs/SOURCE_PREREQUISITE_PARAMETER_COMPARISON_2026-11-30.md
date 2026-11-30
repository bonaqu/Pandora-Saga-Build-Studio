# Source-backed skill predecessor parameter comparison — 2026.11.30.1055

Issue: [#476](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/476).

The Encyclopedia already links preceding and succeeding skill IDs. This patch makes **actual differences** in three source fields visible alongside the existing predecessor link: `mana` (MP consumption), `cast` (cast preparation in seconds) and `cooldown` (cooldown in seconds). The left value is the explicitly referenced preceding skill; the right value is the current skill. Unchanged fields are suppressed.

Of 571 current skills, 28 have positive source predecessor IDs. Twenty-six link a pair that both claim `learnable:true`, and **10** have differences in one or more of the three resource/timing fields. The learnable-false children and unchanged values intentionally show no comparison. The source values are checked afresh from the provided catalog; malformed IDs, nonnumeric/negative values, levels beyond planner support, and dangling predecessor links fail closed.

A source predecessor ID does not prove that the older skill is replaced automatically, that a current character meets mastery requirements, or how the server schedules actual damage, on-hit effects, buffs, target immunity, stacking and rounding. The UI explicitly labels this as a catalog-value comparison, and the Hero Book, saved builds, D1 and formulas remain untouched.

Node regression: `tests/wiki-prerequisite-parameter-comparison-1055.test.mjs`. PR must pass the complete Node and Chromium requirements. After merge, verify the independently published Pages release, Worker and D1 read-only snapshots, and prune the temporary branch.
