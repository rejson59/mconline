import { fenceBoxes, fullSide } from './fenceShapes';
import { stairShape, stairBoxes } from './buildingShapes';
import { CS } from './constants';

// Tile indices in the texture atlas
export const T = {
  glass_pane_edge: 252, rail_corner: 253,
  fire: 240, soul_fire: 248, campfire_off: 204, campfire_flame: 188, // 8 + 4 + 4 animation tiles and an unlit log, outside entity/pane/rail slots.
  grass_top: 0, grass_side: 1, dirt: 2, stone: 3, cobble: 4, log_side: 5, log_top: 6,
  leaves: 7, planks: 8, sand: 9, water: 10, glass: 11, bedrock: 12, gravel: 13,
  coal_ore: 14, iron_ore: 15, gold_ore: 16, diamond_ore: 17, brick: 18, snow: 19,
  snow_side: 20, cactus_side: 21, cactus_top: 22, birch_side: 23, birch_top: 24,
  birch_leaves: 25, tnt_side: 26, tnt_top: 27, tnt_bottom: 28, glowstone: 29,
  bookshelf: 30, wool_white: 31, wool_red: 32, crafting_top: 33, crafting_side: 34,
  furnace_front: 35, furnace_side: 36, obsidian: 37, stone_bricks: 38, ice: 39,
  tallgrass: 40, flower_red: 41, flower_yellow: 42, wool_blue: 43, wool_green: 44,
  wool_yellow: 45, wool_black: 46, lava: 47, sandstone_side: 48, sandstone_top: 49,
  pumpkin_side: 50, pumpkin_top: 51, pumpkin_face: 52, mossy: 53, clay: 54, torch: 55, sapling: 56, birch_sapling: 57, farmland: 58,
  wheat0: 59, wheat1: 60, wheat2: 61, wheat3: 62, bed_top: 63, bed_side: 64,
  furnace_lit: 65, furnace_top: 175,
  chest_top: 66, chest_side: 67, chest_front: 68, door: 69, door_top: 70,
  ladder: 71, fence: 72, trapdoor: 73, campfire: 74, campfire_side: 75,
  iron_block: 76, gold_block: 77, diamond_block: 78,
  lapis_ore: 79, lapis_block: 80, enchant_top: 81, enchant_side: 82, enchant_bottom: 83,
  sugarcane: 84,
  // 1.6 „Wioska”
  path_top: 85, path_side: 86, hay_top: 87, hay_side: 88, lantern: 89,
  emerald_ore: 90, emerald_block: 91, bell: 92,
  // 1.7 „Nether & Redstone”
  redstone_ore: 93, redstone_block: 94, redstone_torch: 95, redstone_torch_off: 96,
  redstone_lamp: 97, redstone_lamp_on: 98, lever: 99, piston_side: 100, piston_top: 101,
  piston_bottom: 102, sticky_piston_side: 103, slime: 104, observer_top: 105, observer_side: 106,
  observer_bottom: 107, dispenser_front: 108, dispenser_side: 109, note_block: 110,
  netherrack: 111, soul_sand: 112, nether_bricks: 113, quartz_ore: 114, quartz_block: 115,
  quartz_pillar: 116, quartz_chiseled: 117, magma: 118, end_stone: 119, end_bricks: 120,
  purpur_block: 121, purpur_pillar: 122, nether_portal: 123, oak_stairs: 124, cobble_stairs: 125,
  concrete_white: 126, concrete_red: 127, concrete_blue: 128, concrete_green: 129,
  concrete_yellow: 130, concrete_black: 131, terracotta: 132, rail: 133, powered_rail: 134,
  detector_rail: 135, anvil: 136, brewing_top: 137, brewing_side: 138, shroomlight: 139,
  basalt_top: 140, basalt_side: 141, blackstone: 142, soul_soil: 143, crying_obsidian: 144,
  target_top: 145, target_side: 146, honey_block: 147, honeycomb_block: 148,
  mud: 149, acacia_side: 150, acacia_top: 151, jungle_leaves: 152, lily_pad: 153,
  // 2.8.2: akacja ma własne, oliwkowe liście (wcześniej dzieliła kafelek z dżunglą).
  acacia_leaves: 154,
  // 2.21: prawdziwe tekstury modeli latarni i dzwonu z paczki 26.2
  // (dotąd były tam ikony przedmiotów, bo blok był billboardem).
  lantern_block: 155, bell_body: 156,
  // 2.21.1: pozostałe 10 kolorów wełny – gra ma teraz pełną paletę 16 barwników
  // z Minecrafta, a owca strzyżona oddaje wełnę dokładnie swojego koloru.
  wool_orange: 157, wool_magenta: 158, wool_light_blue: 159, wool_lime: 160,
  wool_pink: 161, wool_gray: 162, wool_light_gray: 163, wool_cyan: 164,
  wool_purple: 165, wool_brown: 166,
  // 2.26: `farmland_moist.png` – grządka z wodą w promieniu 4 bloków.
  farmland_moist: 167,
  // 2.29: łóżko 1:1 – siedem brakujących ścian z modelu `template_bed_*`.
  bed_head_north: 168, bed_head_east: 169, bed_head_west: 170,
  bed_foot_up: 171, bed_foot_east: 172, bed_foot_west: 173, bed_foot_south: 174,
  // 4.46: Expanded 16×32 atlas (rows 16–31, tiles 256–511; 0–255 untouched).
  spruce_side: 256, spruce_top: 257, spruce_planks: 258,
  birch_planks: 259,
  dark_oak_side: 260, dark_oak_top: 261, dark_oak_planks: 262,
  cherry_side: 263, cherry_top: 264, cherry_planks: 265, cherry_leaves: 266,
  bamboo_planks: 267,
  crimson_planks: 268, warped_planks: 269,
  deepslate_side: 270, deepslate_top: 271, cobbled_deepslate: 272, deepslate_bricks: 273, deepslate_tiles: 274,
  polished_andesite: 275, polished_diorite: 276, polished_granite: 277,
  polished_blackstone_bricks: 278, mud_bricks: 279,
  prismarine: 280, prismarine_bricks: 281, sea_lantern: 282,
  cut_copper: 283, exposed_copper: 284, oxidized_copper: 285,
  chiseled_stone_bricks: 286, cracked_stone_bricks: 287, smooth_stone: 288,
  concrete_orange: 289, concrete_magenta: 290, concrete_light_blue: 291, concrete_lime: 292,
  concrete_pink: 293, concrete_gray: 294, concrete_cyan: 295, concrete_purple: 296, concrete_brown: 297,
  stained_glass_white: 298, stained_glass_blue: 299, stained_glass_red: 300,
  stained_glass_yellow: 301, stained_glass_lime: 302, stained_glass_purple: 303,
  soul_lantern: 304,
  barrel_top: 305, barrel_side: 306, barrel_bottom: 307,
  moss_block: 308, calcite: 309, tuff: 310, copper_block: 311,
  // 4.48: Signs, Pressure Plates, Redstone Wire & The End
  oak_sign: 312, redstone_dust_off: 313, redstone_dust_on: 314,
  end_portal_frame_top: 315, end_portal_frame_side: 316, end_portal_frame_eye: 317,
  end_portal: 318, dragon_egg: 319,
  // 4.50: Ender Chest & Active Observer
  ender_chest_top: 320, ender_chest_side: 321, ender_chest_front: 322, observer_on: 323,
  // 4.51: Hopper, Repeater, Comparator, Netherite, Beacon, Workstations, Shulker & Jukebox
  hopper_top: 324, hopper_side: 325,
  repeater_off: 326, repeater_on: 327,
  comparator_off: 328, comparator_on: 329,
  ancient_debris_top: 330, ancient_debris_side: 331,
  smithing_top: 332, smithing_side: 333, smithing_front: 334,
  beacon: 335,
  blast_furnace_top: 336, blast_furnace_side: 337, blast_furnace_front: 338,
  smoker_top: 339, smoker_side: 340, smoker_front: 341,
  stonecutter_top: 342, stonecutter_side: 343,
  shulker_top: 344, shulker_side: 345,
  jukebox_top: 346, jukebox_side: 347,
  // 4.52.3: reszta1.14 – bambus, rusztowanie i wykuta lada
  bamboo_stalk: 348,
  scaffolding_top: 349, scaffolding_side: 350,
  lectern_top: 351, lectern_side: 352,
  // 4.52.4: Nether (1.16)
  gilded_blackstone: 353, nether_gold_ore: 354,
  // 4.52.5: Jaskinie i klify (1.17–1.18) – kafelki od355
  copper_ore: 355, deepslate_copper_ore: 356, deepslate_coal_ore: 357,
  deepslate_iron_ore: 358, deepslate_gold_ore: 359, deepslate_diamond_ore: 360,
  deepslate_lapis_ore: 361, deepslate_redstone_ore: 362, deepslate_emerald_ore: 363,
  polished_deepslate: 364, chiseled_deepslate: 365, dripstone_block: 366,
  pointed_dripstone: 367, smooth_basalt: 368, moss_carpet: 369,
  azalea: 370, azalea_leaves: 371, flowering_azalea: 372, glow_lichen: 373,
  cave_vine: 374, cave_vine_berries: 375, tinted_glass: 376, lightning_rod: 377,
  budding_amethyst: 378, amethyst_cluster: 379, raw_copper_block: 380,
  // 4.52.6: Deep Dark (1.19) – rodzina skulków, kafelki od381
  sculk: 381, sculk_vein: 382, sculk_catalyst: 383, sculk_shrieker: 384,
  sculk_sensor: 385, calibrated_sculk_sensor: 386,
  cherry_sapling: 387, suspicious_sand: 388, suspicious_gravel: 389,
  decorated_pot: 390, decorated_pot_top: 391,
} as const;

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, COBBLE: 4, LOG: 5, LEAVES: 6, PLANKS: 7, SAND: 8,
  WATER: 9, GLASS: 10, BEDROCK: 11, GRAVEL: 12, COAL_ORE: 13, IRON_ORE: 14, GOLD_ORE: 15,
  DIAMOND_ORE: 16, BRICK: 17, SNOW: 18, CACTUS: 19, BIRCH_LOG: 20, BIRCH_LEAVES: 21,
  TNT: 22, GLOWSTONE: 23, BOOKSHELF: 24, WOOL_WHITE: 25, WOOL_RED: 26, CRAFTING: 27,
  FURNACE: 28, OBSIDIAN: 29, STONE_BRICKS: 30, ICE: 31, TALLGRASS: 32, FLOWER_RED: 33,
  FLOWER_YELLOW: 34, WOOL_BLUE: 35, WOOL_GREEN: 36, WOOL_YELLOW: 37, WOOL_BLACK: 38,
  LAVA: 39, SANDSTONE: 40, PUMPKIN: 41, MOSSY: 42, CLAY: 43,
  TORCH: 44, SAPLING: 45, BIRCH_SAPLING: 46, FARMLAND: 47,
  CROP0: 48, CROP1: 49, CROP2: 50, CROP3: 51, BED: 52, FURNACE_ON: 53,
  CHEST: 54,
  DOOR_N: 55, DOOR_E: 56, DOOR_S: 57, DOOR_W: 58,
  DOOR_ON: 59, DOOR_OE: 60, DOOR_OS: 61, DOOR_OW: 62,
  LADDER_N: 63, LADDER_E: 64, LADDER_S: 65, LADDER_W: 66,
  FENCE: 67,
  TRAP: 68, TRAP_N: 69, TRAP_E: 70, TRAP_S: 71, TRAP_W: 72,
  CAMPFIRE: 73, LOOT_CHEST: 74,
  DOOR_UN: 75, DOOR_UE: 76, DOOR_US: 77, DOOR_UW: 78,
  DOOR_UON: 79, DOOR_UOE: 80, DOOR_UOS: 81, DOOR_UOW: 82,
  IRON_BLOCK: 83, GOLD_BLOCK: 84, DIAMOND_BLOCK: 85,
  // 1.5 „Zaklęcia“ – new ids are always appended, existing saves keep working
  LAPIS_ORE: 86, LAPIS_BLOCK: 87, ENCHANT: 88, SUGARCANE: 89,
  // 1.6 „Wioska“ – ścieżka, siano, latarnia, szmaragd i dzwon
  PATH: 90, HAY: 91, LANTERN: 92, EMERALD_ORE: 93, EMERALD_BLOCK: 94, BELL: 95,
  // 1.7 „Nether & Redstone“ – nowe bloki zaczynają się od 250, żeby nie kolidować z ID przedmiotów (100–230)
  REDSTONE_ORE: 250, REDSTONE_BLOCK: 251, REDSTONE_TORCH: 252, REDSTONE_TORCH_OFF: 253,
  REDSTONE_LAMP: 254, REDSTONE_LAMP_ON: 255, LEVER: 256, LEVER_ON: 257,
  BUTTON: 258, BUTTON_ON: 259, PISTON: 260, PISTON_HEAD: 261, STICKY_PISTON: 262,
  SLIME_BLOCK: 263, OBSERVER: 264, DISPENSER: 265, NOTE_BLOCK: 266,
  NETHERRACK: 267, SOUL_SAND: 268, NETHER_BRICKS: 269, QUARTZ_ORE: 270,
  QUARTZ_BLOCK: 271, QUARTZ_PILLAR: 272, MAGMA: 273, END_STONE: 274, END_BRICKS: 275,
  PURPUR_BLOCK: 276, PURPUR_PILLAR: 277, NETHER_PORTAL: 278,
  // Schody – 4 kierunki na materiał (N,E,S,W)
  OAK_STAIRS_N: 279, OAK_STAIRS_E: 280, OAK_STAIRS_S: 281, OAK_STAIRS_W: 282,
  COBBLE_STAIRS_N: 283, COBBLE_STAIRS_E: 284, COBBLE_STAIRS_S: 285, COBBLE_STAIRS_W: 286,
  BRICK_STAIRS_N: 287, BRICK_STAIRS_E: 288, BRICK_STAIRS_S: 289, BRICK_STAIRS_W: 290,
  STONE_BRICK_STAIRS_N: 291, STONE_BRICK_STAIRS_E: 292, STONE_BRICK_STAIRS_S: 293, STONE_BRICK_STAIRS_W: 294,
  SANDSTONE_STAIRS_N: 295, SANDSTONE_STAIRS_E: 296, SANDSTONE_STAIRS_S: 297, SANDSTONE_STAIRS_W: 298,
  NETHER_BRICK_STAIRS_N: 299, NETHER_BRICK_STAIRS_E: 300, NETHER_BRICK_STAIRS_S: 301, NETHER_BRICK_STAIRS_W: 302,
  QUARTZ_STAIRS_N: 303, QUARTZ_STAIRS_E: 304, QUARTZ_STAIRS_S: 305, QUARTZ_STAIRS_W: 306,
  // Płyty – dolna i górna
  OAK_SLAB: 307, OAK_SLAB_TOP: 308,
  STONE_SLAB: 309, STONE_SLAB_TOP: 310,
  COBBLE_SLAB: 311, COBBLE_SLAB_TOP: 312,
  BRICK_SLAB: 313, BRICK_SLAB_TOP: 314,
  SANDSTONE_SLAB: 315, SANDSTONE_SLAB_TOP: 316,
  NETHER_BRICK_SLAB: 317, NETHER_BRICK_SLAB_TOP: 318,
  QUARTZ_SLAB: 319, QUARTZ_SLAB_TOP: 320,
  // Beton i inne dekoracyjne
  CONCRETE_WHITE: 321, CONCRETE_RED: 322, CONCRETE_BLUE: 323, CONCRETE_GREEN: 324,
  CONCRETE_YELLOW: 325, CONCRETE_BLACK: 326, TERRACOTTA: 327,
  RAIL: 328, POWERED_RAIL: 329, DETECTOR_RAIL: 330,
  ANVIL: 331, BREWING: 332, SHROOMLIGHT: 333, BASALT: 334, BLACKSTONE: 335,
  SOUL_SOIL: 336, CRYING_OBSIDIAN: 337, TARGET: 338, HONEY_BLOCK: 339, HONEYCOMB_BLOCK: 340,
  // 3.0 biomes: append-only ids preserve existing worlds.
  MUD: 400, ACACIA_LOG: 401, ACACIA_LEAVES: 402, JUNGLE_LEAVES: 403, LILY_PAD: 404,
  // 2.21.1: brakujące kolory wełny (uzupełnienie palety do 16 barwników).
  WOOL_ORANGE: 405, WOOL_MAGENTA: 406, WOOL_LIGHT_BLUE: 407, WOOL_LIME: 408,
  WOOL_PINK: 409, WOOL_GRAY: 410, WOOL_LIGHT_GRAY: 411, WOOL_CYAN: 412,
  WOOL_PURPLE: 413, WOOL_BROWN: 414,
  // 2.26: nawodniona grządka ma własną teksturę (jak `moisture=7` w wanilii).
  // Uwaga: 341–351 to id przedmiotów (cukier, butelki…), dlatego blok dostaje 352.
  FARMLAND_WET: 352,
  // 2.29: łóżko to wreszcie DWA bloki – stopa (52, zgodna ze starymi zapisami)
  // i siedem wariantów kierunku/części. Append-only: stare światy dalej działają.
  BED_E: 415, BED_S: 416, BED_W: 417,
  BED_HEAD_N: 418, BED_HEAD_E: 419, BED_HEAD_S: 420, BED_HEAD_W: 421,
  // 2.29: drzwi z zawiasem po prawej stronie (wanilia: `hinge=right`).
  // Zamknięte dolne, otwarte dolne, zamknięte górne, otwarte górne.
  DOOR_RN: 422, DOOR_ORN: 426, DOOR_URN: 430, DOOR_UORN: 434,
  // 2.32: skrzynia ma kierunek jak `HorizontalDirectionalBlock#FACING`.
  // B.CHEST (54) zostaje wariantem „przód na południe”, więc stare zapisy
  // stoją dokładnie tak, jak stały; nowe stawianie wybiera stronę gracza.
  CHEST_E: 438, CHEST_N: 439, CHEST_W: 440,
  LOOT_CHEST_E: 441, LOOT_CHEST_N: 442, LOOT_CHEST_W: 443,
  // Derived water levels, append-only and excluded from creative inventory.
  WATER_FLOW_1: 444, WATER_FLOW_7: 450, WATER_FALL: 451,
  GLASS_PANE: 452,
  // Persist an isolated rail's east/west axis; old IDs remain north/south.
  RAIL_EW: 453, POWERED_RAIL_EW: 454, DETECTOR_RAIL_EW: 455,
  // Upside-down stairs: seven materials × four directions, append-only.
  OAK_STAIRS_TOP_N: 456, COBBLE_STAIRS_TOP_N: 460, BRICK_STAIRS_TOP_N: 464,
  STONE_BRICK_STAIRS_TOP_N: 468, SANDSTONE_STAIRS_TOP_N: 472,
  NETHER_BRICK_STAIRS_TOP_N: 476, QUARTZ_STAIRS_TOP_N: 480,
  OAK_SLAB_DOUBLE: 484, STONE_SLAB_DOUBLE: 485, COBBLE_SLAB_DOUBLE: 486,
  BRICK_SLAB_DOUBLE: 487, SANDSTONE_SLAB_DOUBLE: 488,
  NETHER_BRICK_SLAB_DOUBLE: 489, QUARTZ_SLAB_DOUBLE: 490,
  FIRE: 491, SOUL_FIRE: 492, CAMPFIRE_OFF: 493,
  // 494–496 are charcoal/raw-metal items. Keep legacy south-facing IDs.
  FURNACE_N: 497, FURNACE_E: 498, FURNACE_W: 499,
  FURNACE_ON_N: 500, FURNACE_ON_E: 501, FURNACE_ON_W: 502,
  // 4.34: append-only states; direction names describe the open panel edge,
  // opposite to Java FACING. Legacy 68–72 retain their saved geometry.
  TRAP_BOTTOM_N: 503, TRAP_BOTTOM_E: 504, TRAP_BOTTOM_S: 505, TRAP_BOTTOM_W: 506,
  TRAP_TOP_N: 507, TRAP_TOP_E: 508, TRAP_TOP_S: 509, TRAP_TOP_W: 510,
  TRAP_OPEN_BOTTOM_N: 511, TRAP_OPEN_BOTTOM_E: 512, TRAP_OPEN_BOTTOM_S: 513, TRAP_OPEN_BOTTOM_W: 514,
  TRAP_OPEN_TOP_N: 515, TRAP_OPEN_TOP_E: 516, TRAP_OPEN_TOP_S: 517, TRAP_OPEN_TOP_W: 518,
  // 4.46: Expanded building palette (append-only IDs 519–572, below item range 600+).
  SPRUCE_LOG: 519, SPRUCE_PLANKS: 520, BIRCH_PLANKS: 521,
  DARK_OAK_LOG: 522, DARK_OAK_PLANKS: 523,
  CHERRY_LOG: 524, CHERRY_PLANKS: 525, CHERRY_LEAVES: 526,
  BAMBOO_PLANKS: 527, CRIMSON_PLANKS: 528, WARPED_PLANKS: 529,
  DEEPSLATE: 530, COBBLED_DEEPSLATE: 531, DEEPSLATE_BRICKS: 532, DEEPSLATE_TILES: 533,
  POLISHED_ANDESITE: 534, POLISHED_DIORITE: 535, POLISHED_GRANITE: 536,
  POLISHED_BLACKSTONE_BRICKS: 537, MUD_BRICKS: 538,
  PRISMARINE: 539, PRISMARINE_BRICKS: 540, SEA_LANTERN: 541,
  CUT_COPPER: 542, EXPOSED_COPPER: 543, OXIDIZED_COPPER: 544,
  CHISELED_STONE_BRICKS: 545, CRACKED_STONE_BRICKS: 546, SMOOTH_STONE: 547,
  CONCRETE_ORANGE: 548, CONCRETE_MAGENTA: 549, CONCRETE_LIGHT_BLUE: 550, CONCRETE_LIME: 551,
  CONCRETE_PINK: 552, CONCRETE_GRAY: 553, CONCRETE_CYAN: 554, CONCRETE_PURPLE: 555, CONCRETE_BROWN: 556,
  WHITE_STAINED_GLASS: 557, BLUE_STAINED_GLASS: 558, RED_STAINED_GLASS: 559,
  YELLOW_STAINED_GLASS: 560, LIME_STAINED_GLASS: 561, PURPLE_STAINED_GLASS: 562,
  SOUL_LANTERN: 563, BARREL: 564, MOSS_BLOCK: 565, CALCITE: 566, TUFF: 567,
  WHITE_CARPET: 568, RED_CARPET: 569, BLUE_CARPET: 570, GREEN_CARPET: 571, YELLOW_CARPET: 572,
  COPPER_BLOCK: 573,
  // 4.48: Placeable custom signs, pressure plates, redstone dust wire & The End blocks (574–584).
  OAK_SIGN: 574,
  OAK_PRESSURE_PLATE: 575, OAK_PRESSURE_PLATE_ON: 576,
  STONE_PRESSURE_PLATE: 577, STONE_PRESSURE_PLATE_ON: 578,
  REDSTONE_WIRE: 579, REDSTONE_WIRE_ON: 580,
  END_PORTAL_FRAME: 581, END_PORTAL_FRAME_EYE: 582,
  END_PORTAL: 583, DRAGON_EGG: 584,
  // 4.50: Ender Chest & Active Observer
  ENDER_CHEST: 585, OBSERVER_ON: 586,
  // 4.51: Hopper, Repeater, Comparator, Netherite, Beacon, Workstations, Shulker & Jukebox
  HOPPER: 587, REPEATER: 588, REPEATER_ON: 589, COMPARATOR: 590, COMPARATOR_ON: 591,
  ANCIENT_DEBRIS: 592, SMITHING_TABLE: 593, BEACON: 594,
  BLAST_FURNACE: 595, SMOKER: 596, STONECUTTER: 597, SHULKER_BOX: 598, JUKEBOX: 599,
  // 4.52.3: reszta1.14. UWAGA: bloki i itemy dzielą jedną przestrzeń ID,
  // a itemy złota zajmują600-643, więc nowe bloki startują od644.
  BAMBOO: 644, SCAFFOLDING: 645, LECTERN: 646,
  // 4.52.4: Nether (1.16) – za itemami (do643)
  GILDED_BLACKSTONE: 647, NETHER_GOLD_ORE: 648,
  // 4.52.5 — Minecraft 1.17–1.18 „Jaskinie i klify" (append-only; ID od649)
  COPPER_ORE: 649, DEEPSLATE_COPPER_ORE: 650, DEEPSLATE_COAL_ORE: 651,
  DEEPSLATE_IRON_ORE: 652, DEEPSLATE_GOLD_ORE: 653, DEEPSLATE_DIAMOND_ORE: 654,
  DEEPSLATE_LAPIS_ORE: 655, DEEPSLATE_REDSTONE_ORE: 656, DEEPSLATE_EMERALD_ORE: 657,
  POLISHED_DEEPSLATE: 658, CHISELED_DEEPSLATE: 659, DRIPSTONE_BLOCK: 660,
  POINTED_DRIPSTONE: 661, SMOOTH_BASALT: 662, MOSS_CARPET: 663,
  AZALEA: 664, AZALEA_LEAVES: 665, FLOWERING_AZALEA: 666, GLOW_LICHEN: 667,
  CAVE_VINE: 668, CAVE_VINE_BERRIES: 669, TINTED_GLASS: 670, LIGHTNING_ROD: 671,
  BUDDING_AMETHYST: 672, AMETHYST_CLUSTER: 673, RAW_COPPER_BLOCK: 674,
  // 4.52.6 — Minecraft1.19 „Deep Dark" (append-only; ID od678)
  SCULK: 678, SCULK_VEIN: 679, SCULK_CATALYST: 680, SCULK_SHRIEKER: 681,
  SCULK_SENSOR: 682, CALIBRATED_SCULK_SENSOR: 683,
  // 4.52.7 Minecraft1.20 „Ślady i opowieści" (append-only; ID od684)
  CHERRY_SAPLING: 684, SUSPICIOUS_SAND: 685, SUSPICIOUS_GRAVEL: 686,
  DECORATED_POT: 687,
} as const;

