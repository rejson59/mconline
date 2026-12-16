import { B, doorFacing, doorHinge, doorPair, isDoor, isDoorOpen, isDoorTop, isFire, isRedstoneSource, isRedstoneWire, isTrap, isTrapOpen, isTrapTop, trapFacing, trapIdFor } from './blocks';
import { CH } from './constants';

export type WorldLike = {
  canEdit?: (x: number, z: number) => boolean;
  getBlock(x: number, y: number, z: number): number;
  setBlock(x: number, y: number, z: number, id: number): void;
  peekBlock(x: number, y: number, z: number): number;
};

export interface RedstoneHooks {
  /** Optional map of `"x,y,z"` -> facing `[dx,dy,dz]` for directional pistons (default `[0, 1, 0]` up). */
  pistonDirs?: Map<string, [number, number, number]>;
  /** Dynamic redstone power sources (`"x,y,z"` keys for active Target Blocks, Detector Rails, etc.). */
  activeSources?: Set<string>;
  /** Comparator hook: returns 0..15 fill level for a container block at `(x, y, z)`. */
  getContainerFill?: (x: number, y: number, z: number) => number;
  /** Called when redstone power ignites a TNT block. */
  onIgniteTnt?: (x: number, y: number, z: number) => void;
  /** Called on rising redstone edge for a Dispenser. */
  onTriggerDispenser?: (x: number, y: number, z: number) => void;
  /** Called on rising redstone edge for a Note Block. */
  onTriggerNoteBlock?: (x: number, y: number, z: number) => void;
  /** Called whenever a piston or redstone mechanism modifies a block so net/chunks refresh. */
  onBlockUpdate?: (x: number, y: number, z: number, id: number) => void;
}

const poweredDoorState = new WeakMap<WorldLike, Set<string>>();
const poweredTriggerState = new WeakMap<WorldLike, Set<string>>();
function getWorldSet(map: WeakMap<WorldLike, Set<string>>, world: WorldLike): Set<string> {
  let set = map.get(world);
  if (!set) { set = new Set<string>(); map.set(world, set); }
  return set;
}

const DIRS: [number, number, number][] = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
];

const HORIZ: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const IMMOVABLE = new Set<number>([
  B.BEDROCK, B.OBSIDIAN, B.CRYING_OBSIDIAN, B.PISTON_HEAD,
  B.CHEST, B.LOOT_CHEST, B.ENDER_CHEST, B.SHULKER_BOX, B.FURNACE, B.FURNACE_ON, B.BLAST_FURNACE, B.SMOKER,
  B.HOPPER, B.BEACON, B.JUKEBOX, B.ENCHANT, B.ANVIL,
  B.END_PORTAL_FRAME, B.END_PORTAL_FRAME_EYE, B.END_PORTAL, B.NETHER_PORTAL,
]);

function canMove(id: number): boolean {
  return id !== B.AIR && !IMMOVABLE.has(id);
}

/**
 * Computes redstone signal strength (0–15) for every connected wire cell around `seeds`.
 * Supports full Java-style 15-block decay and 1-block slope traversal.
 */
