import { NATIVE_MINING_TOOLS, NATIVE_PICK_BLOCKS } from './art/survivalMining.generated';
import { destroyProgress, efficiencyBonus, MINING_TICK, type MiningEnvironment } from './mining';
import { railBase } from './rails';
import { B, BLOCKS, RENDER, isDoor, isLadder, isTrap, isChestBlock, stairsBase, slabBase, buildingItem, isSlabDouble } from './blocks';
import type { Stack } from './inventory';

/** Item ids sit above block ids so a stack can hold either. */
export const I = {
  STICK: 100,
  COAL: 101,
  IRON: 102,
  GOLD: 103,
  DIAMOND: 104,
  GUNPOWDER: 105,
  SEEDS: 106,
  WHEAT: 107,
  APPLE: 108,
  BREAD: 109,
  RAW_PORK: 110,
  COOKED_PORK: 111,
  RAW_BEEF: 112,
  COOKED_BEEF: 113,
  RAW_CHICKEN: 114,
  COOKED_CHICKEN: 115,
  BUCKET: 116,
  WATER_BUCKET: 117,
  LAVA_BUCKET: 118,
  WOOD_PICK: 120,
  STONE_PICK: 121,
  IRON_PICK: 122,
  DIAMOND_PICK: 123,
  WOOD_AXE: 124,
  STONE_AXE: 125,
  IRON_AXE: 126,
  DIAMOND_AXE: 127,
  WOOD_SHOVEL: 128,
  STONE_SHOVEL: 129,
  IRON_SHOVEL: 130,
  DIAMOND_SHOVEL: 131,
  WOOD_SWORD: 132,
  STONE_SWORD: 133,
  IRON_SWORD: 134,
  DIAMOND_SWORD: 135,
  WOOD_HOE: 136,
  STONE_HOE: 137,
  IRON_HOE: 138,
  DIAMOND_HOE: 139,
  FLINT: 140,
  SHEARS: 141,
  FLINT_STEEL: 142,
  COMPASS: 143,
  CLOCK: 144,
  STRING: 145,
  BONE: 146,
  FEATHER: 147,
  ARROW: 148,
  BOW: 149,
  LAPIS: 150,
  PAPER: 151,
  BOOK: 152,
  EMERALD: 153,
  LEATHER: 200,
  LEATHER_HELMET: 201,
  LEATHER_CHEST: 202,
  LEATHER_LEGS: 203,
  LEATHER_BOOTS: 204,
  IRON_HELMET: 205,
  IRON_CHEST: 206,
  IRON_LEGS: 207,
  IRON_BOOTS: 208,
  GOLD_HELMET: 209,
  GOLD_CHEST: 210,
  GOLD_LEGS: 211,
  GOLD_BOOTS: 212,
  DIAMOND_HELMET: 213,
  DIAMOND_CHEST: 214,
  DIAMOND_LEGS: 215,
  DIAMOND_BOOTS: 216,
  SHIELD: 217,
  REDSTONE: 230,
  QUARTZ: 231,
  SLIME_BALL: 232,
  NETHER_BRICK_ITEM: 233,
  ENDER_PEARL: 234,
  BLAZE_ROD: 235,
  GHAST_TEAR: 236,
  MAGMA_CREAM: 237,
  HONEYCOMB: 238,
  NETHER_WART: 239,
  GLOWSTONE_DUST: 240,
  // 2.3 „Wyprawa i ratunek” – wędkarstwo, obserwacja i ratunek
  FISHING_ROD: 242,
  RAW_FISH: 243,
  COOKED_FISH: 244,
  RAW_SALMON: 245,
  COOKED_SALMON: 246,
  SPYGLASS: 247,
  TOTEM: 248,
  // 2.4 „Godzina alchemika” – item ids 341–351; block ids 400+ are reserved for 3.0 biomes.
  SUGAR: 341,
  BOTTLE: 342,
  WATER_BOTTLE: 343,
  HONEY_BOTTLE: 344,
  POTION_AWKWARD: 345,
  POTION_HEAL: 346,
  POTION_FIRE: 347,
  POTION_SPEED: 348,
  POTION_NIGHT: 349,
  POTION_STRENGTH: 350,
  POTION_REGEN: 351,
  // Append-only: 352 belongs to hydrated farmland, never reuse it.
  BLAZE_POWDER: 353,
  GOLDEN_CARROT: 354,
  GLISTERING_MELON: 355,
  POTION_MUNDANE: 356,
  POTION_THICK: 357,
  // Append-only, above every existing block and item ID.
  CHARCOAL: 494, RAW_IRON: 495, RAW_GOLD: 496,
  GOLD_PICK:600, GOLD_AXE:601, GOLD_SHOVEL:602, GOLD_SWORD:603, GOLD_HOE:604,
  IRON_NUGGET:605, GOLD_NUGGET:606, COPPER:607, AMETHYST:608, BRICK_ITEM:609, CLAY_BALL:610,
  RED_DYE:611, YELLOW_DYE:612, GREEN_DYE:613, BLUE_DYE:614, BLACK_DYE:615,
  EYE_OF_ENDER: 616, SADDLE: 617, MILK_BUCKET: 618,
  // 4.51: Transport, Throwables, Netherite, Combat 2.0 & Music Discs
  MINECART: 619, ELYTRA: 620, FIREWORK_ROCKET: 621, SNOWBALL: 622, EGG: 623,
  NETHERITE_SCRAP: 624, NETHERITE_INGOT: 625,
  NETHERITE_PICK: 626, NETHERITE_AXE: 627, NETHERITE_SHOVEL: 628, NETHERITE_SWORD: 629, NETHERITE_HOE: 630,
  NETHERITE_HELM: 631, NETHERITE_CHEST: 632, NETHERITE_LEGS: 633, NETHERITE_BOOTS: 634,
  CROSSBOW: 635, TRIDENT: 636,
  MUSIC_DISC_CAT: 637, MUSIC_DISC_STAL: 638, MUSIC_DISC_PIGSTEP: 639,
  ROTTEN_FLESH: 640, WITHER_SKELETON_SKULL: 641, BOAT: 642, OMINOUS_BANNER: 643,
  // 4.52.5: Jaskinie i klify (1.17–1.18) – wspólna przestrzeń ID bloków
  // i przedmiotów kończyła się na648, więc nowe itemy od675.
  RAW_COPPER: 675, GLOW_BERRIES: 676, GLOW_INK_SAC: 677,
  // 4.52.7: Ślady i opowieści (1.20) – archeologia, szczotka i szablony
  // trimów. UWAGA: przedmioty i bloki dzielą jedną przestrzeń ID, więc
  // nowe przedmioty startują za blokami 4.52.7 (684–687).
  SHARD_BLADE: 688, SHARD_ARCHER: 689, SHARD_PRIZE: 690, SHARD_HEART: 691,
  SHARD_FRIEND: 692, SHARD_DANGER: 693, SHARD_HOWL: 694, SHARD_SKULL: 695,
  BRUSH: 696,
  TEMPLATE_COAST: 697, TEMPLATE_DUNE: 698, TEMPLATE_EYE: 699, TEMPLATE_SENTRY: 700,
  TEMPLATE_SILENCE: 701, TEMPLATE_SNOUT: 702, TEMPLATE_SPIRE: 703, TEMPLATE_TIDE: 704,
  TEMPLATE_VEX: 705, TEMPLATE_WARD: 706, TEMPLATE_WILD: 707,
  // 4.52.8: paczki odwagi (1.20.5–1.20.6) – torba.
  BUNDLE: 708,
  // 4.52.10: Buzdygan (1.21) – tylko tryb kreatywny (receptura wymaga
  // heavy_core i breeze_rod spoza gry).
  MACE: 709,
  // 4.52.11: Strzała zatrucia – wariant strzały z efektem (1.9+); spada
  // z Bagniaka zabitego przez gracza (trzeci pool łupów 26.4).
  POISON_ARROW: 710,
} as const;

export type ToolKind = 'pick' | 'axe' | 'shovel' | 'sword' | 'hoe' | 'shears' | 'igniter' | 'bow' | 'shield' | 'rod' | 'spyglass' | 'crossbow' | 'trident' | 'brush' | 'mace';

/** 2.4: effect a potion applies when drunk ('none' = base awkward brew).
 *  4.52: 'wither' (Zaraza – cios witherowego szkieleta) i 'hunger' (Głód –
 *  zgniłe mięso) nie mają własnych mikstur, ale żyją w tym samym systemie. */
export type PotionEffectId = 'none' | 'heal' | 'fire' | 'speed' | 'night' | 'strength' | 'regen' | 'absorption' | 'wither' | 'hunger' | 'bad_omen' | 'hero' | 'darkness' | 'poison';

