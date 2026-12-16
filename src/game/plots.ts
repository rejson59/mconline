import { cityBuildable, cityCell } from './city';

export interface PlotMember {
  hash: string;
  name: string;
}

export interface Plot {
  cx: number;
  cz: number;
  owner: string;
  /** Owner's display username. */
  name: string;
  /** Optional custom title assigned by the owner (up to 32 chars). */
  title?: string;
  /** Players granted build/chest permissions on this plot. */
  members?: PlotMember[];
}

export const PLOT_SIZE = 16;
export const PLOT_LIMIT = 4;
const KEY = 'blockcraft-plot-key-v1';

/** Human-friendly title for a plot, falling back to "Działka <owner>". */
export function plotDisplayTitle(plot: Plot): string {
  const custom = plot.title?.trim();
  return custom ? custom : `Działka ${plot.name}`;
}

/** True when `hash` is listed among trusted members of `plot`. */
export function plotHasMember(plot: Plot | undefined, hash: string): boolean {
  if (!plot || !hash || !Array.isArray(plot.members)) return false;
  return plot.members.some((m) => m.hash === hash);
}

/** This capability is private. Never put it in presence, chat, exports or URLs. */
export function plotKey(): string {
  const saved = localStorage.getItem(KEY);
  if (saved && /^[a-f0-9]{64}$/.test(saved)) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const key = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(KEY, key); // Fail closed if persistent ownership is unavailable.
  return key;
}

function sanitizeMembers(raw: unknown): PlotMember[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: PlotMember[] = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') continue;
    const rec = m as Record<string, unknown>;
    if (typeof rec.hash !== 'string' || !/^[a-f0-9]{64}$/.test(rec.hash)) continue;
    if (typeof rec.name !== 'string' || !rec.name.trim()) continue;
    if (seen.has(rec.hash)) continue;
    seen.add(rec.hash);
    out.push({ hash: rec.hash, name: rec.name.trim().slice(0, 20) });
  }
  return out;
}

export class PlotAccess {
  constructor(readonly city = false) {}
  owner = '';
  revision = 0;
  private signature = '';
  ready = false;
  private plots = new Map<string, Plot>();

  update(owner: string, rows: Plot[]) {
    if (!/^[a-f0-9]{64}$/.test(owner) || !Array.isArray(rows)) throw new Error('Nieprawidłowa lista działek.');
    const next = new Map<string, Plot>();
    for (const p of rows) {
      if (!Number.isInteger(p.cx) || !Number.isInteger(p.cz) || !/^[a-f0-9]{64}$/.test(p.owner) || typeof p.name !== 'string') {
        throw new Error('Nieprawidłowa działka.');
      }
      const cleanTitle = typeof p.title === 'string' ? p.title.trim().slice(0, 32) : '';
      const members = sanitizeMembers(p.members);
      const entry: Plot = { cx: p.cx, cz: p.cz, owner: p.owner, name: p.name };
      if (cleanTitle) entry.title = cleanTitle;
      if (members.length) entry.members = members;
      next.set(`${p.cx},${p.cz}`, entry);
    }
    const signature = JSON.stringify([...next.entries()].sort());
    if (signature !== this.signature) { this.revision++; this.signature = signature; }
    this.owner = owner; this.plots = next; this.ready = true;
  }

  at(x: number, z: number): Plot | undefined {
    if (this.city && !cityBuildable(x, z)) return undefined;
    return this.plots.get(`${(this.city ? cityCell(x) : Math.floor(x / PLOT_SIZE))},${(this.city ? cityCell(z) : Math.floor(z / PLOT_SIZE))}`);
  }

  atCell(cx: number, cz: number): Plot | undefined {
    return this.plots.get(`${cx},${cz}`);
  }

  isOwner(plot: Plot | undefined): boolean {
    return !!plot && !!this.owner && plot.owner === this.owner;
  }

  isTrusted(plot: Plot | undefined): boolean {
    return !!plot && !!this.owner && plot.owner !== this.owner && plotHasMember(plot, this.owner);
  }

  canEditPlot(plot: Plot | undefined): boolean {
    return !!plot && !!this.owner && (plot.owner === this.owner || plotHasMember(plot, this.owner));
  }

  canEdit(x: number, z: number, dimension: 'o' | 'n'): boolean {
    if (this.city) return this.ready && dimension === 'o' && cityBuildable(x, z) && this.canEditPlot(this.at(x, z));
    const plot = this.at(x, z);
    return this.ready && (dimension === 'n' || !plot || this.canEditPlot(plot));
  }

  canFlow(x: number, z: number, nx: number, nz: number): boolean {
    if (this.city) return this.canEdit(x, z, 'o') && this.canEdit(nx, nz, 'o');
    return this.ready && this.at(x, z)?.owner === this.at(nx, nz)?.owner;
  }

  own(): Plot[] {
    return [...this.plots.values()].filter(p => p.owner === this.owner);
  }

  trusted(): Plot[] {
    return [...this.plots.values()].filter(p => p.owner !== this.owner && plotHasMember(p, this.owner));
  }

  all(): Plot[] {
    return [...this.plots.values()].sort((a, b) => {
      const rank = (p: Plot) => (p.owner === this.owner ? 0 : plotHasMember(p, this.owner) ? 1 : 2);
      const dr = rank(a) - rank(b);
      if (dr !== 0) return dr;
      const byOwner = a.name.localeCompare(b.name, 'pl');
      return byOwner !== 0 ? byOwner : a.cx - b.cx || a.cz - b.cz;
    });
  }
}
