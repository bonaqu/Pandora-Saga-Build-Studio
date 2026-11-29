# Source-only Soul audit integrity — 0.1040.0

This release changes only the deterministic development-time census of
`data/os/souls.json`, not equipment slot eligibility, capacity, upgrade
rules, game formulas or any saved hero. Source IDs must use the exact
canonical decimal key: `1` is distinct from invalid alternate textual
representations such as `01`, `1.0` or `1e0`. This prevents two
different keys from silently counting the same numeric Soul identity.

For `a`, `b`, `min` and `max`, all finite inputs must fit the
bounded JavaScript numeric range; formerly huge finite magnitudes could
pass the census. Signed, negative and fractional source parameters remain
unchanged and are **not** turned into proven effects or damage rates.

Effects retain explicit `null` direction, or an uppercase symbolic name
with digits and underscores (future-compatible). Empty, malformed,
prototype-named and delimiter-injection strings are rejected. Frequency
histograms use a prototype-free map so keys cannot inherit or shadow
properties. Unknown symbols stay `source-parameters-only` and are never
promoted to gameplay proof.

Eight regression groups test the whole current original Soul catalog,
canonical IDs, four extreme numeric fields, signed fractional inputs,
malformed/future directions, prototype safety and strict immutability.

This is a read-only audit that performs no D1 SQL/write and changes no
Worker, source JSON, Hero Book, saved builds or account data. Node/Chromium
on exact PR HEAD and independent read-only production acceptance remain
required for publication.

## Conservative Soul-to-skill equality report

`npm run souls:link-audit` now inventories the six current
`EP_ONHIT_SKILL_EXEC` source rows in Souls, checking the numeric
`a` field for exact equality to an existing canonical skill ID. Each
matching row is an *ID-equality candidate*, not a proven execution
edge. The raw `b`, `min` and `max` parameters are preserved as
uninterpreted source numbers: neither a proc chance, damage amount nor
a target-hit sequence is invented. A missing, fractional or otherwise
unmatched `a` remains explicitly unresolved.

The complete current catalog has six matches from six Souls to six
existing skill IDs. Six independent regressions test exact current
values, unknown targets, fractions, untouched raw `b`, structural
fail-closed validation of both catalogs and deterministic read-only
behavior. No Cloudflare D1 operations occur.
