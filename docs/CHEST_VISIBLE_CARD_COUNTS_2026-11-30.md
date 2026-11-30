# 0.1079.0 · Source rows versus on-screen reward cards

## Observed, current published source
The source-snapshot chest 51036 has 140 reward rows in its independent roll. The source-gated collapsible socket model groups **35** item identities, hiding **58** of those cards in the compact presentation. This is 140 real source variants but only **82** currently rendered cards. All 45 chests and 592 total source reward rows remain unchanged.

## Correction
Keep the existing «Показано» / «Showing» count as the exact number of matched **source rows**. Display a second clearly labeled RU/EN read-only «Карточек на экране» / «Cards shown» count when collapsed cards differ. Never equate fewer cards with lost or normalized game rewards.

For a large chest with at least two expandable currently visible groups, add a reversible **Expand all groups / Collapse all groups** control, preserving individual group toggles, sorting, source row links, keyboard focus and the current search/facet filters. A filter that leaves fewer than two expandable groups hides the bulk control; it does not change hidden or source records.

## Data ownership and safety
Only presentation of the current D1-backed catalog changes. No game coefficients, odds, item IDs, base Soul capacities, hero refinement max, published D1 rows, owner overrides, builds or Worker routes are modified. A full Node suite and actual RU/EN Chromium verify the cardinality 82 ↔ 140, and independent postmerge Pages + Worker/D1 readonly acceptance is required.
