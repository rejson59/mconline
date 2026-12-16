/**
 * 3D Minecraft-style jagged lightning bolt renderer for thunderstorms.
 *
 * Spawns vertical bright cyan-white multi-segment bolts from cloud level down to
 * the terrain surface, fading cleanly over ~0.45 s with proper GPU disposal.
 */
import * as THREE from 'three';

interface Bolt {
  group: THREE.Group;
  materials: THREE.MeshBasicMaterial[];
  geometries: THREE.BufferGeometry[];
  age: number;
  maxAge: number;
}

export class LightningSystem {
  readonly group = new THREE.Group();
  private bolts: Bolt[] = [];

  constructor() {
    this.group.name = 'lightning-bolts';
  }

  /** Spawns a jagged vertical lightning bolt at world coordinates `(x, groundY, z)`. */
  strike(x: number, groundY: number, z: number, skyY = groundY + 68) {
    const holder = new THREE.Group();
    const materials: THREE.MeshBasicMaterial[] = [];
    const geometries: THREE.BufferGeometry[] = [];

    const coreMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 1, depthWrite: false });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x8cc8ff, transparent: true, opacity: 0.48, depthWrite: false });
    materials.push(coreMat, glowMat);

    const segments = 9;
    const totalH = Math.max(24, skyY - groundY);
    const segH = totalH / segments;
    let curX = x;
    let curZ = z;

    for (let i = 0; i < segments; i++) {
      const y0 = groundY + i * segH;
      const jitter = i === 0 ? 0 : 1.45;
      const nx = curX + (Math.random() - 0.5) * jitter * 2;
      const nz = curZ + (Math.random() - 0.5) * jitter * 2;
      const mx = (curX + nx) * 0.5;
      const mz = (curZ + nz) * 0.5;
      const dx = nx - curX;
      const dz = nz - curZ;
      const len = Math.hypot(dx, segH, dz);

      const coreGeo = new THREE.BoxGeometry(0.32, len + 0.3, 0.32);
      const glowGeo = new THREE.BoxGeometry(0.95, len + 0.35, 0.95);
      geometries.push(coreGeo, glowGeo);

      const core = new THREE.Mesh(coreGeo, coreMat);
      const glow = new THREE.Mesh(glowGeo, glowMat);
      const segGroup = new THREE.Group();
      segGroup.position.set(mx, y0 + segH * 0.5, mz);
      segGroup.rotation.set(Math.atan2(dz, segH), 0, -Math.atan2(dx, segH));
      segGroup.add(glow, core);
      holder.add(segGroup);

      curX = nx;
      curZ = nz;
    }

    this.group.add(holder);
    this.bolts.push({ group: holder, materials, geometries, age: 0, maxAge: 0.45 });
  }

  update(dt: number) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.age += dt;
      if (b.age >= b.maxAge) {
        this.removeBolt(i);
        continue;
      }
      const t = b.age / b.maxAge;
      // Classic Minecraft double-flicker fade
      const flicker = t < 0.25 ? 1 : t < 0.38 ? 0.25 : t < 0.55 ? 0.95 : Math.max(0, (1 - t) / 0.45);
      b.materials[0].opacity = flicker;
      b.materials[1].opacity = flicker * 0.48;
    }
  }

  get activeCount(): number {
    return this.bolts.length;
  }

  private removeBolt(index: number) {
    const b = this.bolts[index];
    this.group.remove(b.group);
    for (const g of b.geometries) g.dispose();
    for (const m of b.materials) m.dispose();
    this.bolts.splice(index, 1);
  }

  dispose() {
    while (this.bolts.length) this.removeBolt(this.bolts.length - 1);
  }
}
