/**
 * 3D Minecraft oak-sign / floating nameplate markers for claimed plots.
 *
 * Renders crisp pixelated wooden signs at the entrance corner of Builder City
 * parcels (or center of Survival 16×16 plots) within view distance so every
 * claimed plot clearly displays its custom name, owner, and permission status
 * right in the 3D world.
 */
import * as THREE from 'three';
import { cityPlotStart } from './city';
import { PLOT_SIZE, plotDisplayTitle, plotHasMember, type Plot } from './plots';
import type { World } from './world';

const MAX_DIST = 110;
const MAX_SIGNS = 48;

interface SignEntry {
  sig: string;
  group: THREE.Group;
  texture: THREE.CanvasTexture;
  material: THREE.SpriteMaterial;
  postMat: THREE.MeshBasicMaterial;
  postGeo: THREE.BoxGeometry;
}

function drawPlotSignCanvas(plot: Plot, role: 'owner' | 'trusted' | 'other'): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Authentic Minecraft oak sign planks background
  ctx.fillStyle = '#4a3219';
  ctx.fillRect(0, 0, 320, 112);
  ctx.fillStyle = '#9c7848';
  ctx.fillRect(6, 6, 308, 100);
  // Plank seams & subtle grain
  ctx.fillStyle = '#846339';
  ctx.fillRect(6, 30, 308, 3);
  ctx.fillRect(6, 56, 308, 3);
  ctx.fillRect(6, 82, 308, 3);
  // Darkened inner readability strip
  ctx.fillStyle = 'rgba(20, 14, 8, 0.42)';
  ctx.fillRect(10, 10, 300, 92);
  // Role accent bar on left edge
  ctx.fillStyle = role === 'owner' ? '#55ff55' : role === 'trusted' ? '#55ffff' : '#ffaa00';
  ctx.fillRect(6, 6, 6, 100);

  const title = plotDisplayTitle(plot).slice(0, 24);
  const ownerLine = `Właściciel: ${plot.name.slice(0, 18)}`;
  const count = plot.members?.length ?? 0;
  const subLine =
    role === 'owner'
      ? count > 0 ? `Twoja działka · +${count} upr.` : 'Twoja działka'
      : role === 'trusted'
        ? 'Masz uprawnienia'
        : count > 0 ? `Chroniona · +${count} upr.` : 'Chroniona';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const drawShadowText = (text: string, y: number, font: string, color: string) => {
    ctx.font = font;
    ctx.fillStyle = '#1a1108';
    ctx.fillText(text, 164, y + 2);
    ctx.fillStyle = color;
    ctx.fillText(text, 162, y);
  };

  drawShadowText(title, 31, 'bold 24px monospace', '#ffe866');
  drawShadowText(ownerLine, 62, 'bold 18px monospace', '#ffffff');
  drawShadowText(
    subLine,
    88,
    'bold 16px monospace',
    role === 'owner' ? '#80ff80' : role === 'trusted' ? '#80ffff' : '#ffd27d',
  );

  return canvas;
}

export class PlotSignSystem {
  readonly group = new THREE.Group();
  private entries = new Map<string, SignEntry>();
  private lastAnchorX = Infinity;
  private lastAnchorZ = Infinity;
  private lastKey = '';

  constructor() {
    this.group.name = 'plot-signs';
  }

  /** Reconciles visible 3D plot signs around the player when plots change or player moves. */
  update(
    world: World,
    plots: readonly Plot[],
    ownerHash: string,
    isCity: boolean,
    playerX: number,
    playerZ: number,
    inNether: boolean,
    force = false,
  ) {
    if (inNether || !plots.length) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;

    const moved = Math.hypot(playerX - this.lastAnchorX, playerZ - this.lastAnchorZ) >= 12;
    const listKey = `${isCity ? 'c' : 's'}:${ownerHash}:${plots.length}`;
    if (!force && !moved && listKey === this.lastKey) return;
    this.lastAnchorX = playerX;
    this.lastAnchorZ = playerZ;
    this.lastKey = listKey;

    const wanted = new Map<string, { plot: Plot; wx: number; wz: number; dist: number }>();
    for (const p of plots) {
      // City: place oak sign right at the street-facing entrance corner of the 32×32 plot.
      // Survival: place near the plot's northwest corner so it doesn't obstruct center builds.
      const wx = isCity ? cityPlotStart(p.cx) + 1.5 : p.cx * PLOT_SIZE + 1.5;
      const wz = isCity ? cityPlotStart(p.cz) + 1.5 : p.cz * PLOT_SIZE + 1.5;
      const dist = Math.hypot(wx - playerX, wz - playerZ);
      if (dist <= MAX_DIST) {
        wanted.set(`${p.cx},${p.cz}`, { plot: p, wx, wz, dist });
      }
    }

    // Keep only the closest MAX_SIGNS plots
    const kept = [...wanted.entries()]
      .sort((a, b) => a[1].dist - b[1].dist)
      .slice(0, MAX_SIGNS);
    const keptKeys = new Set(kept.map(([k]) => k));

    // Dispose signs that moved out of range or were released
    for (const [key, entry] of this.entries) {
      if (!keptKeys.has(key)) {
        this.removeEntry(key, entry);
      }
    }

    for (const [key, { plot, wx, wz }] of kept) {
      const role: 'owner' | 'trusted' | 'other' =
        plot.owner === ownerHash ? 'owner' : plotHasMember(plot, ownerHash) ? 'trusted' : 'other';
      const groundY = isCity ? 64 : Math.max(2, world.heightAt(Math.floor(wx), Math.floor(wz)));
      const sig = `${plot.name}|${plot.title ?? ''}|${plot.members?.length ?? 0}|${role}|${groundY}`;
      const existing = this.entries.get(key);
      if (existing && existing.sig === sig) continue;
      if (existing) this.removeEntry(key, existing);

      const canvas = drawPlotSignCanvas(plot, role);
      const texture = new THREE.CanvasTexture(canvas);
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      texture.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: true });
      const sprite = new THREE.Sprite(material);
      sprite.scale.set(2.9, 1.02, 1);
      sprite.position.set(0, 2.35, 0);

      // Subtle wooden sign post beneath the floating oak plaque
      const postGeo = new THREE.BoxGeometry(0.14, 1.75, 0.14);
      const postMat = new THREE.MeshBasicMaterial({ color: 0x6b4c28 });
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(0, 0.88, 0);

      const holder = new THREE.Group();
      holder.position.set(wx, groundY, wz);
      holder.add(post);
      holder.add(sprite);
      this.group.add(holder);

      this.entries.set(key, { sig, group: holder, texture, material, postMat, postGeo });
    }
  }

  private removeEntry(key: string, entry: SignEntry) {
    this.group.remove(entry.group);
    entry.texture.dispose();
    entry.material.dispose();
    entry.postMat.dispose();
    entry.postGeo.dispose();
    this.entries.delete(key);
  }

  dispose() {
    for (const [key, entry] of [...this.entries]) {
      this.removeEntry(key, entry);
    }
  }
}
