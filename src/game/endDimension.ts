/**
 * The End dimension: central End Stone island, 8 obsidian pillars topped with
 * destructible End Crystals, articulated 3D Ender Dragon boss fight, Stronghold
 * End Portal room generator, and Eye of Ender locator coordinates.
 */
import * as THREE from 'three';
import { B } from './blocks';
import type { WorldLike } from './redstone';

export const END_ISLAND_Y = 58;
export const END_SPAWN: [number, number, number] = [0.5, END_ISLAND_Y + 2, 34.5];

export interface EndCrystal {
  id: number;
  x: number;
  y: number;
  z: number;
  alive: boolean;
  mesh: THREE.Group;
  inner: THREE.Mesh;
  outer: THREE.Mesh;
}

/** Deterministic Stronghold portal room location ~190..260 blocks from world origin. */
export function strongholdLocation(seed: number): { x: number; y: number; z: number } {
  const s = ((seed ^ 0x5f3759df) >>> 0);
  const angle = ((s % 3600) / 3600) * Math.PI * 2;
  const radius = 190 + ((s >>> 12) % 70);
  return {
    x: Math.round(Math.cos(angle) * radius),
    y: 26,
    z: Math.round(Math.sin(angle) * radius),
  };
}

/** Carves a stone-brick Stronghold End Portal room with 12 portal frames (3 pre-filled). */
export function buildStrongholdPortalRoom(world: WorldLike, cx: number, cy: number, cz: number) {
  // Carve 9×6×9 stone-brick chamber
  for (let dx = -4; dx <= 4; dx++) {
    for (let dy = -1; dy <= 5; dy++) {
      for (let dz = -4; dz <= 4; dz++) {
        const wall = Math.abs(dx) === 4 || Math.abs(dz) === 4 || dy === -1 || dy === 5;
        world.setBlock(cx + dx, cy + dy, cz + dz, wall ? B.STONE_BRICKS : B.AIR);
      }
    }
  }
  // Lava pool below 3×3 portal interior
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      world.setBlock(cx + dx, cy, cz + dz, B.LAVA);
      world.setBlock(cx + dx, cy + 1, cz + dz, B.AIR);
    }
  }
  // 12 End Portal Frames surrounding 3×3 interior (3 pre-filled with Eyes)
  let idx = 0;
  const ring: [number, number][] = [
    [-1, -2], [0, -2], [1, -2],
    [2, -1], [2, 0], [2, 1],
    [1, 2], [0, 2], [-1, 2],
    [-2, 1], [-2, 0], [-2, -1],
  ];
  for (const [fx, fz] of ring) {
    const prefilled = idx === 1 || idx === 5 || idx === 9;
    world.setBlock(cx + fx, cy + 1, cz + fz, prefilled ? B.END_PORTAL_FRAME_EYE : B.END_PORTAL_FRAME);
    idx++;
  }
  // Corner torches for eerie lighting
  world.setBlock(cx - 3, cy + 2, cz - 3, B.TORCH);
  world.setBlock(cx + 3, cy + 2, cz - 3, B.TORCH);
  world.setBlock(cx - 3, cy + 2, cz + 3, B.TORCH);
  world.setBlock(cx + 3, cy + 2, cz + 3, B.TORCH);
}

/** Pillar ring coordinates on the main End island. */
export const END_PILLARS: ReadonlyArray<{ x: number; z: number; h: number; r: number }> = [
  { x: 26, z: 0, h: 74, r: 2 },
  { x: 18, z: 18, h: 80, r: 2 },
  { x: 0, z: 26, h: 72, r: 2 },
  { x: -18, z: 18, h: 84, r: 2 },
  { x: -26, z: 0, h: 76, r: 2 },
  { x: -18, z: -18, h: 86, r: 2 },
  { x: 0, z: -26, h: 78, r: 2 },
  { x: 18, z: -18, h: 82, r: 2 },
];

