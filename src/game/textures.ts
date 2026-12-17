import { drawTrapdoorIcon } from './trapdoorItem';
import { drawBedIcon } from './bedItem';
import { itemBox, itemCrop } from './itemShape';
import { applyJavaFurnaceTextures } from './facingArt';
import { buildingFaces, buildingUV } from './buildingShapes';
import { CHEST_BODY, CHEST_LID, chestLockFor, chestFaceRect } from './chestModel';
import { B, T, BLOCKS, RENDER, tileFor, isTrap, isBed, isDoor, isLadder, isStairs, isSlab, collisionBoxes } from './blocks';
import { mulberry32 } from './noise';
import { applyJavaFireTextures, applyJavaRailTextures, applyEntityTextures, applyOfficialTiles, ENTITY_ATLAS, isOfficialTile, type EntityAtlasKey } from './packArt';

export const TILE = 16;
export const ATLAS_TILES = 16; // tiles per row
export const ATLAS_ROWS = 32; // vertical expansion: 512 tile slots (0..255 untouched, 256..511 new)
export const ATLAS_SIZE = TILE * ATLAS_TILES;
export const ATLAS_HEIGHT = TILE * ATLAS_ROWS;

type RGB = [number, number, number];

let img: ImageData;

function setPx(tile: number, x: number, y: number, r: number, g: number, b: number, a = 255) {
  if (x < 0 || y < 0 || x >= TILE || y >= TILE) return;
  const tx = (tile % ATLAS_TILES) * TILE + x;
  const ty = Math.floor(tile / ATLAS_TILES) * TILE + y;
  const i = (ty * ATLAS_SIZE + tx) * 4;
  img.data[i] = r;
  img.data[i + 1] = g;
  img.data[i + 2] = b;
  img.data[i + 3] = a;
}
function getPx(tile: number, x: number, y: number): [number, number, number, number] {
  const tx = (tile % ATLAS_TILES) * TILE + x;
  const ty = Math.floor(tile / ATLAS_TILES) * TILE + y;
  const i = (ty * ATLAS_SIZE + tx) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
}

/* --------------------------------------------------------------- 2.9
 * Nowy warsztat malarski.
 *
 * Do 2.8 każdy kafelek powstawał z „białego szumu”: losowa jasność na każdym
 * pikselu. Taki obrazek wygląda jak najstarsze tekstury Minecrafta – płasko
 * i ziarnisto zarazem. Teraz bazą jest **wygładzony szum z zawijaniem**
 * (kafelek łączy się sam ze sobą), do tego drobne, świadome detale: kamyki,
 * sęki, włókna, rozbłyski. Paleta jest krótka, a światło pada z lewego górnego
 * rogu – dzięki temu blok czyta się jak bryła, a nie jak tapeta.
 */

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** Deterministyczny hash 2D – tanie źródło szumu bez alokacji. */
function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Wygładzony szum wartościowy; `period` dzieli kafelek, więc nie ma szwów. */
function vnoise(x: number, y: number, period: number, seed: number): number {
  const xf = Math.floor(x), yf = Math.floor(y);
  const tx = x - xf, ty = y - yf;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const wrap = (n: number) => ((n % period) + period) % period;
  const x0 = wrap(xf), x1 = wrap(xf + 1), y0 = wrap(yf), y1 = wrap(yf + 1);
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  const top = a + (b - a) * sx, bot = c + (d - c) * sx;
  return top + (bot - top) * sy;
}

/** Trzy oktawy szumu: miękkie łaty zamiast ziarna na każdym pikselu. */
function fbm(x: number, y: number, seed: number, octaves = 3, scale = 1): number {
  let v = 0, amp = 0.55, total = 0;
  for (let o = 0; o < octaves; o++) {
    const period = 4 << o;
    v += vnoise((x / TILE) * period * scale, (y / TILE) * period * scale, period, seed + o * 131) * amp;
    total += amp;
    amp *= 0.5;
  }
  return v / total;
}

/** Mieszanie dwóch kolorów; `t = 0` daje `a`, `t = 1` daje `b`. */
function mixRGB(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Rysuje kolor z jasnością `f` (1 = bez zmian), pilnując zakresu 0–255. */
function px(tile: number, x: number, y: number, c: RGB, f = 1, alpha = 255) {
  setPx(tile, x, y, clamp255(c[0] * f), clamp255(c[1] * f), clamp255(c[2] * f), alpha);
}

/** Ciemniejsza obwódka kafla – blok czyta się jako bryła, nie jako tapeta. */
function bevel(tile: number, strength = 0.1) {
  for (let i = 0; i < TILE; i++) {
    for (const [x, y, f] of [
      [i, 0, 1 + strength * 0.5],
      [i, TILE - 1, 1 - strength * 0.6],
      [0, i, 1 + strength * 0.35],
      [TILE - 1, i, 1 - strength * 0.45],
    ] as [number, number, number][]) {
      const p = getPx(tile, x, y);
      if (p[3] < 128) continue;
      setPx(tile, x, y, clamp255(p[0] * f), clamp255(p[1] * f), clamp255(p[2] * f), p[3]);
    }
  }
}

function shade(c: RGB, f: number): RGB {
  return [c[0] * f, c[1] * f, c[2] * f];
}

/**
 * Wypełnia kafelek kolorem bazowym z miękkimi łatami szumu i drobnym
 * „pyłem” zamiast losowego ziarna na każdym pikselu.
 */
function noiseFill(tile: number, base: RGB, variance: number, rand: () => number, alpha = 255) {
  const seed = 1 + Math.floor(rand() * 9999);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const n = fbm(x, y, seed, 3);
      const grit = hash2(x, y, seed + 77) - 0.5;
      const f = 1 + (n - 0.5) * variance * 1.4 + grit * variance * 0.16;
      px(tile, x, y, base, f, alpha);
    }
}

/** Miękkie plamy (np. kamień) – dwie skale szumu, bez ziarna. */
function mottle(tile: number, base: RGB, amount: number, seed: number) {
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const big = fbm(x, y, seed, 2, 0.6);
      const small = fbm(x, y, seed + 31, 3);
      const f = 1 + (big - 0.5) * amount + (small - 0.5) * amount * 0.55;
      px(tile, x, y, base, f);
    }
}

/** Kamyk/grudka: jaśniejsza od góry, ciemniejsza od dołu. */
function pebble(tile: number, cx: number, cy: number, r: number, c: RGB, rand: () => number) {
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++)
    for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      if (x < 0 || y < 0 || x >= TILE || y >= TILE) continue;
      const dx = (x + 0.5 - cx) / (r * 1.15);
      const dy = (y + 0.5 - cy) / r;
      const d = dx * dx + dy * dy;
      if (d > 1) continue;
      const light = 1 + (1 - d) * 0.12 - (y > cy ? 0.1 : 0);
      px(tile, x, y, c, light * (0.97 + rand() * 0.06));
    }
}

function copyTile(from: number, to: number) {
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const p = getPx(from, x, y);
      setPx(to, x, y, p[0], p[1], p[2], p[3]);
    }
}

function voronoi(tile: number, rand: () => number, n: number, colorFn: (cell: number, edge: boolean) => RGB) {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) pts.push([rand() * 16, rand() * 16]);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      let d1 = 1e9, d2 = 1e9, cell = 0, cx = 0, cy = 0;
      for (let i = 0; i < n; i++)
        for (let ox = -16; ox <= 16; ox += 16)
          for (let oy = -16; oy <= 16; oy += 16) {
            const sx = pts[i][0] + ox, sy = pts[i][1] + oy;
            const dx = x + 0.5 - sx, dy = y + 0.5 - sy;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < d1) { d2 = d1; d1 = d; cell = i; cx = sx; cy = sy; }
            else if (d < d2) d2 = d;
          }
      const edge = d2 - d1;
      const col = colorFn(cell, edge < 1.0);
      // Oświetlenie kamienia: ku górze i lewej jaśniej, ku dołowi ciemniej.
      const nx = (x + 0.5 - cx) / 9, ny = (y + 0.5 - cy) / 9;
      const light = edge < 1.0 ? 0.84 : 1 + (-nx - ny) * 0.26;
      px(tile, x, y, col, Math.max(0.55, light));
    }
}

function ore(tile: number, color: RGB, rand: () => number, base: number = T.stone) {
  copyTile(base, tile);
  const clusters = 3 + Math.floor(rand() * 2);
  for (let c = 0; c < clusters; c++) {
    const cx = 2.5 + rand() * 10, cy = 2.5 + rand() * 10;
    const radius = 1.15 + rand() * 0.95;
    for (let y = 0; y < TILE; y++)
      for (let x = 0; x < TILE; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > radius) continue;
        // Grudka rudy: jasny błysk u góry, ciemna krawędź – widać ją na kamieniu.
        const edge = d > radius - 0.95;
        const shine = dx + dy < -0.4 ? 1.16 : dx + dy > 0.9 ? 0.82 : 1;
        const f = (edge ? 0.74 : 1) * shine * (0.95 + hash2(x, y, c * 31 + 7) * 0.12);
        px(tile, x, y, color, f);
      }
  }
}

function logTop(tile: number, light: RGB, dark: RGB, bark: RGB, rand: () => number) {
  const seed = 1 + Math.floor(rand() * 9999);
  const cx = 7.5 + (rand() - 0.5) * 1.3, cy = 7.5 + (rand() - 0.5) * 1.3;
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const wobble = (fbm(x, y, seed, 2) - 0.5) * 0.9;
      const d = Math.sqrt(dx * dx + dy * dy) + wobble;
      if (d > 7.2) {
        // kora na obwodzie – pionowe słojowanie
        px(tile, x, y, bark, 0.88 + hash2(x, y, seed + 5) * 0.2);
      } else if (d > 6.35) {
        px(tile, x, y, bark, 1.16); // jasny pierścień tuż pod korą
      } else {
        const ring = Math.sin(d * 2.05 + wobble * 1.4) * 0.5 + 0.5;
        const c = mixRGB(dark, light, ring * 0.9);
        px(tile, x, y, c, 1.05 - d * 0.014);
      }
    }
  // Rdzeń: kilka ciemnych promieni, żeby pierścienie nie były „ceglane”.
  for (let i = 0; i < 4; i++) {
    const a = rand() * Math.PI * 2;
    for (let d = 0.6; d < 3.2; d += 1) {
      const x = Math.round(cx + Math.cos(a) * d), y = Math.round(cy + Math.sin(a) * d);
      if (x >= 0 && y >= 0 && x < TILE && y < TILE) px(tile, x, y, dark, 0.9);
    }
  }
}

function wool(tile: number, base: RGB, rand: () => number) {
  const seed = 1 + Math.floor(rand() * 9999);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      // Drobny splot: dwie sinusoidy + miękkie łaty i pojedyncze włókna.
      // Splot „na ukos”: jasne i ciemne nitki przeplatają się co 2 piksele.
      const weave = Math.sin((x + y * 0.62) * 1.15) * 0.05 + Math.sin((x * 0.55 - y) * 1.6) * 0.032;
      const thread = (x + y) % 3 === 0 ? 0.035 : (x - y + 48) % 3 === 0 ? -0.03 : 0;
      const f = 1 + weave + thread + (fbm(x, y, seed, 2) - 0.5) * 0.09 + (hash2(x, y, seed + 3) - 0.5) * 0.05;
      px(tile, x, y, base, f);
    }
}

function leaves(tile: number, base: RGB, rand: () => number) {
  const seed = 1 + Math.floor(rand() * 9999);
  const dark: RGB = [base[0] * 0.62, base[1] * 0.66, base[2] * 0.58];
  const mid: RGB = base;
  const light: RGB = [base[0] * 1.28, base[1] * 1.2, base[2] * 1.06];

  // Tło: ciemne szczeliny między liśćmi (nie czarne – korona ma być zielona).
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const n = fbm(x, y, seed, 2, 1.2);
      px(tile, x, y, mixRGB(dark, mid, 0.18 + n * 0.3));
    }

  /**
   * Liście to nakładające się „stemple” 3×2 / 2×3 pikseli, rozrzucone
   * nieregularnie (deterministycznie z ziarna). Wcześniejsza regularna
   * kratka 4×4 wyglądała jak tapeta – teraz kiście zachodzą na siebie,
   * mają jasną górną krawędź i ciemny spód, więc korona ma głębię.
   */
  const stamp = (cx: number, cy: number, w: number, h: number, tone: number) => {
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) {
        // Zaokrąglone narożniki – liść nie jest prostokątem.
        if ((dx === 0 || dx === w - 1) && (dy === 0 || dy === h - 1)) continue;
        const x = (cx + dx + TILE) % TILE;
        const y = (cy + dy + TILE) % TILE;
        const edgeTop = dy === 0;
        const edgeBottom = dy === h - 1;
        const c = edgeTop ? mixRGB(light, mid, 0.25) : edgeBottom ? mixRGB(dark, mid, 0.35) : mixRGB(dark, light, tone);
        const f = edgeTop ? 1.08 : edgeBottom ? 0.94 : 1 + (hash2(x, y, seed + 31) - 0.5) * 0.06;
        px(tile, x, y, c, f);
      }
  };

  for (let i = 0; i < 16; i++) {
    const cx = Math.floor(hash2(i, 1, seed) * TILE);
    const cy = Math.floor(hash2(i, 2, seed) * TILE);
    const wide = hash2(i, 3, seed) > 0.5;
    const w = wide ? 3 : 2, h = wide ? 2 : 3;
    stamp(cx, cy, w, h, 0.35 + hash2(i, 4, seed) * 0.55);
  }
  // Kilka pojedynczych listków w szczelinach – gęstość bez płaskości.
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(hash2(i, 11, seed) * TILE);
    const y = Math.floor(hash2(i, 12, seed) * TILE);
    px(tile, x, y, mixRGB(mid, light, 0.4));
  }
  // Górna część kafla łapie więcej światła (korona nie jest płaska).
  for (let y = 0; y < TILE; y++) {
    const f = 1 + Math.max(0, 1 - y / 9) * 0.06;
    if (f === 1) continue;
    for (let x = 0; x < TILE; x++) {
      const p = getPx(tile, x, y);
      setPx(tile, x, y, p[0] * f, p[1] * f, p[2] * f, p[3]);
    }
  }
}

function plant(tile: number, rand: () => number, flower?: RGB) {
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) setPx(tile, x, y, 0, 0, 0, 0);
  if (!flower) {
    for (let i = 0; i < 9; i++) {
      let x = 1 + Math.floor(rand() * 14);
      const h = 5 + Math.floor(rand() * 10);
      for (let j = 0; j < h; j++) {
        const c = shade([70, 150, 45], 0.7 + rand() * 0.5);
        setPx(tile, x, 15 - j, c[0], c[1], c[2]);
        if (rand() < 0.15) x += rand() < 0.5 ? -1 : 1;
      }
    }
  } else {
    for (let j = 0; j < 9; j++) setPx(tile, 7, 15 - j, 50, 130, 30);
    setPx(tile, 6, 11, 60, 150, 40); setPx(tile, 5, 10, 60, 150, 40);
    setPx(tile, 8, 12, 60, 150, 40); setPx(tile, 9, 11, 60, 150, 40);
    const pts = [[7, 3], [6, 4], [8, 4], [7, 5], [6, 5], [8, 5], [5, 4], [9, 4], [7, 4], [6, 3], [8, 3], [7, 6]];
    for (const [x, y] of pts) {
      const c = shade(flower, 0.85 + rand() * 0.3);
      setPx(tile, x, y, c[0], c[1], c[2]);
    }
    setPx(tile, 7, 4, 60, 40, 20);
  }
}

function bricksPattern(tile: number, brick: RGB, mortar: RGB, bw: number, bh: number, rand: () => number) {
  const seed = 1 + Math.floor(rand() * 9999);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const row = Math.floor(y / bh);
      const off = row % 2 === 0 ? 0 : bw / 2;
      const col = Math.floor((x + off) / bw);
      const inMortar = y % bh === bh - 1 || (x + off) % bw === bw - 1;
      if (inMortar) {
        px(tile, x, y, mortar, 0.86 + fbm(x, y, seed + 9, 2) * 0.22);
        continue;
      }
      // Każda cegła ma własny, stabilny odcień – ściana nie wygląda jak tapeta.
      const tone = 0.9 + hash2(col, row, seed) * 0.2;
      const top = y % bh === 0, left = (x + off) % bw === 0;
      const bottom = y % bh === bh - 2, right = (x + off) % bw === bw - 2;
      let f = tone;
      if (top || left) f *= 1.08;
      if (bottom || right) f *= 0.88;
      f *= 1 + (hash2(x, y, seed + 4) - 0.5) * 0.06;
      px(tile, x, y, brick, f);
    }
}

function storageBlock(tile: number, base: RGB, rand: () => number) {
  const seed = 1 + Math.floor(rand() * 9999);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const frame = x === 0 || y === 0 || x === TILE - 1 || y === TILE - 1;
      if (frame) {
        px(tile, x, y, base, 0.58 + hash2(x, y, seed) * 0.1);
        continue;
      }
      // 3×3 sztabek/szlifów z 1-pikselową fugą.
      const gx = Math.floor((x - 1) / 4.7), gy = Math.floor((y - 1) / 4.7);
      const ix = (x - 1) % 5, iy = (y - 1) % 5;
      if (ix === 4 || iy === 4) {
        px(tile, x, y, base, 0.7 + hash2(x, y, seed + 2) * 0.08);
        continue;
      }
      // Bevel wewnątrz oczka + błysk w lewym górnym rogu.
      let f = 0.98 + hash2(gx, gy, seed + 7) * 0.08;
      if (ix === 0 || iy === 0) f *= 1.16;
      if (ix === 3 || iy === 3) f *= 0.84;
      if ((ix === 1 && iy === 1) || (ix === 2 && iy === 1)) f *= 1.2;
      px(tile, x, y, base, f);
    }
}

/**
 * Skała: wspólna baza dla netherracku, end stone, kwarcu, purpuru, bazaltu…
 * `grain` dodaje drobne ziarno, `veins` – ciemniejsze żyłki (0 = brak).
 */
function rockTile(tile: number, base: RGB, rand: () => number, grain = 0.16, veins = 0.35, seedOffset = 0) {
  const seed = 1 + Math.floor(rand() * 9999) + seedOffset;
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const big = fbm(x, y, seed, 2, 0.65);
      const fine = fbm(x, y, seed + 17, 3);
      const vein = Math.abs(Math.sin((x * 0.6 + y * 1.3) + big * 5)) < veins * 0.5 ? 0.86 : 1;
      const f = 1 + (big - 0.5) * grain + (fine - 0.5) * grain * 0.5;
      px(tile, x, y, base, f * vein * (0.98 + hash2(x, y, seed + 3) * 0.05));
    }
}

/** Beton: gładka powierzchnia z drobnym kruszywem, bez wzoru tkaniny. */
function concrete(tile: number, base: RGB, rand: () => number) {
  const seed = 1 + Math.floor(rand() * 9999);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const f = 0.985 + (fbm(x, y, seed, 2) - 0.5) * 0.05 + (hash2(x, y, seed + 9) - 0.5) * 0.03;
      px(tile, x, y, base, f);
    }
}

