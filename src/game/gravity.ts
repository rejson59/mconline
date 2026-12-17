/**
 * BlockCraft 2.25 – fizyka spadających bloków.
 *
 * W Minecrafcie piasek, żwir i inne „sypkie” bloki nie wiszą w powietrzu:
 * gdy zniknie podparcie, zamieniają się w `FallingBlockEntity`, lecą z
 * przyspieszeniem i osiadają na pierwszym twardym bloku. Tutaj trzymamy
 * **czyste reguły** tej fizyki (bez Three.js i bez gry), żeby dało się je
 * przetestować w headless harnessie:
 *
 *  - które bloki spadają (`isFallingBlock`),
 *  - które kratki spadający blok może zająć (powietrze, woda, lawa),
 *  - co niszczy po drodze (trawa, szyna, lilia; pochodnia zamienia blok w przedmiot),
 *  - na jakiej wysokości wyląduje (`fallPath`).
 *
 * Silnik (`Game.fallGravity`) dokłada do tego animację, dźwięk i obrażenia.
 */
import type { World } from './world';
import { B, IS_SOLID, RENDER, isScaffolding } from './blocks';

/** Bloki, które spadają tak jak piasek w wanilii. */
const FALLING: ReadonlySet<number> = new Set<number>([B.SAND, B.GRAVEL]);

/** Czy blok jest sypki (spada po utracie podparcia)? */
export function isFallingBlock(id: number): boolean {
  return FALLING.has(id);
}

/** Torches break falling entities into items instead of being crushed. */
export function isFallBreaker(id: number): boolean {
  return id === B.TORCH || id === B.REDSTONE_TORCH || id === B.REDSTONE_TORCH_OFF;
}

/** Kratka, którą spadający blok może zająć: powietrze, woda albo lawa. */
export function isPassableForFall(id: number): boolean {
  return id === B.AIR || RENDER[id] === 2;
}

/**
 * Drobiazgi, które spadający blok niszczy po drodze: rośliny (render `cross`),
 * szyny i lilie. Pochodnie zachowujemy: rozbijają spadający blok. Wszystkie mają własne, cienkie bryły i w wanilii
 * nie utrzymają spadającego piasku.
 */
const CRUSHABLE_RENDER: ReadonlySet<number> = new Set<number>([1, 6, 10, 11]);

export function isCrushable(id: number): boolean {
  return id !== B.AIR && !isFallBreaker(id) && CRUSHABLE_RENDER.has(RENDER[id]) && IS_SOLID[id] === 0;
}

export interface FallPath {
  /** Kratka, w której blok wyląduje (ta sama co `y`, gdy ma podparcie). */
  to: number;
  /** Drobiazgi do zniszczenia po drodze. */
  crush: [number, number, number][];
}

/**
 * Ścieżka spadania bloku z `(x, y, z)`: schodzimy w dół, dopóki kratka pod
 * nami jest do zajęcia (powietrze/woda/lawa) albo to drobiazg do zniszczenia.
 * Zatrzymujemy się na pierwszym bloku, który naprawdę podtrzymuje.
 */
export function fallPath(world: World, x: number, y: number, z: number): FallPath {
  let to = y;
  const crush: [number, number, number][] = [];
  while (to > 0) {
    const below = world.getBlock(x, to - 1, z);
    if (isFallBreaker(below)) break;
    if (isPassableForFall(below)) {
      to--;
      continue;
    }
    if (isCrushable(below)) {
      crush.push([x, to - 1, z]);
      to--;
      continue;
    }
    break;
  }
  return { to, crush };
}

/** Czy blok na `(x, y, z)` ma podparcie i nie musi spadać? */
export function isSupported(world: World, x: number, y: number, z: number): boolean {
  return !isFallBreaker(world.getBlock(x, y - 1, z)) && fallPath(world, x, y, z).to === y;
}

/**
 * 4.52.3: wsparcie rusztowania (1.14) – czysta reguła sieci.
 *
 * Komórka stoi, jeśli da się dojść ścieżką po sąsiedztwie6-kierunkowym do
 * „korzenia": rusztowania na solidnym podłożu albo dotykającego solidnej
 * ściany z boku (mostki od ściany trzymają się same). Cała połączona sieć
 * stoi albo spada razem – bez limitu odległości, jak w grze.
 */
export function scaffoldingSupported(world: World, x: number, y: number, z: number): boolean {
  if (!isScaffolding(world.getBlock(x, y, z))) return true;
  const key = (cx: number, cy: number, cz: number) => `${cx},${cy},${cz}`;
  const seen = new Set<string>([key(x, y, z)]);
  const stack: [number, number, number][] = [[x, y, z]];
  while (stack.length) {
    const [cx, cy, cz] = stack.pop()!;
    const below = world.getBlock(cx, cy - 1, cz);
    if (below !== B.SCAFFOLDING && IS_SOLID[below]) return true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const side = world.getBlock(cx + dx, cy, cz + dz);
      if (side !== B.SCAFFOLDING && IS_SOLID[side]) return true;
    }
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      const nz = cz + dz;
      if (isScaffolding(world.getBlock(nx, ny, nz)) && !seen.has(key(nx, ny, nz))) {
        seen.add(key(nx, ny, nz));
        stack.push([nx, ny, nz]);
      }
    }
  }
  return false;
}

/**
 * Ile bloków liczy kolumna sypkiego materiału zaczynająca się w `(x, y, z)`
 * (piasek na piasku spada całą kolumną, nie po jednym bloku).
 */
export function fallColumnHeight(world: World, x: number, y: number, z: number): number {
  let n = 0;
  while (n < 384 && isFallingBlock(world.getBlock(x, y + n, z))) n++;
  return n;
}
