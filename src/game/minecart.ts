/**
 * 4.51: Transport, Throwables & Beacon Beams.
 * - Rideable 3D Minecarts following rails.ts curves, slopes, powered rails & detector rails.
 * - Throwable 3D projectiles: Ender Pearl, Snowball, Egg, Firework Rocket & Loyalty Trident.
 * - Vertical 3D Beacon light beam renderer for active pyramid-backed Beacons.
 */
import * as THREE from 'three';
import { B, IS_SOLID, isRail } from './blocks';
import { railBase, railShape } from './rails';
import { beaconPyramidTier, isPoweredRailActive, type WorldLike } from './redstone';
import type { Stack } from './inventory';

export interface MinecartEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  ridden: boolean;
  mesh: THREE.Group;
}

let nextCartId = 1;

export function createMinecartMesh(): THREE.Group {
  const g = new THREE.Group();
  const outerMat = new THREE.MeshLambertMaterial({ color: 0x7e8490 });
  const rimMat = new THREE.MeshLambertMaterial({ color: 0xaab2c0 });
  const innerMat = new THREE.MeshLambertMaterial({ color: 0x2a2e36 });
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x363a42 });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 1.12), outerMat);
  floor.position.set(0, 0.18, 0);
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 1.12), outerMat);
  wallL.position.set(-0.41, 0.48, 0);
  const wallR = wallL.clone();
  wallR.position.x = 0.41;
  const wallF = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.1), outerMat);
  wallF.position.set(0, 0.48, 0.51);
  const wallB = wallF.clone();
  wallB.position.z = -0.51;
  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.92), innerMat);
  inner.position.set(0, 0.23, 0);
  const rimF = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.14), rimMat);
  rimF.position.set(0, 0.78, 0.51);
  const rimB = rimF.clone();
  rimB.position.z = -0.51;
  g.add(floor, wallL, wallR, wallF, wallB, inner, rimF, rimB);

  const wheelGeo = new THREE.BoxGeometry(0.12, 0.22, 0.22);
  for (const wx of [-0.38, 0.38]) {
    for (const wz of [-0.34, 0.34]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.11, wz);
      g.add(w);
    }
  }
  return g;
}

export function spawnMinecart(x: number, y: number, z: number): MinecartEntity {
  const mesh = createMinecartMesh();
  mesh.position.set(x, y, z);
  return {
    id: nextCartId++,
    x,
    y,
    z,
    vx: 0,
    vz: 0,
    yaw: 0,
    ridden: false,
    mesh,
  };
}

/**
 * Steps a single Minecart along connected rails (curves, slopes, powered boost, detector trigger).
 * Returns detector rail block key `"x,y,z"` if currently pressing a detector rail.
 */
