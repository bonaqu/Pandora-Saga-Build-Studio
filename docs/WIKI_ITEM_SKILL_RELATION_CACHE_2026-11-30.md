# Source item ↔ skill relation cache freshness — 2026.11.30.1057

Related: [#476](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/476).

The Encyclopedia displays two source-only reverse indexes from `PandoraWikiData.itemSkillRelations`: item effect pages list skill actions using a material, and recipes link crafted outputs to actions that consume the result. The index is derived solely from `EP_CONSUME_ITEM` and `EP_ADDITION_ITEM` source vectors, not from assumptions about server effect execution or actual inventory.

The previous WeakMap cache keyed the skill catalog object identity only. In-place admin edits of source vectors, quantities, names or skill identities could keep stale item ↔ skill associations. The new `itemSkillRelationRevision` fingerprints relevant source item-effect vectors, owner skill ID and names. It rebuilds only when those fields change; unrelated skill effects do not change this index. The index rejects a mismatched numeric source key and skill record ID. The API returns independent copies of row arrays and quantities, preventing consumers from mutating shared cache state.

Current pinned source: 571 total skills, 35 with material/source-output effects, 43 relevant effects, 14 distinct item IDs and 43 distinct item-skill associations. Nine Node regression groups verify exact source, in-place changes of item ID and quantity, rename, delete/restore, add result, reject forged ID, returned-copy isolation and read-only Hero Book separation. No changes to game JSON, coefficients, production D1, Cloudflare Worker or saved builds. Protected PR Node/Chromium and independent deployed Pages and D1 read-only checks remain mandatory.
