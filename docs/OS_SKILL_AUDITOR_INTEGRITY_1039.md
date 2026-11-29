# Consistent source-only skill audits — 0.1039.0

The full cross-module skill formula coverage report now validates its entire
source catalog using the same canonical EP/FV and ID checks that protect the
effect-family and skill-execution graph reports. This does **not** make new
skills calculable: it prevents malformed inputs from being silently counted
as credible source coverage when an independent calculator happens to
ignore those rows. The current 571 skill identities, 1,076 effects and 283 EP
names are rechecked against the formula census.

Effect directions are allowed to be explicit null/UNSPECIFIED or a
future-compatible uppercase symbolic name (e.g. `UNKNOWN_RUNE_TARGET`),
but empty, prototype-named, lowercase and delimiter-injection values are
rejected before contributing to shape signatures. Direction histograms
use prototype-free dictionaries. Unknown valid names remain source-shape
only and never grant numeric gameplay confidence.

Eight regressions preserve legitimate signed/fractional future vectors,
canonical unknown family reporting, current source totals and immutability,
while proving failure on malformed FV arrays, unsafe magnitudes, malformed
EP labels and dangerous direction keys. Existing source-only access,
runtime applicability, hit count, proc, damage and tick interpretations
remain unproven.

No gameplay rate or algorithm changes, source JSON changes, D1/Worker
writes or edits to saved builds/accounts. Exact Node and Chromium on
the final PR commit and an independent read-only production check required.