export interface ItemDef {
  id: number;
  name: string;
  /** Short aliases accepted by /give (Polish, without diacritics, and English). */
  keys: string[];
  kind: 'material' | 'tool' | 'food' | 'bucket' | 'armor' | 'potion';
  tool?: ToolKind;
  tier?: 1 | 2 | 3 | 4 | 5;
  material?: 'gold';
  miningSpeed?: number;
  durability?: number;
  hunger?: number;
  /** Saturation modifier: nutrition × modifier × 2. */
  saturation?: number;
  /** Armor metadata: which slot it occupies and how many armor points it adds. */
  armor?: { slot: 0 | 1 | 2 | 3; points: number; toughness?: number };
  /** 2.4: which buff the bottle carries (brewing.ts holds durations/values). */
  potion?: PotionEffectId;
  /** Flat color used by drop entities and the icon painter. */
  color: string;
  /** Stack size override (1 = never merges, e.g. totems). */
  stack?: number;
}

/** 2.21: trwałość 1:1 z wanilią – drewno 59, kamień 131, żelazo 250, diament 1561, netheryt 2031. */
const DUR = [0, 59, 131, 250, 1561, 2031];

function tool(
  id: number,
  name: string,
  keys: string[],
  kind: ToolKind,
  tier: 1 | 2 | 3 | 4 | 5,
  color: string
): ItemDef {
  return { id, name, keys, kind: 'tool', tool: kind, tier, durability: DUR[tier], color };
}

const WOOD = '#c49a62';
const STONE = '#9a9a9a';
const IRON = '#d8d8d8';
const GEM = '#3ee0d0';

