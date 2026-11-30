# Exact source class-membership identity in unresolved skills · 0.1045.0

The read-only skill-coverage backlog previously filtered source
class-membership flags with JavaScript truthiness. This could promote a
forged `"1"`, `true`, array, or arbitrary truthy object into a real
class assignment. Conversely, a malformed falsy flag could silently
hide an assigned class. Even with correct mastery caps, neither is
valid source proof.

The report now requires a non-array object of uppercase symbolic
class keys, each mapped to the **exact numeric integer 1** observed in
the checked-in game snapshot. An unknown class ID, malformed key or
non-1 value fails closed instead of changing the theoretical
source-cap classification. An empty assignment remains an explicit
`no-source-class-assignment` source record, never a proven class
access gate.

The currently checked-in catalog contains **5,700 exact numeric 1**
class membership flags and 571 skill records; the change preserves
the existing read-only triage. Eight regression groups cover all
source flags, valid membership and absent class, truthy/falsy forged
flags, prototype/delimiter names, unknown class, malformed container
and determinism without source mutation.

No gameplay or character-creation class access changes, formula
coefficients, current source JSON, Worker, D1, account or saved-build
writes. A theoretical candidate is **not** an in-game accessibility
or combat formula proof. Full Node/Chromium exact-head CI and separate
read-only production acceptance remain mandatory.
