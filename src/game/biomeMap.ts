import * as THREE from 'three';
import { biomeTintFor, type World } from './world';

/**
 * GPU-sampled smooth world-space biome tint field (64×64 texels × 4 blocks = 256×256 blocks).
 *
 * Encodes RGB multipliers in [0, 2) as uint8 (val * 128) with LinearFilter so
 * grass, foliage, and water blend continuously across biome boundaries in the
 * fragment shader with zero vertex-buffer overhead and identical appearance on
 * sync and async worker meshes.
 */
const SIZE = 64;
const STEP = 4; // world blocks per texel -> 256×256 block coverage
const SPAN = SIZE * STEP;

export interface BiomeFieldUniforms {
  foliage: THREE.DataTexture;
  water: THREE.DataTexture;
  /** (originX, originZ, 1 / span) */
  bounds: THREE.Vector3;
  /** 1 in Overworld normal terrain, 0 in Nether/flat (neutral white). */
  enabled: { value: number };
}

export class BiomeTintField {
  private readonly foliageData = new Uint8Array(SIZE * SIZE * 4);
  private readonly waterData = new Uint8Array(SIZE * SIZE * 4);
  readonly foliageTex: THREE.DataTexture;
  readonly waterTex: THREE.DataTexture;
  readonly bounds = new THREE.Vector3(-SPAN / 2, -SPAN / 2, 1 / SPAN);
  readonly enabled = { value: 0 };
  private centerX = Number.NaN;
  private centerZ = Number.NaN;
  private lastWorld: World | null = null;

  constructor() {
    const make = (buf: Uint8Array) => {
      for (let i = 0; i < buf.length; i += 4) {
        buf[i] = 128; buf[i + 1] = 128; buf[i + 2] = 128; buf[i + 3] = 255;
      }
      const tex = new THREE.DataTexture(buf, SIZE, SIZE, THREE.RGBAFormat);
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      return tex;
    };
    this.foliageTex = make(this.foliageData);
    this.waterTex = make(this.waterData);
  }

  get uniforms(): BiomeFieldUniforms {
    return {
      foliage: this.foliageTex,
      water: this.waterTex,
      bounds: this.bounds,
      enabled: this.enabled,
    };
  }

  /** Refreshes the 64×64 climate LUT only when the world changes or the player moves >24 blocks. */
  update(world: World, playerX: number, playerZ: number, nether: boolean) {
    if (nether || world.flat) {
      this.enabled.value = 0;
      this.lastWorld = world;
      return;
    }
    this.enabled.value = 1;
    const snapX = Math.floor(playerX / (STEP * 4)) * (STEP * 4);
    const snapZ = Math.floor(playerZ / (STEP * 4)) * (STEP * 4);
    if (
      this.lastWorld === world &&
      Math.abs(snapX - this.centerX) <= 24 &&
      Math.abs(snapZ - this.centerZ) <= 24
    ) {
      return;
    }
    this.lastWorld = world;
    this.centerX = snapX;
    this.centerZ = snapZ;
    const ox = snapX - SPAN / 2;
    const oz = snapZ - SPAN / 2;
    this.bounds.set(ox, oz, 1 / SPAN);
    const fBuf = this.foliageData;
    const wBuf = this.waterData;
    const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 128)));
    for (let tz = 0; tz < SIZE; tz++) {
      const wz = oz + (tz + 0.5) * STEP;
      for (let tx = 0; tx < SIZE; tx++) {
        const wx = ox + (tx + 0.5) * STEP;
        const b = world.surface(wx, wz).biome;
        const f = biomeTintFor(b, 'grass');
        const w = biomeTintFor(b, 'water');
        const o = (tz * SIZE + tx) * 4;
        fBuf[o] = clampByte(f[0]);
        fBuf[o + 1] = clampByte(f[1]);
        fBuf[o + 2] = clampByte(f[2]);
        fBuf[o + 3] = 255;
        wBuf[o] = clampByte(w[0]);
        wBuf[o + 1] = clampByte(w[1]);
        wBuf[o + 2] = clampByte(w[2]);
        wBuf[o + 3] = 255;
      }
    }
    this.foliageTex.needsUpdate = true;
    this.waterTex.needsUpdate = true;
  }

  dispose() {
    this.foliageTex.dispose();
    this.waterTex.dispose();
  }
}