export function stepMinecart(
  cart: MinecartEntity,
  world: WorldLike,
  dt: number,
  driveForward: number,
  playerYaw: number,
  activeSources?: Set<string>,
): string | null {
  const bx = Math.floor(cart.x);
  let by = Math.floor(cart.y + 0.1);
  const bz = Math.floor(cart.z);
  let id = world.peekBlock(bx, by, bz);
  if (!isRail(id) && isRail(world.peekBlock(bx, by - 1, bz))) {
    by -= 1;
    id = world.peekBlock(bx, by, bz);
  }

  let detectorKey: string | null = null;
  if (isRail(id)) {
    const base = railBase(id);
    if (base === B.DETECTOR_RAIL) detectorKey = `${bx},${by},${bz}`;
    const shape = railShape((x, y, z) => world.peekBlock(x, y, z), bx, by, bz);
    const fx = cart.x - bx;
    const fz = cart.z - bz;

    // Rider input push along look direction projected onto rail tangent
    if (cart.ridden && Math.abs(driveForward) > 0.05) {
      const lx = -Math.sin(playerYaw) * driveForward;
      const lz = -Math.cos(playerYaw) * driveForward;
      cart.vx += lx * 10 * dt;
      cart.vz += lz * 10 * dt;
    }

    // Slope gravity acceleration
    if (shape === 'ascending_east') cart.vx -= 7.5 * dt;
    else if (shape === 'ascending_west') cart.vx += 7.5 * dt;
    else if (shape === 'ascending_north') cart.vz += 7.5 * dt;
    else if (shape === 'ascending_south') cart.vz -= 7.5 * dt;

    // Powered rail boost or brake
    if (base === B.POWERED_RAIL) {
      const powered = isPoweredRailActive(world, bx, by, bz, activeSources);
      const sp = Math.hypot(cart.vx, cart.vz);
      if (powered) {
        if (sp > 0.05) {
          const boost = Math.min(11.5, sp + 18 * dt) / sp;
          cart.vx *= boost;
          cart.vz *= boost;
        } else {
          // Kick off from solid block behind powered rail
          if (shape === 'north_south' || shape === 'ascending_north' || shape === 'ascending_south') {
            if (IS_SOLID[world.peekBlock(bx, by, bz - 1)]) cart.vz = 5;
            else if (IS_SOLID[world.peekBlock(bx, by, bz + 1)]) cart.vz = -5;
          } else {
            if (IS_SOLID[world.peekBlock(bx - 1, by, bz)]) cart.vx = 5;
            else if (IS_SOLID[world.peekBlock(bx + 1, by, bz)]) cart.vx = -5;
          }
        }
      } else {
        const brake = Math.max(0, 1 - 6.5 * dt);
        cart.vx *= brake;
        cart.vz *= brake;
      }
    }

    // Constrain velocity to rail geometry & smoothly center onto track axis
    const maxSpeed = 11.5;
    const sp = Math.hypot(cart.vx, cart.vz);
    if (sp > maxSpeed) {
      cart.vx = (cart.vx / sp) * maxSpeed;
      cart.vz = (cart.vz / sp) * maxSpeed;
    }

    if (shape === 'north_south' || shape === 'ascending_north' || shape === 'ascending_south') {
      cart.vx = 0;
      cart.x += (bx + 0.5 - cart.x) * Math.min(1, dt * 16);
    } else if (shape === 'east_west' || shape === 'ascending_east' || shape === 'ascending_west') {
      cart.vz = 0;
      cart.z += (bz + 0.5 - cart.z) * Math.min(1, dt * 16);
    } else {
      // Corner curve deflection: redirect incoming axis smoothly around 90° bend
      const speed = Math.hypot(cart.vx, cart.vz);
      if (speed > 0.05) {
        if (shape === 'south_east') {
          if (cart.vz > 0 && fz > 0.45) { cart.vx = speed; cart.vz = 0; }
          else if (cart.vx < 0 && fx < 0.55) { cart.vz = speed; cart.vx = 0; }
          else if (cart.vz < 0 && fz < 0.55) { cart.vx = speed; cart.vz = 0; }
        } else if (shape === 'south_west') {
          if (cart.vz > 0 && fz > 0.45) { cart.vx = -speed; cart.vz = 0; }
          else if (cart.vx > 0 && fx > 0.45) { cart.vz = speed; cart.vx = 0; }
          else if (cart.vz < 0 && fz < 0.55) { cart.vx = -speed; cart.vz = 0; }
        } else if (shape === 'north_west') {
          if (cart.vz < 0 && fz < 0.55) { cart.vx = -speed; cart.vz = 0; }
          else if (cart.vx > 0 && fx > 0.45) { cart.vz = -speed; cart.vx = 0; }
          else if (cart.vz > 0 && fz > 0.45) { cart.vx = -speed; cart.vz = 0; }
        } else if (shape === 'north_east') {
          if (cart.vz < 0 && fz < 0.55) { cart.vx = speed; cart.vz = 0; }
          else if (cart.vx < 0 && fx < 0.55) { cart.vz = -speed; cart.vx = 0; }
          else if (cart.vz > 0 && fz > 0.45) { cart.vx = speed; cart.vz = 0; }
        }
      }
    }

    // Gentle rolling friction
    const drag = Math.pow(0.96, dt * 20);
    cart.vx *= drag;
    cart.vz *= drag;
    if (Math.hypot(cart.vx, cart.vz) < 0.02) { cart.vx = 0; cart.vz = 0; }

    // Advance position & stop cleanly at solid walls
    const nx = cart.x + cart.vx * dt;
    const nz = cart.z + cart.vz * dt;
    const nbx = Math.floor(nx), nbz = Math.floor(nz);
    const aheadId = world.peekBlock(nbx, by, nbz);
    if (IS_SOLID[aheadId] && !isRail(aheadId)) {
      // Allow climbing if a rail sits on top of the solid block ahead
      if (isRail(world.peekBlock(nbx, by + 1, nbz))) {
        cart.x = nx;
        cart.z = nz;
        cart.y = by + 1.06;
      } else {
        cart.vx = 0;
        cart.vz = 0;
      }
    } else {
      cart.x = nx;
      cart.z = nz;
      const nfx = Math.max(0, Math.min(1, cart.x - bx));
      const nfz = Math.max(0, Math.min(1, cart.z - bz));
      let slopeH = 0;
      if (shape === 'ascending_east') slopeH = nfx;
      else if (shape === 'ascending_west') slopeH = 1 - nfx;
      else if (shape === 'ascending_north') slopeH = 1 - nfz;
      else if (shape === 'ascending_south') slopeH = nfz;
      cart.y = by + 0.06 + slopeH;
    }
  } else {
    // Off-rail friction & gravity settle
    const drag = Math.pow(0.75, dt * 20);
    cart.vx *= drag;
    cart.vz *= drag;
    cart.x += cart.vx * dt;
    cart.z += cart.vz * dt;
    if (!IS_SOLID[world.peekBlock(Math.floor(cart.x), Math.floor(cart.y - 0.05), Math.floor(cart.z))]) {
      cart.y = Math.max(1, cart.y - 9.8 * dt);
    }
  }

  if (Math.hypot(cart.vx, cart.vz) > 0.08) {
    cart.yaw = Math.atan2(cart.vx, cart.vz);
  }
  cart.mesh.position.set(cart.x, cart.y, cart.z);
  cart.mesh.rotation.y = cart.yaw;
  return detectorKey;
}

