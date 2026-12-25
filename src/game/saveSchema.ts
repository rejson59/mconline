/**
 * Jeden punkt wejścia dla zapisów świata pochodzących z zewnątrz: localStorage,
 * import pliku, starsza wersja gry. Silnik zakłada poprawny kształt `SaveData`
 * i czyta `pos`/`inv`/`mods` bez sprawdzania, więc np. zaimportowany plik z
 * samym `{id, seed}` kończył się wyjątkiem, który `GameView` pokazywał jako
 * „Nie udało się uruchomić grafiki 3D (WebGL)” — mylący komunikat o zupełnie
 * innej przyczynie.
 *
 * Moduł jest czysty (bez THREE, bez DOM, bez runtime'owych importów z silnika),
 * więc harness testuje go bez WebGL. Naprawa jest zachowawcza: nieudane pola
 * wracają do wartości domyślnych, a lista `repairs` mówi UI, co odratowano.
 */
import type { GameMode, SaveData } from './engine';
import type { Stack } from './inventory';
import { cleanStatus } from './statusEffects';

/** Pola naprawione przy wczytywaniu — UI może o tym powiedzieć graczowi. */
export type SaveRepair =
  | 'mode' | 'pos' | 'rot' | 'time' | 'day' | 'health' | 'hunger'
  | 'inv' | 'armor' | 'offhand' | 'mods' | 'unlocked' | 'xp' | 'containers';

export interface NormalizedSave {
  save: SaveData;
  repairs: SaveRepair[];
}

/** Liczba slotów ekwipunku i zbroi (patrz `Inventory`). */
export const INVENTORY_SLOTS = 36;
export const ARMOR_SLOTS = 4;
/** Twarde limity, żeby spreparowany plik nie wygenerował pracy bez końca. */
const MAX_MOD_KEYS = 4096;
const MAX_MOD_ENTRIES = 32768;
const MAX_CONTAINERS = 2048;
const MAX_STACK_COUNT = 9999;
const MAX_SHULKER_SLOTS = 27;
const MAX_BUNDLE_SLOTS = 8;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Liczba skończona; akceptuje też zapis tekstowy (`"42"`), bo JSON bywa ręcznie edytowany. */
function finite(v: unknown): number | null {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function integer(v: unknown): number | null {
  const n = finite(v);
  return n === null ? null : Math.trunc(n);
}

/** Identyfikator przedmiotu/bloku: tylko liczba całkowita (zaokrąglenie mogłoby wskazać inny przedmiot). */
function exactInteger(v: unknown): number | null {
  const n = finite(v);
  return n === null || !Number.isInteger(n) ? null : n;
}

function vec3(v: unknown): [number, number, number] | null {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const x = finite(v[0]); const y = finite(v[1]); const z = finite(v[2]);
  return x === null || y === null || z === null ? null : [x, y, z];
}

function cleanText(v: unknown, max = 40): string | null {
  if (typeof v !== 'string') return null;
  const clean = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return clean ? clean.slice(0, max) : null;
}

/** Jedna sztuka przedmiotu; nieznany/niemożliwy stos → `null` (slot pusty). */
export function cleanStack(raw: unknown, depth = 0): Stack | null {
  if (!isObject(raw)) return null;
  const id = exactInteger(raw.id);
  const count = integer(raw.count);
  if (id === null || id <= 0 || count === null || count <= 0) return null;
  const stack: Stack = { id, count: Math.min(count, MAX_STACK_COUNT) };
  const dur = finite(raw.dur);
  if (dur !== null && dur >= 0) stack.dur = Math.trunc(dur);
  if (isObject(raw.ench)) {
    const ench: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.ench)) {
      const level = integer(value);
      if (level !== null && level > 0 && level <= 255) ench[key.slice(0, 24)] = level;
    }
    if (Object.keys(ench).length) stack.ench = ench;
  }
  const name = cleanText(raw.name);
  if (name) stack.name = name;
  if (raw.charged === true) stack.charged = true;
  if (isObject(raw.trim)) {
    const t = integer(raw.trim.t);
    const m = integer(raw.trim.m);
    if (t !== null && m !== null && t >= 0 && m >= 0) stack.trim = { t, m };
  }
  if (depth < 1) {
    if (Array.isArray(raw.shulker)) stack.shulker = raw.shulker.slice(0, MAX_SHULKER_SLOTS).map((s) => cleanStack(s, depth + 1));
    if (Array.isArray(raw.bundle)) stack.bundle = raw.bundle.slice(0, MAX_BUNDLE_SLOTS).map((s) => cleanStack(s, depth + 1));
  }
  return stack;
}