export function computeRedstoneSignal(
  world: WorldLike,
  seeds: Iterable<string>,
  activeSources?: Set<string>,
): Map<string, number> {
  const wires = new Set<string>();
  const scanQueue: [number, number, number][] = [];

  for (const key of seeds) {
    const [sx, sy, sz] = key.split(',').map(Number);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const x = sx + dx, y = sy + dy, z = sz + dz;
          const id = world.peekBlock(x, y, z);
          if (isRedstoneWire(id)) {
            const k = `${x},${y},${z}`;
            if (!wires.has(k)) {
              wires.add(k);
              scanQueue.push([x, y, z]);
            }
          }
        }
      }
    }
  }

  // Discover connected wire network (capped to keep tick bounded)
  let head = 0;
  while (head < scanQueue.length && wires.size < 256) {
    const [x, y, z] = scanQueue[head++];
    for (const [dx, dz] of HORIZ) {
      for (const dy of [0, 1, -1]) {
        const nx = x + dx, ny = y + dy, nz = z + dz;
        const k = `${nx},${ny},${nz}`;
        if (!wires.has(k) && isRedstoneWire(world.peekBlock(nx, ny, nz))) {
          wires.add(k);
          scanQueue.push([nx, ny, nz]);
        }
      }
    }
  }

  const power = new Map<string, number>();
  const propQueue: [number, number, number, number][] = [];

  // Seed power 15 on every wire touching a direct redstone source
  for (const k of wires) {
    const [x, y, z] = k.split(',').map(Number);
    let direct = 0;
    for (const [dx, dy, dz] of DIRS) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      const nid = world.peekBlock(nx, ny, nz);
      if (isRedstoneSource(nid) || activeSources?.has(`${nx},${ny},${nz}`)) { direct = 15; break; }
    }
    if (direct > 0) {
      power.set(k, direct);
      propQueue.push([x, y, z, direct]);
    } else {
      power.set(k, 0);
    }
  }

  // BFS decay (15 → 1) along connected wire network
  let pHead = 0;
  while (pHead < propQueue.length) {
    const [x, y, z, lvl] = propQueue[pHead++];
    if (lvl <= 1) continue;
    const nextLvl = lvl - 1;
    for (const [dx, dz] of HORIZ) {
      for (const dy of [0, 1, -1]) {
        const nx = x + dx, ny = y + dy, nz = z + dz;
        const nk = `${nx},${ny},${nz}`;
        if (!wires.has(nk)) continue;
        if ((power.get(nk) ?? 0) < nextLvl) {
          power.set(nk, nextLvl);
          propQueue.push([nx, ny, nz, nextLvl]);
        }
      }
    }
  }

  return power;
}

export function isBlockPowered(world: WorldLike, x: number, y: number, z: number, activeSources?: Set<string>): boolean {
  for (const [dx, dy, dz] of DIRS) {
    const nx = x + dx, ny = y + dy, nz = z + dz;
    const nid = world.peekBlock(nx, ny, nz);
    if (isRedstoneSource(nid) || nid === B.REDSTONE_WIRE_ON || activeSources?.has(`${nx},${ny},${nz}`)) return true;
  }
  return false;
}

/** True when a powered rail is energized directly or via an adjacent chain of up to 8 powered rails. */
export function isPoweredRailActive(world: WorldLike, x: number, y: number, z: number, activeSources?: Set<string>): boolean {
  const isPRail = (id: number) => id === B.POWERED_RAIL || id === B.POWERED_RAIL_EW;
  if (!isPRail(world.peekBlock(x, y, z))) return false;
  if (isBlockPowered(world, x, y, z, activeSources)) return true;
  const visited = new Set<string>([`${x},${y},${z}`]);
  const q: [number, number, number, number][] = [[x, y, z, 0]];
  let h = 0;
  while (h < q.length) {
    const [cx, cy, cz, dist] = q[h++];
    if (dist >= 8) continue;
    for (const [dx, dz] of HORIZ) {
      for (const dy of [0, 1, -1]) {
        const nx = cx + dx, ny = cy + dy, nz = cz + dz;
        const nk = `${nx},${ny},${nz}`;
        if (visited.has(nk)) continue;
        if (!isPRail(world.peekBlock(nx, ny, nz))) continue;
        visited.add(nk);
        if (isBlockPowered(world, nx, ny, nz, activeSources)) return true;
        q.push([nx, ny, nz, dist + 1]);
      }
    }
  }
  return false;
}

function setAndNotify(world: WorldLike, x: number, y: number, z: number, id: number, hooks?: RedstoneHooks) {
  if (world.canEdit && !world.canEdit(x, z)) return;
  world.setBlock(x, y, z, id);
  hooks?.onBlockUpdate?.(x, y, z, id);
}

