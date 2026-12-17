import {
  B,
  BLOCKS,
  buildingItem,
  isBed,
  isChestBlock,
  isDoor,
  isLadder,
  isTrap,
} from "../src/game/blocks";
import { I } from "../src/game/items";
import { railBase } from "../src/game/rails";
/** Explicit representations only: no claim that absent native blocks exist. */
const names: Record<string, number> = {
  air: B.AIR,
  grass_block: B.GRASS,
  dirt: B.DIRT,
  stone: B.STONE,
  cobblestone: B.COBBLE,
  oak_log: B.LOG,
  oak_leaves: B.LEAVES,
  oak_planks: B.PLANKS,
  sand: B.SAND,
  water: B.WATER,
  glass: B.GLASS,
  bedrock: B.BEDROCK,
  gravel: B.GRAVEL,
  coal_ore: B.COAL_ORE,
  iron_ore: B.IRON_ORE,
  gold_ore: B.GOLD_ORE,
  diamond_ore: B.DIAMOND_ORE,
  bricks: B.BRICK,
  snow_block: B.SNOW,
  cactus: B.CACTUS,
  birch_log: B.BIRCH_LOG,
  birch_leaves: B.BIRCH_LEAVES,
  tnt: B.TNT,
  glowstone: B.GLOWSTONE,
  bookshelf: B.BOOKSHELF,
  crafting_table: B.CRAFTING,
  furnace: B.FURNACE,
  obsidian: B.OBSIDIAN,
  stone_bricks: B.STONE_BRICKS,
  ice: B.ICE,
  short_grass: B.TALLGRASS,
  poppy: B.FLOWER_RED,
  dandelion: B.FLOWER_YELLOW,
  lava: B.LAVA,
  sandstone: B.SANDSTONE,
  pumpkin: B.PUMPKIN,
  mossy_cobblestone: B.MOSSY,
  clay: B.CLAY,
  torch: B.TORCH,
  oak_sapling: B.SAPLING,
  birch_sapling: B.BIRCH_SAPLING,
  farmland: B.FARMLAND,
  red_bed: B.BED,
  chest: B.CHEST,
  oak_door: B.DOOR_N,
  ladder: B.LADDER_N,
  oak_fence: B.FENCE,
  oak_trapdoor: B.TRAP,
  campfire: B.CAMPFIRE,
  iron_block: B.IRON_BLOCK,
  gold_block: B.GOLD_BLOCK,
  diamond_block: B.DIAMOND_BLOCK,
  lapis_ore: B.LAPIS_ORE,
  lapis_block: B.LAPIS_BLOCK,
  enchanting_table: B.ENCHANT,
  sugar_cane: B.SUGARCANE,
  dirt_path: B.PATH,
  hay_block: B.HAY,
  lantern: B.LANTERN,
  emerald_ore: B.EMERALD_ORE,
  emerald_block: B.EMERALD_BLOCK,
  bell: B.BELL,
  redstone_ore: B.REDSTONE_ORE,
  redstone_block: B.REDSTONE_BLOCK,
  redstone_torch: B.REDSTONE_TORCH,
  redstone_lamp: B.REDSTONE_LAMP,
  lever: B.LEVER,
  stone_button: B.BUTTON,
  piston: B.PISTON,
  piston_head: B.PISTON_HEAD,
  sticky_piston: B.STICKY_PISTON,
  slime_block: B.SLIME_BLOCK,
  observer: B.OBSERVER,
  dispenser: B.DISPENSER,
  note_block: B.NOTE_BLOCK,
  netherrack: B.NETHERRACK,
  soul_sand: B.SOUL_SAND,
  nether_bricks: B.NETHER_BRICKS,
  nether_quartz_ore: B.QUARTZ_ORE,
  quartz_block: B.QUARTZ_BLOCK,
  quartz_pillar: B.QUARTZ_PILLAR,
  magma_block: B.MAGMA,
  end_stone: B.END_STONE,
  end_stone_bricks: B.END_BRICKS,
  purpur_block: B.PURPUR_BLOCK,
  purpur_pillar: B.PURPUR_PILLAR,
  nether_portal: B.NETHER_PORTAL,
  terracotta: B.TERRACOTTA,
  rail: B.RAIL,
  powered_rail: B.POWERED_RAIL,
  detector_rail: B.DETECTOR_RAIL,
  anvil: B.ANVIL,
  brewing_stand: B.BREWING,
  shroomlight: B.SHROOMLIGHT,
  basalt: B.BASALT,
  blackstone: B.BLACKSTONE,
  soul_soil: B.SOUL_SOIL,
  crying_obsidian: B.CRYING_OBSIDIAN,
  target: B.TARGET,
  honey_block: B.HONEY_BLOCK,
  honeycomb_block: B.HONEYCOMB_BLOCK,
  mud: B.MUD,
  acacia_log: B.ACACIA_LOG,
  acacia_leaves: B.ACACIA_LEAVES,
  jungle_leaves: B.JUNGLE_LEAVES,
  lily_pad: B.LILY_PAD,
  glass_pane: B.GLASS_PANE,
  fire: B.FIRE,
  soul_fire: B.SOUL_FIRE,
  // 4.52.3: reszta1.14 – bambus, rusztowanie i wykuta lada
  bamboo: B.BAMBOO,
  scaffolding: B.SCAFFOLDING,
  lectern: B.LECTERN,
  // 4.52.4: Nether (1.16)
  gilded_blackstone: B.GILDED_BLACKSTONE,
  nether_gold_ore: B.NETHER_GOLD_ORE,
  bread: I.BREAD,
  stick: I.STICK,
  coal: I.COAL,
  charcoal: I.CHARCOAL,
  iron_ingot: I.IRON,
  gold_ingot: I.GOLD,
  diamond: I.DIAMOND,
  blaze_rod: I.BLAZE_ROD,
  nether_brick: I.NETHER_BRICK_ITEM,
  quartz: I.QUARTZ,
  paper: I.PAPER,
  book: I.BOOK,
  leather: I.LEATHER,
  wheat: I.WHEAT,
  glass_bottle: I.BOTTLE,
};
for (const color of [
  "WHITE",
  "RED",
  "BLUE",
  "GREEN",
  "YELLOW",
  "BLACK",
  "ORANGE",
  "MAGENTA",
  "LIGHT_BLUE",
  "LIME",
  "PINK",
  "GRAY",
  "LIGHT_GRAY",
  "CYAN",
  "PURPLE",
  "BROWN",
])
  names[color.toLowerCase() + "_wool"] = B[("WOOL_" + color) as keyof typeof B];