export type RenderType =
  | 'cube' | 'cross' | 'liquid' | 'slab' | 'stairs' | 'portal' | 'rail'
  | 'cactus' | 'bed' | 'fence' | 'torch' | 'lily' | 'chest'
  | 'lantern' | 'bell' | 'brewing' | 'pane' | 'fire';

export interface BlockDef {
  id: number;
  name: string;
  top: number;
  bottom: number;
  side: number;
  front?: number;
  solid: boolean;
  opaque: boolean;
  layer: 0 | 1 | 2; // 0 opaque, 1 cutout, 2 transparent
  render: RenderType;
  hardness: number; // -1 unbreakable
  drop: number; // -1 = nothing, otherwise block id
  sound: 'stone' | 'wood' | 'grass' | 'sand' | 'glass' | 'cloth' | 'slime' | 'metal';
}

const defs: BlockDef[] = [];

function def(
  id: number,
  name: string,
  tiles: number | [number, number, number] | [number, number, number, number],
  opts: Partial<BlockDef> = {}
) {
  const t = typeof tiles === 'number' ? [tiles, tiles, tiles] : tiles;
  defs[id] = {
    id,
    name,
    top: t[0],
    bottom: t[1],
    side: t[2],
    front: t[3],
    solid: true,
    opaque: true,
    layer: 0,
    render: 'cube',
    hardness: 1,
    drop: id,
    sound: 'stone',
    ...opts,
  };
}

