# Идентичность AGI/DEX — аудит 05.12.2026

## Результат и границы

В проверенных путях ввода, расчёта, сохранения и отображения не обнаружено перестановки числовых AGI/DEX. Пакет 0.1094.0 исправляет русские подписи монстров, название AGI в выборе эффекта предмета владельцем и транскрипцию исторического теста Следопыта. Проверка идентичности полей не подтверждает универсальные серверные формулы точности и уклонения: `legacy-model` и `verified:false` сохранены.

Это ограниченный аудит текущих исходников с целевыми Node-проверками. Браузерные сценарии ниже были прочитаны как существующее покрытие; в рамках этого дополнительного аудита Chromium и полный CI повторно не запускались. Production D1 не изменялась. Действующий маршрут проверки — опубликованные источники и самостоятельное воспроизведение, без запроса новых игровых снимков владельцу; см. [AGENTS.md](../AGENTS.md#игровые-расчёты-и-книга-героя) и [уточнение #98](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/98#issuecomment-7286881761).

## Стабильная идентичность

| Поле расчёта | Видимая RU-подпись | EN | Исторический ключ `state.stats` | Эффект предмета |
|---|---|---|---|---|
| `agi` | ПРВ / Проворность | Agility | `Ловкость` | `EP_AGILITY_CONST` |
| `dex` | ЛВК / Ловкость | Dexterity | `Сноровка` | `EP_DEXTERITY_CONST` |

Различие видимого названия и ключа сохранения намеренное. В [pandora-studio-app.js](../pandora-studio-app.js) массив `STATS` сохраняет старые имена, а `ORIGIN_STAT_LABELS` задаёт актуальные подписи и коды в том же порядке. Переименование сохранённой «Ловкости» в соответствии с современным смыслом RU-слова нарушило бы этот контракт.

## Проверенные исходники

| Участок | Проверенная связь |
|---|---|
| Origin и редактор характеристик | [pandora-studio-app.js](../pandora-studio-app.js): `renderOriginStats`, `renderStats`, `attributeSnapshot` и `setAttributePoints` используют общий индекс. Индекс 2 соответствует AGI, индекс 3 — DEX. Сохраняются вложенные очки, а поле ввода показывает базу плюс вложение. |
| Преобразование сохранения в расчёт | [pandora-studio-app.js](../pandora-studio-app.js): `previewBaseStats` сопоставляет `['vit','str','agi','dex','spi','int']` с `STATS`. [pandora-studio-attribute-progression.js](../pandora-studio-attribute-progression.js) использует тот же порядок `codes`. |
| База, эффекты и вторичные показатели | [pandora-os-character-calculator.js](../pandora-os-character-calculator.js): `keyByEffect` связывает оба EP-кода с соответствующими полями; `base` обрабатывает базу, вложение и бонусы по имени поля. `combatPreview` читает DEX для базовой точности и AGI для базового уклонения и его ступеней; достоверность остаётся `legacy-model`. |
| Книга героя | [pandora-studio-hero-book.js](../pandora-studio-hero-book.js): `summaryRows` получает точность из `combat.accuracy.known`, уклонение из `combat.dodge.known` и передаёт отметку ограниченной достоверности. Русские названия сохранённых статов повторно не интерпретируются. |
| Монстры и эффекты предметов | [pandora-studio-app.js](../pandora-studio-app.js): `monsterStats` связывает `statAgility` с `rec.agi`, `statDexterity` с `rec.dex`. [pandora-studio-item-owner-editor.js](../pandora-studio-item-owner-editor.js): `effectOptions` сохраняет EP-код в `value`, `effectDisplayLabel` показывает ПРВ/ЛВК; сохранение эффекта использует код выбранной опции. |
| Восстановление и открытие сохранения | [pandora-studio-app.js](../pandora-studio-app.js): начальное восстановление, `restoreScopedDraft` и `prepareSavedBuildSnapshot` объединяют `stats` по исходным именам свойств; `openSavedBuild` использует общий materializer. |
| Аккаунт, публикация и получение | [pandora-studio-app.js](../pandora-studio-app.js): `saveBuild` копирует `state`, `putCloudBuild` передаёт запись, `sanitizeSharedState` копирует допустимые целочисленные значения по тому же whitelist `STATS`. [worker/index.js](../worker/index.js) сохраняет `item.data` и формирует общую ссылку из принадлежащей аккаунту `stored.data`, без переименования stat keys. |
| Библиотека и сравнение | [pandora-studio-build-library-merge.js](../pandora-studio-build-library-merge.js) сравнивает вложенные свойства по именам и сохраняет данные конфликтных копий. [pandora-studio-build-comparison.js](../pandora-studio-build-comparison.js) явно учитывает исторические ключи; расчёт сравнения в основном приложении использует `prepareSavedBuildSnapshot` и `previewBaseStats`. |

Старый импорт гостевой библиотеки в [pandora-studio-app.js](../pandora-studio-app.js) выведен из пользовательского потока. Он не является действующим маршрутом миграции AGI/DEX; [browser-legacy-import.mjs](../tests/browser-legacy-import.mjs) проверяет сохранность старой резервной копии и отсутствие автоматического переноса.

## Точные изменения 0.1094.0

- В `wikiMonsterRows` названия `statAgility` и `statDexterity` исправлены на «Проворность» и «Ловкость». Числовые привязки `rec.agi`/`rec.dex` сохранены.
- В [pandora-studio-honor-guide.js](../pandora-studio-honor-guide.js) совместимость ограничена snapshot `0.948.0-5637e5c111eb4528`, двумя исходными семантическими ключами, полем `ru`, точным старым текстом и ожидаемым новым fallback. Авторский patch применяется последним, включая явно сохранённую старую строку. Иной snapshot сохраняет собственные defaults. Архив и raw reader остаются исторически точными.
- В [pandora-studio-item-owner-editor.js](../pandora-studio-item-owner-editor.js) RU-название опции `EP_AGILITY_CONST` изменено с «Проворство» на «Проворность»; EP-коды, английские названия и сокращения ПРВ/ЛВК сохранены.
- В [os-legacy-source-confidence-961.test.mjs](../tests/os-legacy-source-confidence-961.test.mjs) исправлена транскрипция исходного Scout-вектора; расчётная формула не менялась.

[Первичное историческое описание Следопыта 4](https://github.com/bonaqu/Pandora-Saga-Simulator-remaked/blob/bonaqu_projects/docs/INGAME_PARITY_VECTORS_2026-10-13.md#3-следопыт-4--тест-низкого-уровня-в-игре) содержит ПРВ10/ЛВК7, то есть AGI10/DEX7, и наблюдавшиеся точность 11 / уклонение 15. Существующая Legacy-модель даёт `4 + 7 = 11` и `4 + 10 + 1 = 15`. Прежний тест получал 14/11 с переставленными AGI7/DEX10; этот вариант оставлен как отдельный контроль. Совпадение исторического примера не доказывает текущую серверную формулу или полноту её модификаторов.

## Выполненные целевые проверки

В ходе этого аудита выполнены два коротких Node-запуска; их наборы частично пересекаются, поэтому количества не суммируются.

**19/19 прошли:**

```sh
node --test tests/attribute-progression.test.mjs tests/origin-absolute-ui.test.mjs tests/all-class-derived-attribute-matrix.test.mjs tests/os-legacy-source-confidence-961.test.mjs
```

Проверены 24 исходные комбинации расы/базового класса, сохранение вложенных очков, независимость DEX-бонуса экипировки, поведение настоящего извлечённого renderer Origin, реакции модели на отдельные атрибуты для 28 классов и передача её результатов в Книгу. Регрессия Legacy сохраняет ограничения достоверности.

**26/26 прошли после исправления выбора эффекта:**

```sh
node --test tests/owner-item-editor.test.mjs tests/item-stat-label-editor.test.mjs tests/attribute-progression.test.mjs tests/all-class-derived-attribute-matrix.test.mjs
```

Новая поведенческая проверка в [owner-item-editor.test.mjs](../tests/owner-item-editor.test.mjs) сначала упала на отсутствии RU-опции «Проворность». После исправления она находит AGI/DEX по RU/EN-подписям, сохраняет соответствующие opcodes с разными значениями 4/9 через настоящий `applyItems` и проверяет исходный каталог и сокращения. Это локальная модель override, без записи в production D1. `git diff --check` прошёл.

## Прочитанное существующее покрытие и практический предел

- [browser-origin-shared-snapshot.mjs](../tests/browser-origin-shared-snapshot.mjs) восстанавливает `stats:{Сноровка:3}` и проверяет DEX-порог в настоящем калькуляторе и Книге.
- [browser-hero-book-live-recalc.mjs](../tests/browser-hero-book-live-recalc.mjs) меняет четвёртое поле Origin с 9 на 10 и 20, проверяя обновление открытой Книги. [browser-smoke.mjs](../tests/browser-smoke.mjs) проверяет действующую EN-подпись и ARIA `AGI / Agility`.
- [build-comparison-matrix.test.mjs](../tests/build-comparison-matrix.test.mjs) использует разные AGI/DEX-вложения, проверяет канонические RU/EN-названия, значения, разницы и отсутствие мутации. [browser-build-comparison.mjs](../tests/browser-build-comparison.mjs) также задаёт разные сохранённые AGI при фиксированном DEX.
- [browser-monster-stat-labels-1094.mjs](../tests/browser-monster-stat-labels-1094.mjs) содержит отдельный сценарий исправленных подписей, карточки с AGI9/DEX10, CAS/Undo, EN-only override и списка добавляемых характеристик. [editorial-d1-client-390.test.mjs](../tests/editorial-d1-client-390.test.mjs) покрывает границы совместимости snapshot и приоритет авторских строк. Эти файлы не входят в два дополнительных запуска, перечисленных выше.

В исследованном наборе не найден единый сквозной сценарий с **разными AGI/DEX-вложениями**, проходящий сохранение → account readback → публикацию → получение → sanitizer → повторное открытие Origin/калькулятора. [vitals-shared-build.test.mjs](../tests/vitals-shared-build.test.mjs) проверяет настоящий sanitizer с сокращённым набором СИЛ/СД, а [browser-share-link.mjs](../tests/browser-share-link.mjs) главным образом меняет уровень и проверяет передачу/состояния. Это пробел объединённого покрытия, а не наблюдавшаяся порча значений; новый тест для предположительного дефекта не добавлялся.

[Задача #98](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/98) остаётся открытой. Заявление о серверных стадиях или коэффициентах требует однозначного подтверждения актуальными источниками; до него сохраняются `legacy-model` и `verified:false`. Этот документ не заменяет полный Node/Chromium CI на итоговом HEAD релиза.
