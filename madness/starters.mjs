export const excludedFromStart = ["goblins_greed", "shopkeepers_favor"];

export const abilityPrizes = {
  attunement_core: {"skill": "arc_warden_tempest_double", "effect": "Двойника можно взять сразу. Он действует дольше и без обычных штрафов."},
  blastfire_wraith: {"skill": "arc_warden_spark_wraith", "effect": "Призраки вылетают автоматически после серии атак."},
  double_bubble: {"skill": "arc_warden_magnetic_field", "effect": "Поле получает заряды. В перекрытии складывается скорость атаки."},
  flux_repulsor: {"skill": "arc_warden_flux", "effect": "Отталкивание задевает соседей цели усиленным уроном."},
  bloody_stew: {"skill": "axe_battle_hunger", "effect": "Голод восстанавливает здоровье союзников возле поражённой цели."},
  executioners_whetstone: {"skill": "axe_culling_blade", "effect": "Убийство крипов ультом заряжает следующий удар чистым уроном."},
  raging_rotor: {"skill": "axe_counter_helix", "effect": "Спираль можно раскручивать вручную за ману."},
  red_mist_war_drum: {"skill": "axe_berserkers_call", "effect": "Провокация продолжает захватывать новых врагов вокруг Axe."},
  bloated_bilesac: {"skill": "bex_cosmic_horrors", "effect": "Погибшие ужасы взрываются, замедляют и накладывают Madness."},
  curse_whistle: {"skill": "bex_shriek", "effect": "Крик лечит задетых союзников и повышает их защиту."},
  engorgers_orb: {"skill": "bex_howling_mass", "effect": "Ульт доступен с первого уровня. Масса защищает владельца барьером."},
  fertile_wraps: {"skill": "bex_eldritch_grasp", "effect": "Смерть под захватом может породить нового ужаса."},
  arctic_coat: {"skill": "crystal_maiden_freezing_field", "effect": "Поле открывается сразу и применяется в выбранной точке."},
  chilling_cane: {"skill": "crystal_maiden_brilliance_aura", "effect": "После изучения ауры можно обменивать дополнительную ману на урон заклинаний."},
  frosty_locket: {"skill": "crystal_maiden_crystal_nova", "effect": "Нову можно бросить в любую точку карты и прикрыть ею союзников."},
  miniature_igloo: {"skill": "crystal_maiden_frostbite", "effect": "На союзнике заморозка лечит и наказывает атакующих его врагов."},
  damathryx_belt: {"skill": "dark_seer_surge", "effect": "Под ускорением пройденное расстояние превращается в лечение."},
  ishkafels_kaleidoscope: {"skill": "dark_seer_ion_shell", "effect": "Оболочку можно оставить на земле в проходе."},
  pocket_mirror: {"skill": "dark_seer_wall_of_replica", "effect": "Заклинания создают копии Dark Seer. Стена доступна с начала забега."},
  quantum_knuckles: {"skill": "dark_seer_vacuum", "effect": "Каждая цель стяжки временно даёт интеллект для усиленных атак."},
  gleaming_hammer: {"skill": "dawnbreaker_celestial_hammer", "effect": "Оставленный на земле молот излучает ауру Solar Guardian."},
  pulsar_explosion: {"skill": "dawnbreaker_solar_guardian", "effect": "При приземлении молоты расходятся веером и возвращаются."},
  solar_battery: {"skill": "dawnbreaker_luminosity", "effect": "Активация ускоряет атаки и делает каждую усиленной."},
  sunward_armor: {"skill": "dawnbreaker_fire_wreath", "effect": "При получении урона можно ответить взмахом молота."},
  dezun_charm: {"skill": "dazzle_shadow_wave", "effect": "Лечение волной добавляет союзнику физический барьер."},
  gravediggers_cloak: {"skill": "dazzle_shallow_grave", "effect": "Убийства во время действия креста восстанавливают здоровье."},
  hexbloom_orchid: {"skill": "dazzle_poison_touch", "effect": "Удары по отравленной цели могут нанести дополнительный урон."},
  nothl_sigil: {"skill": "dazzle_nothl_projection", "effect": "Проекция быстрее движется и лечит тело атаками."},
  aviators_radio: {"skill": "gyrocopter_homing_missile", "effect": "Попадание ракеты вызывает удар Call Down. Ульт доступен сразу."},
  napalm_array: {"skill": "gyrocopter_flak_cannon", "effect": "Первые выстрелы по нескольким целям оставляют огненные дорожки."},
  rocket_rig: {"skill": "gyrocopter_rocket_barrage", "effect": "Залп можно передать союзнику или поставить турель на земле."},
  wingmans_badge: {"skill": "gyrocopter_call_down", "effect": "Вслед за каждым ударом прилетают ведомые с Rocket Barrage."},
  bandits_net: {"skill": "hoodwink_bushwhack", "effect": "Сетка сама выращивает дерево, а посаженные деревья становятся ловушками."},
  conifer_caltrops: {"skill": "hoodwink_scurry", "effect": "Во время бега герой высаживает деревья вдоль пути."},
  seed_repeater: {"skill": "hoodwink_acorn_shot", "effect": "Атака может выпустить дополнительный жёлудь."},
  squirrel_scope: {"skill": "hoodwink_sharpshooter", "effect": "Добивание капитана сбрасывает перезарядку выстрела и усиливает магию."},
  emberfall_gauntlets: {"skill": "invoker_alacrity", "orbs": "Wex + Wex + Exort", "effect": "Ускоренные атаки превращаются в огненные снаряды."},
  frostbound_compass: {"skill": "invoker_cold_snap", "orbs": "Quas + Quas + Quas", "effect": "Срабатывания заморозки разбрасывают ледяные осколки."},
  meteoric_lodestone: {"skill": "invoker_chaos_meteor", "orbs": "Exort + Exort + Wex", "effect": "Рядом с основным метеоритом падают дополнительные."},
  resounding_gong: {"skill": "invoker_deafening_blast", "orbs": "Quas + Wex + Exort", "effect": "Взрыв расходится во все стороны от героя."},
  solar_mirror: {"skill": "invoker_sun_strike", "orbs": "Exort + Exort + Exort", "effect": "У солнечного удара появляются заряды, а область попадания растёт."},
  celestial_saddle: {"skill": "keeper_of_the_light_illuminate", "effect": "Волна накладывает Solar Bind на задетых врагов."},
  prayer_beads: {"skill": "keeper_of_the_light_chakra_magic", "effect": "Восстановление маны и сокращение перезарядок получают дополнительные герои."},
  sanctified_shroud: {"skill": "keeper_of_the_light_blinding_light", "effect": "Союзники в зоне вспышки получают барьер от любого урона."},
  wizards_staff: {"skill": "keeper_of_the_light_spirit_form", "effect": "В форме духа герой проходит сквозь врагов и наносит урон от интеллекта вокруг себя."},
  adepts_talon: {"skill": "kez_shodo_sai", "effect": "Парирование работает против любого типа урона. Удары по метке лечат."},
  kraws_old_faithful: {"skill": "kez_grappling_claw", "effect": "Коготь даёт вампиризм и оставляет атакующие копии вдоль рывка."},
  resonant_uchigatana: {"skill": "kez_echo_slash", "effect": "Каждый взмах катаны повторяется с короткой задержкой."},
  shadowhawks_charm: {"skill": "kez_ravens_veil", "effect": "Усиление от завесы получают союзники. Срабатывания меток сокращают перезарядки."},
  captains_wheel: {"skill": "kunkka_ghostship", "effect": "После крушения корабля вокруг поднимаются водяные столбы."},
  claddish_cutlass: {"skill": "kunkka_tidebringer", "effect": "У усиленной атаки появляются заряды. Прорубание нескольких целей даёт бонус."},
  sea_legs: {"skill": "kunkka_x_marks_the_spot", "effect": "Движение под крестом вызывает извержения вдоль пути."},
  tiny_boat: {"skill": "kunkka_torrent", "effect": "При применении извержения к цели направляется маленький корабль."},
  bottomless_gullet: {"skill": "largo_dc_catchy_lick", "effect": "Добивание основной цели языком навсегда повышает силу и даёт барьер."},
  frogling_flippers: {"skill": "largo_frogstomp", "effect": "Сила увеличивает урон каждого импульса."},
  stomping_metronome: {"skill": "largo_amphibian_rhapsody", "effect": "Попадание в ритм вызывает импульс Frogstomp у случайной цели."},
  swan_song_score: {"skill": "largo_croak_of_genius", "effect": "Враги с оставшимся уроном от песни взрываются при гибели."},
  bronze_legion_emblem: {"skill": "legion_commander_overwhelming_odds", "effect": "Пока враги рядом, по ним периодически срабатывают дополнительные удары."},
  commanders_warhorn: {"skill": "legion_commander_gladiators_unite", "effect": "С первого уровня в арене можно призывать неуязвимых легионеров."},
  pyrebrand: {"skill": "legion_commander_press_the_attack", "effect": "Усиление восстанавливает долю здоровья и поджигает врагов вокруг цели."},
  stonehall_gauntlet: {"skill": "legion_commander_moment_of_courage", "effect": "Обычные атаки могут вызвать дополнительную контратаку."},
  brightest_core: {"skill": "lina_light_strike_array", "effect": "Из места оглушения вылетают огненные шары в ближайшие цели."},
  dancing_dragon: {"skill": "lina_dragon_slave", "effect": "Дракон летит дальше и вызывает оглушения по пути."},
  smoldering_soul: {"skill": "lina_fiery_soul", "effect": "Обычные атаки накладывают горение, сила которого растёт с зарядами."},
  splintered_bolt: {"skill": "lina_laguna_blade", "effect": "Дополнительные молнии выбирают самые живучие цели в конусе перед Lina."},
  porters_gauntlets: {"skill": "marci_grapple", "effect": "Бросок захватывает целую группу, её можно удерживать перед броском."},
  royal_escort_sash: {"skill": "marci_bodyguard", "effect": "Защита становится аурой с общим барьером, который пополняют удары по капитанам."},
  springstep_boots: {"skill": "marci_companion_run", "effect": "Приземление даёт серию ударов изученного Unleash или продлевает его."},
  tempest_wraps: {"skill": "marci_unleash", "effect": "Завершённая серия ударов ускоряет передвижение сверх лимита."},
  boomstick: {"skill": "mars_spear", "effect": "Копьё взрывается в конце пути и отбрасывает окружающих врагов."},
  colosseum: {"skill": "mars_arena_of_blood", "effect": "Арена создаёт несколько стен. Бонусы колец в центре складываются."},
  legion_standard: {"skill": "mars_bulwark", "effect": "С поднятым щитом рядом движутся неуязвимые солдаты."},
  total_rebuke: {"skill": "mars_gods_rebuke", "effect": "Mars прыгает к цели и бьёт щитом вперёд и назад."},
  moonlit_fletching: {"skill": "mirana_arrow", "effect": "Смертельный выстрел по капитану или боссу навсегда усиливает стрелу."},
  moonstrider_saddle: {"skill": "mirana_leap", "effect": "Во время прыжка Mirana защищена от урона и отрицательных эффектов."},
  starcallers_sight: {"skill": "mirana_starfall", "effect": "Звёздный дождь можно поддерживать в удалённой области."},
  sunburst_quiver: {"skill": "mirana_solar_flare", "effect": "Вспышка делится бонусами колчана с атакующими союзниками."},
  deadeye_flintlocks: {"skill": "muerta_gunslinger", "effect": "При срабатывании пассивки поражённые цели выпускают Dead Shot."},
  restless_round: {"skill": "muerta_dead_shot", "effect": "На месте попадания пули появляется кружащийся дух."},
  revenant_charm: {"skill": "muerta_the_calling", "effect": "Духи свободно охотятся за ближайшими врагами и накладывают безмолвие."},
  veilwalkers_shroud: {"skill": "muerta_pierce_the_veil", "effect": "Форма даёт полёт. Каждое убийство продлевает действие."},
  false_prophets_manuscripts: {"skill": "oracle_false_promise", "effect": "После окончания обещания союзник получает скорость и урон до конца комнаты."},
  fatespinners_threads: {"skill": "oracle_fates_edict", "effect": "Предотвращённый урон отражается магией по врагам вокруг союзника."},
  pyromancers_flint: {"skill": "oracle_purifying_flames", "effect": "Остальные заклинания дополнительно вызывают очищающий огонь."},
  wheel_of_fortune: {"skill": "oracle_fortunes_end", "effect": "Разряд может критически ударить по всем задетым целям."},
  barbed_plate: {"skill": "shredder_reactive_armor", "effect": "Заряды брони создают летающие вокруг героя миниатюрные диски."},
  lifeline_chain: {"skill": "shredder_timber_chain", "effect": "Цепь даёт барьер, зависящий от её урона."},
  warped_saw: {"skill": "shredder_chakram", "effect": "Изучение диска открывает дополнительный Twisted Chakram."},
  whirlwind_rig: {"skill": "shredder_whirling_death", "effect": "Цепь запускает вращение при зацепе и в конце движения."},
  autocannon: {"skill": "snapfire_mortimer_kisses", "effect": "Пока летят снаряды, Snapfire автоматически бьёт дробовиком по ближайшему врагу."},
  dragon_shells: {"skill": "snapfire_scatterblast", "effect": "Дробовик получает заряды, отталкивает и поджигает врагов магмой."},
  spread_shooter: {"skill": "snapfire_lil_shredder", "effect": "Очередь одновременно бьёт несколько целей."},
  sugarsnaps: {"skill": "snapfire_firesnap_cookie", "effect": "Лечение цели зависит от урона печенья при приземлении."},
  drum_magazine: {"skill": "sniper_take_aim", "effect": "Каждый выстрел с активным прицелом ускоряет следующий."},
  flak_bombs: {"skill": "sniper_shrapnel", "effect": "Каждый погибший под шрапнелью враг взрывается и оглушает соседей."},
  sawed_off_barrel: {"skill": "sniper_headshot", "effect": "Пассивку можно активировать для залпа по всем целям в конусе."},
  training_scope: {"skill": "sniper_assassinate", "effect": "Выстрел доступен сразу и пробивает врагов между героем и целью."},
  frenzied_whistle: {"skill": "spirit_breaker_charge_of_darkness", "effect": "После столкновения начинается новый разгон, пока хватает маны."},
  heavy_dice: {"skill": "spirit_breaker_greater_bash", "effect": "Оглушающий удар лечит героя на долю нанесённого урона."},
  imperators_regalia: {"skill": "spirit_breaker_bulldoze", "effect": "По пути остаются копии, которые встречают врагов ударом Greater Bash."},
  planeshifting_gauntlets: {"skill": "spirit_breaker_nether_strike", "effect": "После удара герой становится бесплотным и получает ускорение."},
  bombastic_ordnance: {"skill": "techies_land_mines", "effect": "Герой сам подрывает свои мины вблизи и взлетает от взрыва."},
  cluster_charge: {"skill": "techies_sticky_bomb", "effect": "После первого взрыва разлетаются дополнительные липкие бомбы."},
  medic_spring: {"skill": "techies_suicide", "effect": "Прыжок летит дальше и может увлечь за собой союзников."},
  spare_coil: {"skill": "techies_reactive_tazer", "effect": "Разряд накрывает большую область и периодически срабатывает повторно."},
  berserkers_kit: {"skill": "troll_warlord_whirling_axes_ranged", "effect": "Дальние топоры гарантированно калечат, а ближние опутывают."},
  hypnotic_salts: {"skill": "troll_warlord_battle_trance", "effect": "Каждое убийство во время транса продлевает его."},
  rage_band: {"skill": "troll_warlord_fervor", "effect": "При смене цели сохраняется часть накопленной скорости атаки."},
  trick_hatchets: {"skill": "troll_warlord_switch_stance", "effect": "Первая атака после смены стойки выпускает дополнительные топоры."},
  bear_scouts_sash: {"skill": "ursa_fury_swipes", "effect": "Метки получают активную способность для призыва неуязвимых медвежат."},
  dirty_claws: {"skill": "ursa_earthshock", "effect": "Прыжок накладывает заряды Fury Swipes на всех задетых врагов."},
  rampage_paws: {"skill": "ursa_enrage", "effect": "Во время ярости автоматически срабатывают повторные Earthshock."},
  sharp_shredders: {"skill": "ursa_overpower", "effect": "Убийство под усилением обновляет длительность и даёт новые удары."},
  miasma_fang: {"skill": "venomancer_venomous_gale", "effect": "Из погибшего под ядом врага расходится кольцо отравления."},
  nesting_urn: {"skill": "venomancer_plague_ward", "effect": "Установка новой змеи объединяет соседние в одну большую."},
  serpent_locket: {"skill": "venomancer_snakekiss", "effect": "Удары усиленного союзника мгновенно реализуют часть урона яда."},
  spiteblood_gland: {"skill": "venomancer_noxious_plague", "effect": "При быстрой потере здоровья чума переходит на атакующего."},
  aether_echoes: {"skill": "void_spirit_aether_remnant", "effect": "После телепортации остаётся дополнительный ремнант."},
  dimensional_blade: {"skill": "void_spirit_astral_step", "effect": "После рывка атаки прорубают врагов и помечают их эффектом Astral Step."},
  reverberating_gloves: {"skill": "void_spirit_resonant_pulse", "effect": "Пока держится барьер, герой получает скорость атаки."},
  rift_aid_kit: {"skill": "void_spirit_dissimilate", "effect": "Фаза длится дольше и позволяет забрать с собой союзника."},
  behemoths_sinew: {"skill": "windrunner_powershot", "effect": "Быстрая гибель задетой элиты, капитана или босса навсегда усиливает выстрел."},
  bladed_fletchettes: {"skill": "windrunner_windrun", "effect": "Бег действует на всю группу. Уклонения вызывают ответные стрелы."},
  scattering_prism: {"skill": "windrunner_focusfire", "effect": "Применение на себя включает стрельбу по случайным целям рядом."},
  sunbreeze_twine: {"skill": "windrunner_shackleshot", "effect": "Каждая цель связки увеличивает последующий урон."}
};