def(B.AIR, 'Powietrze', 0, { solid: false, opaque: false, hardness: 0, drop: -1 });
def(B.GRASS, 'Blok trawy', [T.grass_top, T.dirt, T.grass_side], { hardness: 0.6, drop: B.DIRT, sound: 'grass' });
def(B.DIRT, 'Ziemia', T.dirt, { hardness: 0.5, sound: 'grass' });
def(B.STONE, 'Kamień', T.stone, { hardness: 1.5, drop: B.COBBLE });
def(B.COBBLE, 'Bruk', T.cobble, { hardness: 2 });
def(B.LOG, 'Pień dębu', [T.log_top, T.log_top, T.log_side], { hardness: 2, sound: 'wood' });
// 2.8.1: liście są pełne (bez dziur) – korona nie prześwituje i nie ma
// wewnętrznych, czarnych ścianek. Tekstura jest zagęszczana w `textures.ts`.
def(B.LEAVES, 'Liście dębu', T.leaves, { opaque: true, layer: 1, hardness: 0.2, drop: -1, sound: 'grass' });
def(B.PLANKS, 'Deski dębowe', T.planks, { hardness: 2, sound: 'wood' });
def(B.SAND, 'Piasek', T.sand, { hardness: 0.5, sound: 'sand' });
def(B.WATER, 'Woda', T.water, { solid: false, opaque: false, layer: 2, render: 'liquid', hardness: -1, drop: -1 });
for (let id = B.WATER_FLOW_1 as number; id <= B.WATER_FALL; id++) {
  def(id, 'Płynąca woda', T.water, { solid: false, opaque: false, layer: 2, render: 'liquid', hardness: -1, drop: -1 });
}
def(B.GLASS, 'Szkło', T.glass, { opaque: false, layer: 1, hardness: 0.3, drop: -1, sound: 'glass' });
def(B.GLASS_PANE, 'Szyba', [T.glass_pane_edge, T.glass_pane_edge, T.glass], { opaque: false, layer: 1, hardness: 0.3, drop: -1, sound: 'glass', render: 'pane' });
def(B.BEDROCK, 'Skała macierzysta', T.bedrock, { hardness: -1, drop: -1 });
def(B.GRAVEL, 'Żwir', T.gravel, { hardness: 0.6, sound: 'sand' });
def(B.COAL_ORE, 'Ruda węgla', T.coal_ore, { hardness: 3 });
def(B.IRON_ORE, 'Ruda żelaza', T.iron_ore, { hardness: 3 });
def(B.GOLD_ORE, 'Ruda złota', T.gold_ore, { hardness: 3 });
def(B.DIAMOND_ORE, 'Ruda diamentu', T.diamond_ore, { hardness: 3 });
def(B.BRICK, 'Cegły', T.brick, { hardness: 2 });
def(B.SNOW, 'Blok śniegu', [T.snow, T.dirt, T.snow_side], { hardness: 0.2, drop: B.DIRT, sound: 'cloth' });
// 2.20: wanilia rysuje kaktusa jako bryłę 14/16 (bez 1 px marginesu). Pełny
// sześcian z wycinaną alfą wyglądał jak cztery krzyżujące się billboardy.
def(B.CACTUS, 'Kaktus', [T.cactus_top, T.cactus_top, T.cactus_side], { opaque: false, layer: 1, hardness: 0.4, sound: 'cloth', render: 'cactus' });
def(B.BIRCH_LOG, 'Pień brzozy', [T.birch_top, T.birch_top, T.birch_side], { hardness: 2, sound: 'wood' });
def(B.BIRCH_LEAVES, 'Liście brzozy', T.birch_leaves, { opaque: true, layer: 1, hardness: 0.2, drop: -1, sound: 'grass' });
def(B.TNT, 'TNT', [T.tnt_top, T.tnt_bottom, T.tnt_side], { hardness: 0, sound: 'grass' });
def(B.GLOWSTONE, 'Jasnogłaz', T.glowstone, { hardness: 0.3, sound: 'glass' });
def(B.BOOKSHELF, 'Biblioteczka', [T.planks, T.planks, T.bookshelf], { hardness: 1.5, sound: 'wood' });
def(B.WOOL_WHITE, 'Biała wełna', T.wool_white, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_RED, 'Czerwona wełna', T.wool_red, { hardness: 0.8, sound: 'cloth' });
def(B.CRAFTING, 'Stół rzemieślniczy', [T.crafting_top, T.planks, T.crafting_side], { hardness: 2.5, sound: 'wood' });
def(B.FURNACE, 'Piec', [T.furnace_top, T.furnace_top, T.furnace_side, T.furnace_front], { hardness: 3.5 });
def(B.OBSIDIAN, 'Obsydian', T.obsidian, { hardness: 50 });
def(B.CRYING_OBSIDIAN, 'Płaczący obsydian', T.crying_obsidian, { hardness: 50 });
def(B.STONE_BRICKS, 'Kamienne cegły', T.stone_bricks, { hardness: 1.5 });
def(B.ICE, 'Lód', T.ice, { opaque: false, layer: 2, hardness: 0.5, drop: -1, sound: 'glass' });
def(B.TALLGRASS, 'Wysoka trawa', T.tallgrass, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, drop: -1, sound: 'grass' });
def(B.FLOWER_RED, 'Mak', T.flower_red, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, sound: 'grass' });
def(B.FLOWER_YELLOW, 'Mniszek', T.flower_yellow, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, sound: 'grass' });
def(B.WOOL_BLUE, 'Niebieska wełna', T.wool_blue, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_GREEN, 'Zielona wełna', T.wool_green, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_YELLOW, 'Żółta wełna', T.wool_yellow, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_BLACK, 'Czarna wełna', T.wool_black, { hardness: 0.8, sound: 'cloth' });
// 2.21.1: pełna paleta wełny – kolory dokładnie jak barwniki w grze.
def(B.WOOL_ORANGE, 'Pomarańczowa wełna', T.wool_orange, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_MAGENTA, 'Karmazynowa wełna', T.wool_magenta, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_LIGHT_BLUE, 'Jasnoniebieska wełna', T.wool_light_blue, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_LIME, 'Jasnozielona wełna', T.wool_lime, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_PINK, 'Różowa wełna', T.wool_pink, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_GRAY, 'Szara wełna', T.wool_gray, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_LIGHT_GRAY, 'Jasnoszara wełna', T.wool_light_gray, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_CYAN, 'Turkusowa wełna', T.wool_cyan, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_PURPLE, 'Fioletowa wełna', T.wool_purple, { hardness: 0.8, sound: 'cloth' });
def(B.WOOL_BROWN, 'Brązowa wełna', T.wool_brown, { hardness: 0.8, sound: 'cloth' });
def(B.LAVA, 'Lawa', T.lava, { solid: false, opaque: false, layer: 2, render: 'liquid', hardness: -1, drop: -1 });
def(B.SANDSTONE, 'Piaskowiec', [T.sandstone_top, T.sandstone_top, T.sandstone_side], { hardness: 0.8 });
def(B.PUMPKIN, 'Dynia', [T.pumpkin_top, T.pumpkin_top, T.pumpkin_side, T.pumpkin_face], { hardness: 1, sound: 'wood' });
def(B.MOSSY, 'Zamszony bruk', T.mossy, { hardness: 2 });
def(B.CLAY, 'Glina', T.clay, { hardness: 0.6, sound: 'sand' });
def(B.TORCH, 'Pochodnia', T.torch, { solid: false, opaque: false, layer: 1, render: 'torch', hardness: 0, sound: 'wood' });
def(B.SAPLING, 'Sadzonka dębu', T.sapling, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, sound: 'grass' });
def(B.BIRCH_SAPLING, 'Sadzonka brzozy', T.birch_sapling, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, sound: 'grass' });
def(B.FARMLAND, 'Grządka', [T.farmland, T.dirt, T.dirt], { hardness: 0.6, drop: B.DIRT, sound: 'grass' });
// 2.26: grządka nawodniona (woda w promieniu 4 bloków) – własna tekstura i
// szybszy wzrost roślin, tak jak `moisture=7` w Minecrafcie.
def(B.FARMLAND_WET, 'Grządka (nawodniona)', [T.farmland_moist, T.dirt, T.dirt], { hardness: 0.6, drop: B.DIRT, sound: 'grass' });
def(B.CROP0, 'Kiełki pszenicy', T.wheat0, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, drop: -1, sound: 'grass' });
def(B.CROP1, 'Młoda pszenica', T.wheat1, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, drop: -1, sound: 'grass' });
def(B.CROP2, 'Pszenica', T.wheat2, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, drop: -1, sound: 'grass' });
def(B.CROP3, 'Dojrzała pszenica', T.wheat3, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, drop: -1, sound: 'grass' });
// 2.20: łóżko to niska bryła (9/16), a nie pełny sześcian – wcześniej
// wyglądało jak skrzynia z czerwonym wiekiem.
// 2.29: łóżko jak w 26.2 – dwa bloki (stopa + wezgłowie) i cztery kierunki.
// B.BED (52) zostaje stopą zwróconą na północ, więc stare zapisy dalej stoją.
const BED_FACES: [number, string][] = [
  [B.BED, 'Łóżko'], [B.BED_E, 'Łóżko (wschód)'], [B.BED_S, 'Łóżko (południe)'], [B.BED_W, 'Łóżko (zachód)'],
  [B.BED_HEAD_N, 'Łóżko – wezgłowie'], [B.BED_HEAD_E, 'Łóżko – wezgłowie (wschód)'],
  [B.BED_HEAD_S, 'Łóżko – wezgłowie (południe)'], [B.BED_HEAD_W, 'Łóżko – wezgłowie (zachód)'],
];
for (const [id, name] of BED_FACES) {
  def(id, name, [T.bed_top, T.bed_side, T.bed_head_east], {
    // Boki materaca mają przezroczyste marginesy (tak jak w paczce), więc
    // łóżko musi trafić na warstwę z wycinaniem alfy.
    hardness: 0.2, sound: 'cloth', render: 'bed', opaque: false, layer: 1, drop: B.BED,
  });
}
def(B.FURNACE_ON, 'Rozpalony piec', [T.furnace_top, T.furnace_top, T.furnace_side, T.furnace_lit], { hardness: 3.5, drop: B.FURNACE });
for (const [id, lit] of [[B.FURNACE_N,false],[B.FURNACE_E,false],[B.FURNACE_W,false],
  [B.FURNACE_ON_N,true],[B.FURNACE_ON_E,true],[B.FURNACE_ON_W,true]] as const) {
  const direction = ['północ','wschód','południe','zachód'][furnaceFacing(id)];
  def(id, `${lit ? 'Rozpalony piec' : 'Piec'} (${direction})`, [T.furnace_top,T.furnace_top,T.furnace_side,lit ? T.furnace_lit : T.furnace_front], {hardness:3.5,drop:B.FURNACE});
}
const FACE_PL = ['północ', 'wschód', 'południe', 'zachód'];
def(B.CHEST, 'Skrzynia', [T.chest_top, T.chest_front, T.chest_side, T.chest_front], { hardness: 2.5, sound: 'wood', render: 'chest' });
def(B.LOOT_CHEST, 'Stara skrzynia', [T.chest_top, T.chest_front, T.chest_side, T.chest_front], { hardness: 2.5, sound: 'wood', drop: B.CHEST, render: 'chest' });
// 2.32: skrzynia odwrócona w pozostałe trzy strony (przód ku graczowi).
for (const [i, id] of [B.CHEST_E, B.CHEST_N, B.CHEST_W].entries()) {
  def(id, `Skrzynia (przód na ${FACE_PL[i + 1]})`, [T.chest_top, T.chest_front, T.chest_side, T.chest_front], { hardness: 2.5, sound: 'wood', drop: B.CHEST, render: 'chest' });
}
for (const [i, id] of [B.LOOT_CHEST_E, B.LOOT_CHEST_N, B.LOOT_CHEST_W].entries()) {
  def(id, `Stara skrzynia (przód na ${FACE_PL[i + 1]})`, [T.chest_top, T.chest_front, T.chest_side, T.chest_front], { hardness: 2.5, sound: 'wood', drop: B.CHEST, render: 'chest' });
}
for (let i = 0; i < 4; i++) {
  def(B.DOOR_N + i, i === 0 ? 'Drzwi' : `Drzwi (${FACE_PL[i]})`, T.door, { hardness: 3, sound: 'wood', drop: B.DOOR_N, opaque: false, layer: 1 });
  // 2.29: otwarte drzwi nie są już „dziurą” – obrócona płyta nadal blokuje,
  // a przejście jest tam, gdzie naprawdę jest (przez ościeżnicę).
  def(B.DOOR_ON + i, `Otwarte drzwi (${FACE_PL[i]})`, T.door, { hardness: 3, sound: 'wood', drop: B.DOOR_N, opaque: false, layer: 1 });
  def(B.DOOR_UN + i, i === 0 ? 'Górne drzwi' : `Górne drzwi (${FACE_PL[i]})`, T.door_top, { hardness: 3, sound: 'wood', drop: -1, opaque: false, layer: 1 });
  def(B.DOOR_UON + i, `Otwarte górne drzwi (${FACE_PL[i]})`, T.door_top, { hardness: 3, sound: 'wood', drop: -1, opaque: false, layer: 1 });
  // 2.29: ten sam blok, tylko zawias po prawej – w wanilii nie ma osobnego
  // id, ale nasz świat jest płaski (jedna liczba na kratkę), więc dokładamy
  // cztery warianty.
  def(B.DOOR_RN + i, `Drzwi (zawias z prawej, ${FACE_PL[i]})`, T.door, { hardness: 3, sound: 'wood', drop: B.DOOR_N, opaque: false, layer: 1 });
  def(B.DOOR_ORN + i, `Otwarte drzwi (zawias z prawej, ${FACE_PL[i]})`, T.door, { hardness: 3, sound: 'wood', drop: B.DOOR_N, opaque: false, layer: 1 });
  def(B.DOOR_URN + i, `Górne drzwi (zawias z prawej, ${FACE_PL[i]})`, T.door_top, { hardness: 3, sound: 'wood', drop: -1, opaque: false, layer: 1 });
  def(B.DOOR_UORN + i, `Otwarte górne drzwi (zawias z prawej, ${FACE_PL[i]})`, T.door_top, { hardness: 3, sound: 'wood', drop: -1, opaque: false, layer: 1 });
  def(B.LADDER_N + i, i === 0 ? 'Drabina' : `Drabina (${FACE_PL[i]})`, T.ladder, { solid: false, opaque: false, layer: 1, hardness: 0.4, sound: 'wood', drop: B.LADDER_N });
  def(B.TRAP_N + i, `Otwarty właz (${FACE_PL[i]})`, T.trapdoor, { hardness: 3, sound: 'wood', drop: B.TRAP, opaque: false, layer: 1 });
}
def(B.TRAP, 'Właz', T.trapdoor, { hardness: 3, sound: 'wood', opaque: false, layer: 1 });
for (let state = 0; state < 16; state++) {
  def(B.TRAP_BOTTOM_N + state, `Właz (${FACE_PL[state % 4]}, ${state & 4 ? 'górny' : 'dolny'}${state & 8 ? ', otwarty' : ''})`,
    T.trapdoor, { hardness: 3, sound: 'wood', opaque: false, drop: B.TRAP, layer: 1 });
}
def(B.FENCE, 'Płot', T.planks, { opaque: false, layer: 1, hardness: 2, sound: 'wood', render: 'fence' });
def(B.CAMPFIRE, 'Ognisko', [T.campfire, T.campfire_side, T.campfire_side], { hardness: 2, sound: 'wood', opaque: false, layer: 1 });
def(B.CAMPFIRE_OFF, 'Zgaszone ognisko', T.campfire_off, { hardness: 2, sound: 'wood', opaque: false, layer: 1, drop: B.CAMPFIRE });
def(B.FIRE, 'Ogień', T.fire, { solid: false, opaque: false, layer: 1, render: 'fire', hardness: 0, drop: -1 });
def(B.SOUL_FIRE, 'Ogień dusz', T.soul_fire, { solid: false, opaque: false, layer: 1, render: 'fire', hardness: 0, drop: -1 });
def(B.IRON_BLOCK, 'Blok żelaza', T.iron_block, { hardness: 5, sound: 'metal' });
def(B.GOLD_BLOCK, 'Blok złota', T.gold_block, { hardness: 3, sound: 'metal' });
def(B.DIAMOND_BLOCK, 'Blok diamentu', T.diamond_block, { hardness: 5, sound: 'stone' });
// 1.5 „Zaklęcia“: lapis, enchanting table, sugar cane
def(B.LAPIS_ORE, 'Ruda lazurytu', T.lapis_ore, { hardness: 3, drop: -1 });
def(B.LAPIS_BLOCK, 'Blok lazurytu', T.lapis_block, { hardness: 3, sound: 'stone' });
def(B.ENCHANT, 'Stół zaklęć', [T.enchant_top, T.enchant_bottom, T.enchant_side], { hardness: 5, sound: 'stone', opaque: false, layer: 1 });
def(B.SUGARCANE, 'Trzcina cukrowa', T.sugarcane, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, sound: 'grass' });
// 1.6 „Wioska“: ścieżki, siano, latarnie, szmaragd i dzwon
def(B.PATH, 'Ścieżka', [T.path_top, T.dirt, T.path_side], { hardness: 0.65, drop: B.DIRT, sound: 'grass' });
def(B.HAY, 'Bela siana', [T.hay_top, T.hay_top, T.hay_side], { hardness: 0.5, sound: 'grass' });
// 2.20: latarnia i dzwon to sprite'y z ikon przedmiotów – jako pełne
// sześciany dawały czarne kostki z żółtym środkiem.
def(B.LANTERN, 'Latarnia', T.lantern_block, { hardness: 3.5, solid: false, opaque: false, layer: 1, render: 'lantern', sound: 'metal', drop: B.LANTERN });
def(B.EMERALD_ORE, 'Ruda szmaragdu', T.emerald_ore, { hardness: 3 });
def(B.EMERALD_BLOCK, 'Blok szmaragdu', T.emerald_block, { hardness: 5 });
def(B.BELL, 'Dzwon', T.bell, { hardness: 5, solid: false, opaque: false, layer: 1, render: 'bell', sound: 'metal' });
// 1.7 „Nether & Redstone“
def(B.REDSTONE_ORE, 'Ruda czerwonego kamienia', T.redstone_ore, { hardness: 3, drop: -1 });
def(B.REDSTONE_BLOCK, 'Blok czerwonego kamienia', T.redstone_block, { hardness: 5 });
def(B.REDSTONE_TORCH, 'Pochodnia redstone', T.redstone_torch, { solid: false, opaque: false, layer: 1, render: 'torch', hardness: 0, sound: 'wood' });
def(B.REDSTONE_TORCH_OFF, 'Zgaszona pochodnia redstone', T.redstone_torch_off, { solid: false, opaque: false, layer: 1, render: 'torch', hardness: 0, sound: 'wood', drop: B.REDSTONE_TORCH });
def(B.REDSTONE_LAMP, 'Lampa redstone', T.redstone_lamp, { hardness: 0.3, sound: 'glass' });
def(B.REDSTONE_LAMP_ON, 'Zapalona lampa redstone', T.redstone_lamp_on, { hardness: 0.3, sound: 'glass', drop: B.REDSTONE_LAMP });
def(B.LEVER, 'Dźwignia (wył)', T.lever, { solid: false, opaque: false, layer: 1, hardness: 0.5, sound: 'stone' });
def(B.LEVER_ON, 'Dźwignia (wł)', T.lever, { solid: false, opaque: false, layer: 1, hardness: 0.5, sound: 'stone', drop: B.LEVER });
def(B.BUTTON, 'Przycisk', T.stone, { solid: false, opaque: false, layer: 1, hardness: 0.5, sound: 'stone' });
def(B.BUTTON_ON, 'Przycisk (wciśnięty)', T.stone, { solid: false, opaque: false, layer: 1, hardness: 0.5, sound: 'stone', drop: B.BUTTON });
def(B.PISTON, 'Tłok', [T.piston_top, T.piston_bottom, T.piston_side, T.piston_top], { hardness: 1.5, sound: 'stone' });
def(B.PISTON_HEAD, 'Głowica tłoka', T.piston_top, { hardness: 1.5, sound: 'stone', drop: -1, solid: false });
def(B.STICKY_PISTON, 'Lepki tłok', [T.piston_top, T.piston_bottom, T.sticky_piston_side, T.piston_top], { hardness: 1.5, sound: 'stone' });
def(B.SLIME_BLOCK, 'Blok szlamu', T.slime, { hardness: 0, sound: 'slime', opaque: false, layer: 2 });
def(B.OBSERVER, 'Obserwator', [T.observer_top, T.observer_bottom, T.observer_side, T.observer_top], { hardness: 3, sound: 'stone' });
def(B.DISPENSER, 'Dozownik', [T.dispenser_side, T.dispenser_side, T.dispenser_side, T.dispenser_front], { hardness: 3.5 });
def(B.NOTE_BLOCK, 'Blok dźwiękowy', T.note_block, { hardness: 0.8, sound: 'wood' });
def(B.NETHERRACK, 'Netherrack', T.netherrack, { hardness: 0.4, sound: 'stone' });
def(B.SOUL_SAND, 'Piasek dusz', T.soul_sand, { hardness: 0.5, sound: 'sand' });
def(B.NETHER_BRICKS, 'Cegły netherowe', T.nether_bricks, { hardness: 2 });
def(B.QUARTZ_ORE, 'Ruda kwarcu', T.quartz_ore, { hardness: 3, drop: -1 });
def(B.QUARTZ_BLOCK, 'Blok kwarcu', T.quartz_block, { hardness: 0.8 });
def(B.QUARTZ_PILLAR, 'Filar kwarcowy', [T.quartz_pillar, T.quartz_pillar, T.quartz_block], { hardness: 0.8 });
def(B.MAGMA, 'Blok magmy', T.magma, { hardness: 0.5, sound: 'stone' });
def(B.END_STONE, 'Kamień Endu', T.end_stone, { hardness: 3 });
def(B.END_BRICKS, 'Cegły Endu', T.end_bricks, { hardness: 3 });
def(B.PURPUR_BLOCK, 'Purpur', T.purpur_block, { hardness: 1.5 });
def(B.PURPUR_PILLAR, 'Filar purpuru', [T.purpur_pillar, T.purpur_pillar, T.purpur_block], { hardness: 1.5 });
def(B.NETHER_PORTAL, 'Portal Netheru', T.nether_portal, { solid: false, opaque: false, layer: 2, render: 'portal', hardness: -1, drop: -1, sound: 'glass' });
// Schody – każdy kierunek to osobny ID
for (let i = 0; i < 4; i++) {
  def(B.OAK_STAIRS_N + i, i === 0 ? 'Dębowe schody' : `Dębowe schody (${FACE_PL[i]})`, T.oak_stairs, { hardness: 2, sound: 'wood', drop: B.OAK_STAIRS_N, render: 'stairs' as any });
  def(B.COBBLE_STAIRS_N + i, i === 0 ? 'Brukowe schody' : `Brukowe schody (${FACE_PL[i]})`, T.cobble, { hardness: 2, drop: B.COBBLE_STAIRS_N, render: 'stairs' as any });
  def(B.BRICK_STAIRS_N + i, i === 0 ? 'Ceglane schody' : `Ceglane schody (${FACE_PL[i]})`, T.brick, { hardness: 2, drop: B.BRICK_STAIRS_N, render: 'stairs' as any });
  def(B.STONE_BRICK_STAIRS_N + i, i === 0 ? 'Schody z kamiennych cegieł' : `Schody z kamiennych cegieł (${FACE_PL[i]})`, T.stone_bricks, { hardness: 1.5, drop: B.STONE_BRICK_STAIRS_N, render: 'stairs' as any });
  def(B.SANDSTONE_STAIRS_N + i, i === 0 ? 'Schody z piaskowca' : `Schody z piaskowca (${FACE_PL[i]})`, T.sandstone_top, { hardness: 0.8, drop: B.SANDSTONE_STAIRS_N, render: 'stairs' as any });
  def(B.NETHER_BRICK_STAIRS_N + i, i === 0 ? 'Schody z netherowych cegieł' : `Schody z netherowych cegieł (${FACE_PL[i]})`, T.nether_bricks, { hardness: 2, drop: B.NETHER_BRICK_STAIRS_N, render: 'stairs' as any });
  def(B.QUARTZ_STAIRS_N + i, i === 0 ? 'Kwarcowe schody' : `Kwarcowe schody (${FACE_PL[i]})`, T.quartz_block, { hardness: 0.8, drop: B.QUARTZ_STAIRS_N, render: 'stairs' as any });
}
// Płyty
for (let offset=0;offset<28;offset++) {
  const original=defs[B.OAK_STAIRS_N+offset];
  def(B.OAK_STAIRS_TOP_N+offset,original.name+' (górne)',[original.top,original.bottom,original.side],
    {render:'stairs',hardness:original.hardness,sound:original.sound,drop:original.drop});
}

