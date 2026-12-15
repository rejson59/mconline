import * as THREE from 'three';

/**
 * 3D extruded Minecraft-style voxel clouds ("Fancy Clouds").
 *
 * Uses a seamless toroidal cellular cloud pattern extruded into 4-block-thick
 * prisms with directional face shading (bright top, soft sides, shaded belly).
 * Zero per-frame geometry rebuilds: the mesh snaps seamlessly on cell steps as
 * the camera moves and wind drifts overhead.
 */

const CELL_SIZE = 14;
const CLOUD_THICKNESS = 4.2;
const GRID_N = 44; // 44 * 14 = 616 blocks across
const PATTERN_N = 32; // seamless tileable pattern period

function hash2(x: number, z: number, seed: number): number {
  let h = (x * 374761393 + z * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth periodic 2D value noise on a [0, period) torus. */
function periodicNoise(x: number, z: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const mod = (n: number) => ((n % period) + period) % period;
  const x0 = mod(xi), x1 = mod(xi + 1);
  const z0 = mod(zi), z1 = mod(zi + 1);
  const a = hash2(x0, z0, seed);
  const b = hash2(x1, z0, seed);
  const c = hash2(x0, z1, seed);
  const d = hash2(x1, z1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function buildPattern(seed: number, threshold: number): Uint8Array {
  const grid = new Uint8Array(PATTERN_N * PATTERN_N);
  for (let z = 0; z < PATTERN_N; z++) {
    for (let x = 0; x < PATTERN_N; x++) {
      // Two octaves of periodic FBM create realistic clustered blocky cloud banks.
      const n1 = periodicNoise(x * 0.25, z * 0.25, PATTERN_N / 4, seed);
      const n2 = periodicNoise(x * 0.5, z * 0.5, PATTERN_N / 2, seed + 17);
      const value = n1 * 0.72 + n2 * 0.28;
      grid[z * PATTERN_N + x] = value > threshold ? 1 : 0;
    }
  }
  return grid;
}

function buildVoxelCloudGeometry(pattern: Uint8Array): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const ind: number[] = [];
  const half = GRID_N / 2;
  const halfDist = half * CELL_SIZE;
  const filled = (gx: number, gz: number) => {
    const px = ((gx % PATTERN_N) + PATTERN_N) % PATTERN_N;
    const pz = ((gz % PATTERN_N) + PATTERN_N) % PATTERN_N;
    return pattern[pz * PATTERN_N + px] === 1;
  };

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    shade: number,
  ) => {
    const base = pos.length / 3;
    pos.push(...p0, ...p1, ...p2, ...p3);
    for (let i = 0; i < 4; i++) col.push(shade, shade, shade);
    ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let gz = -half; gz < half; gz++) {
    for (let gx = -half; gx < half; gx++) {
      if (!filled(gx, gz)) continue;
      // Circular outer clip so cloud edges stay softly rounded against fog.
      const cx = (gx + 0.5) * CELL_SIZE;
      const cz = (gz + 0.5) * CELL_SIZE;
      if (cx * cx + cz * cz > halfDist * halfDist) continue;

      const x0 = gx * CELL_SIZE, x1 = x0 + CELL_SIZE;
      const z0 = gz * CELL_SIZE, z1 = z0 + CELL_SIZE;
      const y0 = 0, y1 = CLOUD_THICKNESS;

      // Top face (brightest)
      pushQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 1.0);
      // Bottom face (soft belly shadow)
      pushQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0.74);

      // Only emit perimeter side faces where neighbor cell is empty.
      if (!filled(gx - 1, gz)) pushQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], 0.84);
      if (!filled(gx + 1, gz)) pushQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 0.84);
      if (!filled(gx, gz - 1)) pushQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0.91);
      if (!filled(gx, gz + 1)) pushQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0.91);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(ind);
  geo.computeBoundingSphere();
  return geo;
}

export class VoxelCloudLayer {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  private readonly geometry: THREE.BufferGeometry;
  private readonly period = PATTERN_N * CELL_SIZE;

  constructor(seed = 0x5eed1, threshold = 0.58) {
    this.geometry = buildVoxelCloudGeometry(buildPattern(seed, threshold));
    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.84,
      depthWrite: true,
      fog: true,
      side: THREE.FrontSide,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -3;
  }

  update(camX: number, camZ: number, altitude: number, drift: number, color: [number, number, number], opacity: number) {
    const period = this.period;
    const mod = (v: number) => ((v % period) + period) % period;
    // Snap the mesh onto the exact world-aligned pattern grid while smoothly sliding by drift.
    const snapX = Math.floor((camX + drift) / period) * period - drift;
    const snapZ = Math.floor(camZ / period) * period;
    // Keep mesh centered within +-period/2 of the camera on both axes.
    const offsetX = camX - snapX > period * 0.5 ? snapX + period : camX - snapX < -period * 0.5 ? snapX - period : snapX;
    const offsetZ = camZ - snapZ > period * 0.5 ? snapZ + period : camZ - snapZ < -period * 0.5 ? snapZ - period : snapZ;
    void mod;
    this.mesh.position.set(offsetX, altitude, offsetZ);
    this.material.color.setRGB(color[0], color[1], color[2]);
    this.material.opacity = Math.min(0.92, opacity * 1.05);
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