export function disposeMinecartMesh(mesh: THREE.Object3D) {
  mesh.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    if (m.material) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => mat.dispose());
    }
  });
}

// ---------------------------------------------------------------------------
// Throwable 3D Projectiles (Ender Pearl, Snowball, Egg, Firework, Trident)
// ---------------------------------------------------------------------------

export type ProjectileKind = 'ender_pearl' | 'snowball' | 'egg' | 'firework' | 'trident';

export interface ThrownProjectile {
  kind: ProjectileKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  /** 4.52.1 (Lojalność): trójząb z zaklęciem wraca do właściciela po trafieniu. */
  returning?: boolean;
  /** Faza lotu powrotnego – prosto do gracza, bez grawitacji i kolizji. */
  back?: boolean;
  /** 4.52.1: trójząb wyjęty z ekwipunku przy rzucie – wraca z tym samym zużyciem (lub wypada jako drop). */
  carried?: Stack;
  mesh: THREE.Object3D;
}

export function createProjectileMesh(kind: ProjectileKind): THREE.Object3D {
  if (kind === 'trident') {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 1.35),
      new THREE.MeshLambertMaterial({ color: 0x36a8a0 }),
    );
    const prongL = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.34),
      new THREE.MeshLambertMaterial({ color: 0x7ae8dc }),
    );
    prongL.position.set(-0.12, 0, -0.68);
    const prongR = prongL.clone();
    prongR.position.x = 0.12;
    const prongC = prongL.clone();
    prongC.position.set(0, 0, -0.78);
    g.add(shaft, prongL, prongR, prongC);
    return g;
  }
  const color =
    kind === 'ender_pearl' ? 0x268878
      : kind === 'snowball' ? 0xf2f8ff
        : kind === 'egg' ? 0xebddb8
          : 0xe64438;
  const size = kind === 'firework' ? 0.2 : 0.24;
  return new THREE.Mesh(
    new THREE.BoxGeometry(size, kind === 'firework' ? 0.42 : size, size),
    new THREE.MeshLambertMaterial({ color, emissive: kind === 'ender_pearl' ? 0x104a42 : kind === 'firework' ? 0x7a1a10 : 0x000000 }),
  );
}