def(B.OAK_SLAB, 'Dębowa płyta', T.planks, { hardness: 2, sound: 'wood', render: 'slab' as any });
def(B.OAK_SLAB_TOP, 'Dębowa płyta (górna)', T.planks, { hardness: 2, sound: 'wood', drop: B.OAK_SLAB, render: 'slab' as any, solid: true, opaque: false, layer: 1 });
def(B.STONE_SLAB, 'Kamienna płyta', T.stone, { hardness: 2, render: 'slab' as any });
def(B.STONE_SLAB_TOP, 'Kamienna płyta (górna)', T.stone, { hardness: 2, drop: B.STONE_SLAB, render: 'slab' as any, solid: true, opaque: false, layer: 1 });
def(B.COBBLE_SLAB, 'Brukowa płyta', T.cobble, { hardness: 2, render: 'slab' as any });
def(B.COBBLE_SLAB_TOP, 'Brukowa płyta (górna)', T.cobble, { hardness: 2, drop: B.COBBLE_SLAB, render: 'slab' as any, solid: true, opaque: false, layer: 1 });
def(B.BRICK_SLAB, 'Ceglana płyta', T.brick, { hardness: 2, render: 'slab' as any });
def(B.BRICK_SLAB_TOP, 'Ceglana płyta (górna)', T.brick, { hardness: 2, drop: B.BRICK_SLAB, render: 'slab' as any, solid: true, opaque: false, layer: 1 });
def(B.SANDSTONE_SLAB, 'Płyta z piaskowca', T.sandstone_top, { hardness: 0.8, render: 'slab' as any });
def(B.SANDSTONE_SLAB_TOP, 'Płyta z piaskowca (górna)', T.sandstone_top, { hardness: 0.8, drop: B.SANDSTONE_SLAB, render: 'slab' as any, solid: true, opaque: false, layer: 1 });
def(B.NETHER_BRICK_SLAB, 'Płyta z netherowych cegieł', T.nether_bricks, { hardness: 2, render: 'slab' as any });
def(B.NETHER_BRICK_SLAB_TOP, 'Płyta z netherowych cegieł (górna)', T.nether_bricks, { hardness: 2, drop: B.NETHER_BRICK_SLAB, render: 'slab' as any, solid: true, opaque: false, layer: 1 });
def(B.QUARTZ_SLAB, 'Kwarcowa płyta', T.quartz_block, { hardness: 0.8, render: 'slab' as any });
def(B.QUARTZ_SLAB_TOP, 'Kwarcowa płyta (górna)', T.quartz_block, { hardness: 0.8, drop: B.QUARTZ_SLAB, render: 'slab' as any, solid: true, opaque: false, layer: 1 });
// Beton
def(B.CONCRETE_WHITE, 'Biały beton', T.concrete_white, { hardness: 1.8 });
def(B.CONCRETE_RED, 'Czerwony beton', T.concrete_red, { hardness: 1.8 });
def(B.CONCRETE_BLUE, 'Niebieski beton', T.concrete_blue, { hardness: 1.8 });
def(B.CONCRETE_GREEN, 'Zielony beton', T.concrete_green, { hardness: 1.8 });
def(B.CONCRETE_YELLOW, 'Żółty beton', T.concrete_yellow, { hardness: 1.8 });
def(B.CONCRETE_BLACK, 'Czarny beton', T.concrete_black, { hardness: 1.8 });
for(let offset=0;offset<7;offset++) {
  const original=defs[B.OAK_SLAB+offset*2];
  def(B.OAK_SLAB_DOUBLE+offset,original.name+' (podwójna)',[original.top,original.bottom,original.side],
    {render:'slab',hardness:original.hardness,sound:original.sound,drop:original.id});
}