function extendPiston(world: WorldLike, x: number, y: number, z: number, dir: [number, number, number], hooks?: RedstoneHooks) {
  const [dx, dy, dz] = dir;
  const hx = x + dx, hy = y + dy, hz = z + dz;
  if (hy < 1 || hy >= CH - 1) return;
  if (world.peekBlock(hx, hy, hz) === B.PISTON_HEAD) return; // already extended
  // Collect up to 12 movable blocks ahead
  const chain: { x: number; y: number; z: number; id: number }[] = [];
  for (let i = 1; i <= 12; i++) {
    const cx = x + dx * i, cy = y + dy * i, cz = z + dz * i;
    if (cy < 1 || cy >= CH - 1) return;
    const cid = world.peekBlock(cx, cy, cz);
    if (cid === B.AIR) break;
    if (!canMove(cid)) return;
    if (world.canEdit && !world.canEdit(cx, cz)) return;
    chain.push({ x: cx, y: cy, z: cz, id: cid });
    if (i === 12) {
      // 13th cell must be air
      const endId = world.peekBlock(x + dx * 13, y + dy * 13, z + dz * 13);
      if (endId !== B.AIR) return;
    }
  }
  // Shift blocks from farthest to nearest
  for (let i = chain.length - 1; i >= 0; i--) {
    const cell = chain[i];
    setAndNotify(world, cell.x + dx, cell.y + dy, cell.z + dz, cell.id, hooks);
  }
  setAndNotify(world, hx, hy, hz, B.PISTON_HEAD, hooks);
}

function retractPiston(world: WorldLike, x: number, y: number, z: number, dir: [number, number, number], sticky: boolean, hooks?: RedstoneHooks) {
  const [dx, dy, dz] = dir;
  const hx = x + dx, hy = y + dy, hz = z + dz;
  if (world.peekBlock(hx, hy, hz) !== B.PISTON_HEAD) return;
  setAndNotify(world, hx, hy, hz, B.AIR, hooks);
  if (sticky) {
    const px = x + dx * 2, py = y + dy * 2, pz = z + dz * 2;
    const pullId = world.peekBlock(px, py, pz);
    if (canMove(pullId) && (!world.canEdit || world.canEdit(px, pz))) {
      setAndNotify(world, hx, hy, hz, pullId, hooks);
      setAndNotify(world, px, py, pz, B.AIR, hooks);
    }
  }
}