export const ITEM_LIST: ItemDef[] = [
  { id: I.STICK, name: 'Patyk', keys: ['patyk', 'stick'], kind: 'material', color: '#b5834a' },
  { id: I.CHARCOAL, name: 'Węgiel drzewny', keys: ['wegiel_drzewny', 'węgiel drzewny', 'charcoal'], kind: 'material', color: '#40362d' },
  { id: I.RAW_IRON, name: 'Surowe żelazo', keys: ['surowe_zelazo', 'surowe żelazo', 'raw_iron'], kind: 'material', color: '#b99882' },
  { id: I.RAW_GOLD, name: 'Surowe złoto', keys: ['surowe_zloto', 'surowe złoto', 'raw_gold'], kind: 'material', color: '#e5b443' },
  { id: I.COAL, name: 'Węgiel', keys: ['wegiel', 'węgiel', 'coal'], kind: 'material', color: '#2a2a2a' },
  { id: I.IRON, name: 'Sztabka żelaza', keys: ['zelazo', 'żelazo', 'iron'], kind: 'material', color: IRON },
  { id: I.GOLD, name: 'Sztabka złota', keys: ['zloto', 'złoto', 'gold'], kind: 'material', color: '#f6d34a' },
  { id: I.DIAMOND, name: 'Diament', keys: ['diament', 'diamond'], kind: 'material', color: GEM },
  { id: I.GUNPOWDER, name: 'Proch', keys: ['proch', 'gunpowder'], kind: 'material', color: '#6d6d72' },
  { id: I.SEEDS, name: 'Nasiona pszenicy', keys: ['nasiona', 'seeds'], kind: 'material', color: '#6ea84a' },
  { id: I.WHEAT, name: 'Pszenica', keys: ['pszenica', 'wheat'], kind: 'material', color: '#e2c04a' },
  { id: I.APPLE, name: 'Jabłko', keys: ['jablko', 'jabłko', 'apple'], kind: 'food', hunger: 4, saturation: 0.3, color: '#d4372a' },
  { id: I.BREAD, name: 'Chleb', keys: ['chleb', 'bread'], kind: 'food', hunger: 5, saturation: 0.6, color: '#d7a15a' },
  { id: I.RAW_PORK, name: 'Surowa wieprzowina', keys: ['wieprzowina', 'pork'], kind: 'food', hunger: 3, saturation: 0.3, color: '#e08a8a' },
  { id: I.COOKED_PORK, name: 'Pieczona wieprzowina', keys: ['pieczona_wieprzowina', 'cooked_pork'], kind: 'food', hunger: 8, saturation: 0.8, color: '#c46a45' },
  { id: I.RAW_BEEF, name: 'Surowa wołowina', keys: ['wolowina', 'wołowina', 'beef'], kind: 'food', hunger: 3, saturation: 0.3, color: '#c45a5a' },
  { id: I.COOKED_BEEF, name: 'Stek', keys: ['stek', 'steak'], kind: 'food', hunger: 8, saturation: 0.8, color: '#8a4030' },
  { id: I.RAW_CHICKEN, name: 'Surowy kurczak', keys: ['kurczak', 'chicken'], kind: 'food', hunger: 2, saturation: 0.3, color: '#f0c9b0' },
  { id: I.COOKED_CHICKEN, name: 'Pieczony kurczak', keys: ['pieczony_kurczak', 'cooked_chicken'], kind: 'food', hunger: 6, saturation: 0.6, color: '#e0a060' },
  { id: I.ROTTEN_FLESH, name: 'Zgniłe mięso', keys: ['zgnile_mieso', 'rotten_flesh'], kind: 'food', hunger: 4, saturation: 0.8, color: '#9a5b3a' },
  { id: I.BUCKET, name: 'Wiadro', keys: ['wiadro', 'bucket'], kind: 'bucket', color: '#8e8e92' },
  { id: I.WATER_BUCKET, name: 'Wiadro wody', keys: ['wiadro_wody', 'water_bucket'], kind: 'bucket', color: '#3a6ad4' },
  { id: I.LAVA_BUCKET, name: 'Wiadro lawy', keys: ['wiadro_lawy', 'lava_bucket'], kind: 'bucket', color: '#e07020' },
  tool(I.WOOD_PICK, 'Drewniany kilof', ['drewniany_kilof', 'wood_pick'], 'pick', 1, WOOD),
  tool(I.STONE_PICK, 'Kamienny kilof', ['kamienny_kilof', 'stone_pick'], 'pick', 2, STONE),
  tool(I.IRON_PICK, 'Żelazny kilof', ['zelazny_kilof', 'iron_pick'], 'pick', 3, IRON),
  tool(I.DIAMOND_PICK, 'Diamentowy kilof', ['diamentowy_kilof', 'diamond_pick'], 'pick', 4, GEM),
  tool(I.WOOD_AXE, 'Drewniana siekiera', ['drewniana_siekiera', 'wood_axe'], 'axe', 1, WOOD),
  tool(I.STONE_AXE, 'Kamienna siekiera', ['kamienna_siekiera', 'stone_axe'], 'axe', 2, STONE),
  tool(I.IRON_AXE, 'Żelazna siekiera', ['zelazna_siekiera', 'iron_axe'], 'axe', 3, IRON),
  tool(I.DIAMOND_AXE, 'Diamentowa siekiera', ['diamentowa_siekiera', 'diamond_axe'], 'axe', 4, GEM),
  tool(I.WOOD_SHOVEL, 'Drewniana łopata', ['drewniana_lopata', 'wood_shovel'], 'shovel', 1, WOOD),
  tool(I.STONE_SHOVEL, 'Kamienna łopata', ['kamienna_lopata', 'stone_shovel'], 'shovel', 2, STONE),
  tool(I.IRON_SHOVEL, 'Żelazna łopata', ['zelazna_lopata', 'iron_shovel'], 'shovel', 3, IRON),
  tool(I.DIAMOND_SHOVEL, 'Diamentowa łopata', ['diamentowa_lopata', 'diamond_shovel'], 'shovel', 4, GEM),
  tool(I.WOOD_SWORD, 'Drewniany miecz', ['drewniany_miecz', 'wood_sword'], 'sword', 1, WOOD),
  tool(I.STONE_SWORD, 'Kamienny miecz', ['kamienny_miecz', 'stone_sword'], 'sword', 2, STONE),
  tool(I.IRON_SWORD, 'Żelazny miecz', ['zelazny_miecz', 'iron_sword'], 'sword', 3, IRON),
  tool(I.DIAMOND_SWORD, 'Diamentowy miecz', ['diamentowy_miecz', 'diamond_sword'], 'sword', 4, GEM),
  tool(I.WOOD_HOE, 'Drewniana motyka', ['drewniana_motyka', 'wood_hoe'], 'hoe', 1, WOOD),
  tool(I.STONE_HOE, 'Kamienna motyka', ['kamienna_motyka', 'stone_hoe'], 'hoe', 2, STONE),
  tool(I.IRON_HOE, 'Żelazna motyka', ['zelazna_motyka', 'iron_hoe'], 'hoe', 3, IRON),
  tool(I.DIAMOND_HOE, 'Diamentowa motyka', ['diamentowa_motyka', 'diamond_hoe'], 'hoe', 4, GEM),
  { id: I.FLINT, name: 'Krzemień', keys: ['krzemien', 'krzemień', 'flint'], kind: 'material', color: '#6a6a72' },
  { id: I.SHEARS, name: 'Nożyce', keys: ['nozyce', 'nożyce', 'shears'], kind: 'tool', tool: 'shears', durability: 238, color: '#d8d8e0' },
  { id: I.FLINT_STEEL, name: 'Krzesiwo', keys: ['krzesiwo', 'flint_and_steel', 'zapalniczka'], kind: 'tool', tool: 'igniter', durability: 64, color: '#c8c8d0' },
  { id: I.COMPASS, name: 'Kompas', keys: ['kompas', 'compass'], kind: 'material', color: '#c44848' },
  { id: I.CLOCK, name: 'Zegar', keys: ['zegar', 'clock'], kind: 'material', color: '#e2c14a' },
  { id: I.STRING, name: 'Struna', keys: ['struna', 'string'], kind: 'material', color: '#e8e8ea' },
  { id: I.BONE, name: 'Kość', keys: ['kosc', 'kość', 'bone'], kind: 'material', color: '#efe9d8' },
  { id: I.FEATHER, name: 'Pióro', keys: ['pioro', 'piórko', 'feather'], kind: 'material', color: '#f2f2f0' },
  { id: I.ARROW, name: 'Strzała', keys: ['strzala', 'strzała', 'arrow'], kind: 'material', color: '#c8b08a' },
  // 4.52.11: nazwa z przypiętego lang packa 26.4
  // (item.minecraft.tipped_arrow.effect.poison = „Strzała zatrucia”).
  { id: I.POISON_ARROW, name: 'Strzała zatrucia', keys: ['strzala_zatrucia', 'strzała zatrucia', 'arrow_of_poison', 'poisoned_arrow', 'tipped_arrow'], kind: 'material', color: '#7fb05a' },
  { id: I.BOW, name: 'Łuk', keys: ['luk', 'łuk', 'bow'], kind: 'tool', tool: 'bow', durability: 384, color: '#8a5a2b' },
  { id: I.LAPIS, name: 'Lazuryt', keys: ['lazuryt', 'lapis', 'lapis_lazuli'], kind: 'material', color: '#3a5fd0' },
  { id: I.PAPER, name: 'Papier', keys: ['papier', 'paper'], kind: 'material', color: '#f2f2ee' },
  { id: I.BOOK, name: 'Książka', keys: ['ksiazka', 'książka', 'book'], kind: 'material', color: '#9a4a3a' },
  { id: I.EMERALD, name: 'Szmaragd', keys: ['szmaragd', 'emerald'], kind: 'material', color: '#2ed06a' },
  { id: I.LEATHER, name: 'Skóra', keys: ['skora', 'skóra', 'leather'], kind: 'material', color: '#8a5a3b' },
  { id: I.SHIELD, name: 'Tarcza', keys: ['tarcza', 'shield'], kind: 'tool', tool: 'shield', durability: 336, color: '#8a6a3a' },
  { id: I.REDSTONE, name: 'Czerwony proszek', keys: ['redstone', 'czerwony_proszek', 'redstone_dust'], kind: 'material', color: '#c42a2a' },
  { id: I.QUARTZ, name: 'Kwarc', keys: ['kwarc', 'quartz'], kind: 'material', color: '#e8e0d0' },
  { id: I.SLIME_BALL, name: 'Kula szlamu', keys: ['slime', 'kula_szlamu', 'slime_ball'], kind: 'material', color: '#7ac47a' },
  { id: I.NETHER_BRICK_ITEM, name: 'Netherowa cegła', keys: ['nether_brick', 'netherowa_cegla'], kind: 'material', color: '#4a1a1a' },
  { id: I.ENDER_PEARL, name: 'Perła Endu', keys: ['perla_endu', 'ender_pearl', 'perla'], kind: 'material', color: '#3a8a7a' },
  { id: I.EYE_OF_ENDER, name: 'Oko Kresu', keys: ['oko_kresu', 'oko_endu', 'eye_of_ender', 'ender_eye'], kind: 'material', color: '#46d89c' },
  { id: I.SADDLE, name: 'Siodło', keys: ['siodlo', 'siodło', 'saddle'], kind: 'material', color: '#8a4a24', stack: 1 },
  { id: I.MILK_BUCKET, name: 'Wiadro mleka', keys: ['wiadro_mleka', 'mleko', 'milk', 'milk_bucket'], kind: 'bucket', color: '#f4f6fa', stack: 1 },
  { id: I.BLAZE_ROD, name: 'Płomienna różdżka', keys: ['blaze_rod', 'plomienna_rozdzka'], kind: 'material', color: '#e8a020' },
  { id: I.GHAST_TEAR, name: 'Łza Ghasta', keys: ['ghast_tear', 'lza_ghasta'], kind: 'material', color: '#f0f0f0' },
  { id: I.MAGMA_CREAM, name: 'Magmowy krem', keys: ['magma_cream', 'magmowy_krem'], kind: 'material', color: '#c85a2a' },
  { id: I.WITHER_SKELETON_SKULL, name: 'Czaszka witherowego szkieletu', keys: ['czaszka_witherowa', 'wither_skeleton_skull'], kind: 'material', color: '#4a4a4a' },
  { id: I.BOAT, name: 'Łódka', keys: ['lodka', 'boat', 'oak_boat'], kind: 'material', stack: 1, color: '#9a6b3f' },
  { id: I.OMINOUS_BANNER, name: 'Chorągiewka Najeźdźcy', keys: ['choragiewka_najezydcy', 'ominous_banner', 'choragiewka'], kind: 'material', stack: 1, color: '#c8ccd0' },
  // 4.52.5: Jaskinie i klify (1.17–1.18)
  { id: I.RAW_COPPER, name: 'Surowa miedź', keys: ['surowa_miedz', 'surowa miedz', 'raw_copper'], kind: 'material', color: '#c8794a' },
  { id: I.GLOW_BERRIES, name: 'Świetliste jagody', keys: ['swietliste_jagody', 'swietliste jagody', 'glow_berries'], kind: 'food', hunger: 2, saturation: 0.3, color: '#d9c043' },
  { id: I.GLOW_INK_SAC, name: 'Świetlista torebka atramentu', keys: ['swietlista_torebka_atramentu', 'swietlista torebka atramentu', 'glow_ink_sac'], kind: 'material', color: '#3fa8b8' },
  // 4.52.7: Ślady i opowieści (1.20).
  { id: I.BRUSH, name: 'Szczotka', keys: ['szczotka', 'brush'], kind: 'tool', tool: 'brush', durability: 64, color: '#b0703c' },
  { id: I.BUNDLE, name: 'Torba', keys: ['torba', 'bundle'], kind: 'material', stack: 1, color: '#8a5a34' },
  { id: I.SHARD_BLADE, name: 'Skorupa: Ostrze', keys: ['skorupa_ostrze', 'shard_blade'], kind: 'material', color: '#9a6a4f' },
  { id: I.SHARD_ARCHER, name: 'Skorupa: Łucznik', keys: ['skorupa_lucznik', 'shard_archer'], kind: 'material', color: '#a87452' },
  { id: I.SHARD_PRIZE, name: 'Skorupa: Nagroda', keys: ['skorupa_nagroda', 'shard_prize'], kind: 'material', color: '#b07a55' },
  { id: I.SHARD_HEART, name: 'Skorupa: Serce', keys: ['skorupa_serce', 'shard_heart'], kind: 'material', color: '#a06048' },
  { id: I.SHARD_FRIEND, name: 'Skorupa: Przyjaciel', keys: ['skorupa_przyjaciel', 'shard_friend'], kind: 'material', color: '#96684e' },
  { id: I.SHARD_DANGER, name: 'Skorupa: Niebezpieczeństwo', keys: ['skorupa_niebezpieczenstwo', 'shard_danger'], kind: 'material', color: '#8c5c46' },
  { id: I.SHARD_HOWL, name: 'Skorupa: Wyjec', keys: ['skorupa_wyjec', 'shard_howl'], kind: 'material', color: '#a47050' },
  { id: I.SHARD_SKULL, name: 'Skorupa: Czaszka', keys: ['skorupa_czaszka', 'shard_skull'], kind: 'material', color: '#8a5a44' },
  { id: I.TEMPLATE_COAST, name: 'Szablon: Wybrzeże', keys: ['szablon_wybrzeze', 'coast_armor_trim'], kind: 'material', color: '#7fa8c8' },
  { id: I.TEMPLATE_DUNE, name: 'Szablon: Wydma', keys: ['szablon_wydma', 'dune_armor_trim'], kind: 'material', color: '#c8b078' },
  { id: I.TEMPLATE_EYE, name: 'Szablon: Oko', keys: ['szablon_oko', 'eye_armor_trim'], kind: 'material', color: '#8a7ac8' },
  { id: I.TEMPLATE_SENTRY, name: 'Szablon: Strażnik', keys: ['szablon_straznik', 'sentry_armor_trim'], kind: 'material', color: '#9aa0a8' },
  { id: I.TEMPLATE_SILENCE, name: 'Szablon: Cisza', keys: ['szablon_cisza', 'silence_armor_trim'], kind: 'material', color: '#5a6470' },
  { id: I.TEMPLATE_SNOUT, name: 'Szablon: Ryj', keys: ['szablon_ryj', 'snout_armor_trim'], kind: 'material', color: '#b06a5a' },
  { id: I.TEMPLATE_SPIRE, name: 'Szablon: Szczyt', keys: ['szablon_szczyt', 'spire_armor_trim'], kind: 'material', color: '#a89468' },
  { id: I.TEMPLATE_TIDE, name: 'Szablon: Pływ', keys: ['szablon_plyw', 'tide_armor_trim'], kind: 'material', color: '#5aa8b0' },
  { id: I.TEMPLATE_VEX, name: 'Szablon: Upiór', keys: ['szablon_upior', 'vex_armor_trim'], kind: 'material', color: '#8a9ad0' },
  { id: I.TEMPLATE_WARD, name: 'Szablon: Opiekun', keys: ['szablon_opiekun', 'ward_armor_trim'], kind: 'material', color: '#4a9078' },
  { id: I.TEMPLATE_WILD, name: 'Szablon: Dziki', keys: ['szablon_dziki', 'wild_armor_trim'], kind: 'material', color: '#7aa05a' },
  { id: I.HONEYCOMB, name: 'Plaster miodu', keys: ['plaster_miodu', 'honeycomb'], kind: 'material', color: '#e8b040' },
  { id: I.NETHER_WART, name: 'Brodawka Netheru', keys: ['nether_wart', 'brodawka'], kind: 'material', color: '#8a2020' },
  { id: I.GLOWSTONE_DUST, name: 'Jasnogłazowy pył', keys: ['glowstone_dust', 'jasnoglazowy_pyl'], kind: 'material', color: '#e8c85a' },
  // 2.3 „Wyprawa i ratunek”
  { id: I.FISHING_ROD, name: 'Wędka', keys: ['wedka', 'fishing_rod'], kind: 'tool', tool: 'rod', durability: 64, color: '#9a6a34' },
  { id: I.RAW_FISH, name: 'Surowa ryba', keys: ['surowa_ryba', 'ryba', 'raw_fish', 'cod'], kind: 'food', hunger: 2, saturation: 0.1, color: '#c9ab84' },
  { id: I.COOKED_FISH, name: 'Pieczona ryba', keys: ['pieczona_ryba', 'cooked_fish'], kind: 'food', hunger: 5, saturation: 0.6, color: '#d29a58' },
  { id: I.RAW_SALMON, name: 'Surowy łosoś', keys: ['surowy_losos', 'losos', 'raw_salmon', 'salmon'], kind: 'food', hunger: 2, saturation: 0.1, color: '#e08a6a' },
  { id: I.COOKED_SALMON, name: 'Pieczony łosoś', keys: ['pieczony_losos', 'cooked_salmon'], kind: 'food', hunger: 6, saturation: 0.8, color: '#e0703a' },
  { id: I.SPYGLASS, name: 'Lorneta', keys: ['lorneta', 'spyglass'], kind: 'tool', tool: 'spyglass', color: '#c8a43c' },
  { id: I.TOTEM, name: 'Totem nieśmiertelności', keys: ['totem', 'totem_ratowania', 'totem_ratownictwa', 'totem_of_undying', 'totem_niesmiertelnosci'], kind: 'material', stack: 1, color: '#e8c85a' },
  // 2.4 „Godzina alchemika” – cukier, fiolki i napoje
  { id: I.SUGAR, name: 'Cukier', keys: ['cukier', 'sugar'], kind: 'material', color: '#f6f4ee' },
  { id: I.BOTTLE, name: 'Szklana butelka', keys: ['fiolka', 'szklana_fiolka', 'bottle', 'glass_bottle'], kind: 'material', color: '#bfe4f2' },
  { id: I.WATER_BOTTLE, name: 'Butelka wody', keys: ['fiolka_z_woda', 'water_bottle', 'woda_fiolka'], kind: 'material', color: '#4a8ae0' },
  { id: I.HONEY_BOTTLE, name: 'Butelka miodu', keys: ['butelka_miodu', 'honey_bottle', 'miodek'], kind: 'food', hunger: 6, saturation: 0.1, color: '#e8a020' },
  { id: I.POTION_AWKWARD, name: 'Klarowna mikstura', keys: ['zaczarowany_napoj', 'potion_awkward', 'awkward'], kind: 'potion', potion: 'none', color: '#c8b8a8' },
  { id: I.POTION_HEAL, name: 'Mikstura leczenia', keys: ['napoj_leczacy', 'potion_heal', 'healing'], kind: 'potion', potion: 'heal', color: '#d44a5a' },
  { id: I.POTION_FIRE, name: 'Mikstura ognioodporności', keys: ['napoj_ognioodpornosci', 'potion_fire', 'fire_resistance'], kind: 'potion', potion: 'fire', color: '#e07820' },
  { id: I.POTION_SPEED, name: 'Mikstura szybkości', keys: ['napoj_szybkosci', 'potion_speed', 'swiftness'], kind: 'potion', potion: 'speed', color: '#b8e04a' },
  { id: I.POTION_NIGHT, name: 'Mikstura noktowizji', keys: ['napoj_nocnego_widzenia', 'potion_night', 'night_vision'], kind: 'potion', potion: 'night', color: '#4ad0a8' },
  { id: I.POTION_STRENGTH, name: 'Mikstura siły', keys: ['napoj_sily', 'potion_strength', 'sila'], kind: 'potion', potion: 'strength', color: '#e0a030' },
  { id: I.POTION_REGEN, name: 'Mikstura regeneracji', keys: ['napoj_regeneracji', 'potion_regen', 'regeneration'], kind: 'potion', potion: 'regen', color: '#e06090' },
  { id: I.BLAZE_POWDER, name: 'Płomienny proszek', keys: ['blaze_powder','plomienny_proszek'], kind: 'material', color: '#efaf20' },
  { id: I.GOLDEN_CARROT, name: 'Złota marchewka', keys: ['golden_carrot','zlota_marchewka'], kind: 'food', hunger: 6, saturation: 1.2, color: '#ffc83d' },
  { id: I.GLISTERING_MELON, name: 'Kawałek lśniącego arbuza', keys: ['glistering_melon_slice','glistering_melon','lsniacy_arbuz'], kind: 'material', color: '#f5bc3a' },
  { id: I.POTION_MUNDANE, name: 'Mdła mikstura', keys: ['potion_mundane','mundane','mdla_mikstura'], kind: 'potion', potion: 'none', color: '#385dc6' },
  { id: I.POTION_THICK, name: 'Gęsta mikstura', keys: ['potion_thick','thick','gesta_mikstura'], kind: 'potion', potion: 'none', color: '#385dc6' },
];

