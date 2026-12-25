import { SURVIVAL_RECIPES } from './art/survivalRecipes.generated';
import { ingredientMatches, planIngredients, consumeIngredientPlan } from './recipeIngredients';
import { refinementRecipes } from './refinementRecipes';
import { B } from './blocks';
import { I, stackLimit } from './items';

export interface Stack {
  id: number;
  count: number;
  /** Remaining uses. Absent means the tool is undamaged. */
  dur?: number;
  /** Enchantment id → level (update 1.5). Absent = plain item. */
  ench?: Record<string, number>;
  /** Custom name given at the anvil (2.3). Absent = the default one. */
  name?: string;
  /** 4.51: stored slots inside a Shulker Box item. */
  shulker?: (Stack | null)[];
  /** 4.51: whether a Crossbow is loaded with an arrow. */
  charged?: boolean;
  /** 4.52.11: jaki pocisk siedzi w kuszy ('poison' = Strzała zatrucia). */
  chargedTip?: 'poison';
  /** 4.52.7: trim zbroi (1.20) – szablon (t) + materiał (m). */
  trim?: { t: number; m: number };
  /** 4.52.8: zawartość torby (1.20.5) – do8 slotów, max64 jednostek. */
  bundle?: (Stack | null)[];
}

/** True when two stacks can merge (same id, metadata-compatible, identical custom names). */
export function mergeable(a: Stack, b: Stack): boolean {
  return (
    a.id === b.id &&
    a.dur === undefined && b.dur === undefined &&
    !a.ench && !b.ench &&
    !a.shulker && !b.shulker &&
    !a.charged && !b.charged && !a.chargedTip && !b.chargedTip &&
    !a.bundle && !b.bundle &&
    (a.trim?.t ?? -1) === (b.trim?.t ?? -1) &&
    (a.trim?.m ?? -1) === (b.trim?.m ?? -1) &&
    a.name === b.name
  );
}

// 4.52.8: torby (1.20.5) – limit64 jednostek na torbę, jak w Java.
export const BUNDLE_SLOTS = 8;
export const BUNDLE_UNITS = 64;

/** Suma sztuk we wszystkich slotach torby. */
export function bundleUnits(bundle: (Stack | null)[] | undefined): number {
  if (!bundle) return 0;
  return bundle.reduce((n, s) => n + (s ? s.count : 0), 0);
}

/**
 * Wkłada stack do torby: scala równe id, respektuje limit64 jednostek
 * i odmawia torby w torbie (jak w Java). Zwraca resztę albo null.
 */
export function bundleInsert(bundle: (Stack | null)[] | undefined, incoming: Stack): Stack | null {
  if (!bundle) return incoming;
  if (incoming.id === I.BUNDLE) return incoming;
  let left: Stack | null = { ...incoming };
  for (let i = 0; i < bundle.length && left; i++) {
    const b = bundle[i];
    if (!b || b.id !== left.id || !mergeable(b, left)) continue;
    const room = Math.min(
      stackLimit(b.id) - b.count,
      BUNDLE_UNITS - bundleUnits(bundle),
      left.count,
    );
    if (room > 0) {
      b.count += room;
      left.count -= room;
      if (left.count <= 0) left = null;
    }
  }
  for (let i = 0; i < bundle.length && left; i++) {
    if (bundle[i]) continue;
    const room = Math.min(
      stackLimit(left.id),
      BUNDLE_UNITS - bundleUnits(bundle),
      left.count,
    );
    if (room <= 0) return left;
    bundle[i] = { ...left, count: room };
    left.count -= room;
    if (left.count <= 0) left = null;
  }
  return left;
}

export const MAX_STACK = 64;

export function copyStack(stack: Stack): Stack {
  return {
    ...stack,
    ...(stack.ench ? { ench: { ...stack.ench } } : {}),
    ...(stack.trim ? { trim: { ...stack.trim } } : {}),
    ...(stack.bundle ? { bundle: stack.bundle.map((s) => (s ? copyStack(s) : null)) } : {}),
    ...(stack.shulker ? { shulker: stack.shulker.map((s) => (s ? copyStack(s) : null)) } : {}),
  };
}

function makeStack(id: number, count: number, dur?: number, ench?: Record<string, number>, name?: string): Stack {
  return {
    id,
    count,
    ...(dur !== undefined ? { dur } : {}),
    ...(ench ? { ench: { ...ench } } : {}),
    ...(name !== undefined ? { name } : {}),
  };
}

/** Capacity check shared by normal pickup and transactional inventory actions. */
function canFitInSlots(slots: (Stack | null)[], incoming: Stack): boolean {
  if (!Number.isSafeInteger(incoming.count) || incoming.count < 0) return false;
  if (incoming.count === 0) return true;
  const limit = stackLimit(incoming.id);
  let capacity = 0;
  for (const slot of slots) {
    if (!slot) capacity += limit;
    else if (mergeable(slot, incoming)) capacity += Math.max(0, limit - slot.count);
    if (capacity >= incoming.count) return true;
  }
  return false;
}

/** Removes by item id from a scratch/live slot array, from the end like Inventory.remove. */
function removeFromSlots(slots: (Stack | null)[], id: number, count: number): number {
  let remaining = count;
  for (let i = slots.length - 1; i >= 0 && remaining > 0; i--) {
    const slot = slots[i];
    if (!slot || slot.id !== id) continue;
    const taken = Math.min(slot.count, remaining);
    slot.count -= taken;
    remaining -= taken;
    if (slot.count <= 0) slots[i] = null;
  }
  return remaining;
}

export interface Recipe {
  out: Stack;
  inputs: Stack[];
  table: boolean;
  /**
   * Optional crafting-grid pattern (rows of characters, ' ' or '.' = empty).
   * When present the grid requires this shape (or its horizontal reflection). `key` maps characters to item ids.
   */
  ingredientChoices?: Record<number, number[]>;
  pattern?: string[];
  key?: Record<string, number>;
}