/** Lawa: jasne komórki na ciemnym spodzie, jak stygnąca skała. */
function lavaTile(tile: number, rand: () => number) {
  const seed = 1 + Math.floor(rand() * 9999);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const n = fbm(x, y, seed, 3, 1.3);
      const hot = Math.max(0, Math.min(1, (n - 0.34) * 2.1));
      const c = mixRGB([120, 24, 8], [255, 182, 46], hot);
      const f = 0.94 + (hash2(x, y, seed + 5) - 0.5) * 0.1;
      px(tile, x, y, c, f);
      if (hot > 0.86) px(tile, x, y, [255, 232, 150]);
    }
}

/** Obsydian: prawie czarny z fioletowymi refleksami i szklistymi rysami. */
function obsidianTile(tile: number, rand: () => number) {
  const seed = 1 + Math.floor(rand() * 9999);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const n = fbm(x, y, seed, 3, 1.6);
      const c = mixRGB([18, 14, 30], [64, 38, 92], Math.max(0, (n - 0.45) * 1.9));
      const sheen = Math.sin((x * 1.1 + y * 0.55) + n * 4) > 0.94 ? 1.5 : 1;
      px(tile, x, y, c, sheen);
    }
}

/** Lód: błękitna tafla z rysami i rozbłyskami. */
function iceTile(tile: number, rand: () => number) {
  const seed = 1 + Math.floor(rand() * 9999);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const n = fbm(x, y, seed, 2, 0.9);
      const c = mixRGB([128, 176, 236], [206, 234, 255], n);
      px(tile, x, y, c, 1, 210);
    }
  for (let i = 0; i < 4; i++) {
    const x0 = Math.floor(rand() * 16), y0 = Math.floor(rand() * 16);
    const len = 3 + Math.floor(rand() * 5);
    for (let k = 0; k < len; k++) {
      const x = (x0 + k) % 16, y = (y0 + Math.floor(k * 0.4)) % 16;
      px(T.ice, x, y, [226, 244, 255], 1, 220);
    }
  }
  for (let i = 0; i < 4; i++) px(T.ice, Math.floor(rand() * 16), Math.floor(rand() * 16), [246, 252, 255], 1, 235);
}

/** Deski: cztery klepki, słoje i sęki – wspólne dla wszystkich rodzajów drewna. */
function planksTile(tile: number, base: RGB, rand: () => number) {
  const seed = 1 + Math.floor(rand() * 9999);
  // Cztery klepki, każda trochę inna i z własnym miejscem łączenia.
  const joints = [0, 1, 2, 3].map(() => 2 + Math.floor(rand() * 12));
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const board = Math.floor(y / 4);
      const row = y % 4;
      const joint = joints[board];
      const tone = 0.88 + hash2(board, 1, seed) * 0.2;
      const grain = Math.sin((x * 0.8 + board * 2.1) + fbm(x, y, seed + board * 7, 2) * 2.2) * 0.04;
      let f = tone + grain + (hash2(x, y, seed + 11) - 0.5) * 0.05;
      if (row === 0) f *= 1.08;            // górna krawędź klepki
      if (row === 3) f *= 0.7;             // cień szczeliny
      if (x === joint && row < 3) f *= 0.78; // pionowe łączenie
      if (x === (joint + 1) % 16 && row < 3) f *= 0.92;
      px(tile, x, y, base, f);
    }
  // Sęki – dwa, w różnych klepkach.
  for (let k = 0; k < 2; k++) {
    const kx = 2 + Math.floor(rand() * 12), ky = 4 * Math.floor(rand() * 4) + 1;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = (kx + dx + 16) % 16, y = ky + dy;
        if (y < 0 || y >= TILE) continue;
        if (dx === 0 && dy === 0) px(tile, x, y, base, 0.5);
        else if (Math.abs(dx) + Math.abs(dy) === 1) px(tile, x, y, base, 0.86);
        else px(tile, x, y, base, 1.1);
      }
  }
}

/** Kora: pionowe bruzdy i wypukłości – pień odróżnia się od desek. */
function barkSide(tile: number, base: RGB, rand: () => number, contrast = 1) {
  const seed = 1 + Math.floor(rand() * 9999);
  const colTone: number[] = [];
  for (let x = 0; x < TILE; x++) {
    // Ostre bruzdy co ~3 piksele: ciemna szczelina i jasny grzbiet kory.
    const phase = (x + hash2(x, 0, seed) * 1.6) % 3;
    const groove = phase < 1 ? 0.66 : phase < 2 ? 1.22 : 1.0;
    colTone[x] = groove * (0.97 + hash2(x, 1, seed) * 0.06);
  }
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const wobble = (fbm(x, y, seed, 2, 1.2) - 0.5) * 0.16;
      let f = colTone[x] + wobble;
      if (hash2(x, y, seed + 23) > 0.95) f *= 0.8;
      px(tile, x, y, base, 1 + (f - 1) * contrast);
    }
  // Sęki: ciemna dziurka z jasnym rantem.
  for (let i = 0; i < 2; i++) {
    const kx = 2 + Math.floor(rand() * 12), ky = 2 + Math.floor(rand() * 12);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = kx + dx, y = ky + dy;
        if (x < 0 || y < 0 || x >= TILE || y >= TILE) continue;
        if (dx === 0 && dy === 0) px(tile, x, y, base, 0.5);
        else px(tile, x, y, base, 1.18);
      }
  }
}

// average colors per block (for particles)
export const AVG_COLOR: RGB[] = [];

export interface AtlasResult {
  canvas: HTMLCanvasElement;
  icons: Record<number, string>;
  cracks: HTMLCanvasElement[];
  /**
   * 2.32: surowe piksele atlasu (RGBA). Silnik używa ich do własnych tekstur
   * (np. animowanego wieka skrzyni), a testy headless – do sprawdzania, czy
   * skrzynia naprawdę bierze piksele z `entity/chest/normal.png`.
   */
  pixels: Uint8ClampedArray;
}