const ARMOR_TIERS: {
  prefix: string; keys: [string, string]; color: string;
  points: [number, number, number, number]; // head, chest, legs, feet
  durability: [number, number, number, number];
  toughness: number;
  names: [string, string, string, string];
}[] = [
  {
    prefix: 'skorzany', keys: ['skorzany', 'leather'], color: '#8a5a3b',
    points: [1, 3, 2, 1], durability: [55, 80, 75, 65], toughness: 0,
    names: ['Skórzany kaptur', 'Skórzany napierśnik', 'Skórzane nogawice', 'Skórzane buty'],
  },
  {
    prefix: 'zelazny', keys: ['zelazny', 'iron'], color: '#d8d8d8',
    points: [2, 6, 5, 2], durability: [165, 240, 225, 195], toughness: 0,
    names: ['Żelazny kaptur', 'Żelazny napierśnik', 'Żelazne nogawice', 'Żelazne buty'],
  },
  {
    prefix: 'zloty', keys: ['zloty', 'gold'], color: '#f6d34a',
    points: [2, 5, 3, 1], durability: [77, 112, 105, 91], toughness: 0,
    names: ['Złoty kaptur', 'Złoty napierśnik', 'Złote nogawice', 'Złote buty'],
  },
  {
    prefix: 'diamontowy', keys: ['diamontowy', 'diamond'], color: '#3ee0d0',
    points: [3, 8, 6, 3], durability: [363, 528, 495, 429], toughness: 2,
    names: ['Diamentowy kaptur', 'Diamentowy napierśnik', 'Diamentowe nogawice', 'Diamentowe buty'],
  },
  {
    prefix: 'netherytowy', keys: ['netherytowy', 'netherite'], color: '#4d4449',
    points: [3, 8, 6, 3], durability: [407, 592, 555, 481], toughness: 3,
    names: ['Netherytowy hełm', 'Netherytowy napierśnik', 'Netherytowe nogawice', 'Netherytowe buty'],
  },
];

const SLOT_KEYS = [
  ['kaptur', 'helmet'],
  ['napiersnik', 'chestplate', 'chest'],
  ['nogawice', 'leggings', 'legs'],
  ['buty', 'boots'],
];
const SLOT_ORDER: (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];

