# Exact chest reward-row navigation · 2026-11-30

## Confirmed source evidence
The current checked-in OS chest snapshot contains **45 chests and 592 total reward rows** (586 item rewards and six gold rows). In at least three chests, a single item has multiple distinct entries sharing the same item ID and absent Soul/refinement metadata:

- Chest **80106**, item **80107**: original group 1 has four reward rows with quantities **20 / 10 / 5 / 3** and distinct listed per-group percentages **5.88 / 11.76 / 23.53 / 58.82**.
- Chest **51060**, item **80100**: **15** distinct reward rows with quantities 35 through 105, not one merged outcome.
- Chest **52010**, item **80122**: **three** quantities, 1 / 2 / 3.

Merely filtering by item ID, Soul capacity or refinement cannot select one of these rows reliably. The read-only Encyclopedia index now carries **original one-based roll ordinal** and **original zero-based reward index**; these source positions are not affected by presentation sorting. Links from item acquisition use this pair to focus one exact row, while existing user controls and Reset filters allow broader inspection.

## Trust boundaries and checks
The position helper verifies the current source row identity, item ID, quantity, listed chance, Soul and plus values before applying a narrow selection. Missing/corrupt/stale positional metadata fails closed to the old broader view. All 586 item reward rows, the ambiguous examples, browser navigation and RU/EN rendering are covered by regressions. Sorting does not rewrite the editor indices, chances or item definitions. State remains a transient same-tab UI focus; URLs, equipment Souls, game formulas and production D1 remain unchanged.

This is evidence of **catalog reward variants**, not a verified final loot-roll probability algorithm and not proof of how any individual item instance was obtained. Open issue [#237](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/237) remains unresolved on item-instance origins.

## Level-up reward box exception

Level-up reward boxes intentionally have no filtering toolbar. For these source rows, navigating from the item card preserves every listed reward in its original compact layout and marks only the verified original item and source position as highlighted; it does **not** hide unrelated guaranteed rewards or add a new filter. Ordinary chests continue to filter the displayed list to the exact selected row.
