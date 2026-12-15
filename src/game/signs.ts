/**
 * Placeable custom wooden signs (4 lines of text per block) with crisp 3D
 * front/back canvas plaques and save/multiplayer serialization.
 */
import * as THREE from 'three';
import { B } from './blocks';

export type SignLines = [string, string, string, string];

export interface SignRecord {
  x: number;
  y: number;
  z: number;
  d: 'o' | 'n' | 'e';
  lines: SignLines;
}

export function sanitizeSignLines(raw: readonly unknown[] | undefined | null): SignLines {
  const out: SignLines = ['', '', '', ''];
  if (!Array.isArray(raw)) return out;
  for (let i = 0; i < 4; i++) {
    out[i] = String(raw[i] ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .slice(0, 18);
  }
  return out;
}

export function signKey(d: 'o' | 'n' | 'e', x: number, y: number, z: number): string {
  return `${d}:${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
}

interface SignOverlay {
  key: string;
  sig: string;
  group: THREE.Group;
  tex: THREE.CanvasTexture;
  mat: THREE.MeshBasicMaterial;
}

function paintSignTextTexture(lines: SignLines): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ys = [24, 52, 80, 108];
    for (let i = 0; i < 4; i++) {
      const txt = lines[i].trim();
      if (!txt) continue;
      ctx.fillStyle = 'rgba(255, 240, 210, 0.35)';
      ctx.fillText(txt, 129, ys[i] + 1);
      ctx.fillStyle = '#1b1106';
      ctx.fillText(txt, 128, ys[i]);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CustomSignSystem {
  readonly group = new THREE.Group();
  private records = new Map<string, SignRecord>();
  private overlays = new Map<string, SignOverlay>();
  private planeGeo = new THREE.PlaneGeometry(14 / 16 - 0.03, 8 / 16 - 0.03);
  private activeDim: 'o' | 'n' | 'e' = 'o';

  constructor() {
    this.group.name = 'custom-signs';
  }

  get(d: 'o' | 'n' | 'e', x: number, y: number, z: number): SignLines {
    const rec = this.records.get(signKey(d, x, y, z));
    return rec ? [...rec.lines] as SignLines : ['', '', '', ''];
  }

  set(d: 'o' | 'n' | 'e', x: number, y: number, z: number, lines: readonly unknown[]): SignRecord {
    const clean = sanitizeSignLines(lines);
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const rec: SignRecord = { d, x: ix, y: iy, z: iz, lines: clean };
    const k = signKey(d, ix, iy, iz);
    this.records.set(k, rec);
    if (d === this.activeDim) this.rebuildOverlay(k, rec);
    return rec;
  }

  remove(d: 'o' | 'n' | 'e', x: number, y: number, z: number) {
    const k = signKey(d, x, y, z);
    this.records.delete(k);
    this.disposeOverlay(k);
  }

  setDimension(d: 'o' | 'n' | 'e') {
    if (this.activeDim === d) return;
    this.activeDim = d;
    for (const k of [...this.overlays.keys()]) this.disposeOverlay(k);
    for (const [k, rec] of this.records) {
      if (rec.d === d) this.rebuildOverlay(k, rec);
    }
  }

  /** Prune overlays whose underlying block is no longer OAK_SIGN (e.g. broken by explosion or peer). */
  syncWithWorld(world: { peekBlock(x: number, y: number, z: number): number }, px: number, pz: number) {
    for (const [k, rec] of this.records) {
      if (rec.d !== this.activeDim) continue;
      const dx = rec.x - px, dz = rec.z - pz;
      const near = dx * dx + dz * dz <= 56 * 56;
      const ov = this.overlays.get(k);
      if (near && world.peekBlock(rec.x, rec.y, rec.z) === B.AIR) {
        this.records.delete(k);
        this.disposeOverlay(k);
        continue;
      }
      if (ov) ov.group.visible = near;
    }
  }

  serialize(): SignRecord[] {
    return [...this.records.values()].map((r) => ({ ...r, lines: [...r.lines] as SignLines }));
  }

  deserialize(list: unknown) {
    for (const k of [...this.overlays.keys()]) this.disposeOverlay(k);
    this.records.clear();
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Partial<SignRecord>;
      if (!Number.isFinite(r.x) || !Number.isFinite(r.y) || !Number.isFinite(r.z)) continue;
      const dim = r.d === 'n' ? 'n' : r.d === 'e' ? 'e' : 'o';
      this.set(dim, r.x!, r.y!, r.z!, r.lines ?? ['', '', '', '']);
    }
  }

  private rebuildOverlay(k: string, rec: SignRecord) {
    const sig = rec.lines.join('\n');
    const existing = this.overlays.get(k);
    if (existing && existing.sig === sig) return;
    this.disposeOverlay(k);
    if (!rec.lines.some((l) => l.trim().length > 0)) return;

    const tex = paintSignTextTexture(rec.lines);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const g = new THREE.Group();
    g.position.set(rec.x + 0.5, rec.y + 12 / 16, rec.z + 0.5);

    const front = new THREE.Mesh(this.planeGeo, mat);
    front.position.set(0, 0, 1.32 / 16);
    const back = new THREE.Mesh(this.planeGeo, mat);
    back.position.set(0, 0, -1.32 / 16);
    back.rotation.y = Math.PI;
    g.add(front, back);

    this.group.add(g);
    this.overlays.set(k, { key: k, sig, group: g, tex, mat });
  }

  private disposeOverlay(k: string) {
    const ov = this.overlays.get(k);
    if (!ov) return;
    this.group.remove(ov.group);
    ov.tex.dispose();
    ov.mat.dispose();
    this.overlays.delete(k);
  }

  dispose() {
    for (const k of [...this.overlays.keys()]) this.disposeOverlay(k);
    this.records.clear();
    this.planeGeo.dispose();
  }
}