/** Builds the central End Stone island, obsidian pillars, and central exit fountain. */
export function buildEndIsland(world: WorldLike) {
  const R = 42;
  for (let x = -R; x <= R; x++) {
    for (let z = -R; z <= R; z++) {
      const dist = Math.hypot(x, z);
      if (dist > R) continue;
      const frac = 1 - dist / R;
      const bump = Math.round(Math.sin(x * 0.14) * Math.cos(z * 0.14) * 2.5);
      const topY = END_ISLAND_Y + Math.round(frac * 3) + bump;
      const botY = END_ISLAND_Y - Math.max(2, Math.round(frac * 16));
      for (let y = botY; y <= topY; y++) {
        world.setBlock(x, y, z, B.END_STONE);
      }
    }
  }
  // Obsidian spawn platform at (0, END_ISLAND_Y, 34)
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      world.setBlock(dx, END_ISLAND_Y, 34 + dz, B.OBSIDIAN);
      for (let dy = 1; dy <= 4; dy++) world.setBlock(dx, END_ISLAND_Y + dy, 34 + dz, B.AIR);
    }
  }
  // 8 Obsidian Pillars with bedrock crystal pedestals
  for (const p of END_PILLARS) {
    for (let dx = -p.r; dx <= p.r; dx++) {
      for (let dz = -p.r; dz <= p.r; dz++) {
        if (dx * dx + dz * dz > p.r * p.r + 1) continue;
        for (let y = END_ISLAND_Y - 2; y <= p.h; y++) {
          world.setBlock(p.x + dx, y, p.z + dz, B.OBSIDIAN);
        }
      }
    }
    world.setBlock(p.x, p.h + 1, p.z, B.BEDROCK);
  }
  // Central Bedrock Exit Fountain (unlit until Ender Dragon is defeated)
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
      world.setBlock(dx, END_ISLAND_Y + 2, dz, edge ? B.BEDROCK : B.AIR);
      world.setBlock(dx, END_ISLAND_Y + 1, dz, B.BEDROCK);
    }
  }
  for (let y = END_ISLAND_Y + 2; y <= END_ISLAND_Y + 5; y++) {
    world.setBlock(0, y, 0, B.BEDROCK);
  }
  world.setBlock(1, END_ISLAND_Y + 4, 0, B.TORCH);
  world.setBlock(-1, END_ISLAND_Y + 4, 0, B.TORCH);
  world.setBlock(0, END_ISLAND_Y + 4, 1, B.TORCH);
  world.setBlock(0, END_ISLAND_Y + 4, -1, B.TORCH);
}

/** Activates the central return End Portal and crowns the fountain with the Dragon Egg trophy. */
export function activateEndExitPortal(world: WorldLike) {
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      if (dx === 0 && dz === 0) continue;
      world.setBlock(dx, END_ISLAND_Y + 2, dz, B.END_PORTAL);
    }
  }
  world.setBlock(0, END_ISLAND_Y + 6, 0, B.DRAGON_EGG);
}

/**
 * Articulated 3D Ender Dragon boss + End Crystal healing beams.
 */
export class EnderDragonFight {
  readonly group = new THREE.Group();
  readonly dragonGroup = new THREE.Group();
  readonly crystals: EndCrystal[] = [];
  readonly pos = new THREE.Vector3(0, END_ISLAND_Y + 26, -24);
  yaw = 0;
  health = 200;
  readonly maxHealth = 200;
  defeated = false;
  hurtFlash = 0;

  private phase: 'orbit' | 'swoop' | 'perch' = 'orbit';
  private phaseTimer = 7;
  private orbitAngle = 0;
  private wingPhase = 0;
  private wingL!: THREE.Group;
  private wingR!: THREE.Group;
  private jaw!: THREE.Mesh;
  private tailSegs: THREE.Mesh[] = [];
  private bodyMeshes: THREE.Mesh[] = [];
  private beamLine: THREE.Line;
  private beamPos = new Float32Array(6);
  private attackCd = 0;
  private healAcc = 0;

  constructor() {
    this.group.name = 'ender-dragon-fight';
    this.buildDragon();
    this.buildCrystals();
    const beamGeo = new THREE.BufferGeometry();
    beamGeo.setAttribute('position', new THREE.BufferAttribute(this.beamPos, 3));
    const beamMat = new THREE.LineBasicMaterial({ color: 0xe855ff });
    this.beamLine = new THREE.Line(beamGeo, beamMat);
    this.beamLine.visible = false;
    this.group.add(this.dragonGroup, this.beamLine);
  }

