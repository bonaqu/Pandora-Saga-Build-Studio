# Зимний каталог Pandora Saga OS

26 декабря 2026 года, прямое чтение [игровых файлов](https://pandorasaga-os.com/gamedata/items.json), повторное чтение в Chromium и сравнение с [публичным каталогом D1](https://ps-build-studio-cloud.bonaqu.workers.dev/api/catalog/items.json) версии 0.1143.0. SHA-256 исходных данных после распаковки приведены ниже.

## Что удалось проверить

Сайт OS в гостевом режиме загружал 15 общих файлов. Для английского интерфейса добавлялся strings.en, а ранее известный expertise содержал пустой объект. В пяти разделах и кузнице проверены 29 действий и состояний. При выборе, заточке и смене души калькулятор не запрашивал отдельную карточку с PEN. В опубликованном [модуле калькулятора](https://pandorasaga-os.com/assets/BuildCalculator-ZxQA1Y0e.js) используются основные характеристики, ОЗ и ОМ. В нём нет расчёта нижней границы атаки оружия. В [каталоге брокера](https://pandorasaga-os.com/api/broker/catalog) у 9 карточек не нашлось дополнительных PEN. В [магазине](https://pandorasaga-os.com/api/shop/items) 27 предложений, из них 9 ID отсутствуют в основном файле. Все девять есть в D1. Четыре кратких описания сумок и сундуков в магазине не заменяют более полные инструкции из D1.

В OS есть 955 предметов, из них 897 уже были в D1. Из 1160 прежних ID сохранены все, включая 263 за пределами нынешней выгрузки. Новых 58, из прежних обновлены 20 основных карточек и ещё 2 только в английских текстах. В 17 прежних записях обновлено русское описание, в 20 — английская локализация. Все 14 торговых рецептов №309–322 у NPC 735 требуют по 500 единиц предмета 300006. Жезл №2651 и три праздничных плаща вернулись в обмены, снята прежняя отметка недоступности.

Сверка с подготовленным каталогом не обнаружила оставшихся изменений в сопоставимых полях. По-прежнему сохранены 2299 записей, включая переводы, которых нет в ответе. Побайтовое равенство с сокращённым ответом OS не ожидается. Три сезонных ID монстров 43104–43106 сменили названия. Боевые характеристики предыдущих монстров не переносятся на новые. Для них и шести новых ID допустимо представление из файла добычи с названием, номером, уровнем и необязательным lvMod. Исторический снимок сохраняется.

## Что известно о характеристиках

- В [истории измерений PEN](WEAPON_PEN_SOURCE_1143.md) приведены происхождение 65 у Спаты и проверка нижней границы. Из 194 оружий Studio у 179 сохранены прежние численные значения, включая настоящий ноль у №51. Теперь OS публикует 183 оружия, у всех отсутствует PEN. У 13 новых ледяных оружий и двух событийных предметов 298 и 299 он остаётся неизвестным. У №2651 прежнее значение 50 не подтверждено новой выгрузкой.
- Значения W, дальности, скорости, классов, уровней и гнёзд взяты из items. Базовые характеристики жезла, посоха и шляпы проверены по st.abi. Рост ИНТ на ступенях из [itemForth](https://pandorasaga-os.com/gamedata/itemForth.json) проверен по [двуязычным описаниям](https://pandorasaga-os.com/gamedata/strings.en.json).
- Сопротивление заморозке, точность, снижение расхода ОМ, сопротивление льду, магическая атака и перезарядка переведены из прямых численных формулировок RU и EN в существующие типы эффектов Studio. Это локальная интерпретация, фактические серверные функции отсутствуют. Примеры соответствий можно проверить у №18007, 231, 13111, 2652, 2852. У шляпы 11213 учтены промежуточные ступени по тексту. Старые +6 и бонус ОМ у жезла заменены новой таблицей. Шансы и формулы Ледяного взрыва показываются по описанию, урон на сервере не измерялся.
- Ограничения слотов сохранены. Для новых записей без переданного числа гнёзд исходное значение в Studio равно 0. Декоративные вещи и плащи не получают гнёзд. Все новые оружия, кроме двух событийных, прямо содержат два гнезда. Неизвестный численный обработчик EP_ONHIT_AURA_CLEAR у предметов 298 и 299 не синтезирован.

## Защита D1

[Скрипт публикации](../scripts/publish-winter-catalog-once.mjs) привязан к двум отпечаткам и конкретному исходному снимку. Он сверяет текущие 17 наборов с D1, копирует все 19 физических наборов во временный снимок и применяет только проверенные отличия. После сравнения всех строк указатель меняется по CAS с проверкой исходного состояния. Публичный ответ проверяется отдельно. Редакторские overrides, тексты интерфейса владельца, билды и аккаунты не меняются. GitHub Pages сам по себе не подтверждает переключение D1.

Для повторной проверки без записи в базу доступны команды `node scripts/audit-official-os-source.mjs --observe` и `npm run catalog:parity:live`.

## Отпечатки исходных ответов OS

| Файл | SHA-256 |
| --- | --- |
| [chests.json](https://pandorasaga-os.com/gamedata/chests.json) | `706b629ac3afb9b8f7808ce1bd5d80e469ddb5f82b6a7c2fcd7ad156eec55702` |
| [classes.json](https://pandorasaga-os.com/gamedata/classes.json) | `7fbae7366a31bc81a0c6cb5a283b1eb322629073aa69ab66364e71cb53a93f2d` |
| [drops.json](https://pandorasaga-os.com/gamedata/drops.json) | `eb4b479b1c6524a6f2ae3c76327ae0ab4f0fb6ebe4e0bb40b6762b271131e39d` |
| [expertise.json](https://pandorasaga-os.com/gamedata/expertise.json) | `44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a` |
| [instances.json](https://pandorasaga-os.com/gamedata/instances.json) | `bab4a75e9602ea48df86727465d021851729c069fbd6490c697c086660a3a4a6` |
| [itemForth.json](https://pandorasaga-os.com/gamedata/itemForth.json) | `9a20862ad7e571a39914213f2dfafdd8624ac778928181cdaf641a2cbaf44dcc` |
| [items.json](https://pandorasaga-os.com/gamedata/items.json) | `9b5432797ebece9b6c57b0428f7878c2508502a0d7e69565b097bc97e2d87a83` |
| [maps.json](https://pandorasaga-os.com/gamedata/maps.json) | `1016384a4f752c723bcfa243680c0a8b9c717beb67e64e3f74f882293b92a4f8` |
| [meta.json](https://pandorasaga-os.com/gamedata/meta.json) | `d3dcac8e07eb7d3285ed6f2c90f3bfeb25e035bf6df6e1ebb8f32cecf01a54b2` |
| [monsters.json](https://pandorasaga-os.com/gamedata/monsters.json) | `4347ca6bb2ca877b7088efceaf03476f20aae2a25a411ce0358d107c4f1ece2b` |
| [racialPassives.json](https://pandorasaga-os.com/gamedata/racialPassives.json) | `240ddc9b4d5603828222861907d903fca6ab5269fca516521a58874aa74ed6f5` |
| [skills.json](https://pandorasaga-os.com/gamedata/skills.json) | `c9dc0cb8eac568abcd8a8a7ed0002a4a35bdaebba13f87700e915726e8d5b040` |
| [souls.json](https://pandorasaga-os.com/gamedata/souls.json) | `cdbd5c5beaf8b6a312d57a2f0976374b24d0450d248d0b3e148a8463100ea0f9` |
| [strings.en.json](https://pandorasaga-os.com/gamedata/strings.en.json) | `8390892674241a58c415d2b977c5ec9760707fd893adf90afa308ffa1001b5bf` |
| [tables.json](https://pandorasaga-os.com/gamedata/tables.json) | `1817d56a24fc2d1c4dd881af3971541e3ec06c87e74a00c6c54465eded85941e` |
| [trades.json](https://pandorasaga-os.com/gamedata/trades.json) | `9c5ed5a1c1c4593fe4995ed4e729498ce4ea008dfe3ddc6abf023e981f8cd95a` |
| [unison.json](https://pandorasaga-os.com/gamedata/unison.json) | `44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a` |
