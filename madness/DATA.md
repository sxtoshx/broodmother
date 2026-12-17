# Балаган Безумия

Срез на 16 декабря 2026. Тиры и маршруты закупа — редакционная оценка для группового прохождения. Выше стоят сборки, которые полезны и на волнах, и на боссах, сохраняют эффективность без редкого сувенира или существенно повышают выживаемость группы. Ранг героя учитывает несколько стартов. Доля побед в матчах в букву не переводится.

Первая выпавшая абилка означает первую полезную примочку на способность. Улучшение можно подобрать до изучения навыка. У Invoker показаны заклинания, а в тексте указаны сферы для их вызова.

## Источники

- [Файлы режима Valve](https://github.com/SteamTracking/GameTracking-Dota2/tree/397eee03046d14317770b141a0281f5f0800d9a1/game/dota_addons/dark_carnival/scripts/npc) — `herolist.txt`, `npc_items_affixes.txt`, `npc_items_souvenir_affixes.txt` и `npc_items_affixes_event_npcs.txt`. Пулы героев и штрафы взяты из [конфигурации режима](https://github.com/SteamTracking/GameTracking-Dota2/tree/397eee03046d14317770b141a0281f5f0800d9a1/game/dota/pak01_dir/scripts) в файлах `dark_carnival_game_mode_item_pool.vdata` и `dark_carnival_game_mode_modifiers.vdata`.
- [Публичный архив dc-build-brain](https://github.com/madonchik123/dc-build-brain/releases/tag/dc-brain-rows) — файлы `rows-20261213-072243-p2-x0`, `rows-20261213-202730-p2-x0` и `rows-20261213-225300-p3-x0`. После удаления повторных матчей и отбора побед (`winner == 2`) осталось 5 343 забега и 21 372 записи героев. На сайт попали только данные сборок без идентификаторов игроков и матчей.
- [Правила забега и лавки](https://dotatrack.com/ru/dark-carnival/guide), [примочки](https://dotatrack.com/ru/dark-carnival/guide/augments), [сувениры](https://dotatrack.com/ru/dark-carnival/guide/souvenirs) и [рецепты реликвий](https://dotatrack.com/ru/dark-carnival/guide/antiques).
- Предметы и сборки по героям в DotaTrack — [Mars](https://dotatrack.com/ru/dark-carnival/mars), [Lina](https://dotatrack.com/ru/dark-carnival/lina), [Sniper](https://dotatrack.com/ru/dark-carnival/sniper), [Invoker](https://dotatrack.com/ru/dark-carnival/invoker), [Keeper of the Light](https://dotatrack.com/ru/dark-carnival/keeper-of-the-light), [Arc Warden](https://dotatrack.com/ru/dark-carnival/arc-warden).
- [Сборки Mars](https://battlepass.ru/dota2/temnyy-karnaval/balagan-bezumiya/geroi/mars), [заклинания Invoker](https://battlepass.ru/dota2/temnyy-karnaval/balagan-bezumiya/geroi/invoker), [механики боссов](https://esports.ru/dota-2/articles/vse-bossy-balagana-bezumiya-v-dota-2/).
- Портреты, способности и обычные предметы взяты из [Dota 2 от Valve](https://www.dota2.com/heroes) через Steam CDN (`dota_react/{heroes,abilities,items}`). Иконки сувениров и реликвий режима взяты из указанных выше справочников DotaTrack (`/dc/s-*.webp` и `/dc/i-*.webp`).

## Каталог и подбор

В [catalog.mjs](catalog.mjs) хранятся 31 герой, 183 способности, 184 сувенира и 830 уникальных примочек. Из них 556 относятся к навыкам, 238 к сувенирам и 36 к предметам, проклятиям и событиям. Общие для нескольких навыков эффекты имеют один ключ. Значения в `stats` идут от I до IV, ноль обозначен прочерком. Для 10 сувениров без отдельного изображения указана иконка связанной способности. В [data.mjs](data.mjs) лежат стратегии и предметы.

В [runs/](runs/) лежит один JSON на героя. Строка в `rows` хранит сложность, итоговые предметы по времени покупки, сувениры, гнёзда каждого предмета, первые покупки без рецептов из раундов 0–4 и первые шесть записей прокачки. Массивы ссылаются на локальные словари по индексу. Код гнезда равен индексу примочки × 10 плюс уровень. У семи записей нет итоговых предметов.

[Подбор](builds.mjs) использует присутствие примочки в финальных гнёздах. Момент её выпадения неизвестен. Для 19 стартов есть авторские `routes` с ключами через пробел в порядке вкладок. При уточнении примочки и для остальных стартов берутся полные инвентари из подходящих побед. Для меты выбирается набор с самой большой суммой частот предметов, для бюджета показаны ранние компоненты и цель на лейт, для боссов — шесть слотов с высокой сложности. Если нет полного совпадения, интерфейс помечает пример для близкой сборки. В победах встретились 828 примочек из 830. Две оставшиеся — `support_adjacent` и `support_ability_hoodwink_acorn_shot`.

Проверка данных запускается командой `node --test tools/madness-guide.test.mjs`. При обновлении поменяйте версии соответствующих импортов и запросов в `builds.mjs`, `guide.js` и `index.html`.

## Иллюстрации

Встроенный imagegen, затем конвертация в WebP. Для панорамы исходной иллюстрацией служила обложка.

- [Обложка](../img/hall/madness.webp) — «Вертикальная обложка 1:2 без текста. Зловещий готический цирковой шатёр с багровыми полосами и острыми шпилями, арочный вход в форме жуткой золотой маски шута, золотые гирлянды в тумане, тёмный фэнтезийный арт в духе Dota 2. Силуэт на фоне алой луны, вход в центре, нижняя треть в тени.»
- [Панорама](midway.webp) — «Панорама 3:1 того же балагана издалека для шапки сайта. Шатёр, маска и алая луна в правой трети, внизу огни ярмарки и туман. Слева под заголовок оставь тёмное небо и силуэты готических башен. Без текста.»
