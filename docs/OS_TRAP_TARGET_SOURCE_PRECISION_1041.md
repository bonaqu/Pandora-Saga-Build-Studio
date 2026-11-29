# Target-source bounds in optional trap audit — 0.1041.0

This development-only read-only script inspects a single pinned trap
skill chain and a pinned Ogre source record. Its result has always set
`finalDamage: null`: the source vector and the target's resistance alone
cannot establish hit/mitigation/proc or rounding order.

The inspector already required source HP, level, physical/magic defense
and warding to be nonnegative safe integers. However, the two distinct
`resists.fire` and `resists.magic` inputs only required finite numbers:
a malformed imported finite 1e308 could be presented as a meaningful
source percentage. Both now require bounded numeric magnitudes while
preserving signed and fractional legitimate source values. All six
new regression groups include source-original target, both unsafe source
channels, legitimate signed fractions, type coercion rejection, already
checked numeric fields, and source immutability.

This does not calculate monster damage, does not create targeting in the
Hero Book, and neither changes nor validates game-client final hit results.
No original JSON catalog, Worker, D1, account or stored build is changed.
Full exact-head Node/Chromium PR checks and independent read-only release
acceptance remain mandatory.