/** Lista slotów o stałym rozmiarze; `repaired` mówi, czy cokolwiek odpadło. */
export function cleanStackList(raw: unknown, size: number): { list: (Stack | null)[]; repaired: boolean } {
  const list: (Stack | null)[] = new Array(size).fill(null);
  if (!Array.isArray(raw)) return { list, repaired: isObject(raw) };
  let repaired = raw.length > size;
  for (let i = 0; i < Math.min(raw.length, size); i++) {
    const stack = cleanStack(raw[i]);
    if (raw[i] !== null && raw[i] !== undefined && !stack) repaired = true;
    list[i] = stack;
  }
  return { list, repaired };
}

/** `mods`/`netherMods`: mapa klucz → płaska lista par `[indeks, id, …]`. */
export function cleanMods(raw: unknown): { mods: Record<string, number[]>; repaired: boolean } {
  const mods: Record<string, number[]> = {};
  if (!isObject(raw)) return { mods, repaired: raw !== undefined && raw !== null };
  let repaired = false;
  let keys = 0;
  let entries = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (keys >= MAX_MOD_KEYS || !Array.isArray(value)) { repaired = true; continue; }
    const flat: number[] = [];
    for (const item of value) {
      const n = finite(item);
      if (n === null || entries + flat.length >= MAX_MOD_ENTRIES) { repaired = true; break; }
      flat.push(Math.trunc(n));
    }
    // Płaska lista to pary (indeks, id) — nieparzysta długość jest bezużyteczna.
    if (!flat.length || flat.length % 2) { repaired = true; continue; }
    mods[key.slice(0, 48)] = flat;
    keys++;
  }
  return { mods, repaired };
}

interface Rows { list: Record<string, unknown>[]; repaired: boolean }

/** Wiersze kontenerów: tylko obiekty z policzalnym `x/y/z` — reszta do kosza. */
function finiteRows(raw: unknown): Rows {
  const list: Record<string, unknown>[] = [];
  if (!Array.isArray(raw)) return { list, repaired: raw !== undefined && raw !== null };
  let repaired = raw.length > MAX_CONTAINERS;
  for (const row of raw.slice(0, MAX_CONTAINERS)) {
    if (isObject(row) && vec3([row.x, row.y, row.z])) list.push(row);
    else repaired = true;
  }
  return { list, repaired };
}

/**
 * Zamienia dowolny obiekt w `SaveData` albo zwraca `null`, gdy nie da się
 * odtworzyć świata (brak poprawnego ziarna). Nie rzuca wyjątków i nie mutuje
 * wejścia.
 */
