# Racial passive fidelity in shared builds — 2026-12-06

Baseline: published release 0.1097.0,
[`26387504ca113f36c6f0fb2107cbbcd6961b4b1b`](https://github.com/bonaqu/Pandora-Saga-Build-Studio/commit/26387504ca113f36c6f0fb2107cbbcd6961b4b1b).

## Reproduced discrepancy

Older saved builds may represent a racial skill ID as an exact decimal string.
The existing [race ownership helper](../pandora-studio-navigation.js) deliberately
accepts that representation. Both the racial picker and the actual
`previewBaseStats` in [the application](../pandora-studio-app.js) use the current
race's published ownership list, so the selected passive still works when the
saved hero is opened locally or prepared for A/B comparison.

The shared-build receiver instead copied `racialPassiveId` only when the raw
value passed `Number.isSafeInteger`. It silently discarded an otherwise valid
string ID. The private library Worker retains this nested value verbatim, so
the mismatch can occur after an ordinary account save/load and publication of
a historical saved build; opening the original record does not normalize or
rewrite its stored payload.

Two examples execute the actual snapshot preparation, shared sanitizer and
`previewBaseStats`, with the real calculator, progression helpers and checked-in
class/race/skill tables. Both heroes are level 45 Warriors, have no equipment or
invested attributes, and otherwise use `fresh()` defaults.

| Saved hero | Stored `racialPassiveId` | Local result on 0.1097 | Shared recipient on 0.1097 | Corrected recipient |
| --- | --- | ---: | ---: | ---: |
| Enkidu / Дух энкиду | `"900050003"` | Critical-damage stat 110 | 100 | 110 |
| Rapin / Всплеск магии | `"900060002"` | MP-recovery-speed modifier 18 | 0 | 18 |

These are existing character-sheet effects. This comparison does not calculate
a hit against an enemy or establish a new server formula. HP/MP totals and the
formulas for those passive effects are unchanged.

The same input-shape problem affects all 18 current racial passive IDs: three
choices for each of the six races in
[`data/os/racialPassives.json`](../data/os/racialPassives.json). It does not
require a change to the catalog or to the stored sender record.

## Correction and boundary

The receiver now delegates racial identity to the existing
`PandoraGameNavigation.canonicalRacialPassiveId` with the received hero's race
and the current ownership catalog. This reuses the same rule as the actual
hero preview, including its exact decimal-string compatibility.

Only number and string inputs reach that helper. Arrays or objects must not
acquire a skill identity through JavaScript `String()` coercion. Unknown IDs,
another race's passive, malformed scalar values and a missing current race
ownership list produce no selected passive. No additional parser, new effect
coefficient, catalog mutation or implicit library write is introduced.

## Regression evidence

Four behavioral regressions were added to the existing
[`vitals-shared-build.test.mjs`](../tests/vitals-shared-build.test.mjs):

- All 18 choices, both integer and exact decimal-string representations,
  retain canonical identity and the complete calculated result through sharing.
- The Enkidu 110 and Rapin 18 examples use independent literal expectations.
- Foreign-race IDs and malformed values, including one-element arrays that
  would stringify to a valid ID, cannot activate a recipient effect.
- Missing race ownership data rejects both integer and string selections.

Every case also verifies that the sender input remains unchanged. The fixture
executes the real snapshot materializer, app preview, racial ownership helper,
skill progression and calculator rather than replacing their behavior with
mocks.

Before the implementation changed, the existing file had **12 passing and four
failing tests**. The failures were the expected dropped identity, lost numerical
effect, foreign-race acceptance and absent-ownership acceptance. After the
correction, the targeted shared/mastery/racial group passed **39/39**, with no
failures, skipped tests or TODOs:

```bash
node --test tests/vitals-shared-build.test.mjs \
  tests/build-mastery-state-fidelity-1096.test.mjs \
  tests/racial-passive-ownership.test.mjs \
  tests/current-os-racial-passives-results.test.mjs \
  tests/os-racial-resistances-fv-976.test.mjs \
  tests/os-nine-racial-combat-fv-977.test.mjs
```

The dependent share/origin/account tests exposed one obsolete source-text
assertion that demanded the former integer-only implementation. Its intended
coverage (accepting full-size OS skill IDs) is now exercised by the 18-choice
behavioral test, so the redundant regex test was removed. The combined affected
group then passed **79/79**. No production dependency was made optional to
accommodate a test fixture.

The release PR records the separate full Node/Chromium and post-publication
Pages/Worker/D1 read-only acceptance. A focused local pass does not by itself
prove publication. No production D1 writes are part of this correction.

## Browser reproduction and correction

The independent Chromium flow
[`browser-racial-share-fidelity-1098.mjs`](../tests/browser-racial-share-fidelity-1098.mjs)
loads two old records through authenticated fixture library GET, opens each
card, explicitly publishes its link, verifies the returned snapshot and opens
it in a separate account after confirmation. It checks actual Hero Book values
and the calculated sheet, preserves the receiver draft until confirmation,
reloads the received Rapin hero and switches to English. Both source records
stay byte-for-byte unchanged and neither account library receives a write.

The final scenario failed against the pinned 0.1097 application with
`null !== 900050003` at the receiver identity assertion. The same scenario
passed against the correction, retaining Enkidu critical damage 110% and
Rapin MP-recovery index 18. Requests to external services are intercepted; this
is a real browser regression with isolated accounts, not a production write.

## Separate confirmed follow-up: creation order

An independent execution of the actual Worker and library reconciliation found
that the Worker strips the top-level `createdAt` from a saved library record.
For A created at 100 and overwritten at 300, and B created at 200, cloud refresh
can replace A's known creation date and change creation order A/B to B/A. Hero
data is retained. The next bounded task is to preserve a valid creation date
in the Worker payload and retain a known local date when older cloud records
omit it. Unknown historical creation dates must not be invented. This requires
separate Worker acceptance/publication; it is not changed in 0.1098.
