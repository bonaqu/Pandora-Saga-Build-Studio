# Item reward socket variants in Wiki — 0.1061.0

Related: [#237](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/237).

Item acquisition cards now retain current source reward-instance metadata: `plus`, `soul` and the original `p` chance within its own chest roll; monster loot source cards show the original `slotAdd` field. Existing RU/EN owner-editable `wiki.chest.text.soulsPrefix`, `wiki.chest.text.chanceWithinPrefix` and `wiki.monster.text.slotsPrefix` are reused; numeric source values cannot be edited as captions. De-duplication preserves distinct per-item variants with the same chest or monster source ID and chance; `allDrops` now keys by `slotAdd` as well.

Source examples: chest 51016 -> iron leggings 13041 `plus:3,soul:2,p:100` with base `soulslot:1`; chests 51004/51012 -> belt 21001 `soul:1,p:100`; chest 51036 -> distinct belt entries `soul:1/2/3`, `p:0.45/0.46/0.35`, base `soulslot:0`. Monster 95050 has leggings `slotAdd:3`; others have belt `slotAdd:1`.

These source fields evidence item/loot variants, NOT proof the specific historical player's physical item came from a particular chest nor a universal game mechanics formula. No edits to game-source JSON, Cloudflare D1, equipment defaults, saved builds or combat equations. The release includes nine new source-backed Node regressions and full Chromium smoke extensions. Keep #237 open for actual acquisition/provenance semantics.
