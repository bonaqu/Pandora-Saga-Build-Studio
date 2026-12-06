# Numeric edit and step workflow — 2026-12-06

Baseline: 0.1101.0,
[`bb7a64ed`](https://github.com/bonaqu/Pandora-Saga-Build-Studio/commit/bb7a64edc3368a1341fa0c8e85b64b55bff7ccc5).

## Reproduced defects

An isolated Chromium session used an Elf Archer at level 45, 50 additional
Archery points, 26 additional Alchemy points and manual mastery 55/30.
The Alchemy branch and Origin attributes were open. No account or production
data was used; every nonlocal request was aborted.

| Native action | Baseline result | Accepted result |
| --- | --- | --- |
| Change Alchemy investment 26 to 20, then Tab or Shift+Tab | The field is detached; focus falls to `BODY` | The same input remains mounted; native focus reaches its next/previous button |
| Change Alchemy mastery 30 to 20, then Tab or Shift+Tab | The field is detached; focus falls to `BODY` | The same input remains mounted and native navigation completes |
| Type 20 investment and click the Assassin branch once | The edit saves, but the click is lost and Alchemy remains expanded | The edit saves and the clicked branch opens |
| Type 20 investment and click its own + | 27, calculated from the previous 26 | 21, calculated after accepting 20 |
| Type absolute VIT 20 and click its own + | 4, calculated from the previous race/class base 3 | 21; stored investment is 18 above base 3 |
| Enter equivalent investment `026`, then Tab | The value is canonicalized, but its field is still detached | Canonical value 26, stable field and native focus |

The first failure is synchronous full Growth rendering from its numeric
`change` handler. It removes the browser's pending focus/click target before
the native action finishes. The second failure occurs because a step is
applied on `pointerdown`, before native `change`/blur accepts the typed number.
Refreshing the field from the old state then discards the pending text.

## Bounded correction

[`PandoraNumericField`](../pandora-studio-numeric-field.js) owns a WeakMap of
explicitly registered game numeric commit callbacks. Origin, the existing
detailed attribute editor and the two Growth number fields register their
existing validated handlers. Registration itself does not install listeners.
Unregistered, disconnected, inactive, disabled and read-only controls cannot
be committed through this helper. Credentials, search and owner text editors
are outside this registry.

The existing Origin and Growth hold handlers commit that active registered
number before checking the clicked button's current availability and applying
the step. The step reads the newly accepted state and budget. A previously
disabled Origin button can therefore become usable after the typed value
is accepted. No global click interception, synthetic blur/change, delayed
focus restoration or new timers are introduced. Existing hold timing is
unchanged.

Ordinary Growth numeric and stepper commits keep the current Growth tree.
They update live branch/group numbers, both bars, range values, accepted
number bounds, milestone readiness and existing skill-list readiness nodes.
Authored captions and open disclosures remain mounted. A readiness update
does not hide an active owner caption editor. The existing final refresh of
derived character values and the open Hero Book remains in place.

The full rendering path remains available for a real structural transition:
refunding the last legacy point on a branch whose current class cap is zero
changes its controls into the disabled branch explanation. Native range
completion keeps its established rendering/focus behavior.

Unchanged accepted attribute and mastery values no longer rewrite the main
draft on the native blur following an explicit pending commit. An intentional
selected-branch change still persists, even when its point allocation is
unchanged.

## Cross-panel integration correction

Independent review of the initial local feature commit `7c613cf` found a
remaining native-action failure: accepting pending Alchemy investment 20 and
clicking Origin VIT + once saved investment 20/mastery 24 but left VIT at 3.
The clicked Origin button was detached and focus fell to `BODY`. Pending
manual mastery produced the same failure. A Warrior's final refund from a
forbidden legacy Alchemy allocation also removed the clicked Origin button.
The new case in the existing browser entrypoint was RED with actual 3 versus
expected 4.

`finishPathEdit` now asks the currently mounted Origin view to refresh in
place. The callback validates its original root, summary and list identities,
race, class, level, language, owner mode and allocation schema before reuse.
A real structural change falls back to the existing renderer. Origin's
validity is independent of Growth's: the final forbidden-branch refund can
replace Growth without replacing an unchanged Origin view.

The retained view recalculates the current effective attribute bonuses and
budget through the existing models. Summary captions keep their nodes while
separate numeric spans are updated through the shared owner DOM helpers.
Owner caption editors and an active numeric draft survive external refresh.
Explicitly accepting the field still normalizes its value through the
existing validation rules; preserving a draft does not bypass that commit.

The last forbidden point exposed a second browser edge: removing the focused
Growth field during its pending commit triggered native `change` inside the
same `replaceChildren` operation. A local synchronous `try`/`finally` guard
prevents that one callback from re-entering itself. It installs no global
event suppression and adds no timers. The browser test checks zero page
errors, exactly one refund write followed by exactly one Origin step, and
successful subsequent ordinary numeric commits.

Both languages now cover pending investment/mastery to Origin step and field
clicks, reverse Origin-to-Growth steps, retained Origin identity and native
Tab. An independent nine-case Chromium matrix also confirmed these actions,
the last forbidden refund, and the real Cleric Prayer bonus: changing green
Prayer mastery from 10 to 0 changed effective SPI from 10 to 9 while the
same mounted base input remained 8. This verifies continued recalculation
through the current model, not server validation of a new formula.

## Open Hero Book and native actions

The continuation was integrated on accepted 0.1103,
[`d9613045`](https://github.com/bonaqu/Pandora-Saga-Build-Studio/commit/d9613045cdfdce7c4ba28690a69d1ccc32798aab).
Independent Chromium A/B checks confirmed that native numeric blur could also
remove the next target inside an open Book. It affected Buffs checkboxes,
chapter tabs, the four Summary disclosures, Mounted in Attack, and the potion
recovery toggle. Both the accepted number and the lost action were observed;
there was no JavaScript exception to make this failure obvious.

The independent Summary/Mounted matrix used the same saved target handle
and one physical `mouse.click` at coordinates checked by `elementFromPoint`.
For both Path and Origin on 0.1103, the old target received pointerdown and
mousedown, then became disconnected before mouseup/click. Path investment
26 → 20 and Origin VIT 3 → 20 saved correctly, but the section remained open
and Mounted remained false. A locator retry was not allowed to conceal the
lost first click.

The Book now has an explicit `liveRefresh` mode. It is requested only by
external attribute, investment and mastery edits. It defaults to false in
the common vitals/Book entrypoints. The existing six profile-number commits
retain their separate `numericBuffCommit` path; ordinary Book settings,
page changes, equipment changes and full rendering retain normal rendering.

Before reuse, the renderer checks the mounted panel/header/tabs, page,
language, owner mode, hero class/level and weapon/shield context, source-table
identities, editorial defaults snapshot and actual `guideedit.book.*` copy
values. Changing an override on the same object is detected. A WeakMap owns
these per-target snapshots and does not retain detached Books globally.

- Buffs controls remain mounted while their checked/disabled states,
  selected-count, source requirement reasons, ranges and numeric summaries
  update. A selected skill becoming unavailable keeps its saved selection;
  the applied effect and visible enabled state use the current calculation.
- Guest skill rows keep native labels. Owner skill rows keep the source-name
  label linked to its checkbox, with editable requirement words outside that
  label. Source names and threshold numbers never become authorial D1 text.
- Summary keeps its four native details/summary ancestors and compatible
  result tiles. Current values and their confidence/ARIA metadata update
  from the fresh calculation. Disclosure state and pending captions survive.
- Attack keeps the Mounted control row and refreshes the riding percentage.
  Recovery keeps the potion checkbox, its section and summary. Other derived
  content is rendered from the current state. Retained native targets are
  not removed and reinserted during the event sequence.

Every nested replacement plan is validated before either the live or fresh
DOM is changed. Thus a late structural mismatch can still fall back to a
complete fresh page. The result-tile identity is a private semantic WeakMap
key, independent of editable text and historical ordinal D1 keys. A pending
Accuracy caption cannot receive the value of an inserted Enchantment row.
If its own conditional result disappears, only the pending editor's tile is
temporarily retained with an unknown `—` value, then removed after the editor
ends. Synthetic shape/draft checks exercise these new-helper boundaries;
they do not assert that a real numeric input changes an external buff profile.

### Regression caught before publication

The first unpublished Book patch enabled `liveRefresh` for every vitals
update. Independent review reproduced two new regressions against 0.1103:
Honor 0 → 1 left the old no-title hint, and guild levels 1 → 2 → 6 left the
initial one-row passive list instead of the current 1 → 3 → 7 rows. The
explicit numeric-only call path above corrected the cause. The existing
browser entrypoint now checks both RU/EN Honor text and each guild passive
key/value after these changes. Neither regression was published.

### Integrated behavioral checks

The existing live-Book Chromium entrypoint checks native Path/Origin → Book
actions in RU and EN, including all four Summary disclosures, Mounted and
potion recovery. It also checks the actual numeric effect boundaries:

- Concentration: Slash mastery 26 → 25 → 26 removes then restores its
  supported accuracy bonus 100 → 0 → 100. The saved skill selection stays
  true, while the visible checkbox/reason and configured count remain current.
- The next-magic preview: Element mastery 4 → 3 → 4 updates 21 → 20 → 21%
  in both the current model output and the displayed skill summary.

These are regressions of existing calculations, not newly inferred server
formulas or final skill damage. Existing DEX/critical and combined Tactics
checks also confirm that retained DOM does not freeze computed results.

The existing profile-input browser entrypoint additionally retains the real
F2/double-click owner caption editor across an external numeric refresh,
then accepts a profile correction with the same pending draft. Independent
component review covers editors on the node itself, inside it, and in the
adjacent inline host, as well as override/language/owner changes and current
callbacks. The YaBrowser user-agent guard was exercised with native typing
in Chromium; this is not a test of a separate Yandex Browser installation.

## Existing validation and storage semantics

No formula, source cap, budget table or saved-state schema changes.

- Growth retains strict integer validation. Fractional and negative inputs
  restore the last accepted number. Potential remains bounded by the current
  source cap and remaining skill budget; excessive manual mastery is rejected.
- Origin retains `resolveAbsolute`: truncate a finite fractional entry, clamp
  to the race/class minimum, maximum and affordable allocation. Its saved
  values remain investment above the race/class base.
- The tested Archer Alchemy cap is 50 with four starting points, allowing at
  most 46 additional points. The existing source and model determine these
  values; the UI adds no new arithmetic.
- Locale changes, class changes and navigation continue to use their existing
  rendering paths. The six external-profile fields fixed in 0.1098 are not
  changed by this package.

Sources: [attribute model](../pandora-studio-attribute-progression.js),
[skill model](../pandora-studio-skill-progression.js),
[class records](../data/os/classes.json), [starting values](../data/os/tables.json).

## Behavioral evidence

The regression was RED on the baseline: the native Tab assertion failed
because focus did not reach the next step button. The registry tests were
also RED before implementation because `registerCommit` did not exist.

The existing
[`browser-hero-book-live-recalc.mjs`](../tests/browser-hero-book-live-recalc.mjs)
entrypoint now exercises the following additional workflow in both RU and EN:

- Tab/Shift+Tab on both Growth numbers, stable node identity and a single
  click to another branch after accepting a number.
- Equivalent numeric text, rejected fractional/past-limit input and source
  cap clamping.
- Pending input followed by its own +/− in investment, mastery and Origin.
- Exact main-draft write sequences: investment/mastery 20 → + produces
  `[20, 21]`; Origin absolute 20 → + stores `[17, 18]` above its base of 3.
  Subsequent native blur and pointerup do not duplicate either write.
- Pointer steps on Origin buttons disabled by the previously accepted
  base/budget, with the budget rechecked after accepting the pending number.
- Real native range arrow keys and pointer drag; pointer hold/release on both
  Growth and Origin, with no continued repetition after release.
- Reload retaining accepted investment, mastery, attributes and locale,
  while unrelated race/class/level/equipment/Soul/gem values stay unchanged.
- No browser page errors; existing live Hero Book recalculation checks pass.

The EN phase waits for the real loading overlay to finish releasing native
`inert`. Merely observing `html.lang="en"` is too early during the existing
close animation; the test does not bypass the gate.

Thematic Node checks also execute the actual allocation/final-refresh
handlers and existing hold helper. They cover no-op persistence, a zero-cap
legacy refund, current-budget ordering, unregistered owner text, stable
readiness nodes, open details and an owner caption draft. Origin tests also
exercise actual mounted refresh, changing effective bonuses, active numeric
and authored drafts, explicit own normalization and structural fallback.

Initial cross-panel checkpoint: **138 passed, 0 failed** with:

```sh
node --test tests/hero-path*.test.mjs \
  tests/hero-noop-persistence.test.mjs tests/hero-skill-snapshot.test.mjs \
  tests/origin-absolute-ui.test.mjs tests/origin-copy-editor.test.mjs \
  tests/attribute-progression.test.mjs \
  tests/mastery-attribute-separation.test.mjs \
  tests/0-391-numeric-autofill-and-copy.test.mjs \
  tests/origin-explicit-selection-repeat.test.mjs \
  tests/compact-workbench.test.mjs tests/hero-book-live-calculation.test.mjs \
  tests/0-390-branch-mastery-game-contract.test.mjs
```

The existing browser entrypoint passed on pinned Playwright 1.55.1,
Chromium 140.0.7339.186.

## Final local integration — 0.1104

- Full Node on the integrated runtime: **4,518 passed, 0 failed, 0 skipped,
  0 TODO**. The first full run exposed six obsolete source-structure contracts
  and the compact ROADMAP limit; the contracts now require the actual native
  source-name label and stable reason host, and the ROADMAP was shortened.
- Existing `hero-book-live-recalc` and `book-profile-input-1098` Chromium
  entrypoints passed. The former includes **12 additional RU/EN shape cases**;
  the latter also checks the actual owner caption across an external refresh.
- Independent original-handle native-click replay passed for Path/Origin →
  Summary/Mounted, preserving pointerdown → mousedown → mouseup → click.
  Ordinary subsequent Mounted on/off actions still save correctly.
- Independent replay of the late structural case retains **17/17 Attack
  rows**, with the same values/confidence/title/ARIA as a complete render.
  Pending Accuracy retains its editor and the correct **90**, not an inserted
  effect's **15%**. These two fixtures are deliberately synthetic edge cases.
- Release consistency: **67 asset keys**; dependency graph and diff checks
  pass. Icon audit: **1,199 present / 1,474 expected**, remaining **275** have
  confirmed source HTTP 404; no corrupt/unverified originals. Source-only
  localization gaps remain **57 missing EN records / 1 suspicious name**.
- Fresh read-only source audit at **2026-12-06 06:02:31 UTC**: **17 available,
  15 matching**; the two existing differences are metadata warnings and five
  local item `unobtainable` flags. Classes, skills and tables match. Metadata
  double-read and all 12 declared collection counts are consistent.

Full mandatory GitHub PR Node/Chromium and postmerge publication verification
remain separate release gates. This local audit makes no production
publication, production D1-write or measured performance claim.

## CI investigation: existing Honor editorial scenario

The first PR Chromium run
([47616401161](https://github.com/bonaqu/Pandora-Saga-Build-Studio/actions/runs/47616401161))
failed only in the existing `ui-content-inline` scenario: the PvP navigation
caption did not expose a contenteditable after its native double-click.
All new numeric and Book cases passed in that run. Node passed all 4,518
tests, but the failed browser gate still blocked the release.

An independent source comparison found the Honor renderer, its CSS, this
test and the relevant owner action/editor/save handlers identical to accepted
0.1103. The complete isolated editorial scenario then passed. Native event
traces in RU and EN showed both clicks and `dblclick`, the same connected
caption, no pending previous action, and a mounted editor after the gesture.
This did not establish the cause of the one CI failure; no runtime change
is justified by that evidence alone.

The investigation did establish a weaker test-readiness condition immediately
before the failed gesture: checking the new caption's `textContent` can
accept the submitted draft while its editor and save are still active.
Those two waits now use the existing stronger `expectHonorCaption` helper:
the expected text, no contenteditable, and no saving/busy ancestor. The
fixture deliberately delays both preceding save responses using its existing
mock delay. The native PvP gesture is still attempted once, without retry,
forced click, synthetic dispatch or a longer timeout. If it fails again,
the test reports event order, caption identity, pending/save state and scroll
position instead of only a generic `fill` timeout. The full required CI must
pass on the updated PR head before merge.