export function buildAtlas(): AtlasResult {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  img = ctx.createImageData(ATLAS_SIZE, ATLAS_HEIGHT);
  const R = (s: number) => mulberry32(s * 7919 + 13);

  // ------------------------------------------------------------ 2.9: ziemia
  {
    const r = R(2);
    mottle(T.dirt, [128, 92, 62], 0.26, 21);
    // grudki i kamyki: kilka jaśniejszych, kilka ciemniejszych
    for (let i = 0; i < 7; i++) pebble(T.dirt, 1 + r() * 14, 1 + r() * 14, 0.9 + r() * 1.3, [151, 114, 78], r);
    for (let i = 0; i < 5; i++) px(T.dirt, Math.floor(r() * 16), Math.floor(r() * 16), [96, 66, 43]);
    for (let i = 0; i < 3; i++) px(T.dirt, Math.floor(r() * 16), Math.floor(r() * 16), [170, 136, 104]);
    bevel(T.dirt, 0.09);
  }
  // Trawa – góra: miękkie łaty zieleni, drobne ciemne źdźbła i jaśniejsze końcówki.
  {
    const r = R(1);
    const base: RGB = [104, 168, 66];
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const n = fbm(x, y, 77, 3, 1.2);
        let f = 0.94 + n * 0.16;
        if (hash2(x, y, 5) > 0.9) f *= 0.9;
        px(T.grass_top, x, y, base, f);
      }
    for (let i = 0; i < 16; i++) {
      const x = Math.floor(r() * 16), y = Math.floor(r() * 16);
      px(T.grass_top, x, y, [78, 138, 48]);
      if (r() < 0.5) px(T.grass_top, x, (y + 1) % 16, [126, 192, 82]);
    }
  }
  // Trawa – bok: nierówna krawędź (3–5 px), ciemniejsza linia styku z ziemią.
  {
    const r = R(3);
    copyTile(T.dirt, T.grass_side);
    const heights: number[] = [];
    for (let x = 0; x < 16; x++) heights[x] = 3 + Math.round(fbm(x * 2.2, 0, 19, 2) * 2.4);
    for (let x = 0; x < 16; x++) {
      const h = heights[x];
      for (let y = 0; y < h; y++) {
        const f = 0.94 + fbm(x, y, 31, 2) * 0.16 + (y === h - 1 ? -0.14 : 0);
        px(T.grass_side, x, y, [100, 162, 62], f);
      }
      // pojedyncze źdźbła wystające w dół
      if (r() < 0.35) px(T.grass_side, x, h, [86, 142, 52], 0.95);
      else px(T.grass_side, x, h, [112, 84, 56], 0.9);
      // cień pod warstwą trawy na ziemi
      if (h < 15) px(T.grass_side, x, h + 1, [104, 76, 50], 0.95);
    }
  }
  // Kamień: duże, miękkie łaty + kilka ciemnych pęknięć i jasnych odprysków.
  {
    const r = R(4);
    mottle(T.stone, [126, 126, 128], 0.2, 41);
    for (let i = 0; i < 5; i++) {
      let x = Math.floor(r() * 15) + 1, y = Math.floor(r() * 15) + 1;
      const len = 2 + Math.floor(r() * 3);
      const dx = r() < 0.5 ? 1 : 0, dy = dx === 1 ? 0 : 1;
      for (let k = 0; k < len; k++) { px(T.stone, x, y, [96, 96, 99], 1); x = (x + dx) % 16; y = (y + dy) % 16; }
    }
    for (let i = 0; i < 7; i++) px(T.stone, Math.floor(r() * 16), Math.floor(r() * 16), [150, 150, 152]);
    bevel(T.stone, 0.06);
  }
  // Bruk: zaokrąglone kamienie z fugą i światłem od góry.
  {
    const r = R(5);
    const tones = Array.from({ length: 12 }, () => 0.84 + r() * 0.24);
    voronoi(T.cobble, r, 10, (c, e) => {
      if (e) return [96, 96, 99];
      const s = 146 * tones[c];
      return [s, s, s + 3];
    });
    bevel(T.cobble, 0.1);
  }
  // Pień dębu: kora z bruzdami.
  { const r = R(6); barkSide(T.log_side, [108, 82, 50], r, 1.15); }
  logTop(T.log_top, [188, 152, 96], [156, 122, 74], [104, 80, 48], R(7));
  leaves(T.leaves, [62, 130, 34], R(8));
  // Deski dębowe.
  { planksTile(T.planks, [168, 134, 82], R(9)); }
  // Piasek: drobne ziarno + muszelki.
  {
    const r = R(10);
    mottle(T.sand, [219, 206, 160], 0.1, 63);
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(r() * 16), y = Math.floor(r() * 16);
      const light = r() < 0.55;
      px(T.sand, x, y, light ? [236, 226, 186] : [196, 182, 138]);
    }
    for (let i = 0; i < 3; i++) {
      const x = 2 + Math.floor(r() * 12), y = 2 + Math.floor(r() * 12);
      px(T.sand, x, y, [246, 238, 208]);
      px(T.sand, x + 1, y, [246, 238, 208]);
    }
  }
  // Woda: spokojne, szerokie fale (bez ziarna) i półprzezroczystość.
  {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const wave = Math.sin((x * 0.55 + y * 0.9) * 1.1) * 0.045 + Math.sin(x * 0.3 - y * 0.7) * 0.035;
        const depth = 0.92 + (1 - y / 22) * 0.1;
        px(T.water, x, y, [46, 106, 208], depth * (1 + wave), 188);
      }
    for (let i = 0; i < 6; i++) {
      const y = 2 + i * 2;
      const x = (i * 5 + 3) % 16;
      px(T.water, x, y, [150, 200, 245], 1, 170);
      px(T.water, (x + 1) % 16, y, [120, 180, 235], 1, 165);
    }
  }
  // Szkło: jasna ramka z odblaskiem, środek naprawdę przezroczysty.
  {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const border = x === 0 || y === 0 || x === 15 || y === 15;
        if (border) {
          const f = 1 - (y * 0.006 + x * 0.006);
          px(T.glass, x, y, [198, 226, 234], f * (0.95 + hash2(x, y, 9) * 0.08));
        } else if ((x - y === 4 || x - y === 5) && x > 3 && x < 11) {
          px(T.glass, x, y, [235, 250, 255], 1, 150);
        } else if (x === 1 || y === 1) {
          px(T.glass, x, y, [220, 240, 246], 1, 90);
        } else setPx(T.glass, x, y, 0, 0, 0, 0);
      }
  }
  // Skała macierzysta: ciemne bloki z jaśniejszymi plamami.
  {
    const r = R(13);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const n = fbm(x, y, 88, 3, 1.4);
        const s = 42 + n * 76;
        px(T.bedrock, x, y, [s, s, s * 1.02]);
        if (r() < 0.06) px(T.bedrock, x, y, [s * 0.6, s * 0.6, s * 0.62]);
      }
  }
  // Żwir: obtoczone kamyki różnej wielkości.
  {
    const r = R(14);
    mottle(T.gravel, [104, 99, 92], 0.16, 71);
    const tones: RGB[] = [[168, 160, 148], [132, 124, 114], [150, 140, 126], [118, 112, 104], [180, 172, 160]];
    // Najpierw większe kamienie, potem mniejsze wlazą w szczeliny.
    for (let i = 0; i < 7; i++) pebble(T.gravel, r() * 16, r() * 16, 1.5 + r() * 1.1, tones[Math.floor(r() * tones.length)], r);
    for (let i = 0; i < 10; i++) pebble(T.gravel, r() * 16, r() * 16, 0.8 + r() * 0.7, tones[Math.floor(r() * tones.length)], r);
    bevel(T.gravel, 0.08);
  }
  ore(T.coal_ore, [38, 38, 42], R(15));
  ore(T.iron_ore, [206, 168, 142], R(16));
  ore(T.gold_ore, [250, 220, 74], R(17));
  ore(T.diamond_ore, [98, 226, 236], R(18));
  bricksPattern(T.brick, [156, 76, 60], [170, 166, 156], 8, 4, R(19));
  // Śnieg: prawie biały, z zimnym cieniem i skrzeniem.
  {
    const r = R(20);
    mottle(T.snow, [244, 250, 252], 0.05, 91);
    for (let i = 0; i < 10; i++) px(T.snow, Math.floor(r() * 16), Math.floor(r() * 16), [214, 230, 244]);
    for (let i = 0; i < 8; i++) px(T.snow, Math.floor(r() * 16), Math.floor(r() * 16), [255, 255, 255]);
  }
  // Śnieg – bok: ziemia z czapą śniegu i sinym cieniem pod nią.
  {
    const r = R(21);
    copyTile(T.dirt, T.snow_side);
    const heights: number[] = [];
    for (let x = 0; x < 16; x++) heights[x] = 3 + Math.round(fbm(x * 2.1, 3, 23, 2) * 2.2);
    for (let x = 0; x < 16; x++) {
      const h = heights[x];
      for (let y = 0; y < h; y++) px(T.snow_side, x, y, [246, 251, 253], 0.96 + fbm(x, y, 33, 2) * 0.05);
      px(T.snow_side, x, h, [206, 224, 240], 1);
      px(T.snow_side, x, h + 1, [120, 94, 68], 1);
      if (r() < 0.25) px(T.snow_side, x, h + 2, [104, 80, 58], 1);
    }
  }
  // Kaktus – bok: żebra i kolce.
  {
    const r = R(22);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        // Szerokie żebra: ciemna bruzda, jasna krawędź żebra, płaski środek.
        const rib = x % 5;
        let f = rib === 0 ? 0.6 : rib === 1 ? 1.16 : rib === 4 ? 0.86 : 1;
        f *= 0.97 + fbm(x, y, 37, 2) * 0.07;
        px(T.cactus_side, x, y, [64, 148, 66], f);
      }
    for (let y = 1; y < 16; y += 4)
      for (let x = 1; x < 16; x += 4) {
        px(T.cactus_side, x, y, [226, 232, 196]);
        if (r() < 0.4) px(T.cactus_side, x + 1, y, [200, 210, 170]);
      }
  }
  // Kaktus – góra: pierścienie żeber.
  {
    const r = R(23);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        const ring = Math.sin(d * 2.4) * 0.5 + 0.5;
        const f = (d > 6.9 ? 0.66 : 0.92 + ring * 0.18) * (0.96 + r() * 0.05);
        px(T.cactus_top, x, y, [64, 152, 68], f);
      }
  }
  // Brzoza: jasna kora z poziomymi przetchlinkami.
  {
    const r = R(24);
    barkSide(T.birch_side, [226, 224, 213], r, 0.35);
    // Kora brzozy: kilka krótkich, poziomych przetchlinek (nie „gazeta”).
    for (let i = 0; i < 5; i++) {
      const y = 2 + Math.floor(r() * 12);
      const x = 1 + Math.floor(r() * 9);
      const len = 2 + Math.floor(r() * 2);
      for (let k = 0; k < len; k++) px(T.birch_side, x + k, y, [74, 70, 62], 0.92);
      for (let k = 0; k < len; k++) px(T.birch_side, x + k, y + 1, [176, 172, 160], 1);
    }
    for (let i = 0; i < 4; i++) px(T.birch_side, Math.floor(r() * 16), Math.floor(r() * 16), [196, 192, 180]);
  }
  logTop(T.birch_top, [224, 200, 150], [196, 170, 120], [218, 216, 204], R(25));
  leaves(T.birch_leaves, [116, 158, 70], R(26));
  // TNT
  { const r = R(27); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c: RGB = shade([205, 55, 35], (x % 4 === 0 ? 0.8 : 1) * (0.9 + r() * 0.15));
      if (y >= 5 && y <= 10) c = [235, 235, 230];
      setPx(T.tnt_side, x, y, c[0], c[1], c[2]); }
    const letters = ['111', '010', '010', '010'];
    const N = ['101', '111', '111', '101'];
    const draw = (pat: string[], ox: number) => pat.forEach((row, yy) => row.split('').forEach((ch, xx) => { if (ch === '1') setPx(T.tnt_side, ox + xx, 6 + yy, 20, 20, 20); }));
    draw(letters, 2); draw(N, 7); draw(letters, 11); }
  { const r = R(28); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      const c: RGB = d < 2.5 ? [80, 80, 80] : shade([205, 55, 35], 0.9 + r() * 0.15); setPx(T.tnt_top, x, y, c[0], c[1], c[2]); }
    setPx(T.tnt_top, 7, 7, 40, 40, 40); setPx(T.tnt_top, 8, 8, 40, 40, 40); }
  { const r = R(29); noiseFill(T.tnt_bottom, [170, 45, 30], 0.2, r); }
  // Glowstone
  { const r = R(30); voronoi(T.glowstone, r, 10, (c, e) => e ? [140, 90, 40] : shade([250, 210, 110], 0.85 + ((c * 37) % 10) / 40 + r() * 0.1)); }
  // Bookshelf
  { const r = R(31); copyTile(T.planks, T.bookshelf);
    for (const row of [1, 9]) { let x = 1; while (x < 15) { const w = 1 + Math.floor(r() * 2); const col: RGB = [[140, 30, 30], [30, 60, 140], [40, 110, 40], [150, 120, 40], [90, 40, 110]][Math.floor(r() * 5)] as RGB;
        const h = 5 + Math.floor(r() * 2);
        for (let xx = x; xx < Math.min(15, x + w); xx++) for (let y = row + 6 - h; y < row + 6; y++) { const c = shade(col, 0.85 + r() * 0.2); setPx(T.bookshelf, xx, y + 1, c[0], c[1], c[2]); }
        x += w; } } }
  wool(T.wool_white, [233, 236, 236], R(32));
  wool(T.wool_red, [160, 39, 34], R(33));
  wool(T.wool_blue, [53, 57, 157], R(43));
  wool(T.wool_green, [84, 109, 27], R(44));
  wool(T.wool_yellow, [248, 197, 39], R(45));
  wool(T.wool_black, [25, 25, 30], R(46));
  // Crafting table
  { copyTile(T.planks, T.crafting_top);
    for (let i = 0; i < 16; i++) { setPx(T.crafting_top, i, 0, 90, 60, 35); setPx(T.crafting_top, i, 15, 90, 60, 35); setPx(T.crafting_top, 0, i, 90, 60, 35); setPx(T.crafting_top, 15, i, 90, 60, 35); }
    for (let i = 2; i < 14; i++) { setPx(T.crafting_top, i, 7, 110, 80, 45); setPx(T.crafting_top, 7, i, 110, 80, 45); } }
  { copyTile(T.planks, T.crafting_side);
    for (let x = 0; x < 16; x++) for (let y = 0; y < 3; y++) setPx(T.crafting_side, x, y, 100, 70, 40);
    for (let y = 5; y < 12; y++) setPx(T.crafting_side, 4, y, 120, 120, 125);
    for (let x = 3; x < 6; x++) setPx(T.crafting_side, x, 5, 150, 150, 155);
    for (let y = 6; y < 13; y++) setPx(T.crafting_side, 11, y, 90, 60, 30);
    for (let x = 9; x < 14; x++) setPx(T.crafting_side, x, 6, 140, 140, 145); }
  // Furnace
  { const r = R(36); noiseFill(T.furnace_side, [120, 120, 120], 0.15, r);
    for (let i = 0; i < 16; i++) { setPx(T.furnace_side, i, 0, 90, 90, 90); setPx(T.furnace_side, i, 15, 90, 90, 90); } }
  { copyTile(T.furnace_side, T.furnace_top); }
  { copyTile(T.furnace_side, T.furnace_front);
    for (let y = 8; y < 14; y++) for (let x = 4; x < 12; x++) setPx(T.furnace_front, x, y, 30, 25, 25);
    for (let x = 4; x < 12; x++) setPx(T.furnace_front, x, 13, 200, 90, 30);
    for (let x = 3; x < 13; x++) setPx(T.furnace_front, x, 4, 70, 70, 70); }
  // 2.9: obsydian ma własny generator (szklisty, z fioletowym refleksem).
  { obsidianTile(T.obsidian, R(37)); }
  bricksPattern(T.stone_bricks, [125, 125, 125], [80, 80, 80], 16, 8, R(38));
  { iceTile(T.ice, R(39)); }
  plant(T.tallgrass, R(40));
  plant(T.flower_red, R(41), [220, 30, 30]);
  plant(T.flower_yellow, R(42), [250, 225, 40]);
  // Lava
  { lavaTile(T.lava, R(47)); }
  // Sandstone
  { const r = R(48); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let f = 0.95 + r() * 0.08; if (y < 3) f *= 1.05; if (y === 3 || y === 11) f *= 0.85; const c = shade([216, 202, 150], f); setPx(T.sandstone_side, x, y, c[0], c[1], c[2]); } }
  { const r = R(49); noiseFill(T.sandstone_top, [222, 208, 158], 0.08, r); }
  // Pumpkin
  { const r = R(50); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const c = shade([220, 130, 25], (x % 4 === 0 ? 0.75 : 1) * (0.9 + r() * 0.15)); setPx(T.pumpkin_side, x, y, c[0], c[1], c[2]); } }
  { const r = R(51); noiseFill(T.pumpkin_top, [200, 120, 25], 0.2, r);
    for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) setPx(T.pumpkin_top, x, y, 90, 70, 30); }
  { copyTile(T.pumpkin_side, T.pumpkin_face);
    const face = [[3, 4], [4, 4], [3, 5], [4, 5], [11, 4], [12, 4], [11, 5], [12, 5], [7, 7], [8, 7]];
    for (const [x, y] of face) setPx(T.pumpkin_face, x, y, 40, 25, 5);
    for (let x = 3; x < 13; x++) setPx(T.pumpkin_face, x, 10, 40, 25, 5);
    for (let x = 4; x < 12; x++) setPx(T.pumpkin_face, x, 11, 40, 25, 5); }
  // Mossy cobble
  { const r = R(53); copyTile(T.cobble, T.mossy); for (let i = 0; i < 80; i++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16);
      const p = getPx(T.mossy, x, y); if (p[0] > 70) setPx(T.mossy, x, y, 70 + r() * 30, 120 + r() * 30, 50); } }
  { const r = R(54); noiseFill(T.clay, [160, 166, 180], 0.08, r); }

  // Torch, saplings, crops, farmland, bed, lit furnace – transparent where noted.
  const clear = (tile: number) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(tile, x, y, 0, 0, 0, 0); };
  clear(T.torch);
  for (let y = 7; y < 15; y++) { setPx(T.torch, 7, y, 92, 64, 36); setPx(T.torch, 8, y, 70, 48, 26); }
  for (const [x, y, c] of [[6, 3, [255, 230, 80]], [7, 2, [255, 250, 180]], [7, 3, [255, 180, 40]], [8, 3, [255, 210, 50]], [7, 4, [255, 140, 30]], [8, 4, [230, 90, 20]], [9, 4, [255, 200, 60]], [5, 4, [255, 190, 40]], [7, 5, [200, 70, 20]]] as [number, number, RGB][]) {
    setPx(T.torch, x, y, c[0], c[1], c[2]);
  }
  clear(T.sapling);
  for (let y = 8; y < 15; y++) setPx(T.sapling, 8, y, 90, 62, 34);
  for (const [x, y] of [[6, 4], [7, 4], [8, 4], [9, 4], [5, 5], [6, 5], [7, 5], [8, 5], [9, 5], [10, 5], [7, 3], [8, 3], [8, 6], [6, 6], [9, 6]]) setPx(T.sapling, x, y, 46, 120, 36);
  clear(T.birch_sapling);
  for (let y = 8; y < 15; y++) setPx(T.birch_sapling, 8, y, 210, 208, 196);
  for (const [x, y] of [[6, 4], [7, 4], [8, 4], [9, 4], [6, 5], [7, 5], [8, 5], [9, 5], [7, 3], [8, 3], [8, 6]]) setPx(T.birch_sapling, x, y, 130, 170, 70);
  { const r = R(58); copyTile(T.dirt, T.farmland);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const wet = shade([78, 52, 28], 0.85 + r() * 0.2);
      if (y < 5 || (x + y) % 5 === 0) setPx(T.farmland, x, y, wet[0], wet[1], wet[2]);
    }
  }
  const wheat = (tile: number, h: number, gold: boolean) => {
    clear(tile);
    for (let i = 0; i < 5; i++) {
      const x = 2 + i * 3;
      for (let y = 0; y < h; y++) setPx(tile, x, 15 - y, gold ? 210 : 70, gold ? 180 : 140, gold ? 40 : 36);
      if (h > 6) { setPx(tile, x - 1, 15 - h, gold ? 230 : 80, gold ? 190 : 150, gold ? 50 : 40); setPx(tile, x + 1, 16 - h, gold ? 230 : 80, gold ? 190 : 150, gold ? 50 : 40); }
    }
  };
  wheat(T.wheat0, 4, false);
  wheat(T.wheat1, 8, false);
  wheat(T.wheat2, 12, false);
  wheat(T.wheat3, 14, true);
  { const r = R(63); wool(T.bed_top, [170, 40, 40], r);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 16; x++) setPx(T.bed_top, x, y, 236, 236, 236);
    for (let x = 0; x < 16; x++) setPx(T.bed_top, x, 5, 180, 180, 180);
  }
  { const r = R(64); copyTile(T.planks, T.bed_side);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { const c = shade([170, 40, 40], 0.9 + r() * 0.15); setPx(T.bed_side, x, y, c[0], c[1], c[2]); }
    for (let x = 0; x < 5; x++) for (let y = 1; y < 6; y++) setPx(T.bed_side, x, y, 236, 236, 236);
  }
  { copyTile(T.furnace_front, T.furnace_lit);
    for (let y = 8; y < 14; y++) for (let x = 4; x < 12; x++) setPx(T.furnace_lit, x, y, y > 11 ? 255 : 255, y > 11 ? 180 : 90, 20);
    setPx(T.furnace_lit, 6, 10, 255, 240, 140); setPx(T.furnace_lit, 8, 9, 255, 220, 80);
  }

  // Home update: chest, door, ladder, fence, trapdoor, campfire.
  { const r = R(66); noiseFill(T.chest_side, [122, 78, 42], 0.12, r);
    for (let x = 0; x < 16; x++) { setPx(T.chest_side, x, 0, 78, 48, 26); setPx(T.chest_side, x, 15, 70, 42, 22); }
  }
  { copyTile(T.chest_side, T.chest_top);
    for (let x = 1; x < 15; x++) setPx(T.chest_top, x, 7, 86, 54, 28);
    for (let y = 2; y < 14; y++) { setPx(T.chest_top, 1, y, 86, 54, 28); setPx(T.chest_top, 14, y, 86, 54, 28); }
  }
  { copyTile(T.chest_side, T.chest_front);
    for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) setPx(T.chest_front, x, y, 196, 164, 48);
    setPx(T.chest_front, 7, 8, 90, 60, 20);
    setPx(T.chest_front, 8, 8, 90, 60, 20);
    for (let x = 0; x < 16; x++) { setPx(T.chest_front, x, 0, 70, 42, 22); setPx(T.chest_front, x, 15, 70, 42, 22); }
  }
  { const r = R(69); noiseFill(T.door, [138, 88, 48], 0.1, r);
    for (let y = 0; y < 16; y++) { setPx(T.door, 0, y, 78, 48, 26); setPx(T.door, 15, y, 78, 48, 26); setPx(T.door, 1, y, 96, 60, 32); }
    for (let x = 0; x < 16; x++) { setPx(T.door, x, 0, 78, 48, 26); setPx(T.door, x, 15, 78, 48, 26); }
    for (let y = 6; y < 11; y++) setPx(T.door, 12, y, 210, 176, 52);
    setPx(T.door, 11, 8, 210, 176, 52);
  }
  { copyTile(T.door, T.door_top);
    for (let y = 3; y < 10; y++) for (let x = 4; x < 12; x++) setPx(T.door_top, x, y, 150, 196, 214);
    for (let y = 3; y < 10; y++) { setPx(T.door_top, 4, y, 70, 90, 100); setPx(T.door_top, 11, y, 70, 90, 100); }
    for (let x = 4; x < 12; x++) { setPx(T.door_top, x, 3, 70, 90, 100); setPx(T.door_top, x, 9, 70, 90, 100); }
  }
  clear(T.ladder);
  for (let y = 0; y < 16; y++) { setPx(T.ladder, 3, y, 120, 78, 40); setPx(T.ladder, 12, y, 96, 60, 30); }
  for (let y = 1; y < 16; y += 3) for (let x = 3; x <= 12; x++) setPx(T.ladder, x, y, 140, 92, 48);
  clear(T.fence);
  for (let y = 0; y < 16; y++) { setPx(T.fence, 2, y, 150, 98, 52); setPx(T.fence, 3, y, 120, 76, 40); setPx(T.fence, 12, y, 150, 98, 52); setPx(T.fence, 13, y, 110, 70, 36); }
  for (let x = 2; x <= 13; x++) { setPx(T.fence, x, 4, 150, 98, 52); setPx(T.fence, x, 5, 110, 70, 36); setPx(T.fence, x, 10, 150, 98, 52); setPx(T.fence, x, 11, 110, 70, 36); }
  { const r = R(73); noiseFill(T.trapdoor, [146, 96, 50], 0.1, r);
    for (let x = 0; x < 16; x++) { setPx(T.trapdoor, x, 0, 86, 54, 28); setPx(T.trapdoor, x, 15, 86, 54, 28); }
    for (let y = 0; y < 16; y += 4) for (let x = 0; x < 16; x++) setPx(T.trapdoor, x, y, 96, 62, 32);
    for (let y = 6; y < 10; y++) setPx(T.trapdoor, 8, y, 210, 176, 52);
  }
  { const r = R(75); noiseFill(T.campfire_side, [92, 58, 32], 0.14, r);
    for (let y = 10; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.campfire_side, x, y, 48, 32, 22);
  }
  { const r = R(74); noiseFill(T.campfire, [62, 40, 24], 0.16, r);
    for (let x = 2; x < 14; x++) { setPx(T.campfire, x, 4, 110, 68, 34); setPx(T.campfire, x, 11, 90, 54, 28); }
    for (let y = 5; y < 11; y++) for (let x = 5; x < 11; x++) setPx(T.campfire, x, y, y < 8 ? 255 : 220, y < 8 ? 150 : 70, 20);
    setPx(T.campfire, 7, 6, 255, 240, 140);
    setPx(T.campfire, 8, 7, 255, 220, 80);
  }

  // Storage blocks: iron, gold, diamond
  storageBlock(T.iron_block, [220, 220, 224], R(76));
  storageBlock(T.gold_block, [250, 214, 74], R(77));
  storageBlock(T.diamond_block, [93, 236, 245], R(78));

  // 1.5 „Zaklęcia": lapis, enchanting table, sugar cane
  ore(T.lapis_ore, [36, 66, 190], R(79));
  storageBlock(T.lapis_block, [42, 74, 196], R(80));
  {
    const r = R(83);
    noiseFill(T.enchant_bottom, [26, 20, 42], 0.3, r);
    copyTile(T.enchant_bottom, T.enchant_side);
    // glowing runes carved into the obsidian sides
    const runes: [number, number][][] = [
      [[2, 4], [2, 5], [2, 6], [3, 5], [4, 4], [4, 5], [4, 6]],
      [[6, 4], [7, 5], [8, 4], [8, 6], [9, 5]],
      [[11, 4], [11, 6], [12, 5], [13, 4], [13, 6], [13, 5]],
      [[3, 9], [4, 10], [5, 9], [6, 10], [7, 9]],
      [[9, 9], [10, 10], [11, 9], [12, 10], [12, 9]],
      [[5, 12], [6, 12], [7, 13], [8, 12], [9, 12], [10, 13]],
    ];
    for (const glyph of runes) {
      for (const [x, y] of glyph) {
        setPx(T.enchant_side, x, y, 150, 60, 220);
        if (r() < 0.5) setPx(T.enchant_side, x, y + 1, 96, 34, 150);
      }
    }
    for (let x = 0; x < 16; x++) { setPx(T.enchant_side, x, 0, 12, 8, 22); setPx(T.enchant_side, x, 15, 12, 8, 22); }
    // top: an open book on a dark cloth
    copyTile(T.enchant_bottom, T.enchant_top);
    for (let x = 1; x < 15; x++) for (let y = 1; y < 15; y++) {
      if (x === 1 || y === 1 || x === 14 || y === 14) setPx(T.enchant_top, x, y, 78, 44, 26);
    }
    for (let y = 4; y < 12; y++) for (let x = 3; x < 13; x++) {
      const page = x < 8 ? 236 : 228;
      setPx(T.enchant_top, x, y, page, page - 6, page - 30);
      if (y % 2 === 0 && x > 3 && x < 12 && x !== 7 && x !== 8) setPx(T.enchant_top, x, y, 150, 140, 120);
    }
    for (let y = 3; y < 13; y++) setPx(T.enchant_top, 7, y, 120, 40, 40);
    for (let y = 3; y < 13; y++) setPx(T.enchant_top, 8, y, 150, 54, 54);
    setPx(T.enchant_top, 7, 3, 200, 170, 60); setPx(T.enchant_top, 8, 3, 200, 170, 60);
  }
  {
    const r = R(84);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.sugarcane, x, y, 0, 0, 0, 0);
    // three stalks with joints and a couple of leaves
    for (const [sx, col] of [[3, [96, 168, 74]], [7, [122, 190, 92]], [11, [86, 152, 66]]] as [number, RGB][]) {
      for (let y = 0; y < 16; y++) {
        const joint = y % 5 === 0;
        const lit = shade(col, joint ? 0.7 : 0.9 + r() * 0.25);
        const dark = shade(col, joint ? 0.55 : 0.72);
        setPx(T.sugarcane, sx, y, lit[0], lit[1], lit[2]);
        setPx(T.sugarcane, sx + 1, y, dark[0], dark[1], dark[2]);
      }
    }
    for (const [x, y] of [[5, 3], [6, 2], [9, 6], [10, 5], [2, 8], [13, 9], [12, 10]]) {
      setPx(T.sugarcane, x, y, 130, 196, 96);
      setPx(T.sugarcane, x, y + 1, 104, 168, 74);
    }
  }

  // ------------------------------------------------------------------- 1.6
  // Ścieżka: ubita ziemia z kamykami, boki jak ziemia z ciemniejszą krawędzią.
  {
    const r = R(85);
    noiseFill(T.path_top, [150, 122, 82], 0.16, r);
    for (let i = 0; i < 9; i++) {
      const x = 2 + Math.floor(r() * 12), y = 2 + Math.floor(r() * 12);
      setPx(T.path_top, x, y, 176, 152, 108);
      setPx(T.path_top, x, y + 1, 118, 92, 60);
    }
    for (let i = 0; i < 6; i++) {
      const x = Math.floor(r() * 16), y = Math.floor(r() * 16);
      const s = 120 + r() * 60;
      setPx(T.path_top, x, y, s, s * 0.96, s * 0.9);
    }
    copyTile(T.dirt, T.path_side);
    for (let x = 0; x < 16; x++) {
      const h = 3 + Math.floor(r() * 2);
      for (let y = 0; y < h; y++) setPx(T.path_side, x, y, 0, 0, 0, 0);
      setPx(T.path_side, x, h, 128, 100, 66);
    }
  }
  // Bela siana: górna strona to ścięte źdźbła, boki przeplecione sznurkiem.
  {
    const r = R(87);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const c = shade([196, 164, 62], 0.85 + r() * 0.3);
        setPx(T.hay_top, x, y, c[0], c[1], c[2]);
        if ((x % 4 === 0 && y % 4 === 0) || (x % 5 === 2 && y === 7)) setPx(T.hay_top, x, y, 148, 116, 40);
      }
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const c = shade([214, 182, 74], 0.86 + r() * 0.26);
        setPx(T.hay_side, x, y, c[0], c[1], c[2]);
        if (y % 3 === 2) setPx(T.hay_side, x, y, 168, 134, 46);
      }
    for (let y = 1; y < 15; y++) {
      setPx(T.hay_side, 3, y, 122, 88, 40);
      setPx(T.hay_side, 12, y, 122, 88, 40);
    }
    for (let y = 5; y < 8; y++) for (let x = 0; x < 16; x++) setPx(T.hay_side, x, y, 138, 104, 42);
  }
  // Latarnia: mosiężna rama z blaskiem w środku (emituje światło).
  {
    const r = R(89);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const frame = x < 2 || x > 13 || y < 2 || y > 14;
        if (frame) {
          const c = shade([96, 92, 86], 0.9 + r() * 0.2);
          setPx(T.lantern, x, y, c[0], c[1], c[2]);
        } else {
          const glow = 0.8 + r() * 0.4 - Math.abs(x - 7.5) * 0.03;
          setPx(T.lantern, x, y, 255 * glow, 226 * glow, 150 * glow);
        }
      }
    for (let x = 2; x < 14; x++) { setPx(T.lantern, x, 2, 120, 116, 110); setPx(T.lantern, x, 14, 66, 62, 58); }
    for (const [x, y] of [[4, 8], [7, 6], [10, 9], [8, 11]]) setPx(T.lantern, x, y, 255, 255, 214);
    setPx(T.lantern, 7, 0, 96, 92, 86); setPx(T.lantern, 8, 0, 96, 92, 86);
  }
  // Ruda szmaragdu i blok szmaragdu
  ore(T.emerald_ore, [42, 214, 106], R(90));
  storageBlock(T.emerald_block, [56, 216, 112], R(91));
  // Dzwon: brązowy dzwon z sercem i złotym pasem
  {
    const r = R(92);
    noiseFill(T.bell, [176, 148, 74], 0.12, r);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const edge = Math.abs(x - 7.5) / 7.5;
        const inside = edge < 0.9 - y * 0.02;
        if (inside) {
          const c = shade([198, 166, 84], 0.86 + r() * 0.28);
          setPx(T.bell, x, y, c[0], c[1], c[2]);
        } else if (edge > 0.95) setPx(T.bell, x, y, 96, 78, 38);
      }
    for (let x = 3; x < 13; x++) { setPx(T.bell, x, 1, 236, 216, 140); setPx(T.bell, x, 14, 120, 96, 44); }
    for (let y = 4; y < 12; y++) setPx(T.bell, 8, y, 130, 106, 48);
    setPx(T.bell, 7, 12, 60, 48, 24); setPx(T.bell, 8, 12, 60, 48, 24);
  }

  // ------------------------------------------------------------------- 1.7 Nether & Redstone
  ore(T.redstone_ore, [200, 30, 30], R(93));
  storageBlock(T.redstone_block, [180, 20, 20], R(94));
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.redstone_torch, x, y, 0, 0, 0, 0);
    for (let y = 7; y < 15; y++) { setPx(T.redstone_torch, 7, y, 92, 64, 36); setPx(T.redstone_torch, 8, y, 70, 48, 26); }
    for (const [x, y, c] of [[6, 3, [255, 40, 40]], [7, 2, [255, 120, 120]], [7, 3, [255, 60, 60]], [8, 3, [255, 80, 80]], [7, 4, [200, 20, 20]]] as [number, number, RGB][]) setPx(T.redstone_torch, x, y, c[0], c[1], c[2]);
  }
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.redstone_torch_off, x, y, 0, 0, 0, 0);
    for (let y = 7; y < 15; y++) { setPx(T.redstone_torch_off, 7, y, 92, 64, 36); setPx(T.redstone_torch_off, 8, y, 70, 48, 26); }
    setPx(T.redstone_torch_off, 7, 3, 80, 20, 20); setPx(T.redstone_torch_off, 7, 2, 60, 15, 15);
  }
  {
    const r = R(97);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = shade([120, 100, 80], 0.9 + r() * 0.2); setPx(T.redstone_lamp, x, y, c[0], c[1], c[2]); }
    for (let x = 2; x < 14; x++) { setPx(T.redstone_lamp, x, 2, 90, 70, 50); setPx(T.redstone_lamp, x, 13, 90, 70, 50); }
  }
  {
    const r = R(98);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const glow = 0.8 + r() * 0.4; setPx(T.redstone_lamp_on, x, y, 255 * glow, 180 * glow, 80 * glow); }
  }
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.lever, x, y, 0, 0, 0, 0);
    for (let x = 4; x < 12; x++) for (let y = 12; y < 16; y++) setPx(T.lever, x, y, 120, 120, 120);
    setPx(T.lever, 7, 8, 90, 90, 90); setPx(T.lever, 7, 7, 60, 60, 60); setPx(T.lever, 7, 6, 80, 80, 80);
  }
  {
    const r = R(100);
    noiseFill(T.piston_side, [160, 160, 150], 0.1, r);
    for (let x = 0; x < 16; x++) { setPx(T.piston_side, x, 0, 80, 80, 80); setPx(T.piston_side, x, 15, 80, 80, 80); }
  }
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.piston_top, x, y, 180, 180, 170);
    for (let x = 3; x < 13; x++) for (let y = 3; y < 13; y++) setPx(T.piston_top, x, y, 200, 200, 190);
    for (let x = 5; x < 11; x++) { setPx(T.piston_top, x, 5, 100, 100, 100); setPx(T.piston_top, x, 10, 100, 100, 100); }
  }
  {
    const r = R(102);
    noiseFill(T.piston_bottom, [100, 80, 60], 0.15, r);
  }
  {
    copyTile(T.piston_side, T.sticky_piston_side);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) setPx(T.sticky_piston_side, x, y, 60, 180, 60);
  }
  {
    const r = R(104);
    // Authentic translucent slime outer jelly + brighter dense inner cube core
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const inner = x >= 3 && x <= 12 && y >= 3 && y <= 12;
      const spec = (x === 4 || x === 5) && (y === 4 || y === 5);
      const base: RGB = spec ? [178, 245, 148] : inner ? [118, 206, 92] : [132, 224, 108];
      const c = shade(base, 0.92 + r() * 0.16);
      setPx(T.slime, x, y, c[0], c[1], c[2], inner ? 236 : 168);
    }
  }
  {
    const r = R(105);
    // Observer top/back: dark stone frame + directional arrow + red output dot
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const border = x < 2 || x > 13 || y < 2 || y > 13;
      const base: RGB = border ? [72, 72, 76] : [108, 108, 114];
      const c = shade(base, 0.9 + r() * 0.2);
      setPx(T.observer_top, x, y, c[0], c[1], c[2]);
      setPx(T.observer_on, x, y, c[0], c[1], c[2]);
    }
    // Arrow pointing toward rear redstone output
    for (let y = 3; y <= 11; y++) {
      const span = y <= 7 ? (y - 3) : 1;
      for (let x = 7 - span; x <= 8 + span; x++) {
        setPx(T.observer_top, x, y, 56, 56, 60);
        setPx(T.observer_on, x, y, 64, 52, 54);
      }
    }
    for (let y = 11; y <= 13; y++) for (let x = 6; x <= 9; x++) {
      setPx(T.observer_top, x, y, 138, 28, 28);
      setPx(T.observer_on, x, y, 255, 58, 42);
    }
    setPx(T.observer_on, 7, 12, 255, 190, 140); setPx(T.observer_on, 8, 12, 255, 190, 140);
  }
  {
    const r = R(106);
    // Observer front/side: iconic stone face with brow & eyes
    rockTile(T.observer_side, [96, 96, 102], r, 0.14, 0.2);
    for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) {
      if (y === 2 || y === 13 || x === 2 || x === 13) px(T.observer_side, x, y, [56, 56, 60]);
    }
    // Brow & eyes
    for (let x = 3; x <= 12; x++) px(T.observer_side, x, 4, [44, 44, 48]);
    for (const ex of [4, 5, 10, 11]) { px(T.observer_side, ex, 6, [26, 26, 30]); px(T.observer_side, ex, 7, [220, 224, 232]); }
    // Scowling mouth
    for (let x = 5; x <= 10; x++) { px(T.observer_side, x, 10, [30, 30, 34]); px(T.observer_side, x, 11, [48, 48, 52]); }
  }
  {
    const r = R(107);
    rockTile(T.observer_bottom, [68, 68, 72], r, 0.14, 0.25);
  }
  {
    copyTile(T.cobble, T.dispenser_side);
    copyTile(T.cobble, T.dispenser_front);
    // Iconic Java Dispenser cobblestone face with dark round aperture + slit mouth
    for (let y = 4; y <= 8; y++) for (let x = 5; x <= 10; x++) {
      const edge = (x === 5 || x === 10) && (y === 4 || y === 8);
      if (!edge) px(T.dispenser_front, x, y, (x >= 6 && x <= 9 && y >= 5 && y <= 7) ? [18, 18, 22] : [64, 64, 68]);
    }
    for (let x = 5; x <= 10; x++) {
      px(T.dispenser_front, x, 11, [26, 26, 30]);
      px(T.dispenser_front, x, 12, [68, 68, 72]);
    }
  }
  {
    const r = R(110);
    // Authentic warm wood-framed Note Block with acoustic grill holes
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const border = x === 0 || x === 15 || y === 0 || y === 15;
      const trim = x === 1 || x === 14 || y === 1 || y === 14;
      const grain = Math.sin(x * 0.65 + (y >> 2) * 1.4) * 0.08;
      const base: RGB = border ? [68, 42, 26] : trim ? [116, 74, 48] : [136, 86, 56];
      px(T.note_block, x, y, base, 0.92 + grain + r() * 0.1);
    }
    for (const [cx, cy] of [[5, 5], [10, 5], [5, 10], [10, 10], [7, 7], [8, 7], [7, 8], [8, 8]] as [number, number][]) {
      px(T.note_block, cx, cy, [46, 28, 18]);
    }
  }
  {
    const r = R(111);
    rockTile(T.netherrack, [116, 34, 34], r, 0.3, 1.1);
    for (let i = 0; i < 10; i++) pebble(T.netherrack, r() * 16, r() * 16, 1.1 + r(), [86, 20, 22], r);
  }
  {
    const r = R(112);
    rockTile(T.soul_sand, [82, 64, 54], r, 0.2, 0.6);
    // „dusze”: ciemne oczodoły w rozmytych twarzach
    for (let i = 0; i < 3; i++) {
      const cx = 3 + Math.floor(r() * 10), cy = 3 + Math.floor(r() * 10);
      for (const [dx, dy] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [1, 3]] as [number, number][]) {
        px(T.soul_sand, (cx + dx) % 16, (cy + dy) % 16, [54, 42, 34]);
      }
    }
  }
  {
    const r = R(113);
    bricksPattern(T.nether_bricks, [60, 20, 30], [40, 15, 20], 8, 4, r);
  }
  ore(T.quartz_ore, [230, 220, 210], R(114));
  storageBlock(T.quartz_block, [240, 230, 220], R(115));
  {
    const r = R(116);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = shade([240, 230, 220], 0.9 + r() * 0.2); setPx(T.quartz_pillar, x, y, c[0], c[1], c[2]); }
    for (let x = 5; x < 11; x++) { setPx(T.quartz_pillar, x, 0, 200, 190, 180); setPx(T.quartz_pillar, x, 15, 200, 190, 180); }
  }
  {
    copyTile(T.quartz_block, T.quartz_chiseled);
    for (let x = 4; x < 12; x++) { setPx(T.quartz_chiseled, x, 4, 200, 190, 180); setPx(T.quartz_chiseled, x, 11, 200, 190, 180); }
  }
  {
    // Magma: ciemna skorupa z pajęczyną rozżarzonych szczelin.
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const n = fbm(x, y, 401, 3, 1.5);
        const crack = Math.abs(Math.sin((x * 0.9 + y * 1.7) + n * 6)) < 0.16;
        const base: RGB = crack ? [255, 138, 34] : mixRGB([92, 30, 16], [52, 18, 12], n);
        px(T.magma, x, y, base, crack ? 1 : 0.94 + n * 0.12);
      }
  }
  {
    const r = R(119);
    rockTile(T.end_stone, [226, 228, 178], r, 0.1, 0.2);
  }
  {
    const r = R(120);
    bricksPattern(T.end_bricks, [230, 230, 180], [200, 200, 150], 8, 4, r);
  }
  {
    const r = R(121);
    rockTile(T.purpur_block, [168, 118, 168], r, 0.12, 0.25);
  }
  {
    const r = R(122);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = shade([170, 120, 170], 0.9 + r() * 0.2); setPx(T.purpur_pillar, x, y, c[0], c[1], c[2]); }
    for (let x = 5; x < 11; x++) { setPx(T.purpur_pillar, x, 0, 140, 90, 140); setPx(T.purpur_pillar, x, 15, 140, 90, 140); }
  }
  {
    const r = R(123);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = shade([80, 0, 180], 0.8 + r() * 0.4 + Math.sin(x * 0.8) * 0.2); setPx(T.nether_portal, x, y, c[0], c[1], c[2], 180); }
  }
  {
    const r = R(124);
    noiseFill(T.oak_stairs, [164, 132, 80], 0.1, r);
  }
  // Concrete – flat colors with slight noise
  concrete(T.concrete_white, [222, 222, 224], R(126));
  concrete(T.concrete_red, [176, 44, 44], R(127));
  concrete(T.concrete_blue, [44, 82, 178], R(128));
  concrete(T.concrete_green, [62, 138, 62], R(129));
  concrete(T.concrete_yellow, [222, 202, 48], R(130));
  concrete(T.concrete_black, [26, 26, 30], R(131));
  {
    const r = R(132);
    rockTile(T.terracotta, [178, 100, 72], r, 0.1, 0.18);
  }
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.rail, x, y, 0, 0, 0, 0);
    for (let x = 0; x < 16; x++) { setPx(T.rail, x, 7, 100, 100, 100); setPx(T.rail, x, 8, 80, 80, 80); }
    for (let y = 0; y < 16; y++) { setPx(T.rail, 7, y, 100, 100, 100); setPx(T.rail, 8, y, 80, 80, 80); }
  }
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.powered_rail, x, y, 0, 0, 0, 0);
    for (let x = 0; x < 16; x++) { setPx(T.powered_rail, x, 7, 200, 180, 50); setPx(T.powered_rail, x, 8, 180, 160, 40); }
    for (let y = 0; y < 16; y++) { setPx(T.powered_rail, 7, y, 200, 180, 50); setPx(T.powered_rail, 8, y, 180, 160, 40); }
  }
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.detector_rail, x, y, 0, 0, 0, 0);
    for (let x = 0; x < 16; x++) { setPx(T.detector_rail, x, 7, 180, 50, 50); setPx(T.detector_rail, x, 8, 160, 40, 40); }
  }
  {
    const r = R(136);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = shade([120, 120, 120], 0.9 + r() * 0.2); setPx(T.anvil, x, y, c[0], c[1], c[2]); }
    for (let x = 2; x < 14; x++) { setPx(T.anvil, x, 0, 80, 80, 80); setPx(T.anvil, x, 15, 80, 80, 80); }
  }
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.brewing_top, x, y, 0, 0, 0, 0);
    for (let x = 5; x < 11; x++) for (let y = 5; y < 11; y++) setPx(T.brewing_top, x, y, 60, 60, 70);
    setPx(T.brewing_top, 7, 7, 200, 200, 220); setPx(T.brewing_top, 8, 7, 200, 200, 220);
  }
  {
    const r = R(138);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = shade([80, 60, 50], 0.9 + r() * 0.2); setPx(T.brewing_side, x, y, c[0], c[1], c[2]); }
  }
  {
    const r = R(139);
    noiseFill(T.shroomlight, [220, 120, 80], 0.2, r);
    for (let i = 0; i < 10; i++) setPx(T.shroomlight, Math.floor(r() * 16), Math.floor(r() * 16), 255, 200, 150);
  }
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.basalt_top, x, y, 80, 80, 85);
  }
  {
    const r = R(141);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = shade([70, 70, 75], 0.9 + r() * 0.2); setPx(T.basalt_side, x, y, c[0], c[1], c[2]); }
  }
  {
    const r = R(142);
    noiseFill(T.blackstone, [40, 40, 45], 0.15, r);
  }
  {
    const r = R(143);
    noiseFill(T.soul_soil, [70, 55, 45], 0.15, r);
  }
  {
    const r = R(144);
    noiseFill(T.crying_obsidian, [40, 10, 80], 0.3, r);
    for (let i = 0; i < 20; i++) setPx(T.crying_obsidian, Math.floor(r() * 16), Math.floor(r() * 16), 120, 30, 200);
  }
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.target_top, x, y, 240, 240, 240);
    for (let x = 4; x < 12; x++) for (let y = 4; y < 12; y++) setPx(T.target_top, x, y, 200, 40, 40);
    for (let x = 6; x < 10; x++) for (let y = 6; y < 10; y++) setPx(T.target_top, x, y, 240, 240, 240);
    for (let x = 7; x < 9; x++) for (let y = 7; y < 9; y++) setPx(T.target_top, x, y, 200, 40, 40);
  }
  {
    const r = R(146);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = shade([240, 240, 240], 0.9 + r() * 0.1); setPx(T.target_side, x, y, c[0], c[1], c[2]); }
    setPx(T.target_side, 7, 7, 200, 40, 40); setPx(T.target_side, 8, 7, 200, 40, 40); setPx(T.target_side, 7, 8, 200, 40, 40); setPx(T.target_side, 8, 8, 200, 40, 40);
  }
  {
    const r = R(147);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = shade([240, 180, 60], 0.9 + r() * 0.2); setPx(T.honey_block, x, y, c[0], c[1], c[2], 200); }
  }
  {
    const r = R(148);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = shade([240, 200, 80], 0.85 + r() * 0.3); setPx(T.honeycomb_block, x, y, c[0], c[1], c[2]); }
    for (let y = 0; y < 16; y += 4) for (let x = 0; x < 16; x++) setPx(T.honeycomb_block, x, y, 200, 160, 50);
  }

  // 2.8.2: NIE zrzucamy tu obrazu do canvasu! Kafelki błota, akacji, liści
  // tropikalnych i lilii wodnej powstają dopiero poniżej, a `densifyTiles`
  // i `polishTiles` poprawiają obraz w `img`. Wcześniejszy `putImageData`
  // zostawiał w atlasie puste (w pełni przezroczyste) liście akacji i dżungli
  // oraz gubił całe wygładzanie krawędzi – stąd „czarne drzewa z
  // przezroczystymi liśćmi”. Zrzut obrazu jest teraz na samym końcu malowania.

  // 3.0 biome atlas additions: textured wet mud, striped acacia bark,
  // layered tropical foliage and a readable water-lily silhouette.
  {
    const r = R(149);
    noiseFill(T.mud, [104, 75, 48], 0.24, r);
    for (let i = 0; i < 18; i++) {
      const x = Math.floor(r() * 16), y = Math.floor(r() * 16);
      setPx(T.mud, x, y, 75 + r() * 24, 57 + r() * 18, 38 + r() * 12);
    }
  }
  {
    const r = R(150);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const stripe = x % 5 === 0 || x % 5 === 1;
      const c = shade(stripe ? [94, 72, 48] : [164, 116, 69], 0.88 + r() * 0.22);
      setPx(T.acacia_side, x, y, c[0], c[1], c[2]);
    }
    logTop(T.acacia_top, [194, 151, 99], [160, 116, 67], [94, 72, 48], R(151));
  }
  leaves(T.jungle_leaves, [42, 112, 44], R(152));
  // 2.8.2: oliwkowa, jaśniejsza korona akacji – sawanna od razu inaczej wygląda.
  leaves(T.acacia_leaves, [126, 146, 66], R(154));
  {
    const r = R(153);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 7.5;
      const edge = dx * dx + dy * dy > 55;
      const vein = Math.abs(dx) < 1.2 || Math.abs(dy) < 1.2;
      const c = edge ? [35, 91, 42] : vein ? [178, 196, 75] : [69 + r() * 20, 148 + r() * 28, 59];
      setPx(T.lily_pad, x, y, c[0], c[1], c[2], edge ? 0 : 255);
    }
  }

  // --------------------------------------------------------------- 4.46: 16×32 Expanded Atlas (tiles 256–310)
  const paintPlanks = (tile: number, base: RGB, seam: RGB, seed: number) => {
    const r = R(seed);
    for (let y = 0; y < 16; y++) {
      const plankRow = Math.floor(y / 4);
      const isHorizSeam = y % 4 === 0;
      const jointX = (plankRow * 7 + 3) % 16;
      const rowTint = 0.94 + ((plankRow * 37) % 11) * 0.012;
      for (let x = 0; x < 16; x++) {
        const isVertSeam = x === jointX;
        if (isHorizSeam || isVertSeam) {
          px(tile, x, y, seam, 0.92 + r() * 0.12);
        } else {
          const grain = fbm(x * 0.6, y * 1.8, seed + plankRow * 13, 2);
          const hi = y % 4 === 1 ? 1.05 : y % 4 === 3 ? 0.95 : 1;
          px(tile, x, y, base, rowTint * hi * (0.9 + grain * 0.2));
        }
      }
    }
  };
  const paintBark = (tile: number, dark: RGB, mid: RGB, hi: RGB, seed: number) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = fbm(x * 1.4, y * 0.35, seed, 3);
      const ridge = (x + Math.floor(n * 3)) % 4 === 0;
      px(tile, x, y, ridge ? dark : n > 0.62 ? hi : mid, 0.88 + n * 0.24);
    }
  };
  const paintPolished = (tile: number, base: RGB, speckA: RGB, speckB: RGB, seed: number) => {
    const r = R(seed);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const border = x === 0 || y === 0 || x === 15 || y === 15;
      const n = fbm(x, y, seed, 3);
      const c = r() < 0.14 ? speckA : r() < 0.24 ? speckB : base;
      const edgeF = x === 0 || y === 0 ? 1.12 : x === 15 || y === 15 ? 0.82 : 1;
      px(tile, x, y, c, (border ? edgeF : 0.92 + n * 0.16));
    }
  };
  const paintStainedGlass = (tile: number, rgb: RGB) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const rim = x === 0 || y === 0 || x === 15 || y === 15;
      const glint = (x === 2 && y === 2) || (x === 3 && y === 2) || (x === 2 && y === 3) || (x === 12 && y === 12);
      if (rim) px(tile, x, y, shade(rgb, 0.84), 1, 210);
      else if (glint) px(tile, x, y, mixRGB(rgb, [255, 255, 255], 0.55), 1, 165);
      else px(tile, x, y, rgb, 1, 108);
    }
  };

  // Wood families
  paintBark(T.spruce_side, [42, 28, 16], [66, 44, 24], [84, 58, 34], 201);
  logTop(T.spruce_top, [126, 94, 58], [94, 68, 40], [56, 36, 18], R(202));
  paintPlanks(T.spruce_planks, [118, 86, 52], [74, 52, 30], 203);
  paintPlanks(T.birch_planks, [202, 186, 134], [148, 134, 92], 204);
  paintBark(T.dark_oak_side, [36, 26, 18], [58, 42, 28], [74, 56, 38], 205);
  logTop(T.dark_oak_top, [82, 58, 36], [62, 42, 26], [42, 30, 20], R(206));
  paintPlanks(T.dark_oak_planks, [72, 48, 28], [44, 28, 16], 207);
  paintBark(T.cherry_side, [44, 26, 36], [68, 42, 54], [92, 58, 72], 208);
  logTop(T.cherry_top, [224, 174, 176], [194, 136, 140], [64, 38, 50], R(209));
  paintPlanks(T.cherry_planks, [226, 178, 174], [176, 126, 124], 210);
  {
    const r = R(211);
    leaves(T.cherry_leaves, [238, 168, 198], r);
    for (let i = 0; i < 18; i++) px(T.cherry_leaves, Math.floor(r() * 16), Math.floor(r() * 16), [252, 212, 228], 1, 255);
  }
  paintPlanks(T.bamboo_planks, [212, 188, 92], [154, 132, 54], 212);
  paintPlanks(T.crimson_planks, [122, 52, 80], [78, 30, 50], 213);
  paintPlanks(T.warped_planks, [46, 126, 120], [26, 80, 76], 214);

  // Deepslate & Stones
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = fbm(x * 0.5, y * 1.4, 215, 3);
      const band = (y + Math.floor(n * 2)) % 4 === 0 ? 0.84 : 1.04;
      px(T.deepslate_side, x, y, [78, 80, 88], band * (0.86 + n * 0.28));
      const nt = fbm(x, y, 216, 3);
      px(T.deepslate_top, x, y, [82, 84, 92], 0.86 + nt * 0.26);
    }
    voronoi(T.cobbled_deepslate, R(217), 11, (c, e) => e ? [46, 48, 54] : shade([80, 82, 90], 0.82 + (c % 5) * 0.08));
    bricksPattern(T.deepslate_bricks, [74, 76, 84], [46, 48, 54], 8, 4, R(218));
    bricksPattern(T.deepslate_tiles, [62, 64, 70], [38, 40, 44], 4, 4, R(219));
  }
  // 4.52.5: Jaskinie i klify (1.17–1.18) – rudy w kamieniu i łupku, kamienie
  // jaskiniowe, mech/azalia, pnącza i ametyst.
  {
    // Ruda miedzi na kamieniu + rodzina rud w łupku (baza = deepslate_top).
    ore(T.copper_ore, [216, 127, 51], R(300));
    ore(T.deepslate_copper_ore, [216, 127, 51], R(301), T.deepslate_top);
    ore(T.deepslate_coal_ore, [40, 40, 44], R(302), T.deepslate_top);
    ore(T.deepslate_iron_ore, [206, 168, 142], R(303), T.deepslate_top);
    ore(T.deepslate_gold_ore, [250, 220, 74], R(304), T.deepslate_top);
    ore(T.deepslate_diamond_ore, [98, 226, 236], R(305), T.deepslate_top);
    ore(T.deepslate_lapis_ore, [36, 66, 190], R(306), T.deepslate_top);
    ore(T.deepslate_redstone_ore, [200, 30, 30], R(307), T.deepslate_top);
    ore(T.deepslate_emerald_ore, [42, 214, 106], R(308), T.deepslate_top);
    // Polerowany łupek i rzeźbiony (pierścień wokół środka).
    paintPolished(T.polished_deepslate, [88, 90, 98], [70, 72, 80], [106, 108, 116], 309);
    {
      copyTile(T.polished_deepslate, T.chiseled_deepslate);
      const r = R(310);
      for (let i = 2; i < 14; i++) {
        px(T.chiseled_deepslate, i, 2, [52, 54, 62], 0.9 + r() * 0.2);
        px(T.chiseled_deepslate, i, 13, [52, 54, 62], 0.9 + r() * 0.2);
        px(T.chiseled_deepslate, 2, i, [52, 54, 62], 0.9 + r() * 0.2);
        px(T.chiseled_deepslate, 13, i, [52, 54, 62], 0.9 + r() * 0.2);
      }
    }
    // Naciek (stalagmit) i gładki bazalt.
    rockTile(T.dripstone_block, [132, 108, 84], R(311), 0.16, 0.3);
    rockTile(T.pointed_dripstone, [126, 102, 80], R(312), 0.2, 0.35);
    rockTile(T.smooth_basalt, [74, 74, 80], R(313), 0.08, 0.12);
    // Mech: miękki zielony kobierzec + ciemniejsze kępki.
    mottle(T.moss_carpet, [96, 134, 54], 0.16, 314);
    { const r = R(315); for (let i = 0; i < 26; i++) px(T.moss_carpet, Math.floor(r() * 16), Math.floor(r() * 16), [78, 116, 44], 0.9 + r() * 0.2); }
    // Azalia / liście azalii / kwitnąca azalia.
    leaves(T.azalea, [74, 112, 44], R(316));
    leaves(T.azalea_leaves, [76, 124, 46], R(317));
    {
      leaves(T.flowering_azalea, [74, 112, 44], R(318));
      const r = R(319);
      for (let i = 0; i < 14; i++) px(T.flowering_azalea, Math.floor(r() * 16), Math.floor(r() * 16), [238, 130, 180], 1);
      for (let i = 0; i < 8; i++) px(T.flowering_azalea, Math.floor(r() * 16), Math.floor(r() * 16), [250, 190, 214], 1);
    }
    // Świetlisty porost: szaronzielone płaty z jaśniejszymi żyłkami.
    mottle(T.glow_lichen, [128, 148, 136], 0.22, 320);
    { const r = R(321); for (let i = 0; i < 20; i++) px(T.glow_lichen, Math.floor(r() * 16), Math.floor(r() * 16), [168, 188, 172], 0.9 + r() * 0.25); }
    // pnącza jaskiniowe: wiszący pęd, wariant z owocami ma żółte jagody.
    {
      const drawVine = (tile: number, seed: number) => {
        const r = R(seed);
        for (let y = 0; y < 16; y++) {
          const sway = Math.round(Math.sin(y * 0.55 + seed) * 1.6);
          const x = 7 + sway;
          px(tile, x, y, [72, 108, 46], 0.9 + r() * 0.2);
          px(tile, x + 1, y, [92, 132, 60], 0.85 + r() * 0.2);
          if (y % 4 === 2) px(tile, x - 1, y, [86, 124, 56], 1);
        }
      };
      drawVine(T.cave_vine, 322);
      drawVine(T.cave_vine_berries, 323);
      const r = R(324);
      for (const [bx, by] of [[6, 4], [9, 7], [7, 11], [10, 13]] as const) {
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++)
          px(T.cave_vine_berries, bx + dx, by + dy, [226, 232, 96], 0.95 + r() * 0.15);
      }
    }
    // Przyciemnione szkło: ciemna tafla w jasnej ramce (blokuje światło przez
    // `opaque: true`, a warstwa1 rysuje teksturę z alfą).
    {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const frame = x === 0 || y === 0 || x === 15 || y === 15;
        px(T.tinted_glass, x, y, frame ? [128, 132, 142] : [44, 48, 58], frame ? 1 : 0.98, frame ? 235 : 175);
      }
    }
    // Piorunochwyt: miedziany pręt na przezroczystym tle.
    {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        if (x < 6 || x > 9) { px(T.lightning_rod, x, y, [0, 0, 0], 1, 0); continue; }
        const f = x === 6 ? 0.82 : x === 7 ? 1.1 : x === 8 ? 1.0 : 0.78;
        px(T.lightning_rod, x, y, [216, 127, 51], f * (0.94 + hash2(x, y, 325) * 0.1));
      }
    }
    // Ametyst: kwitnący blok i jaśniejsze skupisko kryształów.
    mottle(T.budding_amethyst, [138, 100, 198], 0.2, 326);
    { const r = R(327); for (let i = 0; i < 12; i++) px(T.budding_amethyst, Math.floor(r() * 16), Math.floor(r() * 16), [176, 140, 230], 1); }
    mottle(T.amethyst_cluster, [176, 138, 228], 0.24, 328);
    { const r = R(329); for (let i = 0; i < 10; i++) px(T.amethyst_cluster, Math.floor(r() * 16), Math.floor(r() * 16), [222, 200, 246], 1); for (let i = 0; i < 6; i++) px(T.amethyst_cluster, Math.floor(r() * 16), Math.floor(r() * 16), [128, 92, 186], 1); }
    // Blok surowej miedzi.
    storageBlock(T.raw_copper_block, [196, 118, 78], R(330));
  }
  // 4.52.6: Deep Dark (1.19) – ciemny granat skulku z cyjanowymi żyłami.
  {
    const sculkBase: RGB = [22, 28, 46];
    mottle(T.sculk, sculkBase, 0.3, 340);
    { const r = R(341); for (let i = 0; i < 30; i++) px(T.sculk, Math.floor(r() * 16), Math.floor(r() * 16), [44, 130, 150], 0.85 + r() * 0.3); }
    // Żyła: rzadkie cyjanowe naczynia na przezroczystym tle (warstwa jak dywan).
    {
      const r = R(342);
      for (let i = 0; i < 5; i++) {
        let x = Math.floor(r() * 16), y = Math.floor(r() * 16);
        for (let s = 0; s < 10; s++) {
          px(T.sculk_vein, x, y, [40, 120, 142], 0.9 + r() * 0.25);
          x = Math.max(0, Math.min(15, x + Math.floor(r() * 3) - 1));
          y = Math.max(0, Math.min(15, y + Math.floor(r() * 3) - 1));
        }
      }
    }
    // Katalizator: skulk z zielonymi iskrami dusz na wierzchu.
    mottle(T.sculk_catalyst, sculkBase, 0.26, 343);
    { const r = R(344); for (let i = 0; i < 16; i++) px(T.sculk_catalyst, Math.floor(r() * 16), Math.floor(r() * 16), [64, 200, 130], 0.9 + r() * 0.25); for (let i = 0; i < 10; i++) px(T.sculk_catalyst, Math.floor(r() * 16), Math.floor(r() * 16), [46, 140, 160], 1); }
    // Krzykacz: otwarta „paszcza" – jasny pierścień w ciemnym bloku.
    mottle(T.sculk_shrieker, sculkBase, 0.24, 345);
    {
      const r = R(346);
      for (let y = 4; y <= 11; y++) for (let x = 4; x <= 11; x++) {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (d > 2.6 && d <= 3.8) px(T.sculk_shrieker, x, y, [188, 236, 244], 0.9 + r() * 0.2);
        else if (d <= 2.6) px(T.sculk_shrieker, x, y, [10, 14, 26], 1);
      }
    }
    // Czujnik: cyjanowe czułki; wersja skalibrowana ma ametystowe akcenty.
    mottle(T.sculk_sensor, sculkBase, 0.26, 347);
    { const r = R(348); for (let i = 0; i < 18; i++) px(T.sculk_sensor, Math.floor(r() * 16), Math.floor(r() * 16), [70, 190, 210], 0.9 + r() * 0.25); for (let i = 0; i < 6; i++) px(T.sculk_sensor, Math.floor(r() * 16), Math.floor(r() * 16), [232, 240, 250], 1); }
    copyTile(T.sculk_sensor, T.calibrated_sculk_sensor);
    { const r = R(349); for (let i = 0; i < 14; i++) px(T.calibrated_sculk_sensor, Math.floor(r() * 16), Math.floor(r() * 16), [176, 138, 228], 0.9 + r() * 0.2); }
  }
  // 4.52.7: Ślady i opowieści (1.20) – podejrzany piasek/żwir, sadzonka
  // wiśni i ozdobny garnek.
  copyTile(T.sand, T.suspicious_sand);
  { const r = R(350); for (let i = 0; i < 26; i++) px(T.suspicious_sand, Math.floor(r() * 16), Math.floor(r() * 16), [150, 132, 96], 0.85 + r() * 0.3); }
  copyTile(T.gravel, T.suspicious_gravel);
  { const r = R(351); for (let i = 0; i < 26; i++) px(T.suspicious_gravel, Math.floor(r() * 16), Math.floor(r() * 16), [86, 82, 78], 0.9 + r() * 0.3); }
  {
    // Sadzonka wiśni: brązowy pęd i różowa koronka.
    for (let y = 9; y <= 14; y++) px(T.cherry_sapling, 7, y, [122, 84, 54]);
    px(T.cherry_sapling, 6, 11, [122, 84, 54]); px(T.cherry_sapling, 8, 12, [122, 84, 54]);
    const r = R(352);
    for (let y = 3; y <= 9; y++) for (let x = 4; x <= 10; x++) {
      const d = Math.hypot(x - 7.5, y - 6);
      if (d <= 3.4 && r() < 0.85) px(T.cherry_sapling, x, y, r() < 0.3 ? [244, 178, 196] : [232, 148, 172]);
    }
  }
  {
    // Ozdobny garnek: terakota z pasem wzorów; wieko z otworem.
    mottle(T.decorated_pot, [178, 122, 88], 0.14, 353);
    for (let x = 0; x < 16; x++) { px(T.decorated_pot, x, 3, [146, 98, 70]); px(T.decorated_pot, x, 12, [146, 98, 70]); }
    for (let x = 2; x < 15; x += 4) { px(T.decorated_pot, x, 7, [214, 176, 138]); px(T.decorated_pot, x + 1, 8, [214, 176, 138]); px(T.decorated_pot, x, 9, [214, 176, 138]); }
    mottle(T.decorated_pot_top, [188, 132, 96], 0.12, 355);
    for (let y = 4; y <= 11; y++) for (let x = 4; x <= 11; x++) px(T.decorated_pot_top, x, y, [92, 64, 48]);
    for (let x = 0; x < 16; x++) { px(T.decorated_pot_top, x, 1, [146, 98, 70]); px(T.decorated_pot_top, x, 14, [146, 98, 70]); }
  }
  paintPolished(T.polished_andesite, [138, 140, 142], [116, 118, 120], [164, 166, 168], 220);
  paintPolished(T.polished_diorite, [206, 206, 210], [156, 156, 162], [234, 234, 238], 221);
  paintPolished(T.polished_granite, [160, 108, 92], [126, 82, 68], [190, 140, 124], 222);
  bricksPattern(T.polished_blackstone_bricks, [54, 50, 62], [30, 28, 36], 8, 4, R(223));
  bricksPattern(T.mud_bricks, [146, 116, 88], [104, 82, 62], 8, 4, R(224));

  // Prismarine & Sea Lantern
  {
    voronoi(T.prismarine, R(225), 9, (c, e) => e ? [72, 134, 128] : shade([104, 166, 156], 0.84 + (c % 4) * 0.1));
    bricksPattern(T.prismarine_bricks, [104, 174, 162], [68, 126, 118], 8, 4, R(226));
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5);
      const d = Math.max(dx, dy);
      const c: RGB = d > 6.4 ? [116, 168, 164] : d > 4.6 ? [168, 218, 212] : d > 2.4 ? [216, 244, 240] : [242, 254, 252];
      px(T.sea_lantern, x, y, c, 0.96 + fbm(x, y, 227, 2) * 0.08);
    }
  }

  // Copper oxidation stages
  const paintCopper = (tile: number, base: RGB, seam: RGB, accent: RGB, seed: number) => {
    const r = R(seed);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const isSeam = x === 0 || y === 0 || x === 8 || y === 8;
      const isRivet = (x === 2 || x === 6 || x === 10 || x === 14) && (y === 2 || y === 6 || y === 10 || y === 14);
      const n = fbm(x, y, seed, 3);
      if (isSeam) px(tile, x, y, seam, 0.92 + r() * 0.12);
      else if (isRivet) px(tile, x, y, accent, 1.05);
      else px(tile, x, y, mixRGB(base, accent, n * 0.35), 0.92 + n * 0.16);
    }
  };
  paintCopper(T.cut_copper, [196, 112, 82], [136, 72, 50], [224, 146, 110], 228);
  paintCopper(T.exposed_copper, [162, 126, 102], [108, 86, 72], [116, 158, 134], 229);
  paintCopper(T.oxidized_copper, [82, 166, 138], [52, 112, 96], [112, 198, 168], 230);
  storageBlock(T.copper_block, [198, 112, 80], R(249));

  // Chiseled, Cracked & Smooth Stone
  {
    mottle(T.chiseled_stone_bricks, [126, 126, 128], 0.08, 231);
    for (let i = 0; i < 16; i++) {
      for (const ring of [0, 3, 6]) {
        const hi = 15 - ring;
        if (i >= ring && i <= hi) {
          px(T.chiseled_stone_bricks, i, ring, [82, 82, 86]);
          px(T.chiseled_stone_bricks, i, hi, [154, 154, 158]);
          px(T.chiseled_stone_bricks, ring, i, [82, 82, 86]);
          px(T.chiseled_stone_bricks, hi, i, [154, 154, 158]);
        }
      }
    }
    bricksPattern(T.cracked_stone_bricks, [124, 124, 126], [84, 84, 88], 8, 4, R(232));
    for (const [cx, cy] of [[3, 2], [4, 3], [5, 3], [5, 4], [11, 6], [10, 7], [9, 8], [10, 9], [4, 11], [5, 12], [6, 13], [12, 13], [13, 14]]) {
      px(T.cracked_stone_bricks, cx, cy, [56, 56, 60]);
    }
    mottle(T.smooth_stone, [160, 160, 162], 0.05, 233);
    bevel(T.smooth_stone, 0.14);
  }

  // Remaining 9 concrete colors
  concrete(T.concrete_orange, [224, 98, 14], R(234));
  concrete(T.concrete_magenta, [172, 48, 162], R(235));
  concrete(T.concrete_light_blue, [52, 146, 206], R(236));
  concrete(T.concrete_lime, [98, 174, 28], R(237));
  concrete(T.concrete_pink, [218, 110, 148], R(238));
  concrete(T.concrete_gray, [60, 64, 68], R(239));
  concrete(T.concrete_cyan, [22, 126, 138], R(240));
  concrete(T.concrete_purple, [104, 36, 158], R(241));
  concrete(T.concrete_brown, [102, 64, 36], R(242));

  // Stained glass (translucent layer 2)
  paintStainedGlass(T.stained_glass_white, [242, 244, 248]);
  paintStainedGlass(T.stained_glass_blue, [56, 98, 214]);
  paintStainedGlass(T.stained_glass_red, [202, 52, 52]);
  paintStainedGlass(T.stained_glass_yellow, [238, 212, 56]);
  paintStainedGlass(T.stained_glass_lime, [112, 204, 48]);
  paintStainedGlass(T.stained_glass_purple, [148, 62, 208]);

  // Soul Lantern (matches template_lantern.json UV layout: 6×7 body at 0..6, 2..9)
  {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) setPx(T.soul_lantern, x, y, 0, 0, 0, 0);
    for (let y = 2; y < 9; y++) for (let x = 0; x < 6; x++) {
      const frame = x === 0 || x === 5 || y === 2 || y === 8;
      const core = x >= 2 && x <= 3 && y >= 4 && y <= 6;
      const c: RGB = frame ? [58, 66, 78] : core ? [168, 250, 255] : [48, 198, 214];
      px(T.soul_lantern, x, y, c);
    }
    for (let y = 0; y < 2; y++) for (let x = 1; x < 5; x++) px(T.soul_lantern, x, y, [66, 74, 86]);
    for (let y = 9; y < 15; y++) for (let x = 0; x < 6; x++) px(T.soul_lantern, x, y, [54, 62, 74]);
    for (let x = 11; x < 14; x++) for (let y = 1; y < 13; y++) if ((x + y) % 2 === 0) px(T.soul_lantern, x, y, [78, 86, 98]);
  }

  // Barrel (iron-hooped wooden staves)
  {
    paintPlanks(T.barrel_bottom, [126, 90, 56], [84, 58, 34], 244);
    copyTile(T.barrel_bottom, T.barrel_top);
    for (let y = 4; y <= 6; y++) for (let x = 10; x <= 12; x++) px(T.barrel_top, x, y, [46, 36, 28]);
    for (let y = 0; y < 16; y++) {
      const hoop = y === 3 || y === 12;
      for (let x = 0; x < 16; x++) {
        if (hoop) px(T.barrel_side, x, y, [72, 74, 82], x % 4 === 0 ? 1.15 : 0.94);
        else {
          const stave = x % 4 === 0;
          px(T.barrel_side, x, y, stave ? [88, 60, 36] : [134, 96, 60], 0.92 + fbm(x, y, 245, 2) * 0.16);
        }
      }
    }
  }

  // 4.52.3: bambus, rusztowanie i wykuta lada (1.14)
  {
    // Bambus: pionowy trzpn z węzłami co4 px, dwa tony zieleni.
    for (let y = 0; y < 16; y++) {
      const node = y % 4 === 3;
      for (let x = 0; x < 16; x++) {
        const edge = x === 0 || x === 15;
        const c: RGB = node ? [96, 132, 52] : edge ? [58, 96, 40] : [82 + ((x * 7) % 3) * 12, 148, 66];
        px(T.bamboo_stalk, x, y, c, 0.9 + fbm(x, y, 247, 2) * 0.2);
      }
    }
    // Rusztowanie: krata z tyczek – nie malujemy wszystkiego, więc kratki
    // zostają przezroczyste (cutout jak w grze).
    for (const tile of [T.scaffolding_side, T.scaffolding_top]) {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const frame = x === 0 || x === 15 || y === 0 || y === 15;
          const bar = x === 7 || x === 8 || y === 7 || y === 8;
          if (!frame && !bar) continue;
          const c: RGB = frame ? [176, 158, 88] : [156, 138, 74];
          px(tile, x, y, c, 0.92 + fbm(x, y, 249, 2) * 0.16);
        }
      }
    }
    // Wykuta lada: dębowy blat z pochylonym stojakiem na książkę i kartką.
    paintPlanks(T.lectern_top, [104, 74, 42], [82, 58, 32], 248);
    for (let y = 2; y < 10; y++) {
      const inset = ((10 - y) >> 1);
      for (let x = 2 + inset; x <= 13 - inset; x++) {
        px(T.lectern_top, x, y, [154, 120, 70], 0.94 + fbm(x, y, 250, 2) * 0.12);
      }
    }
    for (let y = 5; y <= 9; y++) for (let x = 6; x <= 9; x++) px(T.lectern_top, x, y, [232, 228, 210]);
    // Boki lady: deski z pionowymi panelami.
    paintPlanks(T.lectern_side, [104, 74, 42], [82, 58, 32], 248);
    for (let y = 0; y < 16; y++) {
      px(T.lectern_side, 3, y, [70, 50, 30]);
      px(T.lectern_side, 12, y, [70, 50, 30]);
    }
  }

  // 4.52.4: ruda złota Netheru i pozłacany czernit (1.16)
  {
    // Ruda złota Netheru: czerwony netherrack z złotymi bryłkami.
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        px(T.nether_gold_ore, x, y, [122, 46, 46], 0.85 + fbm(x, y, 251, 2) * 0.3);
      }
    }
    for (const [ox2, oy2] of [[3, 3], [4, 3], [3, 4], [11, 5], [12, 5], [11, 6], [5, 11], [6, 11], [6, 12], [12, 12]]) {
      px(T.nether_gold_ore, ox2, oy2, [246, 208, 74], 0.95 + fbm(ox2, oy2, 252, 1) * 0.1);
    }
    px(T.nether_gold_ore, 4, 4, [214, 176, 58]);
    px(T.nether_gold_ore, 12, 6, [214, 176, 58]);
    px(T.nether_gold_ore, 5, 12, [214, 176, 58]);
    // Pozłacany czernit: ciemny kamień ze złotymi żyłkami.
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        px(T.gilded_blackstone, x, y, [42, 38, 46], 0.85 + fbm(x, y, 253, 3) * 0.35);
      }
    }
    for (const [ox2, oy2] of [[2, 5], [3, 5], [8, 2], [9, 2], [9, 3], [13, 9], [12, 10], [5, 13], [6, 13], [10, 7]]) {
      px(T.gilded_blackstone, ox2, oy2, [238, 198, 82], 0.95);
    }
  }

  // Moss, Calcite & Tuff
  {
    const r = R(246);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = fbm(x, y, 246, 3);
      px(T.moss_block, x, y, mixRGB([74, 114, 42], [116, 154, 58], n), 0.9 + r() * 0.18);
    }
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = fbm(x, y, 247, 3);
      const vein = Math.abs(n - 0.5) < 0.05;
      px(T.calcite, x, y, vein ? [194, 192, 186] : [232, 232, 226], 0.94 + n * 0.1);
    }
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = fbm(x, y, 248, 3);
      const speck = r() < 0.15;
      px(T.tuff, x, y, speck ? [82, 86, 80] : [112, 116, 108], 0.88 + n * 0.24);
    }
  }

  // 4.48: Oak Sign, Redstone Dust, End Portal Frame & Portal, Dragon Egg
  {
    const r = R(250);
    // Oak sign warm planks + dark bevel frame
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const edge = x === 0 || x === 15 || y === 0 || y === 15;
      const grain = Math.sin(x * 0.55 + (y >> 2) * 1.9) * 0.06;
      px(T.oak_sign, x, y, edge ? [116, 84, 46] : [180, 140, 86], 0.94 + grain + r() * 0.08);
    }
    // Redstone dust (off & lit glowing crimson)
    const paintDust = (tile: number, core: RGB, glow: RGB) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5);
        const cross = dx < 2.2 || dy < 2.2 || (dx < 3.6 && dy < 3.6);
        if (!cross) continue;
        const inner = dx < 1.3 || dy < 1.3;
        px(tile, x, y, inner ? glow : core, 0.9 + r() * 0.2);
      }
    };
    paintDust(T.redstone_dust_off, [84, 10, 10], [122, 18, 18]);
    paintDust(T.redstone_dust_on, [215, 22, 16], [255, 92, 56]);
    // End Portal Frame (authentic End-Stone rim + ornate dark-teal socket + scalloped side lip)
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = fbm(x, y, 251, 3);
      const outerRim = x < 3 || x > 12 || y < 3 || y > 12;
      const trim = (x === 3 || x === 12 || y === 3 || y === 12) && !outerRim;
      const socket = x >= 5 && x <= 10 && y >= 5 && y <= 10;
      const topColor: RGB = outerRim ? [218, 214, 152] : trim ? [46, 94, 84] : socket ? [28, 66, 62] : [76, 134, 118];
      px(T.end_portal_frame_top, x, y, topColor, 0.92 + n * 0.16);
      // Side: scalloped teal cap hanging over pale End-Stone body with dark recess marks
      const capDepth = (x >= 4 && x <= 11) ? 7 : 4;
      const isCap = y < capDepth;
      const isAccent = y === capDepth && x >= 3 && x <= 12;
      const sideArch = y >= 9 && y <= 13 && (x === 4 || x === 11);
      const sideColor: RGB = isCap ? [68, 126, 110] : isAccent ? [42, 86, 78] : sideArch ? [168, 162, 112] : [220, 216, 154];
      px(T.end_portal_frame_side, x, y, sideColor, 0.92 + n * 0.16);
      const eyeDist = Math.hypot(x - 7.5, y - 7.5);
      const isEye = eyeDist < 3.5;
      const pupil = Math.abs(x - 7.5) < 1.1 && Math.abs(y - 7.5) < 2.5;
      px(T.end_portal_frame_eye, x, y, isEye ? (pupil ? [16, 26, 32] : [82, 232, 168]) : topColor, 0.92 + n * 0.16);
      // End portal void starfield
      const star = r() < 0.09;
      px(T.end_portal, x, y, star ? (r() < 0.5 ? [140, 236, 224] : [188, 146, 255]) : [8, 12, 24], 0.9 + r() * 0.2);
      // Dragon egg obsidian + purple spots
      const spot = r() < 0.2;
      px(T.dragon_egg, x, y, spot ? [68, 26, 102] : [18, 14, 24], 0.9 + n * 0.2);
      // Ender Chest: dark obsidian-teal chest with luminous ender lock & beveled trim
      const eBorder = x === 0 || x === 15 || y === 0 || y === 15;
      const eTrim = x === 1 || x === 14 || y === 1 || y === 14;
      const eCol: RGB = eBorder ? [12, 18, 24] : eTrim ? [34, 62, 66] : [20, 34, 42];
      const eSpark = !eBorder && r() < 0.07;
      px(T.ender_chest_top, x, y, eSpark ? [58, 134, 124] : eCol, 0.9 + n * 0.2);
      const seam = y === 5;
      px(T.ender_chest_side, x, y, seam ? [10, 14, 18] : (eSpark ? [52, 118, 112] : eCol), 0.9 + n * 0.2);
      const isLatch = x >= 6 && x <= 9 && y >= 4 && y <= 8;
      const latchCore = x >= 7 && x <= 8 && y >= 5 && y <= 7;
      px(T.ender_chest_front, x, y, latchCore ? [132, 236, 210] : isLatch ? [64, 114, 112] : seam ? [10, 14, 18] : (eSpark ? [52, 118, 112] : eCol), 0.92 + n * 0.16);
    }

    // 4.51: Hopper, Repeater, Comparator, Ancient Debris, Smithing Table, Beacon, Blast Furnace, Smoker, Stonecutter, Shulker Box, Jukebox
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = fbm(x, y, 255, 3);
      // Hopper (dark cast-iron funnel)
      const hRim = x < 2 || x > 13 || y < 2 || y > 13;
      const hDeep = x >= 5 && x <= 10 && y >= 5 && y <= 10;
      px(T.hopper_top, x, y, hRim ? [98, 100, 108] : hDeep ? [26, 28, 34] : [58, 60, 68], 0.92 + n * 0.16);
      const hBand = y === 0 || y === 4 || y === 10;
      px(T.hopper_side, x, y, hBand ? [106, 108, 116] : [72, 74, 82], 0.9 + n * 0.18);

      // Repeater (stone slab + dark groove + 2 redstone torches)
      const rEdge = x === 0 || x === 15 || y === 0 || y === 15;
      const rTrack = (x === 7 || x === 8) && y >= 2 && y <= 13;
      const rTorch1 = x >= 6 && x <= 9 && y >= 2 && y <= 4;
      const rTorch2 = x >= 6 && x <= 9 && y >= 10 && y <= 12;
      px(T.repeater_off, x, y, (rTorch1 || rTorch2) ? [116, 24, 18] : rTrack ? [88, 32, 32] : rEdge ? [112, 112, 116] : [164, 164, 168], 0.92 + n * 0.14);
      px(T.repeater_on, x, y, (rTorch1 || rTorch2) ? [255, 72, 42] : rTrack ? [224, 34, 24] : rEdge ? [112, 112, 116] : [164, 164, 168], 0.92 + n * 0.14);

      // Comparator (stone slab + 3 redstone torches + quartz crystal)
      const cT1 = x >= 6 && x <= 9 && y >= 2 && y <= 4;
      const cT2 = (x >= 2 && x <= 4 && y >= 11 && y <= 13) || (x >= 11 && x <= 13 && y >= 11 && y <= 13);
      const cQuartz = x >= 6 && x <= 9 && y >= 7 && y <= 10;
      px(T.comparator_off, x, y, cQuartz ? [232, 228, 218] : (cT1 || cT2) ? [116, 24, 18] : rEdge ? [112, 112, 116] : [164, 164, 168], 0.92 + n * 0.14);
      px(T.comparator_on, x, y, cQuartz ? [255, 250, 238] : (cT1 || cT2) ? [255, 72, 42] : rEdge ? [112, 112, 116] : [164, 164, 168], 0.92 + n * 0.14);

      // Ancient Debris (bronze-charcoal layered concentric spirals + metal strata)
      const ring = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      const adTop: RGB = ring < 2.2 ? [154, 114, 96] : ring < 4.5 ? [88, 66, 60] : ring < 6.5 ? [126, 94, 80] : [76, 56, 52];
      px(T.ancient_debris_top, x, y, adTop, 0.88 + n * 0.24);
      const strata = y === 3 || y === 4 || y === 11 || y === 12;
      px(T.ancient_debris_side, x, y, strata ? [146, 112, 96] : y === 7 || y === 8 ? [68, 52, 48] : [102, 78, 68], 0.88 + n * 0.24);

      // Smithing Table (dark steel anvil top + crimson-spruce legs + hammer/tongs front)
      const stRim = x === 0 || x === 15 || y === 0 || y === 15;
      px(T.smithing_top, x, y, stRim ? [42, 46, 58] : [64, 70, 86], 0.9 + n * 0.2);
      const stCap = y < 4;
      const stTool = y >= 6 && y <= 12 && ((x >= 3 && x <= 6) || (x >= 10 && x <= 13));
      px(T.smithing_side, x, y, stCap ? [58, 62, 76] : [74, 42, 44], 0.9 + n * 0.18);
      px(T.smithing_front, x, y, stCap ? [58, 62, 76] : stTool ? [176, 182, 194] : [74, 42, 44], 0.9 + n * 0.18);

      // Beacon (crystal glass shell + obsidian base + blazing cyan nether-star core)
      const bObs = y >= 13;
      const bCore = x >= 4 && x <= 11 && y >= 4 && y <= 11;
      const bBright = x >= 6 && x <= 9 && y >= 6 && y <= 9;
      const bFrame = x === 0 || x === 15 || y === 0 || y === 15;
      px(T.beacon, x, y, bObs ? [34, 24, 52] : bBright ? [220, 255, 252] : bCore ? [118, 242, 232] : bFrame ? [196, 238, 244] : [142, 206, 220], 0.94 + n * 0.12);

      // Blast Furnace (armored dark steel furnace with glowing magma grille)
      const bfRim = x === 0 || x === 15 || y === 0 || y === 15;
      px(T.blast_furnace_top, x, y, bfRim ? [56, 58, 64] : [92, 96, 104], 0.9 + n * 0.18);
      const bfBand = y < 5 || y > 12;
      px(T.blast_furnace_side, x, y, bfBand ? [68, 70, 78] : [108, 112, 120], 0.9 + n * 0.18);
      const bfGrille = x >= 3 && x <= 12 && y >= 8 && y <= 13;
      const bfSlit = bfGrille && (y === 9 || y === 11);
      px(T.blast_furnace_front, x, y, bfSlit ? [255, 138, 38] : bfGrille ? [36, 36, 42] : bfBand ? [68, 70, 78] : [102, 106, 114], 0.9 + n * 0.18);

      // Smoker (oak log framed stone smoker with hearth opening)
      const smFrame = x < 3 || x > 12 || y < 3 || y > 12;
      const smHole = x >= 5 && x <= 10 && y >= 5 && y <= 10;
      px(T.smoker_top, x, y, smFrame ? [108, 78, 44] : smHole ? [42, 42, 46] : [126, 126, 132], 0.9 + n * 0.18);
      px(T.smoker_side, x, y, (x < 3 || x > 12 || y < 2 || y > 13) ? [108, 78, 44] : [118, 118, 124], 0.9 + n * 0.18);
      const smMouth = x >= 4 && x <= 11 && y >= 7 && y <= 13;
      const smGlow = smMouth && y >= 11 && x >= 5 && x <= 10;
      px(T.smoker_front, x, y, smGlow ? [255, 154, 48] : smMouth ? [38, 34, 34] : (x < 3 || x > 12 || y < 2 || y > 13) ? [108, 78, 44] : [122, 122, 128], 0.9 + n * 0.18);

      // Stonecutter (smooth stone slab + steel saw slot)
      const scSlit = y >= 7 && y <= 8 && x >= 2 && x <= 13;
      px(T.stonecutter_top, x, y, scSlit ? [52, 56, 64] : (x === 0 || x === 15 || y === 0 || y === 15) ? [126, 126, 130] : [168, 168, 172], 0.92 + n * 0.14);
      const scSaw = y < 6 && x >= 3 && x <= 12 && (Math.hypot(x - 7.5, y - 6) < 5);
      px(T.stonecutter_side, x, y, scSaw ? [206, 214, 224] : y >= 7 ? [136, 136, 140] : [162, 162, 166], 0.92 + n * 0.14);

      // Shulker Box (royal purple carved shell with ornamental center & seam)
      const shEdge = x === 0 || x === 15 || y === 0 || y === 15;
      const shCenter = x >= 5 && x <= 10 && y >= 5 && y <= 10;
      const shInner = x >= 6 && x <= 9 && y >= 6 && y <= 9;
      px(T.shulker_top, x, y, shEdge ? [102, 56, 124] : shInner ? [168, 108, 188] : shCenter ? [116, 66, 140] : [144, 88, 164], 0.92 + n * 0.14);
      const shSeam = y === 8 || y === 9;
      px(T.shulker_side, x, y, shSeam ? [92, 48, 114] : shEdge ? [106, 60, 128] : [146, 90, 166], 0.92 + n * 0.14);

      // Jukebox (warm mahogany wood cabinet + dark diamond disc slot on top)
      const jkEdge = x === 0 || x === 15 || y === 0 || y === 15;
      const jkSlot = y >= 7 && y <= 8 && x >= 4 && x <= 11;
      px(T.jukebox_top, x, y, jkSlot ? [22, 18, 22] : jkEdge ? [78, 44, 28] : [126, 74, 46], 0.92 + n * 0.14);
      const jkTrim = x === 2 || x === 13 || y === 2 || y === 13;
      px(T.jukebox_side, x, y, jkEdge ? [74, 40, 26] : jkTrim ? [98, 56, 36] : [124, 72, 44], 0.92 + n * 0.14);
    }
  }

  // --------------------------------------------------------------- 2.17 „Grafika jak w Minecrafcie”
  // Podmieniamy kafelki na prawdziwe tekstury z paczki Pixel Perfection CE.
  // Robimy to **przed** zagęszczeniem liści, bo oficjalne liście mają
  // dziury, a gra traktuje je jak pełny blok (inaczej byłyby czarne plamy).
  applyOfficialTiles(img);

  // --------------------------------------------------------------- 2.32 „Skrzynia 1:1”
  // Cała tekstura encji skrzyni (64×64) ląduje w wolnym rogu atlasu, żeby
  // siatka mogła wziąć waniliowe UV bez skalowania i utraty pikseli.
  applyEntityTextures(img);

  // --------------------------------------------------------------- 2.8.1 „Światło i chmury”
  // Liście są teraz pełnymi blokami (opaque), więc dziury w ich teksturze
  // muszą zniknąć – inaczej w miejscu „przezroczystych” pikseli pojawiłaby
  // się czerń. Każdy pusty piksel dostaje kolor sąsiada przyciemniony o 18%,
  // dzięki czemu korona wygląda gęsto, ale wciąż ma rysunek liści.
  densifyTiles([T.leaves, T.birch_leaves, T.jungle_leaves, T.acacia_leaves, T.cherry_leaves]);

  // --------------------------------------------------------------- 2.8 „Płynny świat”
  // Mikro-odetnienia: każdy nieprzezroczysty kafelek dostaje miękkie,
  // spójne krawędzie (przeciwległe piksele delikatnie się mieszają) oraz
  // subtelny skos — górna krawędź jaśniejsza, dolna ciemniejsza. Bloki
  // przestają zlewać się w jedną plamę, a atlas pozostaje w 100% pikselowy.
  polishTiles();
  // The narrow, opaque rim keeps a pane readable from above/at its ends.
  // Reserved block tile, outside the entity atlas and official block tiles.
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    setPx(T.glass_pane_edge, x, y, 177, 211, 216, 255);
  }

  applyJavaRailTextures(img, { rail:T.rail, rail_corner:T.rail_corner, powered_rail:T.powered_rail, detector_rail:T.detector_rail });

  applyJavaFireTextures(img, T);
  applyJavaFurnaceTextures(img, { furnace_front:T.furnace_front, furnace_front_on:T.furnace_lit, furnace_side:T.furnace_side, furnace_top:T.furnace_top });

  // 2.8.2: dopiero teraz cały obraz trafia do atlasu – wszystkie kafelki są
  // narysowane, dziury w liściach wypełnione, a krawędzie wygładzone.
  ctx.putImageData(img, 0, 0);

  // average colors
  for (const d of BLOCKS) {
    if (!d) continue;
    const t = d.side;
    let rr = 0, gg = 0, bb = 0, n = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const p = getPx(t, x, y); if (p[3] > 0) { rr += p[0]; gg += p[1]; bb += p[2]; n++; } }
    AVG_COLOR[d.id] = n ? [rr / n, gg / n, bb / n] : [128, 128, 128];
  }

  // Icons
  const icons: Record<number, string> = {};
  for (const d of BLOCKS) {
    if (!d || d.id === 0) continue;
    icons[d.id] = isTrap(d.id) && icons[B.TRAP] ? icons[B.TRAP] : makeIcon(canvas, d.id);
  }

  // Cracks
  const cracks: HTMLCanvasElement[] = [];
  const cr = mulberry32(999);
  const crackPts: [number, number][] = [];
  for (let i = 0; i < 160; i++) crackPts.push([Math.floor(cr() * 16), Math.floor(cr() * 16)]);
  for (let s = 0; s < 10; s++) {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const cx = c.getContext('2d')!;
    cx.fillStyle = 'rgba(0,0,0,0.75)';
    // random-walk cracks from center
    const wr = mulberry32(42);
    const lines = 2 + s;
    for (let l = 0; l < lines; l++) {
      let x = 8, y = 8;
      const len = 3 + s * 1.2;
      for (let k = 0; k < len; k++) {
        cx.fillRect(x, y, 1, 1);
        x += Math.floor(wr() * 3) - 1;
        y += Math.floor(wr() * 3) - 1;
        x = Math.max(0, Math.min(15, x)); y = Math.max(0, Math.min(15, y));
      }
    }
    for (let i = 0; i < s * 6; i++) cx.fillRect(crackPts[i][0], crackPts[i][1], 1, 1);
    cracks.push(c);
  }

  return { canvas, icons, cracks, pixels: img.data };
}

