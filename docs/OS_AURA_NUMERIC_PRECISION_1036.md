# Source-only aura and fire refinement numeric safety — 0.1036.0

> **Update 0.1099:** the independent aura percentage now uses the current published `trunc`; all intermediate numeric guards remain. The `ceil` wording and ice=16 example below describe the historical release. [Current audit](OS_AURA_PERCENT_ROUNDING_AUDIT_2026-12-06.md).

This release hardens two existing read-only Remaked/OS-inspired previews,
without changing any original live-game coefficient or asserting hidden
damage, hit, mitigation, proc, or stacking behavior.

## Aura multiplication and addition

The aura model computes `ceil(base * equipmentPercent / 100)` for each
source-present element and then adds its independently modeled flat bonus.
The code now verifies the whole integer **numerator** before division and
the `base + flat` intermediate before adding the percentage. An apparently
safe final number can conceal earlier floating-point precision loss.

A damaged element is omitted without suppressing valid neighbor elements.
The normal fire=10, ice=11, flat=2, rate=20 source model remains 14 and 16.
Synthetic counterexamples at `2**52` and `Number.MAX_SAFE_INTEGER` test
inexact multiplication and signed cancellation, respectively.

## Conditional fire refinement

The source-only rate for item ID 1862 with a selected fire gem remains
the original +1/+2/+3/+4 at enhancement +7/+8/+9/+10. Arbitrarily large
finite future/corrupt Forth magnitudes are not displayed as trustworthy.
Finite bounded fractional source values remain possible; the rate is
still labeled `verified:false`, not promoted to confirmed final fire
magic damage.

These checks do not read/write Cloudflare D1, item catalog source JSON,
stored builds, account state or Worker settings. Full PR Node/Chromium
and separate read-only production acceptance are required.

## Source-derived equipment and weapon attack range

`EP_RACE_RANGE` and `EP_BOW_RANGE` remain independent source effect
channels; corresponding `*_CARRY` values are not double-added. Every
finite source amount must be within the bounded numeric range before
accumulation. Each intermediate amount, the composed equipment modifier,
and the visible weapon-relative range are checked independently.
Invalid values are skipped without deleting unrelated good entries;
an unsafe final derived range becomes `null` rather than a fictitious
exact number. Signed and quarter-step range values remain supported.

These are planner-only source additions, not proof of actual server attack
reach, projectile paths or skill-specific cast distance.
