import * as THREE from 'three';
import { IS_SOLID, collisionBoxesAt, isWater } from './blocks';
import type { World } from './world';

export interface ShadowCaster {
  x: number;
  y: number;
  z: number;
  /** Base shadow radius in world blocks (e.g. 0.45 for player, 0.22 for item drop). */
  radius: number;
  /** Maximum shadow darkness 0..1 (scaled by height above ground). */
  strength?: number;
}

const MAX_SHADOWS = 192;
const MAX_CAST_DEPTH = 6;

function makeShadowTexture(): THREE.Texture {
  if (typeof document === 'undefined') {
    const data = new Uint8Array([0, 0, 0, 128]);
    const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return tex;
  }
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const data = new Uint8Array([0, 0, 0, 128]);
    const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return tex;
  }
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.46)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(0.85, 'rgba(0, 0, 0, 0.08)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Finds the highest walkable solid surface directly below (x, y, z) within
 * MAX_CAST_DEPTH blocks. Returns null when hovering over water, lava, or void.
 */
export function findShadowSurface(world: World, x: number, y: number, z: number): number | null {
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  const startY = Math.floor(y + 0.05);
  for (let dy = 0; dy <= MAX_CAST_DEPTH; dy++) {
    const by = startY - dy;
    if (by < 0) return null;
    const id = world.peekBlock(bx, by, bz);
    if (id === 0) continue;
    if (isWater(id)) return null;
    const boxes = collisionBoxesAt(world, bx, by, bz);
    if (boxes && boxes.length) {
      let top = -Infinity;
      const lx = x - bx, lz = z - bz;
      for (let i = 0; i < boxes.length; i += 6) {
        if (lx >= boxes[i] - 0.35 && lx <= boxes[i + 3] + 0.35 && lz >= boxes[i + 2] - 0.35 && lz <= boxes[i + 5] + 0.35) {
          if (boxes[i + 4] > top) top = boxes[i + 4];
        }
      }
      if (top > -Infinity) {
        const surface = by + top;
        if (surface <= y + 0.12) return surface;
      }
      continue;
    }
    if (IS_SOLID[id]) {
      const surface = by + 1;
      if (surface <= y + 0.12) return surface;
    }
  }
  return null;
}

/**
 * Single-draw-call projected soft blob shadow system for mobs, remote players,
 * and dropped items. Zero shadow-map overhead; smoothly shrinks and fades with
 * altitude above the ground surface.
 */
export class BlobShadowSystem {
  readonly mesh: THREE.InstancedMesh;
  private readonly geo: THREE.PlaneGeometry;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly tex: THREE.Texture;
  private readonly dummy = new THREE.Object3D();

  constructor(maxInstances = MAX_SHADOWS) {
    this.geo = new THREE.PlaneGeometry(2, 2);
    this.geo.rotateX(-Math.PI / 2);
    this.tex = makeShadowTexture();
    this.mat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, maxInstances);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  update(world: World, casters: readonly ShadowCaster[], daylight = 1) {
    const cap = this.mesh.instanceMatrix.count;
    // Soften shadows slightly at night so blobs never look darker than pitch-black ground.
    this.mat.opacity = 0.45 + Math.max(0, Math.min(1, daylight)) * 0.52;
    let count = 0;
    const dummy = this.dummy;
    for (let i = 0; i < casters.length && count < cap; i++) {
      const c = casters[i];
      if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.z)) continue;
      const surface = findShadowSurface(world, c.x, c.y, c.z);
      if (surface === null) continue;
      const height = Math.max(0, c.y - surface);
      if (height >= MAX_CAST_DEPTH) continue;
      const falloff = 1 - height / MAX_CAST_DEPTH;
      const strength = c.strength ?? 1;
      const radius = c.radius * (0.45 + 0.55 * falloff) * Math.sqrt(Math.max(0.2, strength));
      if (radius < 0.06) continue;
      dummy.position.set(c.x, surface + 0.015, c.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(radius, 1, radius);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(count++, dummy.matrix);
    }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (count > 0) this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.tex.dispose();
  }
}
