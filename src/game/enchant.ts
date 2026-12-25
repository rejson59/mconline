import { efficiencyBonus } from './mining';
/**
 * Enchantments – the heart of update 1.5.
 *
 * Pure data + helpers so the engine stays in charge of state and the React
 * screens only render. An enchanted stack simply carries an extra
 * `ench: { [id]: level }` map; everything else (saves, chests, drops,
 * tooltips) already copies whole stacks, so the field rides along.
 */
import type { Stack } from './inventory';
import { ITEMS, isItem } from './items';
import { B, BLOCKS } from './blocks';

export type EnchId =
  | 'aquaaffinity'
  | 'efficiency'
  | 'fortune'
  | 'silktouch'
  | 'unbreaking'
  | 'sharpness'
  | 'smite'
  | 'bane'
  | 'fireaspect'
  | 'power'
  | 'flame'
  | 'punch'
  | 'infinity'
  | 'knockback'
  | 'looting'
  | 'protection'
  | 'featherfalling'
  | 'loyalty';

export interface EnchDef {
  id: EnchId;
  /** Polish display name. */
  name: string;
  /** Highest level the enchanting table can offer. */
  max: number;
  /** Aliases accepted by /enchant (lower-case, no diacritics). */
  keys: string[];
  /** One-line description used in the table and tooltips. */
  desc: (lvl: number) => string;
}

export const ENCHANTS: EnchDef[] = [
  { id: 'aquaaffinity', name: 'Wydajność pod wodą', max: 1, keys: ['aqua_affinity', 'aquaaffinity', 'wydajnosc_pod_woda'],
    desc: () => 'Usuwa karę za kopanie z głową pod wodą; nie usuwa kary za brak podparcia.' },
  { id: 'efficiency', name: 'Wydajność', max: 5, keys: ['wydajnosc', 'efficiency'],
    desc: (l) => `+${efficiencyBonus(l)} do szybkości skutecznego narzędzia.` },
  { id: 'fortune', name: 'Szczęście', max: 3, keys: ['szczescie', 'fortune'],
    desc: (l) => `Rudy i plony dają do ${l + 1}× więcej surowców.` },
  { id: 'silktouch', name: 'Jedwabny dotyk', max: 1, keys: ['jedwabny_dotyk', 'silktouch', 'silk_touch'],
    desc: () => 'Bloki wypadają w oryginalnej formie (kamień, szkło, ruda).' },
  { id: 'unbreaking', name: 'Niezniszczalność', max: 3, keys: ['niezniszczalnosc', 'unbreaking'],
    desc: (l) => `${Math.round(l / (l + 1) * 100)}% szans oszczędzenia punktu narzędzia; na zbroi ${Math.round(.4 * l / (l + 1) * 100)}%.` },
  { id: 'sharpness', name: 'Ostrość', max: 5, keys: ['ostrzosc', 'sharpness'],
    desc: (l) => `+${(l * 0.5 + 0.5).toFixed(1)} obrażeń w zwarciu.` },
  { id: 'smite', name: 'Kara', max: 5, keys: ['kara', 'smite'],
    desc: (l) => `+${(l * 2.5).toFixed(1)} obrażeń wobec nieumarłych (zombie, szkielety).` },
  { id: 'bane', name: 'Klątwa stawonogów', max: 5, keys: ['klatwa_stawonogow', 'bane', 'stawonogi'],
    desc: (l) => `+${(l * 2.5).toFixed(1)} obrażeń wobec pająków.` },
  { id: 'fireaspect', name: 'Ogień', max: 2, keys: ['ogien', 'fire_aspect', 'fireaspect'],
    desc: (l) => `Trafiony mob pali się przez ${4 * l} s (Blaze odporny).` },
  { id: 'power', name: 'Moc', max: 5, keys: ['moc', 'power'],
    desc: (l) => `Strzały zadają ${l * 30}% więcej obrażeń.` },
  { id: 'flame', name: 'Płomień', max: 1, keys: ['plomien', 'flame'],
    desc: () => 'Strzały podpalają trafiony cel.' },
  { id: 'punch', name: 'Cios', max: 2, keys: ['cios', 'punch'],
    desc: (l) => `Strzały odrzucają przeciwników ${l * 60}% mocniej.` },
  { id: 'infinity', name: 'Nieskończoność', max: 1, keys: ['nieskonczonosc', 'infinity'],
    desc: () => 'Łuk nie zużywa strzał (musisz mieć choć jedną).' },
  { id: 'knockback', name: 'Odrzut', max: 2, keys: ['odrzut', 'knockback'],
    desc: (l) => `Cios odrzuca przeciwników ${l * 60}% mocniej.` },
  { id: 'looting', name: 'Grabież', max: 3, keys: ['grabiez', 'looting'],
    desc: (l) => `Moby zostawiają do ${l} dodatkowych przedmiotów.` },
  { id: 'protection', name: 'Ochrona', max: 4, keys: ['ochrona', 'protection'],
    desc: (l) => `Redukuje pozostałe obrażenia o ${l * 4}% na część zbroi; łączny limit zaklęć 80%.` },
  { id: 'featherfalling', name: 'Lekki krok', max: 4, keys: ['lekki_krok', 'feather_falling', 'featherfalling'],
    desc: (l) => `Obrażenia od upadku o ${l * 12}% mniejsze.` },
  { id: 'loyalty', name: 'Lojalność', max: 3, keys: ['lojalnosc', 'loyalty'],
    desc: () => 'Rzucony trójząb wraca do właściciela zamiast zostać w bloku.' },
];