  private buildDragon() {
    const scaleMat = () => new THREE.MeshLambertMaterial({ color: 0x16141d });
    const spineMat = () => new THREE.MeshLambertMaterial({ color: 0x3b3648 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xdf4dff });

    const addBox = (parent: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      parent.add(m);
      this.bodyMeshes.push(m);
      return m;
    };

    // Main obsidian torso + dorsal spines
    addBox(this.dragonGroup, 1.8, 1.5, 4.2, scaleMat(), 0, 0, 0);
    for (let i = -1; i <= 1; i++) addBox(this.dragonGroup, 0.25, 0.45, 0.65, spineMat(), 0, 0.92, i * 1.15);

    // Neck & dragon head with snapping jaw & glowing magenta eyes
    const head = new THREE.Group();
    head.position.set(0, 0.35, 3.1);
    addBox(head, 0.85, 0.85, 1.6, scaleMat(), 0, -0.1, -0.7);
    addBox(head, 1.25, 1.1, 1.35, scaleMat(), 0, 0.15, 0.55);
    addBox(head, 0.9, 0.48, 1.1, scaleMat(), 0, 0.08, 1.55);
    this.jaw = addBox(head, 0.84, 0.28, 1.05, scaleMat(), 0, -0.28, 1.52);
    // Glowing eyes & horns
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.06), eyeMat);
    eL.position.set(-0.42, 0.32, 1.24);
    const eR = eL.clone();
    eR.position.x = 0.42;
    head.add(eL, eR);
    addBox(head, 0.2, 0.25, 0.6, spineMat(), -0.42, 0.72, 0.2);
    addBox(head, 0.2, 0.25, 0.6, spineMat(), 0.42, 0.72, 0.2);
    this.dragonGroup.add(head);

    // Flapping articulated wings (wide dark membrane + bone spars)
    const wingMemMat = new THREE.MeshLambertMaterial({ color: 0x241d2e, side: THREE.DoubleSide });
    this.wingL = new THREE.Group();
    this.wingL.position.set(-0.9, 0.35, 0.5);
    addBox(this.wingL, 4.6, 0.22, 0.28, scaleMat(), -2.3, 0, 0.9);
    addBox(this.wingL, 4.6, 0.08, 2.5, wingMemMat, -2.3, -0.04, -0.35);
    this.wingR = new THREE.Group();
    this.wingR.position.set(0.9, 0.35, 0.5);
    addBox(this.wingR, 4.6, 0.22, 0.28, scaleMat(), 2.3, 0, 0.9);
    addBox(this.wingR, 4.6, 0.08, 2.5, wingMemMat, 2.3, -0.04, -0.35);
    this.dragonGroup.add(this.wingL, this.wingR);

    // 6-segment whipping tail
    for (let i = 0; i < 6; i++) {
      const s = 1 - i * 0.1;
      const seg = addBox(this.dragonGroup, 0.7 * s, 0.7 * s, 0.95, scaleMat(), 0, 0, -2.5 - i * 0.92);
      this.tailSegs.push(seg);
    }
  }

  private buildCrystals() {
    const outerMat = new THREE.MeshBasicMaterial({ color: 0xff66ff, wireframe: true });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xd93cff });
    END_PILLARS.forEach((p, idx) => {
      const g = new THREE.Group();
      const y = p.h + 2.8;
      g.position.set(p.x + 0.5, y, p.z + 0.5);
      const outer = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), outerMat);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.68), innerMat);
      g.add(outer, inner);
      this.group.add(g);
      this.crystals.push({ id: idx, x: p.x + 0.5, y, z: p.z + 0.5, alive: true, mesh: g, inner, outer });
    });
  }

  /** Destroys an End Crystal if within radius of `(hx, hy, hz)` and returns crystal coordinates for explosion FX. */
  tryHitCrystal(hx: number, hy: number, hz: number, radius = 2.4): { x: number; y: number; z: number } | null {
    for (const c of this.crystals) {
      if (!c.alive) continue;
      if (Math.hypot(c.x - hx, c.y - hy, c.z - hz) <= radius) {
        c.alive = false;
        c.mesh.visible = false;
        return { x: c.x, y: c.y, z: c.z };
      }
    }
    return null;
  }

  /** Damages the Ender Dragon and returns `true` if this blow defeats her. */
  damage(amount: number): boolean {
    if (this.defeated || amount <= 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.hurtFlash = 0.25;
    if (this.health <= 0) {
      this.defeated = true;
      this.dragonGroup.visible = false;
      this.beamLine.visible = false;
      return true;
    }
    return false;
  }

  /** Checks if a ray or melee point hits the Dragon's body/head. */
  hitsDragon(px: number, py: number, pz: number, radius = 4.6): boolean {
    if (this.defeated) return false;
    return this.pos.distanceTo(new THREE.Vector3(px, py, pz)) <= radius;
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    onAttackPlayer: (dmg: number, kbX: number, kbZ: number) => void,
  ) {
    const t = performance.now() * 0.001;
    // Rotate & bob live End Crystals
    for (const c of this.crystals) {
      if (!c.alive) continue;
      c.mesh.position.y = c.y + Math.sin(t * 2.5 + c.id) * 0.35;
      c.outer.rotation.y = t * 1.4 + c.id;
      c.outer.rotation.x = t * 0.9;
      c.inner.rotation.y = -t * 2.1;
    }

    if (this.defeated) return;

    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.phaseTimer -= dt;
    if (this.phaseTimer <= 0) {
      if (this.phase === 'orbit') {
        this.phase = Math.random() < 0.55 ? 'swoop' : 'perch';
        this.phaseTimer = this.phase === 'perch' ? 6.5 : 5.5;
      } else {
        this.phase = 'orbit';
        this.phaseTimer = 7 + Math.random() * 5;
      }
    }

    const target = new THREE.Vector3();
    let speed = 13.5;
    if (this.phase === 'orbit') {
      this.orbitAngle += dt * 0.52;
      target.set(Math.cos(this.orbitAngle) * 28, END_ISLAND_Y + 22 + Math.sin(t * 1.3) * 4, Math.sin(this.orbitAngle) * 28);
    } else if (this.phase === 'swoop') {
      target.set(playerPos.x, Math.max(END_ISLAND_Y + 4, playerPos.y + 2.4), playerPos.z);
      speed = 18;
    } else {
      // Perch low above central fountain so melee players can strike her!
      target.set(0, END_ISLAND_Y + 8.5 + Math.sin(t * 2) * 0.7, 0);
      speed = 11;
    }

    const diff = target.clone().sub(this.pos);
    const dist = diff.length();
    if (dist > 0.25) {
      diff.normalize();
      this.pos.addScaledVector(diff, Math.min(dist, speed * dt));
      const wantYaw = Math.atan2(diff.x, diff.z);
      let dYaw = wantYaw - this.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this.yaw += dYaw * Math.min(1, dt * 4.5);
    }

    // Melee swoop damage when dragon dives close to the player
    const pDist = this.pos.distanceTo(playerPos);
    if (pDist < 4.8 && this.attackCd <= 0) {
      this.attackCd = 1.6;
      const dx = playerPos.x - this.pos.x, dz = playerPos.z - this.pos.z;
      const l = Math.hypot(dx, dz) || 1;
      onAttackPlayer(6, (dx / l) * 11, (dz / l) * 11);
    }

    // Healing beam from closest live End Crystal within 36 blocks
    let nearest: EndCrystal | null = null;
    let bestD = 36;
    for (const c of this.crystals) {
      if (!c.alive) continue;
      const d = Math.hypot(c.x - this.pos.x, c.y - this.pos.y, c.z - this.pos.z);
      if (d < bestD) { bestD = d; nearest = c; }
    }
    if (nearest) {
      this.beamLine.visible = true;
      this.beamPos[0] = this.pos.x; this.beamPos[1] = this.pos.y; this.beamPos[2] = this.pos.z;
      this.beamPos[3] = nearest.x; this.beamPos[4] = nearest.mesh.position.y; this.beamPos[5] = nearest.z;
      (this.beamLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      this.healAcc += dt;
      if (this.healAcc >= 1) {
        this.healAcc = 0;
        this.health = Math.min(this.maxHealth, this.health + 2);
      }
    } else {
      this.beamLine.visible = false;
    }

    // Animate flapping wings, snapping jaw, waving tail, and hurt tint
    this.wingPhase += dt * (this.phase === 'perch' ? 7 : 5.5);
    const flap = Math.sin(this.wingPhase) * 0.58;
    this.wingL.rotation.z = flap;
    this.wingR.rotation.z = -flap;
    this.jaw.rotation.x = 0.14 + Math.abs(Math.sin(t * 3.5)) * 0.24;
    for (let i = 0; i < this.tailSegs.length; i++) {
      this.tailSegs[i].position.y = Math.sin(this.wingPhase - i * 0.45) * 0.22;
      this.tailSegs[i].position.x = Math.cos(t * 2.2 - i * 0.4) * 0.18;
    }
    const flash = this.hurtFlash > 0;
    for (const m of this.bodyMeshes) {
      const mat = m.material as THREE.MeshLambertMaterial;
      if (mat.emissive) mat.emissive.setHex(flash ? 0xaa1144 : 0x000000);
    }

    this.dragonGroup.position.copy(this.pos);
    this.dragonGroup.rotation.y = this.yaw;
  }

  dispose() {
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      for (const one of Array.isArray(mat) ? mat : mat ? [mat] : []) one.dispose();
    });
  }
}
