import type { Stack } from "./inventory";
import { I, fuelSeconds, isFoodSmeltable, isOreSmeltable, smeltResult, stackLimit } from "./items";

/** Java ordinary furnace: 200 game ticks at 20 ticks per second. */
export const COOK_TIME = 10;

export type FurnaceKind = 'furnace' | 'blast' | 'smoker';

export interface FurnaceState {
  x: number;
  y: number;
  z: number;
  input: Stack | null;
  fuel: Stack | null;
  output: Stack | null;
  burn: number;
  burnMax: number;
  cook: number;
  /** 1.8: 1 = piec stoi w Netherze (osobny klucz, obcy wymiar go nie skasuje). */
  dim?: number;
  /** 4.51: 'blast' (2× ores/debris) or 'smoker' (2× foods); undefined/'furnace' = standard. */
  kind?: FurnaceKind;
}

export function furnaceKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function emptyFurnace(x: number, y: number, z: number, kind: FurnaceKind = 'furnace'): FurnaceState {
  return {
    x,
    y,
    z,
    input: null,
    fuel: null,
    output: null,
    burn: 0,
    burnMax: 0,
    cook: 0,
    ...(kind !== 'furnace' ? { kind } : {}),
  };
}

export function furnaceSmeltFor(id: number, kind: FurnaceKind = 'furnace'): number | null {
  if (kind === 'blast' && !isOreSmeltable(id)) return null;
  if (kind === 'smoker' && !isFoodSmeltable(id)) return null;
  return smeltResult(id);
}

function furnaceSmeltResult(f: FurnaceState): number | null {
  if (!f.input || f.input.count <= 0) return null;
  return furnaceSmeltFor(f.input.id, f.kind ?? 'furnace');
}

/** Advance by elapsed seconds, splitting at fuel and recipe boundaries.
 * Never discard the fraction of a frame after completing an item; one coal
 * must cook eight items both at 30/60 FPS and in a batched time step.
 * Saves retain the existing normalized cook fraction and remaining burn time.
 */
export function tickFurnace(f: FurnaceState, dt: number): boolean {
  if (!Number.isFinite(dt) || dt <= 0) return f.burn > 0;
  const cookTime = f.kind === 'blast' || f.kind === 'smoker' ? COOK_TIME / 2 : COOK_TIME;
  const burnRate = f.kind === 'blast' || f.kind === 'smoker' ? 2 : 1;
  let remaining = dt;
  const epsilon = 1e-10;
  while (remaining > epsilon) {
    const result = furnaceSmeltResult(f);
    const canOut =
      result != null &&
      (!f.output ||
        (f.output.id === result && f.output.count < stackLimit(result)));
    if (f.burn <= epsilon) {
      f.burn = 0;
      const duration = f.fuel && f.fuel.count > 0 ? fuelSeconds(f.fuel.id) : 0;
      if (canOut && duration > 0 && f.fuel) {
        f.burn = f.burnMax = duration / burnRate;
        // Lava is a fuel with a container remainder, not a disappearing bucket.
        if (f.fuel.id === I.LAVA_BUCKET) f.fuel = { id: I.BUCKET, count: 1 };
        else if (--f.fuel.count <= 0) f.fuel = null;
      } else {
        // Unlit Java furnaces lose two cooking ticks per elapsed game tick.
        f.cook = Math.max(0, f.cook - (remaining * 2) / cookTime);
        break;
      }
    }
    if (!canOut) {
      f.cook = 0;
      f.burn = Math.max(0, f.burn - remaining);
      break;
    }
    const elapsed = Math.min(
      remaining,
      f.burn,
      Math.max(0, (1 - f.cook) * cookTime),
    );
    f.burn = Math.max(0, f.burn - elapsed);
    f.cook += elapsed / cookTime;
    remaining -= elapsed;
    if (f.cook >= 1 - epsilon && f.input && result != null) {
      f.cook = 0;
      if (--f.input.count <= 0) f.input = null;
      if (!f.output) f.output = { id: result, count: 1 };
      else f.output.count++;
    }
  }
  if (f.burn < epsilon) f.burn = 0;
  return f.burn > 0;
}
