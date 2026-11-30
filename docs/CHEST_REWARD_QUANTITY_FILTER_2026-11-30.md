# Quantity filters for source chest rewards · 2026-11-30

The pinned OS snapshot has **45 chests with 592 independent reward rows**.
In chest **80106** item 80107 has four independent source quantities
**×20, ×10, ×5, ×3**. Chest **51060** shows fifteen variants (35–105);
chest **52010** contains quantities 1, 2, 3, 10 and 20.
Previously these amounts were visible but could not be selected
independently using category, Soul or plus filters.

**0.1067.0** introduces a source quantity dropdown on ordinary chest pages
with meaningful distinct amounts. It works together with category,
equipment type, Soul count, refinement, and exact item/source-row focus;
a user selection unpins the positional match. The existing Reset action
restores the full list; RU/EN and re-render preserve selection.
Raw `n` is read directly from each source row: omitted/null is a
separate **Not listed** facet, explicit 1 is **×1**, and malformed
numbers are neither coerced nor offered as valid amounts.
Uniform-quantity chest 51036 does not gain a redundant filter.
The 28 multi-roll level-up boxes remain deliberately unfiltered.

No server loot algorithm, actual acquired amount, missing probability,
game-client damage or Soul creation mechanics are inferred. Game JSON,
Worker/D1, hero builds and probability values are not modified.
Eleven independent Node regressions inspect the full current source,
and real Chromium checks RU/EN and reset; required release acceptance
includes postmerge Pages and read-only Worker/D1 separately.