def(B.TERRACOTTA, 'Terakota', T.terracotta, { hardness: 1.25 });
def(B.RAIL, 'Tory', T.rail, { solid: false, opaque: false, layer: 1, render: 'rail' as any, hardness: 0.7, sound: 'metal' });
def(B.POWERED_RAIL, 'Zasilane tory', T.powered_rail, { solid: false, opaque: false, layer: 1, render: 'rail' as any, hardness: 0.7, sound: 'metal' });
def(B.DETECTOR_RAIL, 'Tory detekcyjne', T.detector_rail, { solid: false, opaque: false, layer: 1, render: 'rail' as any, hardness: 0.7, sound: 'metal' });
for(const [id,base] of [[B.RAIL_EW,B.RAIL],[B.POWERED_RAIL_EW,B.POWERED_RAIL],[B.DETECTOR_RAIL_EW,B.DETECTOR_RAIL]]) {
  def(id, defs[base].name, defs[base].side, {solid:false,opaque:false,layer:1,render:'rail',hardness:.7,sound:'metal',drop:base});
}
def(B.ANVIL, 'Kowadło', T.anvil, { hardness: 5, sound: 'metal' });
def(B.BREWING, 'Statyw alchemiczny', T.brewing_top, { hardness: 0.5, sound: 'stone', solid: false, opaque: false, layer: 1, render: 'brewing' });
def(B.SHROOMLIGHT, 'Shroomlight', T.shroomlight, { hardness: 1, sound: 'wood' });
def(B.BASALT, 'Bazalt', [T.basalt_top, T.basalt_top, T.basalt_side], { hardness: 1.25 });
def(B.BLACKSTONE, 'Czernit', T.blackstone, { hardness: 1.5 });
def(B.SOUL_SOIL, 'Gleba dusz', T.soul_soil, { hardness: 0.5, sound: 'sand' });
def(B.TARGET, 'Tarcza strzelnicza', [T.target_top, T.target_top, T.target_side], { hardness: 0.5, sound: 'grass' });
def(B.HONEY_BLOCK, 'Blok miodu', T.honey_block, { hardness: 0, sound: 'slime', opaque: false, layer: 2 });
def(B.HONEYCOMB_BLOCK, 'Blok plastra miodu', T.honeycomb_block, { hardness: 0.6, sound: 'grass' });
// 3.0: materials and plants found in the new warm and wet biomes.
def(B.MUD, 'Błoto', T.mud, { hardness: 0.45, sound: 'sand' });
def(B.ACACIA_LOG, 'Pień akacji', [T.acacia_top, T.acacia_top, T.acacia_side], { hardness: 2, sound: 'wood' });
def(B.ACACIA_LEAVES, 'Liście akacji', T.acacia_leaves, { opaque: true, layer: 1, hardness: 0.2, drop: -1, sound: 'grass' });
def(B.JUNGLE_LEAVES, 'Gęste liście tropikalne', T.jungle_leaves, { opaque: true, layer: 1, hardness: 0.2, drop: -1, sound: 'grass' });
def(B.LILY_PAD, 'Lilia wodna', T.lily_pad, { solid: false, opaque: false, layer: 1, render: 'lily', hardness: 0, sound: 'grass' });
// 4.46: Expanded building palette (519–572).
def(B.SPRUCE_LOG, 'Świerkowy pień', [T.spruce_top, T.spruce_top, T.spruce_side], { hardness: 2, sound: 'wood' });
def(B.SPRUCE_PLANKS, 'Świerkowe deski', T.spruce_planks, { hardness: 2, sound: 'wood' });
def(B.BIRCH_PLANKS, 'Brzozowe deski', T.birch_planks, { hardness: 2, sound: 'wood' });
def(B.DARK_OAK_LOG, 'Pień ciemnego dębu', [T.dark_oak_top, T.dark_oak_top, T.dark_oak_side], { hardness: 2, sound: 'wood' });
def(B.DARK_OAK_PLANKS, 'Deski ciemnego dębu', T.dark_oak_planks, { hardness: 2, sound: 'wood' });
def(B.CHERRY_LOG, 'Wiśniowy pień', [T.cherry_top, T.cherry_top, T.cherry_side], { hardness: 2, sound: 'wood' });
def(B.CHERRY_PLANKS, 'Wiśniowe deski', T.cherry_planks, { hardness: 2, sound: 'wood' });
def(B.CHERRY_LEAVES, 'Wiśniowe liście', T.cherry_leaves, { opaque: true, layer: 1, hardness: 0.2, drop: -1, sound: 'grass' });
def(B.BAMBOO_PLANKS, 'Bambusowe deski', T.bamboo_planks, { hardness: 2, sound: 'wood' });
def(B.CRIMSON_PLANKS, 'Szkarłatne deski', T.crimson_planks, { hardness: 2, sound: 'wood' });
def(B.WARPED_PLANKS, 'Spaczowe deski', T.warped_planks, { hardness: 2, sound: 'wood' });
def(B.DEEPSLATE, 'Łupek', [T.deepslate_top, T.deepslate_top, T.deepslate_side], { hardness: 3, drop: B.COBBLED_DEEPSLATE });
def(B.COBBLED_DEEPSLATE, 'Brukowany łupek', T.cobbled_deepslate, { hardness: 3.5 });
def(B.DEEPSLATE_BRICKS, 'Cegły z łupku', T.deepslate_bricks, { hardness: 3.5 });
def(B.DEEPSLATE_TILES, 'Płytki z łupku', T.deepslate_tiles, { hardness: 3.5 });
def(B.POLISHED_ANDESITE, 'Polerowany andezyt', T.polished_andesite, { hardness: 1.5 });
def(B.POLISHED_DIORITE, 'Polerowany dioryt', T.polished_diorite, { hardness: 1.5 });
def(B.POLISHED_GRANITE, 'Polerowany granit', T.polished_granite, { hardness: 1.5 });
def(B.POLISHED_BLACKSTONE_BRICKS, 'Polerowane cegły z czernitu', T.polished_blackstone_bricks, { hardness: 1.5 });
def(B.MUD_BRICKS, 'Cegły z błota', T.mud_bricks, { hardness: 1.5 });
def(B.PRISMARINE, 'Pryzmaryn', T.prismarine, { hardness: 1.5 });
def(B.PRISMARINE_BRICKS, 'Pryzmarynowe cegły', T.prismarine_bricks, { hardness: 1.5 });
def(B.SEA_LANTERN, 'Latarnia morska', T.sea_lantern, { hardness: 0.3, sound: 'glass' });
def(B.CUT_COPPER, 'Rzeźbiona miedź', T.cut_copper, { hardness: 3, sound: 'metal' });
def(B.EXPOSED_COPPER, 'Zwietrzała miedź', T.exposed_copper, { hardness: 3, sound: 'metal' });
def(B.OXIDIZED_COPPER, 'Utleniona miedź', T.oxidized_copper, { hardness: 3, sound: 'metal' });
def(B.CHISELED_STONE_BRICKS, 'Rzeźbione kamienne cegły', T.chiseled_stone_bricks, { hardness: 1.5 });
def(B.CRACKED_STONE_BRICKS, 'Popękane kamienne cegły', T.cracked_stone_bricks, { hardness: 1.5 });
def(B.SMOOTH_STONE, 'Gładki kamień', T.smooth_stone, { hardness: 2 });
def(B.CONCRETE_ORANGE, 'Pomarańczowy beton', T.concrete_orange, { hardness: 1.8 });
def(B.CONCRETE_MAGENTA, 'Karmazynowy beton', T.concrete_magenta, { hardness: 1.8 });
def(B.CONCRETE_LIGHT_BLUE, 'Jasnoniebieski beton', T.concrete_light_blue, { hardness: 1.8 });
def(B.CONCRETE_LIME, 'Jasnozielony beton', T.concrete_lime, { hardness: 1.8 });
def(B.CONCRETE_PINK, 'Różowy beton', T.concrete_pink, { hardness: 1.8 });
def(B.CONCRETE_GRAY, 'Szary beton', T.concrete_gray, { hardness: 1.8 });
def(B.CONCRETE_CYAN, 'Błękitny beton', T.concrete_cyan, { hardness: 1.8 });
def(B.CONCRETE_PURPLE, 'Fioletowy beton', T.concrete_purple, { hardness: 1.8 });
def(B.CONCRETE_BROWN, 'Brązowy beton', T.concrete_brown, { hardness: 1.8 });
def(B.WHITE_STAINED_GLASS, 'Białe barwione szkło', T.stained_glass_white, { opaque: false, layer: 2, hardness: 0.3, drop: -1, sound: 'glass' });
def(B.BLUE_STAINED_GLASS, 'Niebieskie barwione szkło', T.stained_glass_blue, { opaque: false, layer: 2, hardness: 0.3, drop: -1, sound: 'glass' });
def(B.RED_STAINED_GLASS, 'Czerwone barwione szkło', T.stained_glass_red, { opaque: false, layer: 2, hardness: 0.3, drop: -1, sound: 'glass' });
def(B.YELLOW_STAINED_GLASS, 'Żółte barwione szkło', T.stained_glass_yellow, { opaque: false, layer: 2, hardness: 0.3, drop: -1, sound: 'glass' });
def(B.LIME_STAINED_GLASS, 'Zielone barwione szkło', T.stained_glass_lime, { opaque: false, layer: 2, hardness: 0.3, drop: -1, sound: 'glass' });
def(B.PURPLE_STAINED_GLASS, 'Fioletowe barwione szkło', T.stained_glass_purple, { opaque: false, layer: 2, hardness: 0.3, drop: -1, sound: 'glass' });
def(B.SOUL_LANTERN, 'Latarnia dusz', T.soul_lantern, { solid: false, opaque: false, layer: 1, render: 'lantern', hardness: 3.5, sound: 'metal' });
def(B.BARREL, 'Beczka', [T.barrel_top, T.barrel_bottom, T.barrel_side], { hardness: 2.5, sound: 'wood' });
// 4.52.3: reszta1.14 – bambus (roślina jak trzcina, bez wody), rusztowanie
// (przechodne z cienkim blatem – kolizja niżej) i wykuta lada (pełny blok).
def(B.BAMBOO, 'Bambus', T.bamboo_stalk, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, sound: 'grass' });
def(B.SCAFFOLDING, 'Rusztowanie', [T.scaffolding_top, T.scaffolding_side, T.scaffolding_side], { solid: false, opaque: false, layer: 1, hardness: 0, sound: 'wood' });
def(B.LECTERN, 'Wykuta lada', [T.lectern_top, T.lectern_side, T.lectern_side], { hardness: 2.5, sound: 'wood' });
// 4.52.4: Nether (1.16) – ruda złota Netheru (drop bryłek w blockDrops)
// i pozłacany czernit z bastionów (bryłka szansą jak żwir–krzemień).
def(B.NETHER_GOLD_ORE, 'Ruda złota Netheru', T.nether_gold_ore, { hardness: 3 });
def(B.GILDED_BLACKSTONE, 'Pozłacany czernit', T.gilded_blackstone, { hardness: 1.5, sound: 'stone' });
def(B.MOSS_BLOCK, 'Blok mchu', T.moss_block, { hardness: 0.1, sound: 'grass' });
def(B.CALCITE, 'Kalcyt', T.calcite, { hardness: 0.75 });
def(B.TUFF, 'Tuf', T.tuff, { hardness: 1.5 });
def(B.WHITE_CARPET, 'Biały dywan', T.wool_white, { opaque: false, layer: 1, hardness: 0.1, sound: 'cloth' });
def(B.RED_CARPET, 'Czerwony dywan', T.wool_red, { opaque: false, layer: 1, hardness: 0.1, sound: 'cloth' });
def(B.BLUE_CARPET, 'Niebieski dywan', T.wool_blue, { opaque: false, layer: 1, hardness: 0.1, sound: 'cloth' });
def(B.GREEN_CARPET, 'Zielony dywan', T.wool_green, { opaque: false, layer: 1, hardness: 0.1, sound: 'cloth' });
def(B.YELLOW_CARPET, 'Żółty dywan', T.wool_yellow, { opaque: false, layer: 1, hardness: 0.1, sound: 'cloth' });
def(B.COPPER_BLOCK, 'Blok miedzi', T.copper_block, { hardness: 3, sound: 'metal' });
// 4.48: Signs, Pressure Plates, Redstone Wire & The End
def(B.OAK_SIGN, 'Dębowa tabliczka', T.oak_sign, { solid: false, opaque: false, layer: 1, hardness: 1, sound: 'wood' });
def(B.OAK_PRESSURE_PLATE, 'Dębowa płytka naciskowa', T.planks, { solid: false, opaque: false, layer: 1, hardness: 0.5, sound: 'wood' });
def(B.OAK_PRESSURE_PLATE_ON, 'Wciśnięta dębowa płytka', T.planks, { solid: false, opaque: false, layer: 1, hardness: 0.5, sound: 'wood', drop: B.OAK_PRESSURE_PLATE });
def(B.STONE_PRESSURE_PLATE, 'Kamienna płytka naciskowa', T.stone, { solid: false, opaque: false, layer: 1, hardness: 0.5, sound: 'stone' });
def(B.STONE_PRESSURE_PLATE_ON, 'Wciśnięta kamienna płytka', T.stone, { solid: false, opaque: false, layer: 1, hardness: 0.5, sound: 'stone', drop: B.STONE_PRESSURE_PLATE });
def(B.REDSTONE_WIRE, 'Proszek redstone', T.redstone_dust_off, { solid: false, opaque: false, layer: 1, hardness: 0, sound: 'stone', drop: -1 });
def(B.REDSTONE_WIRE_ON, 'Zasilony proszek redstone', T.redstone_dust_on, { solid: false, opaque: false, layer: 1, hardness: 0, sound: 'stone', drop: -1 });
def(B.END_PORTAL_FRAME, 'Rama portalu Kresu', [T.end_portal_frame_top, T.end_stone, T.end_portal_frame_side], { opaque: false, layer: 1, hardness: 99, drop: -1, sound: 'stone' });
def(B.END_PORTAL_FRAME_EYE, 'Rama portalu Kresu (Oko)', [T.end_portal_frame_eye, T.end_stone, T.end_portal_frame_side], { opaque: false, layer: 1, hardness: 99, drop: -1, sound: 'stone' });
def(B.END_PORTAL, 'Portal Kresu', T.end_portal, { solid: false, opaque: false, layer: 1, hardness: 99, drop: -1, sound: 'glass' });
def(B.DRAGON_EGG, 'Jajo Smoka', T.dragon_egg, { opaque: false, layer: 1, hardness: 3, sound: 'stone' });
def(B.ENDER_CHEST, 'Skrzynia Kresu', [T.ender_chest_top, T.ender_chest_top, T.ender_chest_side, T.ender_chest_front], { opaque: false, layer: 1, hardness: 22.5, drop: B.OBSIDIAN, sound: 'stone' });
def(B.OBSERVER_ON, 'Obserwator (impuls)', [T.observer_on, T.observer_bottom, T.observer_side], { hardness: 3, drop: B.OBSERVER, sound: 'stone' });
def(B.HOPPER, 'Lej', [T.hopper_top, T.hopper_side, T.hopper_side], { opaque: false, layer: 1, hardness: 3, sound: 'metal' });
def(B.REPEATER, 'Przekaźnik redstone', [T.repeater_off, T.stone, T.stone], { solid: false, opaque: false, layer: 1, hardness: 0, sound: 'stone' });
def(B.REPEATER_ON, 'Aktywny przekaźnik', [T.repeater_on, T.stone, T.stone], { solid: false, opaque: false, layer: 1, hardness: 0, drop: B.REPEATER, sound: 'stone' });
def(B.COMPARATOR, 'Komparator redstone', [T.comparator_off, T.stone, T.stone], { solid: false, opaque: false, layer: 1, hardness: 0, sound: 'stone' });
def(B.COMPARATOR_ON, 'Aktywny komparator', [T.comparator_on, T.stone, T.stone], { solid: false, opaque: false, layer: 1, hardness: 0, drop: B.COMPARATOR, sound: 'stone' });
def(B.ANCIENT_DEBRIS, 'Pradawne zgliszcza', [T.ancient_debris_top, T.ancient_debris_top, T.ancient_debris_side], { hardness: 30, sound: 'stone' });
def(B.SMITHING_TABLE, 'Stół kowalski', [T.smithing_top, T.planks, T.smithing_side, T.smithing_front], { hardness: 2.5, sound: 'wood' });
def(B.BEACON, 'Magiczna latarnia', T.beacon, { opaque: false, layer: 1, hardness: 3, sound: 'glass' });
def(B.BLAST_FURNACE, 'Piec hutniczy', [T.blast_furnace_top, T.blast_furnace_top, T.blast_furnace_side, T.blast_furnace_front], { hardness: 3.5, sound: 'stone' });
def(B.SMOKER, 'Wędzarka', [T.smoker_top, T.smoker_top, T.smoker_side, T.smoker_front], { hardness: 3.5, sound: 'stone' });
def(B.STONECUTTER, 'Przecinarka', [T.stonecutter_top, T.stone, T.stonecutter_side], { opaque: false, layer: 1, hardness: 3.5, sound: 'stone' });
def(B.SHULKER_BOX, 'Shulker Box', [T.shulker_top, T.shulker_top, T.shulker_side], { hardness: 2, sound: 'stone' });
def(B.JUKEBOX, 'Szafa grająca', [T.jukebox_top, T.jukebox_side, T.jukebox_side], { hardness: 2, sound: 'wood' });

// 4.52.5 — Minecraft 1.17–1.18 „Jaskinie i klify": rudy w łupku, polerowany
// i rzeźbiony łupek, nacieki, gładki bazalt, mech/azalia, świetlisty porost,
// pnącza jaskiniowe, przyciemnione szkło, piorunochwyt i ametyst.
// Uczciwy zakres: bez światogenów1.18 (gen zostaje), bez stalaktytów
// (render „torch” tylko w górę), bez utleniania miedzi i świec.
def(B.COPPER_ORE, 'Ruda miedzi', T.copper_ore, { hardness: 3 });
def(B.DEEPSLATE_COPPER_ORE, 'Ruda miedzi w łupku', T.deepslate_copper_ore, { hardness: 3 });
def(B.DEEPSLATE_COAL_ORE, 'Ruda węgla w łupku', T.deepslate_coal_ore, { hardness: 3 });
def(B.DEEPSLATE_IRON_ORE, 'Ruda żelaza w łupku', T.deepslate_iron_ore, { hardness: 3 });
def(B.DEEPSLATE_GOLD_ORE, 'Ruda złota w łupku', T.deepslate_gold_ore, { hardness: 3 });
def(B.DEEPSLATE_DIAMOND_ORE, 'Ruda diamentu w łupku', T.deepslate_diamond_ore, { hardness: 3 });
def(B.DEEPSLATE_LAPIS_ORE, 'Ruda lazurytu w łupku', T.deepslate_lapis_ore, { hardness: 3, drop: -1 });
def(B.DEEPSLATE_REDSTONE_ORE, 'Ruda czerwonego kamienia w łupku', T.deepslate_redstone_ore, { hardness: 3, drop: -1 });
def(B.DEEPSLATE_EMERALD_ORE, 'Ruda szmaragdu w łupku', T.deepslate_emerald_ore, { hardness: 3 });
def(B.POLISHED_DEEPSLATE, 'Polerowany łupek', T.polished_deepslate, { hardness: 3.5 });
def(B.CHISELED_DEEPSLATE, 'Rzeźbiony łupek', T.chiseled_deepslate, { hardness: 3.5 });
def(B.DRIPSTONE_BLOCK, 'Blok nacieków', T.dripstone_block, { hardness: 1.5 });
def(B.POINTED_DRIPSTONE, 'Szpiczasty naciek', T.pointed_dripstone, { solid: false, opaque: false, layer: 1, render: 'torch', hardness: 1.5 });
def(B.SMOOTH_BASALT, 'Gładki bazalt', T.smooth_basalt, { hardness: 1.25 });
def(B.MOSS_CARPET, 'Mechowy dywan', T.moss_carpet, { opaque: false, layer: 1, hardness: 0.1, sound: 'cloth' });
def(B.AZALEA, 'Azalia', T.azalea, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, sound: 'grass' });
def(B.AZALEA_LEAVES, 'Liście azalii', T.azalea_leaves, { opaque: true, layer: 1, hardness: 0.2, drop: -1, sound: 'grass' });
def(B.FLOWERING_AZALEA, 'Kwitnąca azalia', T.flowering_azalea, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, sound: 'grass' });
def(B.GLOW_LICHEN, 'Świetlisty porost', T.glow_lichen, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0.2, sound: 'grass' });
def(B.CAVE_VINE, 'Jaskiniowe pnącze', T.cave_vine, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, drop: -1, sound: 'grass' });
def(B.CAVE_VINE_BERRIES, 'Jaskiniowe pnącze z owocami', T.cave_vine_berries, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, drop: -1, sound: 'grass' });
def(B.TINTED_GLASS, 'Przyciemnione szkło', T.tinted_glass, { opaque: true, layer: 1, hardness: 0.3, sound: 'glass' });
def(B.LIGHTNING_ROD, 'Piorunochwyt', T.lightning_rod, { solid: false, opaque: false, layer: 1, render: 'torch', hardness: 3, sound: 'metal' });
def(B.BUDDING_AMETHYST, 'Kwitnący ametyst', T.budding_amethyst, { hardness: 1.5, sound: 'glass' });
def(B.AMETHYST_CLUSTER, 'Skupisko ametystu', T.amethyst_cluster, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 1.5, drop: -1, sound: 'glass' });
def(B.RAW_COPPER_BLOCK, 'Blok surowej miedzi', T.raw_copper_block, { hardness: 5, sound: 'metal' });