const BY_ID = new Map<string, EnchDef>(ENCHANTS.map((e) => [e.id, e]));

const KEY_INDEX = new Map<string, EnchId>();
for (const e of ENCHANTS) {
  KEY_INDEX.set(e.id, e.id);
  for (const k of e.keys) KEY_INDEX.set(k, e.id);
}

export function enchDef(id: string): EnchDef | undefined {
  return BY_ID.get(id);
}

export function resolveEnch(arg: string): EnchId | null {
  const q = arg.trim().toLowerCase().replace(/\s+/g, '_');
  return KEY_INDEX.get(q) ?? null;
}

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** "Wydajność III" – level omitted for single-level enchantments. */
export function enchName(id: string, lvl: number): string {
  const d = enchDef(id);
  if (!d) return id;
  return d.max > 1 ? `${d.name} ${ROMAN[lvl] ?? lvl}` : d.name;
}

// ---------------------------------------------------------------- applicability
type Target = 'pick' | 'axe' | 'shovel' | 'sword' | 'hoe' | 'shears' | 'bow' | 'shield' | 'armor' | 'trident' | 'mace';

function targetsOf(itemId: number): Target[] {
  const it = ITEMS[itemId];
  if (it?.kind === 'tool') {
    if (it.tool === 'shears') return ['shears'];
    if (it.tool === 'bow') return ['bow'];
    if (it.tool === 'shield') return ['shield'];
    if (it.tool === 'sword') return ['sword'];
    if (it.tool === 'trident') return ['trident'];
    if (it.tool === 'mace') return ['mace'];
    if (it.tool === 'pick' || it.tool === 'axe' || it.tool === 'shovel' || it.tool === 'hoe') return [it.tool];
    // 2.3: wędka i lorneta to narzędzia obserwacyjne – nie poddają się
    // zaklęciom, a wcześniejsze `as Target` przemycało je jako cel.
    return [];
  }
  if (it?.kind === 'armor') return ['armor'];
  return [];
}

