/**
 * 4.47: Block support & attachment physics.
 *
 * Pure, renderer-free attachment rules for blocks that require physical support
 * (torches, rails, carpets, plants, crops, saplings, lily pads, cacti, sugar cane,
 * ladders, levers, buttons, standing/hanging lanterns, doors and beds).
 *
 * Used by `Game.breakBlock` and `Game.explode` so removing a supporting block
 * cleanly cascades and pops unsupported attachments with proper drops, sounds,
 * plot protection and multiplayer synchronization.
 */
import {
  B, IS_SOLID, RENDER,
  isBed, isButton, isCarpet, isDoor, isDoorTop, isLever, isPressurePlate, isRail, isRedstoneWire, isSlab, isStairs, isWater, ladderFacing,
} from './blocks';

export type BlockGetter = (x: number, y: number, z: number) => number;

const LADDER_WALL: readonly [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

const CARDINAL_6: readonly [number, number, number][] = [
  [0, 1, 0],
  [0, -1, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/** True when `id` provides a structural surface for floor/ceiling/wall attachments. */
export function isSupportSurface(id: number): boolean {
  return id !== B.AIR && (!!IS_SOLID[id] || isSlab(id) || isStairs(id));
}

/** True when `id` requires physical support from an adjacent block. */
export function isSupportAttached(id: number): boolean {
  if (id === B.AIR) return false;
  if (ladderFacing(id) >= 0) return true;
  if (id === B.TORCH || id === B.REDSTONE_TORCH || id === B.REDSTONE_TORCH_OFF) return true;
  if (id === B.LANTERN || id === B.SOUL_LANTERN) return true;
  if (id === B.SAPLING || id === B.BIRCH_SAPLING || id === B.CACTUS || id === B.SUGARCANE || id === B.LILY_PAD) return true;
  if (isRail(id) || isCarpet(id) || isPressurePlate(id) || isRedstoneWire(id) || id === B.OAK_SIGN || isLever(id) || isButton(id) || isBed(id)) return true;
  if (isDoor(id) && !isDoorTop(id)) return true;
  if (RENDER[id] === 1 || RENDER[id] === 6) return true;
  return false;
}

/**
 * Checks whether block `id` at `(x, y, z)` still has valid physical support.
 * Returns `true` for free-standing blocks that do not require support.
 */
export function isBlockSupported(
  id: number,
  x: number,
  y: number,
  z: number,
  getBlock: BlockGetter,
): boolean {
  if (!isSupportAttached(id)) return true;

  // Ladders anchor to the specific wall face behind them.
  const lf = ladderFacing(id);
  if (lf >= 0) {
    const [dx, dz] = LADDER_WALL[lf];
    const wall = getBlock(x + dx, y, z + dz);
    return !!IS_SOLID[wall];
  }

  // Lanterns and soul lanterns can stand on a block below OR hang from a ceiling above.
  if (id === B.LANTERN || id === B.SOUL_LANTERN) {
    return isSupportSurface(getBlock(x, y - 1, z)) || isSupportSurface(getBlock(x, y + 1, z));
  }

  // Lily pads float on water (source or flowing).
  if (id === B.LILY_PAD) {
    return isWater(getBlock(x, y - 1, z));
  }

  // Levers and buttons can mount on floor, ceiling, or any horizontal wall.
  if (isLever(id) || isButton(id)) {
    for (const [dx, dy, dz] of CARDINAL_6) {
      if (isSupportSurface(getBlock(x + dx, y + dy, z + dz))) return true;
    }
    return false;
  }

  const below = getBlock(x, y - 1, z);
  if (id === B.CACTUS) return below === B.CACTUS || !!IS_SOLID[below];
  if (id === B.SUGARCANE) return below === B.SUGARCANE || !!IS_SOLID[below];

  // Floor-mounted attachments: torches, rails, carpets, plants, crops, saplings, doors, beds.
  return isSupportSurface(below);
}

/**
 * Returns adjacent coordinates around a newly emptied `(x, y, z)` whose blocks
 * have lost physical support and should be popped.
 */
export function findUnsupportedNeighbors(
  x: number,
  y: number,
  z: number,
  getBlock: BlockGetter,
): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const [dx, dy, dz] of CARDINAL_6) {
    const nx = x + dx;
    const ny = y + dy;
    const nz = z + dz;
    const nid = getBlock(nx, ny, nz);
    if (nid !== B.AIR && isSupportAttached(nid) && !isBlockSupported(nid, nx, ny, nz, getBlock)) {
      out.push([nx, ny, nz]);
    }
  }
  return out;
}