/**
 * 2.8.1: wypełnia dziury w kaflach liści. Piksele bez pokrycia dostają kolor
 * najbliższego nieprzezroczystego sąsiada (przyciemniony), więc pełny blok
 * liści nie ma czarnych plam, a sylwetka liścia pozostaje widoczna.
 */
/**
 * 2.8.2: wypełnia dziury w JEDNYM kaflu atlasu, pracując na surowym buforze
 * pikseli. Wydzielone z `densifyTiles`, żeby dało się to przetestować bez
 * prawdziwego canvasu (testy w Node nie mają 2D contextu).
 *
 * Piksele bez pokrycia dostają kolor średniej z nieprzezroczystych sąsiadów
 * (przyciemniony), więc pełny blok liści nie ma czarnych plam, a rysunek
 * liścia pozostaje widoczny.
 */
export function densifyTileData(data: Uint8ClampedArray, tile: number) {
  const baseX = (tile % ATLAS_TILES) * TILE;
  const baseY = Math.floor(tile / ATLAS_TILES) * TILE;
  const at = (x: number, y: number) => ((baseY + y) * ATLAS_SIZE + baseX + x) * 4;
  const src = new Uint8ClampedArray(TILE * TILE * 4);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const i = at(x, y), o = (y * TILE + x) * 4;
      src[o] = data[i]; src[o + 1] = data[i + 1]; src[o + 2] = data[i + 2]; src[o + 3] = data[i + 3];
    }
  // Dwa przebiegi: pierwszy domyka większość dziur, drugi – resztę.
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < TILE; y++)
      for (let x = 0; x < TILE; x++) {
        const o = (y * TILE + x) * 4;
        if (src[o + 3] >= 128) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= TILE || ny >= TILE) continue;
            const j = (ny * TILE + nx) * 4;
            if (src[j + 3] < 128) continue;
            r += src[j]; g += src[j + 1]; b += src[j + 2]; n++;
          }
        const shade = 0.82;
        const rr = n ? r / n : 60, gg = n ? g / n : 96, bb = n ? b / n : 40;
        src[o] = rr * shade; src[o + 1] = gg * shade; src[o + 2] = bb * shade; src[o + 3] = 255;
      }
  }
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const i = at(x, y), o = (y * TILE + x) * 4;
      if (src[o + 3] < 128) continue;
      data[i] = src[o]; data[i + 1] = src[o + 1]; data[i + 2] = src[o + 2]; data[i + 3] = 255;
    }
}