/** Can this enchant ever appear on this item? */
export function canEnchant(itemId: number, ench: EnchId | string): boolean {
  if (!isItem(itemId)) return false;
  const t = targetsOf(itemId);
  if (!t.length) return false;
  switch (ench) {
    case 'aquaaffinity': return t.includes('armor') && ITEMS[itemId]?.armor?.slot === 0;
    case 'efficiency': return t.some((x) => x === 'pick' || x === 'axe' || x === 'shovel' || x === 'hoe' || x === 'shears');
    case 'fortune': return t.some((x) => x === 'pick' || x === 'shovel' || x === 'hoe');
    case 'silktouch': return t.some((x) => x === 'pick' || x === 'axe' || x === 'shovel' || x === 'hoe');
    case 'unbreaking': return t.length > 0;
    // 4.52.10: tagi 26.4 – buzdygan jest w enchantable/weapon (Kara, Klątwa)
    // i enchantable/fire_aspect (Ogień), ale nie w enchantable/sharp_weapon
    // (Ostrość) ani w melee_weapon (Odpychanie, Grabież).
    case 'sharpness': return t.includes('sword');
    case 'smite': case 'bane': case 'fireaspect': return t.includes('sword') || t.includes('mace');
    case 'power': case 'flame': case 'punch': case 'infinity': return t.includes('bow');
    case 'knockback': case 'looting': return t.includes('sword');
    case 'protection': return t.includes('armor');
    case 'featherfalling': return t.includes('armor') && ITEMS[itemId]?.armor?.slot === 3;
    case 'loyalty': return t.includes('trident');
    default: return false;
  }
}

/** Pairs that can never sit on the same item. */
export function conflicts(a: EnchId | string, b: EnchId | string): boolean {
  // 4.52: Ostrość, Kara i Klątwa stawonogów wykluczają się wzajemnie (jak w Java).
  const family = (x: EnchId | string) => x === 'sharpness' || x === 'smite' || x === 'bane';
  if (a !== b && family(a) && family(b)) return true;
  return (a === 'silktouch' && b === 'fortune') || (a === 'fortune' && b === 'silktouch');
}

/** Max enchantments one stack may carry at the table. */
export const MAX_ENCHS = 3;

// ---------------------------------------------------------------- stack helpers
export function enchLevel(s: Stack | null | undefined, id: EnchId | string): number {
  return s?.ench?.[id] ?? 0;
}

export function hasEnch(s: Stack | null | undefined, id: EnchId | string): boolean {
  return enchLevel(s, id) > 0;
}

/** True when `ench` may still be added to this stack (room, no conflict, not maxed). */
export function canAddEnch(s: Stack | null | undefined, ench: EnchId): boolean {
  if (!s || !canEnchant(s.id, ench)) return false;
  const cur = s.ench ?? {};
  const list = Object.keys(cur);
  if (list.includes(ench)) return false;
  if (list.length >= MAX_ENCHS) return false;
  if (list.some((k) => conflicts(k, ench))) return false;
  return true;
}

/** Mutates the stack: adds or upgrades the enchantment. */
export function addEnch(s: Stack, ench: EnchId, lvl: number): void {
  const d = enchDef(ench);
  if (!d) return;
  s.ench = { ...(s.ench ?? {}), [ench]: Math.max(1, Math.min(d.max, lvl)) };
}

/** Sorted "Name III" lines for tooltips (stable, definition order). */
export function enchList(s: Stack | null | undefined): string[] {
  if (!s?.ench) return [];
  return ENCHANTS.filter((d) => s.ench![d.id]).map((d) => enchName(d.id, s.ench![d.id]));
}

/** "Diamentowy kilof · Wydajność III" or the plain name. */
export function stackName(s: Stack | null | undefined): string {
  if (!s) return '';
  const ench = enchList(s);
  const base = ITEMS[s.id]?.name || BLOCKS[s.id]?.name || 'Nieznane';
  return ench.length ? `${base} · ${ench.join(', ')}` : base;
}

// ------------------------------------------------------------ table option roll
export interface EnchOption {
  ench: EnchId;
  level: number;
  /** Player levels required (and spent). */
  cost: number;
  /** Lapis lazuli consumed, 1–3 by slot. */
  lapis: number;
}

/**
 * Bookshelves in the ring around a table: rows y and y+1, 1–2 blocks away
 * horizontally, corners excluded – the classic 15-shelf layout caps it.
 * `get` is any block lookup, so the engine passes World.peekBlock and tests
 * pass a plain function.
 */