const armorItems: ItemDef[] = [];
ARMOR_TIERS.forEach((tier, ti) => {
  const baseId = [I.LEATHER_HELMET, I.IRON_HELMET, I.GOLD_HELMET, I.DIAMOND_HELMET, I.NETHERITE_HELM][ti];
  SLOT_ORDER.forEach((slot, si) => {
    const id = baseId + si;
    const en = SLOT_KEYS[si][1];
    armorItems.push({
      id,
      name: tier.names[si],
      keys: [`${tier.keys[0]}_${SLOT_KEYS[si][0]}`, `${tier.keys[1]}_${en}`],
      kind: 'armor',
      durability: tier.durability[si],
      armor: { slot, points: tier.points[si], toughness: tier.toughness },
      color: tier.color,
    });
  });
});
for(const [id,name,alias,kind] of [
  [I.GOLD_PICK,'Złoty kilof','golden_pickaxe','pick'],[I.GOLD_AXE,'Złota siekiera','golden_axe','axe'],
  [I.GOLD_SHOVEL,'Złota łopata','golden_shovel','shovel'],[I.GOLD_SWORD,'Złoty miecz','golden_sword','sword'],[I.GOLD_HOE,'Złota motyka','golden_hoe','hoe'],
] as const) ITEM_LIST.push({...tool(id,name,[alias,name.toLocaleLowerCase('pl').replace(/ /g,'_')],kind,1,'#f6d34a'),material:'gold',miningSpeed:12,durability:32});
for(const [id,name,alias,kind] of [
  [I.NETHERITE_PICK,'Netherytowy kilof','netherite_pickaxe','pick'],[I.NETHERITE_AXE,'Netherytowa siekiera','netherite_axe','axe'],
  [I.NETHERITE_SHOVEL,'Netherytowa łopata','netherite_shovel','shovel'],[I.NETHERITE_SWORD,'Netherytowy miecz','netherite_sword','sword'],[I.NETHERITE_HOE,'Netherytowa motyka','netherite_hoe','hoe'],
] as const) ITEM_LIST.push(tool(id,name,[alias,name.toLocaleLowerCase('pl').replace(/ /g,'_')],kind,5,'#4d4449'));
for(const [id,name,alias] of [
  [I.IRON_NUGGET,'Bryłka żelaza','iron_nugget'],[I.GOLD_NUGGET,'Bryłka złota','gold_nugget'],[I.COPPER,'Sztabka miedzi','copper_ingot'],[I.AMETHYST,'Odłamek ametystu','amethyst_shard'],
  [I.BRICK_ITEM,'Cegła','brick'],[I.CLAY_BALL,'Kulka gliny','clay_ball'],[I.RED_DYE,'Czerwony barwnik','red_dye'],[I.YELLOW_DYE,'Żółty barwnik','yellow_dye'],[I.GREEN_DYE,'Zielony barwnik','green_dye'],[I.BLUE_DYE,'Niebieski barwnik','blue_dye'],[I.BLACK_DYE,'Czarny barwnik','black_dye'],
  [I.NETHERITE_SCRAP,'Odłamek netherytu','netherite_scrap'],[I.NETHERITE_INGOT,'Sztabka netherytu','netherite_ingot'],
] as const) ITEM_LIST.push({id,name,keys:[alias,name.toLocaleLowerCase('pl').replace(/ /g,'_')],kind:'material',color:id===I.NETHERITE_SCRAP||id===I.NETHERITE_INGOT?'#4d4449':'#cfb389'});
ITEM_LIST.push(
  { id: I.MINECART, name: 'Wagonik', keys: ['wagonik', 'minecart'], kind: 'material', stack: 1, color: '#9a9ea4' },
  { id: I.ELYTRA, name: 'Elytry', keys: ['elytry', 'elytra'], kind: 'armor', durability: 432, armor: { slot: 1, points: 0, toughness: 0 }, color: '#8a8698' },
  { id: I.FIREWORK_ROCKET, name: 'Fajerwerk', keys: ['fajerwerk', 'firework', 'firework_rocket'], kind: 'material', stack: 64, color: '#e64234' },
  { id: I.SNOWBALL, name: 'Śnieżka', keys: ['sniezka', 'snowball'], kind: 'material', stack: 16, color: '#eef7ff' },
  { id: I.EGG, name: 'Jajko', keys: ['jajko', 'egg'], kind: 'material', stack: 16, color: '#e8d7b2' },
  { id: I.CROSSBOW, name: 'Kusza', keys: ['kusza', 'crossbow'], kind: 'tool', tool: 'crossbow', durability: 465, stack: 1, color: '#8a6238' },
  { id: I.TRIDENT, name: 'Trójząb', keys: ['trojzab', 'trident'], kind: 'tool', tool: 'trident', durability: 250, stack: 1, color: '#3eb8a8' },
  // 4.52.10 (1.21): Buzdygan – statystyki przypięte z korpusu 26.4
  // (item_components: obrażenia +5 → 6 z bazą, atak −3.4 → 0,6/s,
  // wytrzymałość 500, rarity epic, stack 1). Receptura 26.4 wymaga
  // heavy_core + breeze_rod – oba spoza gry, więc bez craftingu.
  { id: I.MACE, name: 'Buzdygan', keys: ['buzdygan', 'mace'], kind: 'tool', tool: 'mace', durability: 500, stack: 1, color: '#9aa2ab' },
  { id: I.MUSIC_DISC_CAT, name: 'Płyta: Cat', keys: ['plyta_cat', 'music_disc_cat', 'cat'], kind: 'material', stack: 1, color: '#45d05a' },
  { id: I.MUSIC_DISC_STAL, name: 'Płyta: Blocks', keys: ['plyta_blocks', 'music_disc_blocks', 'blocks'], kind: 'material', stack: 1, color: '#e6683a' },
  { id: I.MUSIC_DISC_PIGSTEP, name: 'Płyta: Pigstep', keys: ['plyta_pigstep', 'music_disc_pigstep', 'pigstep'], kind: 'material', stack: 1, color: '#e0a630' },
);
ITEM_LIST.push(...armorItems);

export const ITEMS: (ItemDef | undefined)[] = [];
for (const it of ITEM_LIST) ITEMS[it.id] = it;

const KEYS = new Map<string, number>();
for (const b of BLOCKS) {
  if (!b || b.id === 0) continue;
  KEYS.set(String(b.id), b.id);
  KEYS.set(fold(b.name), b.id);
}
// Items are registered last so their aliases win over same-named blocks
// (e.g. "pszenica" is the wheat item, not the wheat crop block).
for (const it of ITEM_LIST) {
  KEYS.set(String(it.id), it.id);
  for (const k of it.keys) KEYS.set(k, it.id);
}
// A block whose name was shadowed by an item alias stays reachable as "<nazwa>_blok".
for (const b of BLOCKS) {
  if (!b || b.id === 0) continue;
  const n = fold(b.name);
  if (KEYS.get(n) !== b.id && !KEYS.has(n + '_blok')) KEYS.set(n + '_blok', b.id);
}

function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_');
}

export function itemDef(id: number): ItemDef | undefined {
  return ITEMS[id];
}

export function isItem(id: number): boolean {
  return !!ITEMS[id];
}

export function displayName(id: number): string {
  return ITEMS[id]?.name || BLOCKS[id]?.name || 'Nieznane';
}

export function stackLimit(id: number): number {
  if (id === B.SHULKER_BOX) return 1;
  const it = ITEMS[id];
  if (!it) return 64;
  if (it.stack) return it.stack;
  if (it.kind === 'tool' || it.kind === 'armor') return 1;
  // 2.21: wanilia – puste wiadra stackują się do 16, pełne zajmują slot,
  // a każda mikstura to jeden przedmiot.
  if (it.kind === 'potion') return 1;
  if (it.kind === 'bucket') return id === I.BUCKET ? 16 : 1;
  return 64;
}

export function durabilityMax(id: number): number {
  return ITEMS[id]?.durability ?? 0;
}

export const CREATIVE_ITEMS: number[] = ITEM_LIST.map((it) => it.id);

const PICK_BLOCKS = new Set<number>(NATIVE_PICK_BLOCKS);
// Faster with a pick is not the same as requiring a correct tool for drops.
const HAND_HARVESTABLE_PICK = new Set<number>([B.ICE, B.PISTON, B.PISTON_HEAD, B.STICKY_PISTON, B.RAIL, B.POWERED_RAIL, B.DETECTOR_RAIL, B.RAIL_EW, B.POWERED_RAIL_EW, B.DETECTOR_RAIL_EW, B.BUTTON, B.BUTTON_ON]);
const ORES = new Set<number>([B.COAL_ORE, B.IRON_ORE, B.GOLD_ORE, B.DIAMOND_ORE, B.LAPIS_ORE, B.EMERALD_ORE, B.REDSTONE_ORE, B.QUARTZ_ORE,
  // 4.52.5: rudy miedzi i rodzina rud w łupku (1.17).
  B.COPPER_ORE, B.DEEPSLATE_COPPER_ORE, B.DEEPSLATE_COAL_ORE, B.DEEPSLATE_IRON_ORE,
  B.DEEPSLATE_GOLD_ORE, B.DEEPSLATE_DIAMOND_ORE, B.DEEPSLATE_LAPIS_ORE, B.DEEPSLATE_REDSTONE_ORE, B.DEEPSLATE_EMERALD_ORE]);

/** Experience orbs dropped when an ore block is mined. 0 = no experience. */
const ORE_XP: Record<number, number> = {
  [B.COAL_ORE]: 2,
  // These ores are recovered as blocks; XP here would be infinitely renewable.
  [B.IRON_ORE]: 0,
  [B.GOLD_ORE]: 0,
  [B.DIAMOND_ORE]: 7,
  [B.LAPIS_ORE]: 4,
  [B.REDSTONE_ORE]: 5,
  [B.QUARTZ_ORE]: 2,
  [B.EMERALD_ORE]: 6,
  // 4.52.5: rudy w łupku jak ich odpowiedniki; miedź jak żelazo (0 XP –
  // surowce do wytopu zamiast odnawialnej sztabki).
  [B.DEEPSLATE_COAL_ORE]: 2,
  [B.DEEPSLATE_DIAMOND_ORE]: 7,
  [B.DEEPSLATE_LAPIS_ORE]: 4,
  [B.DEEPSLATE_REDSTONE_ORE]: 5,
  [B.DEEPSLATE_EMERALD_ORE]: 6,
  [B.COPPER_ORE]: 0,
  [B.DEEPSLATE_COPPER_ORE]: 0,
  [B.DEEPSLATE_IRON_ORE]: 0,
  [B.DEEPSLATE_GOLD_ORE]: 0,
};

