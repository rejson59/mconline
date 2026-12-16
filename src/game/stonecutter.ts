/**
 * 4.51: Stonecutter 1:1 cutting recipes & Smithing Table Netherite upgrade rules.
 */
import { B } from './blocks';
import { I, netheriteUpgradeFor } from './items';
import type { Stack } from './inventory';

export interface StonecutterRecipe {
  input: number;
  output: number;
  count: number;
}

export const STONECUTTER_RECIPES: StonecutterRecipe[] = [
  // Stone
  { input: B.STONE, output: B.STONE_SLAB, count: 2 },
  { input: B.STONE, output: B.STONE_BRICKS, count: 1 },
  { input: B.STONE, output: B.STONE_BRICK_STAIRS_N, count: 1 },
  { input: B.STONE, output: B.CHISELED_STONE_BRICKS, count: 1 },
  { input: B.STONE, output: B.SMOOTH_STONE, count: 1 },
  // Cobblestone
  { input: B.COBBLE, output: B.COBBLE_SLAB, count: 2 },
  { input: B.COBBLE, output: B.COBBLE_STAIRS_N, count: 1 },
  { input: B.COBBLE, output: B.MOSSY, count: 1 },
  // Stone Bricks
  { input: B.STONE_BRICKS, output: B.STONE_SLAB, count: 2 },
  { input: B.STONE_BRICKS, output: B.STONE_BRICK_STAIRS_N, count: 1 },
  { input: B.STONE_BRICKS, output: B.CHISELED_STONE_BRICKS, count: 1 },
  { input: B.STONE_BRICKS, output: B.CRACKED_STONE_BRICKS, count: 1 },
  // Bricks
  { input: B.BRICK, output: B.BRICK_SLAB, count: 2 },
  { input: B.BRICK, output: B.BRICK_STAIRS_N, count: 1 },
  // Sandstone
  { input: B.SANDSTONE, output: B.SANDSTONE_SLAB, count: 2 },
  { input: B.SANDSTONE, output: B.SANDSTONE_STAIRS_N, count: 1 },
  // Nether Bricks
  { input: B.NETHER_BRICKS, output: B.NETHER_BRICK_SLAB, count: 2 },
  { input: B.NETHER_BRICKS, output: B.NETHER_BRICK_STAIRS_N, count: 1 },
  // Quartz
  { input: B.QUARTZ_BLOCK, output: B.QUARTZ_SLAB, count: 2 },
  { input: B.QUARTZ_BLOCK, output: B.QUARTZ_STAIRS_N, count: 1 },
  { input: B.QUARTZ_BLOCK, output: B.QUARTZ_PILLAR, count: 1 },
  // Deepslate / Blackstone / Copper
  { input: B.DEEPSLATE, output: B.COBBLED_DEEPSLATE, count: 1 },
  { input: B.DEEPSLATE, output: B.DEEPSLATE_BRICKS, count: 1 },
  { input: B.COBBLED_DEEPSLATE, output: B.DEEPSLATE_BRICKS, count: 1 },
  { input: B.BLACKSTONE, output: B.BASALT, count: 1 },
];

export function stonecutterOptionsFor(inputId: number): StonecutterRecipe[] {
  return STONECUTTER_RECIPES.filter((r) => r.input === inputId);
}

/** Upgrades a Diamond tool/armor stack using a Netherite Ingot, preserving enchantments & custom name. */
export function smithingPreview(base: Stack | null, ingot: Stack | null): Stack | null {
  if (!base || !ingot || ingot.id !== I.NETHERITE_INGOT || ingot.count < 1) return null;
  const target = netheriteUpgradeFor(base.id);
  if (target == null) return null;
  return {
    id: target,
    count: 1,
    ...(base.ench ? { ench: { ...base.ench } } : {}),
    ...(base.name ? { name: base.name } : {}),
  };
}