export function tickRedstone(world: WorldLike, changed: Set<string>, hooks?: RedstoneHooks) {
  const sources = hooks?.activeSources;
  const poweredDoors = getWorldSet(poweredDoorState, world);
  const poweredTriggers = getWorldSet(poweredTriggerState, world);
  // 1. Propagate 0..15 redstone wire signal first
  const wirePower = computeRedstoneSignal(world, changed, sources);
  const toCheck = new Set<string>();

  for (const [k, lvl] of wirePower) {
    const [x, y, z] = k.split(',').map(Number);
    const cur = world.peekBlock(x, y, z);
    const next = lvl > 0 ? B.REDSTONE_WIRE_ON : B.REDSTONE_WIRE;
    if (cur !== next) setAndNotify(world, x, y, z, next, hooks);
    toCheck.add(k);
    for (const [dx, dy, dz] of DIRS) toCheck.add(`${x + dx},${y + dy},${z + dz}`);
  }

  for (const key of changed) {
    const [x, y, z] = key.split(',').map(Number);
    for (const [dx, dy, dz] of DIRS) toCheck.add(`${x + dx},${y + dy},${z + dz}`);
    toCheck.add(key);
  }

  // 2. Update redstone lamps, torches (NOT gates), doors/trapdoors (edge-triggered!), dispensers, note blocks, TNT, and pistons
  for (const key of toCheck) {
    const [x, y, z] = key.split(',').map(Number);
    const id = world.getBlock(x, y, z);
    if (!isDoor(id) && !isTrap(id)) poweredDoors.delete(key);
    if (id !== B.DISPENSER && id !== B.NOTE_BLOCK) poweredTriggers.delete(key);
    if (id === B.REDSTONE_LAMP) {
      if (isBlockPowered(world, x, y, z, sources)) setAndNotify(world, x, y, z, B.REDSTONE_LAMP_ON, hooks);
    } else if (id === B.REDSTONE_LAMP_ON) {
      if (!isBlockPowered(world, x, y, z, sources)) setAndNotify(world, x, y, z, B.REDSTONE_LAMP, hooks);
    } else if (id === B.REDSTONE_TORCH) {
      const below = world.getBlock(x, y - 1, z);
      if (isBlockPowered(world, x, y - 1, z, sources) || isRedstoneSource(below)) {
        setAndNotify(world, x, y, z, B.REDSTONE_TORCH_OFF, hooks);
      }
    } else if (id === B.REDSTONE_TORCH_OFF) {
      const below = world.getBlock(x, y - 1, z);
      if (!isBlockPowered(world, x, y - 1, z, sources) && !isRedstoneSource(below)) {
        setAndNotify(world, x, y, z, B.REDSTONE_TORCH, hooks);
      }
    } else if (id === B.REPEATER || id === B.REPEATER_ON) {
      const powered = isBlockPowered(world, x, y, z, sources);
      const next = powered ? B.REPEATER_ON : B.REPEATER;
      if (id !== next) setAndNotify(world, x, y, z, next, hooks);
    } else if (id === B.COMPARATOR || id === B.COMPARATOR_ON) {
      let fill = 0;
      if (hooks?.getContainerFill) {
        for (const [dx, dz] of HORIZ) {
          fill = Math.max(fill, hooks.getContainerFill(x + dx, y, z + dz));
        }
      }
      const powered = fill > 0 || isBlockPowered(world, x, y, z, sources);
      const next = powered ? B.COMPARATOR_ON : B.COMPARATOR;
      if (id !== next) setAndNotify(world, x, y, z, next, hooks);
    } else if (id === B.PISTON || id === B.STICKY_PISTON) {
      const dir: [number, number, number] = hooks?.pistonDirs?.get(key) ?? [0, 1, 0];
      if (isBlockPowered(world, x, y, z, sources)) extendPiston(world, x, y, z, dir, hooks);
      else retractPiston(world, x, y, z, dir, id === B.STICKY_PISTON, hooks);
    } else if (id === B.TNT && hooks?.onIgniteTnt) {
      if (isBlockPowered(world, x, y, z, sources)) hooks.onIgniteTnt(x, y, z);
    } else if (id === B.DISPENSER) {
      const powered = isBlockPowered(world, x, y, z, sources);
      const was = poweredTriggers.has(key);
      if (powered && !was) { poweredTriggers.add(key); hooks?.onTriggerDispenser?.(x, y, z); }
      else if (!powered && was) poweredTriggers.delete(key);
    } else if (id === B.NOTE_BLOCK) {
      const powered = isBlockPowered(world, x, y, z, sources);
      const was = poweredTriggers.has(key);
      if (powered && !was) { poweredTriggers.add(key); hooks?.onTriggerNoteBlock?.(x, y, z); }
      else if (!powered && was) poweredTriggers.delete(key);
    } else if (isDoor(id)) {
      // Java parity: only redstone power transitions toggle doors/trapdoors so manual clicks stay open/closed.
      const powered = isBlockPowered(world, x, y, z, sources) || isBlockPowered(world, x, y - 1, z, sources) || isBlockPowered(world, x, y + 1, z, sources);
      const was = poweredDoors.has(key);
      if (powered !== was) {
        if (powered) poweredDoors.add(key);
        else poweredDoors.delete(key);
        if (powered !== isDoorOpen(id)) {
          const flipDoor = (did: number) => doorPair(doorFacing(did), powered, isDoorTop(did), doorHinge(did));
          setAndNotify(world, x, y, z, flipDoor(id), hooks);
          const up = world.peekBlock(x, y + 1, z);
          if (isDoor(up) && isDoorOpen(up) !== powered) {
            if (powered) poweredDoors.add(`${x},${y + 1},${z}`);
            else poweredDoors.delete(`${x},${y + 1},${z}`);
            setAndNotify(world, x, y + 1, z, flipDoor(up), hooks);
          }
          const dn = world.peekBlock(x, y - 1, z);
          if (isDoor(dn) && isDoorOpen(dn) !== powered) {
            if (powered) poweredDoors.add(`${x},${y - 1},${z}`);
            else poweredDoors.delete(`${x},${y - 1},${z}`);
            setAndNotify(world, x, y - 1, z, flipDoor(dn), hooks);
          }
        }
      }
    } else if (isTrap(id)) {
      const powered = isBlockPowered(world, x, y, z, sources);
      const was = poweredDoors.has(key);
      if (powered !== was) {
        if (powered) poweredDoors.add(key);
        else poweredDoors.delete(key);
        if (powered !== isTrapOpen(id)) setAndNotify(world, x, y, z, trapIdFor(trapFacing(id), isTrapTop(id), powered), hooks);
      }
    }
  }
}