// ---------------------------------------------------------------------------
// 3D Beacon Beams
// ---------------------------------------------------------------------------

interface BeamEntry {
  key: string;
  x: number;
  y: number;
  z: number;
  tier: number;
  group: THREE.Group;
}

export class BeaconBeamManager {
  readonly group = new THREE.Group();
  private beams = new Map<string, BeamEntry>();

  /** Scans nearby blocks for active pyramid-backed Beacons and returns highest tier in range. */
  sync(world: WorldLike, px: number, py: number, pz: number, dt: number): number {
    const keep = new Set<string>();
    const cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
    let bestTier = 0;

    // Check existing tracked beacons first + scan local radius periodically
    for (const [k, b] of this.beams) {
      const dist = Math.hypot(b.x + 0.5 - px, b.z + 0.5 - pz);
      if (dist > 72) continue;
      const tier = beaconPyramidTier(world, b.x, b.y, b.z);
      if (tier > 0) {
        b.tier = tier;
        keep.add(k);
        if (dist <= 10 + tier * 10) bestTier = Math.max(bestTier, tier);
      }
    }

    // Scan local 16-block cube around player to discover newly built beacons
    const r = 16;
    const minY = Math.max(1, cy - 10), maxY = Math.min(125, cy + 12);
    for (let x = cx - r; x <= cx + r; x++) {
      for (let z = cz - r; z <= cz + r; z++) {
        for (let y = minY; y <= maxY; y++) {
          if (world.peekBlock(x, y, z) !== B.BEACON) continue;
          const tier = beaconPyramidTier(world, x, y, z);
          if (tier <= 0) continue;
          const k = `${x},${y},${z}`;
          keep.add(k);
          if (!this.beams.has(k)) {
            const bg = new THREE.Group();
            const h = 160;
            const inner = new THREE.Mesh(
              new THREE.BoxGeometry(0.28, h, 0.28),
              new THREE.MeshBasicMaterial({ color: 0xd8fffc, transparent: true, opacity: 0.85, depthWrite: false }),
            );
            inner.position.set(x + 0.5, y + 0.5 + h / 2, z + 0.5);
            const outer = new THREE.Mesh(
              new THREE.BoxGeometry(0.52, h, 0.52),
              new THREE.MeshBasicMaterial({ color: 0x56f0e4, transparent: true, opacity: 0.3, depthWrite: false }),
            );
            outer.position.set(x + 0.5, y + 0.5 + h / 2, z + 0.5);
            bg.add(inner, outer);
            this.group.add(bg);
            this.beams.set(k, { key: k, x, y, z, tier, group: bg });
          } else {
            this.beams.get(k)!.tier = tier;
          }
          const dist = Math.hypot(x + 0.5 - px, z + 0.5 - pz);
          if (dist <= 10 + tier * 10) bestTier = Math.max(bestTier, tier);
        }
      }
    }

    for (const [k, b] of this.beams) {
      if (!keep.has(k)) {
        this.group.remove(b.group);
        disposeMinecartMesh(b.group);
        this.beams.delete(k);
      } else {
        b.group.children.forEach((child, idx) => {
          child.rotation.y += dt * (idx === 0 ? 1.4 : -0.9);
        });
      }
    }

    return bestTier;
  }

  clear() {
    for (const b of this.beams.values()) {
      this.group.remove(b.group);
      disposeMinecartMesh(b.group);
    }
    this.beams.clear();
  }
}