export function normalizeSave(raw: unknown): NormalizedSave | null {
  if (!isObject(raw)) return null;
  const seed = finite(raw.seed);
  if (seed === null) return null;

  const repairs: SaveRepair[] = [];
  const mode: GameMode = raw.mode === 'creative' || raw.mode === 'survival' ? raw.mode : 'survival';
  if (mode !== raw.mode) repairs.push('mode');

  const mods = cleanMods(raw.mods);
  if (mods.repaired) repairs.push('mods');

  const pos = vec3(raw.pos);
  if (!pos) repairs.push('pos');

  const yaw = finite(raw.yaw);
  const pitch = finite(raw.pitch);
  if (yaw === null || pitch === null) repairs.push('rot');

  const inv = cleanStackList(raw.inv, INVENTORY_SLOTS);
  if (inv.repaired) repairs.push('inv');
  const armor = cleanStackList(raw.armor, ARMOR_SLOTS);
  if (armor.repaired) repairs.push('armor');
  const offhand = raw.offhand === null || raw.offhand === undefined ? null : cleanStack(raw.offhand);
  if (!offhand && raw.offhand !== null && raw.offhand !== undefined) repairs.push('offhand');

  const health = finite(raw.health);
  if (health === null || health <= 0) repairs.push('health');
  const time = finite(raw.time);
  if (time === null) repairs.push('time');
  const day = finite(raw.day);
  if (day === null) repairs.push('day');

  const save: SaveData = {
    seed,
    mode,
    mods: mods.mods,
    // Pozycja nieznana jest oznaczona: silnik odłoży gracza na bezpieczny spawn
    // (`findSpawn`) zamiast stawiać go w środku kamienia albo nad urwiskiem.
    pos: pos ?? [0.5, 100, 0.5],
    yaw: yaw ?? 0,
    pitch: pitch ?? 0,
    inv: inv.list,
    time: time ?? 0,
    health: health !== null && health > 0 ? health : 20,
    day: day !== null && day >= 1 ? Math.trunc(day) : 1,
  };
  if (!pos) save.posUnknown = true;

  const hunger = finite(raw.hunger);
  if (hunger !== null) save.hunger = Math.max(0, hunger);
  else if (raw.hunger !== undefined) repairs.push('hunger');
  const saturation = finite(raw.saturation);
  if (saturation !== null) save.saturation = Math.max(0, saturation);
  const exhaustion = finite(raw.exhaustion);
  if (exhaustion !== null) save.exhaustion = Math.max(0, exhaustion);

  const xp = finite(raw.xp);
  if (xp !== null && xp >= 0) save.xp = Math.trunc(xp);
  else if (raw.xp !== undefined) repairs.push('xp');

  if (armor.list.some(Boolean)) save.armor = armor.list;
  if (offhand) save.offhand = offhand;

  const netherMods = cleanMods(raw.netherMods);
  if (Object.keys(netherMods.mods).length) save.netherMods = netherMods.mods;
  if (typeof raw.isInNether === 'boolean') save.isInNether = raw.isInNether;
  const portalExit = vec3(raw.portalExit);
  if (portalExit) save.portalExit = portalExit;
  const spawn = vec3(raw.spawn);
  if (spawn) save.spawn = spawn;

  if (raw.worldType === 'flat' || raw.worldType === 'normal') save.worldType = raw.worldType;
  const id = cleanText(raw.id, 120);
  if (id) save.id = id;
  const name = cleanText(raw.name);
  if (name) save.name = name;
  const updated = finite(raw.updated);
  if (updated !== null) save.updated = updated;
  if (raw.weather === 'clear' || raw.weather === 'rain' || raw.weather === 'thunder') save.weather = raw.weather;
  if (Array.isArray(raw.unlocked)) {
    const unlocked = raw.unlocked.filter((v): v is string => typeof v === 'string').slice(0, 4096);
    if (unlocked.length !== raw.unlocked.length) repairs.push('unlocked');
    save.unlocked = unlocked;
  }
  // Efekty mają własny, już przetestowany walidator — nie duplikujemy go tutaj.
  if (isObject(raw.status)) save.status = cleanStatus(raw.status);

  // Kontenery: sprawdzamy tylko współrzędne i stosy w środku. Pozostałe pola
  // należą do silnika — jedno kontrolowane rzutowanie na granicy modułu.
  let containerRepair = false;
  const furnaces = finiteRows(raw.furnaces);
  if (furnaces.repaired) containerRepair = true;
  if (furnaces.list.length) {
    save.furnaces = furnaces.list.map((row) => ({
      ...row,
      input: cleanStack(row.input),
      fuel: cleanStack(row.fuel),
      output: cleanStack(row.output),
    })) as unknown as NonNullable<SaveData['furnaces']>;
  }
  const chests = finiteRows(raw.chests);
  if (chests.repaired) containerRepair = true;
  if (chests.list.length) {
    save.chests = chests.list.map((row) => {
      const slots = cleanStackList(row.slots, 27);
      if (slots.repaired) containerRepair = true;
      return { ...row, slots: slots.list };
    }) as unknown as NonNullable<SaveData['chests']>;
  }
  const anvils = finiteRows(raw.anvils);
  if (anvils.repaired) containerRepair = true;
  if (anvils.list.length) {
    save.anvils = anvils.list.map((row) => ({
      ...row,
      a: row.a == null ? null : cleanStack(row.a),
      b: row.b == null ? null : cleanStack(row.b),
    })) as unknown as NonNullable<SaveData['anvils']>;
  }
  const brewings = finiteRows(raw.brewings);
  if (brewings.repaired) containerRepair = true;
  if (brewings.list.length) save.brewings = brewings.list as unknown as NonNullable<SaveData['brewings']>;
  const signs = finiteRows(raw.signs);
  const waypoints = finiteRows(raw.waypoints);
  if (signs.repaired || waypoints.repaired) containerRepair = true;
  if (signs.list.length) save.signs = signs.list as unknown as NonNullable<SaveData['signs']>;
  if (waypoints.list.length) save.waypoints = waypoints.list as unknown as NonNullable<SaveData['waypoints']>;
  if (typeof raw.activeWaypointId === 'string') save.activeWaypointId = raw.activeWaypointId;
  if (containerRepair) repairs.push('containers');

  const trades = finite(raw.trades);
  if (trades !== null && trades >= 0) save.trades = Math.trunc(trades);
  const fishCaught = finite(raw.fishCaught);
  if (fishCaught !== null && fishCaught >= 0) save.fishCaught = Math.trunc(fishCaught);
  if (Array.isArray(raw.potionsDrunk)) {
    save.potionsDrunk = raw.potionsDrunk
      .map((v) => integer(v))
      .filter((v): v is number => v !== null && v >= 0)
      .slice(0, 256);
  }

  return { save, repairs: [...new Set(repairs)] };
}

/** Czytelny opis napraw dla banera w menu. */
export function describeRepairs(repairs: SaveRepair[]): string {
  const names: Record<SaveRepair, string> = {
    mode: 'tryb gry', pos: 'pozycja', rot: 'kamera', time: 'czas', day: 'dzień',
    health: 'zdrowie', hunger: 'głód', inv: 'ekwipunek', armor: 'zbroja',
    offhand: 'prawa ręka', mods: 'zmiany terenu', unlocked: 'postęp',
    xp: 'doświadczenie', containers: 'skrzynie i piece',
  };
  return repairs.map((r) => names[r]).join(', ');
}
