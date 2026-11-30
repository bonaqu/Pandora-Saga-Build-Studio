# Wiki skill ↔ item source validation — 0.1059.0

Related: [#476](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/476).

A source item link is admitted only when a skill record has a matching canonical ID and its individual `EP_CONSUME_ITEM` / `EP_ADDITION_ITEM` vector has precisely the published fields `dir`, `ep`, `fv1`, `fv2`. Consumption may name CASTER or TARGET; output must be TARGET. Both 4-position arrays must have zero values in positions 0–2, a positive safe integer item ID in `fv1[3]`, and a positive safe integer count in `fv2[3]`.

This fixes the unsafe case where an in-place owner change to effect direction or one of the first three FV positions did not invalidate the cached relation, and where a damaged source vector still produced a phantom Wiki item/material link. A bad effect is excluded independently; the other valid ingredients or outputs remain indexed. Quantity aggregation rejects unsafe integer overflow. Cache revision includes the whole EP vector and exact effect keys, not just last positions.

Checked-in snapshot: 571 skill records, 43 canonical source material/output effects, 14 distinct item IDs. Strict tests exercise in-place mutation, all six reserved FV slots, direction, invalid IDs/counts, unexpected fields, restoration, isolation and read-only safety. This is source association, not proof of actual inventory consumption, crafting success or server-trigger timing. No OS JSON, Cloudflare D1, Worker, saved builds or combat values are changed.