for (const [native, project] of [
  ["wooden", "WOOD"],
  ["stone", "STONE"],
  ["iron", "IRON"],
  ["golden", "GOLD"],
  ["diamond", "DIAMOND"],
  ["netherite", "NETHERITE"],
])
  for (const [kind, short] of [
    ["pickaxe", "PICK"],
    ["axe", "AXE"],
    ["shovel", "SHOVEL"],
    ["sword", "SWORD"],
    ["hoe", "HOE"],
  ])
    names[native + "_" + kind] = I[(project + "_" + short) as keyof typeof I];
names.shears = I.SHEARS;
for (const color of ["WHITE", "RED", "BLUE", "GREEN", "YELLOW", "BLACK", "ORANGE", "MAGENTA", "LIGHT_BLUE", "LIME", "PINK", "GRAY", "CYAN", "PURPLE", "BROWN"])
  names[color.toLowerCase() + "_concrete"] =
    B[("CONCRETE_" + color) as keyof typeof B];
// 4.46: Expanded building blocks (519–572) bound to exact Java 26.3 block IDs.
Object.assign(names, {
  spruce_log: B.SPRUCE_LOG,
  spruce_planks: B.SPRUCE_PLANKS,
  birch_planks: B.BIRCH_PLANKS,
  dark_oak_log: B.DARK_OAK_LOG,
  dark_oak_planks: B.DARK_OAK_PLANKS,
  cherry_log: B.CHERRY_LOG,
  cherry_planks: B.CHERRY_PLANKS,
  cherry_leaves: B.CHERRY_LEAVES,
  bamboo_planks: B.BAMBOO_PLANKS,
  crimson_planks: B.CRIMSON_PLANKS,
  warped_planks: B.WARPED_PLANKS,
  deepslate: B.DEEPSLATE,
  cobbled_deepslate: B.COBBLED_DEEPSLATE,
  deepslate_bricks: B.DEEPSLATE_BRICKS,
  deepslate_tiles: B.DEEPSLATE_TILES,
  polished_andesite: B.POLISHED_ANDESITE,
  polished_diorite: B.POLISHED_DIORITE,
  polished_granite: B.POLISHED_GRANITE,
  polished_blackstone_bricks: B.POLISHED_BLACKSTONE_BRICKS,
  mud_bricks: B.MUD_BRICKS,
  prismarine: B.PRISMARINE,
  prismarine_bricks: B.PRISMARINE_BRICKS,
  sea_lantern: B.SEA_LANTERN,
  cut_copper: B.CUT_COPPER,
  exposed_copper: B.EXPOSED_COPPER,
  oxidized_copper: B.OXIDIZED_COPPER,
  copper_block: B.COPPER_BLOCK,
  copper_ingot: I.COPPER,
  red_dye: I.RED_DYE,
  yellow_dye: I.YELLOW_DYE,
  green_dye: I.GREEN_DYE,
  blue_dye: I.BLUE_DYE,
  black_dye: I.BLACK_DYE,
  chiseled_stone_bricks: B.CHISELED_STONE_BRICKS,
  cracked_stone_bricks: B.CRACKED_STONE_BRICKS,
  smooth_stone: B.SMOOTH_STONE,
  white_stained_glass: B.WHITE_STAINED_GLASS,
  blue_stained_glass: B.BLUE_STAINED_GLASS,
  red_stained_glass: B.RED_STAINED_GLASS,
  yellow_stained_glass: B.YELLOW_STAINED_GLASS,
  lime_stained_glass: B.LIME_STAINED_GLASS,
  purple_stained_glass: B.PURPLE_STAINED_GLASS,
  soul_lantern: B.SOUL_LANTERN,
  barrel: B.BARREL,
  moss_block: B.MOSS_BLOCK,
  calcite: B.CALCITE,
  tuff: B.TUFF,
  white_carpet: B.WHITE_CARPET,
  red_carpet: B.RED_CARPET,
  blue_carpet: B.BLUE_CARPET,
  green_carpet: B.GREEN_CARPET,
  yellow_carpet: B.YELLOW_CARPET,
  // 4.48: Placeable signs, pressure plates, Eye of Ender, Saddle & The End
  oak_sign: B.OAK_SIGN,
  oak_pressure_plate: B.OAK_PRESSURE_PLATE,
  stone_pressure_plate: B.STONE_PRESSURE_PLATE,
  ender_eye: I.EYE_OF_ENDER,
  saddle: I.SADDLE,
  end_portal_frame: B.END_PORTAL_FRAME,
  dragon_egg: B.DRAGON_EGG,
  // 4.50: Ender Chest & Milk Bucket
  ender_chest: B.ENDER_CHEST,
  milk_bucket: I.MILK_BUCKET,
  // 4.51: Transport, Redstone 2.0, Netherite/Beacon, Workstations, Combat 2.0 & Music
  hopper: B.HOPPER,
  repeater: B.REPEATER,
  comparator: B.COMPARATOR,
  ancient_debris: B.ANCIENT_DEBRIS,
  smithing_table: B.SMITHING_TABLE,
  beacon: B.BEACON,
  blast_furnace: B.BLAST_FURNACE,
  smoker: B.SMOKER,
  stonecutter: B.STONECUTTER,
  shulker_box: B.SHULKER_BOX,
  jukebox: B.JUKEBOX,
  minecart: I.MINECART,
  elytra: I.ELYTRA,
  firework_rocket: I.FIREWORK_ROCKET,
  snowball: I.SNOWBALL,
  egg: I.EGG,
  netherite_scrap: I.NETHERITE_SCRAP,
  netherite_ingot: I.NETHERITE_INGOT,
  crossbow: I.CROSSBOW,
  trident: I.TRIDENT,
  music_disc_cat: I.MUSIC_DISC_CAT,
  music_disc_blocks: I.MUSIC_DISC_STAL,
  music_disc_pigstep: I.MUSIC_DISC_PIGSTEP,
  // 4.52.5: Jaskinie i klify (1.17–1.18) – wszystkie nowe bloki muszą mieć
  // binding, bo `nativeBlocks` rzuca wyjątek na każdy blok bez wpisu.
  copper_ore: B.COPPER_ORE,
  deepslate_copper_ore: B.DEEPSLATE_COPPER_ORE,
  deepslate_coal_ore: B.DEEPSLATE_COAL_ORE,
  deepslate_iron_ore: B.DEEPSLATE_IRON_ORE,
  deepslate_gold_ore: B.DEEPSLATE_GOLD_ORE,
  deepslate_diamond_ore: B.DEEPSLATE_DIAMOND_ORE,
  deepslate_lapis_ore: B.DEEPSLATE_LAPIS_ORE,
  deepslate_redstone_ore: B.DEEPSLATE_REDSTONE_ORE,
  deepslate_emerald_ore: B.DEEPSLATE_EMERALD_ORE,
  polished_deepslate: B.POLISHED_DEEPSLATE,
  chiseled_deepslate: B.CHISELED_DEEPSLATE,
  dripstone_block: B.DRIPSTONE_BLOCK,
  pointed_dripstone: B.POINTED_DRIPSTONE,
  smooth_basalt: B.SMOOTH_BASALT,
  moss_carpet: B.MOSS_CARPET,
  azalea: B.AZALEA,
  azalea_leaves: B.AZALEA_LEAVES,
  flowering_azalea: B.FLOWERING_AZALEA,
  glow_lichen: B.GLOW_LICHEN,
  cave_vines: B.CAVE_VINE,
  cave_vines_plant: B.CAVE_VINE_BERRIES,
  tinted_glass: B.TINTED_GLASS,
  lightning_rod: B.LIGHTNING_ROD,
  budding_amethyst: B.BUDDING_AMETHYST,
  amethyst_cluster: B.AMETHYST_CLUSTER,
  raw_copper_block: B.RAW_COPPER_BLOCK,
  raw_copper: I.RAW_COPPER,
  glow_berries: I.GLOW_BERRIES,
  glow_ink_sac: I.GLOW_INK_SAC,
  // 4.52.6: Deep Dark (1.19) – rodzina skulków.
  sculk: B.SCULK,
  sculk_vein: B.SCULK_VEIN,
  sculk_catalyst: B.SCULK_CATALYST,
  sculk_shrieker: B.SCULK_SHRIEKER,
  sculk_sensor: B.SCULK_SENSOR,
  calibrated_sculk_sensor: B.CALIBRATED_SCULK_SENSOR,
  // 4.52.7: Ślady i opowieści (1.20) – wiśnie i archeologia.
  cherry_sapling: B.CHERRY_SAPLING,
  suspicious_sand: B.SUSPICIOUS_SAND,
  suspicious_gravel: B.SUSPICIOUS_GRAVEL,
  decorated_pot: B.DECORATED_POT,
});
for (const [prefix, native] of [
  ["OAK", "oak"],
  ["COBBLE", "cobblestone"],
  ["BRICK", "brick"],
  ["STONE_BRICK", "stone_brick"],
  ["SANDSTONE", "sandstone"],
  ["NETHER_BRICK", "nether_brick"],
  ["QUARTZ", "quartz"],
])
  names[native + "_stairs"] = B[(prefix + "_STAIRS_N") as keyof typeof B];
