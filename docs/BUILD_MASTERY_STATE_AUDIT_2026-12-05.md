# Saved mastery fidelity audit — 2026-12-05

Scope: restore and share the same saved hero without changing the meaning of
invested skill points or trained mastery. Baseline: release 0.1095.0,
`c8544886cd9055d74557b2ddc75a81250b8f4124`.

## Confirmed defects

The probe executes the actual `fresh`, initial draft restoration,
`restoreScopedDraft`, `prepareSavedBuildSnapshot`, `sanitizeSharedState`, and
`previewBaseStats` functions from [the application](../pandora-studio-app.js).
It loads the actual [skill progression model](../pandora-studio-skill-progression.js),
[calculator](../pandora-os-character-calculator.js), and checked-in OS class,
skill, and starting-stat tables. These are deterministic application results;
this audit does not establish additional live-server formula parity.

Both examples use Human (`race:0`), Cleric (`job:16`), level 45, no equipment,
no invested attributes, and manual mastery (`masteryAuto:false`). Disabling the
external priest (`attributeBuffs:{priestEnabled:false}`) gives the same values.

### Untagged historical manual mastery

Saved input:

```json
{
  "race": 0,
  "job": 16,
  "level": 45,
  "masteryAuto": false,
  "points": {"benevolence": 40},
  "mastery": {"benevolence": 5}
}
```

Pre-0.390 explicit manual fields represent **additional** green above the class
starting allocation. Format 2 represents absolute green. The existing
[migration regression](../tests/0-390-branch-mastery-game-contract.test.mjs)
and [hero contract](REUSABLE_HERO_EQUIPMENT_UX_CONTRACT.md) document this distinction.
An absent manual field still means zero trained mastery.

| Application path on 0.1095 | Trained benevolence | SPI | MP |
| --- | ---: | ---: | ---: |
| Raw existing model, scoped restore, shared receiver | 10 | 8 | 825 |
| Initial local restore, saved-build open, A/B preparation | 5 | 7 | 815 |

The latter paths inherited `masteryFormat:2` from the default for a **new** hero.
They therefore reinterpreted an old save. All restoration paths now use
`savedMasteryFormat`, matching the existing `storedManual` interpretation:
only the numeric tag `2` means absolute green; other historical tags mean
format 1. The affected example changes from 815 to 825 MP. New heroes still
start with format 2, and explicitly tagged format 2 heroes keep their results.

### Legacy decimal skill fields lost by a shared link

Second input: format 2, `points.benevolence:"40"`,
`mastery.benevolence:"25"`, otherwise the same hero.

| Stage | Invested points | Trained benevolence | SPI | MP |
| --- | ---: | ---: | ---: | ---: |
| Local restoration and existing calculation | 40 | 25 | 9 | 835 |
| Shared receiver on 0.1095 | 0 | 0 | 7 | 815 |
| Shared receiver after the correction | 40 | 25 | 9 | 835 |

The progression model already accepted safe integral decimal strings. The
shared receiver copied only raw JavaScript integers. Its new `savedValue`
call uses the same decoder as the progression model, preserving existing
support for whitespace, leading zeroes, `+40`, and `40.0`, as well as explicit
zero. The distinction between an explicit legacy zero and a missing manual
field is preserved. The previous share limits (0–1000 for copied values,
mastery capped at 90) and the existing class caps remain in place.

Malformed fields retain the previous non-copying behavior. This change does
not expand the accepted grammar to booleans, arrays, objects, fractions,
exponents, hexadecimal, negatives, or unsafe integers. It does not alter
`masteryAuto` handling or any combat coefficients.

## Cloud and preservation checks

[Worker storage and sharing](../worker/index.js) validate the character identity
and retain nested point/mastery fields verbatim. Consequently these legacy
representations can survive a private cloud roundtrip and reach the receiver.
The added [Worker regression](../tests/d1-build-lifecycle.test.mjs) exercises
the actual handler with an in-memory database, including a different account
that must see neither saved record. No production D1 operation is involved.

[The lifecycle regression](../tests/build-mastery-state-fidelity-1096.test.mjs)
compares complete calculator results across the four restoration paths,
all 28 classes, the historical format interpretations, current format 2,
manual/automatic mastery, legacy zero, and refundable over-budget allocations.
It asserts that the original saved JSON, owner recovery cache, and the other
account's primary draft remain unchanged. Existing storage-quota and corrupt
container regressions continue to exercise the same restoration functions.

The two numerical defects were reproduced before changing the implementation.
The focused lifecycle, skill, share, and restoration test group passed after
the change; browser coverage and release-wide verification are tracked by the
containing release rather than claimed by this audit.
