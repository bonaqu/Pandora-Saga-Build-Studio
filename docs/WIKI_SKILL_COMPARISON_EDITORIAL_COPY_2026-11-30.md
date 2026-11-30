# Editable RU/EN labels for source-only skill comparisons — 2026.11.30.1058

The Encyclopedia gained predecessor and successor source-parameter comparisons in 0.1055–0.1056. Their original static bilingual headings, explanations and three parameter labels are now editor-linked via eight fixed `book.wiki-ui.skill-compare-*` keys. These use the existing `PandoraHonorGuide.field` fallback and `ownerCopyLabel` inline editor: owner double-click/F2 edits the visible RU or EN text and persists through the existing guarded `guideedit.book.*` endpoint when the owner explicitly saves. There are no migrations or D1 writes during this release.

Only fixed captions are editable. A preceding or following skill's name/ID is generated from the live catalog and inserted as a plain DOM text/link; dynamic numeric MP, cast and cooldown values remain immutable through this caption editor. The game skill data, model coefficients, Hero Book and saved builds are untouched.

Eight Node groups verify keys, owner vs guest permission, shared field labels, dynamic data isolation, the existing worker key allowlist, Guide fallback, and Book separation. The full Node and Chromium gates on the final PR HEAD, postmerge Pages and read-only D1 acceptance are mandatory.