for (const [prefix, native] of [
  ["OAK", "oak"],
  ["STONE", "stone"],
  ["COBBLE", "cobblestone"],
  ["BRICK", "brick"],
  ["SANDSTONE", "sandstone"],
  ["NETHER_BRICK", "nether_brick"],
  ["QUARTZ", "quartz"],
])
  names[native + "_slab"] = B[(prefix + "_SLAB") as keyof typeof B];
export const nativeItems = names;
const reverse = Object.fromEntries(
  Object.entries(names)
    .filter(([, id]) => !!BLOCKS[id])
    .map(([n, id]) => [id, n]),
);
export const nativeBlocks: Record<number, string> = {};
for (const def of BLOCKS.filter(Boolean)) {
  const id = def.id;
  const canonical = isDoor(id)
    ? B.DOOR_N
    : isLadder(id)
      ? B.LADDER_N
      : isTrap(id)
        ? B.TRAP
        : isBed(id)
          ? B.BED
          : isChestBlock(id)
            ? B.CHEST
            : id === B.FARMLAND_WET
              ? B.FARMLAND
              : id === B.REDSTONE_LAMP_ON
                ? B.REDSTONE_LAMP
                : id === B.BUTTON_ON
                  ? B.BUTTON
                  : id === B.LEVER_ON
                    ? B.LEVER
                    : id === B.REDSTONE_TORCH_OFF
                      ? B.REDSTONE_TORCH
                      : id === B.OAK_PRESSURE_PLATE_ON
                        ? B.OAK_PRESSURE_PLATE
                        : id === B.STONE_PRESSURE_PLATE_ON
                          ? B.STONE_PRESSURE_PLATE
                          : id === B.END_PORTAL_FRAME_EYE
                            ? B.END_PORTAL_FRAME
                            : id === B.OBSERVER_ON
                              ? B.OBSERVER
                              : id === B.REPEATER_ON
                                ? B.REPEATER
                                : id === B.COMPARATOR_ON
                                  ? B.COMPARATOR
                                  : id >= B.CROP0 && id <= B.CROP3
                              ? B.CROP0
                              : id >= B.WATER_FLOW_1 && id <= B.WATER_FALL
                                ? B.WATER
                                : buildingItem(railBase(id));
  nativeBlocks[id] =
    id === B.REDSTONE_WIRE || id === B.REDSTONE_WIRE_ON
      ? "redstone_wire"
      : id === B.END_PORTAL
        ? "end_portal"
        : canonical === B.CROP0
          ? "wheat"
          : reverse[canonical];
  if (!nativeBlocks[id])
    throw Error("Missing explicit native block binding " + id);
}