/** Trims a pattern to its bounding box so it can be matched anywhere in the grid. */
function trimPattern(rows: string[]): { rows: string[]; w: number; h: number } {
  let minX = 99, minY = 99, maxX = -1, maxY = -1;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x];
      if (c === ' ' || c === '.') continue;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  });
  if (maxX < 0) return { rows: [], w: 0, h: 0 };
  const out: string[] = [];
  for (let y = minY; y <= maxY; y++) {
    let row = rows[y] ?? '';
    row = row.slice(minX, maxX + 1);
    out.push(row.padEnd(maxX - minX + 1, ' '));
  }
  return { rows: out, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/** 2.12: wszystkie rodzaje pni – każdy daje deski, jak w Minecrafcie. */
export const LOG_IDS = [B.LOG, B.BIRCH_LOG, B.ACACIA_LOG];

export const RECIPES: Recipe[] = [
  // Pnie → deski. Wcześniej brakowało pnia akacji, więc w sawannie nie dało
  // się zrobić nawet stołu rzemieślniczego; lista jest generowana z `LOG_IDS`,
  // żeby nowy pień nie zgubił przepisu.
  ...LOG_IDS.map((id) => ({
    out: { id: B.PLANKS, count: 4 },
    inputs: [{ id, count: 1 }],
    table: false,
  })),
  { out: { id: B.CRAFTING, count: 1 }, inputs: [{ id: B.PLANKS, count: 4 }], table: false, pattern: ['PP', 'PP'], key: { P: B.PLANKS } },
  { out: { id: B.FURNACE, count: 1 }, inputs: [{ id: B.COBBLE, count: 8 }], table: true, pattern: ['CCC', 'C C', 'CCC'], key: { C: B.COBBLE } },
  { out: { id: B.STONE_BRICKS, count: 4 }, inputs: [{ id: B.STONE, count: 4 }], table: true },
  { out: { id: B.SANDSTONE, count: 1 }, inputs: [{ id: B.SAND, count: 4 }], table: false },
  // 1.5 „Zaklęcia": papier → książka → biblioteczka (modyfikuje ten sam blok)
  { out: { id: B.BOOKSHELF, count: 1 }, inputs: [{ id: B.PLANKS, count: 6 }, { id: I.BOOK, count: 3 }], table: true, pattern: ['PPP', 'BBB', 'PPP'], key: { P: B.PLANKS, B: I.BOOK } },
  // Paper is three-wide; only the book itself is shapeless.
  { out: { id: I.PAPER, count: 3 }, inputs: [{ id: B.SUGARCANE, count: 3 }], table: true, pattern: ['SSS'], key: { S: B.SUGARCANE } },
  { out: { id: I.BOOK, count: 1 }, inputs: [{ id: I.PAPER, count: 3 }, { id: I.LEATHER, count: 1 }], table: false },
  { out: { id: B.ENCHANT, count: 1 }, inputs: [{ id: B.OBSIDIAN, count: 4 }, { id: I.DIAMOND, count: 2 }, { id: I.BOOK, count: 1 }], table: true, pattern: [' B ', 'DOD', 'OOO'], key: { D: I.DIAMOND, B: I.BOOK, O: B.OBSIDIAN } },
  { out: { id: B.LAPIS_BLOCK, count: 1 }, inputs: [{ id: I.LAPIS, count: 9 }], table: true, pattern: ['LLL', 'LLL', 'LLL'], key: { L: I.LAPIS } },
  { out: { id: I.LAPIS, count: 9 }, inputs: [{ id: B.LAPIS_BLOCK, count: 1 }], table: false },
  { out: { id: B.TNT, count: 1 }, inputs: [{ id: B.SAND, count: 4 }, { id: I.GUNPOWDER, count: 5 }], table: true, pattern: ['GSG', 'SGS', 'GSG'], key: { G: I.GUNPOWDER, S: B.SAND } },
  // 1.9: jasnogłaz składa się z pyłu jasnogłazu (jak w Minecraftcie)
  { out: { id: B.GLOWSTONE, count: 1 }, inputs: [{ id: I.GLOWSTONE_DUST, count: 4 }], table: false, pattern: ['DD', 'DD'], key: { D: I.GLOWSTONE_DUST } },
  { out: { id: I.STICK, count: 4 }, inputs: [{ id: B.PLANKS, count: 2 }], table: false, pattern: ['P', 'P'], key: { P: B.PLANKS } },
  { out: { id: B.TORCH, count: 4 }, inputs: [{ id: I.COAL, count: 1 }, { id: I.STICK, count: 1 }], table: false, pattern: ['C', 'S'], key: { C: I.COAL, S: I.STICK } },
  { out: { id: I.BREAD, count: 1 }, inputs: [{ id: I.WHEAT, count: 3 }], table: true, pattern: ['WWW'], key: { W: I.WHEAT } },
  { out: { id: I.BUCKET, count: 1 }, inputs: [{ id: I.IRON, count: 3 }], table: true, pattern: ['I I', ' I '], key: { I: I.IRON } },
  { out: { id: B.BED, count: 1 }, inputs: [{ id: B.WOOL_WHITE, count: 3 }, { id: B.PLANKS, count: 3 }], table: true, pattern: ['WWW', 'PPP'], key: { W: B.WOOL_WHITE, P: B.PLANKS } },
  { out: { id: B.CHEST, count: 1 }, inputs: [{ id: B.PLANKS, count: 8 }], table: true, pattern: ['PPP', 'P P', 'PPP'], key: { P: B.PLANKS } },
  { out: { id: B.DOOR_N, count: 3 }, inputs: [{ id: B.PLANKS, count: 6 }], table: true, pattern: ['PP', 'PP', 'PP'], key: { P: B.PLANKS } },
  { out: { id: B.LADDER_N, count: 3 }, inputs: [{ id: I.STICK, count: 7 }], table: false, pattern: ['S S', 'SSS', 'S S'], key: { S: I.STICK } },
  // 4.52.3: reszta1.14 – wykuta lada i rusztowanie (wzorce z danych vanilli:
  // lada =4 półki + biblioteczka, rusztowanie =6 bambusów + struna →6 sztuk).
  { out: { id: B.LECTERN, count: 1 }, inputs: [{ id: B.OAK_SLAB, count: 4 }, { id: B.BOOKSHELF, count: 1 }], table: true, pattern: ['###', ' B ', ' # '], key: { '#': B.OAK_SLAB, 'B': B.BOOKSHELF } },
  { out: { id: B.SCAFFOLDING, count: 6 }, inputs: [{ id: B.BAMBOO, count: 6 }, { id: I.STRING, count: 1 }], table: true, pattern: ['I~I', 'I I', 'I I'], key: { I: B.BAMBOO, '~': I.STRING } },
  { out: { id: B.FENCE, count: 3 }, inputs: [{ id: B.PLANKS, count: 4 }, { id: I.STICK, count: 2 }], table: false, pattern: ['PSP', 'PSP'], key: { P: B.PLANKS, S: I.STICK } },
  { out: { id: B.TRAP, count: 2 }, inputs: [{ id: B.PLANKS, count: 6 }], table: true, pattern: ['PPP', 'PPP'], key: { P: B.PLANKS } },
  { out: { id: B.CAMPFIRE, count: 1 }, inputs: [{ id: I.STICK, count: 3 }, { id: I.COAL, count: 1 }, { id: B.LOG, count: 3 }], table: true, pattern: [' S ', 'SCS', 'LLL'], key: { S: I.STICK, C: I.COAL, L: B.LOG } },
  { out: { id: I.SHEARS, count: 1 }, inputs: [{ id: I.IRON, count: 2 }], table: false, pattern: [' I', 'I '], key: { I: I.IRON } },
  { out: { id: I.FLINT_STEEL, count: 1 }, inputs: [{ id: I.FLINT, count: 1 }, { id: I.IRON, count: 1 }], table: false },
  { out: { id: I.COMPASS, count: 1 }, inputs: [{ id: I.IRON, count: 4 }, { id: I.REDSTONE, count: 1 }], table: true, pattern: [' I ', 'IRI', ' I '], key: { I: I.IRON, R: I.REDSTONE } },
  { out: { id: I.CLOCK, count: 1 }, inputs: [{ id: I.GOLD, count: 4 }, { id: I.REDSTONE, count: 1 }], table: true, pattern: [' G ', 'GRG', ' G '], key: { G: I.GOLD, R: I.REDSTONE } },
  { out: { id: B.IRON_BLOCK, count: 1 }, inputs: [{ id: I.IRON, count: 9 }], table: true, pattern: ['III', 'III', 'III'], key: { I: I.IRON } },
  { out: { id: B.GOLD_BLOCK, count: 1 }, inputs: [{ id: I.GOLD, count: 9 }], table: true, pattern: ['GGG', 'GGG', 'GGG'], key: { G: I.GOLD } },
  { out: { id: B.DIAMOND_BLOCK, count: 1 }, inputs: [{ id: I.DIAMOND, count: 9 }], table: true, pattern: ['DDD', 'DDD', 'DDD'], key: { D: I.DIAMOND } },
  { out: { id: I.IRON, count: 9 }, inputs: [{ id: B.IRON_BLOCK, count: 1 }], table: false },
  { out: { id: I.GOLD, count: 9 }, inputs: [{ id: B.GOLD_BLOCK, count: 1 }], table: false },
  { out: { id: I.BOW, count: 1 }, inputs: [{ id: I.STICK, count: 3 }, { id: I.STRING, count: 3 }], table: true, pattern: [' #S', '# S', ' #S'], key: { '#': I.STICK, S: I.STRING } },
  { out: { id: I.ARROW, count: 4 }, inputs: [{ id: I.FLINT, count: 1 }, { id: I.STICK, count: 1 }, { id: I.FEATHER, count: 1 }], table: true, pattern: ['F', 'S', 'P'], key: { F: I.FLINT, S: I.STICK, P: I.FEATHER } },
  { out: { id: I.SHIELD, count: 1 }, inputs: [{ id: B.PLANKS, count: 6 }, { id: I.IRON, count: 1 }], table: true, pattern: ['PIP', 'PPP', ' P '], key: { P: B.PLANKS, I: I.IRON } },
  // 1.7 „Nether & Redstone”
  { out: { id: B.REDSTONE_BLOCK, count: 1 }, inputs: [{ id: I.REDSTONE, count: 9 }], table: true, pattern: ['RRR', 'RRR', 'RRR'], key: { R: I.REDSTONE } },
  { out: { id: I.REDSTONE, count: 9 }, inputs: [{ id: B.REDSTONE_BLOCK, count: 1 }], table: false },
  { out: { id: B.REDSTONE_TORCH, count: 1 }, inputs: [{ id: I.REDSTONE, count: 1 }, { id: I.STICK, count: 1 }], table: false, pattern: ['R', 'S'], key: { R: I.REDSTONE, S: I.STICK } },
  { out: { id: B.REDSTONE_LAMP, count: 1 }, inputs: [{ id: I.REDSTONE, count: 4 }, { id: B.GLOWSTONE, count: 1 }], table: true, pattern: [' R ', 'RGR', ' R '], key: { R: I.REDSTONE, G: B.GLOWSTONE } },
  { out: { id: B.LEVER, count: 1 }, inputs: [{ id: B.COBBLE, count: 1 }, { id: I.STICK, count: 1 }], table: false },
  { out: { id: B.BUTTON, count: 1 }, inputs: [{ id: B.STONE, count: 1 }], table: false },
  { out: { id: B.PISTON, count: 1 }, inputs: [{ id: B.PLANKS, count: 3 }, { id: B.COBBLE, count: 4 }, { id: I.IRON, count: 1 }, { id: I.REDSTONE, count: 1 }], table: true, pattern: ['PPP', 'CIC', 'CRC'], key: { P: B.PLANKS, C: B.COBBLE, I: I.IRON, R: I.REDSTONE } },
  { out: { id: B.STICKY_PISTON, count: 1 }, inputs: [{ id: B.PISTON, count: 1 }, { id: I.SLIME_BALL, count: 1 }], table: false },
  { out: { id: B.SLIME_BLOCK, count: 1 }, inputs: [{ id: I.SLIME_BALL, count: 9 }], table: true, pattern: ['SSS', 'SSS', 'SSS'], key: { S: I.SLIME_BALL } },
  { out: { id: I.SLIME_BALL, count: 9 }, inputs: [{ id: B.SLIME_BLOCK, count: 1 }], table: false },
  { out: { id: B.OBSERVER, count: 1 }, inputs: [{ id: B.COBBLE, count: 6 }, { id: I.REDSTONE, count: 2 }, { id: B.QUARTZ_BLOCK, count: 1 }], table: true, pattern: ['CCC', 'RRQ', 'CCC'], key: { C: B.COBBLE, R: I.REDSTONE, Q: B.QUARTZ_BLOCK } },
  { out: { id: B.DISPENSER, count: 1 }, inputs: [{ id: B.COBBLE, count: 7 }, { id: I.BOW, count: 1 }, { id: I.REDSTONE, count: 1 }], table: true, pattern: ['CCC', 'CBC', 'CRC'], key: { C: B.COBBLE, B: I.BOW, R: I.REDSTONE } },
  { out: { id: B.NOTE_BLOCK, count: 1 }, inputs: [{ id: B.PLANKS, count: 8 }, { id: I.REDSTONE, count: 1 }], table: true, pattern: ['PPP', 'PRP', 'PPP'], key: { P: B.PLANKS, R: I.REDSTONE } },
  { out: { id: B.QUARTZ_BLOCK, count: 1 }, inputs: [{ id: I.QUARTZ, count: 4 }], table: true, pattern: ['QQ', 'QQ'], key: { Q: I.QUARTZ } },
  { out: { id: B.QUARTZ_PILLAR, count: 2 }, inputs: [{ id: B.QUARTZ_BLOCK, count: 2 }], table: true, pattern: ['Q', 'Q'], key: { Q: B.QUARTZ_BLOCK } },
  { out: { id: B.NETHER_BRICKS, count: 1 }, inputs: [{ id: I.NETHER_BRICK_ITEM, count: 4 }], table: true, pattern: ['NN', 'NN'], key: { N: I.NETHER_BRICK_ITEM } },
  { out: { id: B.END_BRICKS, count: 4 }, inputs: [{ id: B.END_STONE, count: 4 }], table: true, pattern: ['EE', 'EE'], key: { E: B.END_STONE } },
  { out: { id: B.RAIL, count: 16 }, inputs: [{ id: I.IRON, count: 6 }, { id: I.STICK, count: 1 }], table: true, pattern: ['I I', 'ISI', 'I I'], key: { I: I.IRON, S: I.STICK } },
  { out: { id: B.POWERED_RAIL, count: 6 }, inputs: [{ id: I.GOLD, count: 6 }, { id: I.STICK, count: 1 }, { id: I.REDSTONE, count: 1 }], table: true, pattern: ['G G', 'GSG', 'GRG'], key: { G: I.GOLD, S: I.STICK, R: I.REDSTONE } },
  { out: { id: B.DETECTOR_RAIL, count: 6 }, inputs: [{ id: I.IRON, count: 6 }, { id: B.STONE, count: 1 }, { id: I.REDSTONE, count: 1 }], table: true, pattern: ['I I', 'ISI', 'IRI'], key: { I: I.IRON, S: B.STONE, R: I.REDSTONE } },
  { out: { id: B.ANVIL, count: 1 }, inputs: [{ id: B.IRON_BLOCK, count: 3 }, { id: I.IRON, count: 4 }], table: true, pattern: ['BBB', ' I ', 'III'], key: { B: B.IRON_BLOCK, I: I.IRON } },
  { out: { id: B.TARGET, count: 1 }, inputs: [{ id: I.REDSTONE, count: 4 }, { id: B.HAY, count: 1 }], table: true, pattern: [' R ', 'RHR', ' R '], key: { R: I.REDSTONE, H: B.HAY } },
  { out: { id: B.HONEYCOMB_BLOCK, count: 1 }, inputs: [{ id: I.HONEYCOMB, count: 4 }], table: false, pattern: ['HH', 'HH'], key: { H: I.HONEYCOMB } },
  // 1.9: netherowe surowce mają swoje receptury i źródła
  { out: { id: B.MAGMA, count: 1 }, inputs: [{ id: I.MAGMA_CREAM, count: 4 }], table: false, pattern: ['MM', 'MM'], key: { M: I.MAGMA_CREAM } },
  { out: { id: B.BREWING, count: 1 }, inputs: [{ id: I.BLAZE_ROD, count: 1 }, { id: B.COBBLE, count: 3 }], table: false, pattern: [' R ', 'CCC'], key: { R: I.BLAZE_ROD, C: B.COBBLE } },
  { out: { id: B.OAK_STAIRS_N, count: 4 }, inputs: [{ id: B.PLANKS, count: 6 }], table: true, pattern: ['P  ', 'PP ', 'PPP'], key: { P: B.PLANKS } },
  { out: { id: B.COBBLE_STAIRS_N, count: 4 }, inputs: [{ id: B.COBBLE, count: 6 }], table: true, pattern: ['C  ', 'CC ', 'CCC'], key: { C: B.COBBLE } },
  { out: { id: B.OAK_SLAB, count: 6 }, inputs: [{ id: B.PLANKS, count: 3 }], table: true, pattern: ['PPP'], key: { P: B.PLANKS } },
  { out: { id: B.STONE_SLAB, count: 6 }, inputs: [{ id: B.STONE, count: 3 }], table: true, pattern: ['SSS'], key: { S: B.STONE } },
  { out: { id: B.QUARTZ_SLAB, count: 6 }, inputs: [{ id: B.QUARTZ_BLOCK, count: 3 }], table: true, pattern: ['QQQ'], key: { Q: B.QUARTZ_BLOCK } },
  // 2.3 „Wyprawa i ratunek”: wędka, lorneta i totem
  // Wędka jest bezpostaciowa (3 patyki + 2 struny) – inaczej jej wzór kolidowałby
  // ze wzorem łuku i w siatce dawałoby się zawsze zrobić łuk.
  { out: { id: I.FISHING_ROD, count: 1 }, inputs: [{ id: I.STICK, count: 3 }, { id: I.STRING, count: 2 }], table: true },
  // Lorneta: krzyż ze szkła złoconego oczkiem pośrodku (4 szkła + 1 sztabka złota).
  { out: { id: I.SPYGLASS, count: 1 }, inputs: [{ id: B.GLASS, count: 4 }, { id: I.GOLD, count: 1 }], table: true, pattern: [' G ', 'GYG', ' G '], key: { G: B.GLASS, Y: I.GOLD } },
  // Java: one rod crafts two powders; one powder is fuel for 20 brews.
  { out: { id: I.BLAZE_POWDER, count: 2 }, inputs: [{ id: I.BLAZE_ROD, count: 1 }], table: false },
  { out: { id: I.MAGMA_CREAM, count: 1 }, inputs: [{ id: I.BLAZE_POWDER, count: 1 }, { id: I.SLIME_BALL, count: 1 }], table: false },
  // 2.4 „Godzina alchemika”: cukier, fiolki i miodek
  { out: { id: I.SUGAR, count: 1 }, inputs: [{ id: B.SUGARCANE, count: 1 }], table: false },
  { out: { id: B.GLASS_PANE, count: 16 }, inputs: [{ id: B.GLASS, count: 6 }], table: true, pattern: ['GGG', 'GGG'], key: { G: B.GLASS } },
  { out: { id: I.BOTTLE, count: 3 }, inputs: [{ id: B.GLASS, count: 3 }], table: true, pattern: ['G G', ' G '], key: { G: B.GLASS } },

  // ==========================================================================
  // 2.16 „Pikselowe tekstury”: brakujące przepisy z nowszych wersji Minecrafta
  // ==========================================================================
  // Schody z każdego materiału budowlanego – wcześniej istniały tylko drewniane
  // i brukowe, więc kamienne cegły, cegła, piaskowiec, nether i kwarc nie miały
  // schodów. Jak w Minecrafcie: 6 bloków daje 4 stopnie.
  { out: { id: B.BRICK_STAIRS_N, count: 4 }, inputs: [{ id: B.BRICK, count: 6 }], table: true, pattern: ['B  ', 'BB ', 'BBB'], key: { B: B.BRICK } },
  { out: { id: B.STONE_BRICK_STAIRS_N, count: 4 }, inputs: [{ id: B.STONE_BRICKS, count: 6 }], table: true, pattern: ['S  ', 'SS ', 'SSS'], key: { S: B.STONE_BRICKS } },
  { out: { id: B.SANDSTONE_STAIRS_N, count: 4 }, inputs: [{ id: B.SANDSTONE, count: 6 }], table: true, pattern: ['A  ', 'AA ', 'AAA'], key: { A: B.SANDSTONE } },
  { out: { id: B.NETHER_BRICK_STAIRS_N, count: 4 }, inputs: [{ id: B.NETHER_BRICKS, count: 6 }], table: true, pattern: ['N  ', 'NN ', 'NNN'], key: { N: B.NETHER_BRICKS } },
  { out: { id: B.QUARTZ_STAIRS_N, count: 4 }, inputs: [{ id: B.QUARTZ_BLOCK, count: 6 }], table: true, pattern: ['Q  ', 'QQ ', 'QQQ'], key: { Q: B.QUARTZ_BLOCK } },
  // Płyty: 3 bloki → 6 płyt (tak samo liczy Minecraft).
  { out: { id: B.COBBLE_SLAB, count: 6 }, inputs: [{ id: B.COBBLE, count: 3 }], table: true, pattern: ['CCC'], key: { C: B.COBBLE } },
  { out: { id: B.BRICK_SLAB, count: 6 }, inputs: [{ id: B.BRICK, count: 3 }], table: true, pattern: ['BBB'], key: { B: B.BRICK } },
  { out: { id: B.SANDSTONE_SLAB, count: 6 }, inputs: [{ id: B.SANDSTONE, count: 3 }], table: true, pattern: ['AAA'], key: { A: B.SANDSTONE } },
  { out: { id: B.NETHER_BRICK_SLAB, count: 6 }, inputs: [{ id: B.NETHER_BRICKS, count: 3 }], table: true, pattern: ['NNN'], key: { N: B.NETHER_BRICKS } },
  // Wełna z nici – klasyczny przepis z Minecrafta, ratunek, gdy nie ma owiec.
  // Snop siana i z powrotem (9 pszenicy ↔ 9 pszenicy w snopie).
  { out: { id: B.HAY, count: 1 }, inputs: [{ id: I.WHEAT, count: 9 }], table: false, pattern: ['WWW', 'WWW', 'WWW'], key: { W: I.WHEAT } },
  { out: { id: I.WHEAT, count: 9 }, inputs: [{ id: B.HAY, count: 1 }], table: false },
  // Latarnia: pochodnia + sztabka żelaza (odpowiednik 8 grudek żelaza).
  { out: { id: B.LANTERN, count: 1 }, inputs: [{ id: B.TORCH, count: 1 }, { id: I.IRON, count: 1 }], table: false },
  // Dzwon: 4 sztabki złota na stole rzemieślniczym.
  // Blok szmaragdu i rozbiórka (9 ↔ 1), jak pozostałe bloki minerałów.
  { out: { id: B.EMERALD_BLOCK, count: 1 }, inputs: [{ id: I.EMERALD, count: 9 }], table: true, pattern: ['EEE', 'EEE', 'EEE'], key: { E: I.EMERALD } },
  { out: { id: I.EMERALD, count: 9 }, inputs: [{ id: B.EMERALD_BLOCK, count: 1 }], table: false },
  // Blok miodu z 4 butelek miodu (2×2), zgodnie z nowszymi wersjami.
  { out: { id: B.HONEY_BLOCK, count: 1 }, inputs: [{ id: I.HONEY_BOTTLE, count: 4 }], table: true, pattern: ['HH', 'HH'], key: { H: I.HONEY_BOTTLE } },
  // Terracotta is smelted from clay blocks; no ambiguous duplicate of the brick recipe.
  // Beton w pozostałych czterech kolorach – ten sam przepis co biały i czerwony.
  // Błoto: ziemia + butelka wody (w Minecrafcie używa się butelki na bloku).
];

/**
 * Armor sets, Minecraft-style patterns at the crafting table:
 * helmet 5, chestplate 8, leggings 7, boots 4 pieces of the material.
 */
const HELMET_PATTERN = ['LLL', 'L L'];
const CHEST_PATTERN = ['L L', 'LLL', 'LLL'];
const LEGS_PATTERN = ['LLL', 'L L', 'L L'];
const BOOTS_PATTERN = ['L L', 'L L'];

function addArmor(mat: number, ids: [number, number, number, number]) {
  const key = { L: mat };
  const counts = [5, 8, 7, 4];
  const patterns = [HELMET_PATTERN, CHEST_PATTERN, LEGS_PATTERN, BOOTS_PATTERN];
  RECIPES.push(
    { out: { id: ids[0], count: 1 }, inputs: [{ id: mat, count: counts[0] }], table: true, pattern: patterns[0], key },
    { out: { id: ids[1], count: 1 }, inputs: [{ id: mat, count: counts[1] }], table: true, pattern: patterns[1], key },
    { out: { id: ids[2], count: 1 }, inputs: [{ id: mat, count: counts[2] }], table: true, pattern: patterns[2], key },
    { out: { id: ids[3], count: 1 }, inputs: [{ id: mat, count: counts[3] }], table: true, pattern: patterns[3], key }
  );
}
addArmor(I.LEATHER, [I.LEATHER_HELMET, I.LEATHER_CHEST, I.LEATHER_LEGS, I.LEATHER_BOOTS]);
addArmor(I.IRON, [I.IRON_HELMET, I.IRON_CHEST, I.IRON_LEGS, I.IRON_BOOTS]);
addArmor(I.GOLD, [I.GOLD_HELMET, I.GOLD_CHEST, I.GOLD_LEGS, I.GOLD_BOOTS]);
addArmor(I.DIAMOND, [I.DIAMOND_HELMET, I.DIAMOND_CHEST, I.DIAMOND_LEGS, I.DIAMOND_BOOTS]);

function addTools(mat: number, pick: number, axe: number, shovel: number, sword: number, hoe: number) {
  // 'M' is the material (planks / cobble / ingot / gem), 'S' a stick
  const key = { M: mat, S: I.STICK };
  RECIPES.push(
    { out: { id: pick, count: 1 }, inputs: [{ id: mat, count: 3 }, { id: I.STICK, count: 2 }], table: true, pattern: ['MMM', ' S ', ' S '], key },
    { out: { id: axe, count: 1 }, inputs: [{ id: mat, count: 3 }, { id: I.STICK, count: 2 }], table: true, pattern: ['MM', 'MS', ' S'], key },
    { out: { id: shovel, count: 1 }, inputs: [{ id: mat, count: 1 }, { id: I.STICK, count: 2 }], table: true, pattern: ['M', 'S', 'S'], key },
    { out: { id: sword, count: 1 }, inputs: [{ id: mat, count: 2 }, { id: I.STICK, count: 1 }], table: true, pattern: ['M', 'M', 'S'], key },
    { out: { id: hoe, count: 1 }, inputs: [{ id: mat, count: 2 }, { id: I.STICK, count: 2 }], table: true, pattern: ['MM', ' S', ' S'], key }
  );
}
addTools(B.PLANKS, I.WOOD_PICK, I.WOOD_AXE, I.WOOD_SHOVEL, I.WOOD_SWORD, I.WOOD_HOE);
addTools(B.COBBLE, I.STONE_PICK, I.STONE_AXE, I.STONE_SHOVEL, I.STONE_SWORD, I.STONE_HOE);
addTools(I.IRON, I.IRON_PICK, I.IRON_AXE, I.IRON_SHOVEL, I.IRON_SWORD, I.IRON_HOE);
addTools(I.DIAMOND, I.DIAMOND_PICK, I.DIAMOND_AXE, I.DIAMOND_SHOVEL, I.DIAMOND_SWORD, I.DIAMOND_HOE);

// Native JSON is the source of truth for corrected outputs (no duplicate shortcut).
const nativeRecipes=refinementRecipes();
for(const r of nativeRecipes){const i=RECIPES.findIndex(old=>old.out.id===r.out.id&&r.out.id!==I.IRON&&r.out.id!==I.GOLD);if(i>=0)RECIPES.splice(i,1,r);else RECIPES.push(r);}
const dyes=[[B.WOOL_RED,I.RED_DYE],[B.WOOL_YELLOW,I.YELLOW_DYE],[B.WOOL_BLUE,I.BLUE_DYE],[B.WOOL_GREEN,I.GREEN_DYE],[B.WOOL_BLACK,I.BLACK_DYE]];
const wools=[B.WOOL_WHITE,B.WOOL_RED,B.WOOL_YELLOW,B.WOOL_BLUE,B.WOOL_GREEN,B.WOOL_BLACK,...Array.from({length:10},(_,i)=>B.WOOL_ORANGE+i)];
for(const [out,dye] of dyes)for(const wool of wools)if(wool!==out)RECIPES.push({out:{id:out,count:1},inputs:[{id:wool,count:1},{id:dye,count:1}],table:false});
RECIPES.push({out:{id:B.CLAY,count:1},inputs:[{id:I.CLAY_BALL,count:4}],table:false,pattern:['CC','CC'],key:{C:I.CLAY_BALL}});

RECIPES.push({out:{id:I.DIAMOND,count:9},inputs:[{id:B.DIAMOND_BLOCK,count:1}],table:false});
RECIPES.push({out:{id:B.ENDER_CHEST,count:1},inputs:[{id:B.OBSIDIAN,count:8},{id:I.EYE_OF_ENDER,count:1}],table:true,pattern:['OOO','OEO','OOO'],key:{O:B.OBSIDIAN,E:I.EYE_OF_ENDER}});
RECIPES.push({out:{id:B.BARREL,count:1},inputs:[{id:B.PLANKS,count:6},{id:B.OAK_SLAB,count:2}],table:true,pattern:['PSP','P P','PSP'],key:{P:B.PLANKS,S:B.OAK_SLAB}});
// 4.51: Transport, Automation, Netherite, Workstations, Beacon, Shulker & Combat 2.0
RECIPES.push({out:{id:I.MINECART,count:1},inputs:[{id:I.IRON,count:5}],table:true,pattern:['I I','III'],key:{I:I.IRON}});
RECIPES.push({out:{id:I.FIREWORK_ROCKET,count:3},inputs:[{id:I.PAPER,count:1},{id:I.GUNPOWDER,count:1}],table:false});
RECIPES.push({out:{id:B.HOPPER,count:1},inputs:[{id:I.IRON,count:5},{id:B.CHEST,count:1}],table:true,pattern:['I I','ICI',' I '],key:{I:I.IRON,C:B.CHEST}});
RECIPES.push({out:{id:B.REPEATER,count:1},inputs:[{id:B.REDSTONE_TORCH,count:2},{id:I.REDSTONE,count:1},{id:B.STONE,count:3}],table:true,pattern:['TRT','SSS'],key:{T:B.REDSTONE_TORCH,R:I.REDSTONE,S:B.STONE}});
RECIPES.push({out:{id:B.COMPARATOR,count:1},inputs:[{id:B.REDSTONE_TORCH,count:3},{id:I.QUARTZ,count:1},{id:B.STONE,count:3}],table:true,pattern:[' T ','TQT','SSS'],key:{T:B.REDSTONE_TORCH,Q:I.QUARTZ,S:B.STONE}});
RECIPES.push({out:{id:I.NETHERITE_INGOT,count:1},inputs:[{id:I.NETHERITE_SCRAP,count:4},{id:I.GOLD,count:4}],table:true});
RECIPES.push({out:{id:B.SMITHING_TABLE,count:1},inputs:[{id:I.IRON,count:2},{id:B.PLANKS,count:4}],table:true,pattern:['II','PP','PP'],key:{I:I.IRON,P:B.PLANKS}});
RECIPES.push({out:{id:B.BEACON,count:1},inputs:[{id:B.GLASS,count:5},{id:I.DIAMOND,count:1},{id:B.OBSIDIAN,count:3}],table:true,pattern:['GGG','GDG','OOO'],key:{G:B.GLASS,D:I.DIAMOND,O:B.OBSIDIAN}});
RECIPES.push({out:{id:B.BLAST_FURNACE,count:1},inputs:[{id:I.IRON,count:5},{id:B.FURNACE,count:1},{id:B.STONE,count:3}],table:true,pattern:['III','IFI','SSS'],key:{I:I.IRON,F:B.FURNACE,S:B.STONE}});
RECIPES.push({out:{id:B.SMOKER,count:1},inputs:[{id:B.LOG,count:4},{id:B.FURNACE,count:1}],table:true,pattern:[' L ','LFL',' L '],key:{L:B.LOG,F:B.FURNACE}});
RECIPES.push({out:{id:B.STONECUTTER,count:1},inputs:[{id:I.IRON,count:1},{id:B.STONE,count:3}],table:true,pattern:[' I ','SSS'],key:{I:I.IRON,S:B.STONE}});
RECIPES.push({out:{id:B.SHULKER_BOX,count:1},inputs:[{id:B.CHEST,count:1},{id:I.ENDER_PEARL,count:2}],table:true,pattern:['E','C','E'],key:{E:I.ENDER_PEARL,C:B.CHEST}});
RECIPES.push({out:{id:B.JUKEBOX,count:1},inputs:[{id:B.PLANKS,count:8},{id:I.DIAMOND,count:1}],table:true,pattern:['PPP','PDP','PPP'],key:{P:B.PLANKS,D:I.DIAMOND}});
RECIPES.push({out:{id:I.CROSSBOW,count:1},inputs:[{id:I.STICK,count:3},{id:I.IRON,count:1},{id:I.STRING,count:2}],table:true,pattern:['SIS','T T',' S '],key:{S:I.STICK,I:I.IRON,T:I.STRING}});

// 4.52.5: Jaskinie i klify (1.17–1.18) – przepisy zgodne z BP/Java
// (wzorce pobrane z bridge-core/bridge. vanilla BP recipes).
RECIPES.push({out:{id:B.COPPER_BLOCK,count:1},inputs:[{id:I.COPPER,count:9}],table:true,pattern:['CCC','CCC','CCC'],key:{C:I.COPPER}});
RECIPES.push({out:{id:B.RAW_COPPER_BLOCK,count:1},inputs:[{id:I.RAW_COPPER,count:9}],table:true,pattern:['RRR','RRR','RRR'],key:{R:I.RAW_COPPER}});
RECIPES.push({out:{id:I.RAW_COPPER,count:9},inputs:[{id:B.RAW_COPPER_BLOCK,count:1}],table:false});
RECIPES.push({out:{id:B.TINTED_GLASS,count:2},inputs:[{id:I.AMETHYST,count:4},{id:B.GLASS,count:1}],table:true,pattern:[' A ','ABA',' A '],key:{A:I.AMETHYST,B:B.GLASS}});
RECIPES.push({out:{id:B.LIGHTNING_ROD,count:1},inputs:[{id:I.COPPER,count:3}],table:true,pattern:['C','C','C'],key:{C:I.COPPER}});
RECIPES.push({out:{id:B.DRIPSTONE_BLOCK,count:1},inputs:[{id:B.POINTED_DRIPSTONE,count:4}],table:true,pattern:['PP','PP'],key:{P:B.POINTED_DRIPSTONE}});
RECIPES.push({out:{id:B.POLISHED_DEEPSLATE,count:4},inputs:[{id:B.COBBLED_DEEPSLATE,count:4}],table:true,pattern:['CC','CC'],key:{C:B.COBBLED_DEEPSLATE}});
// Rzeźbiony łupek pochodzi z płyt (brak płyt w grze) – tylko kreacja, jak
// schody/płyty deepslate (OUT zakresu).
RECIPES.push({out:{id:B.MOSS_CARPET,count:3},inputs:[{id:B.MOSS_BLOCK,count:2}],table:true,pattern:['MM'],key:{M:B.MOSS_BLOCK}});
RECIPES.push({out:{id:B.MOSS_BLOCK,count:1},inputs:[{id:I.LAPIS,count:1},{id:B.STONE,count:1}],table:true,pattern:['LS'],key:{L:I.LAPIS,S:B.STONE}});

// 4.52.6: Deep Dark (1.19) – skalibrowany czujnik skulku (1 czujnik +
//4 odłamki ametystu w plusie, jak w Java).
RECIPES.push({out:{id:B.CALIBRATED_SCULK_SENSOR,count:1},inputs:[{id:B.SCULK_SENSOR,count:1},{id:I.AMETHYST,count:4}],table:true,pattern:[' A ','ASA',' A '],key:{A:I.AMETHYST,S:B.SCULK_SENSOR}});

// 4.52.7: Ślady i opowieści (1.20) – szczotka (wzór jak w Java: pierze,
// miedź, patyk) i ozdobny garnek (4 cegły w romb – kwadrat to blok ceglany).
RECIPES.push({out:{id:I.BRUSH,count:1},inputs:[{id:I.FEATHER,count:1},{id:I.COPPER,count:1},{id:I.STICK,count:1}],table:true,pattern:['F','C','S'],key:{F:I.FEATHER,C:I.COPPER,S:I.STICK}});

// 4.52.8: torba (1.20.5) – jak w Java: sznurek nad skórą.
RECIPES.push({out:{id:I.BUNDLE,count:1},inputs:[{id:I.STRING,count:1},{id:I.LEATHER,count:1}],table:true,pattern:['X','#'],key:{X:I.STRING,'#':I.LEATHER}});
RECIPES.push({out:{id:B.DECORATED_POT,count:1},inputs:[{id:I.BRICK_ITEM,count:4}],table:true,pattern:[' B ','B B',' B '],key:{B:I.BRICK_ITEM}});

// Explicit native coal alternatives: do not substitute charcoal in invented dye/ore shortcuts.
for (const r of RECIPES.filter(r => r.out.id === B.TORCH || r.out.id === B.CAMPFIRE)) {
  RECIPES.push({ ...r, inputs: r.inputs.map(s => ({...s, id: s.id === I.COAL ? I.CHARCOAL : s.id})),
    key: Object.fromEntries(Object.entries(r.key ?? {}).map(([k,id]) => [k,id === I.COAL ? I.CHARCOAL : id])) });
}

// Replace whole output families, including old coal/log variants, with the
// selected native 26.3 recipes. Tags retain all represented alternatives.
for (const recipe of SURVIVAL_RECIPES) {
  const first = RECIPES.findIndex(r => r.out.id === recipe.out.id);
  for (let i = RECIPES.length - 1; i >= 0; i--) if (RECIPES[i].out.id === recipe.out.id) RECIPES.splice(i, 1);
  RECIPES.splice(first < 0 ? RECIPES.length : Math.min(first, RECIPES.length), 0, recipe);
}

// A recipe's dimensions, not only a handwritten flag, determine whether a
// crafting table is needed in grid matching and the recipe book.
for (const recipe of RECIPES) {
  if (recipe.pattern) {
    const size = trimPattern(recipe.pattern);
    if (size.w > 2 || size.h > 2) recipe.table = true;
  } else if (recipe.inputs.reduce((sum, stack) => sum + stack.count, 0) > 4) recipe.table = true;
}

export class Inventory {
  offhand: Stack | null = null;
  slots: (Stack | null)[] = new Array(36).fill(null);
  cursor: Stack | null = null;
  /** 3x3 crafting grid; only the top-left 2x2 is used without a table. */
  grid: (Stack | null)[] = new Array(9).fill(null);

  /** True only if the complete stack can be added; it never reserves or mutates slots. */
  canAdd(id: number, count = 1, dur?: number, ench?: Record<string, number>, name?: string): boolean {
    return canFitInSlots(this.slots, makeStack(id, count, dur, ench, name));
  }

  /**
   * Trade preflight: checks capacity after the payment is removed, without
   * changing the real inventory. This keeps an exchange all-or-nothing while
   * still allowing the payment itself to free a slot.
   */
  canAddAfterRemoving(
    id: number,
    count: number,
    removals: { id: number; count: number }[]
  ): boolean {
    const projected = this.slots.map((slot) => slot ? copyStack(slot) : null);
    for (const removal of removals) {
      if (!Number.isSafeInteger(removal.count) || removal.count < 0) return false;
      if (removeFromSlots(projected, removal.id, removal.count) > 0) return false;
    }
    return canFitInSlots(projected, makeStack(id, count));
  }

  add(id: number, count = 1, dur?: number, ench?: Record<string, number>, name?: string): boolean {
    const incoming = makeStack(id, count, dur, ench, name);
    // Preflight before changing anything. Callers may drop the stack or keep it
    // in the world when false is returned, so partial insertion would duplicate
    // items on pickup and on trade.
    if (!canFitInSlots(this.slots, incoming)) return false;
    const limit = stackLimit(id);
    let remaining = count;

    // Named stacks may merge with the same name, but never with a different
    // name. Durability/enchantment-bearing items remain individually slotted.
    if (dur === undefined && !ench) {
      for (const slot of this.slots) {
        if (!slot || !mergeable(slot, incoming)) continue;
        const moved = Math.min(Math.max(0, limit - slot.count), remaining);
        slot.count += moved;
        remaining -= moved;
        if (remaining <= 0) return true;
      }
    }

    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      if (this.slots[i]) continue;
      const moved = Math.min(limit, remaining);
      this.slots[i] = makeStack(id, moved, dur, ench, name);
      remaining -= moved;
    }
    return remaining === 0;
  }

  countOf(id: number): number {
    let n = 0;
    for (const s of this.slots) if (s && s.id === id) n += s.count;
    return n;
  }

  remove(id: number, count: number) {
    removeFromSlots(this.slots, id, count);
  }

  /** Recipe-book placement is atomic and never crafts an output on click. */
  placeRecipe(recipe: Recipe, table: boolean): boolean {
    const cells = recipeCells(recipe, table);
    if (!cells || this.cursor) return false;
    const next = new Inventory(); next.slots = this.slots.map(s => s ? copyStack(s) : null);
    for (const s of this.grid) if (s && !next.add(s.id, s.count, s.dur, s.ench, s.name)) return false;
    const plan = planIngredients(recipe, next.slots, cells);
    if (!plan) return false;
    const placed = plan.map(i => i < 0 ? null : { ...copyStack(next.slots[i]!), count: 1 });
    next.slots = consumeIngredientPlan(next.slots, plan);
    this.slots = next.slots;
    this.grid = placed;
    return true;
  }

  /** Same allocation and capacity rules used by the recipe-book ready filter. */
  canPlaceRecipe(recipe: Recipe, table: boolean): boolean {
    const copy = new Inventory();
    copy.slots = this.slots.map(s => s ? copyStack(s) : null);
    copy.grid = this.grid.map(s => s ? copyStack(s) : null);
    copy.cursor = this.cursor;
    return copy.placeRecipe(recipe, table);
  }

  /** Number of usable grid cells (2x2 without a table, 3x3 with one). */
  private gridSize(table: boolean): number {
    return table ? 9 : 4;
  }

  /**
   * The recipe the crafting grid currently matches, or null. Shaped recipes are
   * matched by their pattern (anywhere in the grid), shapeless ones by the
   * multiset of items placed.
   */
  gridMatch(table: boolean): Recipe | null {
    const size = this.gridSize(table);
    const cols = size === 9 ? 3 : 2;
    const at = (x: number, y: number) => this.grid[y * 3 + x] ?? null;
    let minX = cols, minY = 3, maxX = -1, maxY = -1;
    const have = new Map<number, number>();
    for (let y = 0; y < cols; y++) for (let x = 0; x < cols; x++) {
      const cell = at(x, y);
      if (!cell) continue;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      have.set(cell.id, (have.get(cell.id) ?? 0) + 1);
    }
    if (maxX < 0) return null;
    const w = maxX - minX + 1, h = maxY - minY + 1;

    for (const r of RECIPES) {
      if (r.table && !table) continue;
      if (r.pattern) {
        const p = trimPattern(r.pattern);
        if (p.w !== w || p.h !== h || p.w > cols) continue;
        // Java shaped recipes accept horizontal reflection, not 90° rotation.
        for (let mirrored = 0; mirrored < 2; mirrored++) {
          let ok = true;
          for (let y = 0; y < h && ok; y++) {
            for (let x = 0; x < w && ok; x++) {
              const ch = p.rows[y][mirrored ? w - 1 - x : x] ?? ' ';
              const want = ch === ' ' || ch === '.' ? 0 : (r.key?.[ch] ?? -1);
              const cell = at(minX + x, minY + y);
              if (want === 0) { if (cell) ok = false; }
              else if (!cell || !ingredientMatches(r, want, cell.id)) ok = false;
            }
          }
          if (ok) return r;
        }
      } else {
        // Every occupied cell contributes one ingredient. The same allocator
        // handles overlapping native tags without counting one cell twice.
        const occupied = [...have.values()].reduce((a,b) => a+b,0);
        if (occupied !== r.inputs.reduce((n,s) => n+s.count,0)) continue;
        const cells: (Stack | null)[] = [];
        for (const [id,count] of have) for (let i=0;i<count;i++) cells.push({id,count:1});
        if (planIngredients(r,cells)) return r;
      }
    }
    return null;
  }

  /** Moves items between the cursor and a crafting-grid slot. */
  clickGrid(i: number, right: boolean) {
    const cell = this.grid[i];
    if (this.cursor) {
      if (!cell) {
        // right click drops a single item – the natural way to fill a pattern
        if (right && this.cursor.count > 1) {
          this.grid[i] = makeStack(this.cursor.id, 1, this.cursor.dur, this.cursor.ench, this.cursor.name);
          this.cursor.count -= 1;
        } else {
          this.grid[i] = this.cursor;
          this.cursor = null;
        }
        return;
      }
      if (mergeable(cell, this.cursor)) {
        const limit = stackLimit(cell.id);
        const n = right ? Math.min(1, this.cursor.count) : this.cursor.count;
        const move = Math.min(n, limit - cell.count, this.cursor.count);
        if (move > 0) { cell.count += move; this.cursor.count -= move; }
        if (this.cursor.count <= 0) this.cursor = null;
        return;
      }
      // swap
      this.grid[i] = this.cursor;
      this.cursor = cell;
      return;
    }
    if (!cell) return;
    if (right && cell.count > 1) {
      const half = Math.ceil(cell.count / 2);
      this.cursor = { id: cell.id, count: half, dur: cell.dur, ench: cell.ench ? { ...cell.ench } : undefined, name: cell.name };
      cell.count -= half;
      if (cell.count <= 0) this.grid[i] = null;
    } else {
      this.cursor = cell;
      this.grid[i] = null;
    }
  }

  /** Takes the current grid result, consuming one of every ingredient. */
  craftGrid(table: boolean): Stack | null {
    const r = this.gridMatch(table);
    if (!r) return null;
    const out: Stack = { ...r.out };
    const beforeSlots=this.slots.map(s=>s?copyStack(s):null),beforeGrid=this.grid.map(s=>s?copyStack(s):null);
    for (const i of table ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [0, 1, 3, 4]) {
      const cell = this.grid[i];
      if (!cell) continue;
      cell.count -= 1;
      const remainder=cell.id===I.HONEY_BOTTLE?I.BOTTLE:null;
      if (cell.count <= 0) this.grid[i] = remainder?{id:remainder,count:1}:null;
      else if(remainder&&!this.add(remainder,1)){this.slots=beforeSlots;this.grid=beforeGrid;return null;}
    }
    return out;
  }

  /** Puts every grid item back into the inventory (closing the screen). */
  returnGrid(): (Stack | null)[] {
    const leftovers: (Stack | null)[] = [];
    for (let i = 0; i < 9; i++) {
      const cell = this.grid[i];
      if (!cell) continue;
      if (!this.add(cell.id, cell.count, cell.dur, cell.ench, cell.name)) leftovers.push(cell);
      this.grid[i] = null;
    }
    return leftovers;
  }

  canCraft(r: Recipe): boolean {
    return planIngredients(r, this.slots) !== null;
  }

  /** Plan and output insertion are projected together; failure changes nothing. */
  private craftProjection(r: Recipe): (Stack | null)[] | null {
    const plan = planIngredients(r, this.slots);
    if (!plan) return null;
    const projection = new Inventory();
    projection.slots = consumeIngredientPlan(this.slots, plan);
    if (!projection.add(r.out.id, r.out.count, r.out.dur, r.out.ench, r.out.name)) return null;
    for (const i of plan) if (i >= 0 && this.slots[i]?.id === I.HONEY_BOTTLE && !projection.add(I.BOTTLE, 1)) return null;
    return projection.slots;
  }

  canCraftToInventory(r: Recipe): boolean {
    return this.craftProjection(r) !== null;
  }

  craft(r: Recipe): boolean {
    const slots = this.craftProjection(r);
    if (!slots) return false;
    this.slots = slots;
    return true;
  }

  clickSlot(i: number, right = false) {
    const s = this.slots[i];
    const c = this.cursor;
    if (!c) {
      if (!s) return;
      if (right && s.count > 1) {
        const half = Math.ceil(s.count / 2);
        // 2.3: połówka musi zabrać ze sobą wytrzymałość, zaklęcia i nazwę.
        this.cursor = { id: s.id, count: half, dur: s.dur, ench: s.ench ? { ...s.ench } : undefined, name: s.name };
        s.count -= half;
      } else {
        this.cursor = s;
        this.slots[i] = null;
      }
      return;
    }
    if (!s) {
      if (right) {
        // carry durability/enchantments/name with the single taken unit
        this.slots[i] = { id: c.id, count: 1, ...(c.dur !== undefined ? { dur: c.dur } : {}), ...(c.ench ? { ench: { ...c.ench } } : {}), ...(c.name ? { name: c.name } : {}) };
        c.count--;
        if (c.count <= 0) this.cursor = null;
      } else {
        this.slots[i] = c;
        this.cursor = null;
      }
      return;
    }
    if (mergeable(s, c)) {
      const amount = right ? 1 : c.count;
      const n = Math.min(stackLimit(s.id) - s.count, amount);
      s.count += n;
      c.count -= n;
      if (c.count <= 0) this.cursor = null;
      return;
    }
    this.slots[i] = c;
    this.cursor = s;
  }

  /** Returns false without changing the cursor if the stack does not fit. */
  returnCursor(): boolean {
    if (!this.cursor) return true;
    if (!this.add(this.cursor.id, this.cursor.count, this.cursor.dur, this.cursor.ench, this.cursor.name)) return false;
    this.cursor = null;
    return true;
  }
}

/** Actual occupied recipe cells, using the inventory's three-column backing array. */
export function recipeCells(recipe: Recipe, table: boolean): number[] | null {
  if (recipe.table && !table) return null;
  const cols = table ? 3 : 2, cells = new Array<number>(9).fill(0);
  if (recipe.pattern) {
    const p = trimPattern(recipe.pattern);
    if (p.w > cols || p.h > cols) return null;
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const ch = p.rows[y][x];
      if (ch !== ' ' && ch !== '.') { const id = recipe.key?.[ch]; if (!id) return null; cells[y * 3 + x] = id; }
    }
  } else {
    let i = 0;
    for (const input of recipe.inputs) for (let n = 0; n < input.count; n++) {
      if (i >= cols * cols) return null;
      cells[Math.floor(i / cols) * 3 + i % cols] = input.id; i++;
    }
  }
  return cells;
}
