/**
 * 4.52.2: Oblężenia wioski (1.14 – Najeźdźcy).
 *
 * Czysta logika fal i rozstawienia bez stanu gry: silnik dodaje tylko
 * spawn, komunikaty i powiązanie z efektem Złego Omenu.
 */

/** Ile fal ma oblężenie dla danego poziomu Złego Omenu (1–5 → 3–5 fal). */
export function raidWaves(amplifier: number): number {
  return 3 + Math.min(2, Math.max(0, Math.floor(amplifier)));
}

export interface RaidWaveComp {
  /** Zwykli najeźdźcy z kuszą. */
  pillagers: number;
  /** Ravagery od drugiej fali (jak w Java). */
  ravagers: number;
  /** Chorągiewka pada tylko na ostatniej fali. */
  captain: boolean;
}

export function raidWaveComp(wave: number, total: number): RaidWaveComp {
  return {
    pillagers: 2 + Math.max(1, wave),
    ravagers: wave >= 2 ? 1 : 0,
    captain: wave >= total,
  };
}

/** Punkt na pierścieniu wokół wioski – zawsze w przedziale [rMin, rMax]. */
export function ringPoint(
  cx: number,
  cz: number,
  rMin: number,
  rMax: number,
  rand: () => number = Math.random,
): { x: number; z: number } {
  const ang = rand() * Math.PI * 2;
  const r = rMin + rand() * Math.max(0, rMax - rMin);
  return { x: cx + Math.cos(ang) * r, z: cz + Math.sin(ang) * r };
}

/** Rozstawienie najeźdźców jednej fali wokół celu (wiersz z lekkim rozrzutem). */
export function wavePoints(
  cx: number,
  cz: number,
  count: number,
  radius: number,
  rand: () => number = Math.random,
): { x: number; z: number }[] {
  const points: { x: number; z: number }[] = [];
  for (let i = 0; i < count; i++) {
    const base = (i / Math.max(1, count)) * Math.PI * 2;
    const ang = base + (rand() - 0.5) * 0.8;
    const r = radius * (0.75 + rand() * 0.45);
    points.push({ x: cx + Math.cos(ang) * r, z: cz + Math.sin(ang) * r });
  }
  return points;
}
