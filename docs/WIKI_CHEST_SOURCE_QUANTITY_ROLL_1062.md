# Chest reward group and quantity evidence — 0.1062.0

Related: [#237](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/237).

The item Encyclopedia acquisition tokens display exact checked-in chest reward counts (only when >1), the source roll-group number (only for chests with multiple independent roll groups), and the already implemented per-reward Soul/grade/chance. Reuse existing RU/EN D1-editable `wiki.chest.text.groupRollPrefix` rather than adding an unregistered copy key. Exact item numbers, groups, quantities and odds remain read-only game-source data.

Concrete current source: chest 80106 has item 80107 (Крупица редкого кристалла) offered as four distinct `n` counts **20/10/5/3**, with corresponding source `p` **5.88/11.76/23.53/58.82** in its *single* roll. Chest 51004 has **five distinct rolls**; belt item 21001 is listed in **roll 2**, Soul 1, count 1. No multiply/add assumption between chances and no inferred server drop probability. Source `n` accepts exact safe integer 1..999999, an absent count defaults to 1, and corrupt explicit values remain unknown.

Ten Node regression groups and RU/EN Chromium acceptance extend the existing source-variant test. Game catalog JSON, Cloudflare D1, saved per-equipped-item Souls, attack/defense formulas, and Worker are unchanged. Production must pass full GitHub CI, Pages build and Worker/D1 read-only acceptance before declaring the release published.