export function countShelves(get: (x: number, y: number, z: number) => number, x: number, y: number, z: number): number {
  let n = 0;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      const r = Math.max(Math.abs(dx), Math.abs(dz));
      if (r < 1 || r > 2) continue;
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue; // corners don't count
      for (const dy of [0, 1]) if (get(x + dx, y + dy, z + dz) === B.BOOKSHELF) n++;
    }
  }
  return Math.min(15, n);
}

/**
 * The three offers an enchanting table shows. `power` is the shelf count
 * (0–15): it sets the level ceiling, slot index raises quality (and price),
 * so a fully shelved table reaches level 30 like the classic game.
 */
export function rollEnchantOptions(item: Stack | null | undefined, power: number, rand: () => number): EnchOption[] {
  if (!item) return [];
  const pool = ENCHANTS.filter((d) => canAddEnch(item, d.id));
  if (!pool.length) return [];
  const cap = Math.min(30, 3 + power * 1.8 + rand() * 4);
  const options: EnchOption[] = [];
  const taken = new Set<EnchId>();
  for (let slot = 0; slot < 3; slot++) {
    const candidates = pool.filter((c) => !taken.has(c.id));
    if (!candidates.length) break;
    // later slots are "better": stronger levels for the same enchant, higher price
    const quality = Math.min(1, 0.34 + slot * 0.28 + rand() * 0.14);
    const cand = candidates[Math.floor(rand() * candidates.length)];
    const level = Math.max(1, Math.min(cand.max, Math.round(1 + quality * (cand.max - 1))));
    const cost = Math.max(1, Math.min(30, Math.round(quality * cap)));
    options.push({ ench: cand.id, level, cost, lapis: slot + 1 });
    taken.add(cand.id);
  }
  return options;
}

// ---------------------------------------------------------------- effect maths
/** Derived ratio for a specific base speed; Efficiency is additive in Java. */
export function efficiencyFactor(lvl: number, baseSpeed = 2): number {
  return baseSpeed > 1 ? (baseSpeed + efficiencyBonus(lvl)) / baseSpeed : 1;
}

/** Unbreaking: how likely one use is to actually cost durability. */
export function wearChance(lvl: number): number {
  if (lvl <= 0) return 1;
  return 1 / (lvl + 1);
}

/** Sharpness bonus damage. */
export function sharpnessDamage(lvl: number): number {
  return lvl > 0 ? lvl * 0.5 + 0.5 : 0;
}

/** 4.52: Kara / Klątwa stawonogów – płaski bonus na poziom wobec rodziny celu. */
export function familyDamage(lvl: number): number {
  return lvl > 0 ? lvl * 2.5 : 0;
}

/** 4.52: Ogień – sekundy podpalenia trafionego moba na poziom zaklęcia. */
export function fireAspectSeconds(lvl: number): number {
  return lvl > 0 ? lvl * 4 : 0;
}

/** 4.52: Cios – mnożnik odrzutu, jaki strzała nadaje trafionemu celowi. */
export function punchFactor(lvl: number): number {
  return 1 + lvl * 0.6;
}

/** Power multiplier for bow arrows. */
export function powerFactor(lvl: number): number {
  return 1 + lvl * 0.3;
}

/** Extra physical push on a melee hit. */
export function knockbackFactor(lvl: number): number {
  return 1 + lvl * 0.6;
}

/** Sum of Protection levels across the equipped armor. */
export function totalProtection(equipped: (Stack | null)[]): number {
  let sum = 0;
  for (const s of equipped) sum += enchLevel(s, 'protection');
  return sum;
}

/** Boots-only fall factor; the engine combines its EPF with Protection separately. */
export function fallDamageFactor(boots: Stack | null | undefined): number {
  const lvl = enchLevel(boots, 'featherfalling');
  if (lvl <= 0) return 1;
  return Math.max(0.52, 1 - lvl * 0.12);
}
