# Source predecessor chain inventory · 0.1047.0

A separate read-only report, `npm run skills:prereq-audit`, now
enumerates the skill `prereq` field rather than confusing it with
EP_SKILL_EXEC or Soul on-hit triggers. Current checked-in sources:
**571 skill identities; 28 positive prerequisite references (all 28
resolve to 24 existing parent IDs), 2 explicit zero placeholders, 541
null parents, zero detected cycles or unresolved references**.

Every row's source ID and full EP/FV vectors pass the canonical skill
source validator first. Malformed strings, fractions, negatives and unsafe
numeric references abort; an otherwise valid missing positive ID is
explicitly `unresolved-source-id`, not silently inferred as a typo.
Cycle detection inspects all records without changing them.

A predecessor ID is **source-identity evidence only**. It does NOT prove
live learning requirements, class availability, execution, hit chance,
cooldown or final damage. The report performs no network, D1 write,
Worker update or in-client action. Eight tests cover real source totals,
known pairs, zero/null distinction, unresolved links, malformed inputs,
cycles, invalid unrelated EP vectors and source immutability. Full
Node/Chromium on final PR HEAD and read-only production acceptance remain
required.
