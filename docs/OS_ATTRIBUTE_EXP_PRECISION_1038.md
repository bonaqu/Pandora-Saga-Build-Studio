# Character attribute and experience preview safety · 0.1038.0

## Effective attribute stages

The exported calculator follows the existing Remaked-compatible helper
`max(1, basic + flat + floor(basic * percent / 100))`.
This patch does **not** change that order or its coefficients.

Each individual numeric input, `basic + flat`, `basic * percent`, the
floored percentage and the final total must stay within JavaScript's bounded
number range. A large product cannot be treated as trustworthy simply
because dividing by 100 or subtracting another bonus yields a small result.
Signed and fractional bonuses still use the same floor stage; an invalid
component yields `null`, never an invented character attribute.

## Separate earned-EXP sources

`EP_VOLUME_EXP` from current equipment remains an **informational** source
preview and is never added to attack/HP/MP. Excessively large finite
imported source values are excluded one-by-one; valid signed and
fractional entries, original source grade gates, and independently valid
neighbors remain visible. Real OS beginner cape ID 18073 remains +5%.

Seven focused tests cover normal floors, unsafe products and cancelling
sums, malformed input types, real source EXP, independent corrupt/valid EXP
channels, and cumulative grade gates. This is a source-integrity fix, not
a change to game-server arithmetic or a new proof of live gameplay.

No official source JSON, Worker, D1, account, saved-build or game-client
state is written. Both PR CI gates and independent read-only deployment
acceptance are required.
