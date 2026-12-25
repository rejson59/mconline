import { B, BLOCKS, CREATIVE_BLOCKS } from './blocks';
import { I, ITEMS, CREATIVE_ITEMS } from './items';
// Only implemented content is exposed: no fake spawn eggs, operators or saved-hotbar features.
const functional = new Set<number>([B.CRAFTING,B.FURNACE,B.BLAST_FURNACE,B.SMOKER,B.STONECUTTER,B.SMITHING_TABLE,B.CHEST,B.ENDER_CHEST,B.SHULKER_BOX,B.BARREL,B.ANVIL,B.ENCHANT,B.BREWING,B.BEACON,B.JUKEBOX,B.BED,B.LANTERN,B.SOUL_LANTERN,B.SEA_LANTERN,B.TORCH,B.CAMPFIRE,B.BELL,B.BOOKSHELF,B.LADDER_N,B.DOOR_N,B.TRAP,B.OAK_SIGN,B.END_PORTAL_FRAME,B.DRAGON_EGG,B.SCAFFOLDING,B.LECTERN]);
const natural = new Set<number>([B.GRASS,B.DIRT,B.STONE,B.COBBLE,B.SAND,B.GRAVEL,B.LOG,B.LEAVES,B.BIRCH_LOG,B.BIRCH_LEAVES,B.SPRUCE_LOG,B.DARK_OAK_LOG,B.CHERRY_LOG,B.CHERRY_LEAVES,B.DEEPSLATE,B.MOSS_BLOCK,B.CALCITE,B.TUFF,B.BEDROCK,B.SNOW,B.CACTUS,B.TALLGRASS,B.FLOWER_RED,B.FLOWER_YELLOW,B.SAPLING,B.BIRCH_SAPLING,B.CLAY,B.ICE,B.PUMPKIN,B.OBSIDIAN,B.NETHERRACK,B.SOUL_SAND,B.MAGMA,B.ANCIENT_DEBRIS,B.END_STONE,B.SUGARCANE,B.BAMBOO]);
const redstone = new Set<number>([B.TNT,B.REDSTONE_BLOCK,B.REDSTONE_TORCH,B.REDSTONE_LAMP,B.LEVER,B.BUTTON,B.OAK_PRESSURE_PLATE,B.STONE_PRESSURE_PLATE,B.REPEATER,B.COMPARATOR,B.HOPPER,B.PISTON,B.STICKY_PISTON,B.SLIME_BLOCK,B.OBSERVER,B.DISPENSER,B.NOTE_BLOCK,B.TARGET,B.RAIL,B.POWERED_RAIL,B.DETECTOR_RAIL]);
const combat = (id: number) => ITEMS[id]?.kind === 'armor' || ['sword','bow','shield','crossbow','trident','mace'].includes(ITEMS[id]?.tool ?? '') || id === I.ARROW || id === I.POISON_ARROW || id === I.SNOWBALL;
export const CREATIVE_CATEGORIES = [
  { id:'blocks', name:'Bloki budowlane', icon:B.BRICK, bottom:false, items:CREATIVE_BLOCKS.filter(id => !functional.has(id) && !redstone.has(id)) },
  { id:'colored', name:'Kolorowe bloki', icon:B.WOOL_RED, bottom:false, items:CREATIVE_BLOCKS.filter(id => /wełna|szkło|beton|dywan/i.test(BLOCKS[id]?.name ?? '')) },
  { id:'natural', name:'Naturalne bloki', icon:B.GRASS, bottom:false, items:CREATIVE_BLOCKS.filter(id => natural.has(id) || /ruda/i.test(BLOCKS[id]?.name ?? '')) },
  { id:'functional', name:'Bloki użytkowe', icon:B.CRAFTING, bottom:false, items:CREATIVE_BLOCKS.filter(id => functional.has(id)) },
  { id:'redstone', name:'Bloki redstone', icon:I.REDSTONE, bottom:false, items:CREATIVE_BLOCKS.filter(id => redstone.has(id)) },
  { id:'tools', name:'Narzędzia i przybory', icon:I.IRON_PICK, bottom:false, items:CREATIVE_ITEMS.filter(id => (ITEMS[id]?.kind === 'tool' && !combat(id)) || ITEMS[id]?.kind === 'bucket' || [I.COMPASS,I.CLOCK,I.SADDLE,I.EYE_OF_ENDER,I.MINECART,I.FIREWORK_ROCKET,I.MUSIC_DISC_CAT,I.MUSIC_DISC_STAL,I.MUSIC_DISC_PIGSTEP].includes(id as typeof I.COMPASS)) },
  { id:'combat', name:'Walka', icon:I.IRON_SWORD, bottom:true, items:CREATIVE_ITEMS.filter(combat) },
  { id:'food', name:'Żywność i napoje', icon:I.APPLE, bottom:true, items:CREATIVE_ITEMS.filter(id => ITEMS[id]?.kind === 'food' || ITEMS[id]?.kind === 'potion') },
  { id:'ingredients', name:'Składniki', icon:I.IRON, bottom:true, items:CREATIVE_ITEMS.filter(id => ITEMS[id]?.kind === 'material') },
  { id:'search', name:'Wyszukiwanie', icon:I.COMPASS, bottom:true, items:[...CREATIVE_BLOCKS,...CREATIVE_ITEMS] },
  { id:'inventory', name:'Ekwipunek przetrwania', icon:B.CHEST, bottom:true, items:[] },
] as const;
export type CreativeCategory = typeof CREATIVE_CATEGORIES[number]['id'];
