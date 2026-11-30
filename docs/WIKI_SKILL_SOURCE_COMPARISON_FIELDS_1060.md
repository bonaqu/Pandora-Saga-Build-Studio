# Source-backed skill variant comparison — 0.1060.0

Related: [#476](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/476).

A source prerequisite pair now uses the SAME class-ID overlap rule for both directions of Wiki navigation. A child and its explicit parent must be learned-class records with at least one identical `classes[job]===1` source flag. This prevents a false numeric comparison when an owner changes classes without altering the prerequisite ID.

Compare source-level `charLevel` only for valid integer fields 0..55. Compare mastery threshold `reqLevel` only when both sides' single source `reqs` EXACTLY match their own `reqLevel`, name the same branch and the threshold differs. Compare `range` only when both skill records explicitly have `rangeFromWeapon===false` and both values are finite nonnegative bounded numbers. Range is RAW source metadata, NOT proven final attack distance. Continue comparing independently verified source `mana`, `cast`, `cooldown` without assuming server hit chance, damage or rollback timing.

Pinned 571-record source: 26 learnable predecessor pairs, 25 pairs with at least one safely comparable change, 21 pairs with changed `charLevel`, 4 with changed source mastery requirement, 10 with changed MP/cast/cooldown and exactly 1 with changed direct `range` (Great Sacrifice 2000→2500). Both Wiki directions display the same source-only changes; three additional RU/EN owner-editable labels use existing guideedit namespace, while all real names and values stay immutable via inline copy editor. Eight new independent regression groups plus amended earlier tests. No OS JSON, Cloudflare Worker/D1, saved builds or combat equations change.