export function isOre(id: number): boolean {
  return ORES.has(id);
}

/**
 * Experience an ore block gives when broken. 2.3: redstone, quartz and
 * emerald ore used to drop nothing at all.
 */
export function oreXp(id: number): number {
  return ORE_XP[id] ?? 0;
}

export function pickTier(toolId: number): number {
  const tool = ITEMS[toolId];
  return tool?.tool === 'pick' ? tool.tier ?? 1 : 0;
}

/** Required pick tier: 0 = no pick requirement. 1 wood, 2 stone, 3 iron, 4 diamond, 5 netherite. */
export function requiredPickTier(blockId: number): number {
  if (blockId === B.OBSIDIAN || blockId === B.CRYING_OBSIDIAN || blockId === B.ANCIENT_DEBRIS) return 4;
  // 2.21: wanilia – diament i szmaragd wymagają żelaza, złoto też,
  // czerwony kamień żelaza, a kwarc wystarczy drewniany kilof.
  if (blockId === B.DIAMOND_ORE || blockId === B.EMERALD_ORE || blockId === B.DEEPSLATE_DIAMOND_ORE || blockId === B.DEEPSLATE_EMERALD_ORE) return 3;
  if (blockId === B.IRON_ORE || blockId === B.DEEPSLATE_IRON_ORE || blockId === B.COPPER_ORE || blockId === B.DEEPSLATE_COPPER_ORE) return 2;
  if (blockId === B.GOLD_ORE || blockId === B.NETHER_GOLD_ORE || blockId === B.DEEPSLATE_GOLD_ORE) return 3;
  if (blockId === B.LAPIS_ORE || blockId === B.LAPIS_BLOCK || blockId === B.DEEPSLATE_LAPIS_ORE) return 2;
  if (blockId === B.REDSTONE_ORE || blockId === B.DEEPSLATE_REDSTONE_ORE) return 3;
  // 4.52.5: bloki jaskiń – wymagania jak materiał bazowy (miedź na poziomie
  // kamienia, nacieki i kryształy co najmniej drewnianego kilofa).
  if (blockId === B.RAW_COPPER_BLOCK || blockId === B.COPPER_BLOCK) return 2;
  if (blockId === B.DRIPSTONE_BLOCK || blockId === B.POINTED_DRIPSTONE || blockId === B.SMOOTH_BASALT || blockId === B.POLISHED_DEEPSLATE || blockId === B.CHISELED_DEEPSLATE || blockId === B.BUDDING_AMETHYST || blockId === B.AMETHYST_CLUSTER || blockId === B.LIGHTNING_ROD) return 1;
  if (blockId === B.QUARTZ_ORE) return 1;
  if (blockId === B.EMERALD_BLOCK) return 3;
  if (blockId === B.GOLD_BLOCK || blockId === B.DIAMOND_BLOCK) return 3;
  if (blockId === B.IRON_BLOCK) return 2;
  if (blockId === B.ANVIL) return 1;
  if (blockId === B.NETHER_BRICKS || blockId === B.BLACKSTONE || blockId === B.BASALT || blockId === B.GILDED_BLACKSTONE) return 1;
  if (PICK_BLOCKS.has(blockId) && !HAND_HARVESTABLE_PICK.has(blockId)) return 1;
  return 0;
}

/** 2.21: czy trzymane narzędzie w ogóle pozwala wydobyć blok (drop). */
export function canHarvest(blockId: number, toolId: number): boolean {
  if (blockId === B.SNOW) return ITEMS[toolId]?.tool === 'shovel';
  const need = requiredPickTier(blockId);
  return need === 0 || pickTier(toolId) >= need;
}

export function pickHint(blockId: number, toolId: number): string | null {
  if (pickTier(toolId) >= requiredPickTier(blockId)) return null;
  const need = requiredPickTier(blockId);
  if (need >= 4) return 'Obsydian kruszy tylko diamentowy kilof.';
  if (need >= 3) return 'Ten blok wymaga żelaznego kilofa.';
  if (need >= 2) return 'Ta ruda wymaga co najmniej kamiennego kilofa.';
  if (need >= 1) return 'Do tego bloku potrzebny jest kilof.';
  return null;
}

/** Native tool-tag speed, independent of whether this tool can harvest the drop. */
export function toolMiningSpeed(blockId: number, toolId: number): number {
  const tool = NATIVE_MINING_TOOLS[toolId];
  if (!tool) return 1;
  // Native tool rules resolve each property independently: an earlier rule
  // denying drops must not suppress a later rule's effective mining speed.
  return tool.rules.find(rule => rule.speed !== undefined && rule.blocks.includes(blockId))?.speed ?? tool.defaultSpeed;
}
export function miningDamage(blockId: number, toolId: number, eff = 0, environment: MiningEnvironment = {}): number {
  const def = BLOCKS[blockId];
  if (!def) return 0;
  let speed = toolMiningSpeed(blockId, toolId);
  if (speed > 1) speed += efficiencyBonus(eff);
  return destroyProgress(def.hardness, speed, canHarvest(blockId, toolId), environment);
}
/** Tick-rounded time on the ground unless an environment is supplied. */
export function mineSeconds(blockId: number, toolId: number, eff = 0, environment: MiningEnvironment = {}): number {
  const damage = miningDamage(blockId, toolId, eff, environment);
  return damage > 0 ? Math.max(1, Math.ceil(1 / damage - 1e-10)) * MINING_TICK : Infinity;
}
export function toolHelps(blockId: number, toolId: number): boolean {
  return toolMiningSpeed(blockId,toolId) > 1 || (ITEMS[toolId]?.tool === 'shears' && blockId === B.TALLGRASS);
}
/** Item mineBlock wear: swords cost two, mining tools one; unrelated items none. */
export function miningDurabilityCost(blockId: number, toolId: number): number {
  if (!BLOCKS[blockId] || BLOCKS[blockId].hardness < 0) return 0;
  const kind = ITEMS[toolId]?.tool;
  // Shears wear on all breakable blocks, including zero-hardness plants.
  if (kind === 'shears') return 1;
  if (BLOCKS[blockId].hardness === 0) return 0;
  if (kind === 'sword') return 2;
  return kind === 'pick' || kind === 'axe' || kind === 'shovel' || kind === 'hoe' ? 1 : 0;
}

/** `sharp` is the Sharpness level of the held weapon (update 1.5). */
export function attackDamage(toolId: number, sprinting: boolean, sharp = 0): number {
  const tool = ITEMS[toolId];
  const tier = tool?.tier ?? 1;
  // 2.21/4.51: obrażenia 1:1 z wanilią – pięść 1, miecze 4–8, topory 7–10,
  // kilofy 2–6, łopaty 2,5–6,5, trójząb 9, motyki i pozostałe narzędzia 1.
  let d = 1;
  if (tool?.tool === 'sword') d = [0, 4, 5, 6, 7, 8][tier] ?? 4;
  else if (tool?.tool === 'axe') d = [0, 7, 9, 9, 9, 10][tier] ?? 7;
  else if (tool?.tool === 'pick') d = [0, 2, 3, 4, 5, 6][tier] ?? 2;
  else if (tool?.tool === 'shovel') d = [0, 2.5, 3.5, 4.5, 5.5, 6.5][tier] ?? 2.5;
  else if (tool?.tool === 'trident') d = 9;
  else if (tool?.tool === 'mace') d = 6;
  if (sharp > 0) d += sharp * 0.5 + 0.5;
  if (sprinting) d += 2;
  return d;
}

export function attackCooldown(toolId: number): number {
  // 4.52.10: buzdygan jest wolny jak w Java (0,6 ataku/s → 1,67 s); w tym
  // szybszym modelu silnika (miecz 0,42 s vs wanilia 0,625 s) skala daje 1,1 s.
  if (ITEMS[toolId]?.tool === 'mace') return 1.1;
  return ITEMS[toolId]?.tool === 'sword' ? 0.42 : 0.5;
}

/** What a broken block yields. Empty array = nothing (wrong tool on ore, leaves that rolled nothing).
 *  `opts.fortune` (Szczęście) multiplies ore/crop yields, `opts.silk`
 *  (Jedwabny dotyk) makes the block drop in its original form. */