// 4.52.6 — Minecraft1.19 „Deep Dark": rodzina skulków. Żyła to cienka warstwa
// jak dywan; krzykacz, czujnik i katalizator to pełne bloki. Biom Głęboki
// mrok pominięty (system biomów opisuje powierzchnię), mechanika wibracji
// uproszczona do pulsów dźwiękowo-cząsteczkowych.
def(B.SCULK, 'Skulk', T.sculk, { hardness: 0.6, sound: 'stone' });
def(B.SCULK_VEIN, 'Żyła skulku', T.sculk_vein, { opaque: false, layer: 1, hardness: 0.2, sound: 'stone' });
def(B.SCULK_CATALYST, 'Katalizator skulku', T.sculk_catalyst, { hardness: 3, sound: 'stone' });
def(B.SCULK_SHRIEKER, 'Krzykacz skulku', T.sculk_shrieker, { hardness: 3, sound: 'stone' });
def(B.SCULK_SENSOR, 'Czujnik skulku', T.sculk_sensor, { hardness: 3, sound: 'stone' });
def(B.CALIBRATED_SCULK_SENSOR, 'Skalibrowany czujnik skulku', T.calibrated_sculk_sensor, { hardness: 3, sound: 'stone' });

// 4.52.7 — Minecraft1.20 „Ślady i opowieści\": wiśnie, archeologia, garnek.
def(B.CHERRY_SAPLING, 'Sadzonka wiśni', T.cherry_sapling, { solid: false, opaque: false, layer: 1, render: 'cross', hardness: 0, sound: 'grass' });
// Podejrzany piasek/żwir nie wypada nic przy kopaniu – tylko szczotka (1.20).
def(B.SUSPICIOUS_SAND, 'Podejrzany piasek', T.suspicious_sand, { hardness: 0.5, sound: 'sand', drop: -1 });
def(B.SUSPICIOUS_GRAVEL, 'Podejrzany żwir', T.suspicious_gravel, { hardness: 0.6, sound: 'sand', drop: -1 });
def(B.DECORATED_POT, 'Ozdobny garnek', [T.decorated_pot_top, T.decorated_pot, T.decorated_pot], { hardness: 0.5, sound: 'stone' });

export const BLOCKS = defs;
export const BLOCK_COUNT = defs.length;

// Size by the actual registry: append-only states can cross the old 511 limit.
const BLOCK_TABLE_SIZE = Math.max(512, defs.length);
export const IS_SOLID = new Uint8Array(BLOCK_TABLE_SIZE);
export const IS_OPAQUE = new Uint8Array(BLOCK_TABLE_SIZE);
// 2.8.1: liście są nieprzezroczyste dla siatki (żadnych wewnętrznych ścianek),
// ale dla światła tylko tłumią je stopniowo – inaczej pień pod koroną był czarny.
export const IS_LEAFY = new Uint8Array(BLOCK_TABLE_SIZE);
// Pełny okluder dla AO: liście cieniują, ale nie odcinają światła do zera.
export const OCCLUDES = new Uint8Array(BLOCK_TABLE_SIZE);
/**
 * 2.26: bloki, które zasłaniają CAŁĄ ścianę sąsiada (culling siatki).
 *
 * Wcześniej siatka cullowała po `opaque`, więc ścieżka i grządka (15/16
 * wysokości) chowały sąsiadowi pełną ścianę – nad ich górną krawędzią
 * zostawała 1-pikselowa szpara i przez świat było widać „na wylot”
 * (efekt x-ray w wioskach). Teraz cullujemy tylko wtedy, gdy kształt bloku
 * to naprawdę pełny sześcian.
 */
export const CULLS = new Uint8Array(BLOCK_TABLE_SIZE);
export const LAYER = new Uint8Array(BLOCK_TABLE_SIZE);
// 0 cube, 1 cross, 2 liquid, 3 slab, 4 stairs, 5 portal, 6 rail,
// 7 cactus, 8 bed, 9 fence, 10 torch, 11 lily pad, 12 chest,
// 13 lantern, 14 bell, 15 brewing stand, 16 connecting glass pane
export const RENDER = new Uint8Array(BLOCK_TABLE_SIZE);
for (const d of defs) {
  if (!d) continue;
  IS_SOLID[d.id] = d.solid ? 1 : 0;
  IS_OPAQUE[d.id] = d.opaque ? 1 : 0;
  IS_LEAFY[d.id] = d.id === B.LEAVES || d.id === B.BIRCH_LEAVES || d.id === B.ACACIA_LEAVES || d.id === B.JUNGLE_LEAVES || d.id === B.CHERRY_LEAVES || d.id === B.AZALEA_LEAVES ? 1 : 0;
  OCCLUDES[d.id] = d.opaque && IS_LEAFY[d.id] === 0 ? 1 : 0;
  LAYER[d.id] = d.layer;
  if (d.render === 'cube') RENDER[d.id] = 0;
  else if (d.render === 'cross') RENDER[d.id] = 1;
  else if (d.render === 'fire') RENDER[d.id] = 17;
  else if (d.render === 'liquid') RENDER[d.id] = 2;
  else if ((d.render as any) === 'slab') RENDER[d.id] = 3;
  else if ((d.render as any) === 'stairs') RENDER[d.id] = 4;
  else if ((d.render as any) === 'portal') RENDER[d.id] = 5;
  else if ((d.render as any) === 'rail') RENDER[d.id] = 6;
  else if (d.render === 'cactus') RENDER[d.id] = 7;
  else if (d.render === 'bed') RENDER[d.id] = 8;
  else if (d.render === 'fence') RENDER[d.id] = 9;
  else if (d.render === 'torch') RENDER[d.id] = 10;
  else if (d.render === 'lily') RENDER[d.id] = 11;
  else if (d.render === 'chest') RENDER[d.id] = 12;
  else if (d.render === 'lantern') RENDER[d.id] = 13;
  else if (d.render === 'bell') RENDER[d.id] = 14;
  else if (d.render === 'brewing') RENDER[d.id] = 15;
  else if (d.render === 'pane') RENDER[d.id] = 16;
  else RENDER[d.id] = 0;
}

/** Light level emitted by a block (0–15). Sampled while meshing, not stored in the save. */
export const EMIT = new Uint8Array(BLOCK_TABLE_SIZE);
EMIT[B.LAVA] = 15;
EMIT[B.GLOWSTONE] = 15;
EMIT[B.TORCH] = 14;
EMIT[B.FURNACE_ON] = 13;
EMIT[B.FURNACE_ON_N] = EMIT[B.FURNACE_ON_E] = EMIT[B.FURNACE_ON_W] = 13;
EMIT[B.CAMPFIRE] = 15;
EMIT[B.FIRE] = 15;
EMIT[B.SOUL_FIRE] = 10;
EMIT[B.LANTERN] = 15;
EMIT[B.SOUL_LANTERN] = 10;
EMIT[B.SEA_LANTERN] = 15;
EMIT[B.REDSTONE_TORCH] = 7;
EMIT[B.REDSTONE_BLOCK] = 0;
EMIT[B.REDSTONE_LAMP_ON] = 15;
EMIT[B.SHROOMLIGHT] = 15;
EMIT[B.MAGMA] = 3;
EMIT[B.NETHER_PORTAL] = 11;
EMIT[B.REDSTONE_ORE] = 9;
EMIT[B.REDSTONE_WIRE_ON] = 7;
EMIT[B.END_PORTAL_FRAME_EYE] = 2;
EMIT[B.END_PORTAL] = 15;
EMIT[B.DRAGON_EGG] = 1;
EMIT[B.ENDER_CHEST] = 7;
EMIT[B.OBSERVER_ON] = 4;
EMIT[B.REPEATER_ON] = 7;
EMIT[B.COMPARATOR_ON] = 7;
EMIT[B.BEACON] = 15;
// 4.52.5 (1.17–118): świecące bloki jaskiń – wartości wg wiki (porost10,
// pnącze z owocami14).
EMIT[B.GLOW_LICHEN] = 10;
EMIT[B.CAVE_VINE_BERRIES] = 14;

// ---------------------------------------------------------------- collision
/**
 * Bryły kolizji w przestrzeni 0–1 (`x0,y0,z0,x1,y1,z1`).
 *
 * 2.21: wcześniej fizyka znała tylko pełny sześcian (`IS_SOLID`), więc płyta
 * blokowała jak cały blok, płot miał wysokość 1, a właz – całego sześcianu.
 * Teraz każda bryła ma własne pudełko, a gracz wchodzi na pół bloku bez skoku
 * (step-up 0,55 w `physics.ts`), jak w Minecrafcie.
 */
export const COLLISION: (Float32Array | null)[] = [];
const FULL_BOX = new Float32Array([0, 0, 0, 1, 1, 1]);

function collisionFor(d: BlockDef): Float32Array | null {
  if (!d.solid) return null;
  if (d.render === 'pane') return new Float32Array([0, 0, 7 / 16, 1, 1, 9 / 16, 7 / 16, 0, 0, 9 / 16, 1, 1]);
  if (d.render === 'slab') {
    if(isSlabDouble(d.id))return FULL_BOX;
    return isSlabTop(d.id)
      ? new Float32Array([0, 0.5, 0, 1, 1, 1])
      : new Float32Array([0, 0, 0, 1, 0.5, 1]);
  }
  if (d.render === 'stairs') return stairBoxes(stairsFacing(d.id),isStairsTop(d.id));
  if (d.render === 'fence') return fenceBoxes(0);
  if (d.render === 'cactus') return new Float32Array([1 / 16, 0, 1 / 16, 15 / 16, 1, 15 / 16]);
  if (d.render === 'bed') return new Float32Array([0, 0, 0, 1, 0.5625, 1]);
  // 2.32: waniliowa skrzynia ma dokładnie 14/16 wysokości (korpus 10 px +
  // wieko 5 px od y=9), więc i kolizja, i celownik muszą sięgać 14/16.
  if (d.render === 'chest') return new Float32Array([1 / 16, 0, 1 / 16, 15 / 16, 14 / 16, 15 / 16]);
  if (d.id === B.PATH) return new Float32Array([0, 0, 0, 1, 0.9375, 1]);
  if (isTrap(d.id)) {
    if (!isTrapOpen(d.id)) return isTrapTop(d.id)
      ? new Float32Array([0, 13 / 16, 0, 1, 1, 1])
      : new Float32Array([0, 0, 0, 1, 3 / 16, 1]);
    const f = trapFacing(d.id);
    if (f === 0) return new Float32Array([0, 0, 0, 1, 1, 3 / 16]);
    if (f === 1) return new Float32Array([13 / 16, 0, 0, 1, 1, 1]);
    if (f === 2) return new Float32Array([0, 0, 13 / 16, 1, 1, 1]);
    return new Float32Array([0, 0, 0, 3 / 16, 1, 1]);
  }
  if (isLadder(d.id)) {
    const f = ladderFacing(d.id);
    const lt = 0.3125 / 16;
    if (f === 0) return new Float32Array([0, 0, 0, 1, 1, lt]);
    if (f === 1) return new Float32Array([1 - lt, 0, 0, 1, 1, 1]);
    if (f === 2) return new Float32Array([0, 0, 1 - lt, 1, 1, 1]);
    return new Float32Array([0, 0, 0, lt, 1, 1]);
  }
  if (d.id === B.FARMLAND || d.id === B.FARMLAND_WET) return new Float32Array([0, 0, 0, 1, 0.9375, 1]);
  if (d.id === B.CAMPFIRE || d.id === B.CAMPFIRE_OFF) return new Float32Array([0, 0, 0, 1, 0.4375, 1]);
  if (isCarpet(d.id)) return new Float32Array([0, 0, 0, 1, 1 / 16, 1]);
  if (d.id === B.OAK_SIGN) return new Float32Array([1 / 16, 0, 6.5 / 16, 15 / 16, 1, 9.5 / 16]);
  if (d.id === B.OAK_PRESSURE_PLATE || d.id === B.STONE_PRESSURE_PLATE) return new Float32Array([1 / 16, 0, 1 / 16, 15 / 16, 1 / 16, 15 / 16]);
  if (d.id === B.OAK_PRESSURE_PLATE_ON || d.id === B.STONE_PRESSURE_PLATE_ON) return new Float32Array([1 / 16, 0, 1 / 16, 15 / 16, 0.5 / 16, 15 / 16]);
  if (d.id === B.REDSTONE_WIRE || d.id === B.REDSTONE_WIRE_ON) return new Float32Array([1 / 16, 0, 1 / 16, 15 / 16, 0.5 / 16, 15 / 16]);
  if (d.id === B.END_PORTAL_FRAME || d.id === B.END_PORTAL_FRAME_EYE) return new Float32Array([0, 0, 0, 1, 13 / 16, 1]);
  if (d.id === B.END_PORTAL) return new Float32Array([0, 11 / 16, 0, 1, 12 / 16, 1]);
  if (d.id === B.DRAGON_EGG) return new Float32Array([1 / 16, 0, 1 / 16, 15 / 16, 1, 15 / 16]);
  if (d.id === B.ENDER_CHEST) return new Float32Array([1 / 16, 0, 1 / 16, 15 / 16, 14 / 16, 15 / 16]);
  if (d.id === B.REPEATER || d.id === B.REPEATER_ON || d.id === B.COMPARATOR || d.id === B.COMPARATOR_ON) return new Float32Array([0, 0, 0, 1, 2 / 16, 1]);
  if (d.id === B.STONECUTTER) return new Float32Array([0, 0, 0, 1, 9 / 16, 1]);
  if (isDoor(d.id)) {
    // 2.29: drzwi to płyta 3/16 przy krawędzi – zamknięta po stronie
    // przeciwnej do `facing`, otwarta obrócona o 90° wokół zawiasu.
    const [x0, z0, x1, z1] = doorPlate(d.id);
    return new Float32Array([x0, 0, z0, x1, 1, z1]);
  }
  return FULL_BOX;
}

for (const d of defs) if (d) COLLISION[d.id] = collisionFor(d);

// 4.52.3: rusztowanie (1.14) – tylko górny blat15/16 jak barykada, boki
// przechodne: można wejść do wieży i się wspinać, a na blacie stanąć.
// Celownik (selection) dostaje pełny sześcian, żeby łatwo w nie trafić.
const SCAFFOLDING_PLATE = new Float32Array([0, 7 / 8, 0, 1, 1, 1]);
const SCAFFOLDING_FULL = new Float32Array([0, 0, 0, 1, 1, 1]);
COLLISION[B.SCAFFOLDING] = SCAFFOLDING_PLATE;

// 2.26: pełny sześcian = blok zasłania całą ścianę sąsiada. Liczy się
// FAKTYCZNY kształt bryły (pudełko kolizji), a nie sama flaga `opaque`.
//
// Kowadło ma pełną kolizję 1×1×1 (żeby się po nim chodziło jak w wanilii),
// ale jego model jest zwężony do 12/16 – gdyby zasłaniało ścianę sąsiada,
// nad krawędzią blatu powstałby prześwit. Dlatego jest tu jawnie wyłączone.
const NOT_FULL_MODEL = new Set<number>([B.ANVIL]);
for (const d of defs) {
  if (!d) continue;
  const c = COLLISION[d.id];
  const full = !!c && c.length === 6 && c[0] === 0 && c[1] === 0 && c[2] === 0 && c[3] === 1 && c[4] === 1 && c[5] === 1;
  CULLS[d.id] = d.opaque && full && !NOT_FULL_MODEL.has(d.id) ? 1 : 0;
}

