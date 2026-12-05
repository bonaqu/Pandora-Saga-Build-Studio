# Hero Book numeric profile integrity — 2026-12-06

Baseline: published 0.1097.0,
[`26387504`](https://github.com/bonaqu/Pandora-Saga-Build-Studio/commit/26387504ca113f36c6f0fb2107cbbcd6961b4b1b).

## Reproduced user-visible discrepancy

The external priest and ally profiles have six numeric controls: Priest SPR,
Blessing, Hymn, allied SPR, allied Hymn and the Natural Recovery caster level.
Their change handlers call the existing strict `setAttributeBuff` validator.
Rejected fractional/out-of-range input returned before persistence and render,
leaving the rejected number visible while the saved state and calculated
effects still used the previous number. Native input constraints alone did
not restore a coherent displayed profile.

Example: with Priest SPR 134, entering 501, 134.5 or -1 and pressing Tab left
that text visible, but the saved SPR remained 134 and Holy Weapon aura remained
+10. A valid change to 200 correctly produced +14, but the full chapter render
detached the original input during native blur and focus fell to the document
body instead of the next field. A pointer click could likewise lose its target.

## Bounded correction

All six controls share `profileNumber`. It marks only the synchronous numeric
commit, calls the existing handler and restores the latest accepted default
when the callback rejects the edit. The application's validation, class
requirements and accepted clamping rules are unchanged.

During such a commit on the same Buffs chapter, the renderer uses the existing
`buffsPage` builder to obtain current values in detached DOM and patches only
the numeric fields, generated effect summaries and active count. Stable keys
must match before any patch; an unexpected structural change uses the ordinary
full render. Header, navigation, checkboxes, disclosures and number inputs stay
mounted, allowing the browser to finish Tab, Shift+Tab or pointer navigation.
There are no keyboard interception handlers, timeouts or deferred render queues.

Unchanged text/attributes are not assigned again. Fields receive accepted
values and actual bounds. Generated summary updates skip live/pending owner
text editors. Ordinary chapter changes and nonnumeric actions keep the existing
render path. Formula coefficients, saved keys and the catalog are unchanged.

## Behavioral acceptance

[`browser-book-profile-input-1098.mjs`](../tests/browser-book-profile-input-1098.mjs)
executes real input actions on a fixture DRAGOON with real skills and equipment:

- Rejected values restore the profile actually used by the calculator, without
  persisting or recalculating the rejected value.
- Consecutive valid/invalid edits retain the latest accepted value.
- Valid Tab/Shift+Tab keep the expected next/previous field and the same nodes.
- A single native pointer click commits the number and toggles the chosen buff.
- Existing source bounds clamp Natural Recovery level 99 to 55 and allied Hymn
  99 to 45; their displayed values and saved state agree.
- Holy aura changes from +10 to +14; Natural Recovery MP changes from +3 to +5.
- A separate ally effect follows changed recipient stats: Blessing 61 to 90
  through Encouragement changes the displayed War Cry bonus from 29 to 30.
- Entering the same accepted profile as `090` instead of `90` produces zero
  DOM MutationRecords inside the Hero Book.
- All six fields are checked in RU and EN, and accepted profiles survive reload.
- Unrelated race/class/level/stats/equipment/Soul/gem data remain unchanged.

The regression was RED on the old implementation (`501 !== 134`) and GREEN
after the correction. An independent root run of the same Chromium flow also
passed. All external traffic is blocked; this does not write production D1.

Full Node, full Chromium and postmerge publication checks are recorded in the
release PR and remain separate from this focused behavioral acceptance.