export interface DropOpts { fortune?: number; silk?: boolean }
/** Native ore_drops bonus: at Fortune I the multipliers are 1, 1, 2 (not 1, 2). */
function oreDropMultiplier(fortune: number): number {
  return fortune > 0 ? Math.max(0, Math.floor(Math.random() * (fortune + 2)) - 1) + 1 : 1;
}
function uniformDropBonus(fortune: number): number {
  return fortune > 0 ? Math.floor(Math.random() * (fortune + 1)) : 0;
}
/** 4.52.7: materiały trimów (1.20) – kolor wzoru na zbroi. */
export const TRIM_MATERIALS: Record<number, { color: string; name: string }> = {
  [I.COPPER]: { color: '#e07a3f', name: 'Miedź' },
  [I.IRON]: { color: '#d8d8d8', name: 'Żelazo' },
  [I.GOLD]: { color: '#f9d71c', name: 'Złoto' },
  [I.EMERALD]: { color: '#17dd62', name: 'Szmaragd' },
  [I.DIAMOND]: { color: '#4aedd9', name: 'Diament' },
  [I.NETHERITE_INGOT]: { color: '#4c4440', name: 'Netheryt' },
};
/** 4.52.7: szablony trimów (1.20) – zdobywane w skrzyniach i wykopach. */
export const TRIM_TEMPLATES = new Set<number>([
  I.TEMPLATE_COAST, I.TEMPLATE_DUNE, I.TEMPLATE_EYE, I.TEMPLATE_SENTRY,
  I.TEMPLATE_SILENCE, I.TEMPLATE_SNOUT, I.TEMPLATE_SPIRE, I.TEMPLATE_TIDE,
  I.TEMPLATE_VEX, I.TEMPLATE_WARD, I.TEMPLATE_WILD,
]);
export function isTrimTemplate(id: number): boolean { return TRIM_TEMPLATES.has(id); }
/** Zbroja nadająca się na trim (1.20) – hełm/klatka/nogawice/buty, bez elytry. */
export function isTrimmableArmor(id: number): boolean {
  const it = ITEMS[id];
  return !!it && it.kind === 'armor' && id !== I.ELYTRA;
}

export function blockDrops(blockId: number, toolId: number, opts: DropOpts = {}): Stack[] {
  if(isSlabDouble(blockId)) {
    const base=slabBase(blockId);
    return canHarvest(base,toolId)?[{id:base,count:2}]:[];
  }
  blockId = buildingItem(railBase(blockId));
  const tier = pickTier(toolId);
  const shears = ITEMS[toolId]?.tool === 'shears';
  const fortune = Number.isFinite(opts.fortune) ? Math.max(0, Math.min(255, Math.floor(opts.fortune!))) : 0;
  // 2.21: wanilia – bez wymaganego poziomu kilofa blok znika bez dropu
  // (kamień gołą ręką, złoto kamiennym kilofem, obsydian bez diamentu).
  if (!canHarvest(blockId, toolId)) return [];
  // Jedwabny dotyk: blok wypada taki, jaki stał (kamień, szkło, ruda, liście…)
  if (opts.silk) {
    if (blockId === B.AIR || BLOCKS[blockId]?.hardness < 0) return [];
    if (RENDER[blockId] === 1 && (blockId < B.CROP0 || blockId > B.CROP3)) {
      // cross plants (flowers, saplings, tall grass, torch) drop as themselves
      return [{ id: blockId, count: 1 }];
    }
    if (blockId === B.COAL_ORE || blockId === B.DIAMOND_ORE || blockId === B.IRON_ORE || blockId === B.GOLD_ORE || blockId === B.NETHER_GOLD_ORE ||
        blockId === B.LAPIS_ORE || blockId === B.EMERALD_ORE || blockId === B.REDSTONE_ORE || blockId === B.QUARTZ_ORE || blockId === B.STONE || blockId === B.GLASS || blockId === B.GLASS_PANE || blockId === B.ICE ||
        blockId === B.LEAVES || blockId === B.BIRCH_LEAVES || blockId === B.ACACIA_LEAVES || blockId === B.JUNGLE_LEAVES || blockId === B.GRASS || blockId === B.SNOW ||
        blockId === B.FARMLAND || (blockId >= B.CROP0 && blockId <= B.CROP3)) {
      return [{ id: blockId, count: 1 }];
    }
    if (blockId === B.CAMPFIRE_OFF) return [{ id: B.CAMPFIRE, count: 1 }];
    if (BLOCKS[blockId]?.drop >= 0) return [{ id: blockId, count: 1 }];
    return [];
  }
  if (shears && (blockId === B.LEAVES || blockId === B.BIRCH_LEAVES || blockId === B.ACACIA_LEAVES || blockId === B.JUNGLE_LEAVES || blockId === B.TALLGRASS)) return [{ id: blockId, count: 1 }];
  if (blockId === B.ENDER_CHEST) return [{ id: B.OBSIDIAN, count: 8 }];
  if (blockId === B.CAMPFIRE || blockId === B.CAMPFIRE_OFF) return [{ id: I.CHARCOAL, count: 2 }];
  if (blockId === B.GRAVEL) return Math.random() < [0.1, 0.14285715, 0.25, 1][Math.min(3, fortune)] ? [{ id: I.FLINT, count: 1 }] : [{ id: B.GRAVEL, count: 1 }];
  if (blockId === B.COAL_ORE || blockId === B.DEEPSLATE_COAL_ORE) return tier >= 1 ? [{ id: I.COAL, count: oreDropMultiplier(fortune) }] : [];
  if (blockId === B.DIAMOND_ORE || blockId === B.DEEPSLATE_DIAMOND_ORE) return tier >= 3 ? [{ id: I.DIAMOND, count: oreDropMultiplier(fortune) }] : [];
  if (blockId === B.EMERALD_ORE || blockId === B.DEEPSLATE_EMERALD_ORE) return tier >= 3 ? [{ id: I.EMERALD, count: oreDropMultiplier(fortune) }] : [];
  if (blockId === B.LAPIS_ORE || blockId === B.DEEPSLATE_LAPIS_ORE) return tier >= 2 ? [{ id: I.LAPIS, count: (4 + Math.floor(Math.random() * 6)) * oreDropMultiplier(fortune) }] : [];
  if (blockId === B.REDSTONE_WIRE || blockId === B.REDSTONE_WIRE_ON) return [{ id: I.REDSTONE, count: 1 }];
  if (blockId === B.REDSTONE_ORE || blockId === B.DEEPSLATE_REDSTONE_ORE) return tier >= 2 ? [{ id: I.REDSTONE, count: 4 + Math.floor(Math.random() * 2) + uniformDropBonus(fortune) }] : [];
  if (blockId === B.QUARTZ_ORE) return tier >= 1 ? [{ id: I.QUARTZ, count: oreDropMultiplier(fortune) }] : [];
  if (blockId === B.GLOWSTONE) return [{ id: I.GLOWSTONE_DUST, count: Math.min(4, 2 + Math.floor(Math.random() * 3) + uniformDropBonus(fortune)) }];
  if (blockId === B.SLIME_BLOCK) return [{ id: B.SLIME_BLOCK, count: 1 }];
  if (blockId === B.HONEY_BLOCK) return [{ id: B.HONEY_BLOCK, count: 1 }];
  if (blockId === B.CLAY && !opts.silk) return [{id:I.CLAY_BALL,count:4}];
  if (blockId === B.HONEYCOMB_BLOCK) return [{ id: B.HONEYCOMB_BLOCK, count: 1 }];
  if (blockId === B.IRON_ORE || blockId === B.DEEPSLATE_IRON_ORE) return [{ id: I.RAW_IRON, count: oreDropMultiplier(fortune) }];
  if (blockId === B.GOLD_ORE || blockId === B.DEEPSLATE_GOLD_ORE) return [{ id: I.RAW_GOLD, count: oreDropMultiplier(fortune) }];
  // 4.52.5 (1.17): ruda miedzi – surowa miedź jak w Java; skupisko ametystu
  // (1 odłamek × Fortune) i pnącze z owocami (2 świetliste jagody).
  if (blockId === B.COPPER_ORE || blockId === B.DEEPSLATE_COPPER_ORE) return [{ id: I.RAW_COPPER, count: oreDropMultiplier(fortune) }];
  if (blockId === B.AMETHYST_CLUSTER) return [{ id: I.AMETHYST, count: oreDropMultiplier(fortune) }];
  if (blockId === B.CAVE_VINE_BERRIES) return [{ id: I.GLOW_BERRIES, count: 2 }];
  // 4.52.6: rodzina skulków (1.19) – jak w Java: bez Jedwabnej Chustki nic
  // nie wypada (skulk daje tylko doświadczenie), z chustką – sam blok.
  if (blockId === B.SCULK || blockId === B.SCULK_CATALYST || blockId === B.SCULK_SHRIEKER ||
      blockId === B.SCULK_SENSOR || blockId === B.CALIBRATED_SCULK_SENSOR) {
    return opts.silk ? [{ id: blockId, count: 1 }] : [];
  }
  // 4.52.4: ruda złota Netheru (1.16) – bryłki zamiast sztabki; pozłacany
  // czernit wypada sobą, a10% szansy dorzuca bryłkę złota.
  if (blockId === B.NETHER_GOLD_ORE) return tier >= 3 ? [{ id: I.GOLD_NUGGET, count: (2 + Math.floor(Math.random() * 4)) * oreDropMultiplier(fortune) }] : [];
  if (blockId === B.GILDED_BLACKSTONE) return Math.random() < 0.1 ? [{ id: B.GILDED_BLACKSTONE, count: 1 }, { id: I.GOLD_NUGGET, count: 1 }] : [{ id: B.GILDED_BLACKSTONE, count: 1 }];
  // płyty: górna dropuje dolną
  if (blockId === B.OAK_SLAB_TOP || blockId === B.STONE_SLAB_TOP || blockId === B.COBBLE_SLAB_TOP || blockId === B.BRICK_SLAB_TOP || blockId === B.SANDSTONE_SLAB_TOP || blockId === B.NETHER_BRICK_SLAB_TOP || blockId === B.QUARTZ_SLAB_TOP) {
    const base = BLOCKS[blockId]?.drop;
    return base ? [{ id: base, count: 1 }] : [];
  }
  // schody dropują siebie
  if (blockId >= B.OAK_STAIRS_N && blockId <= B.QUARTZ_STAIRS_W) return [{ id: blockId, count: 1 }];
  // 2.21: szanse jak w wanilii – 5% sadzonki (dąb), 0,5% jabłka, 12,5% nasion
  // z trawy. Wcześniej sadzonki wypadały dwa razy częściej, a blok trawy
  // dawał nasiona, których w grze nie ma.
  if (blockId === B.LEAVES) {
    const out: Stack[] = [];
    if (Math.random() < 0.05) out.push({ id: B.SAPLING, count: 1 });
    if (Math.random() < 0.005) out.push({ id: I.APPLE, count: 1 });
    return out;
  }
  if (blockId === B.BIRCH_LEAVES) return Math.random() < 0.05 ? [{ id: B.BIRCH_SAPLING, count: 1 }] : [];
  if (blockId === B.ACACIA_LEAVES) return Math.random() < 0.05 ? [{ id: B.SAPLING, count: 1 }] : [];
  if (blockId === B.JUNGLE_LEAVES) return Math.random() < 0.025 ? [{ id: B.SAPLING, count: 1 }] : [];
  // 4.52.7: wiśnie (1.20) – sadzonka z liści jak u innych drzew.
  if (blockId === B.CHERRY_LEAVES) return Math.random() < 0.05 ? [{ id: B.CHERRY_SAPLING, count: 1 }] : [];
  // 4.52.7: podejrzany piasek/żwir (1.20) – łup daje wyłącznie szczotka.
  if (blockId === B.SUSPICIOUS_SAND || blockId === B.SUSPICIOUS_GRAVEL) return [];
  if (blockId === B.TALLGRASS) return Math.random() < 0.125 ? [{ id: I.SEEDS, count: 1 }] : [];
  if (blockId === B.GRASS) return [{ id: B.DIRT, count: 1 }];
  if (blockId === B.CROP0 || blockId === B.CROP1 || blockId === B.CROP2) return [{ id: I.SEEDS, count: 1 }];
  if (blockId === B.CROP3) {
    // wanilia: 1 pszenica i 0–3 nasiona (Szczęście dokłada po jednym z obu)
    const extra = fortune ? Math.floor(Math.random() * (fortune + 1)) : 0;
    return [
      { id: I.WHEAT, count: 1 + extra },
      { id: I.SEEDS, count: Math.floor(Math.random() * 4) + extra },
    ];
  }
  if (blockId === B.BOOKSHELF) return [{ id: I.BOOK, count: 3 }];
  if (blockId === B.SNOW) return [{ id: B.SNOW, count: 1 }];
  if (blockId === B.FURNACE_ON) return [{ id: B.FURNACE, count: 1 }];
  const def = BLOCKS[blockId];
  if (!def || def.drop < 0) return [];
  return [{ id: def.drop, count: 1 }];
}