/** Pudełka kolizji bloku albo `null`, gdy da się przez niego przejść. */
export function collisionBoxes(id: number): Float32Array | null {
  return COLLISION[id] ?? null;
}

/** N/E/S/W connection bits. Only full cubes, glass and other panes join. */
export function paneConnects(id: number): boolean {
  return id === B.GLASS_PANE || id === B.GLASS || isStainedGlass(id) || (!!CULLS[id] && !IS_LEAFY[id]);
}
export function isCarpet(id: number): boolean {
  // 4.52.6: żyła skulku to też cienka warstwa (1/16) na podłożu.
  return (id >= B.WHITE_CARPET && id <= B.YELLOW_CARPET) || id === B.MOSS_CARPET || id === B.SCULK_VEIN;
}
export function isStainedGlass(id: number): boolean {
  return id >= B.WHITE_STAINED_GLASS && id <= B.PURPLE_STAINED_GLASS;
}
const PANE_BOXES: Float32Array[] = [];
export function paneBoxes(mask: number): Float32Array {
  mask &= 15;
  if (PANE_BOXES[mask]) return PANE_BOXES[mask];
  const links = mask || 15; // isolated panes form a cross
  const boxes: number[] = [];
  if (links & 10) boxes.push(links & 8 ? 0 : 7 / 16, 0, 7 / 16, links & 2 ? 1 : 9 / 16, 1, 9 / 16);
  if (links & 5) boxes.push(7 / 16, 0, links & 1 ? 0 : 7 / 16, 9 / 16, 1, links & 4 ? 1 : 9 / 16);
  return PANE_BOXES[mask] = new Float32Array(boxes);
}
/** Full support faces, not arbitrary opaque neighbours. Gates/other wood families
 * are not implemented yet; do not pretend those states exist.
 */
export function fenceMask(get: (x:number,y:number,z:number)=>number, x:number,y:number,z:number): number {
  const directions = [[0,-1],[1,0],[0,1],[-1,0]];
  let mask=0;
  for(let side=0;side<4;side++) {
    const [dx,dz]=directions[side], nx=x+dx,nz=z+dz, id=get(nx,y,nz);
    if (isFence(id)) { mask|=1<<side; continue; }
    if (IS_LEAFY[id] || id===B.PUMPKIN) continue;
    if (isStairs(id)) {
      if(fullSide(stairsBoxesAt(get,nx,y,nz),(side+2)%4))mask|=1<<side;
    } else if (CULLS[id] || id===B.GLASS || id===B.ICE || isSlabDouble(id)) mask|=1<<side;
  }
  return mask;
}
interface ShapeWorld {
  peekBlock(x: number, y: number, z: number): number;
  hasChunk(cx: number, cz: number): boolean;
}
/** Same derived geometry for physics, selection and raycasts; never loads terrain. */
export function collisionBoxesAt(world: ShapeWorld, x: number, y: number, z: number): Float32Array | null {
  const id = world.peekBlock(x, y, z);
  if (isFence(id)) {
    const get=(nx:number,ny:number,nz:number)=>world.hasChunk(Math.floor(nx/CS),Math.floor(nz/CS))?world.peekBlock(nx,ny,nz):B.AIR;
    return fenceBoxes(fenceMask(get,x,y,z));
  }
  if (isStairs(id)) return stairsBoxesAt((nx,ny,nz)=>world.peekBlock(nx,ny,nz),x,y,z);
  if (id !== B.GLASS_PANE) return collisionBoxes(id);
  const joins = (nx: number, nz: number) => world.hasChunk(Math.floor(nx / CS), Math.floor(nz / CS)) && paneConnects(world.peekBlock(nx, y, nz));
  return paneBoxes((joins(x, z - 1) ? 1 : 0) | (joins(x + 1, z) ? 2 : 0) | (joins(x, z + 1) ? 4 : 0) | (joins(x - 1, z) ? 8 : 0));
}

/** Selection is one block tall; the extra half-block is a physical barrier only. */
export function selectionBoxesAt(world: ShapeWorld,x:number,y:number,z:number): Float32Array | null {
  // 4.52.3: celownik rusztowania jest pełny (łatwe kliknięcie), a kolizja – cienki blat.
  if (world.peekBlock(x, y, z) === B.SCAFFOLDING) return SCAFFOLDING_FULL;
  if(!isFence(world.peekBlock(x,y,z)))return collisionBoxesAt(world,x,y,z);
  const get=(nx:number,ny:number,nz:number)=>world.hasChunk(Math.floor(nx/CS),Math.floor(nz/CS))?world.peekBlock(nx,ny,nz):B.AIR;
  return fenceBoxes(fenceMask(get,x,y,z),false);
}

export function isFence(id: number): boolean {
  return RENDER[id] === 9;
}

export function isTorch(id: number): boolean {
  return RENDER[id] === 10;
}

export function isChest(id: number): boolean {
  return RENDER[id] === 12;
}

// Face order: -x, +x, -y, +y, -z, +z
export function tileFor(id: number, face: number): number {
  const d = defs[id];
  if (!d) return 0;
  if (face === 3) return d.top;
  if (face === 2) return d.bottom;
  if (isFurnace(id)) return face === (furnaceFacing(id) === 0 ? 4 : furnaceFacing(id) === 1 ? 1 : furnaceFacing(id) === 2 ? 5 : 0) ? d.front! : d.side;
  if (face === 5 && d.front !== undefined) return d.front;
  return d.side;
}

// Blocks available in creative inventory
export function isFire(id: number): boolean { return id === B.FIRE || id === B.SOUL_FIRE; }

function creativeVisible(id: number): boolean {
  if (isFurnace(id) && id !== B.FURNACE) return false;
  if (isFire(id) || id === B.CAMPFIRE_OFF) return false;
  if (isStairsTop(id) || isSlabDouble(id)) return false;
  if (id === B.RAIL_EW || id === B.POWERED_RAIL_EW || id === B.DETECTOR_RAIL_EW) return false;
  if (isWater(id) && id !== B.WATER) return false;
  if (id === B.AIR || id === B.WATER || id === B.LAVA || id === B.FURNACE_ON || id === B.CROP1 || id === B.CROP2 || id === B.LOOT_CHEST) return false;
  if ((id >= B.CHEST_E && id <= B.CHEST_W) || (id >= B.LOOT_CHEST_E && id <= B.LOOT_CHEST_W)) return false;
  // 2.26: wariant hydracji zmienia się sam – nie jest osobnym blokiem do postawienia.
  if (id === B.FARMLAND_WET) return false;
  // 2.29: warianty kierunku łóżka stawia się jednym przedmiotem.
  if (id >= B.BED_E && id <= B.BED_W) return false;
  if (id >= B.BED_HEAD_N && id <= B.BED_HEAD_W) return false;
  if (id === B.REDSTONE_LAMP_ON || id === B.REDSTONE_TORCH_OFF || id === B.LEVER_ON || id === B.BUTTON_ON || id === B.OBSERVER_ON || id === B.REPEATER_ON || id === B.COMPARATOR_ON) return false;
  if (id === B.OAK_PRESSURE_PLATE_ON || id === B.STONE_PRESSURE_PLATE_ON || id === B.REDSTONE_WIRE || id === B.REDSTONE_WIRE_ON || id === B.END_PORTAL || id === B.END_PORTAL_FRAME_EYE) return false;
  if (id === B.PISTON_HEAD) return false;
  if (id === B.OAK_SLAB_TOP || id === B.STONE_SLAB_TOP || id === B.COBBLE_SLAB_TOP || id === B.BRICK_SLAB_TOP || id === B.SANDSTONE_SLAB_TOP || id === B.NETHER_BRICK_SLAB_TOP || id === B.QUARTZ_SLAB_TOP) return false;
  if (id >= B.DOOR_E && id <= B.DOOR_OW) return false;
  if (id >= B.DOOR_UN && id <= B.DOOR_UOW) return false;
  if (id >= B.DOOR_RN && id <= B.DOOR_RN + 3) return false;
  if (id >= B.DOOR_ORN && id <= B.DOOR_ORN + 3) return false;
  if (id >= B.DOOR_URN && id <= B.DOOR_URN + 3) return false;
  if (id >= B.DOOR_UORN && id <= B.DOOR_UORN + 3) return false;
  if (id >= B.LADDER_E && id <= B.LADDER_W) return false;
  if (isTrap(id) && id !== B.TRAP) return false;
  if (id >= B.OAK_STAIRS_E && id <= B.OAK_STAIRS_W) return false;
  if (id >= B.COBBLE_STAIRS_E && id <= B.COBBLE_STAIRS_W) return false;
  if (id >= B.BRICK_STAIRS_E && id <= B.BRICK_STAIRS_W) return false;
  if (id >= B.STONE_BRICK_STAIRS_E && id <= B.STONE_BRICK_STAIRS_W) return false;
  if (id >= B.SANDSTONE_STAIRS_E && id <= B.SANDSTONE_STAIRS_W) return false;
  if (id >= B.NETHER_BRICK_STAIRS_E && id <= B.NETHER_BRICK_STAIRS_W) return false;
  if (id >= B.QUARTZ_STAIRS_E && id <= B.QUARTZ_STAIRS_W) return false;
  return true;
}

export const CREATIVE_BLOCKS: number[] = defs
  .filter((d) => d && creativeVisible(d.id))
  .map((d) => d.id)
  .concat([B.WATER, B.LAVA]);

/**
 * 0 north (−Z), 1 east (+X), 2 south (+Z), 3 west (−X). -1 gdy to nie drzwi.
 *
 * 2.29: `facing` znaczy to samo co w wanilii – kierunek, w którym patrzył
 * gracz, stawiając drzwi. Skrzydło stoi więc po PRZECIWNEJ stronie kratki
 * (tak jak `DoorBlock#getShape` w Minecrafcie), a nie po stronie `facing`.
 */
export function doorFacing(id: number): number {
  if (id >= B.DOOR_N && id <= B.DOOR_W) return id - B.DOOR_N;
  if (id >= B.DOOR_ON && id <= B.DOOR_OW) return id - B.DOOR_ON;
  if (id >= B.DOOR_UN && id <= B.DOOR_UW) return id - B.DOOR_UN;
  if (id >= B.DOOR_UON && id <= B.DOOR_UOW) return id - B.DOOR_UON;
  if (id >= B.DOOR_RN && id <= B.DOOR_RN + 3) return id - B.DOOR_RN;
  if (id >= B.DOOR_ORN && id <= B.DOOR_ORN + 3) return id - B.DOOR_ORN;
  if (id >= B.DOOR_URN && id <= B.DOOR_URN + 3) return id - B.DOOR_URN;
  if (id >= B.DOOR_UORN && id <= B.DOOR_UORN + 3) return id - B.DOOR_UORN;
  return -1;
}
export function isDoor(id: number): boolean {
  return doorFacing(id) >= 0;
}
export function isDoorTop(id: number): boolean {
  return (id >= B.DOOR_UN && id <= B.DOOR_UW) || (id >= B.DOOR_UON && id <= B.DOOR_UOW) ||
    (id >= B.DOOR_URN && id <= B.DOOR_URN + 3) || (id >= B.DOOR_UORN && id <= B.DOOR_UORN + 3);
}
export function isDoorOpen(id: number): boolean {
  return (id >= B.DOOR_ON && id <= B.DOOR_OW) || (id >= B.DOOR_UON && id <= B.DOOR_UOW) ||
    (id >= B.DOOR_ORN && id <= B.DOOR_ORN + 3) || (id >= B.DOOR_UORN && id <= B.DOOR_UORN + 3);
}
/** 0 – zawias z lewej, 1 – z prawej (waniliowe `hinge=left|right`). */
export function doorHinge(id: number): number {
  if (id >= B.DOOR_RN && id <= B.DOOR_RN + 3) return 1;
  if (id >= B.DOOR_ORN && id <= B.DOOR_ORN + 3) return 1;
  if (id >= B.DOOR_URN && id <= B.DOOR_URN + 3) return 1;
  if (id >= B.DOOR_UORN && id <= B.DOOR_UORN + 3) return 1;
  return 0;
}
export function doorPair(facing: number, open: boolean, top: boolean, hinge = 0): number {
  if (hinge) return (top ? (open ? B.DOOR_UORN : B.DOOR_URN) : (open ? B.DOOR_ORN : B.DOOR_RN)) + facing;
  if (top) return (open ? B.DOOR_UON : B.DOOR_UN) + facing;
  return (open ? B.DOOR_ON : B.DOOR_N) + facing;
}

/**
 * Prostokąt płyty drzwi w planie kratki: `[x0, z0, x1, z1]`.
 *
 * Wartości wprost z waniliowych modeli (`door_bottom_left_open` itd.) i z
 * `DoorBlock#getShape`: zamknięte skrzydło leży po przeciwnej stronie niż
 * `facing`, otwarte obraca się o 90° wokół zawiasu.
 */
export function doorPlate(id: number): [number, number, number, number] {
  const t = 0.1875;
  const f = doorFacing(id);
  if (f < 0) return [0, 0, 1, 1];
  const open = isDoorOpen(id);
  if (!open) {
    if (f === 0) return [0, 1 - t, 1, 1];
    if (f === 1) return [0, 0, t, 1];
    if (f === 2) return [0, 0, 1, t];
    return [1 - t, 0, 1, 1];
  }
  const left = doorHinge(id) === 0;
  if (f === 0) return left ? [0, 0, t, 1] : [1 - t, 0, 1, 1];
  if (f === 1) return left ? [0, 0, 1, t] : [0, 1 - t, 1, 1];
  if (f === 2) return left ? [1 - t, 0, 1, 1] : [0, 0, t, 1];
  return left ? [0, 1 - t, 1, 1] : [0, 0, 1, t];
}

/** 0 north (−Z), 1 east (+X), 2 south (+Z), 3 west (−X); -1 gdy to nie łóżko. */
export function bedFacing(id: number): number {
  if (id === B.BED) return 0;
  if (id >= B.BED_E && id <= B.BED_W) return id - B.BED_E + 1;
  if (id >= B.BED_HEAD_N && id <= B.BED_HEAD_W) return id - B.BED_HEAD_N;
  return -1;
}
export function isBed(id: number): boolean {
  return bedFacing(id) >= 0;
}
export function isBedHead(id: number): boolean {
  return id >= B.BED_HEAD_N && id <= B.BED_HEAD_W;
}
/** Stopa lub wezgłowie wskazującym na `facing` (głowa leży dalej od gracza). */
export function bedPart(facing: number, head: boolean): number {
  if (head) return B.BED_HEAD_N + facing;
  return facing === 0 ? B.BED : B.BED_E + facing - 1;
}

export function ladderFacing(id: number): number {
  return id >= B.LADDER_N && id <= B.LADDER_W ? id - B.LADDER_N : -1;
}
export function isLadder(id: number): boolean {
  return ladderFacing(id) >= 0;
}

