# OS elemental average: conditional defense rounding

> **Архив расчёта:** в 0.1097 остаточный движок урона по цели полностью удалён. Ниже сохранено историческое описание; оно не является действующим требованием или планом восстановления. [Текущая граница и сохранённые функции](TARGET_MODEL_RETIREMENT_2026-12-06.md). Исходный код описанной модели доступен в [истории до удаления](https://github.com/bonaqu/Pandora-Saga-Build-Studio/tree/dd02f081ce20a7c6daefc935a36757c475d6e192).

Audit date: 2026-12-05. This records parity with the published Pandora Saga OS
web calculator. It is not a new game-client or game-server measurement.

## Primary evidence

The current official index `assets/index-xhLiMLVy.js` references
[BuildCalculator-B87CSUEA.js](https://pandorasaga-os.com/assets/BuildCalculator-B87CSUEA.js).
The downloaded asset is 39,952 bytes; SHA-256:

```text
1ad55520bdc9a9acd6323e03e1e2da8c7d10b4d5ee4c7e7c80463b92585cb455
```

The asset contains executable calculation functions, including `Et`, `kt`,
`Ie`, `ve`, `Tt`, `xt`, `gt` and `fe`. In `ve`, the first defense stage is:

```js
a.mobMagicAc&&(e=H(e*(100-a.mobMagicAc)/100));
```

`H` is `Math.trunc`. Thus zero level magic defense leaves a fractional input
unchanged. A nonzero modifier applies the truncation before the gem and
percentage stages. Studio previously truncated this stage unconditionally in
[`elementalHit`](../pandora-studio-target-damage.js).

The imported
[RacialPassives-F11OHD55.js](https://pandorasaga-os.com/assets/RacialPassives-F11OHD55.js)
was also inspected: 4,800 bytes, SHA-256
`f69c88f7d0681b50b97906afec701227858c6d44ba2781e43fde66f0270210cf`.
Its racial modifier collector is not needed to execute the target kernel
with the explicit inputs below.

## Reproducible current-catalog case

Use Human, Mage origin, Warlock, level 45; INT 90, SPI 60, DEX 6; Darkness 30;
no equipment, party effects or honor title. Against monster `22104`
(Гигантский огр / Ogre Bouncer), skill `430001001` (Кража жизни) changes from
**13 / 65 / 95** to the source result **13 / 66 / 95**.

The attribute allocation is feasible: the Human/Mage base vector in
VIT/STR/AGI/DEX/SPI/INT order is `[4,6,4,6,6,8]`; investment
`[0,0,0,0,54,82]` spends the level-45 budget of 432 points and produces
`[4,6,4,6,60,90]`.

The independent primary-kernel replay explicitly supplies the same 20%
Magic Knowledge input as Studio. This is the source-gated passive
`940110001`, not an assumption that selecting the same skill in the public
web UI automatically enables every passive. No item or party bonus is used.
The relevant checked-in inputs are [skills](../data/os/skills.json),
[monsters](../data/os/monsters.json), [classes](../data/os/classes.json), and
[tables](../data/os/tables.json).

The exact average calculation is:

1. The source skill parameter is 58 and `kt` produces base power 78.
2. The dark variation is `trunc(78 × 25 / 100) = 19`, producing
   minimum/average/maximum inputs `59 / 68.5 / 78`.
3. The level gap is eight; its magic-defense modifier is zero. Keep 68.5.
4. The 20% passive adds `trunc(68.5 × 20 / 100) = 13`, giving 81.5.
5. The source resistance factor is 117%; truncating 95.355 gives 95.
   Subtracting absorption/protection 13 gives the normal average 82.
6. The 24% level penalty gives
   `round(82 × 0.76 + trunc(82 / 5) × 0.24) = 66`.

Prematurely turning 68.5 into 68 instead produces normal average 81 and
final average 65. Minimum and maximum are integers at the first stage and
remain 13 and 95.

## Regression controls

[`os-target-damage-771.test.mjs`](../tests/os-target-damage-771.test.mjs)
contains fixed expectations reproduced from the current primary kernel:

| Case | Expected minimum / average / maximum | Input status |
| --- | --- | --- |
| Zero level magic defense, odd variation | 13 / 66 / 95 | Current catalog case above |
| Level magic defense 10 | 12 / 58 / 85 | Synthetic stage control: only the gap-eight table field changes |
| Dark gem +3 and soul `101006` on weapon `1812` | 15 / 73 / 106 | Current catalog entries; gem adds 5% and flat 3, soul adds 2% |
| Dark resistance 200, zero SPI/magic resistance, hero level 50 | 1 / 1 / 1 | Synthetic target control for negative final packets |
| Dark resistance 100, zero SPI/magic resistance, hero level 50 | 0 / 0 / 0 | Synthetic target control for exact zero |

The synthetic controls only modify local test copies. They do not assert
that those target or level-table combinations currently occur in game.

Before the implementation change, the new zero-defense test failed solely
on average 65 versus 66. After the change, all 28 tests in the existing
770–773 target-damage modules passed. The wider set of 20 related modules
then passed **119/119**, including source-identity, eligibility, item bonus,
level-defense, linked-payload and counterfactual checks.

## Independent source replay

The pure calculation prefix of the downloaded asset was executed in an
isolated Node VM, from `const y=` up to `function Fe(`. This executes the
inspected numerical functions without loading React, imports or network
code. Each result was compared with Studio's `supportedSkillHits` using
matching explicit inputs. The primary file's SHA-256 was asserted first.

Nine baseline vectors matched. All use Warlock level 45, DEX 6, the current
ogre, no equipment, and explicit 20% Magic Knowledge. Each cell contains
minimum / average / maximum.

| INT / SPI / Element / Darkness | `410001001` | `430001001` | `430052001` |
| --- | --- | --- | --- |
| 80 / 50 / 50 / 25 | 6 / 27 / 36 | 12 / 60 / 87 | 1 / 8 / 12 |
| 90 / 60 / 60 / 30 | 6 / 30 / 39 | 13 / 66 / 95 | 1 / 8 / 15 |
| 30 / 20 / 30 / 25 | 3 / 14 / 18 | 8 / 40 / 58 | 1 / 4 / 9 |

The replay also covered both composite direct hits, all nine linked paths
in the existing 775 fixture, and Thunder Storm at Element 70 and 80:
**22/22 numerical vectors matched**. For linked skills, `Et` receives the
actual damage payload identified by the source-locked path, and the root
skill's trained mastery. Warlock/Conjurer fixtures explicitly receive the
20% passive; Disturbance/Calamity fixtures receive zero. These fixture
vectors test the numerical kernel, not character-allocation eligibility.

The broader replay confirmed six old averages that needed updates in the
existing 774–776 golden tests:

| Root skill | Damage payload | Old average | Source average |
| --- | --- | --- | --- |
| `430053001` | `430053001` | 25 | 26 |
| `240002001` | `240002050` | 56 | 57 |
| `410014001` | `410014002` | 17 | 18 |
| `410014003` | `410014004` | 27 | 28 |
| `430053003` | `430053004` | 21 | 22 |
| `410026001` | `410026002` | 9 | 10 |

Every updated constant was obtained from the independently executed primary
kernel before editing its expectation. The five boundary controls above
were also replayed directly through primary `Tt`.

## Scope

Only the first elemental defense stage changes. Source validation,
confidence/model labels, packet eligibility, nonzero-defense truncation,
gem stages, resistance rounding, negative-packet clamping and exact-zero
behavior remain covered by their checks. Character-sheet MIN/HP models and
their game-client observations are outside this change.

The Hero Book intentionally has no monster picker or final target-hit
section. The existing
[`browser-book-monsters-785.mjs`](../tests/browser-book-monsters-785.mjs)
regression calls the already-loaded standalone target API with the feasible
hero fixture above and requires **13 / 66 / 95**, while retaining those UI
boundaries. This change does not add a target section to the Book, alter
catalog data, or write production D1.