export function smeltResult(id: number): number | null {
  switch (id) {
    case I.CLAY_BALL: return I.BRICK_ITEM;
    case B.CACTUS: return I.GREEN_DYE;
    case B.IRON_ORE:
    case B.DEEPSLATE_IRON_ORE:
    case I.RAW_IRON:
      return I.IRON;
    case B.GOLD_ORE:
    case B.DEEPSLATE_GOLD_ORE:
    case I.RAW_GOLD:
      return I.GOLD;
    // 4.52.5 (1.17): miedź – ruda i surowiec wypalają się na sztabkę.
    case B.COPPER_ORE:
    case B.DEEPSLATE_COPPER_ORE:
    case I.RAW_COPPER:
      return I.COPPER;
    case B.ANCIENT_DEBRIS:
      return I.NETHERITE_SCRAP;
    case B.SAND:
      return B.GLASS;
    case B.COBBLE:
      return B.STONE;
    case B.CLAY:
      return B.TERRACOTTA;
    case B.COAL_ORE:
    case B.DEEPSLATE_COAL_ORE:
      return I.COAL;
    case B.NETHERRACK:
      return I.NETHER_BRICK_ITEM;
    case B.QUARTZ_ORE:
      return I.QUARTZ;
    case B.LOG:
    case B.BIRCH_LOG:
    case B.ACACIA_LOG:
      return I.CHARCOAL;
    case I.RAW_PORK:
      return I.COOKED_PORK;
    case I.RAW_BEEF:
      return I.COOKED_BEEF;
    case I.RAW_CHICKEN:
      return I.COOKED_CHICKEN;
    case I.RAW_FISH:
      return I.COOKED_FISH;
    case I.RAW_SALMON:
      return I.COOKED_SALMON;
    default:
      return null;
  }
}

export function isOreSmeltable(id: number): boolean {
  return id === B.IRON_ORE || id === I.RAW_IRON || id === B.GOLD_ORE || id === I.RAW_GOLD || id === B.COAL_ORE || id === B.QUARTZ_ORE || id === B.ANCIENT_DEBRIS;
}

export function isFoodSmeltable(id: number): boolean {
  return id === I.RAW_PORK || id === I.RAW_BEEF || id === I.RAW_CHICKEN || id === I.RAW_FISH || id === I.RAW_SALMON;
}

export function isMusicDisc(id: number): boolean {
  return id === I.MUSIC_DISC_CAT || id === I.MUSIC_DISC_STAL || id === I.MUSIC_DISC_PIGSTEP;
}

/** Diamond tool/armor -> Netherite upgrade target at the Smithing Table. */
export function netheriteUpgradeFor(id: number): number | null {
  switch (id) {
    case I.DIAMOND_PICK: return I.NETHERITE_PICK;
    case I.DIAMOND_AXE: return I.NETHERITE_AXE;
    case I.DIAMOND_SHOVEL: return I.NETHERITE_SHOVEL;
    case I.DIAMOND_SWORD: return I.NETHERITE_SWORD;
    case I.DIAMOND_HOE: return I.NETHERITE_HOE;
    case I.DIAMOND_HELMET: return I.NETHERITE_HELM;
    case I.DIAMOND_CHEST: return I.NETHERITE_CHEST;
    case I.DIAMOND_LEGS: return I.NETHERITE_LEGS;
    case I.DIAMOND_BOOTS: return I.NETHERITE_BOOTS;
    default: return null;
  }
}

/** Seconds of burn time one item of fuel provides. 0 = not fuel. */
export function fuelSeconds(id: number): number {
  if (id === I.COAL || id === I.CHARCOAL) return 80;
  if (id === I.LAVA_BUCKET) return 1000;
  if (id === I.BOW || id === I.FISHING_ROD || id === I.SHIELD) return 15;
  if (id === I.BLAZE_ROD) return 120;
  if (id === B.OAK_SLAB || id === B.OAK_SLAB_TOP) return 7.5;
  if (id === B.OAK_SLAB_DOUBLE) return 15;
  if (id === B.PLANKS || id === B.LOG || id === B.BIRCH_LOG || id === B.ACACIA_LOG || id === B.CRAFTING || id === B.BOOKSHELF || isChestBlock(id) || id === B.FENCE || isTrap(id) || isLadder(id) || stairsBase(id) === B.OAK_STAIRS_N) return 15;
  if (isDoor(id)) return 10;
  if (id === I.STICK || id === B.SAPLING || id === B.BIRCH_SAPLING || id === B.CHERRY_SAPLING) return 5;
  if (id === B.WOOL_WHITE || id === B.WOOL_RED || id === B.WOOL_BLUE || id === B.WOOL_GREEN || id === B.WOOL_YELLOW || id === B.WOOL_BLACK) return 5;
  if (id >= B.WOOL_ORANGE && id <= B.WOOL_BROWN) return 5;
  const it = ITEMS[id];
  if (it?.tool && it.tier === 1 && it.material !== 'gold') return 10;
  return 0;
}

export function resolveId(arg: string): number | null {
  const q = fold(arg.trim());
  if (!q) return null;
  if (KEYS.has(q)) return KEYS.get(q)!;
  const n = parseInt(arg, 10);
  if (!Number.isNaN(n) && (BLOCKS[n] || ITEMS[n])) return n;
  return null;
}

export function isFood(id: number): boolean {
  return ITEMS[id]?.kind === 'food';
}

/** 2.4: a drinkable bottle (potion or the base awkward brew). */
export function isPotion(id: number): boolean {
  return ITEMS[id]?.kind === 'potion';
}

export function isHoe(id: number): boolean {
  return ITEMS[id]?.tool === 'hoe';
}
