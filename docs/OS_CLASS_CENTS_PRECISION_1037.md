# Exact class HP/MP integer-cent source arithmetic — 0.1037.0

This release protects the existing current-client base HP/MP calculation:
`floor((baseCents + level * levelCents + attribute * attributeCents)/100)`.
The existing integer-cent conversion, term order and final floor are retained.

A corrupted source coefficient can produce multiplication outside JavaScript's
safe integer range; subsequent subtraction can conceal that loss and fabricate
plausible HP/MP. The calculator now validates each converted coefficient,
each product, and both cumulative sums **before** division or rounding. Every
valid current source coefficient and the known game-client fixtures still yield
identical values. Bounded signed cent coefficients and half-unit attributes
remain supported in the exported source-only helper.

The tests cover all 28 current classes at levels 1–55 for both HP and MP,
the existing 149/44 and 3145/1279 actual-game fixtures, unsafe product
cancellation, unsafe intermediate signed sums, a malformed coefficient even
when its attribute is zero, fractional/signed stages, and malformed inputs.

This does not change current coefficients or claim new server formulas. No D1,
Worker, account, published source game JSON, or stored-build mutation occurs.
As usual, release requires exact-PR-HEAD Node and Chromium, followed by
independent read-only production acceptance.