export function isTrap(id: number): boolean {
  return id === B.TRAP || (id >= B.TRAP_N && id <= B.TRAP_W) ||
    (id >= B.TRAP_BOTTOM_N && id <= B.TRAP_OPEN_TOP_W);
}
export function isTrapOpen(id: number): boolean {
  return (id >= B.TRAP_N && id <= B.TRAP_W) ||
    (id >= B.TRAP_OPEN_BOTTOM_N && id <= B.TRAP_OPEN_TOP_W);
}
/** Legacy wings historically closed into the upper panel. */
export function isTrapTop(id: number): boolean {
  if (id >= B.TRAP && id <= B.TRAP_W) return true;
  return isTrap(id) && !!((id - B.TRAP_BOTTOM_N) & 4);
}
/** Edge occupied by an open panel (N/E/S/W), not Java's opposite FACING.
 * The legacy closed panel has no persisted orientation. */
export function trapFacing(id: number): number {
  if (id === B.TRAP) return -1;
  if (id >= B.TRAP_N && id <= B.TRAP_W) return id - B.TRAP_N;
  return isTrap(id) ? (id - B.TRAP_BOTTOM_N) % 4 : -1;
}
export function trapIdFor(facing: number, top: boolean, open = false): number {
  return B.TRAP_BOTTOM_N + (facing & 3) + (top ? 4 : 0) + (open ? 8 : 0);
}

/** Horizontal facing from a face normal that points toward the player. */
export function facingFromNormal(nx: number, nz: number): number {
  if (Math.abs(nx) > Math.abs(nz)) return nx > 0 ? 1 : 3;
  return nz > 0 ? 2 : 0;
}

// ---------- 1.7 helpers ----------

export function isStairsTop(id: number): boolean {
  return id >= B.OAK_STAIRS_TOP_N && id < B.OAK_STAIRS_TOP_N + 28;
}
export function isStairs(id: number): boolean {
  return (id >= B.OAK_STAIRS_N && id <= B.QUARTZ_STAIRS_W) || isStairsTop(id);
}
export function stairsFacing(id: number): number {
  return isStairs(id)
    ? (isStairsTop(id) ? id - B.OAK_STAIRS_TOP_N : id - B.OAK_STAIRS_N) % 4
    : -1;
}
export function stairsBase(id: number): number {
  if (!isStairs(id)) return id;
  return (
    B.OAK_STAIRS_N +
    Math.floor(
      (isStairsTop(id) ? id - B.OAK_STAIRS_TOP_N : id - B.OAK_STAIRS_N) / 4
    ) *
      4
  );
}
export function stairsId(id: number, facing: number, top = false): number {
  return (
    stairsBase(id) +
    (facing & 3) +
    (top ? B.OAK_STAIRS_TOP_N - B.OAK_STAIRS_N : 0)
  );
}
export function stairsBoxesAt(
  get: (x: number, y: number, z: number) => number,
  x: number,
  y: number,
  z: number
): Float32Array {
  const id = get(x, y, z),
    state = { facing: stairsFacing(id), top: isStairsTop(id) };
  const shape = stairShape(
    (nx, ny, nz) => {
      const n = get(nx, ny, nz);
      return isStairs(n)
        ? { facing: stairsFacing(n), top: isStairsTop(n) }
        : null;
    },
    x,
    y,
    z,
    state
  );
  return stairBoxes(state.facing, state.top, shape);
}
/** Building variants are block states, never separate inventory items. */
export function buildingItem(id: number): number {
  if (isFurnace(id)) return B.FURNACE;
  if (isTrap(id)) return B.TRAP;
  if (id === B.CAMPFIRE_OFF) return B.CAMPFIRE;
  return isStairs(id) ? stairsBase(id) : isSlab(id) ? slabBase(id) : id;
}
/** 4.52.3: rusztowanie – wspinaczka, wsparcie sieci i spadanie (1.14). */
export function isScaffolding(id: number): boolean {
  return id === B.SCAFFOLDING;
}

export function isSlabDouble(id: number): boolean {
  return id >= B.OAK_SLAB_DOUBLE && id <= B.QUARTZ_SLAB_DOUBLE;
}
export function slabDouble(id: number): number {
  return B.OAK_SLAB_DOUBLE + (slabBase(id) - B.OAK_SLAB) / 2;
}
export function isSlab(id: number): boolean {
  return (id >= B.OAK_SLAB && id <= B.QUARTZ_SLAB_TOP)||isSlabDouble(id);
}
export function isSlabTop(id: number): boolean {
  return id === B.OAK_SLAB_TOP || id === B.STONE_SLAB_TOP || id === B.COBBLE_SLAB_TOP || id === B.BRICK_SLAB_TOP || id === B.SANDSTONE_SLAB_TOP || id === B.NETHER_BRICK_SLAB_TOP || id === B.QUARTZ_SLAB_TOP;
}
export function isSlabBottom(id: number): boolean {
  return id === B.OAK_SLAB || id === B.STONE_SLAB || id === B.COBBLE_SLAB || id === B.BRICK_SLAB || id === B.SANDSTONE_SLAB || id === B.NETHER_BRICK_SLAB || id === B.QUARTZ_SLAB;
}
export function slabBase(id: number): number {
  if(isSlabDouble(id))return B.OAK_SLAB+(id-B.OAK_SLAB_DOUBLE)*2;
  if (id === B.OAK_SLAB || id === B.OAK_SLAB_TOP) return B.OAK_SLAB;
  if (id === B.STONE_SLAB || id === B.STONE_SLAB_TOP) return B.STONE_SLAB;
  if (id === B.COBBLE_SLAB || id === B.COBBLE_SLAB_TOP) return B.COBBLE_SLAB;
  if (id === B.BRICK_SLAB || id === B.BRICK_SLAB_TOP) return B.BRICK_SLAB;
  if (id === B.SANDSTONE_SLAB || id === B.SANDSTONE_SLAB_TOP) return B.SANDSTONE_SLAB;
  if (id === B.NETHER_BRICK_SLAB || id === B.NETHER_BRICK_SLAB_TOP) return B.NETHER_BRICK_SLAB;
  if (id === B.QUARTZ_SLAB || id === B.QUARTZ_SLAB_TOP) return B.QUARTZ_SLAB;
  return id;
}

/** Full block that a pair of slabs turns into (2.3 – one place, no if-chains). */
const SLAB_FULL: Record<number, number> = {
  [B.OAK_SLAB]: B.PLANKS,
  [B.STONE_SLAB]: B.STONE,
  [B.COBBLE_SLAB]: B.COBBLE,
  [B.BRICK_SLAB]: B.BRICK,
  [B.SANDSTONE_SLAB]: B.SANDSTONE,
  [B.NETHER_BRICK_SLAB]: B.NETHER_BRICKS,
  [B.QUARTZ_SLAB]: B.QUARTZ_BLOCK,
};
export function slabFullBlock(base: number): number {
  return SLAB_FULL[base] ?? base;
}
export function isLever(id: number): boolean {
  return id === B.LEVER || id === B.LEVER_ON;
}
export function isLeverOn(id: number): boolean {
  return id === B.LEVER_ON;
}
export function isButton(id: number): boolean {
  return id === B.BUTTON || id === B.BUTTON_ON;
}
export function isButtonOn(id: number): boolean {
  return id === B.BUTTON_ON;
}
export function isRedstoneLamp(id: number): boolean {
  return id === B.REDSTONE_LAMP || id === B.REDSTONE_LAMP_ON;
}
export function isRedstoneLampOn(id: number): boolean {
  return id === B.REDSTONE_LAMP_ON;
}
export function isRedstoneTorch(id: number): boolean {
  return id === B.REDSTONE_TORCH || id === B.REDSTONE_TORCH_OFF;
}
export function isRedstoneTorchOn(id: number): boolean {
  return id === B.REDSTONE_TORCH;
}
export function isPiston(id: number): boolean {
  return id === B.PISTON || id === B.STICKY_PISTON;
}
export function isPistonHead(id: number): boolean {
  return id === B.PISTON_HEAD;
}
/* ---------------------------------------------------------------- 2.32 skrzynia */
/** Czy to skrzynia w dowolnym wariancie (zwykła albo z łupem, każdy kierunek). */
export function isChestBlock(id: number): boolean {
  return (
    id === B.CHEST || id === B.LOOT_CHEST ||
    (id >= B.CHEST_E && id <= B.CHEST_W) || (id >= B.LOOT_CHEST_E && id <= B.LOOT_CHEST_W)
  );
}

/** Skrzynia z łupem (ta, która po pierwszym otwarciu staje się zwykłą). */
export function isLootChest(id: number): boolean {
  return id === B.LOOT_CHEST || (id >= B.LOOT_CHEST_E && id <= B.LOOT_CHEST_W);
}

/**
 * Kierunek skrzyni: 0 = przód na południe (+z), 1 = wschód (+x),
 * 2 = północ (−z), 3 = zachód (−x). Tak jak `facing` w wanilii.
 */
export function chestFacing(id: number): number {
  if (id === B.CHEST_E || id === B.LOOT_CHEST_E) return 1;
  if (id === B.CHEST_N || id === B.LOOT_CHEST_N) return 2;
  if (id === B.CHEST_W || id === B.LOOT_CHEST_W) return 3;
  return 0;
}

/**
 * 2.32: kierunek od LEWEJ połówki do jej sąsiada.
 *
 * Lewa połówka to ta po lewej ręce gracza stojącego przodem do skrzyni
 * (`up × (−facing)`), czyli: przód +z → lewo −x, przód +x → lewo +z,
 * przód −z → lewo +x, przód −x → lewo −z. Skrzynia, która ma sąsiada po
 * swojej lewej, jest połówką prawą (bo to sąsiad jest lewy) – dlatego ten
 * wektor wskazuje od lewej połówki do partnera, a nie „w lewo” od gracza.
 */
export function chestLeftDir(facing: number): [number, number] {
  switch (((Math.round(facing) % 4) + 4) % 4) {
    case 0: return [1, 0];   // lewa połówka stoi na mniejszym x, partner na +x
    case 1: return [0, -1];  // przód +x → lewa połówka na większym z, partner na −z
    case 2: return [-1, 0];  // przód −z → partner na −x
    default: return [0, 1];  // przód −x → partner na +z
  }
}

/** Id skrzyni dla podanego kierunku (0–3) i rodzaju (łup albo zwykła). */
export function chestIdFor(facing: number, loot = false): number {
  const f = ((Math.round(facing) % 4) + 4) % 4;
  if (loot) return [B.LOOT_CHEST, B.LOOT_CHEST_E, B.LOOT_CHEST_N, B.LOOT_CHEST_W][f];
  return [B.CHEST, B.CHEST_E, B.CHEST_N, B.CHEST_W][f];
}

/**
 * Kierunek, w którym skrzynia ma patrzeć, gdy stawia ją gracz: przodem do
 * niego, jak w wanilii (`getStateForPlacement` bierze `Direction.getNearest`).
 */
export function chestFacingTowards(dx: number, dz: number): number {
  if (Math.abs(dx) > Math.abs(dz)) return dx > 0 ? 1 : 3;
  return dz > 0 ? 0 : 2;
}

export function isPortal(id: number): boolean {
  return id === B.NETHER_PORTAL;
}
export function isRail(id: number): boolean {
  return id === B.RAIL || id === B.POWERED_RAIL || id === B.DETECTOR_RAIL || id === B.RAIL_EW || id === B.POWERED_RAIL_EW || id === B.DETECTOR_RAIL_EW;
}
export function isPressurePlate(id: number): boolean {
  return id === B.OAK_PRESSURE_PLATE || id === B.OAK_PRESSURE_PLATE_ON || id === B.STONE_PRESSURE_PLATE || id === B.STONE_PRESSURE_PLATE_ON;
}
export function isPressurePlateOn(id: number): boolean {
  return id === B.OAK_PRESSURE_PLATE_ON || id === B.STONE_PRESSURE_PLATE_ON;
}
export function isRedstoneWire(id: number): boolean {
  return id === B.REDSTONE_WIRE || id === B.REDSTONE_WIRE_ON;
}
export function isStorageBlock(id: number): boolean {
  return isChestBlock(id) || id === B.BARREL || id === B.DISPENSER || id === B.HOPPER || id === B.SHULKER_BOX;
}
export function isFurnaceBlock(id: number): boolean {
  return isFurnace(id) || id === B.BLAST_FURNACE || id === B.SMOKER;
}
export function isRedstoneSource(id: number): boolean {
  return id === B.REDSTONE_BLOCK || id === B.LEVER_ON || id === B.BUTTON_ON || id === B.REDSTONE_TORCH || id === B.OAK_PRESSURE_PLATE_ON || id === B.STONE_PRESSURE_PLATE_ON || id === B.OBSERVER_ON || id === B.REPEATER_ON || id === B.COMPARATOR_ON;
}
export function isNetherBlock(id: number): boolean {
  return id === B.NETHERRACK || id === B.SOUL_SAND || id === B.SOUL_SOIL || id === B.NETHER_BRICKS || id === B.BASALT || id === B.BLACKSTONE || id === B.MAGMA || id === B.SHROOMLIGHT || id === B.CRYING_OBSIDIAN || id === B.QUARTZ_BLOCK || id === B.QUARTZ_PILLAR || id === B.QUARTZ_ORE;
}

/** Source identity is intentionally distinct from derived flow. */
export function isWater(id: number): boolean {
  return id === B.WATER || (id >= B.WATER_FLOW_1 && id <= B.WATER_FALL);
}
export function waterLevel(id: number): number {
  return id >= B.WATER_FLOW_1 && id <= B.WATER_FLOW_7 ? id - B.WATER_FLOW_1 + 1 : 0;
}
export function waterHeight(id: number): number {
  return id === B.WATER_FALL ? 1 : isWater(id) ? (8 - waterLevel(id)) / 9 : 0;
}

/** Furnace state: N/E/S/W, with original IDs 28/53 preserving south-facing saves. */
export function isFurnace(id: number): boolean {
  return id === B.FURNACE || id === B.FURNACE_ON || (id >= B.FURNACE_N && id <= B.FURNACE_ON_W);
}
export function furnaceFacing(id: number): number {
  if (id === B.FURNACE_N || id === B.FURNACE_ON_N) return 0;
  if (id === B.FURNACE_E || id === B.FURNACE_ON_E) return 1;
  if (id === B.FURNACE_W || id === B.FURNACE_ON_W) return 3;
  return 2;
}
export function furnaceIdFor(facing: number, lit = false): number {
  const f = ((Math.round(facing) % 4) + 4) % 4;
  if (f === 0) return lit ? B.FURNACE_ON_N : B.FURNACE_N;
  if (f === 1) return lit ? B.FURNACE_ON_E : B.FURNACE_E;
  if (f === 3) return lit ? B.FURNACE_ON_W : B.FURNACE_W;
  return lit ? B.FURNACE_ON : B.FURNACE;
}
/** Engine yaw looks along -Z at zero; Java yaw is PI minus this angle.
 * Java's horizontal quadrant selection is independent of pitch and hit position. */
export function furnaceFacingForYaw(yaw: number): number {
  if (!Number.isFinite(yaw)) return 2;
  return ((Math.floor(2.5 - yaw / (Math.PI / 2)) % 4) + 4) % 4;
}
/** Reverse the model's Y rotation, then use Java cube's implicit up/down UVs.
 * Input x/z are cube corner coordinates, output is TILE_UV4 corner index. */
export function furnaceCapCorner(id: number, face: number, x: number, z: number): number {
  const f = furnaceFacing(id);
  const u = f === 0 ? x : f === 1 ? z : f === 2 ? 1-x : 1-z;
  const v = f === 0 ? z : f === 1 ? 1-x : f === 2 ? 1-z : x;
  return u | ((face === 3 ? 1-v : v) << 1);
}