/**
 * Checks if `(x, y, z)` belongs to a completed 12-frame ring of `B.END_PORTAL_FRAME_EYE`
 * surrounding a 3×3 interior and ignites all 9 `B.END_PORTAL` cells.
 */
export function tryActivateEndPortal(world: WorldLike, x: number, y: number, z: number): boolean {
  // Test candidate 3×3 interior origins `(ox, y, oz)` near `(x, y, z)`.
  for (let ox = x - 4; ox <= x + 1; ox++) {
    for (let oz = z - 4; oz <= z + 1; oz++) {
      let allFilled = true;
      for (let i = 0; i < 3 && allFilled; i++) {
        if (world.peekBlock(ox + i, y, oz - 1) !== B.END_PORTAL_FRAME_EYE) allFilled = false;
        if (world.peekBlock(ox + i, y, oz + 3) !== B.END_PORTAL_FRAME_EYE) allFilled = false;
        if (world.peekBlock(ox - 1, y, oz + i) !== B.END_PORTAL_FRAME_EYE) allFilled = false;
        if (world.peekBlock(ox + 3, y, oz + i) !== B.END_PORTAL_FRAME_EYE) allFilled = false;
      }
      if (!allFilled) continue;
      for (let dx = 0; dx < 3; dx++) {
        for (let dz = 0; dz < 3; dz++) {
          world.setBlock(ox + dx, y, oz + dz, B.END_PORTAL);
        }
      }
      return true;
    }
  }
  return false;
}

export function toggleLever(world: WorldLike, x: number, y: number, z: number): boolean {
  const id = world.getBlock(x, y, z);
  if (id === B.LEVER) {
    world.setBlock(x, y, z, B.LEVER_ON);
    return true;
  } else if (id === B.LEVER_ON) {
    world.setBlock(x, y, z, B.LEVER);
    return true;
  }
  return false;
}

export function pressButton(world: WorldLike, x: number, y: number, z: number): boolean {
  const id = world.getBlock(x, y, z);
  if (id === B.BUTTON) {
    world.setBlock(x, y, z, B.BUTTON_ON);
    return true;
  }
  return false;
}

const BEACON_BASE_BLOCKS = new Set<number>([B.IRON_BLOCK, B.GOLD_BLOCK, B.DIAMOND_BLOCK, B.EMERALD_BLOCK]);

/** Returns valid Beacon pyramid tier (0..4) underneath `(x, y, z)` when the beacon has clear sky. */
export function beaconPyramidTier(world: WorldLike, x: number, y: number, z: number): number {
  if (world.peekBlock(x, y, z) !== B.BEACON) return 0;
  let tier = 0;
  for (let level = 1; level <= 4; level++) {
    const py = y - level;
    if (py < 1) break;
    let valid = true;
    for (let dx = -level; dx <= level && valid; dx++) {
      for (let dz = -level; dz <= level && valid; dz++) {
        if (!BEACON_BASE_BLOCKS.has(world.peekBlock(x + dx, py, z + dz))) valid = false;
      }
    }
    if (!valid) break;
    tier = level;
  }
  return tier;
}

