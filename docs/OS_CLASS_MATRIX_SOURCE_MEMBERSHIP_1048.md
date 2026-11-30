# Whole-source class membership integrity in skill matrix · 0.1048.0

The 28-class × Lv1–55 synthetic source-only matrix previously checked all
source skill IDs and EP/FV shapes, but could skip damaged class flags
when the affected skill never appeared in a preview. The late row
check also relied on truthiness rather than an exact numeric source flag.

Now **every source skill map is validated before preview**. Each map must
be an object (not an array), its keys must be canonical uppercase class
names present among the current 28 classes, and its values must be exactly
numeric `1`. Legitimate empty class maps remain valid. Missing or
malformed maps fail closed. Self-class row checks now require the exact
flag and the optional `recipient` marker must be boolean.

The checked-in catalog contains **571 skills / 5,700 exact assignments**,
unchanged. Nine new regression groups exercise real source immutability,
truthy/falsy forged flags, malformed class maps, unknown class names,
valid classless records, unused damaged records, recipient flags and
determinism.

The 28 × 55 matrix remains a **synthetic source-contract regression**,
not proof of live gameplay. No source JSON, combat formula, D1, Worker,
saved build or account state was changed. Full Node/Chromium PR CI and
separate read-only Pages/production checks are required for acceptance.

## Browser acceptance stabilization

The full Chromium run exposed a right-click synchronization problem when
switching RU → EN: the equipment context-menu smoke could issue a mouse
click while Playwright's auto-scroll/scroll events were still pending.
Because the application intentionally dismisses a menu when its anchor
moves, the smoke now scrolls the actual target into view and drains two
animation frames **before** its real mouse right-click. It does not
mock the context-menu event, bypass the test, weaken the wait timeout
or alter the production UI. Full browser acceptance is required again.