function densifyTiles(tiles: number[]) {
  for (const tile of tiles) densifyTileData(img.data, tile);
}

/** Czy kafelek jest w pełni nieprzezroczysty (bez dziur i półprzezroczystości). */
function isOpaqueTile(tile: number): boolean {
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const tx = (tile % ATLAS_TILES) * TILE + x;
      const ty = Math.floor(tile / ATLAS_TILES) * TILE + y;
      if (img.data[(ty * ATLAS_SIZE + tx) * 4 + 3] < 250) return false;
    }
  return true;
}

/**
 * 2.8: spójne krawędzie + skos. Kafelki przezroczyste (rośliny, szkło, woda)
 * są pomijane, żeby nie zamalować ich delikatnych kształtów.
 */
function polishTiles() {
  const buf = new Uint8ClampedArray(TILE * TILE * 4);
  for (const tile of Object.values(T)) {
    if (!isOpaqueTile(tile)) continue;
    // 2.17: kafelki z paczki są już dopracowane przez autora – nie ruszamy
    // ich krawędzi, bo „wygładzanie” zjadało drobny rysunek (cegły, deski).
    if (isOfficialTile(tile) || tile >= 256) continue;
    for (let y = 0; y < TILE; y++)
      for (let x = 0; x < TILE; x++) {
        const tx = (tile % ATLAS_TILES) * TILE + x;
        const ty = Math.floor(tile / ATLAS_TILES) * TILE + y;
        const i = (ty * ATLAS_SIZE + tx) * 4;
        const o = (y * TILE + x) * 4;
        buf[o] = img.data[i]; buf[o + 1] = img.data[i + 1]; buf[o + 2] = img.data[i + 2]; buf[o + 3] = img.data[i + 3];
      }
    const at = (x: number, y: number) => (y * TILE + x) * 4;
    const mix = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
    // Przeciwległe krawędzie zbliżają się do siebie o 40% – szew między
    // dwoma blokami tego samego typu przestaje być widoczny.
    for (let k = 0; k < TILE; k++) {
      for (const [x, y, ox, oy] of [
        [k, 0, k, TILE - 1],
        [k, TILE - 1, k, 0],
        [0, k, TILE - 1, k],
        [TILE - 1, k, 0, k],
      ] as [number, number, number, number][]) {
        const i = at(x, y), j = at(ox, oy);
        // 2.9: mieszamy tylko 28% – wcześniejsze 40% zjadało drobny rysunek
        // (sęki, listki, żebra), przez co wszystkie bloki wyglądały podobnie.
        setPx(tile, x, y, mix(buf[i], buf[j], 0.28), mix(buf[i + 1], buf[j + 1], 0.28), mix(buf[i + 2], buf[j + 2], 0.28));
      }
    }
    // Skos: górna krawędź jaśniejsza, dolna ciemniejsza, prawa lekko ciemna.
    for (let y = 0; y < TILE; y++)
      for (let x = 0; x < TILE; x++) {
        let f = 1;
        if (y === 0) f *= 1.035;
        if (y === TILE - 1) f *= 0.93;
        if (x === 0) f *= 1.015;
        if (x === TILE - 1) f *= 0.965;
        if (f === 1) continue;
        const p = getPx(tile, x, y);
        setPx(tile, x, y, p[0] * f, p[1] * f, p[2] * f, p[3]);
      }
  }
}