export const suggestedStarts = {
  arc_warden: [
    {"prizes": ["gummy_vitamin", "tailwind", "strygwyrs_tooth"], "skill": "arc_warden_magnetic_field", "component": "gloves", "gear": "power_treads mjollnir greater_crit hydras_breath satanic butterfly"},
    {"prizes": ["death_ward", "chaotic_sacrifice", "tether"], "skill": "arc_warden_tempest_double", "component": "wraith_band", "gear": "power_treads ultimate_scepter dc_spell_prism mjollnir greater_crit satanic"},
    {"prizes": ["clasureme_cloak", "old_pebble", "proximity_mine"], "skill": "arc_warden_spark_wraith", "component": "belt_of_strength", "gear": "power_treads mjollnir hydras_breath dc_trident satanic wind_waker"}
  ],
  axe: [
    {"prizes": ["arcane_bolt", "deploy_turrets"], "skill": "axe_battle_hunger", "component": "bracer", "gear": "phase_boots ultimate_scepter shivas_guard assault ristuls_devotion dc_arcanists_armor"},
    {"prizes": ["unicycle"], "skill": "axe_counter_helix", "component": "buckler", "gear": "phase_boots vanguard ultimate_scepter assault shivas_guard dc_vermillion_robe"}
  ],
  dawnbreaker: [
    {"prizes": ["arcane_bolt", "deploy_turrets", "wisp_spirits"], "skill": "dawnbreaker_celestial_hammer", "component": "bracer", "gear": "phase_boots echo_sabre ultimate_scepter assault shivas_guard dc_arcanists_armor"},
    {"prizes": ["gummy_vitamin", "strygwyrs_tooth"], "skill": "dawnbreaker_luminosity", "component": "gloves", "gear": "power_treads echo_sabre greater_crit assault satanic watchers_gaze"},
    {"prizes": ["supernova", "unicycle"], "skill": "dawnbreaker_fire_wreath", "component": "bracer", "gear": "phase_boots sange_and_yasha assault ultimate_scepter greater_crit satanic"}
  ],
  dazzle: [
    {"prizes": ["gatling_core", "overload", "side_gunner"], "skill": "dazzle_poison_touch", "component": "staff_of_wizardry", "gear": "power_treads ultimate_scepter watchers_gaze greater_crit dc_trident wind_waker"},
    {"prizes": ["shukuchi", "unicycle", "wild_raptors"], "skill": "dazzle_shadow_wave", "component": "headdress", "gear": "guardian_greaves ultimate_scepter octarine_core dc_spell_prism wind_waker dc_arcanists_armor"}
  ],
  invoker: [
    {"prizes": ["healing_ward"], "skill": "invoker_cold_snap", "component": "null_talisman", "gear": "arcane_boots ultimate_scepter octarine_core dc_spell_prism wind_waker shivas_guard"}
  ],
  keeper_of_the_light: [
    {"prizes": ["chaotic_sacrifice", "curiosity", "shadow_wave"], "skill": "keeper_of_the_light_illuminate", "component": "wizard_hat", "gear": "guardian_greaves ultimate_scepter octarine_core dc_timeless_relic wind_waker dc_spell_prism"},
    {"prizes": ["lightning_hands", "overload"], "skill": "keeper_of_the_light_chakra_magic", "component": "point_booster", "gear": "dc_boots_of_bearing ultimate_scepter dc_trident octarine_core dc_spell_prism wind_waker"},
    {"prizes": ["unicycle", "whirling_death"], "skill": "keeper_of_the_light_blinding_light", "component": "fluffy_hat", "gear": "dc_force_boots ultimate_scepter octarine_core dc_arcanists_armor dc_spell_prism wind_waker"}
  ],
  kez: [
    {"prizes": ["shadow_wave"], "skill": "kez_echo_slash", "component": "gloves", "gear": "power_treads ultimate_scepter greater_crit watchers_gaze satanic butterfly"},
    {"prizes": ["trample_hooves", "unicycle"], "skill": "kez_grappling_claw", "component": "gloves", "gear": "power_treads mjollnir greater_crit dc_trident satanic watchers_gaze"}
  ],
  kunkka: [
    {"prizes": ["unicycle"], "skill": "kunkka_x_marks_the_spot", "component": "bracer", "gear": "phase_boots ultimate_scepter octarine_core dc_spell_prism shivas_guard assault"}
  ],
  largo: [
    {"prizes": ["aggrons_lucky_tibia", "stormcrafters_armor"], "skill": "largo_frogstomp", "component": "wizard_hat", "gear": "guardian_greaves ultimate_scepter kaya_and_sange octarine_core shivas_guard bloodstone"},
    {"prizes": ["strygwyrs_tooth", "supernova"], "skill": "largo_dc_catchy_lick", "component": "headdress", "gear": "guardian_greaves kaya_and_sange ultimate_scepter shivas_guard dc_arcanists_armor wind_waker"}
  ],
  marci: [
    {"prizes": ["trample_hooves", "unicycle"], "skill": "marci_companion_run", "component": "gloves", "gear": "power_treads sange_and_yasha ultimate_scepter greater_crit satanic mjollnir"},
    {"prizes": ["chaotic_sacrifice", "wild_raptors"], "skill": "marci_unleash", "component": "gloves", "gear": "power_treads mjollnir greater_crit ultimate_scepter satanic moon_shard"}
  ],
  mars: [
    {"prizes": ["deploy_turrets"], "skill": "mars_gods_rebuke", "component": "bracer", "gear": "phase_boots ultimate_scepter dc_spell_prism octarine_core assault shivas_guard"}
  ],
  mirana: [
    {"prizes": ["clasureme_cloak"], "skill": "mirana_leap", "component": "gloves", "gear": "power_treads mjollnir greater_crit hydras_breath satanic butterfly"}
  ],
  oracle: [
    {"prizes": ["caustic_finale", "frostbite_skull", "curiosity"], "skill": "oracle_fortunes_end", "component": "wizard_hat", "gear": "guardian_greaves octarine_core dc_spell_prism ultimate_scepter dc_trident wind_waker"},
    {"prizes": ["death_ward", "runic_infusion", "supernova"], "skill": "oracle_false_promise", "component": "headdress", "gear": "guardian_greaves octarine_core ultimate_scepter dc_spell_prism wind_waker dc_arcanists_armor"},
    {"prizes": ["sun_beam", "wisp_spirits", "strygwyrs_tooth"], "skill": "oracle_purifying_flames", "component": "void_stone", "gear": "guardian_greaves aether_lens ultimate_scepter octarine_core dc_spell_prism wind_waker"},
    {"prizes": ["shukuchi", "unicycle"], "skill": "oracle_fates_edict", "component": "wind_lace", "gear": "dc_force_boots octarine_core ultimate_scepter dc_spell_prism dc_arcanists_armor wind_waker"}
  ],
  snapfire: [
    {"prizes": ["unicycle"], "skill": "snapfire_scatterblast", "component": "gloves", "gear": "power_treads mjollnir greater_crit hydras_breath watchers_gaze satanic"}
  ],
  spirit_breaker: [
    {"prizes": ["mark", "runic_infusion"], "skill": "spirit_breaker_greater_bash", "component": "bracer", "gear": "phase_boots ultimate_scepter octarine_core dc_trident assault wind_waker"}
  ],
  techies: [
    {"prizes": ["caustic_finale", "clasureme_cloak", "healing_ward"], "skill": "techies_sticky_bomb", "component": "void_stone", "gear": "guardian_greaves octarine_core ultimate_scepter dc_spell_prism dc_timeless_relic wind_waker"},
    {"prizes": ["counter_helix", "old_pebble", "tether", "unicycle"], "skill": "techies_suicide", "component": "fluffy_hat", "gear": "dc_force_boots ultimate_scepter octarine_core shivas_guard bloodstone wind_waker"}
  ],
  ursa: [
    {"prizes": ["gummy_vitamin", "shadow_wave"], "skill": "ursa_overpower", "component": "gloves", "gear": "power_treads bfury greater_crit sange_and_yasha satanic watchers_gaze"},
    {"prizes": ["spectral_prowlers", "unicycle"], "skill": "ursa_earthshock", "component": "gloves", "gear": "power_treads bfury ultimate_scepter greater_crit satanic butterfly"}
  ],
  venomancer: [
    {"prizes": ["oyo_malt_draught", "stormcrafters_armor"], "skill": "venomancer_venomous_gale", "component": "headdress", "gear": "guardian_greaves ultimate_scepter octarine_core bloodstone dc_spell_prism wind_waker"}
  ],
  void_spirit: [
    {"prizes": ["admirals_cutlass", "gummy_vitamin", "moon_glaive"], "skill": "void_spirit_astral_step", "component": "gloves", "gear": "power_treads ultimate_scepter greater_crit dc_trident satanic butterfly"},
    {"prizes": ["oyo_malt_draught"], "skill": "void_spirit_resonant_pulse", "component": "bracer", "gear": "power_treads ultimate_scepter octarine_core dc_spell_prism dc_trident wind_waker"}
  ]
};