/** Compatibility helper for existing 4×5 clicked-frame callers. The item uses the exact adjacent ignition cell below. */
export function tryCreatePortal(
  world: WorldLike,
  x: number,
  y: number,
  z: number,
): boolean {
  for (const axis of ["x", "z"])
    for (let lo = -3; lo <= 0; lo++)
      for (let ly = y - 4; ly <= y; ly++) {
        if (
          tryLightPortalAt(
            world,
            x + (axis === "x" ? lo + 1 : 0),
            ly + 1,
            z + (axis === "z" ? lo + 1 : 0),
          )
        )
          return true;
      }
  return false;
}
/** Java-sized obsidian frames: 2..21 × 3..21 interior, optional corners, either axis.
 * No terrain generation; preflight EVERY interior write before activating any part.
 */
export function tryLightPortalAt(
  world: WorldLike,
  x: number,
  y: number,
  z: number,
  permit: (x: number, z: number) => boolean = () => true,
): boolean {
  const empty = (id: number) =>
    id === B.AIR || id === B.NETHER_PORTAL || isFire(id);
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    !Number.isInteger(z) ||
    y < 1 ||
    y >= CH - 1 ||
    !empty(world.peekBlock(x, y, z))
  )
    return false;
  for (const axis of ["x", "z"]) {
    const dx = axis === "x" ? 1 : 0,
      dz = axis === "z" ? 1 : 0;
    let bottom = y,
      steps = 0;
    while (
      bottom > 0 &&
      world.peekBlock(x, bottom - 1, z) !== B.OBSIDIAN &&
      steps < 21
    ) {
      if (!empty(world.peekBlock(x, bottom - 1, z))) break;
      bottom--;
      steps++;
    }
    if (bottom < 1 || world.peekBlock(x, bottom - 1, z) !== B.OBSIDIAN)
      continue;
    let left = 0;
    while (
      left < 21 &&
      empty(
        world.peekBlock(x - (left + 1) * dx, bottom, z - (left + 1) * dz),
      ) &&
      world.peekBlock(x - (left + 1) * dx, bottom - 1, z - (left + 1) * dz) ===
        B.OBSIDIAN
    )
      left++;
    const ox = x - left * dx,
      oz = z - left * dz;
    const at = (i: number, j: number) =>
      world.peekBlock(ox + i * dx, bottom + j, oz + i * dz);
    if (at(-1, 0) !== B.OBSIDIAN) continue;
    let width = 0;
    while (width <= 21 && empty(at(width, 0)) && at(width, -1) === B.OBSIDIAN)
      width++;
    if (width < 2 || width > 21 || at(width, 0) !== B.OBSIDIAN) continue;
    const cells: [number, number, number][] = [];
    let height = 0,
      missing = false,
      valid = true;
    for (let h = 0; h <= 21; h++) {
      if (bottom + h >= CH) {
        valid = false;
        break;
      }
      let roof = true;
      for (let i = 0; i < width; i++)
        if (at(i, h) !== B.OBSIDIAN) {
          roof = false;
          break;
        }
      if (roof) {
        height = h;
        break;
      }
      if (h === 21 || at(-1, h) !== B.OBSIDIAN || at(width, h) !== B.OBSIDIAN) {
        valid = false;
        break;
      }
      for (let i = 0; i < width; i++) {
        const id = at(i, h);
        if (!empty(id)) {
          valid = false;
          break;
        }
        missing ||= id !== B.NETHER_PORTAL;
        cells.push([ox + i * dx, bottom + h, oz + i * dz]);
      }
      if (!valid) break;
    }
    if (!valid || height < 3 || !missing) continue;
    if (
      cells.some(
        ([px, , pz]) =>
          !permit(px, pz) || (world.canEdit && !world.canEdit(px, pz)),
      )
    )
      continue;
    for (const [px, py, pz] of cells)
      world.setBlock(px, py, pz, B.NETHER_PORTAL);
    return cells.every(
      ([px, py, pz]) => world.peekBlock(px, py, pz) === B.NETHER_PORTAL,
    );
  }
  return false;
}