function makeIcon(atlas: HTMLCanvasElement, id: number): string {
  const c = document.createElement('canvas');
  c.width = 48; c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const drawTile = (tile: number) => {
    const sx = (tile % ATLAS_TILES) * TILE, sy = Math.floor(tile / ATLAS_TILES) * TILE;
    ctx.drawImage(atlas, sx, sy, 16, 16, 0, 0, 16, 16);
  };
  const projectBox = (p: number[]) => [24 + (p[0] - p[2]) * 19, 34 + (p[0] + p[2] - 1) * 9.5 - p[1] * 22];
  const drawIsoBox = (
    box: [number, number, number, number, number, number],
    tiles: [number, number, number], // [top, front(+z), right(+x)]
    crop?: readonly [number, number, number, number],
  ) => {
    const [x0, z0, x1, z1, y0, y1] = box;
    const faces = [
      { f: 3, t: tiles[0], p: [[x0, y1, z0], [x1, y1, z0], [x0, y1, z1]] },
      { f: 5, t: tiles[1], p: [[x0, y1, z1], [x1, y1, z1], [x0, y0, z1]] },
      { f: 1, t: tiles[2], p: [[x1, y1, z1], [x1, y1, z0], [x1, y0, z1]] },
    ];
    for (const face of faces) {
      const [p, q, r] = face.p.map(projectBox);
      const cr = crop ?? [0, 0, 16, 16];
      const w = Math.max(1, cr[2] - cr[0]), h = Math.max(1, cr[3] - cr[1]);
      // Convert bottom-up UV crop[1..3] to top-down canvas coordinates!
      const sy = 16 - cr[3];
      ctx.setTransform((q[0] - p[0]) / w, (q[1] - p[1]) / w, (r[0] - p[0]) / h, (r[1] - p[1]) / h, p[0], p[1]);
      ctx.drawImage(atlas, (face.t % 16) * 16 + cr[0], Math.floor(face.t / 16) * 16 + sy, w, h, 0, 0, w, h);
      if (face.f !== 3) {
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = face.f === 1 ? 'rgba(0,0,0,.35)' : 'rgba(0,0,0,.18)';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  if (isTrap(id)) { drawTrapdoorIcon(ctx, atlas, T.trapdoor); }
  else if (isBed(id)) { drawBedIcon(ctx, atlas); }
  else if (isDoor(id)) {
    // Crisp 2D Oak Door icon: upper windowed panel stacked over lower wood panel
    const drawHalf = (tile: number, dy: number) => {
      const sx = (tile % ATLAS_TILES) * TILE, sy = Math.floor(tile / ATLAS_TILES) * TILE;
      ctx.drawImage(atlas, sx, sy, 16, 16, 13, dy, 22, 22);
    };
    drawHalf(T.door_top, 2);
    drawHalf(T.door, 24);
    ctx.strokeStyle = 'rgba(42,26,12,0.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(13, 2, 22, 44);
  } else if (isLadder(id) || RENDER[id] === 10) {
    // Crisp 2D flat icons for Ladders, Torches, and Redstone Torches (Java inventory style)
    ctx.setTransform(2.75, 0, 0, 2.75, 2, 2);
    drawTile(tileFor(id, 0));
  } else if (id === B.OAK_SIGN) {
    // Authentic Minecraft Oak Sign icon: framed oak signboard on wooden post
    ctx.fillStyle = '#6f4e28'; ctx.fillRect(21, 29, 6, 16);
    ctx.fillStyle = '#8b6536'; ctx.fillRect(22, 29, 3, 15);
    ctx.fillStyle = '#5e4220'; ctx.fillRect(5, 8, 38, 23);
    ctx.fillStyle = '#b98f55'; ctx.fillRect(7, 10, 34, 19);
    ctx.fillStyle = '#c8a066'; ctx.fillRect(8, 11, 32, 3);
    ctx.fillStyle = '#9a7340';
    ctx.fillRect(7, 15, 34, 1); ctx.fillRect(7, 21, 34, 1); ctx.fillRect(7, 26, 34, 1);
    ctx.fillStyle = 'rgba(54,36,16,0.55)';
    ctx.fillRect(11, 13, 26, 2); ctx.fillRect(13, 18, 22, 2); ctx.fillRect(15, 23, 18, 2);
  } else if (id === B.DRAGON_EGG) {
    // Authentic 4-tier stepped isometric Dragon Egg
    const t = T.dragon_egg;
    drawIsoBox([3 / 16, 3 / 16, 13 / 16, 13 / 16, 0, 3 / 16], [t, t, t]);
    drawIsoBox([1 / 16, 1 / 16, 15 / 16, 15 / 16, 3 / 16, 10 / 16], [t, t, t]);
    drawIsoBox([3 / 16, 3 / 16, 13 / 16, 13 / 16, 10 / 16, 14 / 16], [t, t, t]);
    drawIsoBox([5 / 16, 5 / 16, 11 / 16, 11 / 16, 14 / 16, 1], [t, t, t]);
  } else if (id === B.ANVIL) {
    // Authentic 4-tier stepped 3D Anvil
    const t = T.anvil;
    drawIsoBox([2 / 16, 2 / 16, 14 / 16, 14 / 16, 0, 4 / 16], [t, t, t]);
    drawIsoBox([4 / 16, 3 / 16, 12 / 16, 13 / 16, 4 / 16, 6 / 16], [t, t, t]);
    drawIsoBox([5 / 16, 4 / 16, 11 / 16, 12 / 16, 6 / 16, 10 / 16], [t, t, t]);
    drawIsoBox([0, 2 / 16, 1, 14 / 16, 10 / 16, 1], [t, t, t]);
  } else if (id === B.ENDER_CHEST) {
    // Authentic 14×14 Ender Chest with glowing cyan-obsidian latch
    drawIsoBox([1 / 16, 1 / 16, 15 / 16, 15 / 16, 0, 14 / 16], [T.ender_chest_top, T.ender_chest_front, T.ender_chest_side]);
    drawIsoBox([7 / 16, 15 / 16, 9 / 16, 1, 7 / 16, 11 / 16], [T.ender_chest_front, T.ender_chest_front, T.ender_chest_front], [7, 7, 9, 11]);
  } else if (RENDER[id] === 9) {
    // Authentic 2-post + 2-rail Minecraft Fence icon
    const t = tileFor(id, 0);
    drawIsoBox([1 / 16, 6 / 16, 5 / 16, 10 / 16, 0, 1], [t, t, t]);
    drawIsoBox([4 / 16, 7 / 16, 12 / 16, 9 / 16, 5 / 16, 8 / 16], [t, t, t]);
    drawIsoBox([4 / 16, 7 / 16, 12 / 16, 9 / 16, 11 / 16, 14 / 16], [t, t, t]);
    drawIsoBox([11 / 16, 6 / 16, 15 / 16, 10 / 16, 0, 1], [t, t, t]);
  } else if (id === B.CAMPFIRE) {
    // Authentic Campfire icon: crossed logs + glowing embers + bright layered flame
    drawIsoBox([0, 1 / 16, 1, 5 / 16, 0, 4 / 16], [T.log_side, T.log_side, T.log_top]);
    drawIsoBox([0, 11 / 16, 1, 15 / 16, 0, 4 / 16], [T.log_side, T.log_side, T.log_top]);
    drawIsoBox([1 / 16, 0, 5 / 16, 1, 3 / 16, 7 / 16], [T.log_side, T.log_top, T.log_side]);
    drawIsoBox([11 / 16, 0, 15 / 16, 1, 3 / 16, 7 / 16], [T.log_side, T.log_top, T.log_side]);
    // Glowing coal bed & vivid 2D flame tongue
    ctx.fillStyle = '#c83412'; ctx.fillRect(14, 24, 20, 8);
    ctx.fillStyle = '#ff6a14';
    ctx.beginPath(); ctx.moveTo(14, 29); ctx.lineTo(18, 13); ctx.lineTo(23, 19); ctx.lineTo(26, 6); ctx.lineTo(31, 17); ctx.lineTo(35, 13); ctx.lineTo(34, 29); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd230';
    ctx.beginPath(); ctx.moveTo(18, 29); ctx.lineTo(21, 17); ctx.lineTo(25, 12); ctx.lineTo(29, 19); ctx.lineTo(30, 29); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff5a8'; ctx.fillRect(22, 22, 5, 6);
  } else if (RENDER[id] === 13) {
    // Authentic Lantern / Soul Lantern icon: iron housing + glowing amber or soul-cyan core + ring
    const soul = id === B.SOUL_LANTERN;
    ctx.fillStyle = '#3c424c';
    ctx.fillRect(20, 4, 8, 3); ctx.fillRect(19, 6, 3, 6); ctx.fillRect(26, 6, 3, 6);
    ctx.fillRect(16, 12, 16, 4);
    ctx.fillStyle = '#2c3038'; ctx.fillRect(13, 16, 22, 25);
    ctx.fillStyle = soul ? '#48e8e4' : '#ffbf46'; ctx.fillRect(16, 19, 16, 18);
    ctx.fillStyle = soul ? '#b6fffc' : '#fff2a6'; ctx.fillRect(19, 22, 10, 12);
    ctx.fillStyle = '#484f5c'; ctx.fillRect(12, 39, 24, 5); ctx.fillRect(12, 15, 24, 3);
  } else if (RENDER[id] === 14) {
    // Authentic Bell icon: stone side posts + dark oak bar + gleaming golden bell
    ctx.fillStyle = '#7e7e86'; ctx.fillRect(5, 14, 7, 30); ctx.fillRect(36, 14, 7, 30);
    ctx.fillStyle = '#5a5a60'; ctx.fillRect(5, 39, 7, 5); ctx.fillRect(36, 39, 7, 5);
    ctx.fillStyle = '#7a5228'; ctx.fillRect(10, 14, 28, 6);
    ctx.fillStyle = '#d49d20'; ctx.fillRect(17, 20, 14, 4);
    ctx.fillStyle = '#f2c83b'; ctx.fillRect(15, 24, 18, 12);
    ctx.fillStyle = '#ffe578'; ctx.fillRect(18, 25, 5, 10);
    ctx.fillStyle = '#e0ab24'; ctx.fillRect(13, 36, 22, 4);
    ctx.fillStyle = '#a07214'; ctx.fillRect(21, 40, 6, 3);
  } else if (RENDER[id] === 15) {
    // Authentic Brewing Stand icon: cobblestone base + golden blaze rod + stand arms
    ctx.fillStyle = '#6c6c74';
    ctx.fillRect(6, 38, 13, 6); ctx.fillRect(29, 38, 13, 6); ctx.fillRect(17, 40, 14, 6);
    ctx.fillStyle = '#92929a';
    ctx.fillRect(7, 39, 11, 3); ctx.fillRect(30, 39, 11, 3); ctx.fillRect(18, 41, 12, 3);
    ctx.fillStyle = '#c88014'; ctx.fillRect(21, 8, 6, 32);
    ctx.fillStyle = '#ffcf3c'; ctx.fillRect(22, 8, 4, 30);
    ctx.fillStyle = '#fff08a'; ctx.fillRect(23, 10, 2, 18);
    ctx.fillStyle = '#b47218';
    ctx.fillRect(10, 18, 12, 4); ctx.fillRect(10, 18, 4, 10);
    ctx.fillRect(26, 22, 12, 4); ctx.fillRect(34, 22, 4, 10);
  } else if (id === B.LEVER || id === B.LEVER_ON) {
    // Authentic Lever icon: cobblestone base + angled wooden lever handle
    drawIsoBox([4 / 16, 4 / 16, 12 / 16, 12 / 16, 0, 4 / 16], [T.cobble, T.cobble, T.cobble]);
    ctx.strokeStyle = '#5e3d1e'; ctx.lineWidth = 7; ctx.lineCap = 'square';
    ctx.beginPath(); ctx.moveTo(24, 33); ctx.lineTo(35, 11); ctx.stroke();
    ctx.strokeStyle = '#a07040'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(24, 33); ctx.lineTo(35, 11); ctx.stroke();
    ctx.fillStyle = '#c94030'; ctx.fillRect(32, 7, 6, 6);
  } else if (id === B.BUTTON || id === B.BUTTON_ON) {
    drawIsoBox([4 / 16, 5 / 16, 12 / 16, 11 / 16, 0, 3 / 16], [T.stone, T.stone, T.stone]);
  } else if (id === B.ENCHANT) {
    // Authentic 3/4-height Enchanting Table with crimson-gold floating spellbook
    drawIsoBox([0, 0, 1, 1, 0, 12 / 16], [T.enchant_top, T.enchant_side, T.enchant_side]);
    ctx.fillStyle = '#8b1e28'; ctx.fillRect(16, 7, 16, 9);
    ctx.fillStyle = '#f2e8cc'; ctx.fillRect(18, 9, 5, 6); ctx.fillRect(25, 9, 5, 6);
    ctx.fillStyle = '#e8c43c'; ctx.fillRect(16, 7, 16, 2); ctx.fillRect(23, 7, 2, 9);
  } else if (id === B.HOPPER) {
    // Authentic 3-tier cast-iron Hopper funnel
    drawIsoBox([6 / 16, 6 / 16, 10 / 16, 10 / 16, 0, 4 / 16], [T.hopper_side, T.hopper_side, T.hopper_side]);
    drawIsoBox([4 / 16, 4 / 16, 12 / 16, 12 / 16, 4 / 16, 10 / 16], [T.hopper_side, T.hopper_side, T.hopper_side]);
    drawIsoBox([0, 0, 1, 1, 10 / 16, 1], [T.hopper_top, T.hopper_side, T.hopper_side]);
  } else if (id === B.REPEATER || id === B.REPEATER_ON) {
    // Authentic Redstone Repeater: stone base + 2 redstone torches + red track
    drawIsoBox([0, 0, 1, 1, 0, 2 / 16], [id === B.REPEATER_ON ? T.repeater_on : T.repeater_off, T.stone, T.stone]);
    ctx.fillStyle = '#6c4828'; ctx.fillRect(17, 16, 4, 10); ctx.fillRect(27, 20, 4, 10);
    ctx.fillStyle = id === B.REPEATER_ON ? '#ff4428' : '#b8241c';
    ctx.fillRect(16, 12, 6, 6); ctx.fillRect(26, 16, 6, 6);
  } else if (id === B.COMPARATOR || id === B.COMPARATOR_ON) {
    // Authentic Redstone Comparator: stone base + 3 torches + bright quartz crystal
    drawIsoBox([0, 0, 1, 1, 0, 2 / 16], [id === B.COMPARATOR_ON ? T.comparator_on : T.comparator_off, T.stone, T.stone]);
    ctx.fillStyle = '#6c4828'; ctx.fillRect(14, 19, 3, 9); ctx.fillRect(30, 19, 3, 9); ctx.fillRect(22, 13, 3, 8);
    ctx.fillStyle = id === B.COMPARATOR_ON ? '#ff4428' : '#b8241c';
    ctx.fillRect(13, 16, 5, 5); ctx.fillRect(29, 16, 5, 5); ctx.fillRect(21, 10, 5, 5);
    ctx.fillStyle = '#f2eee4'; ctx.fillRect(21, 21, 6, 6);
  } else if (id === B.BEACON) {
    // Authentic Beacon: obsidian base + inner glowing cyan core + translucent glass case
    drawIsoBox([2 / 16, 2 / 16, 14 / 16, 14 / 16, 0, 3 / 16], [T.obsidian, T.obsidian, T.obsidian]);
    drawIsoBox([3 / 16, 3 / 16, 13 / 16, 13 / 16, 3 / 16, 13 / 16], [T.beacon, T.beacon, T.beacon]);
    ctx.globalAlpha = 0.42;
    drawIsoBox([0, 0, 1, 1, 0, 1], [T.glass, T.glass, T.glass]);
    ctx.globalAlpha = 1;
  } else if (id === B.STONECUTTER) {
    // Authentic Stonecutter: smooth stone slab + gleaming vertical circular saw blade
    drawIsoBox([0, 0, 1, 1, 0, 9 / 16], [T.stonecutter_top, T.stonecutter_side, T.stonecutter_side]);
    ctx.fillStyle = '#7e8896'; ctx.beginPath(); ctx.arc(24, 19, 10, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d4dce6'; ctx.beginPath(); ctx.arc(24, 19, 7, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#484e58'; ctx.fillRect(22, 16, 4, 4);
  } else if (id === B.RAIL || id === B.POWERED_RAIL || id === B.DETECTOR_RAIL) {
    // Crisp flat 2D rail icon (matches Java inventory style)
    ctx.setTransform(2.6, 0, 0, 2.6, 3, 3);
    drawTile(tileFor(id, 0));
  } else if (itemBox(id) && RENDER[id] !== 12) {
    const b = itemBox(id)!;
    drawIsoBox([b[0], b[1], b[2], b[3], b[4], b[5]], [tileFor(id, 3), tileFor(id, 5), tileFor(id, 1)], itemCrop(id) ?? undefined);
  }
  else if (isStairs(id) || isSlab(id)) {
    const project=(p:number[])=>[24+(p[0]-p[2])*20,26+(p[0]+p[2])*10-p[1]*22];
    const faces=buildingFaces(collisionBoxes(id)!).filter(f=>[1,3,5].includes(f.face));
    faces.sort((a,b)=>a.points.flat().reduce((n,v)=>n+v,0)-b.points.flat().reduce((n,v)=>n+v,0));
    for(const f of faces) {
      const uv=f.points.map(p=>buildingUV(f.face,p[0],p[1],p[2]));
      const u0=Math.min(...uv.map(p=>p[0])),u1=Math.max(...uv.map(p=>p[0])),v0=Math.min(...uv.map(p=>p[1])),v1=Math.max(...uv.map(p=>p[1]));
      const point=(u:number,v:number)=>project(f.points[uv.findIndex(p=>p[0]===u&&p[1]===v)]);
      const p=point(u0,v1),q=point(u1,v1),r=point(u0,v0),w=(u1-u0)*16,h=(v1-v0)*16,tile=tileFor(id,f.face);
      ctx.setTransform((q[0]-p[0])/w,(q[1]-p[1])/w,(r[0]-p[0])/h,(r[1]-p[1])/h,p[0],p[1]);
      ctx.drawImage(atlas,(tile%16)*16+u0*16,Math.floor(tile/16)*16+(1-v1)*16,w,h,0,0,w,h);
      if(f.face!==3){ctx.fillStyle=f.face===1?'rgba(0,0,0,.35)':'rgba(0,0,0,.18)';ctx.fillRect(0,0,w,h);}
    }
  } else if (RENDER[id] === 12) {
    // Project the actual 14×14 chest plus lid and protruding latch, not a cube.
    const project = (x:number,y:number,z:number):[number,number] => [24+(x-z)*1.3, 38+(x+z-16)*.65-y*1.5];
    const {x:ax,y:ay}=ENTITY_ATLAS.chest;
    for(const box of [CHEST_BODY,CHEST_LID,chestLockFor('chest')]) {
      for(const face of [3,5,1]) {
        const [rx,ry,rw,rh]=chestFaceRect(box,face);
        const {x0,y0,z0,x1,y1,z1}=box;
        const points=face===3 ? [[x0,y1,z0],[x1,y1,z0],[x0,y1,z1]] : face===5 ? [[x0,y1,z1],[x1,y1,z1],[x0,y0,z1]] : [[x1,y1,z1],[x1,y1,z0],[x1,y0,z1]];
        const [p,q,r]=points.map(p=>project(p[0],p[1],p[2]));
        ctx.setTransform((q[0]-p[0])/rw,(q[1]-p[1])/rw,(r[0]-p[0])/rh,(r[1]-p[1])/rh,p[0],p[1]);
        ctx.drawImage(atlas,ax+rx,ay+ry,rw,rh,0,0,rw,rh);
        if(face!==3) {ctx.fillStyle=face===1?'rgba(0,0,0,.3)':'rgba(0,0,0,.12)';ctx.fillRect(0,0,rw,rh);}
      }
    }
  } else if (RENDER[id] === 1 || RENDER[id] === 16 || RENDER[id] === 6) {
    ctx.setTransform(2.6, 0, 0, 2.6, 3, 3);
    drawTile(tileFor(id, 0));
  } else {
    // top
    ctx.setTransform(21 / 16, -11 / 16, 21 / 16, 11 / 16, 3, 13);
    drawTile(tileFor(id, 3));
    // left (front)
    ctx.setTransform(21 / 16, 11 / 16, 0, 24 / 16, 3, 13);
    drawTile(tileFor(id, 5));
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillRect(0, 0, 16, 16);
    ctx.globalCompositeOperation = 'source-over';
    // right
    ctx.setTransform(21 / 16, -11 / 16, 0, 24 / 16, 24, 24);
    drawTile(tileFor(id, 1));
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillRect(0, 0, 16, 16);
    ctx.globalCompositeOperation = 'source-over';
  }
  return c.toDataURL();
}

let cachedAtlas: AtlasResult | null = null;
export function getAtlas(): AtlasResult {
  if (!cachedAtlas) cachedAtlas = buildAtlas();
  return cachedAtlas;
}

export function tileUV(tile: number, u: number, v: number): [number, number] {
  return tileUVInset(tile, u, v, 0);
}

/**
 * Jak `tileUV`, ale z marginesem liczonym w pikselach tekstury (16 px kafelka).
 *
 * 2.20: kaktus ma w paczce 1 px przezroczystej ramki; wanilia rysuje go jako
 * bryłę 14/16, więc obcinamy ramkę, żeby na krawędziach nie było dziur.
 */
/**
 * Wycinek kafelka w pikselach 16×16. `v` liczone OD DOŁU kafelka
 * (tak jak UV siatki), więc np. patyczek pochodni to `[7, 0, 9, 10]`.
 *
 * 2.21: pochodnia w paczce ma 2×10 px patyczka w 16×16 kafelku – rysujemy
 * dokładnie ten wycinek na smukłej bryle, zamiast rozciągać cały kafelek.
 */
export function tileUVRect(tile: number, rect: readonly [number, number, number, number], u: number, v: number): [number, number] {
  const col = tile % ATLAS_TILES;
  const row = Math.floor(tile / ATLAS_TILES);
  const e = 0.0004;
  const a = (rect[0] + u * (rect[2] - rect[0])) / 16;
  const b = (rect[1] + v * (rect[3] - rect[1])) / 16;
  // Half-block cuts lie inside the tile; pad only its outer boundaries.
  // Rows 0..15 stay in legacy V ∈ [0,1] and rows 16..31 extend into V ∈ [-1,0];
  // the GPU CanvasTexture applies repeat.y = 16/32, offset.y = 16/32 so both halves
  // sample the exact 256×512 atlas without disturbing existing UV coordinates.
  const U = (col + a) / ATLAS_TILES + (u === 0 ? e : u === 1 ? -e : 0);
  const V = 1 - (row + 1 - b) / ATLAS_TILES + (v === 0 ? e : v === 1 ? -e : 0);
  return [U, V];
}

/**
 * 2.32: gotowe UV czterech narożników kafelka – tabela dla meshera.
 *
 * Każdy bok sześcianu ma narożniki tylko z {0,1} × {0,1}, więc zamiast
 * liczyć `tileUV` (dzielenie, `Math.floor`, dwie tablice-alokacje) dla
 * KAŻDEGO wierzchołka, mesher czyta dwie liczby z tej tablicy. Przy chunku
 * z ~1000 ścian to 4000 wierzchołków i 4000 mniej alokacji na chunk –
 * mniej śmieci dla GC i szybsza budowa siatki.
 *
 * Układ: `TILE_UV4[(kafelek * 4 + narożnik) * 2 + 0/1]`,
 * narożniki: 0 = (0,0), 1 = (1,0), 2 = (0,1), 3 = (1,1) – tak jak `u`,`v`
 * w `FACES`.
 */
export const TILE_UV4 = (() => {
  const out = new Float32Array(ATLAS_TILES * ATLAS_ROWS * 4 * 2);
  for (let tile = 0; tile < ATLAS_TILES * ATLAS_ROWS; tile++) {
    const col = tile % ATLAS_TILES;
    const row = Math.floor(tile / ATLAS_TILES);
    const e = 0.0004;
    for (let corner = 0; corner < 4; corner++) {
      const u = corner & 1;
      const v = corner >> 1;
      const U = (col + u) / ATLAS_TILES + (u === 0 ? e : u === 1 ? -e : 0);
      const V = 1 - (row + 1 - v) / ATLAS_TILES + (v === 0 ? e : v === 1 ? -e : 0);
      const i = (tile * 4 + corner) * 2;
      out[i] = U;
      out[i + 1] = V;
    }
  }
  return out;
})();

/**
 * 2.32: UV wprost z całej tekstury encji wklejonej do atlasu (np. skrzyni).
 *
 * `px`/`py` to piksele wewnątrz obrazka encji (64×64), liczone OD GÓRY, jak
 * w pliku PNG. Zwracamy środek piksela, żeby próbkowanie z filtrem „nearest”
 * nigdy nie trafiało w krawędź między sąsiednimi pikselami.
 */
export function entityUV(key: EntityAtlasKey, px: number, py: number): [number, number] {
  const o = ENTITY_ATLAS[key];
  const u = (o.x + px + 0.5) / ATLAS_SIZE;
  const v = 1 - (o.y + py + 0.5) / ATLAS_SIZE;
  return [u, v];
}

export function tileUVInset(tile: number, u: number, v: number, inset = 0): [number, number] {
  const col = tile % ATLAS_TILES;
  const row = Math.floor(tile / ATLAS_TILES);
  const e = 0.0004;
  const span = 16 - inset * 2;
  const a = (inset + u * span) / 16;
  const b = (inset + v * span) / 16;
  // Half-block cuts lie inside the tile; pad only its outer boundaries.
  const U = (col + a) / ATLAS_TILES + (u === 0 ? e : u === 1 ? -e : 0);
  const V = 1 - (row + 1 - b) / ATLAS_TILES + (v === 0 ? e : v === 1 ? -e : 0);
  return [U, V];
}
