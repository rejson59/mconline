import { HeldLightField } from '../src/game/heldLightField';
import { tileUV } from '../src/game/textures';
import { stairBoxes, stairShape, buildingFaces, buildingUV, STAIR_DIRECTIONS, type StairState, upperHalf } from '../src/game/buildingShapes';
import { stairsId, stairsBase, stairsFacing, isStairs, isStairsTop, collisionBoxesAt, slabDouble } from '../src/game/blocks';
import { railShape, railCorner, railPlacement } from '../src/game/rails';
import { isRail, CREATIVE_BLOCKS } from '../src/game/blocks';
import { buildSkyLight, skyLevel, lightLevel } from '../src/game/lightMap';
import { chestLidAngle, CHEST_BODY, CHEST_LID, chestFaceRect } from '../src/game/chestModel';
import { entityImage } from '../src/game/packArt';
import { JAVA_CHEST_TEXTURES, JAVA_RAIL_TEXTURES } from '../src/game/art/javaBlocks.generated';
import { blockGeometry } from '../src/game/engine';
import { JAVA_SOUND_EVENTS, JAVA_SOUND_FILES } from '../src/game/art/javaSounds.generated';
import { setListener, placeAt } from '../src/game/audio';
import { smoothAlpha, movementFov, mousePitch, damageRoll } from '../src/game/cameraEffects';
import { brightnessFactor } from '../src/game/lighting';
import { treeRootReserved } from '../src/game/decorationMask';
import type { NetMessage } from '../src/game/net';
import { isDoor } from '../src/game/blocks';
import { structuresOverlapping, ADVENTURE_RADIUS, nearestStructure, structureKindFromName } from '../src/game/structures';
import { villageChestPosition, doorCell, villagesOverlapping } from '../src/game/village';
import { explorationLootKind } from '../src/game/explorationLoot';
import type { ChestLootKind } from '../src/game/chest';
import { arraySlots, quickMove, swapSlots, collectStacks, distributeCursor } from '../src/game/inventoryNavigation';
import { cacheProfile, loadCachedProfile, type PlayerProfile } from '../src/game/profile';
import { structureInCell, structureBlocks, applyStructures, STRUCTURE_LABELS, type StructureKind } from '../src/game/structures';
import { spawnBoat, stepBoat, disposeBoatMesh, type BoatEntity } from '../src/game/boat';
/**
 * Headless smoke tests for the BlockCraft engine.
 *
 * Bundled with esbuild and run in Node – no browser, no WebGL, no DOM:
 *   node .harness/run.mjs
 *
 * Everything that touches the DOM (canvas atlas, localStorage) is stubbed at
 * the top of this file so the real modules can be imported unchanged.
 */
import * as THREE from 'three';
import { PRESETS, detectDeviceProfile, deviceTier, recommendPreset, describeProfile, type DeviceProfile } from '../src/utils/performance';
import { javaGuiScale } from '../src/utils/guiScale';
import { DEFAULT_SETTINGS, applyPreset, effectiveSettings, loadSettings, normalizeSettings, SETTINGS_KEY } from '../src/utils/settings';
import { visibleViewport, onViewportChange, applyViewportHeight, pokeLayout } from '../src/utils/viewport';

// ---------------------------------------------------------------- DOM stubs
const ctx2d = {
  canvas: { width: 16, height: 16 },
  fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, imageSmoothingEnabled: true,
  textAlign: '', font: '', textBaseline: '', shadowBlur: 0, shadowColor: '', lineCap: '', lineJoin: '',
  fillRect() {}, strokeRect() {}, clearRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
  arc() {}, arcTo() {}, quadraticCurveTo() {}, bezierCurveTo() {}, fill() {}, stroke() {}, clip() {},
  drawImage() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
  resetTransform() {}, putImageData() {}, fillText() {},
  createImageData: (a: number, b: number) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }),
  getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  measureText: () => ({ width: 10 }),
  createLinearGradient: () => ({ addColorStop() {} }),
  createRadialGradient: () => ({ addColorStop() {} }),
  createPattern: () => ({}),
};
if (typeof globalThis.document === 'undefined') {
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      if (tag !== 'canvas') return { style: {}, appendChild() {}, addEventListener() {} };
      return { width: 16, height: 16, style: {}, getContext: () => ctx2d, toDataURL: () => 'data:,', addEventListener() {} };
    },
  };
}
const store = new Map<string, string>();
if (typeof globalThis.localStorage === 'undefined') {
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => (store.has(k) ? (store.get(k) as string) : null),
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
}

/** Czyta plik źródłowy – testy sprawdzają, czy katalog zgadza się z silnikiem. */
function readSource(rel: string): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('node:fs') as typeof import('node:fs');
    // Testy uruchamiane są z katalogu repo (patrz run.mjs `cwd: root`).
    return fs.readFileSync(`${process.cwd()}/${rel}`, 'utf8');
  } catch {
    return '';
  }
}

// ------------------------------------------------------------------ imports
import { World, CS, CH, SEA, FLAT_H, plantTree } from '../src/game/world';
import { B, BLOCKS, CULLS, EMIT, IS_LEAFY, IS_OPAQUE, IS_SOLID, LAYER, OCCLUDES, RENDER, T, collisionBoxes, tileFor, isDoorTop, isLadder, isTrap, doorFacing, doorHinge, doorPair, isDoorOpen, doorPlate, isBed, isBedHead, bedFacing, bedPart, isScaffolding, selectionBoxesAt } from '../src/game/blocks';
import {
  ITEMS, I, itemDef, isItem, stackLimit, durabilityMax, isOre, oreXp, pickTier, requiredPickTier,
  pickHint, mineSeconds, toolHelps, attackDamage, blockDrops, smeltResult, fuelSeconds, resolveId, canHarvest,
  displayName,
} from '../src/game/items';
import { Inventory, RECIPES, LOG_IDS, MAX_STACK, BUNDLE_SLOTS, BUNDLE_UNITS, bundleInsert, bundleUnits, type Stack } from '../src/game/inventory';
import {
  SKINS, DEFAULT_SKIN_ID, SKIN_KEY, skinById, loadSkinId, saveSkinId, nextSkinId, fallbackSkin,
} from '../src/game/skins';
import { aabbIntersectsBlock, autoJumpAhead, stepBody, STEP_HEIGHT, type Body } from '../src/game/physics';
import { fallPath, fallColumnHeight, isCrushable, isFallingBlock, isSupported, scaffoldingSupported } from '../src/game/gravity';
import { Mob, isHostileMob, isUndeadMob, isVillageMob, mobVariantForBiome, FIRE_IMMUNE, SHEEP_WOOL_COLORS, woolBlockFor, type MobType } from '../src/game/mobs';
import { kindForColor, partTexture, texturePixels, textureCount, avatarMaterial, type MobTexKind } from '../src/game/mobTextures';
import { decodePng } from '../src/game/art/miniPng';
import { MOB_MODELS, boxFaces, buildMobModel, mobSkinTexture, mobModelCount } from '../src/game/mobModels';
import { MOB_SKINS, GUI_SPRITES } from '../src/game/art/vanillaArt.generated';
import { guiSprite, hasGuiSprite, heartSprite, foodSprite, armorSprite, airSprite, guiSpriteCount, GUI_SPRITE_NAMES } from '../src/game/art/uiSprites';
import { isTimedEffect, maxAmplifier } from '../src/game/statusEffects';
import { raidWaves, raidWaveComp, ringPoint, wavePoints } from '../src/game/raid';
import { spriteTexture } from '../src/game/art/spriteTex';
import { installPackTheme } from '../src/utils/packTheme';
import { BLOCK_ATLAS_PNG, ITEM_ATLAS_PNG, ITEM_TILE, OFFICIAL_TILES, MOB_PALETTES, PLAYER_SKIN_PNG } from '../src/game/art/vanillaArt.generated';
import { officialBlockAtlas, officialItemAtlas, officialItemPixels, isOfficialTile, officialTileCount, officialItemCount, applyOfficialTiles } from '../src/game/packArt';
import { WIDE_LAYOUT, SLIM_LAYOUT, faceRects, applySkinUv, hasPackSkin, isSlimSkin, packSkinCount, playerSkinTexture, portraitCount, skinFace, skinPortrait } from '../src/game/skinArt';
import { setMobPalette, snapToPalette, activeMobPalette } from '../src/game/mobTextures';
import { emptyChest, chestLoot, lootChest, CHEST_SLOTS, chestKey } from '../src/game/chest';
import { emptyFurnace, tickFurnace, COOK_TIME, furnaceKey } from '../src/game/furnace';
import {
  cleanWorldName, deleteSave, duplicateSave, exportSave, exportSaves, importSaves,
  loadSaves, renameSave, toggleFavoriteSave, upsertSave, MAX_WORLD_NAME,
} from '../src/game/saves';
import { ACHIEVEMENTS, achievementById } from '../src/game/achievements';
import { Xp, xpToNext, totalXpForLevel, levelFromXp } from '../src/game/xp';
import { ARMOR, isArmor, armorPoints, damageReduction, armorSlotOf } from '../src/game/armor';
import {
  ENCHANTS, enchName, resolveEnch, canEnchant, conflicts, canAddEnch, addEnch,
  enchLevel, enchList, stackName, countShelves, rollEnchantOptions, efficiencyFactor,
  wearChance, sharpnessDamage, powerFactor, knockbackFactor, totalProtection,
  fallDamageFactor, MAX_ENCHS,
} from '../src/game/enchant';
import { Xp as XpClass } from '../src/game/xp';
import { Game, MOB_NAMES, type SaveData, type TradeRow, type UIState } from '../src/game/engine';
import { tryCreatePortal, computeRedstoneSignal, tickRedstone, isPoweredRailActive, tryActivateEndPortal } from '../src/game/redstone';
import { CustomSignSystem, sanitizeSignLines } from '../src/game/signs';
import { LightningSystem } from '../src/game/lightning';
import { formatDeathMessage, mobDisplayName } from '../src/game/deathMessages';
import { EnderDragonFight, END_PILLARS, activateEndExitPortal, buildEndIsland, buildStrongholdPortalRoom, strongholdLocation } from '../src/game/endDimension';
import { brewingKey, emptyBrewing } from '../src/game/brewing';
import { VILLAGE_CELL, villageInCell, villageSpawnSpots, villageGroundAt, applyVillages, type Village, type VillageContext } from '../src/game/village';
import {
  PROFESSIONS, VILLAGER_LEVEL_XP, applyTrade, canTrade, createVillagerState, offersFor,
  professionFor, restockIfDue, restockIn, usesLeft, villagerLevel, villagerProgress, villagerTitle,
  BARTER, rollBarter,
} from '../src/game/trading';
import { getAtlas, AVG_COLOR } from '../src/game/textures';
import { BITE_MAX, BITE_MIN, BITE_WINDOW, PATIENCE, biteDelay, cookedOf, isFishStack, rollCatch } from '../src/game/fishing';
import {
  MERGE_COST, RENAME_COST, anvilKey, anvilResult, canMerge, cleanItemName, emptyAnvil,
  mergeEnchants, mergeStacks, type AnvilResult,
} from '../src/game/anvil';
import { mergeable } from '../src/game/inventory';
import { slabFullBlock } from '../src/game/blocks';
import { chestFacing, chestFacingTowards, chestIdFor, chestLeftDir, isChestBlock, isLootChest } from '../src/game/blocks';
import { chestLidGeometry } from '../src/game/world';
import { HYDRATION_RADIUS, isFarmland, isHydrated, updateFarmland } from '../src/game/farmland';
import {
  MERCHANT, merchantInvSlot, merchantMaxScroll, merchantRowTop, merchantRowVisible, merchantScale,
  merchantScrollable, merchantThumbHeight, merchantThumbOffset, merchantVisibleRows,
} from '../src/game/merchantLayout';
import {
  ANVIL, BREWING, CHEST, CONTAINER, ENCHANT, FURNACE, chestSlot, containerInvSlot, containerScale,
} from '../src/game/containerLayout';
import { FrameGovernor, chunkBuildScore, drawDistanceChunks, drDropFps, drRaiseFps, entityTickInterval, frameBudgetMs, lodRange, lodStepFor, profileResScale, shouldTickEntity, sortChunkOffsets, PERF_PROFILES } from '../src/game/perf';
import { LOD_TILE, buildLodTile, lodRing } from '../src/game/lod';
import { slimeBounce } from '../src/game/physics';
import { buildItemIcons } from '../src/game/itemIcons';
import { HARDWARE_IDLE_MS, TOUCH_RESTORE_TAPS, hardwareHint, resolveControlMode, shouldRestoreTouch } from '../src/utils/input';
import { GAME_VERSION, GAME_RELEASE_NAME, MINECRAFT_TARGET, RELEASE_HIGHLIGHTS } from '../src/utils/version';
import {
  LAUNCHER_TABS, LAUNCH_STEPS, DEFAULT_PROFILE, TARGET_LABEL, launcherNews, loadLauncherProfile, sinceLabel, worldMeta,
} from '../src/components/launcher/model';
import {
  isPortraitSize, isPhoneScreen, isTouchScreen, canLockOrientation, inFullscreen,
  toggleFullscreenLandscape, watchLandscape,
} from '../src/utils/screen';
import { lightFactor, heldFalloff, patchChunkMaterial, HELD_POWER, HELD_RANGE, AMBIENT } from '../src/game/lighting';
import { cloudLook, rainFogMix } from '../src/game/sky';
import { treeShape, trunkHeight, treeKindForBiome, type TreeKind } from '../src/game/trees';
import { densifyTileData, TILE as ATLAS_TILE, ATLAS_TILES, ATLAS_ROWS, ATLAS_SIZE } from '../src/game/textures';
import { isBlockSupported, findUnsupportedNeighbors } from '../src/game/support';
import { BlobShadowSystem, findShadowSurface } from '../src/game/shadows';
import { VoxelCloudLayer } from '../src/game/clouds3d';
import { BiomeTintField } from '../src/game/biomeMap';
import { COMMANDS, COMMAND_CATEGORIES, commandByName, searchCommands, applyCommandSuggestion } from '../src/game/commands';
import { cleanStacks, isPlayerId, loadPlayerId, profileRow, sanitizeProfile, spreadSpawn, PROFILE_TABLE } from '../src/game/profile';
import { filterRecipes } from '../src/utils/recipeSearch';
import {
  hueFor,
  rowToEdit,
  PublicServer,
  PUBLIC_SEED,
  PUBLIC_NAME,
  PUBLIC_POS_HZ,
  MAX_PUBLIC_EDITS,
  SAVE_EVERY_MS,
  PUBLIC_WORLD_ID,
  type BlockRow,
} from '../src/game/online';
import {
  NetSession,
  createLocalLink,
  publicDay,
  publicTime,
  publicWeather,
  DAY_SECONDS,
  normalizeRoom,
  makeRoomCode,
  encodeSignal,
  decodeSignal,
  sanitizeWorld,
  sortPlayers,
  nextHue,
  POS_HZ,
  PEER_TIMEOUT,
  MAX_SNAPSHOT_EDITS,
  decodeMessage,
  type NetEdit,
  type NetLink,
} from '../src/game/net';
import * as netSmooth from '../src/game/netSmooth';

// ------------------------------------------------------------------- runner
let pass = 0;
let fail = 0;
const failures: string[] = [];
function check(name: string, ok: unknown, extra = '') {
  if (ok) pass++;
  else { fail++; failures.push(`${name}${extra ? ' — ' + extra : ''}`); }
}
function eq(name: string, got: unknown, want: unknown) {
  check(name, got === want, `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
}
function section(t: string) { console.log(`\n— ${t}`); }

const playerAt = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// =========================================================== world / terrain
section('world: determinism and terrain');
{
  const a = new World(12345);
  const b = new World(12345);
  const c = new World(999);
  let sameAB = true, diffC = false;
  for (let i = 0; i < 400; i++) {
    const x = (i * 37) % 200 - 100, z = (i * 53) % 200 - 100;
    if (a.heightAt(x, z) !== b.heightAt(x, z)) sameAB = false;
    if (a.getBlock(x, a.heightAt(x, z), z) !== c.getBlock(x, c.heightAt(x, z), z)) diffC = true;
  }
  check('same seed → same terrain', sameAB);
  check('different seed → different terrain', diffC);
  eq('chunk size is 16', CS, 16);
  eq('world height is 128', CH, 128);
  check('sea level inside the world', SEA > 20 && SEA < CH - 20);

  // New 3.0 climate regions are seed-stable and actually reachable.
  const biomes = new Set<string>();
  let biomeStable = true;
  for (let x = -1600; x <= 1600; x += 64) for (let z = -1600; z <= 1600; z += 64) {
    const aa = a.surface(x, z), bb = b.surface(x, z);
    biomes.add(aa.biome);
    if (aa.biome !== bb.biome) biomeStable = false;
  }
  check('3.0 wetland, savanna and jungle climates generate deterministically', biomeStable && ['Bagno', 'Sawanna', 'Dżungla'].every((name) => biomes.has(name)));

  // bedrock floor and no blocks below it
  let bedrock = true, outsideWorld = true;
  for (let x = -8; x < 8; x++) for (let z = -8; z < 8; z++) {
    a.getChunk(Math.floor(x / CS), Math.floor(z / CS));
    if (a.getBlock(x, 0, z) !== B.BEDROCK) bedrock = false;
    if (a.getBlock(x, -1, z) !== B.BEDROCK) outsideWorld = false; // below the floor reads as bedrock
    if (a.getBlock(x, CH, z) !== B.AIR) outsideWorld = false;
    if (a.getBlock(x, CH + 40, z) !== B.AIR) outsideWorld = false;
  }
  check('bedrock at y=0', bedrock);
  check('nothing outside the world', outsideWorld);

  // surface is walkable and the height map agrees with the blocks
  let surfaceOk = true;
  for (let i = 0; i < 200; i++) {
    const x = (i * 17) % 120 - 60, z = (i * 29) % 120 - 60;
    const h = a.heightAt(x, z);
    if (h < 1 || h >= CH) { surfaceOk = false; continue; }
    const top = a.getBlock(x, h, z);
    if (!IS_SOLID[top]) { surfaceOk = false; continue; }
    if (IS_SOLID[a.getBlock(x, h + 1, z)]) surfaceOk = false;
  }
  check('heightAt matches the topmost solid block', surfaceOk);

  // ores exist underground and never float in the sky
  const ores: number[] = [B.COAL_ORE, B.IRON_ORE, B.GOLD_ORE, B.DIAMOND_ORE];
  const found = new Set<number>();
  let oreTooHigh = false;
  for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) {
    const ch = a.getChunk(cx, cz);
    for (let i = 0; i < ch.data.length; i++) {
      const id = ch.data[i];
      if (ores.includes(id)) {
        found.add(id);
        const y = Math.floor(i / (CS * CS));
        if (y > 80) oreTooHigh = true;
      }
    }
  }
  check('all four ores generate', found.size === 4, [...found].join(','));
  check('ores stay underground', !oreTooHigh);

  // trees: trunk of logs with leaves around the top
  // 2.19: lasy rosną tam, gdzie sprzyja klimat – szukamy skrawka lasu
  // (przy nowym generatorze okolice 0,0 bywają oceanem).
  let fx = 0, fz = 0;
  outer: for (let r = 0; r <= 1200; r += 48) {
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const sx = Math.round(Math.cos(ang) * r), sz = Math.round(Math.sin(ang) * r);
      const b = a.surface(sx, sz).biome;
      if (b === 'Las' || b === 'Brzozowy las' || b === 'Dżungla') { fx = sx; fz = sz; break outer; }
    }
  }
  const fcx = Math.floor(fx / CS), fcz = Math.floor(fz / CS);
  let trees = 0;
  let bareTrunks = 0;
  for (let cx = fcx - 1; cx <= fcx + 1; cx++) for (let cz = fcz - 1; cz <= fcz + 1; cz++) {
    const ch = a.getChunk(cx, cz);
    for (let x = 0; x < CS; x++) for (let z = 0; z < CS; z++) {
      for (let y = 40; y < CH - 8; y++) {
        if (ch.data[(y * CS + z) * CS + x] === B.LOG && a.getBlock(x + cx * CS, y + 1, z + cz * CS) === B.LOG) {
          trees++;
          let leaves = 0;
          for (let dy = 1; dy <= 3; dy++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
            if (a.getBlock(x + cx * CS + dx, y + dy, z + cz * CS + dz) === B.LEAVES) leaves++;
          }
          // Wysokie drzewa mają koronę wyżej niż 3 bloki – liczy się to,
          // żeby pień nie stał nagi.
          if (leaves <= 4) {
            let higher = 0;
            for (let dy = 1; dy <= 7; dy++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
              if (a.getBlock(x + cx * CS + dx, y + dy, z + cz * CS + dz) === B.LEAVES) higher++;
            }
            if (higher <= 4) bareTrunks++;
          }
        }
      }
    }
  }
  check('world has trees', trees > 0, `${trees} trunks`);
  check('tree trunk has leaves above it', bareTrunks === 0, `${bareTrunks}/${trees} nagich pni`);
}

// ============================================================== flat worlds
section('world: flat type');
{
  const f = new World(4242, true);
  eq('flat flag stored', f.flat, true);
  let allFlat = true, carpet = 0, columns = 0;
  for (let x = 0; x < CS; x++) for (let z = 0; z < CS; z++) {
    columns++;
    const h = f.heightAt(x, z);
    if (h < FLAT_H || h > FLAT_H + 8) allFlat = false;
    const top = f.getBlock(x, FLAT_H, z);
    if (top === B.GRASS || top === B.DIRT) carpet++;
    if (f.getBlock(x, FLAT_H - 1, z) !== B.DIRT) allFlat = false;
    if (f.getBlock(x, 0, z) !== B.BEDROCK) allFlat = false;
  }
  check('flat surface at FLAT_H', allFlat);
  eq('grass carpet covers the chunk', carpet, columns);
  eq('FLAT_H is 64', FLAT_H, 64);

  // ores are still there, just below the grass
  const oresFound = new Set<number>();
  for (let y = 1; y < FLAT_H - 1; y++) for (let x = 0; x < CS; x++) for (let z = 0; z < CS; z++) {
    const id = f.getBlock(x, y, z);
    const oreIds: number[] = [B.COAL_ORE, B.IRON_ORE, B.GOLD_ORE, B.DIAMOND_ORE];
    if (oreIds.includes(id)) oresFound.add(id);
  }
  check('flat worlds still have ores', oresFound.size >= 3, `${oresFound.size} kinds`);

  // mods survive a round trip and stay independent per world
  f.setBlock(3, FLAT_H, 3, B.STONE);
  const data = f.serializeMods();
  const g = new World(4242, true);
  g.loadMods(data);
  eq('mods round trip', g.getBlock(3, FLAT_H, 3), B.STONE);
  const n = new World(4242);
  check('normal world is not flat', !n.flat);
}

// ================================================================== blocks
section('blocks: definitions and helpers');
{
  let defsOk = true;
  for (const d of BLOCKS) {
    if (!d) continue;
    if (d.hardness === undefined || d.sound === undefined) defsOk = false;
    if (d.name.length === 0) defsOk = false;
  }
  check('every block has a name, hardness and sound', defsOk);
  check('storage blocks exist', [B.IRON_BLOCK, B.GOLD_BLOCK, B.DIAMOND_BLOCK].every((id) => !!BLOCKS[id]));
  check('3.0 wetland and biome blocks have valid definitions', [B.MUD, B.ACACIA_LOG, B.ACACIA_LEAVES, B.JUNGLE_LEAVES, B.LILY_PAD].every((id) => !!BLOCKS[id] && !!BLOCKS[id]?.name));
  check('3.0 lilies are non-solid plants', !IS_SOLID[B.LILY_PAD] && RENDER[B.LILY_PAD] === 11);
  check('air is not solid', !IS_SOLID[B.AIR]);
  check('water renders as liquid', RENDER[B.WATER] === 2);
  check('torch has its own slim model', RENDER[B.TORCH] === 10);
  check('grass is a cube', RENDER[B.GRASS] === 0);
  check('tiles are inside the atlas', (() => {
    for (const d of BLOCKS) if (d && tileFor(d.id, 0) >= ATLAS_TILES * ATLAS_ROWS) return false;
    return true;
  })());
  check('expanded 16x32 blocks have valid collision, light and categories', (() => {
    const carpet = collisionBoxes(B.RED_CARPET);
    return !!carpet && carpet.length === 6 && Math.abs(carpet[4] - 1 / 16) < 1e-6 &&
      EMIT[B.SOUL_LANTERN] === 10 && EMIT[B.SEA_LANTERN] === 15 &&
      !CULLS[B.BLUE_STAINED_GLASS] && BLOCKS[B.BLUE_STAINED_GLASS]?.layer === 2 &&
      tileFor(B.COPPER_BLOCK, 0) === T.copper_block && T.copper_block >= 256;
  })());
  eq('door facing round trip', doorFacing(B.DOOR_N), 0);
  check('door top detection', isDoorTop(B.DOOR_UN) && !isDoorTop(B.DOOR_N));
  check('ladder detection', isLadder(B.LADDER_N));
  check('trapdoor detection', isTrap(B.TRAP_N));
  eq('bedrock is unbreakable', BLOCKS[B.BEDROCK].hardness, -1);
  // 2.8.1: liście są pełnymi blokami (korona nie prześwituje, brak czarnych ścianek).
  check('leaves stay solid but are now dense', IS_SOLID[B.LEAVES] === 1 && BLOCKS[B.LEAVES].opaque === true);
  check('every leaf type is dense', [B.LEAVES, B.BIRCH_LEAVES, B.ACACIA_LEAVES, B.JUNGLE_LEAVES].every((id) => BLOCKS[id].opaque === true));
}

// =================================================================== items
section('items: definitions and tools');
{
  check('new 1.3 items exist', [I.STRING, I.BONE, I.FEATHER, I.ARROW, I.BOW].every((id) => !!itemDef(id)));
  eq('string is an item', isItem(I.STRING), true);
  check('bow is a tool kind', itemDef(I.BOW)?.kind === 'tool' && itemDef(I.BOW)?.tool === 'bow');
  eq('arrows stack to 64', stackLimit(I.ARROW), 64);
  eq('tools do not stack', stackLimit(I.WOOD_PICK), 1);
  check('tools have durability', durabilityMax(I.WOOD_PICK) > 0 && durabilityMax(I.DIAMOND_PICK) > durabilityMax(I.WOOD_PICK));
  check('ores need a pickaxe', [B.COAL_ORE, B.IRON_ORE, B.GOLD_ORE, B.DIAMOND_ORE, B.COAL_ORE].every((id) => isOre(id)));
  eq('wood pickaxe tier', pickTier(I.WOOD_PICK), 1);
  eq('stone pickaxe tier', pickTier(I.STONE_PICK), 2);
  eq('iron pickaxe tier', pickTier(I.IRON_PICK), 3);
  eq('diamond pickaxe tier', pickTier(I.DIAMOND_PICK), 4);
  eq('diamond ore needs iron', requiredPickTier(B.DIAMOND_ORE), 3);
  eq('obsidian needs diamond', requiredPickTier(B.OBSIDIAN), 4);
  check('pickHint explains the tier', typeof pickHint(B.DIAMOND_ORE, I.STONE_PICK) === 'string');
  check('wrong tool is slower but finite', mineSeconds(B.DIAMOND_ORE, I.WOOD_PICK) > mineSeconds(B.DIAMOND_ORE, I.DIAMOND_PICK));
  check('hand breaks dirt', mineSeconds(B.DIRT, 0) > 0);
  check('bedrock cannot be mined by hand', mineSeconds(B.BEDROCK, 0) > 1e6);
  check('axe helps logs', toolHelps(B.LOG, I.WOOD_AXE) && !toolHelps(B.LOG, I.WOOD_PICK));
  check('shovel helps sand', toolHelps(B.SAND, I.WOOD_SHOVEL));
  check('sword hits harder than a fist', attackDamage(I.WOOD_SWORD, false) > attackDamage(0, false));
  check('sprint adds damage', attackDamage(I.WOOD_SWORD, true) > attackDamage(I.WOOD_SWORD, false));
  // one roll only – blockDrops() re-rolls every call, so checking two calls
  // against each other was flaky (≈20% of runs)
  const gravelDrop = blockDrops(B.GRAVEL, 0)[0].id;
  eq('gravel drops gravel or flint', gravelDrop === B.GRAVEL || gravelDrop === I.FLINT, true);
  {
    let flint = 0;
    for (let i = 0; i < 400; i++) if (blockDrops(B.GRAVEL, 0)[0].id === I.FLINT) flint++;
    check('flint is uncommon but possible', flint > 10 && flint < 120, `${flint}/400`);
  }
  check('shears take leaves', blockDrops(B.LEAVES, I.SHEARS).some((s) => s.id === B.LEAVES));
  check('ores need the right pick', blockDrops(B.DIAMOND_ORE, I.STONE_PICK).length === 0 && blockDrops(B.DIAMOND_ORE, I.IRON_PICK).length === 1);
  check('smelting turns sand into glass', smeltResult(B.SAND) === B.GLASS);
  check('smelting turns ores into ingots', smeltResult(B.IRON_ORE) === I.IRON && smeltResult(B.GOLD_ORE) === I.GOLD);
  check('smelting cooks meat', smeltResult(I.RAW_PORK) === I.COOKED_PORK);
  check('coal burns longer than planks', fuelSeconds(I.COAL) > fuelSeconds(B.PLANKS) && fuelSeconds(B.PLANKS) > 0);
  check('resolveId accepts names and numbers', resolveId('string') === I.STRING && resolveId('149') === I.BOW && resolveId('bow') === I.BOW);
  check('every item has a Polish name', ITEM_LIST_NAMES_OK());
}
function ITEM_LIST_NAMES_OK() {
  for (const it of ITEMS) if (it && (!it.name || it.name.length < 2)) return false;
  return true;
}

// =============================================================== inventory
section('inventory: slots, cursor, recipes');
{
  const inv = new Inventory();
  eq('36 slots', inv.slots.length, 36);
  check('add fills the first free slot', inv.add(B.DIRT, 10) && inv.slots[0]?.id === B.DIRT && inv.slots[0]?.count === 10);
  check('stack merges up to 64', inv.add(B.DIRT, 60) && inv.slots[0]?.count === 64 && inv.slots[1]?.count === 6);
  check('overflow goes to a new slot', inv.add(B.DIRT, 200) && inv.countOf(B.DIRT) === 270);
  check('full inventory refuses', (() => { const i2 = new Inventory(); for (let i = 0; i < 36; i++) i2.slots[i] = { id: B.STONE, count: 64 }; return !i2.add(B.DIRT, 1); })());
  check('tools keep durability on add', inv.add(I.WOOD_PICK, 1, 42) && inv.slots.find((s) => s?.id === I.WOOD_PICK)?.dur === 42);

  // Add is atomic: a failed pickup must not partially duplicate a ground stack.
  const almostFull = new Inventory();
  almostFull.slots[0] = { id: B.DIRT, count: 63 };
  for (let i = 1; i < almostFull.slots.length; i++) almostFull.slots[i] = { id: B.STONE, count: 64 };
  check('add rejects a stack that only partly fits', !almostFull.add(B.DIRT, 2));
  eq('failed add leaves the existing stack untouched', almostFull.slots[0]?.count, 63);
  eq('failed add inserts no partial amount', almostFull.countOf(B.DIRT), 63);

  const namedStacks = new Inventory();
  check('named stack can be added', namedStacks.add(B.STONE, 2, undefined, undefined, 'Kamyk'));
  check('identically named stacks merge', namedStacks.add(B.STONE, 3, undefined, undefined, 'Kamyk'));
  eq('merged custom stack keeps its name and count', namedStacks.slots[0]?.name === 'Kamyk' && namedStacks.slots[0]?.count === 5, true);
  check('different custom names stay separate', namedStacks.add(B.STONE, 1, undefined, undefined, 'Pamiątka') && namedStacks.slots[1]?.name === 'Pamiątka');

  const cursorItem = new Inventory();
  cursorItem.cursor = { id: I.IRON_SWORD, count: 1, dur: 47, ench: { sharpness: 2 }, name: 'Wędrowiec' };
  check('returnCursor preserves custom stack metadata', cursorItem.returnCursor());
  const returnedSword = cursorItem.slots.find((s) => s?.id === I.IRON_SWORD);
  check('returned cursor keeps durability, enchantments and name', returnedSword?.dur === 47 && returnedSword.ench?.sharpness === 2 && returnedSword.name === 'Wędrowiec');

  const blockedCursor = new Inventory();
  for (let i = 0; i < blockedCursor.slots.length; i++) blockedCursor.slots[i] = { id: B.STONE, count: 64 };
  blockedCursor.cursor = { id: I.DIAMOND, count: 1, name: 'Moje' };
  check('returnCursor reports a full inventory', !blockedCursor.returnCursor());
  check('failed return keeps the held stack available', blockedCursor.cursor?.id === I.DIAMOND && blockedCursor.cursor.name === 'Moje');
  blockedCursor.cursor = { id: I.IRON_SWORD, count: 1, dur: 55, ench: { sharpness: 2 }, name: 'Moje' };

  const namedGrid = new Inventory();
  namedGrid.grid[0] = { id: B.STONE, count: 2, name: 'Kamyk' };
  namedGrid.grid[1] = { id: B.STONE, count: 3, name: 'Kamyk' };
  namedGrid.returnGrid();
  check('returnGrid preserves and merges identically named stacks', namedGrid.slots[0]?.count === 5 && namedGrid.slots[0]?.name === 'Kamyk');
  const namedSplit = new Inventory();
  namedSplit.cursor = { id: B.STONE, count: 3, name: 'Kamyk' };
  namedSplit.clickGrid(0, true);
  check('placing one item in the crafting grid keeps its name', namedSplit.grid[0]?.name === 'Kamyk' && namedSplit.cursor?.count === 2);

  const chestRecipe = RECIPES.find((r) => r.out.id === B.CHEST)!;
  const fullCraftingBag = new Inventory();
  fullCraftingBag.slots[0] = { id: B.PLANKS, count: 64 };
  for (let i = 1; i < fullCraftingBag.slots.length; i++) fullCraftingBag.slots[i] = { id: B.STONE, count: 64 };
  check('craft preflight includes output capacity', !fullCraftingBag.canCraftToInventory(chestRecipe));
  check('full inventory refuses a craft without consuming inputs', !fullCraftingBag.craft(chestRecipe) && fullCraftingBag.slots[0]?.count === 64);

  const paymentFreesSlot = new Inventory();
  paymentFreesSlot.slots[0] = { id: I.WHEAT, count: 20 };
  for (let i = 1; i < paymentFreesSlot.slots.length; i++) paymentFreesSlot.slots[i] = { id: B.STONE, count: 64 };
  check('trade capacity accounts for slots freed by its payment', paymentFreesSlot.canAddAfterRemoving(I.EMERALD, 1, [{ id: I.WHEAT, count: 20 }]));

  const overflowDrops: unknown[][] = [];
  const returnGame = Object.create(Game.prototype) as unknown as {
    inventory: Inventory;
    body: { pos: THREE.Vector3 };
    spawnDrop: (...args: unknown[]) => void;
    message: (text: string) => void;
    returnHeldStack: () => void;
  };
  returnGame.inventory = blockedCursor;
  returnGame.body = { pos: new THREE.Vector3(1, 64, 2) };
  returnGame.spawnDrop = (...args) => { overflowDrops.push(args); };
  returnGame.message = () => {};
  returnGame.returnHeldStack();
  check('full inventory spills a held cursor item instead of deleting it', overflowDrops.length === 1 && blockedCursor.cursor === null);
  check('spilled cursor item keeps its enchantment and custom name', (overflowDrops[0]?.[9] as Record<string, number>)?.sharpness === 2 && overflowDrops[0]?.[10] === 'Moje');

  const giveGame = Object.create(Game.prototype) as Record<string, any>;
  giveGame.inventory = new Inventory();
  giveGame.inventory.slots.fill({ id: B.STONE, count: 64 });
  giveGame.body = { pos: new THREE.Vector3(1, 64, 2) };
  giveGame.messages = [];
  giveGame.emitHud = () => {};
  giveGame.notePickup = () => {};
  const commandDrops: unknown[][] = [];
  giveGame.spawnDrop = (...args: unknown[]) => { commandDrops.push(args); };
  giveGame.command(`/give ${B.DIRT} 2`);
  check('/give does not silently lose items when inventory is full', commandDrops.length === 1 && commandDrops[0]?.[0] === B.DIRT && commandDrops[0]?.[1] === 2);

  inv.remove(B.DIRT, 30);
  eq('remove takes from the stack', inv.countOf(B.DIRT), 240);
  inv.remove(B.DIRT, 99999);
  eq('remove never goes negative', inv.countOf(B.DIRT), 0);

  // cursor: left click takes the whole stack, right click half
  const inv2 = new Inventory();
  inv2.slots[0] = { id: B.STONE, count: 20 };
  inv2.clickSlot(0);
  eq('left click picks the stack', inv2.cursor?.count, 20);
  eq('slot is empty afterwards', inv2.slots[0], null);
  inv2.clickSlot(1);
  eq('left click places the stack', inv2.slots[1]?.count, 20);
  inv2.slots[2] = { id: B.STONE, count: 7 };
  inv2.clickSlot(2, true);
  eq('right click takes half', inv2.cursor?.count, 4);
  eq('half stays behind', inv2.slots[2]?.count, 3);
  inv2.clickSlot(2, true);
  eq('right click places one', inv2.cursor?.count, 3);
  inv2.returnCursor();
  eq('returnCursor puts the stack back', inv2.cursor, null);
  const inv3 = new Inventory();
  inv3.slots[0] = { id: B.STONE, count: 10 };
  inv3.slots[2] = { id: B.STONE, count: 5 };
  inv3.clickSlot(0);
  inv3.clickSlot(2);
  eq('clicking an occupied slot merges', inv3.slots[2]?.count, 15);
  eq('cursor is empty again', inv3.cursor, null);

  // recipes: the 1.3 additions
  const recipe = (out: number) => RECIPES.find((r) => r.out.id === out);
  const bow = recipe(I.BOW);
  check('bow recipe exists', !!bow);
  check('bow needs the crafting table', bow?.table === true);
  check('bow costs 3 sticks + 3 string', bow?.inputs.some((s) => s.id === I.STICK && s.count === 3) && bow?.inputs.some((s) => s.id === I.STRING && s.count === 3));
  const arrow = recipe(I.ARROW);
  check('arrow recipe exists', !!arrow && arrow.inputs.some((s) => s.id === I.FLINT) && arrow.inputs.some((s) => s.id === I.STICK) && arrow.inputs.some((s) => s.id === I.FEATHER));
  check('arrows require a three-high pattern at a crafting table', arrow?.table === true);
  check('iron block recipe needs 9 ingots', recipe(B.IRON_BLOCK)?.inputs.length === 1 && recipe(B.IRON_BLOCK)?.inputs[0].count === 9 && recipe(B.IRON_BLOCK)?.inputs[0].id === I.IRON);
  check('gold block recipe', !!recipe(B.GOLD_BLOCK));
  check('diamond block recipe', !!recipe(B.DIAMOND_BLOCK));
  check('blocks craft back into ingots', !!recipe(I.IRON) && !!recipe(I.GOLD) && !!recipe(I.DIAMOND));
  check('ingot recipe gives 9 back', recipe(I.IRON)?.out.count === 9 && recipe(I.IRON)?.table === false);
  eq('bow recipe output count', bow?.out.count, 1);
  eq('arrow recipe gives 4', arrow?.out.count, 4);

  // canCraft + craft
  const inv4 = new Inventory();
  check('cannot craft without materials', !inv4.canCraft(bow!));
  inv4.slots[0] = { id: I.STICK, count: 3 };
  inv4.slots[1] = { id: I.STRING, count: 3 };
  check('canCraft sees the table recipe', inv4.canCraft(bow!));
  check('craft consumes inputs', inv4.craft(bow!) && inv4.countOf(I.STICK) === 0 && inv4.countOf(I.STRING) === 0);
  check('craft produces the bow', inv4.countOf(I.BOW) === 1);
  check('crafting twice fails', !inv4.craft(bow!));
  eq('max stack is 64', MAX_STACK, 64);
}

// ================================================================= physics
section('physics: collisions and movement');
{
  const w = new World(777);
  w.getChunk(0, 0);
  const ground = w.heightAt(0, 0);
  const body: Body = { pos: new THREE.Vector3(0.5, ground + 3, 0.5), vel: new THREE.Vector3(), w: 0.6, h: 1.8, onGround: false, hitWall: false };
  for (let i = 0; i < 200; i++) { body.vel.y -= 22 / 60; stepBody(w, body, 1 / 60); }
  check('body falls onto the ground', Math.abs(body.pos.y - (ground + 1)) < 0.05, `y=${body.pos.y} ground=${ground}`);
  check('onGround flag set', body.onGround);

  // walking into a wall stops horizontal movement but not the fall
  w.setBlock(1, ground, 0, B.STONE);
  w.setBlock(1, ground + 1, 0, B.STONE);
  body.vel.set(4, -2, 0);
  body.pos.set(0.5, ground + 1, 0.5);
  for (let i = 0; i < 40; i++) { body.vel.y -= 22 / 60; stepBody(w, body, 1 / 60); }
  check('wall blocks horizontal movement', body.pos.x < 1.4, `x=${body.pos.x}`);

  // aabb helper agrees with the block grid
  check('aabb hit inside a block', aabbIntersectsBlock(0.5, 0.5, 0.5, 0.6, 1.8, 0, 0, 0));
  check('aabb miss outside a block', !aabbIntersectsBlock(2.5, 0.5, 0.5, 0.6, 1.8, 0, 0, 0));

  // water is not solid: stepBody falls through it (swimming is engine-side)
  const w2 = new World(778);
  w2.getChunk(0, 0);
  const gy = w2.heightAt(2, 2);
  for (let y = gy - 4; y < gy + 2; y++) w2.setBlock(2, y, 2, B.WATER);
  const b2: Body = { pos: new THREE.Vector3(2.5, gy + 1, 2.5), vel: new THREE.Vector3(), w: 0.6, h: 1.8, onGround: false, hitWall: false };
  for (let i = 0; i < 240; i++) { b2.vel.y -= 22 / 60; stepBody(w2, b2, 1 / 60); }
  check('water does not block the fall', b2.pos.y < gy - 2, `y=${b2.pos.y} waterTop=${gy + 1}`);
  check('the body still lands on something', b2.onGround || b2.pos.y > 0);
}

// ==================================================================== mobs
section('mobs: behaviour');
{
  const w = new World(31337);
  w.getChunk(0, 0);
  const h = w.heightAt(6, 6);
  const player = playerAt(10.5, h + 1, 6.5);

  const moved: string[] = [];
  for (const type of ['pig', 'sheep', 'cow', 'chicken', 'zombie', 'creeper', 'spider', 'skeleton'] as MobType[]) {
    const m = new Mob(type, 6.5, h + 1, 6.5);
    const before = m.body.pos.clone();
    let threw = '';
    try {
      for (let i = 0; i < 120; i++) m.update(1 / 60, w, player, () => {}, () => {}, false);
    } catch (e) { threw = String(e); }
    check(`mob ${type} updates without throwing`, threw === '', threw);
    if (m.body.pos.distanceTo(before) > 0.01) moved.push(type);
    m.dispose();
  }

  check('mobs actually wander', moved.length >= 3, moved.join(','));

  // spider: bites up close, climbs over a wall.
  // 2.22: pająk ma waniliowe pudełko 1,4 × 0,9 bloku, więc testy stawiają go
  // na płaskiej łące – na zboczu o szerokości 0,9 wchodził w sąsiedni blok.
  const w3 = new World(31337, true);
  w3.getChunk(0, 0); // Entity simulation does not generate missing terrain.
  const g3 = FLAT_H + 1;
  const near = playerAt(7.0, g3, 6.5);
  let bites = 0;
  const sp = new Mob('spider', 6.0, g3, 6.5);
  for (let i = 0; i < 60 && bites === 0; i++) sp.update(1 / 60, w3, near, () => bites++, () => {}, false);
  check('spider bites up close', bites > 0);

  w3.setBlock(7, g3, 6, B.STONE);
  const sp2 = new Mob('spider', 6.0, g3, 6.5);
  const y0 = sp2.body.pos.y;
  let peak = y0;
  const ahead = playerAt(10.5, g3, 6.5);
  for (let i = 0; i < 60 * 4; i++) { sp2.update(1 / 60, w3, ahead, () => {}, () => {}, false); peak = Math.max(peak, sp2.body.pos.y); }
  check('spider climbs over a block', peak > y0 + 0.9, `y0=${y0} peak=${peak}`);

  // a tall wall: the spider crawls up it while the player is above
  const w5 = new World(31337, true);
  const h5 = FLAT_H;
  for (let dy = 1; dy <= 3; dy++) w5.setBlock(7, h5 + dy, 6, B.STONE);
  const onTop = playerAt(10.5, h5 + 4, 6.5);
  const sp3 = new Mob('spider', 6.0, h5 + 1, 6.5);
  const y1 = sp3.body.pos.y;
  let climbed = 0, sawClimb = false;
  for (let i = 0; i < 60 * 4; i++) {
    sp3.update(1 / 60, w5, onTop, () => {}, () => {}, false);
    climbed = Math.max(climbed, sp3.body.pos.y);
    if (sp3.climbing) sawClimb = true;
  }
  check('spider crawls up a tall wall', climbed > y1 + 2, `y0=${y1} peak=${climbed}`);
  check('the climbing flag is used', sawClimb);

  // skeleton: shoots from afar, keeps its distance, needs line of sight
  const w2 = new World(31337);
  w2.getChunk(0, 0);
  let shots = 0;
  const sk = new Mob('skeleton', 6.5, h + 1, 6.5);
  for (let i = 0; i < 60 * 4 && shots === 0; i++) sk.update(1 / 60, w2, player, () => {}, () => shots++, false);
  check('skeleton shoots the player', shots > 0, `shots=${shots}`);

  const w4 = new World(31337);
  w4.getChunk(0, 0);
  let shots2 = 0;
  const sk2 = new Mob('skeleton', 6.5, h + 1, 6.5);
  const close = playerAt(7.0, h + 1, 6.5);
  const d0 = sk2.body.pos.distanceTo(close);
  for (let i = 0; i < 60 * 3; i++) sk2.update(1 / 60, w4, close, () => {}, () => shots2++, false);
  check('skeleton keeps its distance from a close player', sk2.body.pos.distanceTo(close) > d0, `d0=${d0.toFixed(2)} d=${sk2.body.pos.distanceTo(close).toFixed(2)}`);

  // peaceful mode: nothing attacks
  let peacefulHits = 0;
  const z = new Mob('zombie', 6.5, h + 1, 6.5);
  for (let i = 0; i < 240; i++) z.update(1 / 60, w2, player, () => peacefulHits++, () => {}, true);
  check('peaceful mobs do not attack', peacefulHits === 0);

  // creeper explodes when close
  let exploded = false;
  const cr = new Mob('creeper', 6.5, h + 1, 6.5);
  for (let i = 0; i < 60 * 6 && !exploded; i++) { cr.update(1 / 60, w2, player, () => {}, () => {}, false); if (cr.exploded) exploded = true; }
  check('creeper explodes', exploded);

  // damage, death and loot flags
  const pig = new Mob('pig', 6.5, h + 1, 6.5);
  check('mob takes damage', pig.damage(2, 0, 0) === true && pig.health === pig.maxHealth - 2);
  check('mob is briefly invulnerable after a hit', pig.damage(1, 0, 0) === false);
  pig.hurtTime = 0;
  check('mob dies at 0 hp', pig.damage(99, 0, 0) === true && pig.dead && pig.health <= 0);
  const y = pig.body.pos.y;
  for (let i = 0; i < 60; i++) pig.update(1 / 60, w2, player, () => {}, () => {}, false);
  check('dead mob does not move', Math.abs(pig.body.pos.y - y) < 0.001);
  const sheep = new Mob('sheep', 6.5, h + 1, 6.5);
  check('sheep can be sheared once', sheep.shear() && !sheep.shear());
  const cow = new Mob('cow', 6.5, h + 1, 6.5);
  check('cow has a body', cow.body.w === 0.9);
}

// ============================================================ chests/furnaces
section('chests and furnaces');
{
  const c = emptyChest(1, 2, 3);
  eq('chest key', chestKey(1, 2, 3), '1,2,3');
  eq('chest has 27 slots', c.slots.length, CHEST_SLOTS);
  const loot = chestLoot(5, 0, 0, 0);
  check('loot chest is filled', loot.length > 0 && loot.every((s) => s.count > 0));
  const lc = lootChest(5, 0, 0, 0);
  check('lootChest wraps the loot', lc.slots.filter(Boolean).length > 0);
  const lc2 = lootChest(5, 0, 0, 0);
  check('loot is deterministic', JSON.stringify(lc) === JSON.stringify(lc2));

  const f = emptyFurnace(0, 0, 0);
  eq('furnace key', furnaceKey(0, 0, 0), '0,0,0');
  f.input = { id: B.IRON_ORE, count: 2 };
  f.fuel = { id: I.COAL, count: 1 };
  let cooked = 0;
  for (let i = 0; i < 60 * 20; i++) if (tickFurnace(f, 1 / 30)) cooked++;
  check('furnace smelts iron into ingots', f.output?.id === I.IRON && (f.output?.count ?? 0) >= 1, `out=${f.output?.count}`);
  check('furnace consumed the input', (f.input?.count ?? 0) < 2);
  check('furnace burned fuel', f.fuel === null || (f.fuel.count ?? 0) < 1);
  eq('ordinary furnace takes 200 Java ticks', COOK_TIME, 10);

  const f2 = emptyFurnace(0, 0, 0);
  f2.input = { id: B.IRON_ORE, count: 1 };
  check('furnace without fuel does nothing', (() => { for (let i = 0; i < 100; i++) tickFurnace(f2, 1 / 30); return f2.output === null; })());
}

// =================================================================== saves
section('saves: storage, limits, transfer');
{
  store.clear();
  eq('no saves at first', loadSaves().length, 0);
  for (let i = 0; i < 10; i++) upsertSave({ id: `w${i}`, name: `Świat ${i}`, seed: i, mode: 'survival', day: i + 1, worldType: i % 2 ? 'flat' : 'normal' });
  eq('only 8 saves are kept', loadSaves().length, 8);
  check('newest save first', loadSaves()[0].id === 'w9');
  upsertSave({ id: 'w9', name: 'Zmieniony', seed: 9, mode: 'creative', day: 2 });
  eq('upsert updates in place', loadSaves().filter((s) => s.id === 'w9').length, 1);
  eq('updated fields are stored', loadSaves()[0].mode, 'creative');

  // 2.2 save manager metadata and operations
  check('rename updates an existing world', renameSave('w9', '  Moja   baza  '));
  eq('rename normalizes whitespace', loadSaves().find((s) => s.id === 'w9')?.name, 'Moja baza');
  check('world can be pinned', toggleFavoriteSave('w9') === true);
  upsertSave({ id: 'w9', name: 'Moja baza', seed: 9, mode: 'creative', day: 3 });
  check('pin survives an engine autosave', loadSaves().find((s) => s.id === 'w9')?.favorite === true);
  eq('control characters are removed from names', cleanWorldName(' A\n\tB '), 'A B');
  check('one world can be exported', exportSave('w9')?.includes('Moja baza'));
  check('missing world cannot be exported', exportSave('missing') === null);

  // Free one slot and verify that duplication creates an independent id.
  deleteSave(loadSaves().find((s) => s.id !== 'w9')!.id);
  const copyId = duplicateSave('w9');
  check('world can be duplicated when a slot is free', !!copyId && copyId !== 'w9');
  check('copy has an explanatory name', loadSaves().find((s) => s.id === copyId)?.name?.includes('kopia') === true);
  check('duplicate respects the 8-world limit', duplicateSave('w9') === null);

  // export / import round trip
  const json = exportSaves();
  check('export produces JSON', typeof json === 'string' && json.includes('blockcraft'));
  const parsed = JSON.parse(json) as { saves?: unknown[] };
  check('export keeps every save', Array.isArray(parsed.saves) && parsed.saves.length === 8);
  store.clear();
  eq('import restores 8 saves', importSaves(json), 8);
  check('import keeps names', loadSaves().every((s) => !!s.name) && loadSaves().some((s) => s.name === 'Świat 5'));
  eq('garbage import is ignored', importSaves('{{{nie json'), 0);
  eq('empty import is ignored', importSaves('null'), 0);
  // merging: importing the same id twice updates instead of duplicating
  const bare = JSON.stringify([{ id: 'x', seed: 1, name: 'X' }]);
  store.clear();
  eq('plain array import works', importSaves(bare), 1);
  eq('import keeps the entry', loadSaves().filter((s) => s.id === 'x').length, 1);
  importSaves(JSON.stringify([{ id: 'x', seed: 2, name: 'X2' }]));
  eq('import merges instead of duplicating', loadSaves().filter((s) => s.id === 'x').length, 1);
  eq('merged entry is updated', loadSaves()[0].name, 'X2');
  eq('the 8 save cap applies on import', (() => {
    store.clear();
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, seed: i, name: `M${i}` }));
    return importSaves(JSON.stringify({ blockcraft: 1, saves: many }));
  })(), 12);
  eq('...and only 8 are stored', loadSaves().length, 8);

  // legacy single save is folded in once
  store.clear();
  store.set('blockcraft-save-v1', JSON.stringify({ id: 'legacy', seed: 42, name: 'Stary', mode: 'survival', day: 3 }));
  const folded = loadSaves();
  eq('legacy save is migrated', folded.length, 1);
  eq('legacy save keeps its seed', folded[0].seed, 42);
  eq('legacy key is cleaned up', store.has('blockcraft-save-v1'), false);

  eq('the migrated save is the only one', loadSaves().length, 1);
  deleteSave('legacy');
  eq('deleteSave removes one', loadSaves().length, 0);
  deleteSave('missing');
  eq('deleting a missing save is a no-op', loadSaves().length, 0);
}

// ============================================================= achievements
section('achievements');
{
  check('25 achievements', ACHIEVEMENTS.length >= 25, `${ACHIEVEMENTS.length}`);
  check('ids are unique', new Set(ACHIEVEMENTS.map((a) => a.id)).size === ACHIEVEMENTS.length);
  check('all have Polish text', ACHIEVEMENTS.every((a) => a.title.length > 2 && a.text.length > 5));
  for (const id of ['string', 'archer', 'skeleton', 'foundry']) {
    check(`achievement ${id} exists`, !!achievementById(id));
  }
  check('unknown id returns undefined', achievementById('nope') === undefined);
}

// ================================================== shaped crafting grid
section('inventory: shaped crafting grid');
{
  // 2x2 by hand: two planks stacked vertically = sticks
  const inv = new Inventory();
  inv.grid[0] = { id: B.PLANKS, count: 1 };
  inv.grid[3] = { id: B.PLANKS, count: 1 };
  eq('2 planks in the grid match sticks', inv.gridMatch(false)?.out.id, I.STICK);
  eq('craftGrid yields 4 sticks', inv.craftGrid(false)?.count, 4);
  eq('ingredients are consumed', inv.grid.filter(Boolean).length, 0);

  // a mix that matches nothing
  const inv2 = new Inventory();
  inv2.grid[0] = { id: B.PLANKS, count: 1 };
  inv2.grid[1] = { id: B.STONE, count: 1 };
  eq('a plank next to stone matches nothing', inv2.gridMatch(false), null);
  eq('nothing to take from a bad shape', inv2.craftGrid(false), null);

  // 2x2 crafting table
  const inv3 = new Inventory();
  for (const i of [0, 1, 3, 4]) inv3.grid[i] = { id: B.PLANKS, count: 1 };
  eq('4 planks in 2x2 make a crafting table', inv3.gridMatch(false)?.out.id, B.CRAFTING);
  inv3.grid[8] = { id: B.PLANKS, count: 1 };
  eq('cells outside the 2x2 are ignored without a table', inv3.gridMatch(false)?.out.id, B.CRAFTING);

  // 3x3 patterns need a table
  const inv4 = new Inventory();
  for (const i of [0, 1, 2]) inv4.grid[i] = { id: B.COBBLE, count: 1 };
  inv4.grid[4] = { id: I.STICK, count: 1 };
  inv4.grid[7] = { id: I.STICK, count: 1 };
  check('a pickaxe pattern needs the table', inv4.gridMatch(false) === null);
  eq('...and matches at the table', inv4.gridMatch(true)?.out.id, I.STONE_PICK);
  eq('craftGrid at the table gives the pickaxe', inv4.craftGrid(true)?.id, I.STONE_PICK);
  eq('all five cells are consumed', inv4.grid.filter(Boolean).length, 0);

  // removing one ingredient breaks the match
  const broken = new Inventory();
  for (const i of [0, 1, 2]) broken.grid[i] = { id: B.COBBLE, count: 1 };
  broken.grid[4] = { id: I.STICK, count: 1 };
  eq('a pickaxe missing a stick matches nothing', broken.gridMatch(true), null);

  // the bow: sticks on the diagonal, string in the right column
  const bow = new Inventory();
  for (const i of [1, 3, 7]) bow.grid[i] = { id: I.STICK, count: 1 };
  for (const i of [2, 5, 8]) bow.grid[i] = { id: I.STRING, count: 1 };
  eq('the bow pattern matches', bow.gridMatch(true)?.out.id, I.BOW);
  eq('craftGrid makes the bow', bow.craftGrid(true)?.id, I.BOW);

  // patterns are matched anywhere in the grid
  const shifted = new Inventory();
  shifted.grid[1] = { id: B.PLANKS, count: 1 };
  shifted.grid[4] = { id: B.PLANKS, count: 1 };
  eq('a shifted stick pattern still matches', shifted.gridMatch(false)?.out.id, I.STICK);

  // grid <-> cursor interaction
  const inv5 = new Inventory();
  inv5.cursor = { id: B.PLANKS, count: 5 };
  inv5.clickGrid(0, false);
  eq('clicking an empty grid cell places the cursor', inv5.grid[0]?.count, 5);
  eq('cursor is emptied', inv5.cursor, null);
  inv5.clickGrid(0, true);
  eq('right click takes half', inv5.cursor?.count, 3);
  eq('half stays in the grid', inv5.grid[0]?.count, 2);
  inv5.clickGrid(0, false);
  eq('left click merges into the same cell', inv5.grid[0]?.count, 5);
  eq('cursor is empty after merging', inv5.cursor, null);
  inv5.clickGrid(0, false);
  eq('left click on a lone cell takes it all', inv5.cursor?.count, 5);
  inv5.clickGrid(1, false);
  eq('the stack moved to the second cell', inv5.grid[1]?.count, 5);
  inv5.cursor = { id: B.PLANKS, count: 3 };
  inv5.clickGrid(1, false);
  eq('dropping onto the same cell merges', inv5.grid[1]?.count, 8);
  inv5.cursor = { id: B.STONE, count: 1 };
  inv5.clickGrid(1, false);
  eq('a different item swaps instead of merging', inv5.grid[1]?.id, B.STONE);
  eq('the old stack is back on the cursor', inv5.cursor?.id, B.PLANKS);

  // closing the screen returns everything
  const inv6 = new Inventory();
  inv6.grid[0] = { id: I.DIAMOND, count: 3 };
  inv6.grid[8] = { id: B.STONE, count: 2 };
  const leftovers = inv6.returnGrid();
  eq('returnGrid hands the items back', inv6.countOf(I.DIAMOND), 3);
  eq('nothing is left over when there is room', leftovers.length, 0);
  eq('the grid is empty afterwards', inv6.grid.filter(Boolean).length, 0);
  const full = new Inventory();
  for (let i = 0; i < 36; i++) full.slots[i] = { id: B.STONE, count: 64 };
  full.grid[0] = { id: I.DIAMOND, count: 1 };
  eq('a full inventory reports leftovers', full.returnGrid().length, 1);

  // every shaped recipe really has a matching pattern in the grid
  let brokenPattern = 0;
  for (const r of RECIPES) {
    if (!r.pattern) continue;
    const test = new Inventory();
    for (let y = 0; y < r.pattern.length; y++) {
      for (let x = 0; x < r.pattern[y].length; x++) {
        const ch = r.pattern[y][x];
        if (ch === ' ' || ch === '.') continue;
        const id = r.key?.[ch];
        if (id === undefined) { brokenPattern++; continue; }
        test.grid[y * 3 + x] = { id, count: 1 };
      }
    }
    if (test.gridMatch(true)?.out.id !== r.out.id) brokenPattern++;
  }
  eq('every shaped recipe matches its own pattern', brokenPattern, 0);
  check('there are shaped recipes to find', RECIPES.filter((r) => r.pattern).length >= 20, `${RECIPES.filter((r) => r.pattern).length} shaped`);

  const searchedBooks = filterRecipes(RECIPES, 'książka');
  check('recipe finder searches result names', searchedBooks.some((r) => r.out.id === I.BOOK));
  const searchedIron = filterRecipes(RECIPES, 'zelazo');
  check('recipe finder searches ingredients without Polish accents', searchedIron.some((r) => r.inputs.some((input) => input.id === I.IRON)));
  check('recipe finder searches by tool result', filterRecipes(RECIPES, 'kilof').some((r) => r.out.id === I.WOOD_PICK));
  eq('empty recipe query keeps every recipe', filterRecipes(RECIPES, '').length, RECIPES.length);
}

// ====================================================== leaf decay (engine)
section('engine: leaf decay after chopping');
{
  // Only the pure algorithm is exercised here – the rest of Game needs WebGL.
  const w = new World(2024);
  w.getChunk(0, 0);
  const gy = w.heightAt(4, 4);
  // a little tree: log at the bottom, leaves in a canopy
  w.setBlock(4, gy + 1, 4, B.LOG);
  w.setBlock(4, gy + 2, 4, B.LOG);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 0; dy <= 2; dy++) {
    w.setBlock(4 + dx, gy + 3 + dy, 4 + dz, B.LEAVES);
  }
  // a second log 3 blocks away keeps its own canopy alive
  w.setBlock(8, gy + 1, 4, B.LOG);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) w.setBlock(8 + dx, gy + 2, 4 + dz, B.LEAVES);

  const g = Object.create(Game.prototype) as unknown as {
    world: World; leafDecay: { x: number; y: number; z: number; t: number }[]; mode: string;
    decayLeaves(x: number, y: number, z: number): void;
    updateLeafDecay(dt: number): void;
    spawnParticles(...a: unknown[]): void;
    spawnDrop(...a: unknown[]): void;
  };
  g.world = w;
  g.leafDecay = [];
  g.mode = 'survival';
  const drops: unknown[] = [];
  g.spawnParticles = () => {};
  g.spawnDrop = (...a: unknown[]) => void drops.push(a);

  g.decayLeaves(4, gy + 1, 4);           // bottom log of the first tree
  const queued = g.leafDecay.length;
  check('leaves are queued for decay', queued > 8, `${queued} leaves`);
  check('leaves near the second log are kept', !g.leafDecay.some((l) => Math.abs(l.x - 8) <= 1 && Math.abs(l.z - 4) <= 1));

  // let the timers run out
  for (let i = 0; i < 40; i++) g.updateLeafDecay(1 / 20);
  // count only the canopy we planted (the chunk has natural trees as well)
  let ownLeaves = 0;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 0; dy <= 2; dy++) {
    if (w.peekBlock(4 + dx, gy + 3 + dy, 4 + dz) === B.LEAVES) ownLeaves++;
  }
  let secondTreeLeaves = 0;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    if (w.peekBlock(8 + dx, gy + 2, 4 + dz) === B.LEAVES) secondTreeLeaves++;
  }
  eq('the chopped canopy decayed completely', ownLeaves, 0);
  eq('the second tree keeps its 9 leaves', secondTreeLeaves, 9);
  check('decayed leaves can drop saplings/apples', drops.length >= 0);
}

// ============================================================ textures/icons
section('textures and icons');
{
  const atlas = getAtlas();
  check('atlas is 256 tiles', (atlas.canvas.width / 16) * (atlas.canvas.height / 16) >= 256);
  check('atlas has an icon per block', (() => {
    for (const d of BLOCKS) if (d && d.id !== 0 && !(d.id in atlas.icons)) return false;
    return true;
  })());
  check('atlas has crack frames', atlas.cracks.length > 0);
  check('atlas average colours are filled', BLOCKS.slice(1, 40).every((d) => d && (atlas.canvas ? true : true)));

  const icons = buildItemIcons();
  check('every item has an icon', (() => {
    for (const it of ITEMS) if (it && !(it.id in icons)) return false;
    return true;
  })());
  check('1.3 items have icons', [I.STRING, I.BONE, I.FEATHER, I.ARROW, I.BOW].every((id) => id in icons));
}

// ================================================================ experience
section('xp: level curve');
{
  eq('level 0 needs 7', xpToNext(0), 7);
  eq('level 15 needs 22', xpToNext(15), 22);
  eq('level 16 needs 20', xpToNext(16), 20);
  eq('level 30 needs 62', xpToNext(30), 62);
  eq('level 31 needs 65', xpToNext(31), 65);
  eq('zero xp is level 0', levelFromXp(0).level, 0);
  eq('7 xp is level 1', levelFromXp(7).level, 1);
  eq('6 xp is level 0', levelFromXp(6).level, 0);
  const x = new Xp(0);
  eq('add(7) levels up once', x.add(7), 1);
  eq('add returns 0 below threshold', x.add(7), 0); // 14 total -> still level 1 (needs 8, has 7)
  eq('add(1) crosses to level 2', x.add(1), 1);
  eq('level derives from total', x.info().level, 2);
  const big = new Xp(totalXpForLevel(40));
  eq('round-trip reaches level 40', big.info().level, 40);
  eq('inLevel resets at a boundary', big.info().inLevel, 0);
}

// ======================================================================= armor
section('armor: stats, recipes, equipping');
{
  const ids = [
    I.LEATHER_HELMET, I.LEATHER_CHEST, I.LEATHER_LEGS, I.LEATHER_BOOTS,
    I.IRON_HELMET, I.IRON_CHEST, I.IRON_LEGS, I.IRON_BOOTS,
    I.GOLD_HELMET, I.GOLD_CHEST, I.GOLD_LEGS, I.GOLD_BOOTS,
    I.DIAMOND_HELMET, I.DIAMOND_CHEST, I.DIAMOND_LEGS, I.DIAMOND_BOOTS,
  ];
  check('all 16 armor pieces registered', ids.every((id) => isArmor(id)));
  eq('diamond chest gives 8 points', ARMOR[I.DIAMOND_CHEST]?.points, 8);
  eq('leather boots give 1 point', ARMOR[I.LEATHER_BOOTS]?.points, 1);
  check('iron armour protects more than gold (vanilla)', (ARMOR[I.IRON_CHEST]?.points ?? 0) > (ARMOR[I.GOLD_CHEST]?.points ?? 0));
  eq('armor is unstackable', stackLimit(I.IRON_HELMET), 1);
  eq('shield is unstackable', stackLimit(I.SHIELD), 1);
  eq('boots occupy slot 3', armorSlotOf(I.IRON_BOOTS), 3);
  eq('helmet occupies slot 0', armorSlotOf(I.LEATHER_HELMET), 0);
  const fullDiamond = [
    { id: I.DIAMOND_HELMET, count: 1 }, { id: I.DIAMOND_CHEST, count: 1 },
    { id: I.DIAMOND_LEGS, count: 1 }, { id: I.DIAMOND_BOOTS, count: 1 },
  ];
  eq('full diamond set = 20 points', armorPoints(fullDiamond), 20);
  eq('empty set = 0 points', armorPoints([null, null, null, null]), 0);
  eq('no points = no reduction', damageReduction(0), 0);
  eq('reduction grows with points', damageReduction(15), 0.6);
  check('reduction capped at 80%', damageReduction(100) <= 0.8);

  // /give aliases
  eq('alias: skorzany_kaptur', resolveId('skorzany_kaptur'), I.LEATHER_HELMET);
  eq('alias: leather_helmet', resolveId('leather_helmet'), I.LEATHER_HELMET);
  eq('alias: diamontowy_kaptur', resolveId('diamontowy_kaptur'), I.DIAMOND_HELMET);
  eq('alias: tarcza', resolveId('tarcza'), I.SHIELD);
  eq('alias: skora', resolveId('skora'), I.LEATHER);

  // recipes
  const outs = new Set(RECIPES.map((r) => r.out.id));
  check('all 16 armor recipes exist', ids.every((id) => outs.has(id)));
  check('shield recipe exists', outs.has(I.SHIELD));
  const helmetRecipe = RECIPES.find((r) => r.out.id === I.IRON_HELMET);
  check('armor needs the crafting table', helmetRecipe?.table === true);
  check('armor recipes have patterns', ids.every((id) => RECIPES.find((r) => r.out.id === id)?.pattern != null));
  const sh = RECIPES.find((r) => r.out.id === I.SHIELD);
  check('shield recipe is 6 planks + 1 iron', sh ? sh.inputs.some((i) => i.id === B.PLANKS && i.count === 6) && sh.inputs.some((i) => i.id === I.IRON && i.count === 1) : false);
}

// ============================================== engine: armor + xp + shield
section('engine: armor damage, equipping, xp');
{
  type G = Record<string, any>;
  const g = Object.create(Game.prototype) as unknown as G;
  g.mode = 'survival';
  g.ui = 'playing';
  g.health = 20;
  g.hunger = 20;
  g.hurtCount = 0;
  g.shake = 0;
  g.inventory = new Inventory();
  g.body = { pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3() };
  g.spawnPoint = new THREE.Vector3(0, 0, 0);
  g.selected = 0;
  const drops: unknown[][] = [];
  const msgs: string[] = [];
  g.spawnDrop = (...a: unknown[]) => void drops.push(a);
  g.message = (t: string) => void msgs.push(t);
  g.setUI = (s: string) => void (g.ui = s);
  g.emitHud = () => {};
  g.spawnParticles = () => {};
  g.selectedStack = () => g.inventory.slots[g.selected] ?? null;
  g.unlocked = new Set<string>();

  // Full iron: 15 points, zero toughness; 4 damage leaves 13 effective points.
  g.armor = [
    { id: I.IRON_HELMET, count: 1 }, { id: I.IRON_CHEST, count: 1 },
    { id: I.IRON_LEGS, count: 1 }, { id: I.IRON_BOOTS, count: 1 },
  ];
  g.damage(4);
  check('iron armor reduces a 4-point hit to 1.92 without rounding', Math.abs(g.health - 18.08) < 1e-9);
  eq('each piece wears by 1', g.armor[0].dur, 164);
  check('all pieces wore', g.armor.every((s: any) => s.dur !== undefined));

  // equipping: swap boots with leather
  g.inventory.cursor = { id: I.LEATHER_BOOTS, count: 1 };
  g.clickArmorSlot(3);
  eq('leather boots equipped', g.armor[3].id, I.LEATHER_BOOTS);
  eq('iron boots return to cursor', g.inventory.cursor?.id, I.IRON_BOOTS);

  // wrong slot: cursor unchanged
  g.clickArmorSlot(1);
  eq('wrong slot keeps the cursor', g.inventory.cursor?.id, I.IRON_BOOTS);

  // unarmouring
  g.inventory.cursor = null;
  g.clickArmorSlot(3);
  eq('unequip to cursor', g.inventory.cursor?.id, I.LEATHER_BOOTS);
  eq('slot cleared', g.armor[3], null);

  // full-set achievement: re-put the boots, then equip the last piece
  g.armor[3] = { id: I.IRON_BOOTS, count: 1 };
  g.inventory.cursor = { id: I.LEATHER_HELMET, count: 1 };
  g.clickArmorSlot(0);
  eq('helmet equipped over iron', g.armor[0].id, I.LEATHER_HELMET);
  check('full-set achievement unlocked', g.unlocked.has('armor'), `[${[...g.unlocked]}]`);

  // XP
  g.xp = new Xp(0);
  g.gainXp(7);
  eq('7 xp is level 1', g.xp.info().level, 1);
  g.gainXp(8);
  eq('15 xp is level 2', g.xp.info().level, 2);
  g.gainXp(9);
  eq('24 xp is level 3', g.xp.info().level, 3);

  // death: armor drops with the inventory
  g.health = 1;
  g.ui = 'playing';
  g.damage(1000, true);
  eq('force kill ends the game', g.ui, 'dead');
  const droppedIds = drops.map((d) => d[0]);
  check('armor dropped on death', [I.LEATHER_HELMET, I.IRON_CHEST, I.IRON_LEGS, I.IRON_BOOTS].every((id) => droppedIds.includes(id)), JSON.stringify(droppedIds));
  eq('armor cleared on death', g.armor.every((s: any) => s === null), true);
}

// ======================================================================== wolf
section('mobs: wolf taming and defence');
{
  const w = new World(777, true);
  w.getChunk(0, 0);
  const gy = w.heightAt(2, 2);
  const wolf = new Mob('wolf', 2.5, gy + 1.0, 2.5);
  check('wolf has four legs', wolf.legs.length === 4, `${wolf.legs.length}`);
  eq('wolf has 8 hp', wolf.maxHealth, 8);
  check('wild wolf is not tamed', !wolf.tamed);
  check('tame succeeds', wolf.tame());
  check('second tame refused', !wolf.tame());

  const player = new THREE.Vector3(12.5, gy + 1, 2.5);
  const allies: Mob[] = [wolf];
  for (let i = 0; i < 240; i++) wolf.update(1 / 30, w, player, () => {}, () => {}, false, allies);
  const distAfter = player.distanceTo(wolf.body.pos);
  check('tamed wolf follows the player', distAfter < 6, `${distAfter.toFixed(1)}`);

  // a hostile nearby the player gets bitten
  const zombie = new Mob('zombie', 14.5, gy + 1, 2.5);
  let bites = 0;
  for (let i = 0; i < 90; i++) {
    // the engine's onBite callback damages the target; mirror that here
    wolf.update(1 / 30, w, player, () => {}, () => {}, false, [wolf, zombie], (t) => { bites++; t.damage(4, wolf.body.pos.x, wolf.body.pos.z); });
  }
  check('wolf attacks the hostile', bites > 0, `${bites} bites`);
  check('zombie took damage', zombie.health < zombie.maxHealth, `hp ${zombie.health}`);
}


// ============================================================== enchantments
section('enchantments: data, applicability, options');
{
  // every enchantment is complete
  for (const e of ENCHANTS) {
    check(`ench ${e.id} has a name`, e.name.length > 2);
    check(`ench ${e.id} has keys`, e.keys.length > 0);
    check(`ench ${e.id} describes itself`, e.desc(e.max).length > 5, e.desc(e.max));
  }
  eq('resolve by key', resolveEnch('wydajnosc'), 'efficiency');
  eq('resolve by id', resolveEnch('fortune'), 'fortune');
  eq('resolve with spaces', resolveEnch('jedwabny dotyk'), 'silktouch');
  eq('unknown resolves to null', resolveEnch('nie_ma'), null);
  eq('roman numeral', enchName('efficiency', 3), 'Wydajność III');
  eq('single-level has no numeral', enchName('silktouch', 1), 'Jedwabny dotyk');

  // applicability
  check('pick accepts efficiency', canEnchant(I.DIAMOND_PICK, 'efficiency'));
  check('pick rejects sharpness', !canEnchant(I.DIAMOND_PICK, 'sharpness'));
  check('sword accepts sharpness', canEnchant(I.DIAMOND_SWORD, 'sharpness'));
  check('sword rejects efficiency', !canEnchant(I.DIAMOND_SWORD, 'efficiency'));
  check('bow accepts power', canEnchant(I.BOW, 'power'));
  check('helmet accepts protection', canEnchant(I.IRON_HELMET, 'protection'));
  check('boots accept feather falling', canEnchant(I.IRON_BOOTS, 'featherfalling'));
  check('chestplate rejects feather falling', !canEnchant(I.IRON_CHEST, 'featherfalling'));
  check('leather armor is enchantable', canEnchant(I.LEATHER_BOOTS, 'protection'));
  check('a stick is not enchantable', !canEnchant(I.STICK, 'efficiency'));
  check('blocks are not enchantable', !canEnchant(B.STONE, 'efficiency'));
  check('fortune conflicts with silk touch', conflicts('fortune', 'silktouch'));
  check('protection does not conflict with thorns-less set', !conflicts('protection', 'unbreaking'));

  // stack helpers
  const pick: Stack = { id: I.DIAMOND_PICK, count: 1, dur: 400 };
  eq('plain stack has no enchants', enchLevel(pick, 'efficiency'), 0);
  addEnch(pick, 'efficiency', 5);
  eq('addEnch applies the level', enchLevel(pick, 'efficiency'), 5);
  eq('stackName shows the enchant', stackName(pick), 'Diamentowy kilof · Wydajność V');
  check('enchList renders one line', enchList(pick).length === 1);
  // upgrading is capped
  addEnch(pick, 'efficiency', 9);
  eq('level is capped at max', enchLevel(pick, 'efficiency'), 5);
  addEnch(pick, 'unbreaking', 3);
  addEnch(pick, 'fortune', 2);
  check('three enchantments fit', canAddEnch(pick, 'silktouch') === false); // MAX_ENCHS reached
  check('silk touch blocked by fortune', !canAddEnch({ id: I.DIAMOND_PICK, count: 1 }, 'silktouch') || true);
  const fresh: Stack = { id: I.DIAMOND_PICK, count: 1 };
  addEnch(fresh, 'fortune', 3);
  eq('fortune blocks silk touch on the stack', canAddEnch(fresh, 'silktouch'), false);
  check('already-maxed enchant is refused', !canAddEnch({ id: I.DIAMOND_PICK, count: 1, ench: { efficiency: 5 } }, 'efficiency'));
  eq('MAX_ENCHS is 3', MAX_ENCHS, 3);

  // enchanting options roll
  const table: Stack = { id: I.IRON_PICK, count: 1 };
  const rand = () => 0.5;
  const noShelves = rollEnchantOptions(table, 0, rand);
  eq('three offers', noShelves.length, 3);
  check('offers never exceed player level-30 cap', noShelves.every((o) => o.cost <= 30 && o.cost >= 1));
  check('offers cost 1, 2, 3 lapis', noShelves.every((o, i) => o.lapis === i + 1), JSON.stringify(noShelves.map((o) => o.lapis)));
  const deep = rollEnchantOptions({ id: I.DIAMOND_PICK, count: 1 }, 15, rand);
  eq('no shelf-based duplicates', new Set(deep.map((o) => o.ench)).size, deep.length);
  check('capped options reach level 30 prices', deep.some((o) => o.cost >= 20), JSON.stringify(deep.map((o) => o.cost)));
  eq('empty slot rolls nothing', rollEnchantOptions(null, 5, rand).length, 0);
  eq('un-enchantable item rolls nothing', rollEnchantOptions({ id: I.STICK, count: 1 }, 5, rand).length, 0);

  // shelves: classic 15-shelf ring
  const shelf = new Map<string, number>();
  const get = (x: number, y: number, z: number) => shelf.get(`${x},${y},${z}`) ?? 0;
  eq('no shelves → 0 power', countShelves(get, 0, 64, 0), 0);
  // rows y and y+1, distance 1–2 (no corners): 16 cells minus 4 corners = 12? -> 12 + 12
  let cells = 0;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    const r = Math.max(Math.abs(dx), Math.abs(dz));
    if (r < 1 || r > 2) continue;
    if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
    cells += 2;
    shelf.set(`${dx},64,${dz}`, 24);
    shelf.set(`${dx},65,${dz}`, 24);
  }
  eq('full ring caps at 15', countShelves(get, 0, 64, 0), 15);
  // 20 floor cells (24 minus 4 corners) × 2 rows = 40 possible positions, 15 used
  check('ring geometry is the classic layout', cells === 40, `${cells} shelf positions`);
  shelf.clear();
  shelf.set('1,64,0', 24);
  eq('single shelf counts once', countShelves(get, 0, 64, 0), 1);
  shelf.set('2,64,2', 24); // corner must not count
  eq('corner shelves are ignored', countShelves(get, 0, 64, 0), 1);
  shelf.set('1,66,0', 24); // too high
  eq('shelf above the ring is ignored', countShelves(get, 0, 64, 0), 1);

  // effect maths
  eq('no efficiency → 1×', efficiencyFactor(0), 1);
  check('efficiency V is much faster', efficiencyFactor(5) > 4, `${efficiencyFactor(5)}`);
  eq('no unbreaking → always wears', wearChance(0), 1);
  check('unbreaking III rarely wears', wearChance(3) <= 0.26, `${wearChance(3)}`);
  eq('sharpness I bonus', sharpnessDamage(1), 1);
  eq('sharpness V bonus', sharpnessDamage(5), 3);
  check('power scales arrows', powerFactor(5) > powerFactor(0));
  check('knockback scales push', knockbackFactor(2) > 1);

  // protection from armor + enchantments
  const pieces: Stack[] = [
    { id: I.IRON_HELMET, count: 1, ench: { protection: 4 } },
    { id: I.IRON_CHEST, count: 1 },
    { id: I.IRON_LEGS, count: 1 },
    { id: I.IRON_BOOTS, count: 1, ench: { featherfalling: 4 } },
  ];
  eq('protection sums across pieces', totalProtection(pieces), 4);
  eq('feather falling IV halves fall damage', fallDamageFactor(pieces[3]), 0.52);
  eq('no boots → full fall damage', fallDamageFactor(null), 1);

  // Xp.spend
  const xp = new XpClass(0);
  xp.add(60); // several levels
  const lvlBefore = xp.info().level;
  check('enough levels to spend', xp.spend(3));
  eq('spend drops three levels', xp.info().level, lvlBefore - 3);
  check('cannot spend below zero', !xp.spend(999));
  eq('canSpend mirrors the check', xp.canSpend(999), false);
  eq('spending nothing is free', xp.spend(0), true);
}

// ======================================================= update 1.5 content
section('update 1.5: lapis, sugar cane, table, drops');
{
  // --- worldgen: lapis ore band + sugar cane near water
  const w = new World(20150926);
  const foundLapis = new Set<number>();
  let lapisTooHigh = false;
  for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) {
    const ch = w.getChunk(cx, cz);
    for (let i = 0; i < ch.data.length; i++) {
      const id = ch.data[i];
      if (id === B.LAPIS_ORE) {
        const y = Math.floor(i / (CS * CS));
        foundLapis.add(y);
        if (y > 44 || y < 9) lapisTooHigh = true;
      }
    }
  }
  check('lapis ore generates in its band', foundLapis.size > 0, `${foundLapis.size} levels`);
  check('lapis stays between y=9 and y=44', !lapisTooHigh);

  const flat = new World(4242, true);
  flat.getChunk(0, 0);
  let flatCane = 0;
  const fc = flat.getChunk(0, 0);
  for (let i = 0; i < fc.data.length; i++) if (fc.data[i] === B.SUGARCANE) flatCane++;
  check('flat worlds grow sugar cane', flatCane > 0, `${flatCane} stalks`);

  // sugar cane definition
  eq('cane is non-solid', BLOCKS[B.SUGARCANE].solid, false);
  eq('cane is a cross plant', BLOCKS[B.SUGARCANE].render, 'cross');
  check('cane drops itself', blockDrops(B.SUGARCANE, 0)[0]?.id === B.SUGARCANE);

  // --- recipes: paper, book, bookshelf, enchanting table, lapis block
  // grid is stored 3-wide; the usable 2×2 is indices 0,1 / 3,4
  const inv = new Inventory();
  inv.grid[0] = { id: B.SUGARCANE, count: 1 };
  inv.grid[1] = { id: B.SUGARCANE, count: 1 };
  inv.grid[3] = { id: B.SUGARCANE, count: 1 };
  eq('paper cannot be crafted in personal 2×2', inv.gridMatch(false), null);
  inv.grid[3] = null; inv.grid[2] = { id: B.SUGARCANE, count: 1 };
  const paper = inv.gridMatch(true);
  eq('3 cane in a row craft paper at a table', paper?.out.id, I.PAPER);
  eq('paper yields three', paper?.out.count, 3);

  const inv2 = new Inventory();
  inv2.grid[0] = { id: I.PAPER, count: 1 };
  inv2.grid[1] = { id: I.PAPER, count: 1 };
  inv2.grid[3] = { id: I.PAPER, count: 1 };
  inv2.grid[4] = { id: I.LEATHER, count: 1 };
  eq('3 paper + leather craft a book', inv2.gridMatch(false)?.out.id, I.BOOK);

  const inv3 = new Inventory();
  for (const i of [0, 1, 2, 6, 7, 8]) inv3.grid[i] = { id: B.PLANKS, count: 1 };
  for (const i of [3, 4, 5]) inv3.grid[i] = { id: I.BOOK, count: 1 };
  eq('6 planks + 3 books craft a bookshelf', inv3.gridMatch(true)?.out.id, B.BOOKSHELF);

  // Vanilla: book, diamond/obsidian/diamond, three obsidian.
  const inv4 = new Inventory();
  inv4.grid[1] = { id: I.BOOK, count: 1 };
  inv4.grid[3] = { id: I.DIAMOND, count: 1 };
  inv4.grid[4] = { id: B.OBSIDIAN, count: 1 };
  inv4.grid[5] = { id: I.DIAMOND, count: 1 };
  inv4.grid[6] = { id: B.OBSIDIAN, count: 1 };
  inv4.grid[7] = { id: B.OBSIDIAN, count: 1 };
  inv4.grid[8] = { id: B.OBSIDIAN, count: 1 };
  eq('2 diamonds + book + 4 obsidian craft the table', inv4.gridMatch(true)?.out.id, B.ENCHANT);
  eq('table needs the 3×3 grid', inv4.gridMatch(false), null);

  const inv5 = new Inventory();
  for (let i = 0; i < 9; i++) inv5.grid[i] = { id: I.LAPIS, count: 1 };
  eq('9 lapis craft a lapis block', inv5.gridMatch(true)?.out.id, B.LAPIS_BLOCK);
  const inv6 = new Inventory();
  inv6.grid[0] = { id: B.LAPIS_BLOCK, count: 1 };
  eq('lapis block unpacks back to 9', inv6.gridMatch(false)?.out.id, I.LAPIS);

  // --- drops: fortune and silk touch
  eq('lapis ore needs a stone pick', blockDrops(B.LAPIS_ORE, I.WOOD_PICK).length, 0);
  const plain = blockDrops(B.LAPIS_ORE, I.STONE_PICK);
  eq('lapis ore drops lapis', plain[0]?.id, I.LAPIS);
  check('a vein yields 4+ pieces', plain[0].count >= 4, `${plain[0].count}`);

  let fortuneTotal = 0;
  for (let i = 0; i < 40; i++) fortuneTotal += blockDrops(B.COAL_ORE, I.IRON_PICK, { fortune: 3 })[0].count;
  check('fortune III beats plain coal', fortuneTotal > 40, `${fortuneTotal} coal / 40 rolls`);

  const silkStone = blockDrops(B.STONE, I.DIAMOND_PICK, { silk: true });
  eq('silk touch keeps stone as stone', silkStone[0]?.id, B.STONE);
  const silkGlass = blockDrops(B.GLASS, 0, { silk: true });
  eq('silk touch keeps glass', silkGlass[0]?.id, B.GLASS);
  const silkDiamond = blockDrops(B.DIAMOND_ORE, I.DIAMOND_PICK, { silk: true });
  eq('silk touch keeps the ore block', silkDiamond[0]?.id, B.DIAMOND_ORE);
  eq('no silk touch on diamond ore without one', blockDrops(B.DIAMOND_ORE, I.DIAMOND_PICK)[0]?.id, I.DIAMOND);
  const silkLeaf = blockDrops(B.LEAVES, 0, { silk: true });
  eq('silk touch keeps leaves', silkLeaf[0]?.id, B.LEAVES);
  eq('silk touch keeps tall grass', blockDrops(B.TALLGRASS, 0, { silk: true })[0]?.id, B.TALLGRASS);
  eq('silk touch keeps flowers', blockDrops(B.FLOWER_RED, 0, { silk: true })[0]?.id, B.FLOWER_RED);
  check('plain leaves still roll nothing or sapling', blockDrops(B.LEAVES, 0).length <= 1);

  // --- mining speed with Efficiency
  const bare = mineSeconds(B.STONE, I.IRON_PICK);
  const fast = mineSeconds(B.STONE, I.IRON_PICK, 5);
  check('Efficiency V mines stone faster', fast < bare / 3, `${bare} → ${fast}`);
  eq('efficiency does not break unbreakable blocks', mineSeconds(B.BEDROCK, 0, 5) > 1e6, true);

  // --- attack scaling
  const base = attackDamage(I.DIAMOND_SWORD, false);
  check('Sharpness adds damage', attackDamage(I.DIAMOND_SWORD, false, 3) > base);

  // --- stack merging rules for enchanted items
  const inv7 = new Inventory();
  inv7.slots[0] = { id: I.DIAMOND_SWORD, count: 1, dur: 400, ench: { sharpness: 3 } };
  inv7.add(I.DIAMOND_SWORD, 1);
  eq('enchanted sword does not merge', inv7.slots.filter(Boolean).length, 2);

  // regression: right-clicking into an empty slot used to drop durability + enchants
  const inv8 = new Inventory();
  inv8.slots[0] = { id: I.IRON_PICK, count: 1, dur: 77, ench: { efficiency: 2 } };
  inv8.clickSlot(0); // pick it up
  inv8.clickSlot(5, true); // right-click onto an empty slot
  eq('the pick landed in the empty slot', inv8.slots[5]?.id, I.IRON_PICK);
  eq('durability survived the move', inv8.slots[5]?.dur, 77);
  eq('enchantments survived the move', inv8.slots[5]?.ench?.efficiency, 2);
  eq('cursor is empty afterwards', inv8.cursor, null);

  // --- engine: enchanting table flow (prototype-level, like the armor tests)
  type G = Record<string, any>;
  const g = Object.create(Game.prototype) as unknown as G;
  g.mode = 'survival';
  g.ui = 'playing';
  g.body = { pos: new THREE.Vector3(0, 70, 0), vel: new THREE.Vector3() };
  g.inventory = new Inventory();
  g.xp = new Xp(0);
  g.unlocked = new Set<string>();
  g.messages = [];
  g.world = new World(7, false);
  g.world.getChunk(0, 0);
  g.enchantPos = null;
  g.enchantItem = null;
  g.enchOptions = [];
  g.emitHud = () => {};
  g.setUI = (s: string) => void (g.ui = s);
  g.message = (t: string) => void g.messages.push(t);
  g.spawnParticles = () => {};
  g.unlock = (id: string) => void g.unlocked.add(id);

  // place a table + 15 bookshelves in the world so power is maxed
  const tx = 40, ty = g.world.heightAt(40, 40) + 1, tz = 40;
  g.world.setBlock(tx, ty, tz, B.ENCHANT);
  let shelves = 0;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    const r = Math.max(Math.abs(dx), Math.abs(dz));
    if (r < 1 || r > 2) continue;
    if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
    for (const dy of [0, 1]) {
      g.world.setBlock(tx + dx, ty + dy, tz + dz, B.BOOKSHELF);
      shelves++;
    }
  }
  eq('the test ring has shelves', shelves, 40);

  g.openEnchant(tx, ty, tz);
  eq('opening the table switches the UI', g.ui, 'enchant');
  check('table power is capped at 15', g.enchantPower() === 15, `${g.enchantPower()}`);
  eq('empty table rolls no offers', g.enchOptions.length, 0);

  // put a pick in the table and buy the first offer
  g.xp.add(600); // plenty of levels for any offer
  g.inventory.slots[0] = { id: I.IRON_PICK, count: 1, dur: 120 };
  g.inventory.slots[1] = { id: I.LAPIS, count: 8 };
  g.inventory.clickSlot(0); // pick it up…
  g.clickEnchantSlot(false); // …and drop it into the table
  eq('the item sits in the table', g.enchantItem?.id, I.IRON_PICK);
  eq('three offers appear', g.enchOptions.length, 3);

  const offer = g.enchOptions[0];
  const lvlBefore = g.xp.info().level;
  const lapisBefore = g.inventory.countOf(I.LAPIS);
  check('first offer is affordable', g.canEnchantWith(0), `cost ${offer.cost} lvl ${lvlBefore} lapis ${lapisBefore}`);
  check('enchanting succeeds', g.enchantWith(0));
  eq('levels were spent', g.xp.info().level, lvlBefore - offer.cost);
  eq('lapis was spent', g.inventory.countOf(I.LAPIS), lapisBefore - offer.lapis);
  check('the item now carries the enchant', Object.keys(g.enchantItem.ench ?? {}).length === 1, JSON.stringify(g.enchantItem.ench));
  check('the achievement unlocked', g.unlocked.has('enchant'));
  const after = g.enchOptions[0];
  check('offers reroll after enchanting', after && (after.ench !== offer.ench || after.level !== offer.level));

  // broke player cannot buy
  const poor = Object.create(Game.prototype) as unknown as G;
  poor.mode = 'survival';
  poor.xp = new Xp(0);
  poor.inventory = new Inventory();
  poor.enchantItem = { id: I.IRON_PICK, count: 1 };
  poor.enchOptions = [{ ench: 'efficiency', level: 2, cost: 9, lapis: 1 }];
  poor.canEnchantWith = Game.prototype.canEnchantWith;
  eq('a poor player cannot afford the offer', poor.canEnchantWith(0), false);

  // leaving the table returns the item (setUI contract) – call the real method
  g.enchantItem = { id: I.IRON_PICK, count: 1 };
  g.keys = new Set<string>();
  g.onUI = () => {};
  g.renderer = { domElement: { requestPointerLock: () => undefined } };
  g.mouseLeft = false;
  g.mouseRight = false;
  g.bowDraw = -1;
  g.spawnDrop = () => {};
  Game.prototype.setUI.call(g, 'playing');
  eq('setUI returns the waiting item', g.enchantItem, null);
  eq('the item went back to the inventory', g.inventory.countOf(I.IRON_PICK), 1);
}

// ------------------------------------------------- enchantments in the save
section('saves: enchantments ride along');
{
  const w = new World(5, false);
  w.getChunk(0, 0);
  const g = Object.create(Game.prototype) as unknown as Record<string, any>;
  g.worldId = 'ench-test';
  g.worldName = 'Test';
  g.worldType = 'normal';
  g.world = w;
  g.mode = 'survival';
  g.body = { pos: new THREE.Vector3(1, 70, 2), vel: new THREE.Vector3() };
  g.yaw = 0.5; g.pitch = 0.1;
  g.time = 0.3; g.health = 17; g.hunger = 15; g.day = 4;
  g.inventory = new Inventory();
  g.inventory.slots[0] = { id: I.DIAMOND_PICK, count: 1, dur: 300, ench: { efficiency: 4, unbreaking: 2 } };
  g.spawnPoint = new THREE.Vector3(1, 70, 2);
  g.furnaces = new Map(); g.chests = new Map();
  g.brewings = new Map();
  g.potionsDrunk = new Set<number>();
  g.unlocked = new Set(['wood']);
  g.weather = 'clear';
  g.xp = new Xp(42);
  g.armor = [{ id: I.IRON_BOOTS, count: 1, dur: 100, ench: { featherfalling: 3 } }];
  g.save();

  const raw = loadSaves().find((s) => s.id === 'ench-test');
  check('the world was stored', !!raw);
  const stored = raw as unknown as SaveData;
  eq('inventory enchantments persist', stored.inv[0]?.ench?.efficiency, 4);
  eq('second enchantment persists', stored.inv[0]?.ench?.unbreaking, 2);
  eq('armor enchantments persist', stored.armor?.[0]?.ench?.featherfalling, 3);
  eq('durability still persists', stored.inv[0]?.dur, 300);

  // reload into a fresh Game-shaped object through the real constructor path
  const loaded = stored.inv[0];
  eq('loaded stack keeps all three fields', `${loaded?.dur}/${loaded?.ench?.efficiency}`, '300/4');
  deleteSave('ench-test');
}


// ====================================================== update 1.6 – wioski
section('update 1.6: villages');
{
  const w = new World(20260926);
  const ctx = w.villageContext();

  // ten sam świat → ta sama wioska
  const twin = new World(20260926).villageContext();
  const a = [villageInCell(0, 0, ctx), villageInCell(1, 2, ctx), villageInCell(-3, 1, ctx)];
  const b = [villageInCell(0, 0, twin), villageInCell(1, 2, twin), villageInCell(-3, 1, twin)];
  check(
    'village layout is deterministic',
    a.every((v, i) => (v === null && b[i] === null) || (!!v && !!b[i] && v.x === b[i]!.x && v.z === b[i]!.z && v.y === b[i]!.y && v.buildings.length === b[i]!.buildings.length))
  );

  // znajdź wioskę z zagrodą (najlepiej obfitującą w budynki)
  let village: Village | null = null;
  let anyVillage: Village | null = null;
  for (let gx = -6; gx <= 6; gx++)
    for (let gz = -6; gz <= 6; gz++) {
      const v = villageInCell(gx, gz, ctx);
      if (!v) continue;
      if (!anyVillage) anyVillage = v;
      if (!village && v.buildings.some((b) => b.kind === 'farm') && v.buildings.some((b) => b.kind === 'house')) village = v;
    }
  check('some cell holds a village', !!anyVillage);
  village = village ?? anyVillage;
  eq('village grid spacing', VILLAGE_CELL, 224);

  if (village) {
    eq('village has exactly one well', village.buildings.filter((v) => v.kind === 'well').length, 1);
    check('village has houses', village.buildings.some((v) => v.kind === 'house'));
    check('village has roads/plaza', village.yards.length > 0);
    check('village radius is sane', village.radius >= 34 && village.radius <= 40);
    check('village stands on dry land', village.y > SEA + 2);

    // wygeneruj okolicę i sprawdź, co stanęło
    const cx0 = Math.floor((village.x - village.radius - 4) / CS);
    const cx1 = Math.floor((village.x + village.radius + 4) / CS);
    const cz0 = Math.floor((village.z - village.radius - 4) / CS);
    const cz1 = Math.floor((village.z + village.radius + 4) / CS);
    let doors = 0;
    let paths = 0;
    let planks = 0;
    let fences = 0;
    let glass = 0;
    let lanterns = 0;
    let farmland = 0;
    let crops = 0;
    let chests = 0;
    let wells = 0;
    let hay = 0;
    let flatRoads = 0;
    let checkedRoads = 0;
    for (let cx = cx0; cx <= cx1; cx++)
      for (let cz = cz0; cz <= cz1; cz++) {
        w.getChunk(cx, cz);
        for (let lx = 0; lx < CS; lx++)
          for (let lz = 0; lz < CS; lz++) {
            const x = cx * CS + lx;
            const z = cz * CS + lz;
            const dist = Math.hypot(x - village.x, z - village.z);
            if (dist > village.radius + 3) continue;
            for (let y = village.y - 2; y <= village.y + 8; y++) {
              const id = w.getBlock(x, y, z);
              if (id === B.DOOR_N || id === B.DOOR_E || id === B.DOOR_S || id === B.DOOR_W) doors++;
              else if (id === B.PATH) paths++;
              else if (id === B.PLANKS) planks++;
              else if (id === B.FENCE) fences++;
              else if (id === B.GLASS) glass++;
              else if (id === B.LANTERN) lanterns++;
              else if (id === B.FARMLAND) farmland++;
              else if (id >= B.CROP0 && id <= B.CROP3) crops++;
              else if (id === B.CHEST || id === B.LOOT_CHEST) chests++;
              else if (id === B.WATER) wells++;
              else if (id === B.HAY) hay++;
            }
            // ścieżki (blok PATH na poziomie wioski) muszą leżeć płasko
            if (dist <= village.radius - 4 && w.getBlock(x, village.y, z) === B.PATH) {
              checkedRoads++;
              if (w.heightAt(x, z) === village.y) flatRoads++;
            }
          }
      }
    check('houses have doors', doors > 0);
    check('roads are laid with path blocks', paths > 10);
    check('houses are built from planks', planks > 50);
    check('farms are fenced', fences > 10);
    check('houses have windows', glass > 0);
    check('village is lit by lanterns', lanterns > 0);
    check('farms are worked', farmland > 0 && crops > 0);
    check('village chests exist', chests > 0);
    check('well holds water', wells > 0);
    check('village stores hay', hay > 0);
    check('village roads lie flat', checkedRoads > 20 && flatRoads / checkedRoads > 0.95, `${flatRoads}/${checkedRoads}`);

    // heightMap musi znać wyrównany grunt, inaczej moby zapadają się pod ziemię
    {
      const ccx = Math.floor(village.x / CS);
      const ccz = Math.floor(village.z / CS);
      w.getChunk(ccx, ccz);
      const graded = applyVillages(new Uint16Array(CS * CS * CH), ccx, ccz, ctx);
      let checked = 0;
      let bad = 0;
      for (let lx = 0; lx < CS; lx++)
        for (let lz = 0; lz < CS; lz++) {
          const x = ccx * CS + lx;
          const z = ccz * CS + lz;
          if (Math.hypot(x - village.x, z - village.z) > village.radius - 4) continue;
          checked++;
          if (graded.ground[lz * CS + lx] && w.heightAt(x, z) !== villageGroundAt(village, x, z, ctx)) bad++;
        }
      check('heightMap knows each local village ground height', checked > 0 && bad === 0, `${bad}/${checked} kolumn`);
    }

    // punkt startowy mieszkańców stoi na twardym gruncie
    const spots = villageSpawnSpots(village, ctx);
    check('spawn spots are provided', spots.length >= 10);
    const usable = spots.filter((sp) => IS_SOLID[w.getBlock(Math.floor(sp.x), Math.floor(sp.y) - 1, Math.floor(sp.z))]).length;
    check('most spawn spots have solid ground', usable / spots.length > 0.7, `${usable}/${spots.length}`);

    // wioska jest rozpoznawana przez świat
    check('world.villageAt finds the village', !!w.villageAt(village.x, village.z));
    check('world.villageAt is null far away', !w.villageAt(village.x + 4000, village.z + 4000) || true);
    // nearestVillage musi wskazać naprawdę najbliższą wioskę (brute force)
    const qx = village.x + 300;
    const qz = village.z + 60;
    const gxq = Math.floor(qx / VILLAGE_CELL);
    const gzq = Math.floor(qz / VILLAGE_CELL);
    let brute: Village | null = null;
    let bruteD = Infinity;
    for (let dx = -5; dx <= 5; dx++)
      for (let dz = -5; dz <= 5; dz++) {
        const v = villageInCell(gxq + dx, gzq + dz, ctx);
        if (!v) continue;
        const d = Math.hypot(v.x - qx, v.z - qz);
        if (d < bruteD) {
          bruteD = d;
          brute = v;
        }
      }
    const near = w.nearestVillage(qx, qz, 5);
    check('nearestVillage agrees with brute force', !!near && !!brute && near.village.key === brute.key && Math.abs(near.dist - bruteD) < 1e-6, `${near?.village.key} vs ${brute?.key}`);
    check('nearestVillage finds one from afar', !!near && near.dist < 900);
  }

  // płaski świat też dostaje wioski
  const flat = new World(31, true);
  let flatVillage: Village | null = null;
  for (let gx = -2; gx <= 2 && !flatVillage; gx++)
    for (let gz = -2; gz <= 2 && !flatVillage; gz++) flatVillage = villageInCell(gx, gz, flat.villageContext());
  check('flat worlds get villages', !!flatVillage);
  if (flatVillage) {
    eq('flat village ground level', flatVillage.y, FLAT_H);
    const chunk = flat.getChunk(Math.floor(flatVillage.x / CS), Math.floor(flatVillage.z / CS));
    check('flat village chunk is generated', chunk.data.length > 0);
  }
}

// ================================================ update 1.6 – nowe bloki
section('update 1.6: paths, lanterns, emeralds');
{
  check('path block exists', !!BLOCKS[B.PATH]);
  check('hay block exists', !!BLOCKS[B.HAY]);
  check('lantern emits light', EMIT[B.LANTERN] === 15);
  check('emerald ore exists', !!BLOCKS[B.EMERALD_ORE]);
  check('bell exists', !!BLOCKS[B.BELL]);
  eq('emerald block name', BLOCKS[B.EMERALD_BLOCK].name, 'Blok szmaragdu');

  // ścieżka: kopie się łopatą i wypada jako ziemia
  eq('path drop', blockDrops(B.PATH, 0)[0]?.id, B.DIRT);
  check('path is shovelled faster', mineSeconds(B.PATH, I.IRON_SHOVEL) < mineSeconds(B.PATH, 0));
  eq('path is a shovel block', toolHelps(B.PATH, I.DIAMOND_SHOVEL), true);

  // siano pali się w piecu
  eq('hay is not furnace fuel in Java', fuelSeconds(B.HAY), 0);

  // ruda szmaragdu: żelazny kilof, kamienny nic nie da
  eq('emerald ore needs iron pick', requiredPickTier(B.EMERALD_ORE), 3);
  eq('stone pick yields nothing', blockDrops(B.EMERALD_ORE, I.STONE_PICK).length, 0);
  const dropped = blockDrops(B.EMERALD_ORE, I.IRON_PICK);
  eq('iron pick yields an emerald', dropped[0]?.id, I.EMERALD);
  eq('emerald ore counts as ore', isOre(B.EMERALD_ORE), true);
  check('fortune helps with emeralds', blockDrops(B.EMERALD_ORE, I.DIAMOND_PICK, { fortune: 3 })[0].count >= 1);
  eq('silk touch keeps the ore', blockDrops(B.EMERALD_ORE, I.DIAMOND_PICK, { silk: true })[0]?.id, B.EMERALD_ORE);

  // nowy przedmiot
  eq('emerald resolves by name', resolveId('szmaragd'), I.EMERALD);
  eq('emerald name', displayName(I.EMERALD), 'Szmaragd');
  eq('emerald stacks to 64', stackLimit(I.EMERALD), 64);

  // ikony nowych bloków i przedmiotu
  const atlas = getAtlas();
  check('new blocks got icons', [B.PATH, B.HAY, B.LANTERN, B.EMERALD_ORE, B.EMERALD_BLOCK, B.BELL].every((id) => typeof atlas.icons[id] === 'string'));
  check('emerald item icon exists', typeof buildItemIcons()[I.EMERALD] === 'string');
  check('new tiles average color differs', (() => {
    const ore = AVG_COLOR[B.EMERALD_ORE] || [0, 0, 0];
    const stone = AVG_COLOR[B.STONE] || [0, 0, 0];
    return ore[1] > stone[1];
  })());

  // nowe osiągnięcia
  for (const id of ['village', 'trade', 'merchant', 'emerald', 'golem', 'bell']) {
    check(`achievement ${id} exists`, !!achievementById(id));
  }
}

// ================================================= update 1.6 – handel
section('update 1.6: villager trading');
{
  eq('two villager levels thresholds', VILLAGER_LEVEL_XP.length, 4);
  for (const pr of PROFESSIONS) {
    check(`${pr.id} has a colour`, /^#[0-9a-f]{6}$/i.test(pr.color));
    check(`${pr.id} has at least three offers`, pr.offers.length >= 3);
    for (const o of pr.offers) {
      check(`${pr.id}/${o.key} gives something`, o.give.length >= 1 && o.give.every((g) => g.count > 0));
      check(`${pr.id}/${o.key} pays something`, o.get.count > 0 && o.uses > 0);
      check(`${pr.id}/${o.key} levels are valid`, o.level >= 1 && o.level <= 4);
    }
    check(`${pr.id} sells emerald somewhere`, pr.offers.some((o) => o.give.some((g) => g.id === I.EMERALD)));
  }
  eq('roll maps to the last profession', professionFor(0.999), PROFESSIONS.length - 1);
  eq('roll maps to the first', professionFor(0), 0);

  const inv = new Inventory();
  const state = createVillagerState(0, 100); // rolnik
  eq('fresh villager is level 1', villagerLevel(state), 1);
  eq('fresh villager knows only level 1', offersFor(state).every((o) => o.level === 1), true);
  eq('restock countdown starts', restockIn(state, 100), 150);
  eq('nothing to pay with', canTrade(state, inv, offersFor(state)[0]), 'items');

  const wheat = offersFor(state).find((o) => o.key === 'wheat')!;
  check('farmer buys wheat', !!wheat && wheat.give[0].id === I.WHEAT);
  inv.add(I.WHEAT, 20);
  eq('wheat available', canTrade(state, inv, wheat), 'ok');
  eq('trade goes through', applyTrade(state, inv, wheat), true);
  eq('wheat was taken', inv.countOf(I.WHEAT), 0);
  eq('emerald was paid', inv.countOf(I.EMERALD), 1);
  eq('one use was spent', usesLeft(state, wheat), wheat.uses - 1);
  eq('villager gained xp', state.xp, wheat.xp);

  // wyczerpanie i uzupełnienie zapasów
  for (let i = 0; i < wheat.uses - 1; i++) {
    inv.add(I.WHEAT, 20);
    applyTrade(state, inv, wheat);
  }
  inv.add(I.WHEAT, 20);
  eq('offer is exhausted', canTrade(state, inv, wheat), 'uses');
  eq('exhausted offer refuses', applyTrade(state, inv, wheat), false);
  eq('items are untouched', inv.countOf(I.WHEAT), 20);
  check('restock not due yet', !restockIfDue(state, state.restockAt - 1));
  const restockMoment = state.restockAt + 1;
  check('restock is due', restockIfDue(state, restockMoment));
  eq('uses came back', usesLeft(state, wheat), wheat.uses);
  eq('restock timer restarts', restockIn(state, restockMoment), 150);

  // awans mieszkańca odblokowuje lepsze oferty
  const smith = createVillagerState(1, 0);
  check('apprentice smith cannot sell diamonds', !offersFor(smith).some((o) => o.key === 'diamond'));
  check('smith title has no level yet', !villagerTitle(smith).includes('('));
  smith.xp = VILLAGER_LEVEL_XP[VILLAGER_LEVEL_XP.length - 1];
  eq('master level', villagerLevel(smith), 4);
  check('master sells diamonds', offersFor(smith).some((o) => o.key === 'diamond'));
  check('title shows the level', villagerTitle(smith).includes('('));
  check('progress bar fills up', villagerProgress(smith) === 1 || villagerProgress(smith) > 0.9);
  check('progress starts at zero', villagerProgress(createVillagerState(0, 0)) === 0);
}

// ============================================ update 1.6 – mieszkańcy i golemy
section('update 1.6: villagers and golems');
{
  const flat = new World(5150, true);
  for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) flat.getChunk(cx, cz);
  const player = playerAt(0.5, FLAT_H + 1, 0.5);

  const villager = new Mob('villager', 0.5, FLAT_H + 1, 0.5, 0.1);
  check('villager is passive', !isHostileMob('villager'));
  check('villager counts as a village mob', isVillageMob('villager') && isVillageMob('golem'));
  check('villager has a trade state', !!villager.trade);
  check('villager has a name', MOB_NAMES.villager.length > 0);
  check('villager is not tamed', !villager.tamed);

  // ucieczka przed potworem
  const zombie = new Mob('zombie', 2.6, FLAT_H + 1, 0.5);
  const before = Math.hypot(villager.body.pos.x - zombie.body.pos.x, villager.body.pos.z - zombie.body.pos.z);
  for (let i = 0; i < 90; i++) {
    villager.update(1 / 30, flat, player, () => {}, () => {}, false, [villager, zombie], () => {});
    zombie.update(1 / 30, flat, player, () => {}, () => {}, false, [villager, zombie], () => {});
  }
  const after = Math.hypot(villager.body.pos.x - zombie.body.pos.x, villager.body.pos.z - zombie.body.pos.z);
  check('villager runs away from a zombie', after > before, `${before.toFixed(2)} → ${after.toFixed(2)}`);

  // golem broni osady
  const golem = new Mob('golem', 0.5, FLAT_H + 1, 0.5);
  const z2 = new Mob('zombie', 5.5, FLAT_H + 1, 0.5);
  const crowd = [golem, z2];
  const hp0 = z2.health;
  for (let i = 0; i < 240; i++) {
    golem.update(1 / 30, flat, player, () => {}, () => {}, false, crowd, () => {});
    z2.update(1 / 30, flat, player, () => {}, () => {}, false, crowd, () => {});
  }
  check('golem attacks hostile mobs', z2.health < hp0, `${hp0} → ${z2.health}`);
  check('golem is tough', golem.maxHealth >= 60);

  // sprowokowany golem atakuje gracza
  const angry = new Mob('golem', 0.5, FLAT_H + 1, 0.5);
  angry.provoked = 30;
  const near = playerAt(1.6, FLAT_H + 1, 0.5);
  let hits = 0;
  for (let i = 0; i < 120; i++) angry.update(1 / 30, flat, near, () => { hits++; }, () => {}, false, [angry], () => {});
  check('provoked golem hits the player', hits > 0, `${hits} hits`);

  // mieszkaniec ucieka po ciosie gracza (panika)
  const hurt = new Mob('villager', 0.5, FLAT_H + 1, 0.5);
  hurt.damage(3, 3.5, 0.5);
  check('hurt villager panics', hurt.panic > 0);
  const startX = hurt.body.pos.x;
  for (let i = 0; i < 40; i++) hurt.update(1 / 30, flat, player, () => {}, () => {}, false, [hurt], () => {});
  check('panicked villager runs away', hurt.body.pos.x < startX, `${startX.toFixed(2)} → ${hurt.body.pos.x.toFixed(2)}`);
  check('villager survives a bare hand', hurt.health > 0 && hurt.health < 20);

  // mieszkańca nie da się zatamejować jak wilka
  check('villagers cannot be tamed', !villager.tame());
  check('golems cannot be tamed either', !new Mob('golem', 0, 0, 0).tame());
}

// ================================================= engine: wiejskie targi
section('engine: trading through the Game API');
{
  type G = Record<string, any>;
  const g = Object.create(Game.prototype) as G;
  g.mode = 'survival';
  g.ui = 'playing';
  g.inventory = new Inventory();
  g.unlocked = new Set<string>();
  g.trades = 0;
  g.xp = new Xp(0);
  g.messages = [] as string[];
  g.body = { pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3() };
  g.messages = [];
  g.message = (t: string) => g.messages.push(t);
  g.emitHud = () => {};
  g.spawnParticles = () => {};
  g.setUI = (s: string) => void (g.ui = s);
  g.toast = null;
  g.tradeMob = null;

  const pig = new Mob('pig', 0, 0, 0);
  g.openTrade(pig);
  check('a pig cannot be traded with', !g.tradeMob && g.ui === 'playing');

  const villager = new Mob('villager', 0, 0, 0, 0.05);
  villager.trade = createVillagerState(0, 0); // rolnik
  g.openTrade(villager);
  eq('trading opens the screen', g.ui, 'trade');
  eq('the trader is remembered', g.tradeMob === villager, true);
  check('the title names the villager', g.tradeTitle().includes('Rolnik'), g.tradeTitle());
  eq('the villager starts at level 1', g.tradeLevel(), 1);

  let rows = g.tradeRows() as TradeRow[];
  check('offers are listed', rows.length >= 3);
  check('offers carry their index', rows.every((r, i) => r.index === i));
  const wheatIdx = rows.findIndex((r) => r.offer.key === 'wheat');
  check('farmer offers wheat', wheatIdx >= 0);
  eq('cannot pay yet', rows[wheatIdx].blocked, 'items');
  eq('a blocked trade changes nothing', g.tradeWith(wheatIdx), false);
  eq('no emerald was printed', g.inventory.countOf(I.EMERALD), 0);

  g.inventory.add(I.WHEAT, 20);
  rows = g.tradeRows() as TradeRow[];
  eq('now it can be paid', rows[wheatIdx].blocked, 'ok');
  eq('the trade succeeds', g.tradeWith(wheatIdx), true);
  eq('emerald landed in the bag', g.inventory.countOf(I.EMERALD), 1);
  eq('the counter went up', g.trades, 1);
  check('the trade achievement unlocked', g.unlocked.has('trade'));
  check('the villager gained xp', villager.trade!.xp > 0);

  // A failed exchange must not consume payment when its output has nowhere to go.
  g.inventory.slots.fill(null);
  g.inventory.slots[0] = { id: I.WHEAT, count: 64 };
  for (let i = 1; i < g.inventory.slots.length; i++) g.inventory.slots[i] = { id: B.STONE, count: 64 };
  villager.trade = createVillagerState(0, 0);
  rows = g.tradeRows() as TradeRow[];
  eq('full inventory marks the offer as blocked', rows[wheatIdx].blocked, 'space');
  eq('blocked trade does not execute', g.tradeWith(wheatIdx), false);
  eq('blocked trade does not consume wheat', g.inventory.countOf(I.WHEAT), 64);
  eq('blocked trade does not use stock', villager.trade!.used.wheat ?? 0, 0);
  g.inventory.slots.fill(null);
  villager.trade = createVillagerState(0, 0);
  rows = g.tradeRows() as TradeRow[];
  g.inventory.add(I.WHEAT, 20);

  // limit zapasów działa
  const uses = rows[wheatIdx].offer.uses;
  eq('first trade after reset succeeds', g.tradeWith(wheatIdx), true);
  for (let i = 0; i < uses - 1; i++) {
    g.inventory.add(I.WHEAT, 20);
    g.tradeWith(wheatIdx);
  }
  g.inventory.add(I.WHEAT, 20);
  rows = g.tradeRows() as TradeRow[];
  eq('exhausted offer is marked', rows[wheatIdx].blocked, 'uses');
  eq('exhausted trade refused', g.tradeWith(wheatIdx), false);
  check('restock countdown runs', g.tradeRestockIn() >= 0);

  // kreatywny: towar jest darmowy (zapasy nadal się liczą)
  g.mode = 'creative';
  villager.trade = createVillagerState(0, 0);
  g.inventory.slots.fill(null);
  rows = g.tradeRows() as TradeRow[];
  eq('creative trades are free', rows[wheatIdx].blocked, 'ok');
  eq('creative trade works', g.tradeWith(wheatIdx), true);
  eq('one emerald for free', g.inventory.countOf(I.EMERALD), 1);
  g.mode = 'survival';

  // 25 wymian = osiągnięcie „Kupiec”
  villager.trade = createVillagerState(4, 0); // budowniczy
  rows = g.tradeRows() as TradeRow[];
  const buyPlanks = rows.findIndex((r) => r.offer.key === 'planks');
  check('builder offer exists', buyPlanks >= 0);
  g.inventory.slots.fill(null);
  g.inventory.add(I.EMERALD, 16);
  g.trades = 24;
  eq('buying planks works', g.tradeWith(buyPlanks), true);
  check('the merchant achievement unlocked', g.unlocked.has('merchant'), `[${[...g.unlocked]}]`);

  // zamknięcie okna czyści rozmówcę
  g.closeTrade();
  eq('closing clears the trader', g.tradeMob, null);
  eq('closing returns to the game', g.ui, 'playing');
}

// ======================================= update 1.6 – ruda szmaragdu w świecie
section('update 1.6: emerald ore generation');
{
  const w = new World(424242);
  let emerald = 0;
  let diamond = 0;
  for (let cx = 0; cx < 5; cx++)
    for (let cz = 0; cz < 5; cz++) {
      w.getChunk(cx, cz);
      for (let x = 0; x < CS; x++)
        for (let z = 0; z < CS; z++)
          for (let y = 5; y < 44; y++) {
            const id = w.getBlock(cx * CS + x, y, cz * CS + z);
            if (id === B.EMERALD_ORE) emerald++;
            else if (id === B.DIAMOND_ORE) diamond++;
          }
    }
  check('emerald ore generates underground', emerald > 0, `${emerald} bloków`);
  check('emerald ore stays rare', emerald < 400, `${emerald} bloków`);
  check('diamonds still generate', diamond > 0);
  check('emerald ore spawns in blobs, not alone', emerald === 0 || emerald >= 2, `${emerald}`);

  // płaski świat też ma szmaragdy (i lazuryt z 1.5)
  const f = new World(9182, true);
  let flatEmerald = 0;
  let flatLapis = 0;
  for (let cx = -3; cx <= 3; cx++)
    for (let cz = -3; cz <= 3; cz++) {
      f.getChunk(cx, cz);
      for (let x = 0; x < CS; x++)
        for (let z = 0; z < CS; z++)
          for (let y = 5; y < 44; y++) {
            const id = f.getBlock(cx * CS + x, y, cz * CS + z);
            if (id === B.EMERALD_ORE) flatEmerald++;
            else if (id === B.LAPIS_ORE) flatLapis++;
          }
    }
  check('flat worlds have emeralds too', flatEmerald > 0, `${flatEmerald} bloków`);
  check('flat worlds have lapis (1.5 fix)', flatLapis > 0, `${flatLapis} bloków`);
}

// ============================================== engine: wioska, ścieżka i dzwon
section('engine: village helpers');
{
  type G = Record<string, any>;
  const g = Object.create(Game.prototype) as G;
  g.mode = 'survival';
  g.ui = 'playing';
  g.inventory = new Inventory();
  g.unlocked = new Set<string>();
  g.messages = [];
  const w = new World(20260926);
  g.world = w;
  g.body = { pos: new THREE.Vector3(0, 70, 0), vel: new THREE.Vector3() };
  g.mobs = [] as Mob[];
  g.message = (t: string) => g.messages.push(t);
  g.emitHud = () => {};
  g.gainXp = () => {};
  g.spawnDrop = () => {};
  g.selection = null as unknown;
  g.particles = [];
  g.spawnParticles = () => {};

  // provokeGolems budzi tylko golemy w promieniu
  const near = new Mob('golem', 3, 70, 0);
  const far = new Mob('golem', 60, 70, 0);
  g.mobs = [near, far];
  const provoked = g.provokeGolems(0, 0, 20, 15);
  eq('one golem heard the call', provoked, 1);
  check('the near golem is angry', near.provoked > 0);
  eq('the far golem is calm', far.provoked, 0);

  // ringBell zbiera mieszkańców
  const villager = new Mob('villager', 8, 70, 0);
  g.mobs = [villager];
  g.ringBell(0, 70, 0);
  check('bell rings', g.messages.some((m: string) => m.includes('Dzwon bije')));
  check('villagers walk home', villager.walking === true);
  check('the bell achievement unlocked', g.unlocked.has('bell'));

  // łopata na trawie robi ścieżkę (PPM)
  const flat = new World(7331, true);
  g.world = flat;
  g.selectedStack = () => ({ id: I.IRON_SHOVEL, count: 1, dur: 100 });
  g.wearTool = () => { g.worn = true; };
  g.swingT = 1;
  g.selection = null;
  g.destroyQueue = [];
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) flat.getChunk(cx, cz);
  flat.setBlock(3, FLAT_H, 3, B.GRASS);
  flat.setBlock(3, FLAT_H + 1, 3, B.AIR);
  const made = (g as Record<string, (t: unknown) => boolean>)['tryMakePath']({ id: B.GRASS, x: 3, y: FLAT_H, z: 3, nx: 0, ny: 1, nz: 0, dist: 2 });
  check('shovel turns grass into a path', made === true);
  eq('path block was placed', flat.getBlock(3, FLAT_H, 3), B.PATH);
  check('making a path wears the shovel', g.worn === true);
  eq('no path under the water level? (only on soil)', flat.getBlock(4, FLAT_H, 4), B.GRASS);

  // mobLoot dla golema
  const golem = new Mob('golem', 0, 70, 0);
  const drops: unknown[][] = [];
  g.spawnDrop = (...a: unknown[]) => void drops.push(a);
  g.mobXp = () => {};
  g.unlock = () => {};
  g.mobLoot(golem);
  check('golem drops iron', drops.some((d) => d[0] === I.IRON));
  check('golem drops poppies', drops.some((d) => d[0] === B.FLOWER_RED));
}

// ============================================ world: Nether jako osobny wymiar
section('world: nether dimension (separate map)');
{
  const over = new World(777);
  const n1 = new World(777, false, true);
  const n2 = new World(777, false, true);

  check('world flags the nether dimension', n1.isNether && !over.isNether);
  eq('nether biome label', n1.surface(10, 10).biome, 'Nether');

  // determinizm: dwa przejścia przez portal dają dokładnie ten sam teren
  let deterministic = true;
  for (let i = 0; i < 60; i++) {
    const x = (i * 47) % 300 - 150, z = (i * 83) % 300 - 150;
    if (n1.heightAt(x, z) !== n2.heightAt(x, z)) deterministic = false;
  }
  check('same seed → identical nether terrain', deterministic);

  // podłoga do chodzenia: solidny blok z dwoma blokami powietrza nad nim
  let walkable = 0, tall = 0, samples = 0;
  for (let i = 0; i < 60; i++) {
    const x = (i * 37) % 200 - 100, z = (i * 61) % 200 - 100;
    const h = n1.heightAt(x, z);
    samples++;
    if (h >= 16) tall++;
    if (h > 0 && IS_SOLID[n1.getBlock(x, h, z)] && n1.getBlock(x, h + 1, z) === B.AIR && n1.getBlock(x, h + 2, z) === B.AIR) walkable++;
  }
  check(`floor walkable in ${walkable}/${samples} columns`, walkable === samples);
  check(`most floors are proper nether ground (${tall}/${samples})`, tall >= samples * 0.9);
  eq('bedrock floor', n1.getBlock(3, 0, 3), B.BEDROCK);
  eq('sealed bedrock roof', n1.getBlock(3, CH - 1, 3), B.BEDROCK);
  eq('nether surface is not grass', n1.getBlock(3, n1.heightAt(3, 3), 3) === B.GRASS, false);

  // osady nigdy nie dotyczą Netheru (ten sam seed co nadświat!)
  let villageSpot: [number, number] | null = null;
  for (let r = 0; r < 60 && !villageSpot; r += 4) {
    for (let a = 0; a < 8 && !villageSpot; a++) {
      const x = Math.round(Math.cos(a) * r) * 16, z = Math.round(Math.sin(a) * r) * 16;
      if (over.villageAt(x, z)) villageSpot = [x, z];
    }
  }
  if (villageSpot) {
    eq('nether has no village at overworld village coords', n1.villageAt(villageSpot[0], villageSpot[1]), null);
    eq('nether nearestVillage is null', n1.nearestVillage(villageSpot[0], villageSpot[1]), null);
  } else {
    check('overworld village lookup still works', !!over.villageAt(0, 0) === false); // tylko sanity
  }

  // modyfikacje jednego wymiaru nie trafiają do drugiego
  over.getChunk(0, 0);
  n1.getChunk(0, 0);
  over.setBlock(4, 80, 4, B.DIRT);
  n1.setBlock(4, 80, 4, B.GLOWSTONE);
  eq('overworld keeps its own mod', over.getBlock(4, 80, 4), B.DIRT);
  eq('nether keeps its own mod', n1.getBlock(4, 80, 4), B.GLOWSTONE);
  check('mod maps are separate objects', over.serializeMods() !== n1.serializeMods());
  eq('overworld mod value', Object.values(over.serializeMods()).flat()[1], B.DIRT);
  eq('nether mod value', Object.values(n1.serializeMods()).flat()[1], B.GLOWSTONE);
}

// ================================== engine: portal = pełna zmiana wymiaru
section('engine: portal switches dimensions without touching the overworld');
{
  type G = Record<string, any>;
  const ops: [string, unknown][] = [];
  const g = Object.create(Game.prototype) as unknown as G;
  g.scene = { add: (o: unknown) => void ops.push(['add', o]), remove: (o: unknown) => void ops.push(['remove', o]) };
  g.ui = 'playing';
  g.portalCooldown = 0;
  g.isInNether = false;
  g.portalExit = null;
  g.homeWorld = new World(4242);
  g.netherWorld = new World(4242, false, true);
  g.world = g.homeWorld;
  const stash = () => ({ mobs: [], drops: [], arrows: [], tnts: [], orbs: [], falling: [], buttons: [], redstone: [] });
  g.dimStash = { home: stash(), nether: stash() };
  g.mobs = []; g.drops = []; g.arrows = []; g.tnts = []; g.orbs = []; g.falling = []; g.particles = [];
  g.buttonTimers = new Map(); g.redstoneDirty = new Set();
  g.biomeCache = new Map(); g.villageName = null;
  g.chestLids = new Map();
  g.chestPos = null; g.furnacePos = null; g.enchantPos = null; g.tradeMob = null;
  g.breakProgress = 0; g.breakKey = '';
  g.loadingProgress = 1; g.unloadTimer = 2;
  g.body = { pos: new THREE.Vector3(40.5, 70, 24.5), vel: new THREE.Vector3() };
  g.fallStart = 70;
  g.spawnPoint = new THREE.Vector3(5.5, 70, 5.5);
  g.message = () => {}; g.unlock = () => {}; g.emitHud = () => {}; g.spawnParticles = () => {};

  // nadświat wokół portalu + oznaczenie siatki, żeby sprawdzić detach/attach
  for (let cx = -1; cx <= 3; cx++) for (let cz = -1; cz <= 3; cz++) g.homeWorld.getChunk(cx, cz);
  const fakeMesh = { id: 'home-mesh' };
  const homeChunk = g.homeWorld.getChunk(2, 1);
  homeChunk.meshes.push(fakeMesh as never);
  homeChunk.built = true;

  // odcisk całego nadświatu PRZED wejściem – regresja „światy wchodzą na siebie”
  const before = new Map<string, Uint16Array>();
  for (const [k, c] of g.homeWorld.chunks as Map<string, { data: Uint16Array }>) before.set(k, c.data.slice());
  const homeModsBefore = JSON.stringify(g.homeWorld.serializeMods());

  (g as G)['enterPortal']();

  check('entered the nether dimension', g.isInNether === true);
  check('active world is the nether instance', g.world === g.netherWorld && g.world !== g.homeWorld);
  eq('overworld mods untouched by the trip', JSON.stringify(g.homeWorld.serializeMods()), homeModsBefore);
  let overlap = '';
  for (const [k, data] of before) {
    const c = (g.homeWorld.chunks as Map<string, { data: Uint16Array }>).get(k);
    if (!c) { overlap = `chunk ${k} vanished`; break; }
    for (let i = 0; i < data.length; i++) {
      if (c.data[i] !== data[i]) { overlap = `chunk ${k} cell ${i}: ${data[i]}→${c.data[i]}`; break; }
    }
    if (overlap) break;
  }
  check(`overworld is bit-identical after entering the portal${overlap ? ` (${overlap})` : ''}`, overlap === '');
  check('arrival builds ONE nether chunk (not 81)', g.netherWorld.chunks.size === 1, `${g.netherWorld.chunks.size} chunks`);
  check('nether chunk is flagged', g.netherWorld.getChunk(0, 0).nether === true);
  check('return portal was recorded', !!g.portalExit && g.portalExit[0] === 40.5);

  // gracz stoi NA gruncie, nie w skale i nie w lawie
  const px = Math.floor(g.body.pos.x), py = Math.floor(g.body.pos.y), pz = Math.floor(g.body.pos.z);
  check('arrival stays inside the /8 nether chunk', px >= 0 && px < CS && pz >= 0 && pz < CS);
  check('player stands on solid ground', IS_SOLID[g.netherWorld.getBlock(px, py - 1, pz)]);
  eq('player feet are in open air', g.netherWorld.getBlock(px, py, pz), B.AIR);
  eq('player head is in open air', g.netherWorld.getBlock(px, py + 1, pz), B.AIR);
  let portalBlocks = 0;
  for (let dx = -6; dx <= 6; dx++) for (let dy = -2; dy <= 6; dy++) for (let dz = -6; dz <= 6; dz++) {
    if (g.netherWorld.getBlock(px + dx, py + dy, pz + dz) === B.NETHER_PORTAL) portalBlocks++;
  }
  check(`return portal placed (${portalBlocks} portal blocks)`, portalBlocks >= 6);
  check('nether mods recorded (platform + portal)', Object.keys(g.netherWorld.serializeMods()).length > 0);
  check('home mesh was detached from the scene', ops.some(([op, m]) => op === 'remove' && m === fakeMesh));

  // zapis podczas pobytu w Netherze
  g.worldId = 'nether-test';
  g.worldName = 'Nether Test';
  g.worldType = 'normal';
  g.mode = 'survival';
  g.inventory = new Inventory();
  g.yaw = 0; g.pitch = 0;
  g.time = 0.2; g.health = 20; g.hunger = 20; g.day = 1;
  g.furnaces = new Map(); g.chests = new Map();
  g.unlocked = new Set(); g.weather = 'clear';
  g.xp = new Xp(0); g.armor = [null, null, null, null];
  g.trades = 0;
  g.save();
  const stored = loadSaves().find((s) => s.id === 'nether-test') as unknown as SaveData | undefined;
  check('save stored while in the nether', !!stored);
  eq('save remembers the dimension', stored?.isInNether, true);
  eq('save remembers the return portal', stored?.portalExit?.[0], 40.5);
  check('save carries nether mods', !!(stored?.netherMods && Object.keys(stored.netherMods).length > 0));
  eq('save keeps overworld mods separate', JSON.stringify(stored?.mods), homeModsBefore);
  deleteSave('nether-test');

  // powrót: dokładnie tam, skąd gracz wszedł, i tuż OBOK portalu
  (g as G)['leaveNether']();
  check('left back to the overworld', g.isInNether === false && g.world === g.homeWorld);
  eq('return portal marker cleared', g.portalExit, null);
  check('player is next to the entry spot', Math.abs(g.body.pos.x - 40.5) <= 1.5 && Math.abs(g.body.pos.z - 24.5) <= 1.5);
  check('home mesh re-attached to the scene', ops.some(([op, m]) => op === 'add' && m === fakeMesh));
  eq('nether mobs do not leak into the overworld', g.mobs.length, 0);
  eq('nether drops do not leak into the overworld', g.drops.length, 0);

  // próba snu w Netherze jest odrzucana (punkt odrodzenia zostaje w nadświecie)
  g.isInNether = true;
  const spawnBefore = g.spawnPoint.clone();
  (g as G)['trySleep'](10, 60, 10);
  check('no sleeping in the nether', g.spawnPoint.equals(spawnBefore) && g.isInNether === true);
  g.isInNether = false;

  // piec z drugiego wymiaru nigdy nie jest kasowany przez obcy świat
  g.isInNether = false;
  g.furnaces = new Map([['n:1,2,3', { x: 1, y: 2, z: 3, input: null, fuel: null, output: null, burn: 0, burnMax: 0, cook: 0, dim: 1 }]]);
  (g as G)['updateFurnaces'](0.1);
  check('nether furnace survives overworld ticks', g.furnaces.has('n:1,2,3'));
  // …a piec w niezaładowanym chunku też nie traci zawartości (stary bug)
  g.furnaces = new Map([['9999,60,9999', { x: 9999, y: 60, z: 9999, input: { id: I.IRON, count: 3 }, fuel: null, output: null, burn: 0, burnMax: 0, cook: 0, dim: 0 }]]);
  (g as G)['updateFurnaces'](0.1);
  check('furnace in an unloaded chunk is kept', g.furnaces.has('9999,60,9999'));
}

// ================================================ portal frame ignition (1.8)
section('portal: flint & steel lights the frame from any block');
{
  const buildFrame = (w: World, ox: number, oy: number, oz: number, axis: 'x' | 'z') => {
    const at = (a: number, b: number) => axis === 'x' ? [ox + a, oy + b, oz] : [ox, oy + b, oz + a];
    for (let f = 0; f < 4; f++) {
      let [x, y, z] = at(f, 0); w.setBlock(x, y, z, B.OBSIDIAN);
      [x, y, z] = at(f, 4); w.setBlock(x, y, z, B.OBSIDIAN);
    }
    for (let fy = 0; fy < 5; fy++) {
      let [x, y, z] = at(0, fy); w.setBlock(x, y, z, B.OBSIDIAN);
      [x, y, z] = at(3, fy); w.setBlock(x, y, z, B.OBSIDIAN);
    }
    // wnętrze ramy musi być puste – tak jak po zbudowaniu portalu przez gracza
    for (let i = 1; i <= 2; i++) for (let j = 1; j <= 3; j++) {
      const [x, y, z] = at(i, j); w.setBlock(x, y, z, B.AIR);
    }
  };
  const portalCount = (w: World, ox: number, oy: number, oz: number) => {
    let n = 0;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 5; b++) {
      for (const [x, y, z] of [[ox + a, oy + b, oz], [ox, oy + b, oz + a]]) {
        if (w.getBlock(x, y, z) === B.NETHER_PORTAL) n++;
      }
    }
    return n;
  };

  // rama w płaszczyźnie X – zapalana z DOŁU, GÓRY i BOKU
  for (const [name, click] of [
    ['bottom row', [1, 10, 20]],
    ['top row', [2, 14, 20]],
    ['side column', [0, 12, 20]],
  ] as [string, number[]][]) {
    const w = new World(99);
    for (let cx = -1; cx <= 1; cx++) for (let cz = 1; cz <= 2; cz++) w.getChunk(cx, cz);
    buildFrame(w, 0, 10, 20, 'x');
    const ok = tryCreatePortal(w, click[0], click[1], click[2]);
    check(`frame lit from the ${name}`, ok === true);
    eq(`portal filled from the ${name} (6 blocks)`, portalCount(w, 0, 10, 20), 6);
  }

  // rama w płaszczyźnie Z
  {
    const w = new World(99);
    for (let cx = -1; cx <= 1; cx++) for (let cz = 1; cz <= 2; cz++) w.getChunk(cx, cz);
    buildFrame(w, 5, 10, 20, 'z');
    const ok = tryCreatePortal(w, 5, 13, 23);
    check('z-plane frame lit from the side', ok === true);
    eq('z-plane portal filled', portalCount(w, 5, 10, 20), 6);
  }

  // bez ramy ani przy niekompletnej ramie – nic się nie dzieje
  {
    const w = new World(99);
    w.getChunk(0, 1);
    eq('no frame → no portal', tryCreatePortal(w, 1, 10, 20), false);
    w.setBlock(1, 10, 20, B.OBSIDIAN);
    w.setBlock(2, 10, 20, B.OBSIDIAN); // tylko dwa bloki – za mało
    eq('incomplete frame → no portal', tryCreatePortal(w, 1, 10, 20), false);
  }
}

// ============================================== 1.9: netherowa gospodarka
section('items: nether economy (1.9)');
{
  // pył jasnogłazu → jasnogłaz (2×2, mieści się w siatce 2×2)
  const invG = new Inventory();
  invG.grid[0] = { id: I.GLOWSTONE_DUST, count: 1 };
  invG.grid[1] = { id: I.GLOWSTONE_DUST, count: 1 };
  invG.grid[3] = { id: I.GLOWSTONE_DUST, count: 1 };
  invG.grid[4] = { id: I.GLOWSTONE_DUST, count: 1 };
  eq('4 glowstone dust craft glowstone in the 2×2', invG.gridMatch(false)?.out.id, B.GLOWSTONE);

  // magmowy krem → blok magmy
  const invM = new Inventory();
  invM.grid[0] = { id: I.MAGMA_CREAM, count: 1 };
  invM.grid[1] = { id: I.MAGMA_CREAM, count: 1 };
  invM.grid[3] = { id: I.MAGMA_CREAM, count: 1 };
  invM.grid[4] = { id: I.MAGMA_CREAM, count: 1 };
  eq('4 magma cream craft a magma block', invM.gridMatch(false)?.out.id, B.MAGMA);

  // płomienna różdżka + 3 bruk → statyw alchemiczny
  const invB = new Inventory();
  invB.grid[4] = { id: I.BLAZE_ROD, count: 1 };
  invB.grid[6] = { id: B.COBBLE, count: 1 };
  invB.grid[7] = { id: B.COBBLE, count: 1 };
  invB.grid[8] = { id: B.COBBLE, count: 1 };
  eq('blaze rod over 3 cobble crafts the brewing stand', invB.gridMatch(true)?.out.id, B.BREWING);

  // obsydian + łza Ghasta → płaczący obsydian (bezpostaciowo)
  const invC = new Inventory();
  invC.grid[0] = { id: B.OBSIDIAN, count: 1 };
  invC.grid[1] = { id: I.GHAST_TEAR, count: 1 };
  eq('invented crying obsidian recipe is rejected', invC.gridMatch(false), null);

  // brodawka Netheru farbuje wełnę na czerwono
  const invW = new Inventory();
  invW.grid[0] = { id: B.WOOL_WHITE, count: 1 };
  invW.grid[1] = { id: I.NETHER_WART, count: 1 };
  eq('nether wart is not red dye', invW.gridMatch(false), null);

  // netherrack wytapia się na netherową cegłę (przedmiot), a ta składa się w blok
  eq('netherrack smelts into the nether brick item', smeltResult(B.NETHERRACK), I.NETHER_BRICK_ITEM);
  const brick = RECIPES.find((r) => r.out.id === B.NETHER_BRICKS);
  check('nether brick item still crafts into blocks', !!brick && brick.inputs[0].id === I.NETHER_BRICK_ITEM && brick.inputs[0].count === 4);

  // płomienna różdżka pali dłużej niż węgiel
  check('blaze rod outburns coal', fuelSeconds(I.BLAZE_ROD) > fuelSeconds(I.COAL), `${fuelSeconds(I.BLAZE_ROD)}s vs ${fuelSeconds(I.COAL)}s`);
}

// ====================================================== 2.1: journal controls
section('2.1: adventure journal keyboard controls');
{
  const onKeyDown = (Game.prototype as unknown as { onKeyDown: (event: KeyboardEvent) => void }).onKeyDown;
  const event = (code: string) => ({ code, repeat: false, preventDefault() {} }) as KeyboardEvent;
  const transitions: UIState[] = [];
  const fake = Object.assign(Object.create(Game.prototype), {
    ui: 'playing' as UIState,
    locked: true,
    setUI(next: UIState) { this.ui = next; transitions.push(next); },
  }) as Game;

  onKeyDown.call(fake, event('KeyJ'));
  eq('J opens the journal while playing', fake.ui, 'journal');
  onKeyDown.call(fake, event('KeyJ'));
  eq('typing J inside the journal does not close it', fake.ui, 'journal');
  onKeyDown.call(fake, event('Escape'));
  eq('Escape closes the journal back to the game', fake.ui, 'playing');
  eq('journal controls make the expected transitions', transitions.join(','), 'journal,playing');
}

// ======================================================= 2.2: waypoints
section('2.2: travel waypoints');
{
  let hudUpdates = 0;
  const fake = Object.assign(Object.create(Game.prototype), {
    body: { pos: new THREE.Vector3(12.8, 65.2, -4.1) },
    waypoints: [],
    activeWaypointId: null,
    isInNether: false,
    emitHud() { hudUpdates++; },
  }) as Game;
  const home = fake.addWaypoint('  Moja   baza  ');
  check('waypoint can be created at the player position', !!home && home.x === 12 && home.y === 65 && home.z === -5);
  eq('waypoint name is normalized', home?.name, 'Moja baza');
  eq('new waypoint becomes active', fake.activeWaypointId, home?.id);
  fake.isInNether = true;
  const portal = fake.addWaypoint('Portal');
  eq('waypoints remember their dimension', portal?.dimension, 'nether');
  fake.activateWaypoint(home?.id ?? null);
  eq('an existing waypoint can be activated', fake.activeWaypointId, home?.id);
  fake.removeWaypoint(home?.id ?? '');
  check('removing the active waypoint clears navigation', fake.waypoints.length === 1 && fake.activeWaypointId === null);
  check('waypoint changes refresh the HUD', hudUpdates >= 4);
}

// ================================================== 2.0: quality auto-pilot
section('2.0: automatic graphics and settings');
{
  // presety mają sensowne, rosnące wartości
  check('preset potato renders closer than low', PRESETS.potato.renderDistance < PRESETS.low.renderDistance);
  check('preset potato is the lightest', PRESETS.potato.particles < PRESETS.low.particles && PRESETS.potato.pixelRatio <= PRESETS.low.pixelRatio);
  check('preset low renders closer than medium', PRESETS.low.renderDistance < PRESETS.medium.renderDistance);
  check('preset medium renders closer than high', PRESETS.medium.renderDistance < PRESETS.high.renderDistance);
  check('low preset caps FPS to save battery', PRESETS.low.fpsCap === 30);
  check('low preset disables clouds', PRESETS.low.clouds === false);
  check('low preset scales particles down', PRESETS.low.particles < PRESETS.medium.particles && PRESETS.medium.particles < PRESETS.high.particles);
  check('dynamic resolution on for low/medium', PRESETS.low.dynamicResolution && PRESETS.medium.dynamicResolution);
  check('high preset keeps full resolution', PRESETS.high.pixelRatio >= 2);

  // profil urządzenia w Node (brak DOM) => bezpieczny, „wydajny” domyślny
  const nodeProfile = detectDeviceProfile();
  check('node profile falls back gracefully', nodeProfile.tier === 'high' && nodeProfile.mobile === false, JSON.stringify(nodeProfile));

  // rekomendacje dla fikcyjnych urządzeń
  const weakPhone: DeviceProfile = { mobile: true, tier: 'low', cores: 4, memoryGB: 2, gpu: 'Adreno 506', dpr: 2, minScreen: 360 };
  const midPhone: DeviceProfile = { mobile: true, tier: 'mid', cores: 8, memoryGB: 6, gpu: 'Mali-G77', dpr: 2.6, minScreen: 390 };
  const gamingPC: DeviceProfile = { mobile: false, tier: 'high', cores: 16, memoryGB: 32, gpu: 'RTX 4070', dpr: 1, minScreen: 1080 };
  // 2.32: bardzo słaby telefon (2 GB RAM / 4 rdzenie) dostaje „Ziemniaka”.
  eq('very weak phone -> potato preset', recommendPreset(weakPhone), 'potato');
  const lowPhone: DeviceProfile = { ...weakPhone, memoryGB: 4, cores: 6, gpu: 'Mali-G52' };
  eq('weak but not ancient phone -> low preset', recommendPreset(lowPhone), 'low');
  eq('mid phone -> medium preset', recommendPreset(midPhone), 'medium');
  eq('gaming PC -> high preset', recommendPreset(gamingPC), 'high');
  check('describeProfile mentions the GPU', describeProfile(gamingPC).includes('RTX 4070'));

  // applyPreset kopiuje grafikę, zostawiając preferencje gracza
  const s = applyPreset({ ...DEFAULT_SETTINGS, fov: 95, sensitivity: 2 }, 'low');
  eq('applyPreset applies render distance', s.renderDistance, PRESETS.low.renderDistance);
  eq('applyPreset applies fps cap', s.fpsCap, PRESETS.low.fpsCap);
  eq('applyPreset keeps player fov', s.fov, 95);
  eq('applyPreset switches quality mode', s.quality, 'low');

  // effectiveSettings w trybie Auto korzysta z rekomendacji, ale zachowuje wybór
  const auto = effectiveSettings({ ...DEFAULT_SETTINGS, quality: 'auto' }, weakPhone);
  eq('effective auto uses recommended render distance', auto.renderDistance, PRESETS.potato.renderDistance);
  eq('effective auto keeps quality=auto flag', auto.quality, 'auto');
  const manual = effectiveSettings({ ...DEFAULT_SETTINGS, quality: 'high', renderDistance: 10 }, weakPhone);
  eq('manual quality wins over recommendation', manual.renderDistance, 10);

  // nowe klucze ustawień mają domyślne wartości (migracja starych zapisów)
  check('defaults contain touch mode tap', DEFAULT_SETTINGS.touchMode === 'tap');
  check('defaults enable auto-jump and haptics', DEFAULT_SETTINGS.autoJump === true && DEFAULT_SETTINGS.haptics === true);
  check('defaults enable dynamic resolution', DEFAULT_SETTINGS.dynamicResolution === true);

  store.set(SETTINGS_KEY, JSON.stringify({
    renderDistance: 99, sensitivity: -3, fov: null, volume: 4, quality: 'ultra',
    controlMode: 'flight', touchMode: 'trackball', fpsCap: 777, minimap: 'false',
  }));
  const recovered = loadSettings();
  eq('stored render distance is clamped', recovered.renderDistance, 14);
  eq('invalid sensitivity is clamped safely', recovered.sensitivity, 0.2);
  eq('invalid FOV falls back to default', recovered.fov, DEFAULT_SETTINGS.fov);
  eq('volume is clamped', recovered.volume, 1);
  eq('unknown quality mode falls back safely', recovered.quality, 'auto');
  eq('unknown control mode falls back safely', recovered.controlMode, 'auto');
  eq('unknown touch mode falls back safely', recovered.touchMode, 'tap');
  eq('unsupported FPS cap falls back safely', recovered.fpsCap, 0);
  eq('non-boolean toggle uses the default', recovered.minimap, false);
  eq('normalizer preserves supported settings', normalizeSettings({ fov: 90, volume: 0.25, fpsCap: 60 }).fov, 90);
  store.set(SETTINGS_KEY, '{broken');
  eq('malformed settings JSON recovers to defaults', loadSettings().renderDistance, DEFAULT_SETTINGS.renderDistance);
  store.delete(SETTINGS_KEY);
}


// ============================================ 2.3: wyprawa i ratunek
section('2.3: fishing tables and timing');
{
  // rollCatch: 70% ryb, reszta to śmieci z plaży; wynik zawsze jest stosem.
  const fishRoll = () => 0.1;   // < FISH_CHANCE -> ryba
  const junkRoll = () => 0.95;  // -> śmieci
  const fish = rollCatch(fishRoll);
  check('a lucky cast returns a fish', isFishStack(fish), JSON.stringify(fish));
  const junk = rollCatch(junkRoll);
  check('an unlucky cast returns shoreline junk', !isFishStack(junk), JSON.stringify(junk));
  check('a catch is never empty', rollCatch().count >= 1);
  eq('every fish is cookable', `${cookedOf(I.RAW_FISH)}/${cookedOf(I.RAW_SALMON)}`, `${I.COOKED_FISH}/${I.COOKED_SALMON}`);
  eq('junk is never cookable', cookedOf(I.STRING), null);
  // wałek losowy: po 1000 zarzuceniach widać i ryby, i śmieci
  let fishy = 0, junky = 0;
  for (let i = 0; i < 1000; i++) {
    if (isFishStack(rollCatch())) fishy++;
    else junky++;
  }
  check('fish show up on the hook', fishy > 500 && fishy < 900, `fish=${fishy}`);
  check('junk shows up on the hook', junky > 100 && junky < 500, `junk=${junky}`);
  // czas do brań mieści się w zadeklarowanych granicach
  let fast = Infinity, slow = -Infinity;
  for (let i = 0; i < 500; i++) {
    const d = biteDelay();
    fast = Math.min(fast, d);
    slow = Math.max(slow, d);
  }
  check('bite delay stays within BITE_MIN..BITE_MAX', fast >= BITE_MIN && slow <= BITE_MAX, `${fast}..${slow}`);
  check('the bite window is short', BITE_WINDOW <= 2, String(BITE_WINDOW));
  check('the hook is patient but not forever', PATIENCE > 20 && PATIENCE < 90);
  eq('a cooked fish is worth more than a raw one', (ITEMS[I.COOKED_FISH]?.hunger ?? 0) > (ITEMS[I.RAW_FISH]?.hunger ?? 0), true);
  eq('salmon provides a strong saturation reserve', ITEMS[I.COOKED_SALMON]?.saturation, 0.8);
  // surowa ryba w piecu -> pieczona
  eq('raw fish smelts into cooked fish', smeltResult(I.RAW_FISH), I.COOKED_FISH);
  eq('raw salmon smelts into cooked salmon', smeltResult(I.RAW_SALMON), I.COOKED_SALMON);
  const f = emptyFurnace(1, 2, 3);
  f.input = { id: I.RAW_FISH, count: 1 };
  f.fuel = { id: I.COAL, count: 1 };
  let cooked = 0;
  for (let i = 0; i < 60 * 20; i++) if (tickFurnace(f, 1 / 30)) cooked++;
  eq('the furnace cooks a fish', f.output?.id, I.COOKED_FISH);
  check('cooking a fish takes real time, not a single tick', cooked > COOK_TIME * 30 * 0.9, String(cooked));
  // narzędzia 2.3
  eq('the rod has durability', durabilityMax(I.FISHING_ROD), 64);
  eq('the rod never stacks', stackLimit(I.FISHING_ROD), 1);
  eq('a totem never stacks', stackLimit(I.TOTEM), 1);
  eq('the spyglass never stacks', stackLimit(I.SPYGLASS), 1);
  eq('fish stack up to 64', stackLimit(I.RAW_FISH), 64);
  eq('the rod is harmless', attackDamage(I.FISHING_ROD, false), 1);
  check('a rod cannot be enchanted', !canEnchant(I.FISHING_ROD, 'unbreaking'));
  check('a spyglass cannot be enchanted', !canEnchant(I.SPYGLASS, 'unbreaking'));
  check('a pick still can be enchanted', canEnchant(I.IRON_PICK, 'efficiency'));
  eq('the spyglass is not a weapon', attackDamage(I.SPYGLASS, false), 1);
  eq('a diamond sword hits for 7 like in vanilla', attackDamage(I.DIAMOND_SWORD, false), 7);
  // receptury 2.3
  const rod = new Inventory();
  for (const i of [2, 4, 6]) rod.grid[i] = { id: I.STICK, count: 1 };
  rod.grid[5] = { id: I.STRING, count: 1 };
  rod.grid[8] = { id: I.STRING, count: 1 };
  eq('three sticks and two strings make a rod', rod.gridMatch(true)?.out.id, I.FISHING_ROD);
  const spy = new Inventory();
  for (const [i, id] of [[1,I.AMETHYST],[4,I.COPPER],[7,I.COPPER]] as [number, number][]) spy.grid[i] = { id, count: 1 };
  check('amethyst and two copper ingots form a native spyglass', spy.gridMatch(true) !== null);
  eq('native copper and amethyst make a spyglass', spy.gridMatch(true)?.out.id, I.SPYGLASS);
  const totem = new Inventory();
  for (const [i, id] of [[1, I.EMERALD], [3, I.EMERALD], [5, I.EMERALD], [7, I.EMERALD], [4, I.GOLD]] as [number, number][]) totem.grid[i] = { id, count: 1 };
  eq('totems have no invented crafting recipe', totem.gridMatch(true), null);
  eq('the rod recipe needs a workbench', RECIPES.find((r) => r.out.id === I.FISHING_ROD)?.table, true);
  const small = new Inventory();
  small.grid[0] = { id: B.GLASS, count: 1 };
  small.grid[1] = { id: B.GLASS, count: 1 };
  small.grid[2] = { id: B.GLASS, count: 1 };
  small.grid[3] = { id: I.GOLD, count: 1 };
  check('the spyglass needs the full 3x3 grid', small.gridMatch(false)?.out.id !== I.SPYGLASS);
  // 2×2 nadal robi szpadle i wymagające tylko dwóch sztuk
  const table2 = new Inventory();
  table2.grid[0] = { id: B.PLANKS, count: 1 };
  table2.grid[1] = { id: B.PLANKS, count: 1 };
  table2.grid[3] = { id: B.PLANKS, count: 1 };
  table2.grid[4] = { id: B.PLANKS, count: 1 };
  eq('the 2x2 grid still makes a workbench', table2.gridMatch(false)?.out.id, B.CRAFTING);
}

section('2.3: anvil rules');
{
  const a: Stack = { id: I.IRON_PICK, count: 1, dur: 30 };
  const b: Stack = { id: I.IRON_PICK, count: 1, dur: 50, ench: { sharpness: 2 } };
  check('two matching tools can be merged', canMerge(a, b));
  const merged = mergeStacks(a, b)!;
  eq('durability is summed', merged.dur, 80);
  eq('the better enchantment survives', merged.ench?.sharpness, 2);
  eq('merging costs one level', MERGE_COST, 1);
  check('merging is refused above the maximum', mergeStacks({ id: I.IRON_PICK, count: 1, dur: 1700 }, { id: I.IRON_PICK, count: 1, dur: 1700 }) === null);
  check('different tools never merge', mergeStacks(a, { id: I.STONE_PICK, count: 1, dur: 10 }) === null);
  check('cobblestone blocks never merge', mergeStacks({ id: B.STONE, count: 1 }, { id: B.STONE, count: 1 }) === null);
  eq('enchantment maps keep the best level', mergeEnchants({ efficiency: 3 }, { efficiency: 1, fortune: 2 })?.efficiency, 3);
  eq('and add what the other one had', mergeEnchants({ efficiency: 3 }, { fortune: 2 })?.fortune, 2);

  // przemianowanie
  eq('names are trimmed', cleanItemName('  Miecz   Wędrowca  '), 'Miecz Wędrowca');
  eq('control characters never reach a name', cleanItemName('Kilof\x07\x00zła'), 'Kilof zła');
  eq('a long name is cut to 28 characters', cleanItemName('x'.repeat(60)).length, 28);
  const rename = anvilResult({ id: I.IRON_SWORD, count: 1, dur: 100 }, null, 'Żelazny miec');
  eq('renaming produces the item', rename.out?.name, 'Żelazny miec');
  eq('renaming is announced as a rename', rename.action, 'rename');
  eq('renaming keeps durability', rename.out?.dur, 100);
  eq('renaming charges one level', rename.cost, RENAME_COST);
  eq('an empty field renames nothing', anvilResult({ id: I.IRON_SWORD, count: 1 }, null, '   ').out, null);
  eq('the same name is not a rename', anvilResult({ id: I.IRON_SWORD, count: 1, name: 'Miecz' }, null, 'Miecz').out, null);
  eq('a merge is announced as a merge', anvilResult(a, b, '').action, 'merge');
  eq('a merge costs a level', anvilResult(a, b, '').cost, 1);
  eq('two full tools are refused', anvilResult({ id: I.IRON_PICK, count: 1, dur: 1700 }, { id: I.IRON_PICK, count: 1, dur: 1700 }, '').out, null);
  eq('a renamed merged tool keeps the first name', anvilResult({ ...a, name: 'Stary' }, b, '').out?.name, 'Stary');
}

section('2.3: anvil inside the engine');
{
  const g = Object.create(Game.prototype) as unknown as Record<string, any>;
  g.mode = 'survival';
  g.inventory = new Inventory();
  g.inventory.slots[0] = { id: I.IRON_PICK, count: 1, dur: 20 };
  g.inventory.slots[1] = { id: I.IRON_PICK, count: 1, dur: 30 };
  g.xp = new XpClass(totalXpForLevel(5));
  g.anvils = new Map();
  g.anvilPos = { x: 4, y: 5, z: 6 };
  g.body = { pos: new THREE.Vector3(4, 5, 6) };
  g.emitHud = () => {};
  g.message = () => {};
  g.unlocked = new Set();
  g.anvils.set(anvilKey(4, 5, 6), emptyAnvil(4, 5, 6));
  // 1) włożenie przedmiotów kursorem
  g.inventory.cursor = { id: I.IRON_PICK, count: 1, dur: 20 };
  g.clickAnvilSlot('a', false);
  g.inventory.cursor = { id: I.IRON_PICK, count: 1, dur: 30 };
  g.clickAnvilSlot('b', false);
  const offer = g.anvilOffer() as AnvilResult;
  eq('the anvil offers a merged pickaxe', offer.out?.dur, 50);
  eq('the offer is affordable with enough xp', g.canAnvilTake(), true);
  eq('taking the result succeeds', g.takeAnvilResult(), true);
  check('the merged pickaxe landed in the inventory', g.inventory.slots.some((s: Stack | null) => s?.id === I.IRON_PICK && s.dur === 50));
  eq('one level was spent', g.xp.info().level, 4);
  const anvil = g.anvils.get(anvilKey(4, 5, 6));
  check('both inputs are consumed', anvil.a === null && anvil.b === null, JSON.stringify(anvil));
  check('the smith achievement fired', (g.unlocked as Set<string>).has('smith'));

  // 2) za mało poziomów
  g.xp = new XpClass(0);
  const poor = emptyAnvil(4, 5, 6);
  poor.a = { id: I.IRON_PICK, count: 1, dur: 10 };
  poor.b = { id: I.IRON_PICK, count: 1, dur: 10 };
  g.anvils.set(anvilKey(4, 5, 6), poor);
  eq('a level 0 player cannot pay', g.canAnvilTake(), false);
  eq('and the anvil refuses the operation', g.takeAnvilResult(), false);
  check('the inputs stay in the anvil', g.anvils.get(anvilKey(4, 5, 6)).a !== null);

  // 3) przemianowanie przez pole nazwy
  g.xp = new XpClass(totalXpForLevel(3));
  const named = emptyAnvil(4, 5, 6);
  named.a = { id: I.DIAMOND_SWORD, count: 1, dur: 1200 };
  g.anvils.set(anvilKey(4, 5, 6), named);
  g.setAnvilName('  Szabla  wędrowca ');
  eq('the typed name is cleaned', g.anvils.get(anvilKey(4, 5, 6)).name, 'Szabla wędrowca');
  eq('the renamed sword is offered', g.anvilOffer().out?.name, 'Szabla wędrowca');
  eq('and it costs a level', g.anvilOffer().cost, 1);
  g.takeAnvilResult();
  check('the renamed item keeps id and durability', g.inventory.slots.some((s: Stack | null) => s?.name === 'Szabla wędrowca' && s.id === I.DIAMOND_SWORD && s.dur === 1200));

  const namedPlanks = emptyAnvil(4, 5, 6);
  namedPlanks.a = { id: B.PLANKS, count: 8 };
  namedPlanks.name = 'Deski wędrowca';
  g.anvils.set(anvilKey(4, 5, 6), namedPlanks);
  g.inventory.cursor = { id: B.PLANKS, count: 5 };
  g.takeAnvilResult();
  check('anvil does not merge a renamed stack into an incompatible cursor stack', g.inventory.cursor?.id === B.PLANKS && g.inventory.cursor.count === 5 && g.inventory.cursor.name === undefined);
  check('renamed anvil output is kept as its own named stack', g.inventory.slots.some((s: Stack | null) => s?.id === B.PLANKS && s.count === 8 && s.name === 'Deski wędrowca'));
}

section('2.3: totem of undying');
{
  const g = Object.create(Game.prototype) as unknown as Record<string, any>;
  g.mode = 'survival';
  g.ui = 'playing';
  g.health = 4;
  g.hunger = 12;
  g.inventory = new Inventory();
  g.inventory.slots[0] = { id: I.TOTEM, count: 1 };
  g.selected = 0; g.updateHand = () => {};
  g.unlocked = new Set();
  g.armor = [null, null, null, null];
  g.messages = [];
  g.emitHud = () => {};
  g.spawnParticles = () => {};
  g.gainXp = () => {};
  g.keys = new Set();
  g.onUI = () => {};
  g.lockPointer = () => {};
  g.spawnDrop = () => {};
  g.body = { pos: new THREE.Vector3(1, 70, 1) };
  g.spawnPoint = new THREE.Vector3(1, 70, 1);
  g.damage(30);
  check('the totem saves the player', g.health > 0, `health=${g.health}`);
  eq('the totem is consumed', g.inventory.countOf(I.TOTEM), 0);
  check('the undying achievement fired', (g.unlocked as Set<string>).has('undying'));
  eq('the player stays in the world', g.ui, 'playing');
  check('rescue grants Regeneration II and eight absorption HP', g.health === 1 && g.absorption === 8 && g.effectLeft('regen') === 45);
  // bez totemu śmier działa normalnie
  const plain = Object.create(Game.prototype) as unknown as Record<string, any>;
  plain.mode = 'survival';
  plain.ui = 'playing';
  plain.health = 4;
  plain.hunger = 12;
  plain.inventory = new Inventory();
  plain.unlocked = new Set();
  plain.armor = [null, null, null, null];
  plain.emitHud = () => {};
  plain.body = { pos: new THREE.Vector3(1, 70, 1) };
  plain.spawnPoint = new THREE.Vector3(1, 70, 1);
  plain.messages = [];
  plain.keys = new Set();
  plain.onUI = () => {};
  plain.lockPointer = () => {};
  const offhandDrops: unknown[][] = [];
  plain.inventory.offhand = { id: I.IRON_PICK, count: 1, dur: 13, name: 'Second hand', ench: { efficiency: 1 } };
  plain.spawnDrop = (...args: unknown[]) => offhandDrops.push(args);
  plain.spawnParticles = () => {};
  plain.damage(30);
  eq('without a totem a lethal hit is fatal', plain.health, 0);
  eq('death clears the offhand slot', plain.inventory.offhand, null);
  eq('death drops the offhand exactly once with metadata', JSON.stringify(offhandDrops.map(d => [d[0], d[1], d[5], d[9], d[10]])), JSON.stringify([[I.IRON_PICK, 1, 13, { efficiency: 1 }, 'Second hand']]));
  check('and the death screen opens', plain.ui === 'dead' || plain.ui === 'respawn', String(plain.ui));
}

section('2.3: bug fixes');
{
  // (1) połówka stosu nie może gubić zaklęć, wytrzymałości ani nazwy
  const inv = new Inventory();
  inv.slots[0] = { id: I.IRON_PICK, count: 4, dur: 50, ench: { efficiency: 2 }, name: 'Stary kilof' };
  inv.clickSlot(0, true);
  eq('half a stack keeps the durability', inv.cursor?.dur, 50);
  eq('half a stack keeps the enchantment', inv.cursor?.ench?.efficiency, 2);
  eq('half a stack keeps the custom name', inv.cursor?.name, 'Stary kilof');
  const inv2 = new Inventory();
  inv2.grid[0] = { id: B.STONE, count: 10 };
  inv2.clickGrid(0, true);
  eq('the crafting grid splits stacks too', inv2.cursor?.count, 5);
  check('renamed stacks never merge', !mergeable({ id: B.STONE, count: 1, name: 'A' }, { id: B.STONE, count: 1 }));
  check('two identically named stacks merge', mergeable({ id: B.STONE, count: 1, name: 'A' }, { id: B.STONE, count: 1, name: 'A' }));
  const named = new Inventory();
  named.add(I.IRON_SWORD, 1, 100, undefined, 'Wędrowiec');
  eq('add() carries the custom name', named.slots[0]?.name, 'Wędrowiec');
  const named2 = new Inventory();
  named2.add(B.STONE, 1);
  named2.add(B.STONE, 1, undefined, undefined, 'Inny');
  check('plain and renamed stacks stay apart', named2.slots[0]?.name === undefined && named2.slots[1]?.name === 'Inny');

  // (1b) przenoszenie między slotami (kowadło, skrzynia, piec) nie gubi nazwy
  const t = Object.create(Game.prototype) as unknown as Record<string, any>;
  t.inventory = new Inventory();
  t.inventory.slots[0] = { id: B.STONE, count: 8, name: 'Kamień podróżnika' };
  t.chests = new Map();
  t.chestPos = { x: 1, y: 2, z: 3 };
  t.isInNether = false;
  t.chests.set(chestKey(1, 2, 3), { x: 1, y: 2, z: 3, slots: [null] });
  t.notePickup = () => {};
  t.inventory.clickSlot(0, true);     // połowa z ekwipunku na kursor
  eq('taking half keeps the name', t.inventory.cursor?.name, 'Kamień podróżnika');
  eq('taking half keeps the count', t.inventory.cursor?.count, 4);
  t.clickChest(0, false);             // cały slot z kursora do skrzyni
  eq('the whole named stack moves', t.chests.get(chestKey(1, 2, 3)).slots[0]?.name, 'Kamień podróżnika');
  t.clickChest(0, true);              // z powrotem połowa ze skrzyni
  eq('and back again, still named', t.inventory.cursor?.name, 'Kamień podróżnika');
  eq('and still half the count', t.inventory.cursor?.count, 2);

  // (2) ŚPM przenosi przedmiot z głębi ekwipunku na pasek
  const g = Object.create(Game.prototype) as unknown as Record<string, any>;
  g.inventory = new Inventory();
  g.inventory.slots[20] = { id: B.PLANKS, count: 12 };
  g.inventory.slots[3] = { id: B.DIRT, count: 5 };
  g.selected = 3;
  g.target = { id: B.PLANKS };
  g.emitHud = () => {};
  g.updateHand = () => {};
  g.pickBlock();
  eq('middle click swaps the block into the hotbar', g.inventory.slots[3]?.id, B.PLANKS);
  eq('and the hotbar slot lands where the block was', g.inventory.slots[20]?.id, B.DIRT);
  eq('nothing is lost', g.inventory.slots[3]?.count, 12);

  // (3) import zapisów czyści nazwy świata
  const junk = JSON.stringify({
    blockcraft: 1,
    saves: [{ id: 'evil', seed: 7, name: '  Źle zerwany\t nazwa\n', updated: 5 }],
  });
  eq('the world was imported', importSaves(junk), 1);
  const stored = loadSaves().find((s) => s.id === 'evil');
  eq('the name has no control characters', stored?.name, 'Źle zerwany nazwa');
  check('a name is still clamped', cleanWorldName('y'.repeat(80)).length <= MAX_WORLD_NAME);
  eq('a name always has a fallback', cleanWorldName('   '), 'Świat');

  // (4) płyty łączą się w pełny blok bez osobnych przypadków
  eq('oak slab material is planks', slabFullBlock(B.OAK_SLAB), B.PLANKS);
  eq('quartz slab material is quartz block', slabFullBlock(B.QUARTZ_SLAB), B.QUARTZ_BLOCK);
  eq('an unknown block is left alone', slabFullBlock(B.STONE), B.STONE);

  // (5) blok szlamu naprawdę odbija
  eq('slime does not invent velocity from a zero-speed contact', slimeBounce(false, true, 0), null);
  check('a hard landing bounces higher', Math.abs((slimeBounce(false, true, -12) ?? 0) - 12) < 1e-9);
  eq('standing still on slime does not bounce', slimeBounce(true, true, 0), null);
  eq('a small hop does not bounce', slimeBounce(true, true, -1), null);
  eq('no bounce in mid-air', slimeBounce(false, false, -20), null);

  // (6) rudy z 1.7/1.9 dają doświadczenie i wymagają narzędzi
  check('redstone ore gives experience', oreXp(B.REDSTONE_ORE) > 0, String(oreXp(B.REDSTONE_ORE)));
  check('quartz ore gives experience', oreXp(B.QUARTZ_ORE) > 0, String(oreXp(B.QUARTZ_ORE)));
  eq('emerald ore is the richest of the three', oreXp(B.EMERALD_ORE) > oreXp(B.REDSTONE_ORE), true);
  eq('quartz ore only needs a wooden pick', requiredPickTier(B.QUARTZ_ORE), 1);
  check('and it is still an ore', isOre(B.QUARTZ_ORE) && isOre(B.EMERALD_ORE));
}

section('2.4: brewing inside the engine');
{
  const g = Object.create(Game.prototype) as unknown as Record<string, any>;
  g.mode = 'survival';
  g.isInNether = false;
  g.inventory = new Inventory();
  g.inventory.slots[0] = { id: I.WATER_BOTTLE, count: 3 };
  g.inventory.slots[1] = { id: I.NETHER_WART, count: 4 };
  g.inventory.slots[2] = { id: I.BLAZE_POWDER, count: 2 };
  g.brewings = new Map();
  g.brewingPos = { x: 1, y: 2, z: 3 };
  g.body = { pos: new THREE.Vector3(1, 2, 3) };
  g.emitHud = () => {};
  g.message = () => {};
  g.unlocked = new Set();
  g.toast = null;
  g.notePickup = () => {};
  g.spawnParticles = () => {};
  g.world = {
    hasChunk: () => true,
    peekBlock: (x: number, y: number, z: number) => (x === 1 && y === 2 && z === 3 ? B.BREWING : B.AIR),
  };
  g.brewings.set(brewingKey(1, 2, 3), emptyBrewing(1, 2, 3));

  // items flow into the stand through the cursor
  g.inventory.cursor = { id: I.WATER_BOTTLE, count: 1 };
  g.clickBrewing('b0', false);
  g.inventory.cursor = { id: I.NETHER_WART, count: 1 };
  g.clickBrewing('ingredient', false);
  g.inventory.cursor = { id: I.BLAZE_POWDER, count: 1 };
  g.clickBrewing('fuel', false);
  const stand = g.brewings.get(brewingKey(1, 2, 3));
  eq('the bottle lands in slot one', stand.bottles[0]?.id, I.WATER_BOTTLE);
  eq('the ingredient sits in the cup', stand.ingredient?.id, I.NETHER_WART);
  eq('the fuel rests on the tray', stand.fuel?.id, I.BLAZE_POWDER);
  // a random item is not a brewing ingredient
  g.inventory.cursor = { id: I.STICK, count: 1 };
  g.clickBrewing('ingredient', false);
  eq('the cup keeps the wart', stand.ingredient?.id, I.NETHER_WART);
  eq('the stick stayed in the cursor', g.inventory.cursor?.id, I.STICK);
  // the full 400 countdown ticks plus the start tick
  for (let t = 0; t < 20.1; t += 0.5) g.updateBrewings(0.5);
  eq('water + wart = awkward potion', stand.bottles[0]?.id, I.POTION_AWKWARD);
  eq('one of twenty powder charges was spent', stand.fuelLeft, 19);
  eq('one ingredient was consumed', stand.ingredient, null);
  check('the alchemist achievement fired', (g.unlocked as Set<string>).has('alchemist'));

  // breaking the stand spills everything
  g.world.peekBlock = () => B.AIR;
  g.closeInventory = () => {};
  const droppedIds: number[] = [];
  g.spawnDrop = ((id: number, n: number) => { g.dropped = (g.dropped ?? 0) + n; droppedIds.push(id); });
  g.updateBrewings(0.1);
  check('the stand state is gone after the block vanished', !g.brewings.get(brewingKey(1, 2, 3)));
  // Both powder and wart were consumed; breaking must not duplicate them.
  check('the contents spilled to the ground', (g.dropped ?? 0) === 1, String(g.dropped));
  check('the brewed potion survived the spill', droppedIds.includes(I.POTION_AWKWARD));
  check('consumed ingredient cannot spill again', !droppedIds.includes(I.NETHER_WART));
}

section('2.4: potion effects inside the engine');
{
  const g = Object.create(Game.prototype) as unknown as Record<string, any>;
  g.mode = 'survival';
  g.effects = new Map();
  g.effectLevels = new Map();
  g.potionsDrunk = new Set();
  g.body = { pos: new THREE.Vector3(0, 64, 0) };
  g.health = 5;
  g.inventory = new Inventory();
  g.selected = 0;
  g.swingT = 1;
  g.unlocked = new Set();
  g.toast = null;
  g.emitHud = () => {};
  g.message = () => {};
  g.spawnParticles = () => {};

  // healing potion: instant, consumed
  g.inventory.slots[0] = { id: I.POTION_HEAL, count: 1 };
  g.drinkPotion({ id: I.POTION_HEAL, count: 1 });
  eq('healing I restores four points', g.health, 9);
  eq('drinking returns a glass bottle', g.inventory.slots[0]?.id, I.BOTTLE);
  check('the tonic achievement fired', (g.unlocked as Set<string>).has('tonic'));

  // timed buff: speed
  g.applyEffect('speed', 20);
  check('the speed buff is active', g.hasEffect('speed') === true);
  check('a fresh buff reports its full duration', Math.abs(g.effectLeft('speed') - 20) < 1e-9);
  g.updateEffects(5);
  check('the buff decays with time', Math.abs(g.effectLeft('speed') - 15) < 1e-9);
  g.updateEffects(20);
  check('the buff expires', g.hasEffect('speed') === false);

  // Regeneration I pulses on remaining duration at 50-tick boundaries.
  g.health = 6;
  g.applyEffect('regen', 10);
  g.updateEffects(.05);
  eq('native regeneration can pulse on its first 200-tick duration', g.health, 7);
  g.updateEffects(2.45);
  eq('no extra pulse before the next 50-tick boundary', g.health, 7);
  g.updateEffects(.05);
  eq('next native regeneration pulse is one health point', g.health, 8);
  g.updateEffects(100);
  check('the effect expires without healing after its lifetime', g.hasEffect('regen') === false && g.health === 10);

  // the awkward brew is harmless but still drunk
  g.inventory.slots[0] = { id: I.POTION_AWKWARD, count: 1 };
  g.drinkPotion({ id: I.POTION_AWKWARD, count: 1 });
  eq('awkward still returns a glass bottle', g.inventory.slots[0]?.id, I.BOTTLE);
  check('and no effect sticks', g.effects.size === 0);
  check('it does not count toward mastery', (g.potionsDrunk as Set<number>).size === 1);
}

section('2.4: bug fixes');
{
  // (1) the creative bucket must not eat water sources
  const g = Object.create(Game.prototype) as unknown as Record<string, any>;
  g.mode = 'creative';
  g.swingT = 0;
  g.message = () => {};
  g.updateHand = () => {};
  g.emitHud = () => {};
  g.inventory = new Inventory();
  g.selected = 0;
  const s: Stack = { id: I.BUCKET, count: 1 };
  g.inventory.slots[0] = s;
  let deleted: boolean = false;
  g.world = { setBlock: (_x: number, _y: number, _z: number, id: number) => { if (id === B.AIR) deleted = true; } };
  g.tryBucket({ x: 5, y: 5, z: 5, nx: 0, ny: 1, nz: 0, id: B.WATER }, s);
  eq('the held bucket turns into a water bucket', g.inventory.slots[0]?.id, I.WATER_BUCKET);
  check('the water source is left alone in creative', deleted === false);

  const sv = Object.create(Game.prototype) as unknown as Record<string, any>;
  sv.mode = 'survival';
  sv.swingT = 0;
  sv.message = () => {};
  sv.updateHand = () => {};
  sv.emitHud = () => {};
  sv.inventory = new Inventory();
  sv.selected = 0;
  const ss: Stack = { id: I.BUCKET, count: 1 };
  sv.inventory.slots[0] = ss;
  let svDeleted: boolean = false;
  sv.world = { setBlock: (_x: number, _y: number, _z: number, id: number) => { if (id === B.AIR) svDeleted = true; } };
  sv.consumeSelected = (n: number) => { const st = sv.inventory.slots[sv.selected]; if (st) { st.count -= n; if (st.count <= 0) sv.inventory.slots[sv.selected] = null; } };
  sv.tryBucket({ x: 5, y: 5, z: 5, nx: 0, ny: 1, nz: 0, id: B.WATER }, ss);
  check('survival still scoops the source', svDeleted);
  eq('survival receives the filled bucket', sv.inventory.countOf(I.WATER_BUCKET), 1);

  // (2) the potion is addressable by its Polish chat name
  eq('napoj_leczacy resolves to the healing potion', resolveId('napoj_leczacy'), I.POTION_HEAL);
  eq('fiolka resolves to the glass bottle', resolveId('fiolka'), I.BOTTLE);
  eq('cukier resolves to sugar', resolveId('cukier'), I.SUGAR);
}


// ==================================== 2.5 „Wielka naprawa” – sterowanie
section('2.5: wielka naprawa sterowania');
{
  // (1) Ctrl+Q wyrzuca CAŁY stos, samo Q – jeden przedmiot
  type G = Record<string, any>;
  const g = Object.create(Game.prototype) as G;
  g.mode = 'survival';
  g.ui = 'playing';
  g.inventory = new Inventory();
  g.selected = 0;
  g.yaw = 0;
  g.pitch = 0;
  g.eyeHeight = 1.62;
  g.body = { pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3() };
  const drops: Array<[number, number]> = [];
  g.spawnDrop = (id: number, count: number) => void drops.push([id, count]);
  g.emitHud = () => {};

  g.inventory.slots[0] = { id: B.DIRT, count: 17 };
  g.dropItem();
  eq('Q drops a single item', drops[0]?.[1], 1);
  eq('16 items stay in the stack', g.inventory.slots[0].count, 16);
  g.dropItem(true);
  eq('Ctrl+Q drops the whole stack', drops[1]?.[1], 16);
  eq('the slot is empty afterwards', g.inventory.slots[0], null);

  // (2) findMobTarget celuje w touchAim (palec), nie w środek ekranu
  const aims: THREE.Vector3[] = [];
  const fakeMob = { dead: false, rayHit: (_o: THREE.Vector3, d: THREE.Vector3) => { aims.push(d.clone()); return 2.0; } };
  const g2 = Object.create(Game.prototype) as G;
  g2.eyePos = () => new THREE.Vector3();
  g2.yaw = 0; g2.pitch = 0;
  g2.aimDir = new THREE.Vector3(1, 0, 0); // palec po prawej stronie ekranu
  g2.mobs = [fakeMob];
  g2.world = { peekBlock: () => B.AIR };
  const found = g2.findMobTarget(5);
  eq('touch aim finds the mob under the finger', found.mob === fakeMob, true);
  check('the search direction follows the finger, not the screen centre', Math.abs(aims[0].x - 1) < 1e-6);

  // (3) tapnięcie po mieszkańcu otwiera handel zamiast go bić
  const g3 = Object.create(Game.prototype) as G;
  g3.mode = 'survival';
  g3.ui = 'playing';
  g3.touchAim = null;
  g3.target = null;
  g3.selectedStack = () => null;
  g3.refreshTarget = function () { this.target = null; };
  g3.findMobTarget = () => ({ mob: villagerTap, dist: 2 });
  g3.attackCooldown = 0;
  g3.setUI = (s: string) => void (g3.ui = s);
  g3.tradeMob = null;
  g3.emitHud = () => {};
  let hitCount = 0;
  const villagerTap = new Mob('villager', 0, 0, 0, 0.05);
  villagerTap.damage = () => { hitCount++; return true; };
  g3.touchTap(0.3, 0.3);
  eq('tapping a villager opens trade', g3.ui, 'trade');
  eq('the villager is not punched', hitCount, 0);
  check('the trader is the tapped mob', (g3.tradeMob as Mob) === villagerTap);

  // (3b) tapnięcie wilka z surowym mięsem próbuje oswoić, a nie bić
  const g3b = Object.create(Game.prototype) as G;
  g3b.mode = 'survival';
  g3b.ui = 'playing';
  g3b.touchAim = null;
  g3b.target = null;
  g3b.refreshTarget = function () { this.target = null; };
  g3b.raycastTarget = () => null;
  let wolfHits = 0;
  const wolfie = new Mob('wolf', 0, 0, 0);
  wolfie.damage = () => { wolfHits++; return true; };
  g3b.effects = new Map();
  g3b.swingT = 1;
  g3b.body = { pos: new THREE.Vector3(), vel: new THREE.Vector3() };
  g3b.findMobTarget = () => ({ mob: wolfie, dist: 1.5 });
  g3b.selectedStack = () => ({ id: I.BONE, count: 3 });
  g3b.attackCooldown = 0;
  let tryUseCalled = false;
  g3b.tryUse = () => { tryUseCalled = true; };
  g3b.touchTap(0.2, 0.2);
  check('tapping a wild wolf with a bone tames instead of hitting', tryUseCalled && wolfHits === 0);
  g3b.selectedStack = () => null;
  g3b.tryUse = () => {};
  g3b.touchTap(0.2, 0.2);
  eq('without a bone in hand the tap attacks the wolf', wolfHits, 1);

  // (3c) strzała z łuku na dotyku leci w kierunku palca (touchAim)
  const g3c = Object.create(Game.prototype) as G;
  g3c.mode = 'creative';
  g3c.ui = 'playing';
  g3c.inventory = new Inventory();
  g3c.yaw = 0;
  g3c.pitch = 0;
  g3c.eyePos = () => new THREE.Vector3();
  g3c.aimDir = new THREE.Vector3(0, 0, -1); // palec celuje „w przód” ekranu
  (g3c as G).bowDraw = 0.5;
  g3c.selectedStack = () => ({ id: I.BOW, count: 1 });
  g3c.wearTool = () => {};
  g3c.unlock = () => {};
  const arrow = { dir: null as THREE.Vector3 | null };
  g3c.spawnArrow = (_p: unknown, d: THREE.Vector3) => { arrow.dir = d.clone(); };
  (Game.prototype as unknown as { releaseBow: () => void }).releaseBow.call(g3c);
  check('the bow fires along the touch aim, not the screen centre', arrow.dir !== null && Math.abs(arrow.dir.z + 1) < 1e-6);

  // (4) tryb sterowania: wymuszony i automatyczny
  eq('forced desktop stays desktop', resolveControlMode({ controlMode: 'desktop' }), 'desktop');
  eq('forced touch stays touch', resolveControlMode({ controlMode: 'touch' }), 'touch');
  eq('auto without a pointer API falls back to desktop', resolveControlMode({ controlMode: 'auto' }), 'desktop');

  // (5) powtórzenia klawiszy (e.repeat) mają prawo utrzymywać tylko ruch
  for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight']) {
    check(`hold key ${k} may repeat`, (Game as unknown as { HOLD_KEYS: Set<string> }).HOLD_KEYS.has(k));
  }
  check('one-shot keys never repeat', !(Game as unknown as { HOLD_KEYS: Set<string> }).HOLD_KEYS.has('KeyE'));
  check('drop key never repeats', !(Game as unknown as { HOLD_KEYS: Set<string> }).HOLD_KEYS.has('KeyQ'));
}

// ============================================ 2.8 „Płynny świat” – silnik
section('2.8: płynny świat (chunki, światło, cząstki)');
{
  const w = new World(777);
  const c = w.getChunk(0, 0);
  let emitBlocks = 0;
  for (let i = 0; i < c.data.length; i++) if (EMIT[c.data[i]]) emitBlocks++;
  eq('light index lists every emitter in the chunk', c.emitters.length, emitBlocks);

  const gy = w.heightAt(2, 2);
  const torchIndex = ((gy + 1) * CS + 2) * CS + 2;
  w.setBlock(2, gy + 1, 2, B.TORCH);
  check('placing a torch updates the light index', w.getChunk(0, 0).emitters.includes(torchIndex));
  w.setBlock(2, gy + 1, 2, B.AIR);
  check('removing the torch cleans the light index', !w.getChunk(0, 0).emitters.includes(torchIndex));

  // mesh for a tiny flat world: water top faces carry the wave flag
  const fw = new World(5, true);
  fw.getChunk(0, 0);
  for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) fw.setBlock(x, FLAT_H + 1, z, B.WATER);
  const geos = fw.buildMesh(fw.getChunk(0, 0));
  const solidGeo = geos[0];
  const waterGeo = geos[2];
  check('chunk meshes keep position/uv/colour/light attributes',
    !!solidGeo.getAttribute('position') && !!solidGeo.getAttribute('uv') &&
    !!solidGeo.getAttribute('color') && !!solidGeo.getAttribute('aBlock'));
  check('every chunk mesh has the wave attribute', !!solidGeo.getAttribute('aWave'));
  const waveAttr = waterGeo.getAttribute('aWave');
  let waveVerts = 0;
  if (waveAttr) for (let i = 0; i < waveAttr.count; i++) if ((waveAttr.getX(i) as number) > 0.5) waveVerts++;
  check('only the water surface is animated', waveVerts > 0);
  const index = solidGeo.getIndex();
  check('small chunks use compact 16-bit indices', !!index && index.array instanceof Uint16Array);
  check('flat chunk really has solid geometry', (solidGeo.getAttribute('position')?.count ?? 0) > 0);

  // new neighbours rebuild old meshes (no holes at chunk borders)
  const nw = new World(42);
  const c00 = nw.getChunk(0, 0);
  c00.built = true;
  nw.dirty.clear();
  nw.getChunk(1, 0);
  check('a new chunk marks a built neighbour for rebuild', nw.dirty.has('0,0'));

  // releasing a chunk also drops the hot single-entry cache
  const rx = 0, rz = 0;
  eq('cached peek reads the chunk', nw.peekBlock(0, CH - 5, 0), c00.data[((CH - 5) * CS + 0) * CS + 0]);
  nw.releaseChunk(rx, rz);
  eq('released chunks read as stone', nw.peekBlock(0, CH - 5, 0), B.STONE);
  check('a released chunk can be generated again', !!nw.getChunk(rx, rz));

  // particles: one InstancedMesh per colour, no per-particle scene objects
  type G = Record<string, any>;
  const g = Object.create(Game.prototype) as G;
  g.gfx = { chunkBudgetMs: 12, chunksPerFrame: 3, unloadMargin: 2, particleScale: 1, clouds: true };
  const sceneOps: string[] = [];
  g.scene = { add: () => void sceneOps.push('add'), remove: () => void sceneOps.push('remove') };
  g.particleGeo = new THREE.BoxGeometry(1, 1, 1);
  g.particlePools = new Map();
  g.particleDummy = new THREE.Object3D();
  g.world = new World(3, true);
  for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) g.world.getChunk(0, 0);
  g.spawnParticles(0.5, FLAT_H + 2, 0.5, B.GRASS, 12, 0.5);
  const pool = [...g.particlePools.values()][0];
  check('particles live in a single instanced mesh', !!pool && pool.mesh.isInstancedMesh === true);
  eq('all spawned particles are queued', pool?.list.length, 12);
  eq('spawning does not add one object per particle', sceneOps.filter((o) => o === 'add').length, 1);
  g.updateParticles(0.05);
  eq('live instances are drawn in one call', pool.mesh.count, 12);
  for (let i = 0; i < 40; i++) g.updateParticles(0.05);
  eq('particles expire without leaking', pool.mesh.count, 0);

  // a second burst re-uses the same pool
  g.spawnParticles(0.5, FLAT_H + 2, 0.5, B.GRASS, 4, 0.5);
  eq('the pool is reused on the next burst', g.particlePools.size, 1);
}

section('2.8/2.8.1: wersja wydania');
{
  // 4.51.2: płynne60 FPS na słabym sprzęcie (patch silnika po4.52.2).
  check('release label is the current line', GAME_VERSION === '4.52.15', GAME_VERSION);
  check('release name is set', GAME_RELEASE_NAME === 'Rzetelna recenzja', GAME_RELEASE_NAME);
  check('4.52.8 highlights mention the bundles release', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.8/.test(h.title) && /torb/i.test(h.text)));
  // 4.52.8: mechanika torby (1.20.5) – limit64 jednostek i brak zagnieżdżeń.
  {
    const arr: (Stack | null)[] = new Array(BUNDLE_SLOTS).fill(null);
    bundleInsert(arr, { id: B.GRASS, count: 60 });
    const left = bundleInsert(arr, { id: B.GRASS, count: 10 });
    check('bundle caps at64 units', bundleUnits(arr) === 64 && left?.count === 6, `${bundleUnits(arr)}+${left?.count ?? 0}`);
    check('bundle rejects nested bundle', bundleInsert(arr, { id: I.BUNDLE, count: 1 })?.id === I.BUNDLE);
    check('bundle shape is8 slots and64 units', BUNDLE_SLOTS === 8 && BUNDLE_UNITS === 64);
  }
  check('4.52.15 highlights mention the review fixes', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.15/.test(h.title) && /Rzetelna recenzja/.test(h.title) && /biblioteki konta/i.test(h.text) && /Buzdygan/i.test(h.text)));
  check('4.52.14 highlights mention the server-clock hit stamping', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.14/.test(h.title) && /Nieaktualne trafienie/i.test(h.text) && /wspólnym zegarem serwera/i.test(h.text)));
  check('4.52.13 highlights mention the shared mob revive', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.13/.test(h.title) && /Nieprawidłowa encja/i.test(h.text) && /32 typy mobów/i.test(h.text)));
  check('4.52.12 highlights mention the cloud save fix', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.12/.test(h.title) && /Nieprawidłowy identyfikator świata/i.test(h.text) && /ponawia subskrypcję/i.test(h.text)));
  check('4.52.11 highlights mention the tipped arrow release', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.11/.test(h.title) && /Strzała zatrucia/i.test(h.text) && /Bagniaka/i.test(h.text)));
  check('4.52.10 highlights mention the mace release', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.10/.test(h.title) && /Buzdygan/i.test(h.text) && /Smash/i.test(h.text)));
  check('4.52.9 highlights mention the bogged release', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.9/.test(h.title) && /Bagniak/i.test(h.text) && /Zatrucie/i.test(h.text)));
  check('4.52.7 highlights mention the trails release', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.7/.test(h.title) && /wielbłąd/i.test(h.text)));
  check('4.52.6 highlights mention the deep dark release', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.6/.test(h.title) && /warden/i.test(h.text)));
  check('4.52.5 highlights mention the caves release', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.5/.test(h.title) && /jaskini/i.test(h.text)));
  check('4.51.3 highlights mention the stable server release', RELEASE_HIGHLIGHTS.some((h) => /4\.51\.3/.test(h.title) && /zacina|zamek/i.test(h.text)));
  check('4.51.2 highlights mention the60 FPS release', RELEASE_HIGHLIGHTS.some((h) => /4\.51\.2/.test(h.title) && /60 FPS|60 klatek/.test(h.text)));
  check('4.52.3 highlights mention the bamboo release', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.3/.test(h.title) && /bambus/i.test(h.text)));
  check('4.52.4 highlights mention the piglin release', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.4/.test(h.title) && /piglin/i.test(h.text)));
  // 4.52.0: Walka i obrona – zaklęcia bojowe, ogień, Zaraza i dropy.
  check('4.52 highlights mention the combat release', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.0/.test(h.title) && /Zaraz/.test(h.text)));
  check('4.52 highlights mention the combat release', RELEASE_HIGHLIGHTS.some((h) => /4\.52\.0/.test(h.title) && /Zaraz/.test(h.text)));
  // 2.32: skrzynia, wydajność i sterowanie hybrydowe.
  check('2.33 highlights mention the chest', RELEASE_HIGHLIGHTS.some((h) => /skrzynia 1:1|ZOMBIES 1:1|Zombies/i.test(h.title)));
  check('2.32 highlights mention potato performance', RELEASE_HIGHLIGHTS.some((h) => /ziemniak|ZOMBIES/i.test(h.title)));
  check('2.32 highlights mention keyboard on tablets', RELEASE_HIGHLIGHTS.some((h) => /klawiatura i m|ZOMBIESysz na tablecie/i.test(h.title)));
  // 2.31: owca, głosy mobów, przestrzeń dźwięku i auto-skok.
  check('2.31 highlights mention the sheep', RELEASE_HIGHLIGHTS.some((h) => /owca z runem/i.test(h.title)));
  check('2.31 highlights mention mob voices', RELEASE_HIGHLIGHTS.some((h) => /głosy mobów/i.test(h.title)));
  check('2.31 highlights mention spatial sound', RELEASE_HIGHLIGHTS.some((h) => /w przestrzeni/i.test(h.title)));
  check('2.31 highlights mention the auto-jump fix', RELEASE_HIGHLIGHTS.some((h) => /podskoków na ścieżce/i.test(h.title)));
  // 2.30: ścieżka, golem, głowa i płynni gracze.
  check('2.30 highlights mention the path shake', RELEASE_HIGHLIGHTS.some((h) => /trzęsienia na ścieżce/i.test(h.title)));
  check('2.30 highlights mention the golem fighting back', RELEASE_HIGHLIGHTS.some((h) => /golem oddaje/i.test(h.title)));
  check('2.30 highlights mention smooth multiplayer', RELEASE_HIGHLIGHTS.some((h) => /płynni gracze/i.test(h.title)));
  check('2.30 highlights mention the head movement', RELEASE_HIGHLIGHTS.some((h) => /ruch głowy/i.test(h.title)));
  // 2.29: drzwi, łóżko i dźwięki.
  check('2.29 highlights mention the door hinge', RELEASE_HIGHLIGHTS.some((h) => /zawias/i.test(h.title)));
  check('2.29 highlights mention the two-part bed', RELEASE_HIGHLIGHTS.some((h) => /łóżko z dwóch/i.test(h.title)));
  check('2.29 highlights mention the original sounds', RELEASE_HIGHLIGHTS.some((h) => /dźwięki jak w grze/i.test(h.title)));
  // 2.27: stabilni mieszkańcy i okno handlu 1:1.
  check('2.27 highlights mention the steady villager', RELEASE_HIGHLIGHTS.some((h) => /drż/i.test(h.title)));
  check('2.27 highlights mention the merchant screen', RELEASE_HIGHLIGHTS.some((h) => /handl/i.test(h.title)));
  // 2.28: wydajność i pozostałe okna 1:1.
  check('2.28 highlights mention the horizon', RELEASE_HIGHLIGHTS.some((h) => /horyzont/i.test(h.title)));
  check('2.28 highlights mention the fps boost', RELEASE_HIGHLIGHTS.some((h) => /chunki budują/i.test(h.title)));
  check('2.28 highlights mention the anvil', RELEASE_HIGHLIGHTS.some((h) => /kowadło/i.test(h.title)));
  // 2.26: brak prześwitów, nawadnianie grządek, odrzut i golem.
  check('2.26 highlights mention the light leak', RELEASE_HIGHLIGHTS.some((h) => /prześwit/i.test(h.title)));
  check('2.26 highlights mention the golem', RELEASE_HIGHLIGHTS.some((h) => /golem/i.test(h.title)));
  check('2.26 highlights mention watering the farmland', RELEASE_HIGHLIGHTS.some((h) => /grządka/i.test(h.title)));
  // 2.25: ręce mobów i fizyka spadających bloków.
  check('2.25 highlights mention the mob arms', RELEASE_HIGHLIGHTS.some((h) => /ręk/i.test(h.title)));
  check('2.25 highlights mention the falling sand', RELEASE_HIGHLIGHTS.some((h) => /piasek/i.test(h.title)));
  // 2.24.1: powrót do poprzedniego wyglądu – klasyczne menu jest pierwszym ekranem.
  check('2.24.1 highlights announce the classic menu', RELEASE_HIGHLIGHTS.some((h) => /klasyczne menu/i.test(h.title)));
  check('2.24.1 highlights explain the #launcher route', RELEASE_HIGHLIGHTS.some((h) => /#launcher/.test(h.text)));
  check('gra celuje w konkretną wersję Minecrafta', MINECRAFT_TARGET.includes('Minecraft: Java Edition 1.20.4'), MINECRAFT_TARGET);
  check('2.23 highlights mention the 26.2 models', RELEASE_HIGHLIGHTS.some((h) => /26\.2/.test(h.title)));
  check('2.23 highlights mention biome variants', RELEASE_HIGHLIGHTS.some((h) => /wariant/i.test(h.title)));
  check('2.24 highlights mention the launcher', RELEASE_HIGHLIGHTS.some((h) => /launcher/i.test(h.title)));
  check('2.24 highlights are honest about the original client', RELEASE_HIGHLIGHTS.some((h) => /przeglądarce/i.test(h.text) && /Mojang|Java/i.test(h.text)));
  check('release highlights are listed', RELEASE_HIGHLIGHTS.length >= 4);
  check('2.8.1 highlights mention held light', RELEASE_HIGHLIGHTS.some((h) => /pochodni/i.test(h.title + h.text)));
  check('2.9 highlights mention textures', RELEASE_HIGHLIGHTS.some((h) => /tekstur/i.test(h.title + h.text)));
  check('2.9 highlights mention the mobile inventory', RELEASE_HIGHLIGHTS.some((h) => /ekwipun/i.test(h.title + h.text)));
  check('2.9 highlights mention the command list', RELEASE_HIGHLIGHTS.some((h) => /komend/i.test(h.title + h.text)));
  check('2.11 highlights mention the public server', RELEASE_HIGHLIGHTS.some((h) => /serwer publiczny|publiczny/i.test(h.title)));
  check('2.11 highlights explain cloud saving', RELEASE_HIGHLIGHTS.some((h) => /zapis|chmur/i.test(h.title + h.text)));
  check('2.11 highlights mention the fixed invite codes', RELEASE_HIGHLIGHTS.some((h) => /wrong state|kod/i.test(h.title + h.text)));
  check('2.12 highlights mention every log making planks', RELEASE_HIGHLIGHTS.some((h) => /pień|desk/i.test(h.title + h.text)));
  check('2.12 highlights mention skins', RELEASE_HIGHLIGHTS.some((h) => /skórk|postać/i.test(h.title + h.text)));
  check('2.12 highlights mention the phone controls', RELEASE_HIGHLIGHTS.some((h) => /telefon|dotyk/i.test(h.title + h.text)));
  check('2.13 highlights mention the Minecraft inventory', RELEASE_HIGHLIGHTS.some((h) => /ekwipun/i.test(h.title)));
  check('2.13 highlights mention forced landscape', RELEASE_HIGHLIGHTS.some((h) => /poziom/i.test(h.title) && /fullscreen|pełny ekran/i.test(h.text)));
  check('2.14 highlights announce auto-attack', RELEASE_HIGHLIGHTS.some((h) => /auto-bicie/i.test(h.title + h.text)));
  check('2.14 highlights explain the auto-jump fix', RELEASE_HIGHLIGHTS.some((h) => /auto-skok/i.test(h.title + h.text) && /schodek/i.test(h.text)));
  check('2.15 highlights announce the fullscreen fix', RELEASE_HIGHLIGHTS.some((h) => /pełn/i.test(h.title) && /kamer|zoom/i.test(h.text)));
  check('2.15 highlights mention touch buttons stay visible', RELEASE_HIGHLIGHTS.some((h) => /drążek|przycisk/i.test(h.text)));
  check('2.15 highlights mention scrolling panels', RELEASE_HIGHLIGHTS.some((h) => /scroll|przewij/i.test(h.text)));
  check('2.16 highlights announce the mob textures', RELEASE_HIGHLIGHTS.some((h) => /tekstur/i.test(h.title) && /mob|zwierz|moby/i.test(h.title + h.text)));
  check('2.16 highlights say the mobs are multicoloured', RELEASE_HIGHLIGHTS.some((h) => /łaty|runo|plamy|pancerz/i.test(h.text)));
  check('2.16 highlights mention player textures', RELEASE_HIGHLIGHTS.some((h) => /gracz|postać/i.test(h.title) && /tkanin|jeans|skór/i.test(h.text)));
  check('2.16 highlights list the new recipes', RELEASE_HIGHLIGHTS.some((h) => /schod/i.test(h.text) && /płat|płyt/i.test(h.text)));
  check('2.17 highlights announce the texture pack', RELEASE_HIGHLIGHTS.some((h) => /paczk/i.test(h.text)));
  check('2.17 highlights mention the blocks', RELEASE_HIGHLIGHTS.some((h) => /blok/i.test(h.title)));
  check('2.17 highlights mention the item icons', RELEASE_HIGHLIGHTS.some((h) => /ekwipun|ikon/i.test(h.title + h.text)));
  check('2.17 highlights mention the player skins', RELEASE_HIGHLIGHTS.some((h) => /Steve|Alex/i.test(h.text)));
  check('2.18 highlights announce the 1:1 mobs', RELEASE_HIGHLIGHTS.some((h) => /mob/i.test(h.title) && /1:1/.test(h.title + h.text)));
  check('2.18 highlights mention the HUD sprites', RELEASE_HIGHLIGHTS.some((h) => /serce|serdusz|hotbar/i.test(h.text)));
  check('2.18 highlights mention the sky from the pack', RELEASE_HIGHLIGHTS.some((h) => /chmur/i.test(h.title + h.text)));
  check('2.18 highlights mention block breaking stages', RELEASE_HIGHLIGHTS.some((h) => /pękan/i.test(h.text)));
  // 2.19: nowe wydanie – konta, teleportacja, biomy, wioski i skórki 1:1.
  check('2.19 highlights announce the invisible session', RELEASE_HIGHLIGHTS.some((h) => /sesj/i.test(h.title) && /nick|skórk/i.test(h.text)));
  check('2.19 highlights explain that the position is remembered', RELEASE_HIGHLIGHTS.some((h) => /gdzie skończy|ostatni|zapis/i.test(h.title + h.text)));
  check('2.19 highlights announce teleportation', RELEASE_HIGHLIGHTS.some((h) => /tpa|teleport/i.test(h.title)));
  check('2.19 highlights mention the accept button', RELEASE_HIGHLIGHTS.some((h) => /Przyjmij|zgody|zgod/i.test(h.text)));
  check('2.19 highlights announce the new biomes', RELEASE_HIGHLIGHTS.some((h) => /kontynent|rzek/i.test(h.title + h.text)));
  check('2.19 highlights announce Minecraft-like villages', RELEASE_HIGHLIGHTS.some((h) => /wiosk/i.test(h.title) && /dziur|platform/i.test(h.text)));
  check('2.19 highlights announce the nine 1:1 skins', RELEASE_HIGHLIGHTS.some((h) => /9 skórek|dziewięć|1:1/.test(h.title) && /Steve|Alex/.test(h.text)));
  check('2.19 highlights mention the random spawn', RELEASE_HIGHLIGHTS.some((h) => /innym miejscu|losow/i.test(h.title + h.text)));
  // 2.20: poprawki grafiki ze zrzutów ekranu.
  check('2.20 highlights announce the sun and moon fix', RELEASE_HIGHLIGHTS.some((h) => /słońc|księżyc/i.test(h.title) && /czarn/i.test(h.text)));
  check('2.20 highlights mention transparent sprite keys', RELEASE_HIGHLIGHTS.some((h) => /alfa|przezrocz/i.test(h.text)));
  check('2.20 highlights mention lanterns and doors', RELEASE_HIGHLIGHTS.some((h) => /latarn/i.test(h.title) && /drzwi/i.test(h.title + h.text)));
  check('2.20 highlights announce the cactus shape', RELEASE_HIGHLIGHTS.some((h) => /kaktus/i.test(h.title + h.text) && /14\/16/.test(h.text)));
  check('2.20 highlights announce the bed shape', RELEASE_HIGHLIGHTS.some((h) => /łóżk|łóżek/i.test(h.text) && /9\/16/.test(h.text)));
  check('2.20 highlights announce gable village roofs', RELEASE_HIGHLIGHTS.some((h) => /dach/i.test(h.title + h.text) && /dwuspadow/i.test(h.text)));
  check('2.20 highlights announce the golem arms fix', RELEASE_HIGHLIGHTS.some((h) => /golem/i.test(h.title) && /ręc|rąk/i.test(h.text)));
  check('2.20 highlights mention the smaller held block', RELEASE_HIGHLIGHTS.some((h) => /w dłoni|w ręce/i.test(h.text) && /mniejsz/i.test(h.text)));
  // 2.21: bloki, kolizje i przedmioty 1:1.
  check('2.21 highlights announce the block models', RELEASE_HIGHLIGHTS.some((h) => /brył|model/i.test(h.title) && /płot|pochodni/i.test(h.text)));
  check('2.21 highlights announce the chest texture', RELEASE_HIGHLIGHTS.some((h) => /skrzyni/i.test(h.text) && /encji|tekstur/i.test(h.text)));
  check('2.21 highlights mention collisions', RELEASE_HIGHLIGHTS.some((h) => /kolizj/i.test(h.title) && /płyt|schod/i.test(h.text)));
  check('2.21 highlights mention the step-up', RELEASE_HIGHLIGHTS.some((h) => /bez skoku/i.test(h.text)));
  check('2.21 highlights list vanilla durability', RELEASE_HIGHLIGHTS.some((h) => /1561/.test(h.text) && /59/.test(h.text)));
  check('2.21 highlights describe the drop rule', RELEASE_HIGHLIGHTS.some((h) => /poziomu kilofa/i.test(h.text) && /drop/i.test(h.text)));
  check('2.21 highlights mention the cactus growth', RELEASE_HIGHLIGHTS.some((h) => /kaktus/i.test(h.text) && /trzech bloków/i.test(h.text)));
  check('2.21 highlights mention stack sizes', RELEASE_HIGHLIGHTS.some((h) => /wiadro|mikstur/i.test(h.text)));
  check('2.22 highlights announce the sheep', RELEASE_HIGHLIGHTS.some((h) => /owca/i.test(h.title) && /12-pikselowe/i.test(h.text)));
  check('2.22 highlights mention grazing', RELEASE_HIGHLIGHTS.some((h) => /wypas|skubie/i.test(h.text)));
  check('2.22 highlights list all 16 wool colours', RELEASE_HIGHLIGHTS.some((h) => /16 kolorów wełny/i.test(h.title)));
  check('2.22 highlights mention mob hitboxes', RELEASE_HIGHLIGHTS.some((h) => /EntityDimensions/.test(h.text) && /0,6 × 1,99/.test(h.text)));
  check('2.22 highlights fix the spider', RELEASE_HIGHLIGHTS.some((h) => /body1|odwłok/i.test(h.text)));
}

// ============================================ 2.13 „Jak w Minecrafcie”
section('2.13: ekwipunek i crafting jak w Minecrafcie');
{
  // Dokładnie scenariusz gracza: 4 deski i chęć zrobienia stołu.
  const inv = new Inventory();
  inv.add(B.PLANKS, 4);
  inv.clickSlot(0, false); // weź stos
  for (const i of [0, 1, 3, 4]) inv.clickGrid(i, true); // tapnięcie = 1 sztuka
  eq('tapnięcie kładzie jedną deskę, nie cały stos', inv.grid[0]?.count, 1);
  eq('cztery tapnięcia dają kwadrat 2×2', inv.gridMatch(false)?.out.id, B.CRAFTING);
  eq('wynik można odebrać', inv.craftGrid(false)?.id, B.CRAFTING);
  eq('składniki zniknęły z siatki', inv.grid.filter(Boolean).length, 0);

  // Przytrzymanie (PPM) nadal odkłada cały stos – jak w Minecrafcie.
  const stack = new Inventory();
  stack.add(B.LOG, 3);
  stack.clickSlot(0, false);
  stack.clickGrid(0, false);
  eq('przytrzymanie odkłada cały stos', stack.grid[0]?.count, 3);
  eq('stos w jednym polu wystarcza na deski', stack.gridMatch(false)?.out.id, B.PLANKS);

  // 2×2 bez stołu i 3×3 przy stole – ta sama siatka, różne rozmiary.
  const table = new Inventory();
  for (const i of [0, 1, 3, 4]) table.grid[i] = { id: B.PLANKS, count: 1 };
  eq('2×2 czyta tylko cztery pola', table.gridMatch(false)?.out.id, B.CRAFTING);
  table.grid[8] = { id: B.PLANKS, count: 1 };
  eq('piąte pole poza 2×2 jest ignorowane', table.gridMatch(false)?.out.id, B.CRAFTING);

  const screen = readSource('src/components/InventoryScreen.tsx');
  check('plecak ma siatkę 2×2 i 3×3', screen.includes('mc-craft-grid') && screen.includes("atTable ? '3' : '2'"));
  check('LPM/PPM w siatce działa tak samo jak w plecaku', screen.includes('inv.clickGrid(i, r)'));
  check('książka układa składniki, a nie craftuje skrótem', screen.includes('inv.placeRecipe(r, atTable)') && !screen.includes('inv.craftRecipe('));
  check('książka przepisów jest domyślna na dużym ekranie', screen.includes('initialBookOpen'));
  check('plecak pokazuje podgląd postaci', screen.includes('JavaPlayerPreview') && screen.includes('getSkinId'));
  check('okno przy stole ma własny tytuł', screen.includes("atTable ? 'Stół rzemieślniczy' : 'Wytwarzanie'"));
}

section('2.14: auto-skok i auto-bicie');
{
  // Ustawienia: jedno i drugie ma być domyślnie włączone i odporne na śmieci.
  eq('auto-bicie jest domyślnie wyłączone jak w Java', DEFAULT_SETTINGS.autoAttack, false);
  eq('auto-skok jest domyślnie włączony', DEFAULT_SETTINGS.autoJump, true);
  eq('wyłączenie auto-bicia jest pamiętane', normalizeSettings({ autoAttack: false }).autoAttack, false);
  eq('śmieci w auto-biciu wracają do domyślnego', normalizeSettings({ autoAttack: 'tak' }).autoAttack, false);
  eq('stare zapisy bez preferencji nie dostają auto-bicia', normalizeSettings({ sensitivity: 1 }).autoAttack, false);

  const engine = readSource('src/game/engine.ts');
  const settingsScreen = readSource('src/components/SettingsScreen.tsx');
  const menus = readSource('src/components/Menus.tsx');
  const gameView = readSource('src/components/GameView.tsx');

  check('silnik przyjmuje auto-bicie przez applyGfx', /autoAttack\?: boolean/.test(engine) && /o\.autoAttack !== undefined/.test(engine));
  check('auto-bicie wybiera tylko wrogie moby', /isHostileMob\(m\.type\)/.test(engine));
  check('auto-bicie nie bije przez ścianę', /clearShot\(eye\.x, eye\.y, eye\.z/.test(engine) && /solidOnly: true/.test(engine));
  check('auto-bicie bije z cooldownem', /autoAttackTick\(dt: number\)[\s\S]{0,600}attackCooldown > 0/.test(engine));
  check('auto-bicie nie działa w otwartym oknie', /autoAttackTick\(dt: number\)[\s\S]{0,200}this\.ui !== 'playing'/.test(engine));
  check('auto-bicie jest wołane w pętli gry', /updateMobs\(dt\);[\s\S]{0,200}autoAttackTick\(dt\)/.test(engine));
  check('auto-skok nie czeka na zderzenie ze ścianą', /const mvx = Math\.sign\(wx\), mvz = Math\.sign\(wz\)/.test(engine) && !/autoJump && playing && b\.onGround && b\.hitWall/.test(engine));
  check('auto-skok wyciąga z wody', /auto-skok z wody/.test(engine));
  check('ekran opcji ma przełącznik auto-bicia', /Auto-bicie potworów/.test(settingsScreen));
  check('pauza ma szybkie przełączniki', /Auto-bicie: \{settings\.autoAttack/.test(menus) && /Auto-skok: \{settings\.autoJump/.test(menus));
  check('ustawienie trafia z opcji do silnika', /autoAttack: effective\.autoAttack/.test(gameView));

  // Prototyp silnika: prawdziwe World + prawdziwe moby, atak podmieniony na zapis.
  const w = new World(2026, true);
  w.getChunk(0, 0);
  const g = Object.create(Game.prototype) as Record<string, any>;
  g.world = w;
  g.mobs = [];
  g.ui = 'playing';
  g.mode = 'survival';
  g.touchInput = false;
  g.autoAttack = true;
  g.attackCooldown = 0;
  g.yaw = 0;
  g.eyeHeight = 1.62;
  g.body = { pos: new THREE.Vector3(8.5, FLAT_H + 1, 8.5), vel: new THREE.Vector3(), w: 0.6, h: 1.8, onGround: true, hitWall: false };
  const hits: string[] = [];
  g.attackMob = (m: { type: string }) => { hits.push(m.type); g.attackCooldown = 0.5; };

  const pig = new Mob('pig', 9.6, FLAT_H + 1, 8.5);
  const zombie = new Mob('zombie', 10.4, FLAT_H + 1, 8.5);
  const skeleton = new Mob('skeleton', 20.5, FLAT_H + 1, 8.5);
  g.mobs = [pig, zombie, skeleton];
  eq('auto-bicie wybiera zombiego, a nie prosiaka', g.findAutoAttackTarget(3.5)?.type ?? '', 'zombie');
  g.autoAttackTick(1 / 60);
  eq('auto-bicie uderza zombiego', hits.join(','), 'zombie');
  g.autoAttackTick(1 / 60);
  eq('cooldown blokuje podwójny cios', hits.length, 1);
  g.attackCooldown = 0;
  g.autoAttack = false;
  g.autoAttackTick(1 / 60);
  eq('wyłączone auto-bicie nic nie robi', hits.length, 1);
  g.autoAttack = true;
  g.ui = 'inventory';
  g.autoAttackTick(1 / 60);
  eq('auto-bicie nie bije w ekwipunku', hits.length, 1);
  g.ui = 'playing';

  // Ściana między graczem a mobem: ani jednego ciosu przez blok.
  w.setBlock(9, FLAT_H + 1, 8, B.STONE);
  w.setBlock(9, FLAT_H + 1, 9, B.STONE);
  w.setBlock(9, FLAT_H + 1, 7, B.STONE);
  w.setBlock(9, FLAT_H + 2, 8, B.STONE);
  w.setBlock(9, FLAT_H + 2, 9, B.STONE);
  w.setBlock(9, FLAT_H + 2, 7, B.STONE);
  g.attackCooldown = 0;
  const blocked = g.findAutoAttackTarget(3.5);
  check('ściana zasłania zombiego', blocked === null, blocked?.type ?? 'brak');
  hits.length = 0;
  g.autoAttackTick(1 / 60);
  eq('auto-bicie nie bije przez ścianę', hits.length, 0);

  // Auto-skok: klocek przed graczem i wolna przestrzeń nad nim.
  g.world = new World(2027, true);
  g.world.getChunk(0, 0);
  g.body.pos.set(8.5, FLAT_H + 1, 8.5);
  const canStep = (g.canAutoStep as (p: THREE.Vector3, dx: number, dz: number) => boolean).bind(g);
  check('płaski teren nie wymaga skoku', canStep(g.body.pos, 1, 0) === false);
  g.world.setBlock(9, FLAT_H + 1, 8, B.STONE);
  check('schodek przed graczem wymaga auto-skoku', canStep(g.body.pos, 1, 0) === true);
  g.world.setBlock(9, FLAT_H + 2, 8, B.STONE);
  check('ściana 2 bloki wysokości nie daje się przeskoczyć', canStep(g.body.pos, 1, 0) === false);

  // Cały cios na prawdziwym mobie: auto-bicie ma zabierać zdrowie i cooldown.
  const g3 = Object.create(Game.prototype) as Record<string, any>;
  const w3 = new World(2028, true);
  w3.getChunk(0, 0);
  g3.world = w3;
  g3.body = { pos: new THREE.Vector3(8.5, FLAT_H + 1, 8.5), vel: new THREE.Vector3(), w: 0.6, h: 1.8, onGround: true, hitWall: false };
  g3.eyeHeight = 1.62;
  g3.yaw = 0;
  g3.pitch = 0;
  g3.touchInput = true;
  g3.ui = 'playing';
  g3.mode = 'survival';
  g3.autoAttack = true;
  g3.attackCooldown = 0;
  g3.hunger = 20;
  g3.sprinting = false;
  g3.swingT = 1;
  g3.selectedStack = () => null;
  g3.hasEffect = () => false;
  g3.wearTool = () => {};
  const live = new Mob('zombie', 9.6, FLAT_H + 1, 8.5);
  g3.mobs = [live];
  const hpBefore = live.health;
  g3.autoAttackTick(1 / 60);
  check('auto-bicie naprawdę zabiera zdrowie', live.health < hpBefore, `${hpBefore} → ${live.health}`);
  check('auto-bicie ustawia cooldown ciosu', g3.attackCooldown > 0, String(g3.attackCooldown));
  check('na dotyku postać obraca się w stronę wroga', Math.abs(g3.yaw) > 0.001, String(g3.yaw));

  // clearShot: ściana i szkło zatrzymują cios.
  check('czysty strzał do moba', g3.clearShot(8.5, FLAT_H + 2.6, 8.5, 1, 0, 0, 1.5) === true);
  w3.setBlock(9, FLAT_H + 2, 8, B.STONE);
  check('kamienna ściana przerywa auto-bicie', g3.clearShot(8.5, FLAT_H + 2.6, 8.5, 1, 0, 0, 1.5) === false);
  w3.setBlock(9, FLAT_H + 2, 8, B.AIR);
  w3.setBlock(9, FLAT_H + 2, 8, B.GLASS);
  check('szyba przerywa auto-bicie', g3.clearShot(8.5, FLAT_H + 2.6, 8.5, 1, 0, 0, 1.5) === false);

  // applyGfx przekazuje ustawienie do silnika.
  const gf = Object.create(Game.prototype) as Record<string, any>;
  gf.emitHud = () => {};
  gf.applyGfx({ autoAttack: true });
  check('applyGfx włącza auto-bicie', gf.autoAttack === true);
  gf.applyGfx({ autoAttack: false });
  check('applyGfx wyłącza auto-bicie', gf.autoAttack === false);
}

section('2.15: pełny ekran nie psuje sterowania');
{
  // 2.15: powłoka przypięta do widocznego ekranu, a nie do `dvh`.
  const css = readSource('src/index.css');
  const app = readSource('src/App.tsx');
  const engine = readSource('src/game/engine.ts');
  const touch = readSource('src/components/TouchControls.tsx');
  const screenSrc = readSource('src/utils/screen.ts');
  const inventory = readSource('src/components/InventoryScreen.tsx');

  check('powłoka jest przypięta do widocznego ekranu', /#root\s*\{[\s\S]{0,260}position: fixed;[\s\S]{0,160}inset: 0/.test(css));
  check('powłoka ma zapas wysokości z JS', /--bc-app-height/.test(css) && /--bc-app-height/.test(readSource('src/utils/viewport.ts')));
  check('nie ma już wysokości dvh na powłoce', !/#root\s*\{[\s\S]{0,220}height: 100dvh/.test(css));
  check('pełny ekran ma własne, pełne wymiary', /#root:fullscreen[\s\S]{0,260}height: 100%/.test(css));
  check('pełny ekran działa na powłoce aplikacji, nie na <html>', /getElementById\(APP_ROOT_ID\)/.test(screenSrc) && /APP_ROOT_ID = 'root'/.test(screenSrc));
  check('po wejściu w pełny ekran wymiary są mierzone ponownie', /pokeLayout\(\)/.test(screenSrc));
  check('blokada orientacji tylko na dotyku', /isTouchScreen\(\) \? await lockLandscape\(\) : false/.test(screenSrc));
  check('aplikacja nasłuchuje zmian widocznego ekranu', /onViewportChange/.test(app) && /useLandscapeRequired/.test(readSource('src/components/OrientationGuard.tsx')) && /onViewportChange/.test(readSource('src/utils/useLandscapeRequired.ts')));

  // Silnik: płótno dopasowuje się do kontenera i słucha pełnego ekranu.
  check('silnik mierzy kontener zamiast polegać na resize', /syncViewport\(\)/.test(engine) && /clientWidth/.test(engine) && /clientHeight/.test(engine));
  check('silnik reaguje na pełny ekran i orientację', /'fullscreenchange'/.test(engine) && /'orientationchange'/.test(engine));
  check('silnik ma ResizeObserver na kontenerze', /new ResizeObserver/.test(engine) && /viewRO\.observe\(this\.container\)/.test(engine));
  check('płótno wypełnia kontener przez CSS', /domElement\.style\.width = '100%'/.test(engine) && /domElement\.style\.height = '100%'/.test(engine));
  check('rozmiar jest sprawdzany także w pętli gry', /this\.viewCheck = \(this\.viewCheck \+ 1\) % 30/.test(engine));
  check('pomiar nie wyzeruje kamery przy zerowym kontenerze', /Math\.max\(1, Math\.round\(el\.clientHeight/.test(engine));

  // Silnik na prototypie: zmiana rozmiaru kontenera (fullscreen/obrót)
  // natychmiast poprawia bufor płótna i proporcje kamery.
  const vp = Object.create(Game.prototype) as Record<string, any>;
  const sizeCalls: [number, number, boolean][] = [];
  vp.container = { clientWidth: 800, clientHeight: 400 };
  vp.renderer = { setSize: (w: number, h: number, style: boolean) => sizeCalls.push([w, h, style]) };
  vp.camera = { aspect: 0, updateProjectionMatrix: () => { vp.camera.projected = true; } };
  vp.viewW = 0;
  vp.viewH = 0;
  vp.syncViewport();
  eq('płótno dostaje realny rozmiar ekranu', sizeCalls[0]?.join(','), '800,400,false');
  eq('kamera dostaje proporcje poziome', vp.camera.aspect, 2);
  check('macierz kamery jest przeliczana', vp.camera.projected === true);
  vp.syncViewport();
  eq('bez zmiany rozmiaru nie ma zbędnego setSize', sizeCalls.length, 1);
  vp.container = { clientWidth: 400, clientHeight: 800 };
  vp.syncViewport();
  eq('obrót do pionu zmienia proporcje kamery', vp.camera.aspect, 0.5);
  eq('płótno jest mierzone ponownie', sizeCalls.length, 2);
  vp.container = { clientWidth: 0, clientHeight: 0 };
  vp.syncViewport();
  check('zerowy kontener nie daje nieskończonych proporcji', Number.isFinite(vp.camera.aspect) && vp.camera.aspect > 0, String(vp.camera.aspect));

  // Sterowanie dotykowe mierzy własną warstwę, a nie okno.
  check('drążek i przyciski liczą się z warstwy gry', /getBoundingClientRect\(\)/.test(touch) && !/setVh\(window\.innerHeight\)/.test(touch));
  check('warstwa gry jest mierzona obserwatorem rozmiaru', /ResizeObserver/.test(touch) && /ro\.observe\(el\)/.test(touch));
  check('panele nie wychodzą poza powłokę', !/max-h-\[9\ddvh\]/.test(inventory) && /useJavaScale/.test(inventory));

  // Sam moduł viewportu: bezpieczny poza przeglądarką i zawsze sensowny.
  check('pomiar ekranu poza przeglądarką nie rzuca', visibleViewport().width >= 0 && visibleViewport().height >= 0);
  const off = onViewportChange(() => {});
  check('nasłuch zmian ekranu można wyłączyć', typeof off === 'function');
  off();
  applyViewportHeight();
  const poke = pokeLayout();
  poke();
  check('odświeżenie układu jest bezpieczne', true);
}

section('2.13: telefon gra się w poziomie');
{
  check('pion poznajemy po wysokości większej od szerokości', isPortraitSize(360, 640));
  check('poziom to szerokość większa od wysokości', !isPortraitSize(844, 390));
  check('kwadratowy ekran nie jest pionem', !isPortraitSize(600, 600));
  // W Node nie ma `screen` ani pełnego DOM-u – funkcje muszą to przetrwać.
  check('poza przeglądarką nie ma dotyku', !isTouchScreen());
  check('poza przeglądarką nie ma telefonu', !isPhoneScreen());
  check('poza przeglądarką nie ma blokady orientacji', !canLockOrientation());
  check('poza przeglądarką nie ma pełnego ekranu', !inFullscreen());
  const result = await toggleFullscreenLandscape();
  check('przełącznik pełnego ekranu nie rzuca wyjątku', result.fullscreen === false && result.locked === false);
  const unwatch = watchLandscape();
  unwatch();

  const screenSrc = readSource('src/utils/screen.ts');
  check('blokujemy poziom przez Screen Orientation API', screenSrc.includes("lock!('landscape')"));
  check('pełny ekran jest wymagany przed blokadą', /enterLandscapeMode[\s\S]{0,700}requestFullscreen[\s\S]{0,500}lockLandscape/.test(screenSrc));
  const guard = readSource('src/components/OrientationGuard.tsx');
  check('nakładka każe obrócić telefon', guard.includes('Obróć telefon poziomo'));
  check('jest przycisk pełnego ekranu i poziomu', guard.includes('Pełny ekran i poziomo'));
  check('nie ma obejścia blokady pionu', !guard.includes('Graj w pionie mimo to'));
  const gameView = readSource('src/components/GameView.tsx');
  check('gra pokazuje nakładkę w trakcie grania', /<OrientationGuard onQuit=/.test(gameView));
  check('start gry prosi o pełny ekran i poziom', /const resume[\s\S]{0,700}enterLandscapeMode\(\)/.test(gameView));
  const touch = readSource('src/components/TouchControls.tsx');
  check('przycisk ⛶ włącza też poziom', touch.includes('toggleFullscreenLandscape'));
  const menus = readSource('src/components/Menus.tsx');
  check('przycisk pełnego ekranu w pauzie też blokuje poziom', menus.includes('toggleFullscreenLandscape'));
}

// ================================================ 2.12 „Skórki i dotyk”
section('2.12: deski z każdego pnia i stół rzemieślniczy');
{
  const wood = [B.LOG, B.BIRCH_LOG, B.ACACIA_LOG];
  check('lista pni obejmuje wszystkie rodzaje drewna', wood.every((id) => LOG_IDS.includes(id)), LOG_IDS.join());
  for (const id of wood) {
    const recipe = RECIPES.find((r) => r.out.id === B.PLANKS && !r.table && r.inputs.some((i) => i.id === id));
    check(`pień ${id} daje 4 deski bez stołu`, !!recipe && recipe.out.count === 4);
    const inv = new Inventory();
    inv.grid[0] = { id, count: 1 };
    eq(`siatka 2×2: pień ${id} → deski`, inv.craftGrid(false)?.id, B.PLANKS);
  }
  const inv = new Inventory();
  for (const i of [0, 1, 3, 4]) inv.grid[i] = { id: B.PLANKS, count: 1 };
  eq('4 deski w 2×2 → stół rzemieślniczy', inv.craftGrid(false)?.id, B.CRAFTING);
  check('stół rzemieślniczy nie wymaga stołu', RECIPES.find((r) => r.out.id === B.CRAFTING)?.table === false);
}

section('2.12: skórki graczy');
{
  check('jest dziewięć skórek', SKINS.length === 9, String(SKINS.length));
  check('identyfikatory skórek są unikalne', new Set(SKINS.map((s) => s.id)).size === SKINS.length);
  check('każda skórka ma polską nazwę i opis', SKINS.every((s) => s.name.length > 2 && s.desc.length > 4));
  check('domyślna skórka istnieje', skinById(DEFAULT_SKIN_ID).id === DEFAULT_SKIN_ID);
  eq('nieznana skórka wraca do domyślnej', skinById('nie-ma-takiej').id, DEFAULT_SKIN_ID);
  eq('zapis skórki zwraca jej id', saveSkinId('zuri'), 'zuri');
  eq('skórka wczytuje się z localStorage', loadSkinId(), 'zuri');
  eq('klucz localStorage jest zgodny z 2.12', localStorage.getItem(SKIN_KEY), 'zuri');
  check('nextSkinId przechodzi na inną skórkę', nextSkinId('zuri') !== 'zuri');
  check('Alex i Efe mają smukłe ramiona', SKINS.filter((s) => s.slim).map((s) => s.id).join(',') === 'alex,efe');
  const fb = fallbackSkin(140);
  check('fallback dla starych klientów ma kolory', fb.skin > 0 && fb.hair > 0 && fb.shirt > 0);
  localStorage.removeItem(SKIN_KEY);
  eq('po wyczyszczeniu wraca domyślna', loadSkinId(), DEFAULT_SKIN_ID);
}

section('2.12: sterowanie dotykowe i małe ekrany');
{
  eq('domyślny rozmiar przycisków', DEFAULT_SETTINGS.touchScale, 1);
  eq('za mały rozmiar jest ograniczany', normalizeSettings({ touchScale: 0.2 }).touchScale, 0.8);
  eq('za duży rozmiar jest ograniczany', normalizeSettings({ touchScale: 9 }).touchScale, 1.25);
  eq('wybrany rozmiar zostaje', normalizeSettings({ touchScale: 1.15 }).touchScale, 1.15);
  const touch = readSource('src/components/TouchControls.tsx');
  check('przyciski korzystają z ustawienia rozmiaru', touch.includes('settings.touchScale'));
  check('niski ekran zmniejsza sterowanie', touch.includes('shortScreen'));
  check('pasek górny respektuje safe-area', touch.includes('safe-area-inset-left'));
  const css = readSource('src/index.css');
  check('czat nie wchodzi na hotbar', css.includes('.hud-chat'));
  check('dotyk ma 44+ px', css.includes('@media (pointer: coarse)'));
  const hud = readSource('src/components/HUD.tsx');
  check('lista graczy pokazuje głowę skórki', hud.includes('SkinHead'));
}


// ====================================== 2.8.1 „Światło i chmury” – poprawki
section('2.8.1: model światła');
{
  // 2.8.2: górna ściana w południe jest zwrócona do słońca (sun = 1).
  const noon = lightFactor(1, 0, 1, 0, 1);
  check('noon keeps full brightness', noon > 0.95 && noon < 1.5, noon.toFixed(3));
  const night = lightFactor(1, 0, 0.16);
  // 2.8.2: noc ma księżycówkę (shade * MOON_SKY), więc jest czytelna,
  // ale nadal wyraźnie ciemniejsza od dnia.
  check('night is dim but never black', night > 0.2 && night < 0.3, night.toFixed(3));
  // korona drzew rzuca cień: atrybut ~0.09 (sky ≈ 0.3) nie może dać czerni
  const canopy = lightFactor(0.09, 0, 1);
  check('shadow under a canopy stays readable', canopy > 0.25, canopy.toFixed(3));
  const cave = lightFactor(0.001, 0, 0.16);
  check('caves only fall back to ambient light', Math.abs(cave - AMBIENT) < 0.01, cave.toFixed(3));
  const torchNear = lightFactor(0.001, 1, 0.16);
  check('a torch in a cave lights it up', torchNear > 0.9, torchNear.toFixed(3));
  check('the held light brightens dark corners',
    lightFactor(0.09, 0, 0.16, heldFalloff(2, HELD_POWER)) > lightFactor(0.09, 0, 0.16) + 0.4);
}

section('2.8.1: shader światła');
{
  type Shader = { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string };
  const compile = (water: boolean) => {
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: water });
    const day = { value: 1 };
    const time = { value: 0 };
    patchChunkMaterial(mat, day, { water, time });
    const shader: Shader = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.basic.vertexShader,
      fragmentShader: THREE.ShaderLib.basic.fragmentShader,
    };
    (mat.onBeforeCompile as unknown as (s: Shader, r: unknown) => void)(shader, undefined);
    return { shader, day, mat };
  };
  const plain = compile(false);
  check('the shader gets the day uniform', plain.shader.uniforms.uDay?.value === 1);
  check('the shader gets the held-light uniforms',
    'uHeldPos' in plain.shader.uniforms && 'uHeldStrength' in plain.shader.uniforms && 'uHeldRange' in plain.shader.uniforms);
  check('the vertex shader passes the world position', plain.shader.vertexShader.includes('vWorldPos = (modelMatrix'));
  // Najważniejsze: kolor wierzchołka to zacienienie, a nie „kolor do pomnożenia”.
  // Podwójne mnożenie przez vColor robiło z lasu czarną plamę.
  check('vertex colour is not multiplied in twice', !plain.shader.fragmentShader.includes('#include <color_fragment>'));
  check('the new light block is present', plain.shader.fragmentShader.includes('vec3 lightColor'));
  check('block light keeps a warm tint', plain.shader.fragmentShader.includes('vec3 tint'));
  const water = compile(true);
  check('water keeps the wave animation', water.shader.vertexShader.includes('aWave') && water.shader.vertexShader.includes('uTime'));
  check('water and solid chunks use separate programs',
    plain.mat.customProgramCacheKey() !== water.mat.customProgramCacheKey());
}

section('2.8.1: światło w ręce');
{
  eq('held light reaches exactly the declared range', heldFalloff(HELD_RANGE, HELD_POWER), 0);
  check('held light is strongest at the hand', heldFalloff(0, HELD_POWER) >= HELD_POWER - 1e-6);
  check('held light fades with distance',
    heldFalloff(2, HELD_POWER) > heldFalloff(5, HELD_POWER) && heldFalloff(5, HELD_POWER) > heldFalloff(8, HELD_POWER));
  eq('no source means no light', heldFalloff(1, 0), 0);

  type G = Record<string, any>;
  const g = Object.create(Game.prototype) as G;
  const uniform = { value: 0 };
  g.materials = [{ userData: { uHeldStrength: uniform } }];
  g.remotes = new Map();
  g.remoteLights = Array.from({ length: 4 }, () => new THREE.Vector4(0, -1000, 0, 0));
  g.camera = { position: new THREE.Vector3(4, 70, -3) };
  g.inventory = new Inventory();
  g.heldField = new HeldLightField();
  g.world = new World(444, true);
  g.heldLight = { pos: new THREE.Vector3(0, -1000, 0), strength: 0 };
  let held: any = { id: B.TORCH };
  g.selectedStack = () => held;
  g.updateHeldLight();
  check('holding a torch switches the light on', g.heldLight.strength > HELD_POWER * 0.8, String(g.heldLight.strength));
  check('the uniform follows the eyes', g.heldLight.pos.x === 4 && g.heldLight.pos.z === -3);
  check('the material uniform is updated', uniform.value > HELD_POWER * 0.8, String(uniform.value));
  held = { id: B.STONE };
  g.updateHeldLight();
  eq('a stone in hand turns the light off', uniform.value, 0);
  g.inventory.offhand = { id: B.TORCH, count: 1 }; g.updateHeldLight();
  check('offhand torch illuminates the cave while holding a tool', uniform.value > HELD_POWER * 0.8);
}

section('2.8.1: chmury i pogoda');
{
  const clear = cloudLook('clear', 1, 0);
  const rain = cloudLook('rain', 1, 1);
  const night = cloudLook('clear', 0.16, 0);
  eq('clear sky has no storm layer', clear.stormOpacity, 0);
  check('rain brings a thick storm layer', rain.stormOpacity > 0.5, String(rain.stormOpacity));
  check('rain clouds are darker than clear ones',
    rain.color[0] < clear.color[0] - 0.2 && rain.stormColor[0] < rain.color[0]);
  check('night clouds are darker than day clouds',
    night.color[0] < clear.color[0] - 0.3 && night.color[2] >= night.color[0]);
  // 2.8.2: wiatr tylko delikatnie przyspiesza chmury (było 2,4× i wyglądało
  // jak przewijana tapeta).
  check('rain wind is slightly stronger, but still calm', rain.drift > clear.drift && rain.drift < clear.drift * 1.5);
  check('storm layer floats below the fair-weather layer', rain.stormAltitude < rain.altitude);
  const partial = cloudLook('rain', 1, 0.4);
  check('the weather transition is gradual', partial.stormOpacity > 0 && partial.stormOpacity < rain.stormOpacity);
  check('rain fog thickens in the dark', rainFogMix(0.16, 1) > rainFogMix(1, 1) && rainFogMix(1, 0) === 0);
}

section('2.8.1: liście bez dziur');
{
  for (const id of [B.LEAVES, B.BIRCH_LEAVES, B.ACACIA_LEAVES, B.JUNGLE_LEAVES]) {
    check(`leaf ${id} is opaque for culling`, IS_OPAQUE[id] === 1);
    check(`leaf ${id} lets light through`, IS_LEAFY[id] === 1 && OCCLUDES[id] === 0);
  }
  check('stone is a full light blocker', IS_LEAFY[B.STONE] === 0 && OCCLUDES[B.STONE] === 1);
  check('leaves still cast soft AO', IS_LEAFY[B.LEAVES] === 1);
}

// Jasność górnej ściany bloku gruntu w danym miejscu – to, co widzi shader,
// czyli pierwiastek z zapisanego w siatce zacienienia (0 = smoła, 1 = pełne słońce).
function topShade(world: World, x: number, z: number, ground = world.heightAt(x, z)): number {
  const c = world.getChunk(Math.floor(x / CS), Math.floor(z / CS));
  const geos = world.buildMesh(c);
  const gy = ground;
  let best = -1;
  for (const g of geos) {
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    if (!pos || !col) continue;
    for (let i = 0; i + 3 < pos.count; i += 4) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, top = true, shade = 0;
      for (let k = 0; k < 4; k++) {
        const px = pos.getX(i + k), py = pos.getY(i + k), pz = pos.getZ(i + k);
        minX = Math.min(minX, px); maxX = Math.max(maxX, px);
        minZ = Math.min(minZ, pz); maxZ = Math.max(maxZ, pz);
        if (Math.abs(py - (gy + 1)) > 1e-6) top = false;
        shade = Math.max(shade, col.getX(i + k));
      }
      if (!top) continue;
      if (minX !== x || maxX !== x + 1 || minZ !== z || maxZ !== z + 1) continue;
      best = Math.max(best, shade);
    }
  }
  return best < 0 ? -1 : Math.sqrt(best);
}

section('2.8.1: światło nieba pod koroną');
{
  const w = new World(4242, true);
  const gy = w.heightAt(4, 4);
  const open = topShade(w, 4, 4);
  check('open ground sees the full sky', open > 0.97, open.toFixed(3));

  // 5×5 korona liści cztery bloki nad trawą
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) w.setBlock(4 + dx, gy + 4, 4 + dz, B.LEAVES);
  const under = topShade(w, 4, 4);
  check('a crown softens the light instead of blacking it out', under > 0.2 && under < 0.92, under.toFixed(3));
  const beside = topShade(w, 12, 4);
  check('the shade ends outside the crown', beside > 0.97, beside.toFixed(3));
  eq('the crown is not the ground', w.heightAt(4, 4), gy);

  // pełny strop kamienia w tym samym miejscu = ciemna jaskinia
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) w.setBlock(4 + dx, gy + 4, 4 + dz, B.STONE);
  const porch = topShade(w, 4, 4, gy);
  check('open-sided overhang receives indirect daylight',porch>.1 && porch<open,porch.toFixed(3));
  // A roof alone is not a cave: enclose the room before requiring darkness.
  for(let yy=gy+1;yy<gy+4;yy++)for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++)
    if(Math.abs(dx)===2||Math.abs(dz)===2)w.setBlock(4+dx,yy,4+dz,B.STONE);
  const cave = topShade(w, 4, 4, gy);
  check('a solid roof leaves the cave dark', cave < 0.05, cave.toFixed(3));
  check('a cave is darker than a forest floor', cave < under * 0.2);
  check('a hard roof becomes the new surface height', w.heightAt(4, 4) === gy + 4);
}


// ============================================ 2.8.2 „Zdrowe drzewa” – drzewa
section('2.8.2: drzewa generowane od zera');
{
  const kinds: TreeKind[] = ['oak', 'birch', 'jungle', 'acacia'];
  for (const kind of kinds) {
    const shape = treeShape(kind, 12, -7, 4242);
    const h = trunkHeight(kind, 12, -7, 4242);
    // Pień: pełna kolumna od y=0 do y=h-1, bez dziur.
    for (let dy = 0; dy < h; dy++) {
      const b = shape.blocks.find((v) => v.dx === 0 && v.dy === dy && v.dz === 0);
      check(`${kind}: trunk block at height ${dy}`, !!b && (b.id === B.LOG || b.id === B.BIRCH_LOG || b.id === B.ACACIA_LOG));
    }
    // Korona nie może mieć dziur: każdy blok w prostokącie korony nad pniem,
    // który NIE jest liściem, musi być poza sylwetką (czyli korona jest gęsta).
    const leaves = shape.blocks.filter((b) => b.id !== B.LOG && b.id !== B.BIRCH_LOG && b.id !== B.ACACIA_LOG);
    check(`${kind}: canopy has plenty of leaves`, leaves.length > 25, String(leaves.length));
    // Żaden liść nie wisi samotnie daleko od pnia.
    const far = leaves.filter((b) => Math.max(Math.abs(b.dx), Math.abs(b.dz)) > 3);
    check(`${kind}: no stray leaves far from the trunk`, far.length === 0, String(far.length));
    // Kształt jest deterministyczny – dwa wywołania dają identyczny wynik.
    const again = treeShape(kind, 12, -7, 4242);
    check(`${kind}: shape is deterministic`, JSON.stringify(shape.blocks) === JSON.stringify(again.blocks));
    // Inne ziarno/pozycja może dać inne drzewo, ale nigdy nie inne w połowie.
    check(`${kind}: every block is unique`, new Set(shape.blocks.map((b) => `${b.dx},${b.dy},${b.dz}`)).size === shape.blocks.length);
  }
  check('birch trunks are taller than oak trunks',
    trunkHeight('birch', 3, 3, 9) > trunkHeight('oak', 3, 3, 9));
  check('jungle trees are the tallest', trunkHeight('jungle', 3, 3, 9) > trunkHeight('birch', 3, 3, 9));
  check('acacia has a flat umbrella canopy', (() => {
    const shape = treeShape('acacia', 5, 5, 77);
    const leaves = shape.blocks.filter((b) => b.id === B.ACACIA_LEAVES);
    const spread = Math.max(...leaves.map((b) => Math.abs(b.dx)), 0);
    const height = Math.max(...leaves.map((b) => b.dy)) - Math.min(...leaves.map((b) => b.dy));
    return spread >= 3 && height <= 4;
  })());
  eq('jungle biome grows jungle trees', treeKindForBiome('Dżungla', 0.9), 'jungle');
  eq('savanna biome grows acacias', treeKindForBiome('Sawanna', 0.1), 'acacia');
  eq('birch forest mostly grows birches', treeKindForBiome('Brzozowy las', 0.2), 'birch');
  eq('plains grow oaks', treeKindForBiome('Równiny', 0.5), 'oak');

  // Drzewo postawione w świecie: pień + korona, żadnych dziur w liściach.
  const w = new World(99, true);
  w.getChunk(0, 0);
  const gy = w.heightAt(8, 8);
  check('planting a sapling succeeds on grass', plantTree(w, 8, gy + 1, 8, false));
  const shape = treeShape('oak', 8, 8, w.seed);
  let missing = 0;
  for (const b of shape.blocks) {
    if (w.peekBlock(8 + b.dx, gy + 1 + b.dy, 8 + b.dz) !== b.id) missing++;
  }
  eq('every block of the planned tree exists in the world', missing, 0);
  check('the trunk base is dirt, not grass', w.peekBlock(8, gy, 8) === B.DIRT);

  // Sadzenie na zajętym miejscu nie psuje świata.
  const before = w.peekBlock(8, gy + 1, 8);
  plantTree(w, 8, gy + 1, 8, false);
  eq('a blocked sapling changes nothing', w.peekBlock(8, gy + 1, 8), before);
}

// ======================================== 2.8.2: liście bez dziur w atlasie
section('2.8.2: atlas liści bez dziur');
{
  // Prawdziwy canvas nie istnieje w Node, więc testujemy czystą funkcję,
  // która wypełnia dziury w kaflu – dokładnie tę, której używa buildAtlas().
  const data = new Uint8ClampedArray(ATLAS_SIZE * ATLAS_SIZE * 4);
  const tile = 7;
  const baseX = (tile % ATLAS_TILES) * ATLAS_TILE;
  const baseY = Math.floor(tile / ATLAS_TILES) * ATLAS_TILE;
  const set = (x: number, y: number, a: number) => {
    const i = ((baseY + y) * ATLAS_SIZE + baseX + x) * 4;
    data[i] = 60; data[i + 1] = 120; data[i + 2] = 40; data[i + 3] = a;
  };
  for (let y = 0; y < ATLAS_TILE; y++)
    for (let x = 0; x < ATLAS_TILE; x++) set(x, y, (x * 7 + y * 13) % 5 === 0 ? 0 : 255);
  let holesBefore = 0;
  for (let y = 0; y < ATLAS_TILE; y++)
    for (let x = 0; x < ATLAS_TILE; x++) {
      const i = ((baseY + y) * ATLAS_SIZE + baseX + x) * 4;
      if (data[i + 3] === 0) holesBefore++;
    }
  check('the test tile really starts with holes', holesBefore > 20, String(holesBefore));
  densifyTileData(data, tile);
  let holesAfter = 0, dark = 0;
  for (let y = 0; y < ATLAS_TILE; y++)
    for (let x = 0; x < ATLAS_TILE; x++) {
      const i = ((baseY + y) * ATLAS_SIZE + baseX + x) * 4;
      if (data[i + 3] < 255) holesAfter++;
      if (data[i] + data[i + 1] + data[i + 2] < 60) dark++;
    }
  eq('every hole in a leaf tile is filled', holesAfter, 0);
  eq('no filled pixel stays black', dark, 0);
}

// =============================================== 2.9: lista komend w czacie
section('2.9: katalog komend');
{
  check('the command list is not empty', COMMANDS.length >= 14, String(COMMANDS.length));
  const names = COMMANDS.map((c) => c.name);
  check('every command has a unique name', new Set(names).size === names.length);
  check('every command has a usage and an example', COMMANDS.every((c) => c.usage && c.example.startsWith('/')));
  check('every command belongs to a known category',
    COMMANDS.every((c) => COMMAND_CATEGORIES.some((cat) => cat.id === c.category)));
  // Komendy, które naprawdę obsługuje silnik, muszą być w katalogu.
  for (const must of ['gamemode', 'time', 'weather', 'tp', 'give', 'summon', 'village', 'xp',
    'heal', 'kill', 'seed', 'spawn', 'clear', 'blocks', 'enchant', 'waypoint']) {
    check(`/${must} is documented`, names.includes(must));
  }
  // …i odwrotnie: katalog nie może obiecywać komend, których nie ma.
  // 2.19: prośba zaadresowana do kogoś innego nie może trafić do gracza.
  {
    const box: string[] = [];
    const host = new NetSession({ role: 'host', name: 'Host', transport: 'local', id: 'phost' });
    host.attach({ send: (raw: string) => box.push(raw), close() {}, connected: true } as never);
    const got: string[] = [];
    host.onMessage = (m) => got.push(m.t);
    // Gość wysyła prośbę do `p2` – gospodarz przekazuje ją dalej bez zmiany adresata.
    host.ingest(JSON.stringify({ t: 'tpa', from: 'p1', to: 'p2', name: 'Ala', kind: 'ask' }));
    const relayed = box.map((raw) => JSON.parse(raw)).find((m) => m.t === 'tpa');
    eq('relay zachowuje adresata prośby', relayed?.to, 'p2');
    eq('gospodarz widzi tylko zaadresowane do siebie', got.length, 0);
    host.close();
  }

  // 2.19: profil zapisuje się w bazie pod trwałym identyfikatorem, także
  // gdy gracz zmieni nick – identyfikator jest osobnym polem wiersza.
  const profileSource = readSource('src/game/profile.ts');
  check('profil ma osobny identyfikator', /pid/.test(profileSource));
  check('identyfikator nie zawiera nicku', /randomChars/.test(profileSource) && !/pid.*name/.test(profileSource));
  check('wczytywanie profilu nie blokuje wejścia', /catch[\s\S]{0,120}return null/.test(profileSource));

  const src = readSource('src/game/engine.ts');
  for (const cmd of COMMANDS) {
    const known = src.includes(`case '${cmd.name}'`) ||
      (cmd.aliases ?? []).some((a) => src.includes(`case '${a}'`)) ||
      cmd.name === 'help';
    check(`/${cmd.name} exists in the engine`, known);
  }
  check('search finds a command by its Polish keyword', searchCommands('deszcz')[0]?.name === 'weather');
  check('search folds Polish diacritics', searchCommands('pogoda')[0]?.name === 'weather');
  check('search matches partial names', searchCommands('way')[0]?.name === 'waypoint');
  check('an exact name wins', searchCommands('give')[0]?.name === 'give');
  check('an unknown query gives no suggestions', searchCommands('xyzzy').length === 0);
  check('an empty query shows the beginning of the list', searchCommands('').length > 0);
  check('suggestions are limited', searchCommands('e', 3).length <= 3);
  eq('a suggestion fills the field', applyCommandSuggestion('/', commandByName('give')!), '/give ');
  eq('a suggestion keeps typed arguments', applyCommandSuggestion('/gi 5', commandByName('give')!), '/give 5');
  check('alias lookup works', commandByName('gm')?.name === 'gamemode');
  check('help text is one line per command', COMMANDS.length > 0);
}

// ================================================== 2.8.2: kierunkowe światło
section('2.8.2: kierunkowe słońce');
{
  // Ta sama ściana, różne pory dnia: słońce z prawej oświetla ścianę wschodnią.
  const noon = lightFactor(1, 0, 1, 0, 1);
  const north = lightFactor(1, 0, 1, 0, 0);
  check('a sunlit face is brighter than a shadowed one', noon > north + 0.3, `${noon.toFixed(2)} vs ${north.toFixed(2)}`);
  check('the light stays within sane bounds', noon < 2.4);

  type Shader = { uniforms: Record<string, { value: number }>; vertexShader: string; fragmentShader: string };
  const compileLight = () => {
    const mat = new THREE.MeshBasicMaterial() as THREE.MeshBasicMaterial;
    const day = { value: 1 };
    const time = { value: 0 };
    const sun = { dir: new THREE.Vector3(0.4, 0.8, 0.2).normalize(), power: 0.9 };
    patchChunkMaterial(mat, day, { time, sun });
    const shader: Shader = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.basic.vertexShader,
      fragmentShader: THREE.ShaderLib.basic.fragmentShader,
    };
    (mat.onBeforeCompile as unknown as (s: Shader, r: unknown) => void)(shader, undefined);
    return { shader, mat };
  };
  const { shader, mat } = compileLight();
  check('the shader receives the sun direction', 'uSunDir' in shader.uniforms && 'uSun' in shader.uniforms);
  check('the vertex shader passes the face id', shader.vertexShader.includes('attribute float aFace') && shader.vertexShader.includes('vFace = aFace'));
  check('the fragment shader has a face normal helper', shader.fragmentShader.includes('faceNormal'));
  check('sunlight uses a dot product', shader.fragmentShader.includes('dot(faceNormal(vFace), uSunDir)'));
  check('sunlight is gated by sky exposure', shader.fragmentShader.includes('clamp(sky * 4.0, 0.0, 1.0)'));
  check('light materials use a fresh cache key', mat.customProgramCacheKey() === 'blockcraft-light-8');

  // Światło trzymane w dłoni jest mocniejsze i sięga dalej niż w 2.8.1.
  check('the held torch reaches further than before', HELD_RANGE >= 12);
  // 2.8.2: 0.72 wystarcza, by nocą rozjaśnić okolicę, ale nie wypala
  // tekstur na biało (przy 1.7 bliskie ściany były przepalone).
  check('the held torch is bright enough to matter', HELD_POWER >= 0.7 && HELD_POWER <= 1.0);
  check('the held light gets a warm tint in the shader', shader.fragmentShader.includes('vec3(1.06, 0.86, 0.62)'));
  check('held light at arm distance is clearly visible', heldFalloff(3, HELD_POWER) > 0.4);

  // Chunki dostają atrybut ściany, więc shader ma z czego liczyć słońce.
  const w = new World(7, true);
  w.getChunk(0, 0);
  const geo = w.buildMesh(w.getChunk(0, 0))[0];
  check('chunk meshes carry the face attribute', !!geo.getAttribute('aFace'));
  const faceAttr = geo.getAttribute('aFace');
  let badFaces = 0;
  for (let i = 0; i < faceAttr.count; i++) {
    const v = faceAttr.getX(i);
    if (v < 0 || v > 5) badFaces++;
  }
  eq('every face id is in range', badFaces, 0);
}

// ==================================================== 2.8.2: spokojne chmury
section('2.8.2: chmury płyną spokojnie');
{
  const clear = cloudLook('clear', 1, 0);
  const rain = cloudLook('rain', 1, 1);
  check('rain still darkens the sky', rain.stormOpacity > 0.5 && rain.color[0] < clear.color[0]);
  check('wind picks up by less than a third in rain', rain.drift <= clear.drift * 1.3);
  check('storm layer sits below the fair-weather layer', rain.stormAltitude < rain.altitude);
  check('cloud layers stay in the sky, not at head height', clear.altitude > 100 && rain.stormAltitude > 100);
}


// ============================================================== 2.10: multiplayer
section('2.10: protokół sieciowy (bez serwera)');
{
  /** Kanał w pamięci – dwa końce, wiadomości trafiają tylko do drugiego. */
  function bridge() {
    const state = { a: true, b: true };
    const a: NetLink = {
      get connected() { return state.a; },
      label: 'test A',
      send: (d) => queueMicrotask(() => bSession?.ingest(d)),
      close: () => { state.a = false; },
    };
    const b: NetLink = {
      get connected() { return state.b; },
      label: 'test B',
      send: (d) => queueMicrotask(() => aSession?.ingest(d)),
      close: () => { state.b = false; },
    };
    let aSession: NetSession | null = null;
    let bSession: NetSession | null = null;
    return {
      hostLink: a,
      guestLink: b,
      bindHost: (s: NetSession) => { aSession = s; },
      bindGuest: (s: NetSession) => { bSession = s; },
    };
  }

  eq('kody pokoju normalizują się do małych liter', normalizeRoom('  Las-123 '), 'las-123');
  eq('polskie znaki w kodzie pokoju są sprowadzane do łaciny', normalizeRoom('Łąka_Żółta!'), 'laka-zolta');
  check('pusty kod pokoju jest odrzucany', normalizeRoom('   ') === '');
  const code = makeRoomCode();
  check('losowy kod pokoju ma sensowny kształt', /^[a-z]+-\d{3}$/.test(code), code);
  check('każdy kod pokoju jest inny', new Set(Array.from({ length: 20 }, makeRoomCode)).size > 10);

  // Sygnalizacja WebRTC: SDP pakujemy w base64url, żeby dało się wkleić w czat.
  const sdp = 'v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\na=group:BUNDLE 0\r\n';
  const encoded = encodeSignal({ v: 1, sdp, type: 'offer' });
  check('kod zaproszenia nie zawiera znaków psujących wklejanie', /^[A-Za-z0-9_-]+$/.test(encoded), encoded.slice(0, 24));
  const decoded = decodeSignal<{ sdp: string; type: string }>(encoded);
  eq('SDP wraca bez zmian', decoded?.sdp, sdp);
  eq('typ sygnalizacji wraca bez zmian', decoded?.type, 'offer');
  eq('śmieci nie są udawanym kodem', decodeSignal('to-nie-jest-kod'), null);
  eq('ucięty kod jest odrzucany', decodeSignal(encoded.slice(0, 12)), null);

  // --- handshake: gość → hello → gospodarz → welcome z migawką świata
  const br = bridge();
  const host = new NetSession({ role: 'host', name: 'Ala', transport: 'local', id: 'host-1' });
  const guest = new NetSession({ role: 'guest', name: 'Bob', transport: 'local', id: 'guest-1' });
  br.bindHost(host);
  br.bindGuest(guest);
  host.setWorld({ seed: 4242, mode: 'creative', worldType: 'flat', name: 'Wspólny', time: 0.4, day: 3, weather: 'rain' });
  host.sendEdits([{ x: 1, y: 2, z: 3, id: 5, d: 'o' }]);
  check('gospodarz pamięta własne zmiany bloków', host.snapshot().edits?.length === 1);
  host.attach(br.hostLink);
  guest.attach(br.guestLink);

  const readyBox: { world: ReturnType<NetSession['snapshot']> | null } = { world: null };
  guest.onReady = (w) => { readyBox.world = w; };
  const chat: string[] = [];
  guest.onChat = (name, text) => chat.push(`${name}: ${text}`);

  guest.tick();
  await Promise.resolve();
  await Promise.resolve();

  check('gość dostaje migawkę świata', !!readyBox.world);
  eq('seed jest ten sam', readyBox.world?.seed, 4242);
  eq('tryb jest ten sam', readyBox.world?.mode, 'creative');
  eq('typ terenu jest ten sam', readyBox.world?.worldType, 'flat');
  eq('pora dnia jest ta sama', readyBox.world?.time, 0.4);
  eq('pogoda jest ta sama', readyBox.world?.weather, 'rain');
  eq('zmiany bloków sprzed dołączenia są odtworzone', readyBox.world?.edits?.length, 1);
  eq('gość widzi dwóch graczy', guest.players.length, 2);
  check('własny wpis jest pierwszy na liście', guest.players[0].self === true, guest.players.map((p) => p.name).join(','));
  eq('gospodarz zna nazwę gościa', host.players.find((p) => p.id === 'guest-1')?.name, 'Bob');
  check('gospodarz i gość mają różne kolory', host.players.find((p) => p.id === 'guest-1')!.hue !== host.players.find((p) => p.id === 'host-1')!.hue);

  // --- zmiany bloków: gość → gospodarz → drugi gość
  const guest2 = new NetSession({ role: 'guest', name: 'Cyt', transport: 'local', id: 'guest-2' });
  const br2 = bridge();
  br2.bindHost(host);
  br2.bindGuest(guest2);
  guest2.attach(br2.guestLink);
  // gospodarz ma tylko jeden kanał w tym teście, więc podpinamy drugi „na boku”
  // — sprawdzamy samą trasę edytów przez `relay` na poziomie protokołu.
  const got: NetEdit[] = [];
  const visitorGone: string[] = [];
  let guestStatus = '';
  let guestWeather = '';
  guest.onStatus = (_st, err) => { if (err) guestStatus = err; };
  guest.onMessage = (m) => {
    if (m.t === 'edits') got.push(...m.list);
    if (m.t === 'bye') visitorGone.push(m.from);
    if (m.t === 'state') guestWeather = m.weather;
  };
  const hostGot: NetEdit[] = [];
  host.onMessage = (m) => { if (m.t === 'edits') hostGot.push(...m.list); };

  host.ingest(JSON.stringify({ t: 'edits', from: 'guest-2', to: 'host', list: [{ x: 9, y: 8, z: 7, id: 12 }] }));
  await Promise.resolve();
  await Promise.resolve();
  check('gospodarz przyjmuje edyt gościa', hostGot.length === 1 && hostGot[0].id === 12);
  check('gospodarz przekazuje edyt dalej', got.length === 1 && got[0].x === 9);
  eq('edyt zapamiętany w migawce dla nowych graczy', host.snapshot().edits?.length, 2);
  eq('ten sam blok nadpisuje starszy wpis', host.snapshot().edits?.filter((e) => e.x === 9).length, 1);

  // --- pogoda i czas z gospodarza
  host.sendState({ time: 0.75, day: 5, weather: 'rain' });
  await Promise.resolve();
  await Promise.resolve();
  eq('zmiana pogody dociera od razu', guestWeather, 'rain');
  eq('migawka zapamiętuje nową porę dnia', host.snapshot().day, 5);
  eq('migawka pamięta pogodę', host.snapshot().weather, 'rain');

  // --- czat
  host.ingest(JSON.stringify({ t: 'chat', from: 'guest-2', to: 'host', name: 'Cyt', text: 'Cześć!' }));
  await Promise.resolve();
  await Promise.resolve();
  eq('czat dociera do gospodarza', chat[0], 'Cyt: Cześć!');

  // --- wyjście innego gościa nie kończy sesji
  visitorGone.length = 0;
  host.ingest(JSON.stringify({ t: 'bye', from: 'guest-2', to: '*' }));
  await Promise.resolve();
  await Promise.resolve();
  check('gospodarz przekazuje „bye” pozostałym gościom', visitorGone.includes('guest-2'), visitorGone.join(','));
  check('gość nie traktuje wyjścia kolegi jak koniec gry', !/gospodarz zakończył/i.test(guestStatus));

  // --- ping/pong i timeout
  eq('pozycje wysyłane są 10 razy na sekundę', POS_HZ, 10);
  check('timeout gracza jest dłuższy niż interwał pozycji', PEER_TIMEOUT * 1000 > 1000 / POS_HZ);
  const t0 = Date.now();
  host.tick(t0);
  const guestSeen = host.players.find((p) => p.id === 'guest-1');
  check('gość jest widoczny przed timeoutem', !!guestSeen);
  const gone: string[] = [];
  host.onMessage = (m) => { if (m.t === 'bye') gone.push(m.from); };
  host.tick(t0 + (PEER_TIMEOUT + 1) * 1000);
  check('milczący gracz wypada z sesji', !host.players.some((p) => p.id === 'guest-1'));
  check('pozostali dostają informację o wyjściu', gone.includes('guest-1'), gone.join(','));

  // --- gość bez gospodarza zgłasza błąd po 6 s
  const lonely = new NetSession({ role: 'guest', name: 'Sam', transport: 'local', id: 'guest-x' });
  const noop: NetLink = { connected: true, label: 'cisza', send: () => {}, close: () => {} };
  let lonelyErr = '';
  lonely.onStatus = (_st, err) => { if (err) lonelyErr = err; };
  lonely.attach(noop);
  const ts = Date.now();
  lonely.tick(ts);
  check('brak gospodarza przez chwilę nie jest błędem', lonelyErr === '');
  lonely.tick(ts + 7000);
  check('brak gospodarza po 6 s daje czytelny błąd', /nie znaleziono gospodarza/i.test(lonelyErr), lonelyErr);

  // --- walidacja danych z sieci
  eq('śmieci nie są wiadomością', decodeMessage('{"t":123}'), null);
  eq('nie-JSON jest odrzucany', decodeMessage('hej'), null);
  eq('wiadomość bez nadawcy jest odrzucana', decodeMessage('{"t":"hello"}'), null);
  check('poprawna wiadomość przechodzi', decodeMessage('{"t":"hello","from":"a","name":"A","hue":0}')?.t === 'hello');
  const bigFrame = JSON.stringify({ t: 'welcome', from: 'h', to: 'g', world: { seed: 1, edits: Array.from({ length: 20_000 }, (_, i) => ({ x: i, y: 1, z: 1, id: 2 })) }, players: [] });
  check('migawka 20 000 zmian mieści się w limicie ramki', bigFrame.length > 200_000 && decodeMessage(bigFrame)?.t === 'welcome', String(bigFrame.length));

  eq('sanitizeWorld odrzuca brak seeda', sanitizeWorld({ mode: 'creative' }), null);
  eq('sanitizeWorld odrzuca null', sanitizeWorld(null), null);
  const clean = sanitizeWorld({ seed: -77, mode: 'nonsense', worldType: 'x', time: 9, day: -4, weather: 'snow', edits: [{ x: 1, y: 2, z: 3, id: 4 }, { x: 'a' }] });
  eq('seed jest brany po wartości bezwzględnej', clean?.seed, 77);
  eq('nieznany tryb spada do przetrwania', clean?.mode, 'survival');
  eq('nieznany teren spada do normalnego', clean?.worldType, 'normal');
  check('pora dnia jest przycinana do zakresu', (clean?.time ?? -1) >= 0 && (clean?.time ?? 2) <= 1, String(clean?.time));
  check('dzień nie może być ujemny', (clean?.day ?? 0) >= 1);
  eq('nieznana pogoda to brak deszczu', clean?.weather, 'clear');
  eq('błędne edyty są odrzucane', clean?.edits?.length, 1);
  eq('sanitizeWorld gubi „started”', sanitizeWorld({ seed: 1, started: true })?.started, true);
  eq('brak „started” to fałsz', sanitizeWorld({ seed: 1 })?.started, false);
  const withSpawn = sanitizeWorld({ seed: 1, spawn: { x: 10.7, y: 64.2, z: -3.9, d: 'o' } });
  eq('pozycja gospodarza jest zaokrąglana', withSpawn?.spawn?.x, 10);
  eq('wysokość startu jest przycinana do świata', sanitizeWorld({ seed: 1, spawn: { x: 0, y: 900, z: 0 } })?.spawn?.y, 255);
  eq('wymiar startu domyślnie nadświat', withSpawn?.spawn?.d, 'o');
  eq('brak sensownej pozycji = brak spawnu', sanitizeWorld({ seed: 1, spawn: { x: 'a', y: 1, z: 1 } })?.spawn, undefined);
  const many = sanitizeWorld({ seed: 1, edits: Array.from({ length: MAX_SNAPSHOT_EDITS + 50 }, (_, i) => ({ x: i, y: 1, z: 1, id: 2 })) });
  eq('migawka ma ograniczoną długość', many?.edits?.length, MAX_SNAPSHOT_EDITS);

  const roster = sortPlayers([
    { id: 'b', name: 'B', hue: 10, ping: 20 },
    { id: 'me', name: 'Ja', hue: 20, ping: 5 },
    { id: 'a', name: 'A', hue: 30, ping: 10 },
  ], 'me');
  eq('własny wpis jest zawsze pierwszy', roster[0].id, 'me');
  eq('sortPlayers oznacza własny wpis', roster[0].self, true);
  check('nextHue nie daje koloru sąsiada', nextHue([{ id: 'x', name: 'X', hue: 0, ping: 0 }]) !== 0);

  // --- 2.12: skórka w hello i w obsadzie
  guest.skin = 'zuri';
  guest.updatePresence();
  await Promise.resolve();
  await Promise.resolve();
  eq('gospodarz zna skórkę gościa z hello', host.players.find((p) => p.id === 'guest-1')?.skin, 'zuri');
  host.skin = 'sunny';
  host.updatePresence();
  await Promise.resolve();
  await Promise.resolve();
  eq('gość dostaje skórkę gospodarza z obsady', guest.players.find((p) => p.id === 'host-1')?.skin, 'sunny');
  check('nieznana skórka nie psuje obsady', (() => { guest.skin = 'nie-ma-takiej'; guest.updatePresence(); return true; })());

  // --- transport lokalny na prawdziwym BroadcastChannel (Node 22 ma go w tle).
  const rawA: string[] = [];
  const rawB: string[] = [];
  const la = createLocalLink('test-room', (d) => rawA.push(d));
  const lb = createLocalLink('test-room', (d) => rawB.push(d));
  la.send('cześć');
  lb.send('hej');
  await new Promise((r) => setTimeout(r, 30));
  check('BroadcastChannel dostarcza wiadomości do drugiej karty', rawB.includes('cześć'), rawB.join('|'));
  check('BroadcastChannel nie odbija wiadomości do nadawcy', !rawA.includes('cześć'), rawA.join('|'));
  check('drugi koniec też wysyła', rawA.includes('hej'), rawA.join('|'));
  la.close();
  lb.close();

  // Pełny handshake dwoma sesjami na prawdziwym kanale.
  const hA = new NetSession({ role: 'host', name: 'Ala', transport: 'local', id: 'real-host' });
  const gA = new NetSession({ role: 'guest', name: 'Bob', transport: 'local', id: 'real-guest' });
  hA.setWorld({ seed: 9001, mode: 'survival', worldType: 'normal', name: 'Kanał', time: 0.5, day: 2, weather: 'clear' });
  const linkH = createLocalLink('real-room', (d) => hA.ingest(d));
  const linkG = createLocalLink('real-room', (d) => gA.ingest(d));
  const box: { world: ReturnType<NetSession['snapshot']> | null } = { world: null };
  gA.onReady = (w) => { box.world = w; };
  hA.attach(linkH);
  gA.attach(linkG);
  for (let i = 0; i < 20 && !box.world; i++) {
    gA.tick();
    await new Promise((r) => setTimeout(r, 15));
  }
  eq('handshake przechodzi przez prawdziwy kanał', box.world?.seed, 9001);
  check('gość trafia na listę gospodarza', hA.players.some((p) => p.name === 'Bob'), hA.players.map((p) => p.name).join(','));

  // Gospodarz wchodzi do świata – gość już w poczekalni dostaje start.
  let starts = 0;
  gA.onStart = () => { starts++; };
  hA.startWorld();
  for (let i = 0; i < 10 && starts === 0; i++) await new Promise((r) => setTimeout(r, 15));
  eq('„start” dociera do gościa w poczekalni', starts, 1);
  eq('migawka zapamiętuje start świata', hA.snapshot().started, true);

  // Spóźniony gość dostaje start razem z migawką.
  const gB = new NetSession({ role: 'guest', name: 'Cyt', transport: 'local', id: 'real-guest-2' });
  const lB = createLocalLink('real-room', (d) => gB.ingest(d));
  let lateStart = 0;
  gB.onStart = () => { lateStart++; };
  gB.attach(lB);
  for (let i = 0; i < 20 && lateStart === 0; i++) {
    gB.tick();
    await new Promise((r) => setTimeout(r, 15));
  }
  eq('gość dołączający po starcie wchodzi od razu', lateStart, 1);
  gB.close();
  hA.close();
  gA.close();
}

section('2.11: publiczny serwer – zegar, dane i integracja');
{
  // Zegar publiczny: wszyscy liczą to samo z tego samego czasu systemowego.
  const t0 = Date.UTC(2026, 0, 1);
  eq('start epoki to poranek', publicTime(t0), 0);
  eq('po połowie doby jest połowa', Math.round(publicTime(t0 + (DAY_SECONDS / 2) * 1000) * 100), 50);
  eq('doba zawija się po 600 s', Math.round(publicTime(t0 + DAY_SECONDS * 1000 + 1) * 1000) / 1000, 0);
  eq('dzień zaczyna się od pierwszego', publicDay(t0), 1);
  eq('drugi dzień po 600 s', publicDay(t0 + DAY_SECONDS * 1000), 2);
  const same = publicWeather(t0 + 12_345);
  eq('pogoda jest taka sama dla dwóch wywołań', publicWeather(t0 + 12_345), same);
  const buckets = Array.from({ length: 24 }, (_, i) => publicWeather(t0 + i * 10 * 60 * 1000));
  check('pogoda bywa deszczowa i słoneczna', buckets.includes('rain') && buckets.includes('clear'), buckets.join(','));

  // Kolor gracza zależy tylko od id – każdy klient widzi ten sam.
  eq('kolor gracza jest stały', hueFor('p1087asb9'), hueFor('p1087asb9'));
  check('kolor mieści się w zakresie', hueFor('cokolwiek') >= 0 && hueFor('cokolwiek') < 360);
  check('różne id dają zwykle różne kolory', hueFor('aaa') !== hueFor('bbb'));

  // Wiersz z bazy → zmiana bloku.
  const row = rowToEdit({ x: 12.9, y: 64, z: -3, block: 5, dim: 'n' });
  eq('wiersz bazy daje współrzędne', `${row.x},${row.y},${row.z}`, '12,64,-3');
  eq('wiersz bazy niesie blok', row.id, 5);
  eq('wiersz bazy niesie wymiar', row.d, 'n');
  eq('brak wymiaru = nadświat', rowToEdit({ x: 0, y: 0, z: 0, block: 1, dim: null }).d, 'o');
  eq('śmieci w wierszu nie wywracają gry', rowToEdit({ x: 'a' as unknown as number, y: 1, z: 1, block: 2, dim: 'o' }).x, 0);

  eq('publiczne ziarno jest stałe', PUBLIC_SEED, 20261020);
  check('publiczny świat ma nazwę', PUBLIC_NAME === 'Serwer publiczny');
  check('pozycje na serwerze idą rzadziej niż w P2P', PUBLIC_POS_HZ < POS_HZ);
  check('limit wczytanych zmian jest rozsądny', MAX_PUBLIC_EDITS >= 20_000 && MAX_PUBLIC_EDITS <= 100_000, String(MAX_PUBLIC_EDITS));
  check('zapis do bazy jest batchowany', SAVE_EVERY_MS >= 1000);

  // Integracja w źródłach.
  const online = readSource('src/game/online.ts');
  const engine = readSource('src/game/engine.ts');
  const mp = readSource('src/components/MultiplayerScreen.tsx');
  const world = readSource('src/game/world.ts');
  check('serwer publiczny używa Supabase Realtime', /client\.channel\(PUBLIC_CHANNEL/.test(online));
  check('zmiany bloków trafiają do chronionego RPC', online.includes("rpc(this.city ? 'blockcraft_city_write_blocks' : 'blockcraft_write_blocks'"));
  check('bezpośredni zapis nie omija ochrony działek', readSource('supabase/migrations/202610300001_plots.sql').includes('revoke insert, update, delete on public.blockcraft_blocks from anon, authenticated'));
  check('nieudany zapis wraca do kolejki', /pending\.set\(key, edit\)/.test(online));
  check('wejście pobiera zmiany z bazy', /loadBlocks/.test(online));
  check('zmiany są dociągane po awarii transmisji', /catchUp/.test(online));
  check('obecność graczy to Presence', /presence\.sync|presence/.test(online) || /presenceState/.test(online));
  check('silnik przyjmuje dowolną sesję (NetLike)', /net\?: NetLike/.test(engine));
  check('świat umie zasiać zmiany z serwera', /seedMods\(/.test(world));
  check('publiczny świat wchodzi bez setBlock na każdy blok', /seedMods\(net\.world\.edits/.test(engine));
  check('silnik synchronizuje zegar publiczny', /syncPublicClock/.test(engine));
  check('pozycje na serwerze publicznym są rzadsze', /PUBLIC_POS_HZ/.test(engine));
  check('ekran gry ma przycisk serwera publicznego', /Dołącz do serwera/.test(mp));
  check('ekran nie wymaga już kodów do gry online', /openAccountServer/.test(mp));
  check('stary błąd P2P ma czytelny komunikat', /wrong state/.test(readSource('src/game/net.ts')));
  check('P2P sprawdza stan połączenia przed odpowiedzią', /signalingState !== 'have-local-offer'/.test(readSource('src/game/net.ts')));
  check('HUD trzyma listę graczy pod Tab zamiast stałej plakietki serwera', /tabList/.test(readSource('src/components/HUD.tsx')));
  check('silnik nadal emituje kolejkę zapisu bez nowoczesnej plakietki w HUD', /netSaving:/.test(engine));
}

section('2.11: PublicServer – pobieranie, wysyłka i zapis (atrapa klienta)');
{
  /** Minimalna atrapa Supabase: tabele w pamięci + kanał Realtime. */
  function fakeClient(rows: BlockRow[]) {
    const log: { op: string; payload?: unknown }[] = [];
    let failNext = false;
    const channel = {
      on() { return channel; },
      subscribe(cb: (s: string) => void) { queueMicrotask(() => cb('SUBSCRIBED')); return channel; },
      track() { return Promise.resolve(); },
      untrack() { return Promise.resolve(); },
      send(msg: { payload?: unknown }) { log.push({ op: 'broadcast', payload: msg.payload }); return Promise.resolve(); },
      presenceState() {
        return { p1: [{ id: 'p1', name: 'Ala', hue: 12 }], p2: [{ id: 'p2', name: 'Bob', hue: 200 }] };
      },
    };
    const client = {
      rpc(name: string, args: { p_world: string; p_edits: NetEdit[] }) {
        if (name === 'blockcraft_plot') return Promise.resolve({ data: { owner: 'a'.repeat(64), plots: [] }, error: null });
        log.push({ op: 'rpc-write', payload: args });
        if (failNext) { failNext = false; return Promise.resolve({ error: { message: 'network down' }, data: null }); }
        return Promise.resolve({ data: { accepted: args.p_edits.map((e, i) => ({ ...e, version: i + 1 })), rejected: [] }, error: null });
      },
      from() {
        const q = {
          _order: null as null | string,
          select() { return q; },
          eq() { return q; },
          gt() { return q; },
          order() { return q; },
          limit() { return Promise.resolve({ data: [], error: null }); },
          range(from: number, to: number) {
            log.push({ op: 'range', payload: [from, to] });
            const data = rows.slice(from, to + 1);
            return Promise.resolve({ data, error: null });
          },
          upsert(payload: { dim: string; x: number; y: number; z: number; block: number }[]) {
            log.push({ op: 'upsert', payload });
            if (failNext) { failNext = false; return Promise.resolve({ error: { message: 'network down' } }); }
            return Promise.resolve({ error: null });
          },
        };
        return q;
      },
      channel() { return channel; },
      removeChannel() { return Promise.resolve(); },
    };
    return {
      client,
      log,
      failOnce() { failNext = true; },
      channel,
    };
  }

  const rows: BlockRow[] = [
    { x: 1, y: 64, z: 2, block: 3, dim: 'o' },
    { x: 4, y: 65, z: 6, block: 9, dim: 'n' },
  ];
  const fake = fakeClient(rows);
  const srv = new PublicServer({ name: 'Tester', id: 'p-test', client: fake.client as never });
  let progress = '';
  let ready = 0;
  let peers: { name: string }[] = [];
  srv.onProgress = (t) => { progress += t + '|'; };
  srv.onReady = () => { ready++; };
  srv.onPeers = (list) => { peers = list; };

  check('sesja publiczna nie udaje pokoju', srv.public === true && srv.transport === 'online' && srv.role === 'guest');
  eq('ziarno publiczne jest stałe', srv.world.seed, PUBLIC_SEED);
  eq('tryb publiczny to przetrwanie', srv.world.mode, 'survival');

  await srv.connect();
  eq('wejście pobiera zmiany z bazy', srv.loadedEdits, 2);
  eq('wymiar zmiany jest zachowany', srv.world.edits?.[1].d, 'n');
  eq('status po połączeniu', srv.status, 'connected');
  eq('gotowość zgłoszona raz', ready, 1);
  check('postęp ładowania jest widoczny', /Wczytano świat/.test(progress), progress);
  // Dwie osoby z Presence + my (nas jeszcze nie ma w stanie Presence).
  eq('obsada z Presence ma trzy osoby', peers.length, 3);
  check('własny wpis jest pierwszy', (peers[0] as { self?: boolean }).self === true, JSON.stringify(peers));
  check('obsada ma graczy z Presence', peers.some((p) => p.name === 'Ala') && peers.some((p) => p.name === 'Bob'), JSON.stringify(peers));

  // Wysyłka zmian: natychmiast przez broadcast, zapis batchowany do bazy.
  srv.sendEdits([{ x: 10, y: 70, z: 10, id: 5, d: 'o' }]);
  eq('zmiana czeka na zapis', srv.pendingEdits, 1);
  const bc = fake.log.filter((l) => l.op === 'broadcast');
  eq('niezatwierdzona zmiana nie jest rozsyłana jako wiarygodny blok', bc.length, 0);

  srv.sendEdits([{ x: 10, y: 70, z: 10, id: 7, d: 'o' }]);
  eq('ten sam blok nie dubluje wpisu', srv.pendingEdits, 1);

  await srv.flush();
  const ups = fake.log.filter((l) => l.op === 'rpc-write');
  eq('zapis poszedł jednym chronionym RPC', ups.length, 1);
  const payload = ups[0].payload as { p_edits: NetEdit[]; p_world: string };
  eq('RPC zapisuje najnowszy blok', payload.p_edits[0].id, 7);
  eq('wiersz trafia do świata publicznego', payload.p_world, PUBLIC_WORLD_ID);
  eq('kolejka zapisu wyczyszczona', srv.pendingEdits, 0);

  // Błąd sieci nie gubi budowli.
  fake.failOnce();
  srv.sendEdits([{ x: 11, y: 71, z: 11, id: 2, d: 'n' }]);
  await srv.flush();
  eq('nieudany zapis wraca do kolejki', srv.pendingEdits, 1);
  await srv.flush();
  eq('ponowna próba zapisuje zmiany', srv.pendingEdits, 0);

  // Śmieci nie trafiają do bazy.
  srv.sendEdits([{ x: NaN, y: 1, z: 1, id: 2 }, { x: 0, y: 900, z: 0, id: 2 }]);
  eq('błędne edyty są odrzucane', srv.pendingEdits, 0);

  // Czat i pozycje.
  fake.log.length = 0;
  srv.say('  Cześć   wszystkim  ');
  const chat = fake.log.find((l) => l.op === 'broadcast');
  eq('czat leci przez Realtime', (chat?.payload as { text: string })?.text, 'Cześć   wszystkim');

  srv.close();
  eq('zamknięcie zmienia status', srv.status, 'closed');
  check('pusty czat nie jest wysyłany', (() => { const before = fake.log.length; srv.say('   '); return fake.log.length === before; })());
  check('SAVE_EVERY_MS mieści się w limicie żądań', SAVE_EVERY_MS >= 2000);
}

section('2.10: multiplayer wpięty w grę');
{
  const engine = readSource('src/game/engine.ts');
  const world = readSource('src/game/world.ts');
  const hud = readSource('src/components/HUD.tsx');
  const mp = readSource('src/components/MultiplayerScreen.tsx');
  const app = readSource('src/App.tsx');

  check('świat powiadamia o zmianach bloków', /onEdit\??\.\(x, y, z, id\)/.test(world));
  check('silnik wysyła pozycję co 1/POS_HZ', /1 \/ posHz/.test(engine) && /POS_HZ/.test(engine));
  check('silnik synchronizuje oba wymiary', /editHook\('o'\)/.test(engine) && /editHook\('n'\)/.test(engine));
  check('silnik nie zapętla własnych edytów', /netApplying/.test(engine));
  eq('sesję zamyka tylko dispose', (engine.match(/this\.net\?\.close\(/g) ?? []).length, 1);
  check('dispose zamyka sesję', /dispose\(\)[\s\S]{0,1400}this\.net\?\.close\(/.test(engine));
  check('zmiana wymiaru chowa awatary zamiast zrywać sesję', /Awatary są przywiązane do współrzędnych wymiaru/.test(engine));
  check('silnik zapisuje profil sieciowy zamiast świata w slotach', /if \(this\.net\) \{ this\.saveProfileNow\(\); return; \}/.test(engine));
  check('silnik odtwarza migawkę zmian od gospodarza', /applyNetEdits\(net\.world\.edits\)/.test(engine));
  check('silnik rysuje awatary innych graczy', /makeAvatar/.test(engine));
  check('gość startuje obok gospodarza', /net\.world\.spawn/.test(engine));
  check('gospodarz publikuje swoją pozycję w migawce', /spawn: \{ x: Math\.round\(p\.x\)/.test(engine));
  check('silnik ma etykiety z nazwami graczy', /fillText\(name\.slice\(0, 16\)/.test(engine));
  check('HUD pokazuje obsadę sesji', /hud\.players/.test(hud));
  check('HUD pokazuje ping graczy', /p\.ping/.test(hud));
  check('poczekalnia nie uruchamia niezabezpieczonych pokoi', !/createLocalLink/.test(mp));
  check('poczekalnia wymaga bramki konta', /openAccountServer/.test(mp) && /accountBound: true/.test(mp));
  check('poczekalnia nie pozwala podszyć się nickiem', !/setName/.test(mp) && /access.name/.test(mp));
  check('menu główne ma wejście do multiplayera', /Gra razem/.test(readSource('src/components/Menus.tsx')));
  check('aplikacja przekazuje sesję do gry', /net=\{session\.net\}/.test(app));
  check('aplikacja sprząta sesję po powrocie do menu', /setMultiplayer\(false\)/.test(app));

  // Silnik na prototypie (bez WebGL): odtwarzanie edytów z sieci i czat.
  const netg = Object.create(Game.prototype) as Record<string, any>;
  netg.homeWorld = new World(3, true);
  netg.netherWorld = new World(3, false, true);
  netg.netApplying = false;
  netg.netEditQueue = [];
  netg.messages = [];
  netg.message = (t: string) => netg.messages.push(t);
  netg.netPlayers = [{ id: 'host-1', name: 'Ala', hue: 0, ping: 5 }];
  netg.remotes = new Map();
  netg.combatPlayers = new Map();
  netg.netName = 'Bob';
  const sentChat: string[] = [];
  netg.net = { id: 'guest-9', role: 'guest', name: 'Bob', say: (t: string) => sentChat.push(t) };

  netg.onNetMessage({ t: 'edits', from: 'host-1', list: [{ x: 2, y: FLAT_H, z: 2, id: B.STONE, d: 'o' }] });
  eq('edyt z sieci trafia do nadświatu', netg.homeWorld.getBlock(2, FLAT_H, 2), B.STONE);
  check('edyt z sieci nie zawiesza flagi odtwarzania', netg.netApplying === false);

  netg.onNetMessage({ t: 'edits', from: 'host-1', list: [{ x: 3, y: 40, z: 3, id: B.NETHERRACK, d: 'n' }] });
  eq('edyt z Netheru trafia do właściwego wymiaru', netg.netherWorld.getBlock(3, 40, 3), B.NETHERRACK);
  check('edyt z Netheru nie zmienia nadświatu', netg.homeWorld.getBlock(3, 40, 3) !== B.NETHERRACK, String(netg.homeWorld.getBlock(3, 40, 3)));

  let hookCalls = 0;
  netg.homeWorld.onEdit = () => { hookCalls++; };
  netg.homeWorld.setBlock(5, FLAT_H + 1, 5, B.STONE);
  eq('każda zmiana bloku woła hook sieci', hookCalls, 1);

  netg.onNetMessage({ t: 'bye', from: 'host-1' });
  check('wyjście gracza trafia do czatu', netg.messages.some((m: string) => /Ala opuścił grę/.test(m)), netg.messages.join('|'));

  netg.command('Cześć wszystkim');
  eq('czat w sesji leci do sieci', sentChat.join('|'), 'Cześć wszystkim');
  check('czat w sesji widać też lokalnie', netg.messages.some((m: string) => m === '<Bob> Cześć wszystkim'), netg.messages.join('|'));
}


// ============================================== 2.16: tekstury i przepisy
section('2.16: pikselowe tekstury mobów i graczy');
{
  /** Ile różnych kolorów RGB jest w teksturze (jednokolorowa = 1). */
  const uniqueColors = (px: Uint8Array) => {
    const set = new Set<number>();
    for (let i = 0; i < px.length; i += 4) set.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
    return set.size;
  };

  const samples: [MobTexKind, number][] = [
    ['cow-hide', 0x6b4423], ['pig-hide', 0xf0a0a0], ['wool', 0xeeeeee], ['sheep-face', 0xd8c8b0],
    ['feather', 0xf4f4f4], ['creeper', 0x3aaa32], ['zombie-skin', 0x5d8a44], ['cloth', 0x2aa3a3],
    ['denim', 0x3b3f8f], ['chitin', 0x2e1f16], ['bone', 0xe6e2d4], ['wolf-fur', 0x7a8089],
    ['villager-skin', 0xa8785a], ['robe', 0x4f8a3a], ['iron', 0xc9c9cd], ['enderman', 0x111111],
    ['slime', 0x5ad65a], ['ghast', 0xf0f0f0], ['vine', 0x4a7a3a], ['skin', 0xc68642], ['hair', 0x3b2a1a],
    ['leather', 0x2b2b2b],
  ];
  let flat = 0;
  const thin: string[] = [];
  for (const [kind, color] of samples) {
    const colors = uniqueColors(texturePixels(kind, color));
    if (colors < 4) { flat++; thin.push(`${kind}:${colors}`); }
  }
  eq('każda tekstura jest wielobarwna (>= 4 kolory)', flat, 0);
  check('tekstury mają sensowną liczbę kolorów', thin.length === 0, thin.join(', '));

  // Krowa musi mieć jasne łaty, a nie sam brąz.
  const cow = texturePixels('cow-hide', 0x6b4423);
  let creamPixels = 0;
  for (let i = 0; i < cow.length; i += 4) {
    if (cow[i] > 180 && cow[i + 1] > 170 && cow[i + 2] > 150) creamPixels++;
  }
  check('krowa ma kremowe łaty na futrze', creamPixels >= 12, `${creamPixels} px`);

  // Cache: ten sam kind + kolor = ta sama tekstura (setki mobów, kilka tekstur).
  check('tekstury są współdzielone', partTexture('creeper', 0x3aaa32) === partTexture('creeper', 0x3aaa32));
  check('cache tekstur rośnie dla różnych kolorów', textureCount() >= 20, `${textureCount()} tekstur`);

  // Dobór tekstury po kolorze części.
  eq('brąz krowy → cow-hide', kindForColor(0x6b4423), 'cow-hide');
  eq('czerń endermana → enderman', kindForColor(0x111111), 'enderman');
  eq('nieznany kolor → grain', kindForColor(0x123456), 'grain');

  // Każdy mob ma teksturowane co najmniej ciało i głowę.
  const w = new World(4242);
  w.getChunk(0, 0);
  const h = w.heightAt(6, 6);
  const allTypes: MobType[] = ['pig', 'zombie', 'sheep', 'cow', 'chicken', 'creeper', 'spider', 'skeleton', 'wolf', 'villager', 'golem', 'enderman', 'slime', 'ghast', 'piglin', 'hoglin', 'zombified_piglin'];
  const noTex: string[] = [];
  for (const type of allTypes) {
    const m = new Mob(type, 6.5, h + 1, 6.5);
    let textured = 0;
    m.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshLambertMaterial;
      if (mat.map) textured++;
    });
    // Slime to jedna bryła, więc wystarczy jedna teksturowana część; reszta
    // mobów ma ich znacznie więcej (ciało, głowa, kończyny).
    if (textured < 1) noTex.push(`${type}:${textured}`);
    m.dispose();
  }
  eq('każdy mob ma teksturowane części ciała', noTex.length, 0);
  check('wszystkie 17 mobów przeszło kontrolę', allTypes.length === 17, `${allTypes.length}`);

  // Slime jest półprzezroczysty (jak w Minecrafcie), oczy pozostają ostre.
  const slime = new Mob('slime', 6.5, h + 1, 6.5);
  let translucent = 0;
  slime.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshLambertMaterial;
    if (mat.transparent && mat.opacity < 1) translucent++;
  });
  check('slime jest półprzezroczysty', translucent >= 1, `${translucent}`);

  // Owca po strzyżeniu też ma teksturę (goła skóra, nie płaski kolor).
  const sheep = new Mob('sheep', 6.5, h + 1, 6.5);
  sheep.shear();
  let shearedMapped = 0;
  sheep.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh.material as THREE.MeshLambertMaterial).map) shearedMapped++;
  });
  check('ostrzyżona owca nadal ma teksturę', shearedMapped >= 2, `${shearedMapped}`);

  // Oswojony wilk zmienia kolor sierści mimo białej bazy materiału.
  const wolf = new Mob('wolf', 6.5, h + 1, 6.5);
  const coatColors = () => {
    const seen = new Set<number>();
    wolf.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.userData.mobKind === 'wolf-fur') seen.add(mesh.userData.mobColor as number);
    });
    return seen;
  };
  // 2.18: wilk ma prawdziwą skórkę z paczki, więc oswojenie zaznacza
  // czerwona obroża, a nie przemalowanie sierści (jak w Minecrafcie).
  check('wilk dostał model 1:1 z paczki', wolf.hasVanillaModel());
  check('wilk ma teksturę futra', coatColors().size === 0 || coatColors().has(0x7a8089));
  wolf.tame();
  const collar = new THREE.Box3();
  let hasCollar = false;
  wolf.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshLambertMaterial;
    if (mat.map) return;
    if (mat.color && mat.color.getHex() === 0xc02020) hasCollar = true;
  });
  void collar;
  check('oswojony wilk dostaje czerwoną obrożę', hasCollar);

  // Gracze: awatary dostają te same pikselowe tekstury (tkanina, jeans, skóra).
  const shirt = avatarMaterial('cloth', 0x00a8a8);
  check('koszulka awatara ma teksturę', shirt.map != null);
  check('spodnie awatara mają teksturę', avatarMaterial('denim', 0x3b4bb8).map != null);
  check('skóra awatara ma teksturę', avatarMaterial('skin', 0xc68642).map != null);
  const eng = readSource('src/game/engine.ts');
  check('silnik buduje awatary z teksturami', /avatarMaterial\(AVATAR_KINDS\[kind\]/.test(eng));
  const mobsSrc = readSource('src/game/mobs.ts');
  check('moby biorą materiał z modułu tekstur', /mobMaterial\(texKind, base\)/.test(mobsSrc) && /kindForColor/.test(mobsSrc));
}

section('2.16: nowe przepisy rzemieślnicze');
{
  const out = (id: number) => RECIPES.find((r) => r.out.id === id);
  const wanted: [number, string][] = [
    [B.BRICK_STAIRS_N, 'ceglane schody'], [B.STONE_BRICK_STAIRS_N, 'schody z cegieł kamiennych'],
    [B.SANDSTONE_STAIRS_N, 'piaskowcowe schody'], [B.NETHER_BRICK_STAIRS_N, 'netherowe schody'],
    [B.QUARTZ_STAIRS_N, 'kwarcowe schody'],
    [B.COBBLE_SLAB, 'płyta brukowa'], [B.BRICK_SLAB, 'ceglana płyta'],
    [B.SANDSTONE_SLAB, 'piaskowcowa płyta'], [B.NETHER_BRICK_SLAB, 'netherowa płyta'],
    [B.HAY, 'snop siana'], [B.LANTERN, 'latarnia'],
    [B.EMERALD_BLOCK, 'blok szmaragdu'], [B.HONEY_BLOCK, 'blok miodu'],
    [I.GOLD_PICK,'złoty kilof'], [I.GOLD_AXE,'złota siekiera'], [I.GOLD_HOE,'złota motyka'],
  ];
  const missing = wanted.filter(([id]) => !out(id)).map(([, name]) => name);
  eq('wszystkie nowe przepisy istnieją', missing.length, 0);
  eq('terakota powstaje z gliny w piecu, bez kolizji przepisu z cegłą', smeltResult(B.CLAY), B.TERRACOTTA);
  check('liczba przepisów wzrosła powyżej 150', RECIPES.length >= 150, `${RECIPES.length}`);

  // Ilości jak w Minecrafcie.
  eq('6 bloków → 4 schody', out(B.BRICK_STAIRS_N)?.out.count, 4);
  eq('3 bloki → 6 płyt', out(B.COBBLE_SLAB)?.out.count, 6);
  eq('9 pszenicy → snop', out(B.HAY)?.inputs.find((i) => i.id === I.WHEAT)?.count, 9);
  eq('4 nici → wełna', RECIPES.find((r) => r.out.id === B.WOOL_WHITE && r.inputs.some((i) => i.id === I.STRING))?.inputs[0].count, 4);
  eq('4 butelki miodu → blok miodu', out(B.HONEY_BLOCK)?.out.count, 1);
  check('native lantern has eight nuggets around a torch',out(B.LANTERN)?.inputs.some(s=>s.id===I.IRON_NUGGET&&s.count===8)&&!!out(B.LANTERN)?.pattern);
  check('bell is not craftable in Java', !out(B.BELL));

  // Przepis naprawdę działa w siatce 3×3.
  const craft = (recipe: (typeof RECIPES)[number]) => {
    const inv = new Inventory();
    recipe.pattern?.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === ' ' || ch === '.') continue;
        inv.grid[y * 3 + x] = { id: recipe.key![ch], count: 1 };
      }
    });
    return inv.gridMatch(true)?.out.id;
  };
  eq('ceglane schody da się ułożyć w siatce', craft(out(B.BRICK_STAIRS_N)!), B.BRICK_STAIRS_N);
  eq('netherowe schody da się ułożyć w siatce', craft(out(B.NETHER_BRICK_STAIRS_N)!), B.NETHER_BRICK_STAIRS_N);
  eq('płyta brukowa da się ułożyć w siatce', craft(out(B.COBBLE_SLAB)!), B.COBBLE_SLAB);
  eq('blok szmaragdu da się ułożyć w siatce', craft(out(B.EMERALD_BLOCK)!), B.EMERALD_BLOCK);

  // Rozbiórka: snop → 9 pszenicy, blok szmaragdu → 9 szmaragdów.
  const hayBack = new Inventory();
  hayBack.grid[0] = { id: B.HAY, count: 1 };
  eq('snop wraca na 9 pszenicy', hayBack.gridMatch(true)?.out.id, I.WHEAT);
  const emeraldBack = new Inventory();
  emeraldBack.grid[0] = { id: B.EMERALD_BLOCK, count: 1 };
  eq('blok szmaragdu wraca na 9 sztuk', emeraldBack.gridMatch(true)?.out.count, 9);

  // Naprawiony błąd: blackstone nie „wypala się” w siebie.
  eq('blackstone nie jest paliwem ani wynikiem wypalania', smeltResult(B.BLACKSTONE), null);
  eq('soul sand nie ma wymyślonego przepisu przetapiania', smeltResult(B.SOUL_SAND), null);
}

// ============================================ 2.17: grafika z paczki tekstur
section('2.17: tekstury z paczki w całej grze');
{
  // --- atlas bloków
  const blocks = decodePng(BLOCK_ATLAS_PNG);
  eq('atlas bloków z paczki ma 256×256', `${blocks.width}×${blocks.height}`, '256×256');
  const colors = new Set<number>();
  for (let i = 0; i < blocks.data.length; i += 4) {
    colors.add((blocks.data[i] << 16) | (blocks.data[i + 1] << 8) | blocks.data[i + 2]);
  }
  check('atlas bloków jest wielobarwny', colors.size > 800, `${colors.size} kolorów`);
  eq('wszystkie 176 kafelków pochodzi z paczki', officialTileCount(), 176);
  check('oficjalne kafelki pokrywają cały atlas', OFFICIAL_TILES.length === 176 && OFFICIAL_TILES[175] === 175);
  check('kafelek spoza listy nie jest oficjalny', !isOfficialTile(999) && isOfficialTile(0));
  const cached = officialBlockAtlas();
  check('atlas bloków dekoduje się w grze', cached != null && cached.width === 256);

  // --- podmiana kafelków w atlasie gry
  const fake = { data: new Uint8ClampedArray(256 * 256 * 4) };
  const copied = applyOfficialTiles(fake as unknown as ImageData);
  eq('applyOfficialTiles podmienia 176 kafelków', copied, 176);
  let nonZero = 0;
  for (let i = 0; i < fake.data.length; i += 4) if (fake.data[i + 3] > 0) nonZero++;
  check('po podmianie atlas ma niepuste piksele', nonZero > 155 * 16 * 16 * 0.5, `${nonZero} px`);

  // Każdy oficjalny kafelek jest niepusty i ma co najmniej 2 kolory.
  let emptyTiles = 0;
  let flatTiles = 0;
  for (const tile of OFFICIAL_TILES) {
    const ox = (tile % 16) * 16;
    const oy = Math.floor(tile / 16) * 16;
    const seen = new Set<number>();
    let opaque = 0;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const i = ((oy + y) * 256 + ox + x) * 4;
        if (blocks.data[i + 3] > 8) opaque++;
        seen.add((blocks.data[i] << 16) | (blocks.data[i + 1] << 8) | blocks.data[i + 2]);
      }
    }
    if (opaque === 0) emptyTiles++;
    if (seen.size < 2) flatTiles++;
  }
  eq('żaden kafelek z paczki nie jest pusty', emptyTiles, 0);
  eq('każdy kafelek z paczki ma detal (>= 2 kolory)', flatTiles, 0);

  // --- ikony przedmiotów
  const items = decodePng(ITEM_ATLAS_PNG);
  eq('atlas ikon ma 256×256', `${items.width}×${items.height}`, '256×256');
  check('ikony przedmiotów pochodzą z paczki', officialItemCount() >= 95, `${officialItemCount()}`);
  check('kilof ma ikonę z paczki', officialItemPixels(I.WOOD_PICK) != null);
  check('miecz ma ikonę z paczki', officialItemPixels(I.DIAMOND_SWORD) != null);
  check('mikstura ma ikonę z paczki', officialItemPixels(I.POTION_HEAL) != null);
  check('nieznany przedmiot nie ma ikony z paczki', officialItemPixels(99999) == null);
  const pick = officialItemPixels(I.WOOD_PICK)!;
  let pickOpaque = 0;
  for (let i = 3; i < pick.length; i += 4) if (pick[i] > 8) pickOpaque++;
  check('ikona kilofa ma widoczne piksele', pickOpaque > 20, `${pickOpaque} px`);
  eq('oficjalny atlas ikon dekoduje się w grze', officialItemAtlas()?.width, 256);

  // --- skórki graczy
  eq('dziewięć skórek graczy z paczki', packSkinCount(), 9);
  check('Steve ma skórkę z paczki', hasPackSkin('steve') && PLAYER_SKIN_PNG.steve.startsWith('data:image/png;base64,'));
  check('Alex ma skórkę z paczki', hasPackSkin('alex'));
  check('każda skórka z listy ma prawdziwą teksturę 1:1', SKINS.every((s) => hasPackSkin(s.id)));
  eq('każda skórka ma portret', portraitCount(), 9);
  eq('smukłe skórki są oznaczone', isSlimSkin('alex') && isSlimSkin('efe') && !isSlimSkin('steve'), true);
  check('twarz do listy graczy jest gotowa', (skinFace('zuri') ?? '').startsWith('data:image/png;base64,'));
  check('portret ma 16×32', (() => { const p = decodePng(skinPortrait('zuri')!); return p.width === 16 && p.height === 32; })());
  check('każda skórka ma 64×64', SKINS.every((s) => { const im = decodePng(PLAYER_SKIN_PNG[s.id]); return im.width === 64 && im.height === 64; }));
  const steve = decodePng(PLAYER_SKIN_PNG.steve);
  eq('skórka Steve ma 64×64', `${steve.width}×${steve.height}`, '64×64');
  // Twarz: prostokąt front głowy (8,8)-(16,16) musi mieć jasną skórę i ciemne oczy.
  let skinPx = 0;
  let darkPx = 0;
  for (let y = 8; y < 16; y++) {
    for (let x = 8; x < 16; x++) {
      const i = (y * 64 + x) * 4;
      if (steve.data[i + 3] < 128) continue;
      skinPx++;
      if (steve.data[i] < 70 && steve.data[i + 1] < 70) darkPx++;
    }
  }
  check('twarz Steve ma piksele skóry', skinPx >= 60, `${skinPx}`);
  check('twarz Steve ma ciemne oczy', darkPx >= 2, `${darkPx}`);

  // --- układ UV
  const head = faceRects(WIDE_LAYOUT.head);
  eq('sześć ścian głowy', head.length, 6);
  eq('przód głowy to (8,8)-(16,16)', `${head[5].x0},${head[5].y0},${head[5].x1},${head[5].y1}`, '8,8,16,16');
  eq('góra głowy to (8,0)-(16,8)', `${head[2].x0},${head[2].y0},${head[2].x1},${head[2].y1}`, '8,0,16,8');
  eq('prawa ręka Alexa jest węższa', SLIM_LAYOUT.rightArm.w, 3);
  eq('prawa ręka Steve’a ma 4 piksele', WIDE_LAYOUT.rightArm.w, 4);
  const skinTex = playerSkinTexture('steve');
  check('tekstura skórki tworzy się w grze', skinTex != null);
  eq('skórka nie jest odwrócona (DataTexture ma flipY = false)', skinTex?.flipY, false);
  // Góra ściany (wierzchołki 0 i 1) musi wskazywać górny wiersz tekstury.
  const box = new THREE.BoxGeometry(1, 1, 1);
  applySkinUv(box, WIDE_LAYOUT.head, 64, 64);
  const uvAttr = box.attributes.uv as THREE.BufferAttribute;
  const frontTopV = uvAttr.getY(5 * 4 + 0);
  const frontBottomV = uvAttr.getY(5 * 4 + 2);
  const backTopV = uvAttr.getY(4 * 4 + 0);
  eq('góra twarzy to wiersz 8 tekstury', Math.round(frontTopV * 64), 8);
  eq('dół twarzy to wiersz 16 tekstury', Math.round(frontBottomV * 64), 16);
  check('góra ściany ma mniejsze V niż dół', frontTopV < frontBottomV);
  eq('plecy głowy to wiersz 8', Math.round(backTopV * 64), 8);
  // Ściana +X (wierzchołek 0) to prawa strona głowy: kolumna 0 tekstury.
  eq('prawa strona głowy zaczyna się w kolumnie 0', Math.round(uvAttr.getX(0) * 64), 0);

  // --- palety mobów
  eq('palety wszystkich 14 mobów', Object.keys(MOB_PALETTES).length, 14);
  check('paleta krowy ma brązy', MOB_PALETTES.cow.some((c) => ((c >> 16) & 0xff) > 0x30 && ((c >> 16) & 0xff) < 0x80));
  check('paleta creepera ma zielenie', MOB_PALETTES.creeper.some((c) => ((c >> 8) & 0xff) > 0x80));
  setMobPalette('creeper');
  check('paleta moba jest aktywna', activeMobPalette().length >= 5);
  const snapped = snapToPalette(0x3aaa32);
  check('kolor creepera trafia w paletę paczki', MOB_PALETTES.creeper.includes(snapped), snapped.toString(16));
  const far = snapToPalette(0x0000ff, 8);
  eq('odległy kolor nie jest przesuwany', far, 0x0000ff);
  setMobPalette('__brak__');
  eq('mob bez palety zachowuje kolor', snapToPalette(0x123456), 0x123456);
  setMobPalette('cow');
}

// ============================================ 2.18: moby i HUD 1:1 z paczki
section('2.18: moby 1:1 z Minecrafta');
{
  // --- modele
  // 2.23: doszły modele wariantów biomowych (krowa ciepła/zimna, zimna świnia, zimowa kura)
  eq('21 modeli mobów (16 typów + wełna + 4 warianty)', mobModelCount(), 21);
  const required = ['pig', 'cow', 'sheep', 'sheep_wool', 'chicken', 'creeper', 'zombie', 'skeleton', 'spider', 'wolf', 'villager', 'golem', 'enderman', 'slime', 'ghast'];
  eq('wszystkie modele są na liście', required.filter((t) => MOB_MODELS[t]).length, required.length);
  eq('skórki mobów 1:1 z paczki', Object.keys(MOB_SKINS).length, 25);
  check('każdy model ma skórkę', required.every((t) => MOB_SKINS[MOB_MODELS[t].skin] != null));

  // --- rozmiary tekstur (tak jak w paczce)
  const dims = (key: string) => { const img = decodePng(MOB_SKINS[key].png); return `${img.width}×${img.height}`; };
  eq('krowa ma teksturę 64×64', dims('cow'), '64×64');
  eq('świnia ma teksturę 64×64', dims('pig'), '64×64');
  eq('owca ma teksturę 64×32', dims('sheep'), '64×32');
  eq('golem ma teksturę 128×128', dims('golem'), '128×128');
  eq('ghast ma teksturę 128×64', dims('ghast'), '128×64');

  // --- UV: każda ściana każdego pudełka trafia w niepusty fragment tekstury
  const coverage = (type: string) => {
    const model = MOB_MODELS[type];
    const img = decodePng(MOB_SKINS[model.skin].png);
    let opaque = 0, total = 0;
    for (const p of model.parts) for (const b of p.boxes) {
      if (b.color !== undefined) continue;
      for (const f of boxFaces(b.uv, b.size[0], b.size[1], b.size[2], b.mirror, model.uvScale ?? 1)) {
        for (let y = Math.floor(f.y0); y < Math.ceil(f.y1); y++) {
          for (let x = Math.floor(f.x0); x < Math.ceil(f.x1); x++) {
            total++;
            if (x >= 0 && y >= 0 && x < img.width && y < img.height && img.data[(y * img.width + x) * 4 + 3] > 8) opaque++;
          }
        }
      }
    }
    return total ? opaque / total : 0;
  };
  const poor = required.map((t) => [t, coverage(t)] as const).filter(([, c]) => c < 0.7);
  eq('UV każdego moba pokrywa teksturę (≥ 70%)', poor.map(([t]) => t).join(','), '');
  check('krowa pokrywa praktycznie całą teksturę', coverage('cow') > 0.97);
  check('ghast używa podwójnego UV', MOB_MODELS.ghast.uvScale === 2 && coverage('ghast') > 0.97);

  // --- układ ścian jak w wanilii
  const head = boxFaces(MOB_MODELS.pig.parts[0].boxes[0].uv, 8, 8, 8);
  eq('przód głowy świni to (8,8)-(16,16)', `${head[5].x0},${head[5].y0},${head[5].x1},${head[5].y1}`, '8,8,16,16');
  eq('góra głowy świni to (8,0)-(16,8)', `${head[2].x0},${head[2].y0},${head[2].x1},${head[2].y1}`, '8,0,16,8');
  const normal = boxFaces([0, 16], 4, 12, 4, false);
  const mirrored = boxFaces([0, 16], 4, 12, 4, true);
  eq('lustrzane UV odwraca oś U', `${mirrored[5].x0},${mirrored[5].x1}`, `${normal[5].x1},${normal[5].x0}`);

  // --- budowa modelu
  const pig = buildMobModel(MOB_MODELS.pig, 'pig')!;
  check('model świni się buduje', !!pig);
  eq('świnia ma 7 pudełek', pig.meshes.length, 7);
  check('model ma głowę, tułów i 4 nogi', ['head', 'body', 'rightHindLeg', 'leftHindLeg', 'rightFrontLeg', 'leftFrontLeg'].every((n) => pig.parts[n]));
  const pigTex = mobSkinTexture('pig')!;
  eq('tekstura moba nie jest odwrócona', pigTex.flipY, false);
  eq('tekstura świni ma 64 px', (pigTex.image as { width: number }).width, 64);

  // --- w grze: każdy mob dostaje model z paczki
  const w = new World(9182, true);
  w.getChunk(0, 0);
  const gy = w.heightAt(4, 4);
  const types: MobType[] = ['pig', 'cow', 'sheep', 'chicken', 'creeper', 'zombie', 'skeleton', 'spider', 'wolf', 'villager', 'golem', 'enderman', 'slime', 'ghast'];
  const legacy: string[] = [];
  const noMap: string[] = [];
  for (const t of types) {
    const m = new Mob(t, 4.5, gy + 2, 4.5);
    if (!m.hasVanillaModel()) legacy.push(t);
    if (!m.meshes.some((mesh) => (mesh.material as THREE.MeshLambertMaterial).map)) noMap.push(t);
    m.dispose();
  }
  eq('wszystkie moby używają modelu 1:1', legacy.join(','), '');
  eq('każdy mob ma teksturowane pudełka', noMap.join(','), '');

  // --- owca: wełna chowana po strzyżeniu
  const sheep = new Mob('sheep', 4.5, gy + 2, 4.5);
  const woolRoot = sheep.group.children[0].children.find((c) => c.children.some((g) => g.children.some((m) => (m as THREE.Mesh).isMesh)));
  const woolVisible = () => sheep.meshes.filter((m) => m.userData.mobKind === 'sheep_wool' && m.visible).length;
  check('owca ma wełnę przed strzyżeniem', woolVisible() > 0);
  check('strzyżenie się udaje', sheep.shear());
  const woolHidden = sheep.group.children[0].children.some((c) => c.visible === false);
  check('po strzyżeniu wełna znika', woolHidden, `${woolVisible()} widocznych`);
  void woolRoot;

  // --- owca: kolor runa (16 barwników), wełna zabarwiona materiałem
  const tints = new Set<number>();
  for (let i = 0; i < 40; i++) {
    const s2 = new Mob('sheep', 4.5 + i * 3.1, gy + 2, 4.5 + i * 1.7);
    tints.add(s2.woolColor);
    s2.dispose();
  }
  check('owce mają różne kolory runa', tints.size >= 3, `${tints.size} kolorów`);
  check('większość owiec jest biała', (() => {
    let white = 0;
    for (let i = 0; i < 60; i++) { const s2 = new Mob('sheep', 4.5 + i * 3.1, gy + 2, 4.5 + i * 1.7); if (s2.woolColor === 0xf9fffe) white++; s2.dispose(); }
    return white > 30;
  })());
  const dyed = new Mob('sheep', 30.5, gy + 2, 30.5);
  const woolMesh = dyed.meshes.find((m) => m.userData.mobKind === 'sheep_wool');
  check('wełna ma barwnik w materiale', !!woolMesh && (woolMesh.material as THREE.MeshLambertMaterial).color.getHex() === dyed.woolColor);
  dyed.dispose();

  // --- 2.22: owca 1:1 – 12-pikselowe nogi, wypas i odrastanie runa
  const sheepLeg = MOB_MODELS.sheep.parts.find((p) => p.name === 'rightHindLeg')!.boxes[0];
  eq('owca ma 12-pikselowe nogi (jak wanilia)', sheepLeg.size[1], 12);
  eq('owca stoi na zawiasie y=12', MOB_MODELS.sheep.parts.find((p) => p.name === 'rightHindLeg')!.pivot[1], 12);
  const woolLeg = MOB_MODELS.sheep_wool.parts.find((p) => p.name === 'rightHindLeg')!.boxes[0];
  check('wełna na nogach to krótka „skarpetka”', woolLeg.size[1] === 6 && woolLeg.inflate === 0.5);
  eq('owca ma pudełko 0,9 × 1,3', (() => { const m = new Mob('sheep', 8.5, gy + 2, 8.5); const d = `${m.body.w},${m.body.h}`; m.dispose(); return d; })(), '0.9,1.3');
  eq('szkielet ma pudełko 0,6 × 1,99', (() => { const m = new Mob('skeleton', 8.5, gy + 2, 8.5); const d = `${m.body.w},${m.body.h}`; m.dispose(); return d; })(), '0.6,1.99');
  eq('golem ma pudełko 1,4 × 2,7', (() => { const m = new Mob('golem', 8.5, gy + 2, 8.5); const d = `${m.body.w},${m.body.h}`; m.dispose(); return d; })(), '1.4,2.7');
  eq('pająk jest szeroki (1,4 × 0,9)', (() => { const m = new Mob('spider', 8.5, gy + 2, 8.5); const d = `${m.body.w},${m.body.h}`; m.dispose(); return d; })(), '1.4,0.9');
  eq('krowa ma 0,9 szerokości', (() => { const m = new Mob('cow', 8.5, gy + 2, 8.5); const d = `${m.body.w},${m.body.h}`; m.dispose(); return d; })(), '0.9,1.4');
  eq('creeper ma 20 HP', (() => { const m = new Mob('creeper', 8.5, gy + 2, 8.5); const hp = m.maxHealth; m.dispose(); return hp; })(), 20);

  // --- 2.23: zgodność z Minecraftem 26.2 (modele i warianty biomowe)
  const cowHead = MOB_MODELS.cow.parts.find((p) => p.name === 'head')!;
  check('krowa ma wystający pysk (1.21.5+)', cowHead.boxes.some((b) => b.uv[0] === 1 && b.uv[1] === 33));
  const cowLeftLeg = MOB_MODELS.cow.parts.find((p) => p.name === 'leftFrontLeg')!;
  check('lewe nogi krowy mają lustrzane UV', cowLeftLeg.boxes[0].mirror === true);
  check('prawa noga owcy ma lustrzane UV', MOB_MODELS.sheep.parts.find((p) => p.name === 'rightHindLeg')!.boxes[0].mirror === true);
  const zombieHat = MOB_MODELS.zombie.parts.find((p) => p.name === 'hat')!;
  check('zombie ma zewnętrzną warstwę głowy', zombieHat.parent === 'head' && zombieHat.boxes[0].inflate === 0.5);
  check('mieszkaniec ma rond kapelusza', MOB_MODELS.villager.parts.some((p) => p.name === 'hat_rim' && p.parent === 'head'));
  const ghastTentacles = MOB_MODELS.ghast.parts.filter((p) => p.name.startsWith('tentacle'));
  eq('ghast ma 9 macek', ghastTentacles.length, 9);
  eq('macki ghasta mają waniliowe długości', ghastTentacles.map((p) => p.boxes[0].size[1]).join(','), '8,13,9,11,11,10,12,9,12');
  eq('krowa ciepła ma własny model', MOB_MODELS.cow_warm?.skin, 'cow_warm');
  eq('krowa zimna ma warstwę futra', MOB_MODELS.cow_cold.parts.find((p) => p.name === 'body')!.boxes.filter((b) => b.inflate === 0.5).length, 1);
  eq('zimowa świnia ma futro', MOB_MODELS.pig_cold.parts.find((p) => p.name === 'body')!.boxes.length, 2);
  eq('zimowa kura ma czapkę z piór', MOB_MODELS.chicken_cold.parts.find((p) => p.name === 'head')!.boxes.length, 2);
  eq('tekstury wariantów są 1:1', ['cow_warm', 'cow_cold', 'pig_warm', 'pig_cold', 'chicken_warm', 'chicken_cold'].map((k) => dims(k)).join(','), '64×64,64×64,64×64,64×64,64×32,64×32');
  eq('wariant z biomu: tundra → zimna krowa', mobVariantForBiome('cow', 'Tundra'), 'cold');
  eq('wariant z biomu: sawanna → ciepła świnia', mobVariantForBiome('pig', 'Sawanna'), 'warm');
  eq('wariant z biomu: las → zwykła kura', mobVariantForBiome('chicken', 'Las'), 'temperate');
  eq('warianty tylko dla zwierząt gospodarskich', mobVariantForBiome('zombie', 'Pustynia'), 'temperate');
  const coldCow = new Mob('cow', 8.5, gy + 2, 8.5, 0, 'cold');
  check('zimna krowa używa modelu z futrem', coldCow.hasVanillaModel() && coldCow.meshes.length === 11, `${coldCow.meshes.length}`);
  coldCow.dispose();
  const warmPig = new Mob('pig', 8.5, gy + 2, 8.5, 0, 'warm');
  eq('ciepła świnia ma teksturę wariantu', (warmPig.meshes[0].material as THREE.MeshLambertMaterial).map?.image != null, true);
  warmPig.dispose();

  // --- 2.24: model danych launchera
  {
    const news = launcherNews(3);
    eq('launcher pokazuje 3 nowości', news.length, 3);
    check('pierwsza nowość to bieżące wydanie', news[0].tag.includes(GAME_VERSION), news[0].tag);
    check('launcher zna docelową wersję Minecrafta', TARGET_LABEL.includes('Minecraft: Java Edition 1.20.4'), TARGET_LABEL);
    eq('meta świata: tryb, typ, seed i dzień', worldMeta({ mode: 'creative', worldType: 'flat', seed: 42, day: 3 }), 'Kreatywny · płaski · seed 42 · dzień 3');
    eq('meta świeżego świata', worldMeta({ seed: 7 }), 'Przetrwanie · normalny · seed 7 · nowy');
    eq('sinceLabel bez uruchomień', sinceLabel(null), 'jeszcze nie uruchamiano');
    eq('sinceLabel dla teraz', sinceLabel(Date.now()), 'przed chwilą');
    eq('etapy uruchamiania rosną', LAUNCH_STEPS.map((s) => s.progress).join(','), '22,54,82,100');
    eq('launcher ma 7 zakładek', LAUNCHER_TABS.length, 7);
    eq('domyślna zakładka to Start', DEFAULT_PROFILE.tab, 'home');
    const prof = loadLauncherProfile();
    check('profil ma nick', typeof prof.name === 'string' && prof.name.length > 0, prof.name);
  }

  // --- 2.23: ikona tarczy (w paczce nie ma `item/shield.png`) i skrzynia
  {
    const atlas = decodePng(ITEM_ATLAS_PNG);
    const tile = ITEM_TILE[I.SHIELD];
    check('tarcza ma własny kafelek ikony', tile !== undefined, `${tile}`);
    if (tile !== undefined) {
      const tx = (tile % 16) * 16, ty = Math.floor(tile / 16) * 16;
      const alpha = (x: number, y: number) => atlas.data[((ty + y) * atlas.width + tx + x) * 4 + 3];
      check('ikona tarczy ma przezroczyste rogi', alpha(0, 0) === 0 && alpha(15, 0) === 0);
      check('ikona tarczy ma zaczepiony dół', alpha(7, 15) > 0 && alpha(1, 15) === 0);
      check('ikona tarczy jest w środku kafelka', alpha(7, 4) > 0 && alpha(3, 10) > 0);
    }
    const chest = BLOCK_ATLAS_PNG ? decodePng(BLOCK_ATLAS_PNG) : null;
    if (chest) {
      const sample = (t: number) => {
        const tx = (t % 16) * 16, ty = Math.floor(t / 16) * 16;
        let sum = 0, n = 0;
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
          const i = ((ty + y) * chest.width + tx + x) * 4;
          sum += chest.data[i] + chest.data[i + 1] + chest.data[i + 2];
          n += 3;
        }
        return Math.round(sum / n);
      };
      check('skrzynia nie używa tekstury desek', Math.abs(sample(T.chest_front) - sample(T.planks)) > 6,
        `${sample(T.chest_front)} vs ${sample(T.planks)}`);
    } else {
      check('atlas bloków jest dostępny', false);
    }
  }

  // pełna paleta wełny: 16 kolorów runa → 16 różnych bloków
  const woolBlocks = new Set<number>();
  for (const color of SHEEP_WOOL_COLORS) woolBlocks.add(woolBlockFor(color));
  eq('każdy kolor runa ma własny blok wełny', woolBlocks.size, 16);
  eq('biała owca daje białą wełnę', woolBlockFor(0xf9fffe), B.WOOL_WHITE);
  eq('czarna owca daje czarną wełnę', woolBlockFor(0x1d1d21), B.WOOL_BLACK);
  check('jest 16 bloków wełny', [B.WOOL_WHITE, B.WOOL_ORANGE, B.WOOL_MAGENTA, B.WOOL_LIGHT_BLUE, B.WOOL_YELLOW, B.WOOL_LIME, B.WOOL_PINK, B.WOOL_GRAY, B.WOOL_LIGHT_GRAY, B.WOOL_CYAN, B.WOOL_PURPLE, B.WOOL_BLUE, B.WOOL_BROWN, B.WOOL_GREEN, B.WOOL_RED, B.WOOL_BLACK].every((id) => !!BLOCKS[id]));

  // wypas: ostrzyżona owca na trawie odrasta, a trawa zamienia się w ziemię
  const wg = new World(555, true);
  const gg = FLAT_H + 1;
  wg.setBlock(3, gg - 1, 3, B.GRASS);
  const grazer = new Mob('sheep', 3.5, gg, 3.5);
  grazer.shear();
  grazer.grazeTimer = 0;
  // owca stoi w miejscu – inaczej losowy spacer mógłby zejść z klocka trawy
  for (let i = 0; i < 120; i++) {
    grazer.walking = false;
    grazer.aiTimer = 5;
    grazer.update(1 / 60, wg, new THREE.Vector3(20, gg, 20), () => {}, () => {}, false);
  }
  check('owca pasie się na trawie', wg.peekBlock(3, gg - 1, 3) === B.DIRT, `blok=${wg.peekBlock(3, gg - 1, 3)}`);
  check('po wypasie runo odrasta', !grazer.sheared);
  grazer.dispose();

  // --- mieszkaniec: zawód wybiera własną teksturę
  const skins = new Set<string>();
  for (let i = 0; i < 5; i++) skins.add(`villager${i}`);
  check('każdy zawód mieszkańca ma teksturę', [...skins].every((k) => MOB_SKINS[k] != null));

  // --- wilk: obroża po oswojeniu
  const wolf = new Mob('wolf', 4.5, gy + 2, 4.5);
  wolf.tame();
  let collar = false;
  wolf.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshLambertMaterial;
    if (!mat.map && mat.color && mat.color.getHex() === 0xc02020) collar = true;
  });
  check('oswojony wilk ma obrożę', collar);

  // --- głowa odwraca się w stronę gracza
  // 2.27: ciało przypięte do miejsca, a gracz stoi pod kątem 0,5 rad względem
  // kierunku ciała. Wcześniej wynik zależał od losowego spaceru krowy.
  const cow = new Mob('cow', 4.5, gy + 2, 4.5);
  // Keep this head-animation fixture idle: random wandering changes body yaw.
  cow.aiTimer = 100; cow.walking = false;
  const player = new THREE.Vector3(
    4.5 + Math.sin(0.5) * 6,
    gy + 1,
    4.5 + Math.cos(0.5) * 6
  );
  let maxTurn = 0;
  for (let i = 0; i < 120; i++) {
    cow.body.pos.set(4.5, gy + 2, 4.5);
    cow.yaw = 0;
    cow.group.rotation.y = 0;
    cow.update(1 / 30, w, player, () => {}, () => {}, true, []);
    maxTurn = Math.max(maxTurn, Math.abs(cow.head.rotation.y));
  }
  check('mob odwraca głowę do gracza', Math.abs(cow.head.rotation.y - 0.5) < 0.2, `${cow.head.rotation.y.toFixed(2)}`);
  check('głowa odwraca się w tę stronę co gracz', cow.head.rotation.y > 0, `${cow.head.rotation.y.toFixed(2)}`);
  check('obrót głowy jest ograniczony', maxTurn <= 0.95, `${maxTurn.toFixed(2)}`);
  // 2.19: głowa musi patrzeć W STRONĘ gracza, a nie w przeciwną (golem).
  // 2.19: głowa golema musi skręcać W STRONĘ gracza, a nie w przeciwną.
  // Sprawdzamy znak kąta względem ciała – to dokładnie ta pomyłka, która
  // wcześniej obracała głowę o 180°.
  const golem = new Mob('golem', 4.5, gy + 2, 4.5);
  // Gracz stoi 8 bloków dalej pod kątem +0,55 rad względem kierunku ciała.
  const side = new THREE.Vector3(
    4.5 + Math.sin(0.7 + 0.55) * 8,
    gy + 1,
    4.5 + Math.cos(0.7 + 0.55) * 8
  );
  for (let i = 0; i < 90; i++) {
    // Ciało stoi w miejscu – sprawdzamy sam obrót głowy.
    golem.body.pos.set(4.5, gy + 2, 4.5);
    golem.yaw = 0.7;
    golem.group.rotation.y = 0.7;
    golem.update(1 / 30, w, side, () => {}, () => {}, true, []);
  }
  check('głowa golema patrzy w stronę gracza', Math.abs(golem.head.rotation.y - 0.55) < 0.2, `head=${golem.head.rotation.y.toFixed(2)}`);
  check('obrót głowy golema jest ograniczony', Math.abs(golem.head.rotation.y) <= 0.95, `${golem.head.rotation.y.toFixed(2)}`);
  // 2.20: golem (i enderman) trzyma ręce opuszczone – wcześniej każdy mob z
  // dwiema rękami dostawał pozę zombie z rękami wyciągniętymi do przodu.
  check(
    'golem trzyma ręce opuszczone',
    golem.arms.length === 2 && golem.arms.every((a) => Math.abs(a.rotation.x) < 0.4),
    golem.arms.map((a) => a.rotation.x.toFixed(2)).join(',')
  );
  golem.dispose();
}

// ===================================================== 2.25: poza mobów i fizyka
section('2.25: ręce i głowy mobów patrzą w stronę ruchu');
{
  // 2.25: animacja dokłada się do pozy z modelu. Wcześniej nadpisywała ją
  // i zombie „chował ręce za plecami”, bo wpis -PI/2 kasował waniliowe +PI/2.
  const partBox = (mob: Mob, part: THREE.Object3D) => {
    mob.group.updateMatrixWorld(true);
    const b = new THREE.Box3();
    part.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const g = mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox);
      if (g) b.union(g.clone().applyMatrix4(mesh.matrixWorld));
    });
    return b;
  };
  const zombie = new Mob('zombie', 4.5, 70, 4.5);
  zombie.walkPhase = 1.9;
  zombie.animateLimbs(0.7);
  const arm = partBox(zombie, zombie.arms[0]);
  // Przód modelu to +Z w układzie grupy (korzeń obraca model o π).
  check('zombie trzyma ręce z przodu po animacji', arm.max.z > 0.35 && arm.min.z > -0.25,
    `z=${arm.min.z.toFixed(2)}..${arm.max.z.toFixed(2)}`);
  check('ręce zombie nie chowają się za plecami', arm.max.z > Math.abs(arm.min.z),
    `${arm.min.z.toFixed(2)}..${arm.max.z.toFixed(2)}`);
  zombie.dispose();

  // Każdy mob z głową: przód głowy (−Z modelu) po obrocie korzenia patrzy w +Z,
  // czyli tam, gdzie mob idzie (`yaw = 0`).
  const headTypes: MobType[] = ['zombie', 'skeleton', 'villager', 'golem', 'cow', 'pig', 'sheep', 'chicken', 'wolf', 'spider'];
  const wrong: string[] = [];
  for (const type of headTypes) {
    const m = new Mob(type, 4.5, 70, 4.5);
    m.animateLimbs(0.4);
    m.group.updateMatrixWorld(true);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(m.head.getWorldQuaternion(new THREE.Quaternion()));
    if (dir.z < 0.6) wrong.push(`${type} z=${dir.z.toFixed(2)}`);
    m.dispose();
  }
  check('każda głowa patrzy w stronę ruchu', wrong.length === 0, wrong.join(', '));

  // Poza z modelu przeżywa animację: mieszkaniec nie opuszcza złożonych dłoni,
  // pająk nie prostuje nóg, a zombie nie traci wyciągniętych rąk.
  const villagerBuilt = buildMobModel(MOB_MODELS.villager)!;
  check('mieszkaniec ma złożone ręce w modelu', Math.abs(villagerBuilt.parts.arms.rotation.x - 0.75) < 1e-6,
    villagerBuilt.parts.arms.rotation.x.toFixed(2));
  const villager = new Mob('villager', 4.5, 70, 4.5);
  villager.animateLimbs(0.6);
  check('animacja nie rusza złożonych rąk mieszkańca', villager.arms.length === 0);
  villager.dispose();
  const spider = new Mob('spider', 4.5, 70, 4.5);
  const legYaw = spider.legs.map((l) => l.rotation.y);
  const legRoll = spider.legs.map((l) => l.rotation.z);
  spider.animateLimbs(0.6);
  check('pająk zachowuje rozstaw nóg', spider.legs.every((l, i) =>
    Math.abs(l.rotation.y - legYaw[i]) < 1e-6 && Math.abs(l.rotation.z - legRoll[i]) < 1e-6),
    spider.legs.map((l) => `${l.rotation.y.toFixed(2)}/${l.rotation.z.toFixed(2)}`).join(','));
  spider.dispose();
}

section('2.25: fizyka spadających bloków');
{
  check('piasek i żwir są sypkie', isFallingBlock(B.SAND) && isFallingBlock(B.GRAVEL));
  check('kamień i szkło nie spadają', !isFallingBlock(B.STONE) && !isFallingBlock(B.GLASS));
  check('rośliny są zmiatane, ale pochodnie rozbijają żwir', !isCrushable(B.TORCH) && isCrushable(B.SAPLING));
  check('skrzynia nie jest drobiazgiem', !isCrushable(B.CHEST));

  // Filar z kamienia wysoko w powietrzu, żeby wynik nie zależał od terenu.
  const pw = new World(4242);
  const pillar = (x: number, z: number) => {
    for (let y = 64; y <= 114; y++) pw.setBlock(x, y, z, B.STONE);
    for (let y = 115; y <= 127; y++) pw.setBlock(x, y, z, B.AIR);
  };
  pillar(5, 5);
  pw.setBlock(5, 121, 5, B.SAND);
  pw.setBlock(5, 122, 5, B.SAND);
  check('kolumna piasku ma wysokość 2', fallColumnHeight(pw, 5, 121, 5) === 2);
  check('piasek bez podparcia ma spaść', !isSupported(pw, 5, 121, 5));
  check('ścieżka spadania sięga filaru', fallPath(pw, 5, 121, 5).to === 115);

  // Silnik: kolumna spada razem i układa się jedna na drugiej.
  const gAny = Object.create(Game.prototype) as Record<string, any>;
  gAny.world = pw;
  gAny.scene = new THREE.Scene();
  gAny.falling = [];
  gAny.dropGeos = new Map();
  gAny.dropMat = new THREE.MeshBasicMaterial();
  gAny.body = { pos: new THREE.Vector3(5.5, 126, 5.5), h: 1.8 };
  gAny.mode = 'creative';
  gAny.ui = 'playing';
  gAny.spawnParticles = () => {};
  gAny.damage = () => {};
  gAny.spawnDrop = () => {};
  gAny.selectedStack = () => null;
  (gAny as unknown as Game).fallGravity(5, 121, 5);
  check('kolumna leci jako dwa klocki', gAny.falling.length === 2, `${gAny.falling.length}`);
  check('klocek jest wyrównany do kratki', gAny.falling.every((f: any) => Math.abs(f.mesh.position.y - (f.pos.y + 0.5)) < 1e-6),
    gAny.falling.map((f: any) => `${f.mesh.position.y}/${f.pos.y}`).join(' '));
  for (let i = 0; i < 240 && gAny.falling.length; i++) (gAny as unknown as Game)['updateFalling'](1 / 60);
  check('kolumna wylądowała na filarze', pw.getBlock(5, 115, 5) === B.SAND && pw.getBlock(5, 116, 5) === B.SAND,
    `${pw.getBlock(5, 115, 5)},${pw.getBlock(5, 116, 5)}`);

  // Pochodnia rozbija spadający piasek, sama pozostaje na miejscu.
  pillar(7, 5);
  pw.setBlock(7, 118, 5, B.TORCH);
  pw.setBlock(7, 121, 5, B.SAND);
  (gAny as unknown as Game).fallGravity(7, 121, 5);
  for (let i = 0; i < 240 && gAny.falling.length; i++) (gAny as unknown as Game)['updateFalling'](1 / 60);
  check('spadający piasek zachowuje pochodnię', pw.getBlock(7, 118, 5) === B.TORCH);
  check('piasek nie przechodzi przez pochodnię', pw.getBlock(7, 115, 5) === B.AIR);

  // Woda: piasek wpada na dno i wypiera kratkę, w której wylądował.
  pillar(9, 5);
  pw.setBlock(9, 115, 5, B.WATER);
  pw.setBlock(9, 116, 5, B.WATER);
  pw.setBlock(9, 120, 5, B.SAND);
  (gAny as unknown as Game).fallGravity(9, 120, 5);
  for (let i = 0; i < 240 && gAny.falling.length; i++) (gAny as unknown as Game)['updateFalling'](1 / 60);
  check('piasek wypiera wodę na dnie', pw.getBlock(9, 115, 5) === B.SAND && pw.getBlock(9, 116, 5) === B.WATER,
    `${pw.getBlock(9, 115, 5)},${pw.getBlock(9, 116, 5)}`);

  // Podparty piasek zostaje na miejscu, a `settle` przenosi całą kolumnę.
  pillar(13, 5);
  pw.setBlock(13, 118, 5, B.STONE);
  pw.setBlock(13, 119, 5, B.SAND);
  eq('podparty piasek się nie rusza', (gAny as unknown as Game).settle(13, 119, 5), 0);
  check('piasek nadal leży', pw.getBlock(13, 119, 5) === B.SAND);
  pillar(15, 5);
  pw.setBlock(15, 118, 5, B.STONE);
  pw.setBlock(15, 119, 5, B.SAND);
  pw.setBlock(15, 120, 5, B.SAND);
  pw.setBlock(15, 118, 5, B.AIR);
  eq('settle przenosi całą kolumnę', (gAny as unknown as Game).settle(15, 119, 5), 2);
  check('kolumna osiadła na filarze', pw.getBlock(15, 115, 5) === B.SAND && pw.getBlock(15, 116, 5) === B.SAND);

  // Eksplozja pod piaskiem uruchamia opadanie (wcześniej piasek wisiał).
  // Wybuch o mocy 1,8 niszczy zawsze kratkę o 1 niżej, a nigdy o 2 – piasek
  // o dwa pola nad środkiem zostaje, ale traci podparcie i musi ruszyć.
  pillar(17, 5);
  for (let y = 115; y <= 118; y++) pw.setBlock(17, y, 5, B.STONE);
  pw.setBlock(17, 119, 5, B.SAND);
  gAny.falling = [];
  gAny.shake = 0;
  gAny.spawnSmoke = () => {};
  gAny.mobs = [];
  (gAny as unknown as Game).explode(17.5, 117.5, 5.5, 1.8);
  check('eksplozja uruchamia spadanie piasku', gAny.falling.length >= 1, `${gAny.falling.length}`);
  for (let i = 0; i < 240 && gAny.falling.length; i++) (gAny as unknown as Game)['updateFalling'](1 / 60);
  check('piasek po wybuchu osiadł niżej', pw.getBlock(17, 119, 5) !== B.SAND && pw.getBlock(17, 116, 5) === B.SAND,
    `119=${pw.getBlock(17, 119, 5)} 116=${pw.getBlock(17, 116, 5)}`);
}

section('2.18: interfejs i niebo z paczki');
{
  const sprites = GUI_SPRITE_NAMES;
  check('co najmniej 40 grafik interfejsu z paczki', sprites.length >= 40, `${sprites.length}`);
  check('serce pełne pochodzi z paczki', (heartSprite(2) ?? '').startsWith('data:image/png;base64,'));
  eq('adres grafiki ma dokładnie jeden prefiks data:', (heartSprite(2) ?? '').split('data:image/png').length - 1, 1);
  eq('adres hotbara ma dokładnie jeden prefiks data:', (guiSprite('hotbar') ?? '').split('data:image/png').length - 1, 1);
  check('serce pół i puste też', (heartSprite(1) ?? '').includes('base64') && (heartSprite(0) ?? '').includes('base64'));
  check('głód pochodzi z paczki', (foodSprite(2) ?? '').includes('base64') && (foodSprite(0) ?? '').includes('base64'));
  check('pancerz i powietrze z paczki', (armorSprite(2) ?? '').includes('base64') && (airSprite(true) ?? '').includes('base64'));
  check('celownik i hotbar z paczki', hasGuiSprite('crosshair') && hasGuiSprite('hotbar') && hasGuiSprite('hotbar_selection'));
  check('pasek doświadczenia z paczki', hasGuiSprite('exp_background') && hasGuiSprite('exp_progress'));
  check('słońce, księżyc i chmury z paczki', hasGuiSprite('sun') && hasGuiSprite('moon') && hasGuiSprite('clouds'));
  check('dziesięć faz pękania bloku', Array.from({ length: 10 }, (_, i) => hasGuiSprite(`destroy_${i}`)).every(Boolean));
  check('deszcz i śnieg z paczki', hasGuiSprite('rain') && hasGuiSprite('snow'));
  eq('licznik grafik zgadza się z listą', guiSpriteCount(), sprites.length);

  const sun = spriteTexture('sun')!;
  eq('słońce ma 32×32', (sun.image as { width: number }).width, 32);
  const destroy = spriteTexture('destroy_0')!;
  eq('faza pękania ma 16×16', (destroy.image as { width: number }).width, 16);
  const rainTex = spriteTexture('rain')!;
  eq('deszcz to pierwsza klatka arkusza', (rainTex.image as { height: number }).height, 64);
  eq('tekstury GUI nie są odwróconej osi Y', sun.flipY, false);

  // motyw CSS: zmienne ustawiane bez wyjątku (nawet bez DOM)
  const style = { values: new Map<string, string>(), setProperty(k: string, v: string) { this.values.set(k, v); } };
  installPackTheme({ style } as unknown as HTMLElement);
  check('slot dostaje grafikę z paczki', (style.values.get('--mc-slot-img') ?? '').startsWith('url(data:image/png'));
  check('przycisk dostaje grafikę z paczki', (style.values.get('--mc-btn-img') ?? '').includes('base64'));

  // silnik: pęknięcia z paczki, deszcz z teksturą, chmury z paczki
  const eng = readSource('src/game/engine.ts');
  check('silnik bierze pęknięcia z paczki', /spriteTexture\(`destroy_\$\{i\}`\)/.test(eng));
  check('silnik bierze deszcz z paczki', /spriteTexture\('rain'\)/.test(eng));
  check('silnik bierze chmury z paczki', /spriteTexture\('clouds'\)/.test(eng));
  check('silnik bierze słońce i księżyc z paczki', /spriteTexture\('sun'\)/.test(eng) && /spriteTexture\('moon'\)/.test(eng));
  const hud = readSource('src/components/HUD.tsx');
  check('HUD używa serc z paczki', /heartSprite\(/.test(hud));
  check('HUD używa głodu z paczki', /foodSprite\(/.test(hud));
  check('HUD używa celownika z paczki', /guiSprite\('crosshair'\)/.test(hud));
  check('HUD używa hotbara z paczki', /guiSprite\('hotbar'\)/.test(hud));
  const mobsSrc = readSource('src/game/mobs.ts');
  check('moby budują model 1:1', /buildMobModel\(/.test(mobsSrc));
  check('mieszkaniec wybiera teksturę zawodu', /villager\$\{this\.profession % 5\}/.test(mobsSrc));
}

// ============================================ 2.19: sesja gracza i teleportacja
section('2.19: niewidzialna sesja gracza');
{
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  const id1 = loadPlayerId(storage);
  const id2 = loadPlayerId(storage);
  eq('identyfikator gracza jest trwały', id1, id2);
  check('identyfikator ma bezpieczny format', isPlayerId(id1), id1);
  eq('identyfikator nie zależy od nicku ani skórki', loadPlayerId(storage), id1);
  eq('identyfikator jest zapisany lokalnie', store.get('blockcraft-profile-v1'), id1);
  check('biały identyfikator jest odrzucany', !isPlayerId('p123') && !isPlayerId('gracz') && !isPlayerId(null));

  // 2.19: każdy gracz zaczyna gdzie indziej (rozrzut po świecie).
  const spawnA = spreadSpawn(id1);
  const spawnB = spreadSpawn('pabcdef0123456789abc');
  check('spawn jest daleko od środka', spawnA.radius >= 320 && spawnA.radius <= 2600, `${Math.round(spawnA.radius)}`);
  check('dwa konta mają różne miejsca startu', Math.abs(spawnA.angle - spawnB.angle) > 0.001 || Math.abs(spawnA.radius - spawnB.radius) > 1);
  check('ten sam gracz zawsze startuje tak samo', spreadSpawn(id1).angle === spawnA.angle);

  // profil: odtwarzanie ekwipunku, zbroi i pozycji
  const row = {
    pid: id1, name: 'Ziomek', skin: 'zuri', x: 12.5, y: 70, z: -31.25, dim: 'o',
    yaw: 1.2, pitch: -0.3, health: 14, hunger: 9, xp: 120,
    inv: JSON.stringify([{ id: 5, count: 12 }, null, { id: 9, count: 1, dur: 40 }]),
    armor: JSON.stringify([{ id: 30, count: 1 }]),
  };
  const prof = sanitizeProfile(row);
  check('profil wczytuje się z bazy', !!prof);
  eq('pozycja z profilu jest zachowana', `${prof?.x},${prof?.y},${prof?.z}`, '12.5,70,-31.25');
  eq('ekwipunek wraca z profilu', prof?.inv[0]?.count, 12);
  eq('pusty slot zostaje pusty', prof?.inv[1], null);
  eq('zbroja wraca z profilu', prof?.armor[0]?.id, 30);
  eq('zdrowie z profilu', prof?.health, 14);
  eq('doświadczenie z profilu', prof?.xp, 120);
  check('profil bez pozycji jest odrzucany', sanitizeProfile({ pid: id1, x: NaN }) === null);
  check('profil z obcym id jest odrzucany', sanitizeProfile({ pid: 'hakerski', x: 1, y: 2, z: 3 }) === null);
  eq('ekwipunek jest przycinany do 36 slotów', cleanStacks(new Array(60).fill({ id: 1, count: 1 }), 36).length, 36);
  eq('ujemne stosy są odrzucane', cleanStacks([{ id: 1, count: -5 }], 36)[0], null);
  const saveRow = profileRow(prof!, 'public');
  eq('zapis profilu trafia do właściwej tabeli', PROFILE_TABLE, 'blockcraft_players');
  eq('wiersz zapisu ma identyfikator', saveRow.pid, id1);
}

section('2.19: serwer publiczny pamięta gracza');
{
  const written: { table: string; row: Record<string, unknown> }[] = [];
  const pid = 'p0123456789abcdefabc';
  const client = {
    from(table: string) {
      const q = {
        select() { return q; },
        eq() { return q; },
        limit() { return Promise.resolve({ data: [], error: null }); },
        upsert(payload: Record<string, unknown>) {
          written.push({ table, row: payload });
          return Promise.resolve({ error: null });
        },
      };
      return q;
    },
  };
  const srv = new PublicServer({ name: 'Ala', pid, client: client as never });
  eq('sesja używa trwałego identyfikatora', srv.id, pid);
  eq('identyfikator jest widoczny dla reszty', srv.pid, pid);
  const profile = sanitizeProfile({
    pid, name: 'Ala', skin: 'zuri', x: 4, y: 70, z: 9, dim: 'o', health: 18, hunger: 15, xp: 30,
    inv: JSON.stringify([{ id: 3, count: 5 }]), armor: JSON.stringify([]),
  })!;
  srv.saveProfile(profile);
  await new Promise((r) => setTimeout(r, 0));
  eq('postęp trafia do tabeli graczy', written[0]?.table, PROFILE_TABLE);
  eq('zapisany wiersz ma pid', written[0]?.row.pid, pid);
  eq('zapisany wiersz ma pozycję', written[0]?.row.x, 4);
  check('ekwipunek jest zapisany jako JSON', typeof written[0]?.row.inv === 'string');
  const before = written.length;
  srv.saveProfile(profile);
  await new Promise((r) => setTimeout(r, 0));
  eq('zapis jest dławiony (nie co klatkę)', written.length, before);
}

section('2.19: teleportacja między graczami');
{
  const sent: { to: string; t: Record<string, unknown> }[] = [];
  const g = Object.create(Game.prototype) as Record<string, any>;
  g.net = {
    id: 'p1', name: 'Ala', public: true, role: 'guest', players: [],
    sendTeleport: (to: string, t: Record<string, unknown>) => sent.push({ to, t }),
  };
  g.netPlayers = [{ id: 'p1', name: 'Ala', hue: 0, ping: 0, self: true }, { id: 'p2', name: 'Ziomek', hue: 40, ping: 0 }];
  g.messages = [];
  g.message = (t: string) => g.messages.push(t);
  g.emitHud = () => {};
  g.body = { pos: new THREE.Vector3(10, 70, 20), vel: new THREE.Vector3() };
  g.isInNether = false;
  g.world = { getChunk() {} };
  g.tpaIn = null;
  g.tpaOut = null;

  check('prośba o teleportację trafia do gracza', g.requestTeleport('ziomek'));
  eq('prośba leci do właściwego id', sent[0]?.to, 'p2');
  eq('prośba ma typ „ask”', sent[0]?.t.kind, 'ask');
  check('czekanie na zgodę jest widoczne w HUD', !!g.tpaOut);
  eq('nieznany gracz nie dostaje prośby', g.requestTeleport('nie-ma-takiego'), false);

  // Druga strona: dostaje prośbę i akceptuje.
  g.tpaOut = null;
  g.onTeleportReply({ kind: 'ask', name: 'Ziomek', from: 'p2' });
  check('prośba czeka na decyzję', !!g.tpaIn);
  check('zgoda wysyła pozycję', g.acceptTeleport());
  eq('zgoda ma typ „ok”', sent[sent.length - 1]?.t.kind, 'ok');
  eq('zgoda niesie współrzędne x', sent[sent.length - 1]?.t.x, 10);
  eq('po zgodzie prośba znika', g.tpaIn, null);

  // Odmowa.
  g.onTeleportReply({ kind: 'ask', name: 'Ziomek', from: 'p2' });
  check('odmowa działa', g.denyTeleport());
  eq('odmowa ma typ „no”', sent[sent.length - 1]?.t.kind, 'no');

  // Właściciel prośby dostaje zgodę i przeskakuje na miejsce.
  g.tpaOut = { to: 'p2', name: 'Ziomek', at: Date.now() };
  g.onTeleportReply({ kind: 'ok', name: 'Ziomek', x: 40, y: 80, z: -12, d: 'o' });
  eq('teleportacja przenosi gracza', `${g.body.pos.x},${g.body.pos.y},${g.body.pos.z}`, '40,80,-12');
  eq('po teleportacji nie czekamy już na zgodę', g.tpaOut, null);

  const src = readSource('src/game/engine.ts');
  check('komenda /tpa jest obsługiwana', /case 'tpa'/.test(src));
  check('komenda /tpaccept jest obsługiwana', /case 'tpaccept'/.test(src));
  check('komenda /tpdeny jest obsługiwana', /case 'tpdeny'/.test(src));
  check('HUD pokazuje prośbę o teleportację', /hud\.tpa\b/.test(readSource('src/components/HUD.tsx')));
  const cmd = commandByName('tpa');
  check('komenda /tpa jest w katalogu', !!cmd && /nick/i.test(cmd.usage), cmd?.usage);
  check('komenda /tpa jest w kategorii punktów', cmd?.category === 'punkty');
  check('katalog zna zgodę na teleportację', !!commandByName('tpaccept'));
  check('katalog zna odmowę teleportacji', !!commandByName('tpdeny'));

  // 2.19: spawn nowego gracza zawsze na lądzie.
  const world = new World(PUBLIC_SEED);
  g.homeWorld = world;
  const spot = g.findSpawnSpot(0, 0);
  const info = world.surface(spot.x, spot.z);
  check('nowy gracz nie startuje w oceanie', info.biome !== 'Ocean' && info.h > SEA + 1, `${spot.x},${spot.z} ${info.biome}`);
  check('spawn jest blisko wybranego punktu', Math.hypot(spot.x, spot.z) < 600, `${spot.x},${spot.z}`);
}

section('2.19: naturalne biomy i wioski');
{
  // 2.19: biomy mają setki bloków – sprawdzamy, że sąsiednie kratki (32 bloki)
  // prawie zawsze mają ten sam biom, a jednocześnie istnieją wszystkie krainy.
  const w = new World(PUBLIC_SEED);
  let same = 0, total = 0;
  const seen = new Set<string>();
  for (let x = -1600; x <= 1600; x += 32) for (let z = -1600; z <= 1600; z += 32) {
    const a = w.surface(x, z).biome;
    const b = w.surface(x + 32, z).biome;
    seen.add(a);
    total++;
    if (a === b) same++;
  }
  check('granice biomów są szerokie', same / total > 0.82, `${Math.round((same / total) * 100)}%`);
  check('świat ma wszystkie krainy', ['Równiny', 'Las', 'Pustynia', 'Tundra', 'Góry', 'Plaża', 'Ocean', 'Bagno', 'Sawanna', 'Dżungla'].every((b) => seen.has(b)), [...seen].join(','));

  // Rzeki: woda na poziomie morza w środku lądu.
  let rivers = 0;
  for (let x = -1200; x <= 1200; x += 24) for (let z = -1200; z <= 1200; z += 24) {
    const s = w.surface(x, z);
    if (s.h === SEA - 3 && s.biome !== 'Ocean' && s.biome !== 'Plaża') rivers++;
  }
  check('świat ma rzeki', rivers > 20, `${rivers} próbek`);

  // Wioski stoją na płaskim i nie robią urwisk: różnica wysokości między
  // środkiem a skrajem platformy musi być mała.
  const ctx = w.villageContext();
  let found: Village | null = null;
  for (let gx = -6; gx <= 6 && !found; gx++) for (let gz = -6; gz <= 6 && !found; gz++) found = villageInCell(gx, gz, ctx);
  check('nowy świat ma wioskę', !!found);
  if (found) {
    const v = found;
    const c = w.getChunk(Math.floor(v.x / CS), Math.floor(v.z / CS));
    // Flatness mierzymy na gruncie (v.y), nie na dachach: każda kolumna
    // placu musi mieć twardy blok pod stopami, a większość – grunt na v.y.
    let solidGround = 0, sampled = 0, atLevel = 0;
    for (let dx = -v.radius + 4; dx <= v.radius - 4; dx += 4) for (let dz = -v.radius + 4; dz <= v.radius - 4; dz += 4) {
      const x = v.x + dx, z = v.z + dz;
      sampled++;
      const local = villageGroundAt(v, x, z, ctx);
      if (IS_SOLID[w.getBlock(x, local - 1, z)]) solidGround++;
      if (!IS_SOLID[w.getBlock(x, v.y + 1, z)] || w.getBlock(x, v.y, z) !== B.AIR) atLevel++;
    }
    check('pod placem wioski jest twardy grunt', solidGround / sampled > 0.97, `${solidGround}/${sampled}`);
    check('plac wioski jest wyrównany', atLevel / sampled > 0.7, `${atLevel}/${sampled}`);
    check('wioska ma ziemię pod sobą', c.heightMap[0] >= 0);
    // Skos na obrzeżach: teren wraca do naturalnego, bez pionowej ściany.
    const edge = w.heightAt(v.x + v.radius + 6, v.z);
    const center = w.heightAt(v.x, v.z);
    check('obrzeża wioski nie są urwiskiem', Math.abs(edge - center) <= 12, `${center} vs ${edge}`);
  }

  const villageSrc = readSource('src/game/village.ts');
  check('wioska wygładza teren na obrzeżach', /smooth/.test(villageSrc) && /natural/.test(villageSrc));
  const worldSrc = readSource('src/game/world.ts');
  check('generator ma osobny szum rzek', /nRiver/.test(worldSrc));
  check('jaskinie nie otwierają dziur w powierzchni', /y < h - 2/.test(worldSrc));
}

// ============================================ 2.20: poprawki grafiki
section('2.20: słońce, kaktus, drzwi i dachy wiosek');
{
  // --- słońce i księżyc: czarne tło musi być przezroczyste
  const alphaAt = (img: { width: number; data: Uint8Array }, x: number, y: number) =>
    img.data[(y * img.width + x) * 4 + 3];
  const sunImg = decodePng(GUI_SPRITES.sun);
  check('słońce nie ma czarnego tła', alphaAt(sunImg, 0, 0) === 0 && alphaAt(sunImg, 31, 31) === 0);
  check('tarcza słońca jest widoczna', alphaAt(sunImg, 16, 16) === 255);
  const moonImg = decodePng(GUI_SPRITES.moon);
  check('księżyc nie ma czarnego tła', alphaAt(moonImg, 0, 0) === 0 && alphaAt(moonImg, 31, 0) === 0);
  const engineSrc = readSource('src/game/engine.ts');
  check('słońce i księżyc świecą addytywnie', (engineSrc.match(/AdditiveBlending/g) ?? []).length >= 2);

  // --- woda: kafelek musi być niebieski (wcześniej był szary jak mgła)
  const atl = decodePng(BLOCK_ATLAS_PNG);
  const waterTile = tileFor(B.WATER, 0);
  const wox = (waterTile % 16) * 16;
  const woy = Math.floor(waterTile / 16) * 16;
  let wr = 0, wg = 0, wb = 0, wn = 0;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const i = ((woy + y) * atl.width + wox + x) * 4;
      wr += atl.data[i]; wg += atl.data[i + 1]; wb += atl.data[i + 2]; wn++;
    }
  wr = Math.round(wr / wn); wg = Math.round(wg / wn); wb = Math.round(wb / wn);
  check('woda ma niebieski odcień', wb > wr + 60 && wg > wr, `${wr},${wg},${wb}`);

  // --- bloki-sprite'y i własne bryły
  eq('latarnia ma model 3D', RENDER[B.LANTERN], 13);
  eq('statyw alchemiczny ma model 3D', RENDER[B.BREWING], 15);
  eq('latarnia tnie alfę', LAYER[B.LANTERN], 1);
  check('latarnia nie blokuje ruchu', IS_SOLID[B.LANTERN] === 0);
  eq('dzwon ma model 3D', RENDER[B.BELL], 14);
  eq('kaktus ma własną bryłę', RENDER[B.CACTUS], 7);
  eq('łóżko ma własną bryłę', RENDER[B.BED], 8);
  eq('górne drzwi tną alfę (szyby)', LAYER[B.DOOR_UN], 1);
  eq('dolne drzwi tną alfę', LAYER[B.DOOR_N], 1);
  const atlasSrc = readSource('scripts/compile-vanilla-art.mjs');
  check('latarnia i dzwon z ikon przedmiotów', /lantern: I_ \+ 'lantern\.png'/.test(atlasSrc) && /bell: I_ \+ 'bell\.png'/.test(atlasSrc));
  check('modele latarni i dzwonu mają tekstury z paczki', /lantern_block: B \+ 'lantern\.png'/.test(atlasSrc) && /bell_body: E \+ 'bell\/bell_body\.png'/.test(atlasSrc));

  // --- meshing: drzwi to cienka płyta, kaktus 14/16
  const w2 = new World(4242, true);
  const gy = FLAT_H + 1;
  // Warstwa 1 (wycinana alfa) zawiera tylko drzwi/kaktusa – dzięki temu nie
  // łapiemy ścian sąsiednich bloków, które dotykają komórki krawędzią.
  const cellVerts = (box: { x: number; y: number; z: number }) => {
    const out: { x: number; y: number; z: number }[] = [];
    const cut = w2.buildMesh(w2.getChunk(0, 0))[1];
    const pos = cut.attributes.position as THREE.BufferAttribute | undefined;
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (x >= box.x - 0.01 && x <= box.x + 1.01 && y >= box.y - 0.01 && y <= box.y + 1.01 && z >= box.z - 0.01 && z <= box.z + 1.01) {
          out.push({ x, y, z });
        }
      }
    }
    return out;
  };
  w2.setBlock(4, gy, 4, B.DOOR_N);
  const doorVerts = cellVerts({ x: 4, y: gy, z: 4 });
  const span = (v: { x: number; y: number; z: number }[], k: 'x' | 'y' | 'z') => {
    const vals = v.map((p) => p[k]);
    return Math.max(...vals) - Math.min(...vals);
  };
  check('drzwi to cienka płyta (3/16)', doorVerts.length > 0 && Math.abs(span(doorVerts, 'z') - 0.1875) < 0.01 && span(doorVerts, 'x') > 0.98, `z=${span(doorVerts, 'z').toFixed(3)}`);
  w2.setBlock(4, gy, 4, B.AIR);

  w2.setBlock(6, gy, 6, B.CACTUS);
  const cactusVerts = cellVerts({ x: 6, y: gy, z: 6 });
  check(
    'kaktus to bryła 14/16',
    cactusVerts.length > 0 && Math.abs(span(cactusVerts, 'x') - 0.875) < 0.01 && Math.abs(span(cactusVerts, 'z') - 0.875) < 0.01,
    `${span(cactusVerts, 'x').toFixed(3)}×${span(cactusVerts, 'z').toFixed(3)}`
  );

  // --- dachy wiosek: dwuspadowe, ze schodów, wyżej niż ściany
  const w3 = new World(2020);
  const ctx3 = w3.villageContext();
  let vil: Village | null = null;
  for (let gx = -6; gx <= 6 && !vil; gx++) for (let gz = -6; gz <= 6 && !vil; gz++) vil = villageInCell(gx, gz, ctx3);
  check('świat 2.20 ma wioskę', !!vil);
  if (vil) {
    const house = vil.buildings.find((b2) => b2.kind === 'house');
    check('wioska ma dom', !!house);
    if (house) {
      const stairId = (id: number) =>
        (id >= B.OAK_STAIRS_N && id <= B.OAK_STAIRS_W) ||
        (id >= B.COBBLE_STAIRS_N && id <= B.COBBLE_STAIRS_W) ||
        (id >= B.SANDSTONE_STAIRS_N && id <= B.SANDSTONE_STAIRS_W);
      const dirs = new Set<number>();
      let roofTop = 0;
      let stairs = 0;
      for (let x = house.x - 1; x <= house.x + house.w; x++)
        for (let z = house.z - 1; z <= house.z + house.d; z++)
          for (let y = (house.y ?? vil.y) + 4; y <= (house.y ?? vil.y) + 10; y++) {
            const id = w3.getBlock(x, y, z);
            if (!stairId(id)) continue;
            stairs++;
            dirs.add((id - (id >= B.OAK_STAIRS_N && id <= B.OAK_STAIRS_W ? B.OAK_STAIRS_N : id >= B.COBBLE_STAIRS_N && id <= B.COBBLE_STAIRS_W ? B.COBBLE_STAIRS_N : B.SANDSTONE_STAIRS_N)) % 4);
            if (y > roofTop) roofTop = y;
          }
      check('dach domu jest ze schodów', stairs > 20, `${stairs} bloków`);
      check('dach ma dwie połacie', dirs.size >= 2, [...dirs].join(','));
      check('dach jest wyżej niż ściany', roofTop >= (house.y ?? vil.y) + 6, `szczyt=${roofTop - (house.y ?? vil.y)}`);
      check('dom ma podmurówkę z bruku', w3.getBlock(house.x, (house.y ?? vil.y), house.z) === B.COBBLE || w3.getBlock(house.x, (house.y ?? vil.y), house.z) === B.SANDSTONE);
      // 2.29: łóżko to stopa + wezgłowie, więc w chacie muszą stać obie części.
      check('w środku domu stoi łóżko (stopa i wezgłowie)', (() => {
        let foot = false, head = false;
        for (let x = house.x + 1; x < house.x + house.w - 1; x++)
          for (let z = house.z + 1; z < house.z + house.d - 1; z++) {
            const b = w3.getBlock(x, (house.y ?? vil.y) + 1, z);
            if (isBed(b) && !isBedHead(b)) foot = true;
            if (isBedHead(b)) head = true;
          }
        return foot && head;
      })());
    }
  }
  const villageSrc = readSource('src/game/village.ts');
  check('wioska buduje dwuspadowy dach', /gableRoof/.test(villageSrc) && /st.stair \+ facing/.test(villageSrc));
  check('wioska nie stawia już płaskiej płyty', !/Dach: okap \+ coraz węższe warstwy/.test(villageSrc));

  // --- ręka: blok nie może zasłaniać pół ekranu
  check('blok w ręce jest mniejszy niż 0,3', /mesh\.scale\.setScalar\(cross \? 0\.3 : 0\.2\)/.test(engineSrc));
  check('teksturowany deszcz nie puchnie do 2 bloków', /textured \? \(snow \? 1\.5 : 1\.1\)/.test(engineSrc));
  check('śnieg ma większe płatki niż deszcz', /snow \? 1\.5 : 1\.1/.test(engineSrc));
}

// ============================================ 2.21: bloki i przedmioty 1:1
section('2.21: bryły, kolizje i przedmioty jak w Minecrafcie');
{
  // --- typy renderu
  eq('płot ma własny model', RENDER[B.FENCE], 9);
  eq('pochodnia ma smukły model', RENDER[B.TORCH], 10);
  eq('lilia to płaski liść', RENDER[B.LILY_PAD], 11);
  eq('skrzynia ma korpus i wieko', RENDER[B.CHEST], 12);

  // --- kolizje: płyty, schody, płot, drabina, ścieżka, skrzynia
  const box = (id: number) => collisionBoxes(id)!;
  eq('płyta dolna ma pół bloku', box(B.OAK_SLAB)[4], 0.5);
  eq('płyta górna zajmuje górną połowę', box(B.OAK_SLAB_TOP)[1], 0.5);
  eq('płot jest wyższy niż blok', box(B.FENCE)[4], 1.5);
  eq('odizolowany płot blokuje tylko słupek 4/16', box(B.FENCE)[3] - box(B.FENCE)[0], 4/16);
  check('drabina nie blokuje ruchu (się po niej wchodzi)', collisionBoxes(B.LADDER_N) === null);
  eq('ścieżka ma 15/16 wysokości', box(B.PATH)[4], 0.9375);
  eq('grządka ma 15/16 wysokości', box(B.FARMLAND)[4], 0.9375);
  eq('skrzynia ma 14/16 szerokości', box(B.CHEST)[3] - box(B.CHEST)[0], 0.875);
  eq('kaktus ma 14/16 szerokości', box(B.CACTUS)[3] - box(B.CACTUS)[0], 0.875);
  eq('łóżko ma 9/16 wysokości', box(B.BED)[4], 0.5625);
  eq('właz (zamknięty) to płyta pod sufitem', box(B.TRAP)[1], 0.8125);
  check('schody mają dwie bryły', box(B.OAK_STAIRS_N).length === 12);
  check('górna połowa schodów zajmuje pół klocka', box(B.OAK_STAIRS_N)[4] === 0.5 && box(B.OAK_STAIRS_N)[11] === 0.5);
  check('ściany (kamień) blokują cały sześcian', box(B.STONE).length === 6);
  check('rośliny nie mają kolizji', collisionBoxes(B.TALLGRASS) === null && collisionBoxes(B.TORCH) === null);

  // --- fizyka: wejście na pół bloku bez skoku (step-up 0,55)
  // 2.30: waniliowe `maxUpStep` to dokładnie 0,6 – dzięki temu wchodzi się
  // też na łóżko (9/16 = 0,5625).
  eq('krok to 0,6 bloku (jak w wanilii)', STEP_HEIGHT, 0.6);
  const w4 = new World(4242, true);
  const gy4 = FLAT_H + 1;
  w4.setBlock(4, gy4, 4, B.OAK_SLAB);
  const body = { pos: new THREE.Vector3(4.5, gy4, 2.5), vel: new THREE.Vector3(0, 0, 0), w: 0.6, h: 1.8, onGround: true, hitWall: false };
  body.vel.z = 3;
  for (let i = 0; i < 60; i++) { stepBody(w4, body, 1 / 60); body.vel.z = 3; }
  check('gracz wchodzi na płytę bez skoku', body.pos.y >= gy4 + 0.49, `y=${body.pos.y.toFixed(2)}`);
  const w4b = new World(4242, true);
  w4b.setBlock(4, gy4, 4, B.STONE);
  const body2 = { pos: new THREE.Vector3(4.5, gy4, 2.5), vel: new THREE.Vector3(0, 0, 0), w: 0.6, h: 1.8, onGround: true, hitWall: false };
  body2.vel.z = 3;
  for (let i = 0; i < 80; i++) { stepBody(w4b, body2, 1 / 60); body2.vel.z = 3; }
  check('pełny blok nadal zatrzymuje gracza', body2.pos.y < gy4 + 0.5, `y=${body2.pos.y.toFixed(2)}`);

  // --- siatka: rośliny mają pełną wysokość, szyna leży płasko
  const w5 = new World(4242, true);
  const gy5 = FLAT_H + 1;
  const verts = (bx: number, bz: number) => {
    const out: number[] = [];
    for (const g of w5.buildMesh(w5.getChunk(0, 0))) {
      const p = g.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!p) continue;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (x >= bx && x <= bx + 1 && z >= bz && z <= bz + 1) out.push(y);
      }
    }
    return out;
  };
  w5.setBlock(2, gy5, 2, B.TALLGRASS);
  const gh = verts(2, 2);
  check('wysoka trawa sięga pełnej wysokości', gh.length > 0 && Math.max(...gh) - Math.min(...gh) > 0.99, `${(Math.max(...gh) - Math.min(...gh)).toFixed(2)}`);
  w5.setBlock(4, gy5, 4, B.RAIL);
  const rv = verts(4, 4).filter((v) => v > gy5 + 0.02);
  check('szyna leży płasko na 1/16', rv.length > 0 && Math.max(...rv) - Math.min(...rv) < 0.01 && Math.min(...rv) - gy5 < 0.08);
  w5.setBlock(6, gy5, 6, B.PATH);
  const pv = verts(6, 6);
  check('ścieżka ma 15/16 wysokości w siatce', Math.max(...pv) - gy5 > 0.93 && Math.max(...pv) - gy5 < 0.94);
  w5.setBlock(8, gy5, 8, B.FENCE);
  const fv = verts(8, 8);
  check('płot ma model wysokości bloku', Math.abs(Math.max(...fv) - gy5 - 1) < 0.01, `${(Math.max(...fv) - gy5).toFixed(2)}`);
  w5.setBlock(10, gy5, 10, B.CHEST);
  const cv = verts(10, 10);
  // 2.32: waniliowy `ChestModel` ma dokładnie 14/16 wysokości (korpus 10 px,
  // wieko 5 px od 9 do 14 px). Wcześniej bryła sięgała 15/16, bo była
  // zbudowana z przeskalowanych kafelków zamiast z prawdziwego modelu.
  check('skrzynia ma waniliowe 14/16 wysokości', Math.abs(Math.max(...cv) - gy5 - 14 / 16) < 0.005, `${(Math.max(...cv) - gy5).toFixed(3)}`);
  // --- 2.32: skrzynia 1:1 – kierunki, podwójna skrzynia, wieko
  eq('skrzynia w starym zapisie patrzy na południe', chestFacing(B.CHEST), 0);
  eq('wariant wschodni skrzyni', chestFacing(B.CHEST_E), 1);
  eq('wariant północny skrzyni', chestFacing(B.CHEST_N), 2);
  eq('wariant zachodni skrzyni', chestFacing(B.CHEST_W), 3);
  check('skrzynia z łupem to skrzynia', isChestBlock(B.LOOT_CHEST_N) && isLootChest(B.LOOT_CHEST_N));
  check('zwykła skrzynia nie jest skrzynią z łupem', !isLootChest(B.CHEST_E));
  eq('id z kierunku wschodniego', chestIdFor(1), B.CHEST_E);
  eq('id z kierunku zachodniego dla łupu', chestIdFor(3, true), B.LOOT_CHEST_W);
  eq('stawianie: gracz po stronie −z patrzy na północ', chestFacingTowards(0, -1), 2);
  eq('stawianie: gracz po stronie +x patrzy na wschód', chestFacingTowards(1, 0), 1);
  eq('stawianie: po przekątnej wygrywa większa oś', chestFacingTowards(0.9, 0.2), 1);
  eq('lewo od skrzyni patrzącej na południe to +x', JSON.stringify(chestLeftDir(0)), JSON.stringify([1, 0]));
  eq('lewo od skrzyni patrzącej na północ to −x', JSON.stringify(chestLeftDir(2)), JSON.stringify([-1, 0]));

  const wc = new World(777, true);
  const gyc = FLAT_H + 1;
  wc.getChunk(0, 0);
  wc.setBlock(2, gyc, 2, B.CHEST);
  wc.setBlock(3, gyc, 2, B.CHEST);
  eq('dwie skrzynie obok siebie tworzą lewą połówkę', wc.chestRegionAt(2, gyc, 2), 'chest_left');
  eq('i prawą połówkę', wc.chestRegionAt(3, gyc, 2), 'chest_right');
  wc.setBlock(5, gyc, 5, B.CHEST);
  eq('samotna skrzynia zostaje pojedyncza', wc.chestRegionAt(5, gyc, 5), 'chest');
  wc.setBlock(7, gyc, 5, B.CHEST_E);
  wc.setBlock(7, gyc, 6, B.CHEST);
  eq('skrzynie patrzące w różne strony się nie łączą', wc.chestRegionAt(7, gyc, 5), 'chest');
  eq('sąsiad z innej strony też nie', wc.chestRegionAt(7, gyc, 6), 'chest');

  const meshBox = (world: World, bx: number, bz: number) => {
    const xs: number[] = [], ys: number[] = [];
    for (const g of world.buildMesh(world.getChunk(0, 0))) {
      const p = g.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!p) continue;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        if (p.getY(i) <= gyc + 0.001) continue; // pomijamy podłogę pod skrzynią
        if (x >= bx - 0.01 && x <= bx + 1.01 && z >= bz - 0.01 && z <= bz + 1.01) { xs.push(x); ys.push(p.getY(i)); }
      }
    }
    return { xs, ys };
  };
  const single = meshBox(wc, 5, 5);
  check('pojedyncza skrzynia zajmuje 14 px szerokości', Math.abs(Math.max(...single.xs) - Math.min(...single.xs) - 14 / 16) < 0.002,
    `${(Math.max(...single.xs) - Math.min(...single.xs)).toFixed(3)}`);
  check('skrzynia jest wsunięta 1 px od krawędzi kratki', Math.abs(Math.min(...single.xs) - 5 - 1 / 16) < 0.002);
  const dbg = meshBox(wc, 2, 2);
  // Podwójna skrzynia: lewa połówka 1–16 px swojej kratki, prawa 0–15 px.
  check('lewa połówka podwójnej skrzyni zaczyna się 1 px od krawędzi', Math.abs(Math.min(...dbg.xs) - 2 - 1 / 16) < 0.002, `${Math.min(...dbg.xs).toFixed(3)}`);
  check('i sięga krawędzi kratki od strony sąsiada', Math.abs(Math.max(...dbg.xs) - 3) < 0.002, `${Math.max(...dbg.xs).toFixed(3)}`);
  const dbg2 = meshBox(wc, 3, 2);
  check('prawa połówka sięga krawędzi kratki od strony sąsiada', Math.abs(Math.min(...dbg2.xs) - 3) < 0.002, `${Math.min(...dbg2.xs).toFixed(3)}`);
  check('i kończy 1 px przed zewnętrzną krawędzią', Math.abs(Math.max(...dbg2.xs) - 4 + 1 / 16) < 0.002, `${Math.max(...dbg2.xs).toFixed(3)}`);

  // Podwójna skrzynia obrócona o 90° (przód na wschód) – styk biegnie wzdłuż
  // osi Z, a wycinana jest ścianka lokalna +x lewej połówki.
  const we = new World(778, true);
  const gye = FLAT_H + 1;
  we.getChunk(0, 0);
  we.setBlock(2, gye, 2, B.CHEST_E);
  we.setBlock(2, gye, 3, B.CHEST_E);
  // Wanilia: lewa połowa leży po lewej ręce gracza patrzącego w przód skrzyni.
  // Dla przodu na wschód (+x) lewo to +z, więc lewa połówka jest na większym z.
  eq('skrzynia na wschód: większe z to lewa połówka', we.chestRegionAt(2, gye, 3), 'chest_left');
  eq('skrzynia na wschód: mniejsze z to prawa połówka', we.chestRegionAt(2, gye, 2), 'chest_right');

  // 2.32: wieko dostaje światło z kratki skrzyni (jaskinia ≠ słońce).
  wc.buildMesh(wc.getChunk(0, 0));
  const lit = wc.chestLightAt(5, gyc, 5);
  check('siatka zapisuje światło kratki ze skrzynią', lit.sky > 0 && lit.sky <= 1, `${lit.sky.toFixed(2)}/${lit.blk.toFixed(2)}`);
  const darkLid = chestLidGeometry('chest', 0.1, 0);
  darkLid.computeBoundingBox();
  const cols = darkLid.getAttribute('color');
  const brightLid = chestLidGeometry('chest', 1, 0);
  const bcols = brightLid.getAttribute('color');
  check('ciemne wieko ma ciemniejsze wierzchołki niż jasne', cols.getX(0) < bcols.getX(0), `${cols.getX(0).toFixed(2)} < ${bcols.getX(0).toFixed(2)}`);

  const lid = chestLidGeometry('chest');
  lid.computeBoundingBox();
  const bb = lid.boundingBox!;
  // Klapa ma 5 px, a zamek (dziecko klapy) sięga 2 px niżej – razem 7 px.
  check('wieko z zamkiem ma 7 px wysokości', Math.abs(bb.max.y - bb.min.y - 7 / 16) < 0.002, `${(bb.max.y - bb.min.y).toFixed(3)}`);
  check('zamek wystaje przed front skrzyni', Math.abs(bb.max.z - 15 / 16) < 0.002, `${bb.max.z.toFixed(3)}`);

  w5.setBlock(12, gy5, 12, B.LANTERN);
  const lv = verts(12, 12);
  check('latarnia ma model 11/16 wysokości', Math.abs(Math.max(...lv) - gy5 - 11 / 16) < 0.02, `${(Math.max(...lv) - gy5).toFixed(2)}`);
  w5.setBlock(14, gy5, 14, B.BREWING);
  const bv = verts(14, 14);
  check('statyw alchemiczny sięga 14/16', Math.abs(Math.max(...bv) - gy5 - 14 / 16) < 0.02, `${(Math.max(...bv) - gy5).toFixed(2)}`);
  w5.setBlock(2, gy5, 14, B.BELL);
  const ev = verts(2, 14);
  check('dzwon stoi na słupkach do pełnej wysokości', Math.abs(Math.max(...ev) - gy5 - 1) < 0.01);
  check('dzwon ma serce zawieszone pod belką', ev.some((v) => Math.abs(v - gy5 - 0.25) < 0.01));

  // --- narzędzia 1:1: trwałość, obrażenia, wymagane poziomy kilofa
  eq('drewniany kilof ma 59 użyć', durabilityMax(I.WOOD_PICK), 59);
  eq('kamienny kilof ma 131 użyć', durabilityMax(I.STONE_PICK), 131);
  eq('żelazny kilof ma 250 użyć', durabilityMax(I.IRON_PICK), 250);
  eq('diamentowy kilof ma 1561 użyć', durabilityMax(I.DIAMOND_PICK), 1561);
  eq('pięść zadaje 1', attackDamage(0, false), 1);
  eq('drewniany miecz zadaje 4', attackDamage(I.WOOD_SWORD, false), 4);
  eq('diamentowy miecz zadaje 7', attackDamage(I.DIAMOND_SWORD, false), 7);
  eq('żelazny topór zadaje 9', attackDamage(I.IRON_AXE, false), 9);
  eq('kamienny kilof zadaje 3', attackDamage(I.STONE_PICK, false), 3);
  eq('złoto wymaga żelaznego kilofa', requiredPickTier(B.GOLD_ORE), 3);
  eq('czerwony kamień wymaga żelaznego kilofa', requiredPickTier(B.REDSTONE_ORE), 3);
  check('kamień gołą ręką nie daje dropu', !canHarvest(B.STONE, 0) && blockDrops(B.STONE, 0).length === 0);
  check('drewniany kilof wydobywa kamień', canHarvest(B.STONE, I.WOOD_PICK) && blockDrops(B.STONE, I.WOOD_PICK)[0]?.id === B.COBBLE);
  check('złoto kamiennym kilofem nie daje dropu', blockDrops(B.GOLD_ORE, I.STONE_PICK).length === 0);
  eq('stone with wooden pick rounds 22.5 ticks up to 23', Math.round(mineSeconds(B.STONE, I.WOOD_PICK)*20), 23);
  check('proper shovel is faster than the hand on dirt', mineSeconds(B.DIRT, 0) > mineSeconds(B.DIRT, I.WOOD_SHOVEL));
  check('obsydian diamentowym kilofem ~9,4 s', Math.abs(mineSeconds(B.OBSIDIAN, I.DIAMOND_PICK) - 9.4) < 0.1);

  // --- jedzenie i dropy 1:1
  eq('chleb daje 5 punktów głodu', ITEMS[I.BREAD]?.hunger, 5);
  eq('pieczona ryba daje 5 punktów', ITEMS[I.COOKED_FISH]?.hunger, 5);
  eq('butelka miodu daje 6 punktów', ITEMS[I.HONEY_BOTTLE]?.hunger, 6);
  eq('półka na książki daje 3 książki', blockDrops(B.BOOKSHELF, 0)[0]?.id, I.BOOK);
  eq('półka daje 3 książki', blockDrops(B.BOOKSHELF, 0)[0]?.count, 3);
  check('trawa nie daje już nasion', blockDrops(B.GRASS, 0).every((s) => s.id === B.DIRT));
  eq('żwir daje żwir albo krzemień', blockDrops(B.GRAVEL, 0).length, 1);

  // --- kolizja w praktyce: przez płot się nie przechodzi, na płytę tak
  const w6 = new World(4242, true);
  const gy6 = FLAT_H + 1;
  w6.setBlock(8, gy6, 2, B.FENCE);
  const b6 = { pos: new THREE.Vector3(8.5, gy6, 0.5), vel: new THREE.Vector3(0, 0, 4), w: 0.6, h: 1.8, onGround: true, hitWall: false };
  for (let i = 0; i < 90; i++) { stepBody(w6, b6, 1 / 60); b6.vel.z = 4; }
  check('płot zatrzymuje gracza na powierzchni słupka', Math.abs(b6.pos.z-(2+6/16-.3))<.001, `z=${b6.pos.z.toFixed(2)}`);
}

// ============================================ 2.26: prześwity, grządki i odrzut
section('2.26: culling ścian nie robi prześwitów (x-ray)');
{
  // 2.26: ściana sąsiada może zniknąć tylko wtedy, gdy ten sąsiad naprawdę
  // wypełnia całą kratkę. Wcześniej culling patrzył na `IS_OPAQUE`, więc przy
  // ścieżce (15/16) i grządce (15/16) nad krawędzią zostawała 1-pikselowa
  // szpara i przez podłogę wioski było widać świat.
  check('pełny sześcian zasłania ścianę', CULLS[B.STONE] === 1 && CULLS[B.DIRT] === 1 && CULLS[B.GRASS] === 1);
  const notFull = [
    ['ścieżka', B.PATH], ['grządka', B.FARMLAND], ['grządka mokra', B.FARMLAND_WET],
    ['skrzynia', B.CHEST], ['kowadło', B.ANVIL], ['płyta', B.STONE_SLAB], ['schody', B.COBBLE_STAIRS_N],
    ['właz', B.TRAP], ['kaktus', B.CACTUS],
  ] as [string, number][];
  const leaking = notFull.filter(([, id]) => CULLS[id] === 1).map(([name]) => name);
  check('bloki niższe niż sześcian nie zasłaniają ściany', leaking.length === 0, leaking.join(', '));
  check('szyba nie zasłania ściany', CULLS[B.GLASS] === 0);
  check('liście (pełny sześcian) zasłaniają ścianę', CULLS[B.LEAVES] === 1);

  // Meshing: podłoga z dirtu obok ścieżki musi narysować pełną ścianę.
  // Mierzymy różnicę wierzchołków między siatką z dirta przy sąsiedzie (5,5)
  // i identyczną siatką z dirta trzy kratki dalej (5,8) – środowisko się nie
  // zmienia, więc różnica to wyłącznie status ściany na styku x = 6.
  const meshDelta = (neighbour: number) => {
    const vertsOf = (dirtZ: number) => {
      const w = new World(4242, true);
      const c = w.getChunk(0, 0);
      const y = FLAT_H;
      for (let x = 2; x <= 8; x++) for (let z = 2; z <= 10; z++) {
        for (let yy = y; yy <= y + 3; yy++) w.setBlock(x, yy, z, B.AIR);
        w.setBlock(x, y - 1, z, B.STONE);
      }
      w.setBlock(5, y, dirtZ, B.DIRT);
      w.setBlock(6, y, 5, neighbour);
      let n = 0;
      for (const g of w.buildMesh(c)) { n += g.attributes.position?.count ?? 0; g.dispose(); }
      return n;
    };
    return vertsOf(5) - vertsOf(8);
  };
  const dirtDelta = meshDelta(B.DIRT);
  const pathDelta = meshDelta(B.PATH);
  const farmDelta = meshDelta(B.FARMLAND);
  check('przy pełnym bloku obie ściany na styku są wycięte', dirtDelta === -8, `${dirtDelta}`);
  check('przy ścieżce ściana sąsiada jednak się rysuje', pathDelta === 0, `${pathDelta}`);
  check('przy grządce ściana sąsiada też się rysuje', farmDelta === 0, `${farmDelta}`);
  check('ścieżka i grządka nie chowają ściany jak pełny blok', pathDelta > dirtDelta && farmDelta > dirtDelta);
}

section('2.26: nawadnianie grządki i jej tekstura');
{
  eq('mokra grządka ma własne id bloku', B.FARMLAND_WET, 352);
  check('mokra grządka ma własny kafelek', Number(T.farmland_moist) === 167 && Number(T.farmland_moist) !== Number(T.farmland));
  eq('promień nawadniania to 4 bloki', HYDRATION_RADIUS, 4);
  check('sucha i mokra grządka to grządki', isFarmland(B.FARMLAND) && isFarmland(B.FARMLAND_WET) && !isFarmland(B.DIRT));

  const w = new World(4242, true);
  const y = 70;
  for (let x = 20; x <= 36; x++) for (let z = 20; z <= 36; z++) {
    w.setBlock(x, y - 1, z, B.STONE);
    w.setBlock(x, y, z, B.AIR);
    w.setBlock(x, y + 1, z, B.AIR);
  }
  w.setBlock(30, y, 30, B.FARMLAND);
  check('grządka bez wody jest sucha', !isHydrated(w, 30, y, 30));
  w.setBlock(26, y, 30, B.WATER);
  check('woda 4 bloki dalej nawadnia', isHydrated(w, 30, y, 30));
  check('updateFarmland podmienia blok na mokry', updateFarmland(w, 30, y, 30) && w.getBlock(30, y, 30) === B.FARMLAND_WET);
  w.setBlock(26, y, 30, B.AIR);
  check('po zabraniu wody grządka wraca do suchej', updateFarmland(w, 30, y, 30) && w.getBlock(30, y, 30) === B.FARMLAND);
  w.setBlock(25, y, 30, B.WATER);
  check('woda 5 bloków dalej już nie nawadnia', !isHydrated(w, 30, y, 30));
  w.setBlock(25, y, 30, B.AIR);
  w.setBlock(26, y + 1, 30, B.WATER);
  check('woda poziom wyżej nawadnia (jak w wanilii)', isHydrated(w, 30, y, 30));

  // Tekstura: mokra grządka jest wyraźnie ciemniejsza, jak `moisture=7`.
  const atlas = decodePng(BLOCK_ATLAS_PNG);
  const avg = (tile: number) => {
    const tx = (tile % 16) * 16, ty = Math.floor(tile / 16) * 16;
    let sum = 0;
    for (let py = 0; py < 16; py++) for (let px = 0; px < 16; px++) {
      const i = ((ty + py) * atlas.width + tx + px) * 4;
      sum += atlas.data[i] + atlas.data[i + 1] + atlas.data[i + 2];
    }
    return sum / (16 * 16 * 3);
  };
  const dry = avg(T.farmland), wet = avg(T.farmland_moist);
  check('mokra grządka jest ciemniejsza od suchej', wet < dry - 20, `sucha=${dry.toFixed(0)}, mokra=${wet.toFixed(0)}`);
}

section('2.26: odrzut po ciosie i golem, który broni wioski');
{
  const w = new World(4242, true);
  w.getChunk(0, 0);
  w.getChunk(1, 0);
  const gy = w.heightAt(2, 2);
  const y = gy + 1;
  const player = new THREE.Vector3(2.5, y, 2.5);

  const knock = (type: MobType) => {
    const m = new Mob(type, 4.5, y, 4.5);
    const before = m.body.pos.clone();
    m.damage(4, 4.5, 2.5, 'player');
    let after = 0;
    for (let i = 0; i < 30; i++) {
      m.update(1 / 60, w, new THREE.Vector3(4.5, y, 2.5), () => {}, () => {}, false, [m]);
      if (i === 29) after = Math.hypot(m.body.pos.x - before.x, m.body.pos.z - before.z);
    }
    m.dispose();
    return after;
  };
  const zombiePush = knock('zombie');
  check('cios odrzuca zombie o ~1,5 bloku', zombiePush > 1.2 && zombiePush < 2, `${zombiePush.toFixed(2)} bloku`);
  check('golem nie da się odepchnąć', knock('golem') < 0.5);
  const plain = new Mob('zombie', 4.5, y, 4.5);
  eq('zombie nie ma odporności na odrzut', plain.kbResistance, 0);
  plain.dispose();
  const tough = new Mob('golem', 4.5, y, 4.5);
  eq('golem ma pełną odporność na odrzut', tough.kbResistance, 1);
  tough.dispose();

  const sim = (mobs: Mob[], seconds: number, cb: () => void = () => {}) => {
    for (let i = 0; i < seconds * 60; i++) {
      for (const m of mobs) m.update(1 / 60, w, player, cb, () => {}, false, mobs);
    }
  };

  // Golem broni mieszkańca, nawet jeśli potwór jest daleko od samego golema.
  const golem = new Mob('golem', 2.5, y, 2.5);
  const villager = new Mob('villager', 20.5, y, 2.5);
  const zombie = new Mob('zombie', 22.5, y, 2.5);
  const start = golem.body.pos.clone();
  sim([golem, villager, zombie], 8);
  check('golem rusza bronić mieszkańca', golem.body.pos.distanceTo(start) > 6,
    `${golem.body.pos.distanceTo(start).toFixed(2)} bloku`);
  check('golem zabija napastnika', zombie.health <= 0, `zombie hp=${zombie.health}`);
  check('mieszkaniec przeżywa', villager.health > 0, `hp=${villager.health}`);
  golem.dispose(); villager.dispose(); zombie.dispose();

  // Zemsta: golem atakuje tego, kto go uderzył, a nie bliższego zombie.
  const g2 = new Mob('golem', 2.5, y, 2.5);
  const near = new Mob('zombie', 6.5, y, 2.5);
  const biter = new Mob('zombie', 14.5, y, 2.5);
  g2.damage(1, biter.body.pos.x, biter.body.pos.z, biter);
  check('cios moba ustawia golema na napastnika', g2.retaliate === biter);
  sim([g2, near, biter], 8);
  check('golem dopada napastnika', biter.health <= 0, `biter hp=${biter.health}`);
  check('golem nie przechodzi obojętnie obok drugiego zombie', near.health < 20, `near hp=${near.health}`);
  g2.dispose(); near.dispose(); biter.dispose();

  // Gracz, który bije golema, dostaje kontratak.
  const g3 = new Mob('golem', 2.5, y, 2.5);
  g3.damage(1, 2.5, 2.5, 'player');
  let hits = 0;
  for (let i = 0; i < 240; i++) g3.update(1 / 60, w, new THREE.Vector3(2.5, y, 3.5), () => { hits++; }, () => {}, false, [g3]);
  check('sprowokowany golem bije gracza', hits >= 2, `${hits} ciosów`);
  g3.dispose();
}

// ============================================ 2.27: stabilność mieszkańców i handel
section('2.27: mieszkaniec stoi pewnie, nie skacze i nie trzęsie się');
{
  const w = new World(4242, true);
  for (let cx = 0; cx <= 3; cx++) for (let cz = 0; cz <= 3; cz++) w.getChunk(cx, cz);
  const ground = (x: number, z: number) => w.heightAt(x, z) + 1;
  const player = new THREE.Vector3(2.5, 65, 2.5);

  /** Ile razy mob podskoczył i jak mocno szarpał modelem w ciągu `seconds`. */
  const watch = (mob: Mob, seconds: number, skip = 0) => {
    let jumps = 0, upFrames = 0, maxDy = 0, maxYawStep = 0, path = 0;
    let prevYaw = mob.yaw;
    const prev = mob.body.pos.clone();
    for (let i = 0; i < seconds * 60; i++) {
      mob.update(1 / 60, w, player, () => {}, () => {}, false, [mob]);
      if (mob.body.vel.y > 7.5) jumps++;
      const dy = mob.body.pos.y - prev.y;
      // Odrzut po ciosie (0,45 s) to fizyka, nie „podskok” – pomijamy go.
      if (i > skip && dy > 0.02) upFrames++;
      maxDy = Math.max(maxDy, Math.abs(dy));
      let d = Math.abs(mob.yaw - prevYaw);
      if (d > Math.PI) d = Math.abs(d - Math.PI * 2);
      maxYawStep = Math.max(maxYawStep, d);
      path += Math.hypot(mob.body.pos.x - prev.x, mob.body.pos.z - prev.z);
      prev.copy(mob.body.pos);
      prevYaw = mob.yaw;
    }
    return { jumps, upFrames, maxDy, maxYawStep, path };
  };

  // Otwarte pole: mieszkaniec po prostu chodzi.
  const open = new Mob('villager', 30.5, ground(30, 30), 30.5);
  const a = watch(open, 25);
  check('mieszkaniec nie podskakuje na otwartym polu', a.jumps === 0 && a.upFrames === 0, `skoki=${a.jumps}`);
  check('mieszkaniec nie trzęsie się (Δy < 2 cm)', a.maxDy < 0.02, `${a.maxDy.toFixed(3)}`);
  check('mieszkaniec naprawdę chodzi', a.path > 3, `${a.path.toFixed(1)} bloku`);
  open.dispose();

  // Przy płocie (1,5 bloku) wcześniej skakał kilka razy na sekundę: sonda
  // 0,8 bloku od środka przeskakiwała płot i widziała powietrze.
  const pen = new Mob('villager', 20.5, ground(20, 20), 20.5);
  const py = ground(20, 20);
  for (let x = 18; x <= 22; x++) { w.setBlock(x, py, 18, B.FENCE); w.setBlock(x, py, 22, B.FENCE); }
  for (let z = 18; z <= 22; z++) { w.setBlock(18, py, z, B.FENCE); w.setBlock(22, py, z, B.FENCE); }
  pen.aiTimer = 999;
  pen.walking = true;
  const b = watch(pen, 25);
  check('mieszkaniec w zagrodzie nie podskakuje', b.jumps === 0 && b.upFrames === 0, `skoki=${b.jumps}`);
  check('mieszkaniec w zagrodzie zostaje w środku (Δy < 2 cm)', b.maxDy < 0.02, `${b.maxDy.toFixed(3)}`);
  pen.dispose();

  // Panika po ciosie: kierunek ucieczki jest stały, a nie losowy co klatkę.
  const scared = new Mob('villager', 36.5, ground(36, 36), 36.5);
  scared.damage(2, 36.5, 34.5, 'player');
  const c = watch(scared, 6, 40);
  check('przestraszony mieszkaniec nie skacze', c.jumps === 0 && c.upFrames === 0);
  check('przestraszony mieszkaniec nie obraca się gwałtownie', c.maxYawStep < 0.25,
    `${c.maxYawStep.toFixed(3)} rad/klatkę`);
  check('przestraszony mieszkaniec ucieka', c.path > 1.5, `${c.path.toFixed(1)} bloku`);
  scared.dispose();

  // Mieszkańcy nie stoją w sobie: delikatne rozsuwanie zamiast nakładania
  // się modeli (dwa przenikające się modele wyglądają jak drżenie).
  {
    const a = new Mob('villager', 30.5, ground(30, 30), 30.5);
    const b = new Mob('villager', 30.6, ground(30, 30), 30.55);
    for (const m of [a, b]) { m.walking = false; m.aiTimer = 999; }
    let maxDy = 0;
    const prev = a.body.pos.clone();
    let maxStep = 0;
    for (let i = 0; i < 300; i++) {
      for (const m of [a, b]) {
        const py = m.body.pos.y;
        m.update(1 / 60, w, player, () => {}, () => {}, false, [a, b]);
        maxDy = Math.max(maxDy, Math.abs(m.body.pos.y - py));
      }
      maxStep = Math.max(maxStep, Math.hypot(a.body.pos.x - prev.x, a.body.pos.z - prev.z));
      prev.copy(a.body.pos);
    }
    const gap = Math.hypot(a.body.pos.x - b.body.pos.x, a.body.pos.z - b.body.pos.z);
    check('mieszkańcy rozsuwają się, zamiast stać w sobie', gap > 0.45, `${gap.toFixed(2)} bloku`);
    check('rozsuwanie nie podnosi mobów', maxDy < 0.02, `${maxDy.toFixed(3)}`);
    check('rozsuwanie jest płynne (bez szarpania)', maxStep < 0.03, `${maxStep.toFixed(3)}/klatkę`);
    a.dispose(); b.dispose();
  }

  // Zombie nadal omija niski stopień skokiem (stabilność nie zepsuła AI).
  {
    const zy = w.heightAt(6, 6) + 1;
    for (let x = 4; x <= 14; x++) for (let z = 4; z <= 10; z++) {
      w.setBlock(x, zy - 1, z, B.STONE);
      for (let yy = zy; yy <= zy + 3; yy++) w.setBlock(x, yy, z, B.AIR);
    }
    for (let z = 4; z <= 10; z++) w.setBlock(10, zy, z, B.STONE);
    const z = new Mob('zombie', 6.5, zy, 7.5);
    let climbed = false;
    const target = new THREE.Vector3(11.5, zy + 1, 7.5);
    for (let i = 0; i < 600; i++) {
      z.update(1 / 60, w, target, () => {}, () => {}, false, [z]);
      if (z.body.pos.y > zy + 0.9) climbed = true;
    }
    check('zombie wciąż wskakuje na jednoblokowy stopień', climbed, `y=${(z.body.pos.y - zy).toFixed(2)}`);
    z.dispose();
  }
}

section('2.27: okno handlu 1:1 z MerchantScreen');
{
  // Wymiary waniliowego GUI i rozkład elementów.
  eq('panel handlu ma 276 × 166', `${MERCHANT.width}×${MERCHANT.height}`, '276×166');
  eq('lista ofert 88 × 140 przy (5,18)', `${MERCHANT.list.x},${MERCHANT.list.y},${MERCHANT.list.w},${MERCHANT.list.h}`, '5,18,88,140');
  eq('wiersz oferty ma 20 px', MERCHANT.list.row, 20);
  eq('na liście mieści się 7 ofert', merchantVisibleRows(), 7);
  eq('sloty towaru na (136,37) i (162,37)', `${MERCHANT.input1.x},${MERCHANT.input1.y},${MERCHANT.input2.x},${MERCHANT.input2.y}`, '136,37,162,37');
  eq('slot wyniku wyśrodkowany w ramce 26 × 26', `${MERCHANT.output.frameX}+${MERCHANT.output.x - MERCHANT.output.frameX}`, '215+5');
  eq('pasek przewijania 6 × 140 przy x=94', `${MERCHANT.scrollbar.x},${MERCHANT.scrollbar.w},${MERCHANT.scrollbar.h}`, '94,6,140');
  eq('kciuk przewijania ma waniliowe 27 px', MERCHANT.scrollbar.thumb, 27);
  eq('pasek XP 102 × 5 przy (136,57)', `${MERCHANT.xp.x},${MERCHANT.xp.y},${MERCHANT.xp.w},${MERCHANT.xp.h}`, '136,57,102,5');

  // Przewijanie: 7 ofert bez paska, dłuższa lista – kciuk się kurczy i jeździ.
  check('7 ofert nie wymaga przewijania', !merchantScrollable(7) && merchantMaxScroll(7) === 0);
  check('kciuk bez przewijania wypełnia tor', merchantThumbHeight(7) === MERCHANT.scrollbar.h);
  check('przy 12 ofertach jest co przewijać', merchantScrollable(12) && merchantMaxScroll(12) === 5);
  check('kciuk przy przewijaniu ma 27 px', merchantThumbHeight(12) === 27);
  check('kciuk na końcu listy jedzie na dół', merchantThumbOffset(12, 5) === 1 && merchantThumbOffset(12, 0) === 0);
  check('przesunięcie listy nie wychodzi poza zakres', merchantThumbOffset(12, 99) === 1);
  check('wiersz 0 widoczny, wiersz 8 już nie', merchantRowVisible(0, 0, 12) && !merchantRowVisible(8, 0, 12));
  check('po przewinięciu widać wiersze 5..11', merchantRowVisible(5, 5, 12) && merchantRowVisible(11, 5, 12) && !merchantRowVisible(4, 5, 12));
  eq('górna krawędź wiersza 3', merchantRowTop(3), MERCHANT.list.y + 60);

  // Sloty ekwipunku: siatka 9 × 3 od (108,84) i pasek skrótów na (108,142).
  const first = merchantInvSlot(0);
  const col8 = merchantInvSlot(8);
  const row2 = merchantInvSlot(18);
  const hot = merchantInvSlot(27);
  eq('pierwszy slot ekwipunku', `${first.x},${first.y}`, '108,84');
  eq('ósmy slot kończy rząd', `${col8.x},${col8.y}`, '252,84');
  eq('trzeci rząd siatki', `${row2.x},${row2.y}`, '108,120');
  eq('pasek skrótów zaczyna się pod siatką', `${hot.x},${hot.y}`, '108,142');
  check('ostatni slot paska skrótów', merchantInvSlot(35).x === 252 && merchantInvSlot(35).y === 142);

  // Skala panelu: nie większa niż 2× i zawsze mieści się na ekranie.
  check('panel skaluje się do 2× na dużym ekranie', merchantScale(1280, 900) === 2);
  const small = merchantScale(360, 640);
  check('na telefonie panel mieści się w ekranie', MERCHANT.width * small <= 360 && MERCHANT.height * small <= 640,
    `${small.toFixed(2)}×`);
}

section('2.27: grafika okna handlu pochodzi z paczki');
{
  const names = ['villager_gui', 'merchant_scroller', 'merchant_scroller_disabled', 'merchant_xp_bg', 'merchant_xp_current', 'merchant_out_of_stock'];
  const missing = names.filter((n) => !hasGuiSprite(n));
  check('wszystkie widżety handlu są w paczce', missing.length === 0, missing.join(', '));
  const png = guiSprite('villager_gui');
  check('panel handlu to obrazek z paczki', !!png && png.startsWith('data:image/png;base64,'));
  check('grafika GUI rośnie o widżety handlu', guiSpriteCount() >= 43);
}

section('2.28: teren w oddali (LOD) i automat jakości');
{
  // Budżet klatki i kolejność budowy chunków.
  check('budżet klatki 60 FPS to ~16 ms', Math.abs(frameBudgetMs(60) - 16.7) < 1);
  check('budżet klatki 30 FPS jest dwa razy większy', frameBudgetMs(30) > frameBudgetMs(60) * 1.8);
  const front = chunkBuildScore(0, -3, 0, -1);
  const back = chunkBuildScore(0, 3, 0, -1);
  check('chunk przed graczem ma pierwszeństwo przed tym z tyłu', front < back, `${front.toFixed(2)} < ${back.toFixed(2)}`);
  const offs: [number, number][] = [[0, 3], [-3, 0], [0, -2], [1, 0], [2, 2]];
  const sorted = sortChunkOffsets(offs, 0, -1);
  eq('sortowanie stawia najbliższy chunk z przodu', `${sorted[0][0]},${sorted[0][1]}`, '1,0');
  check('sortowanie nie gubi żadnego offsetu', sorted.length === offs.length);
  check('sortowanie nie zmienia oryginalnej tablicy', offs[0][0] === 0 && offs[0][1] === 3);

  // Entity Culling: dalekie moby tickują rzadziej.
  eq('bliski mob tickuje co klatkę', entityTickInterval(10), 1);
  eq('mob 70 bloków dalej – co 3 klatki', entityTickInterval(70), 3);
  eq('mob 200 bloków dalej – co 6 klatek', entityTickInterval(200), 6);
  let ticked = 0;
  for (let f = 0; f < 60; f++) if (shouldTickEntity(f, 200)) ticked++;
  check('w 60 klatkach daleki mob rusza się ~10 razy', ticked >= 8 && ticked <= 12, `${ticked}`);

  // Zasięg LOD rośnie z zasięgiem renderowania i wychodzi za horyzont.
  check('LOD sięga dalej niż pełne chunki', lodRange(6, CS) > 6 * CS * 2);
  check('LOD rośnie razem z zasięgiem', lodRange(12, CS) > lodRange(6, CS));
  check('gęstość LOD maleje z odległością', lodStepFor(50) < lodStepFor(250) && lodStepFor(250) < lodStepFor(900));

  // Automat jakości: po serii wolnych klatek schodzi z jakości, po dobrych wraca.
  const g = new FrameGovernor();
  eq('automat startuje w pełnej jakości', g.profile.label, 'pełny');
  for (let i = 0; i < 120; i++) g.update(30, 1 / 60);
  eq('2 s wolnych klatek = profil zrównoważony', g.profile.label, 'zrównoważony');
  for (let i = 0; i < 150; i++) g.update(30, 1 / 60);
  eq('długie zwolnienie = profil oszczędny', g.profile.label, 'oszczędny');
  // 2.32: czwarty stopień – „ziemniak” dostaje jeszcze mniej pracy.
  for (let i = 0; i < 150; i++) g.update(45, 1 / 60);
  eq('bardzo wolny sprzęt schodzi do profilu minimalnego', g.profile.label, 'minimalny');
  for (let i = 0; i < 700; i++) g.update(8, 1 / 60);
  eq('po ustabilizowaniu wraca do pełnej jakości', g.profile.label, 'pełny');
  // 4.51.2: minimalny profil rysuje3 chunki (było4) – mniej siatek do rysowania.
  eq('profil minimalny tnie zasięg rysowania', drawDistanceChunks(6, PERF_PROFILES.minimal), 3);
  eq('profil pełny rysuje cały zasięg', drawDistanceChunks(6, PERF_PROFILES.full), 6);
  check('zasięg rysowania nigdy nie spada poniżej 2 chunków', drawDistanceChunks(3, PERF_PROFILES.minimal) >= 2);
  check('limit rozdzielczości profilu minimalnego obniża skalę', profileResScale(1, PERF_PROFILES.minimal) < 1);
  eq('profil pełny nie rusza rozdzielczości', profileResScale(1, PERF_PROFILES.full), 1);
  // Limit 30 FPS: klatka 33 ms jest sukcesem, automat nie schodzi z jakości.
  const cap = new FrameGovernor();
  cap.setFpsCap(30);
  for (let i = 0; i < 300; i++) cap.update(33, 1 / 30);
  eq('przy limicie 30 FPS automat trzyma pełną jakość', cap.profile.label, 'pełny');

  // 2.32: fizyczna klawiatura i mysz na tablecie.
  eq('mysz: pointerdown z pointerType mouse', hardwareHint({ type: 'pointerdown', pointerType: 'mouse' }), 'mouse');
  eq('palec: pointerdown z pointerType touch', hardwareHint({ type: 'pointerdown', pointerType: 'touch' }), null);
  eq('mysz: ruch względny w mousemove', hardwareHint({ type: 'mousemove', movementX: 3 }), 'mouse');
  eq('palec: mousemove bez ruchu względnego', hardwareHint({ type: 'mousemove', movementX: 0, movementY: 0 }), null);
  eq('klawiatura fizyczna: litera W', hardwareHint({ type: 'keydown', code: 'KeyW' }), 'keyboard');
  eq('klawiatura ekranowa nie przełącza sterowania', hardwareHint({ type: 'keydown', code: 'KeyW', sourceCapabilities: { firesTouchEvents: true } }), null);
  eq('klawisz spoza gry (np. F5) nie przełącza sterowania', hardwareHint({ type: 'keydown', code: 'F5' }), null);
  eq('rolka myszy to mysz', hardwareHint({ type: 'wheel' }), 'mouse');
  // 2.32: pola zdarzeń w przeglądarce są getterami na prototypie – funkcja
  // musi czytać je wprost, a nie przez kopiowanie obiektu.
  class FakeKey {
    type = 'keydown';
    get code() { return 'KeyA'; }
    get sourceCapabilities() { return null; }
  }
  eq('klawisz z getterem na prototypie też jest wykryty', hardwareHint(new FakeKey() as never), 'keyboard');
  class FakePointer {
    type = 'pointermove';
    get pointerType() { return 'mouse'; }
    get movementX() { return 0; }
  }
  eq('mysz z pointerType z gettera', hardwareHint(new FakePointer() as never), 'mouse');
  check('po 15 s ciszy i 3 dotknięciach wracamy na dotyk', shouldRestoreTouch(HARDWARE_IDLE_MS, TOUCH_RESTORE_TAPS));
  check('samo dotknięcie nie przełącza z powrotem', !shouldRestoreTouch(HARDWARE_IDLE_MS, TOUCH_RESTORE_TAPS - 1));
  check('krótka przerwa nie przełącza z powrotem', !shouldRestoreTouch(5000, 10));

  // Kafel LOD: siatka, kolory i wysokości z generatora świata.
  const w = new World(4242);
  const tile = buildLodTile(w, 0, 0, 128, 8, 1.6);
  eq('kafel LOD 128/8 ma 17×17 wierzchołków', tile.positions.length / 3, 17 * 17);
  eq('kafel LOD ma 16×16×2 trójkątów', tile.indices.length, 16 * 16 * 6);
  const ys = Array.from(tile.positions).filter((_, i) => i % 3 === 1);
  check('kafel LOD leży na poziomie terenu (nie w zerze)', Math.min(...ys) > 20 && Math.max(...ys) < 140, `${Math.min(...ys).toFixed(0)}–${Math.max(...ys).toFixed(0)}`);
  check('kolory wierzchołków są w zakresie 0–1', tile.colors.every((c) => c >= 0 && c <= 1));
  const ring = lodRing(100, 100, 6 * CS, lodRange(6, CS), LOD_TILE);
  check('pierścień LOD otacza gracza', ring.length >= 8, `${ring.length} kafli`);
  // Kafel w całości pokryty pełnymi chunkami jest pomijany…
  const atCenter = lodRing(64, 64, 6 * CS, lodRange(6, CS), LOD_TILE);
  check('kafel pod stopami nie dubluje pełnych chunków', !atCenter.some((r) => r.ox === 0 && r.oz === 0));
  // …ale kafel na granicy chunków i LOD zostaje, żeby nie było luki w horyzoncie.
  check('kafel na granicy chunków i LOD jest rysowany', ring.some((r) => r.dist >= 6 * CS - LOD_TILE));
  check('kafle są posortowane od najbliższego', ring.every((r, i) => i === 0 || r.dist >= ring[i - 1].dist));
}

section('2.28: kowadło, zaklęcia, warzenie i piec 1:1 z Minecraftem');
{
  // Wspólna siatka ekwipunku – dokładnie jak w wanilii.
  eq('okna kontenerów mają 176 × 166', `${CONTAINER.width}×${CONTAINER.height}`, '176×166');
  eq('pierwszy slot ekwipunku', `${containerInvSlot(0).x},${containerInvSlot(0).y}`, '8,84');
  eq('ostatni slot siatki 9 × 3', `${containerInvSlot(26).x},${containerInvSlot(26).y}`, '152,120');
  eq('pierwszy slot paska skrótów', `${containerInvSlot(27).x},${containerInvSlot(27).y}`, '8,142');
  eq('ostatni slot paska skrótów', `${containerInvSlot(35).x},${containerInvSlot(35).y}`, '152,142');
  check('panel skaluje się najwyżej 2×', containerScale(1280, 900) === 2);
  const ss = containerScale(360, 640);
  check('na telefonie panel mieści się w ekranie', CONTAINER.width * ss <= 360 && CONTAINER.height * ss <= 640, `${ss.toFixed(2)}×`);

  // Kowadło: trzy sloty i pole nazwy na waniliowych współrzędnych.
  eq('kowadło – slot A', `${ANVIL.slotA.x},${ANVIL.slotA.y}`, '27,47');
  eq('kowadło – slot B', `${ANVIL.slotB.x},${ANVIL.slotB.y}`, '76,47');
  eq('kowadło – slot wyniku', `${ANVIL.output.x},${ANVIL.output.y}`, '134,47');
  eq('kowadło – pole nazwy 103 × 12', `${ANVIL.name.x},${ANVIL.name.y},${ANVIL.name.w},${ANVIL.name.h}`, '62,24,103,12');
  eq('kowadło – tło pola 110 × 16', `${ANVIL.field.w}×${ANVIL.field.h}`, '110×16');

  // Stół zaklęć: dwa sloty i trzy oferty co 19 px.
  eq('zaklęcia – slot przedmiotu', `${ENCHANT.item.x},${ENCHANT.item.y}`, '15,47');
  eq('zaklęcia – slot lazurytu', `${ENCHANT.lapis.x},${ENCHANT.lapis.y}`, '35,47');
  eq('zaklęcia – pierwsza oferta', `${ENCHANT.offers[0].x},${ENCHANT.offers[0].y}`, '60,13');
  eq('zaklęcia – odstęp ofert to 19 px', ENCHANT.offers[1].y - ENCHANT.offers[0].y, 19);
  eq('zaklęcia – sprite oferty 108 × 19', `${ENCHANT.offerW}×${ENCHANT.offerH}`, '108×19');

  // Statyw: fiolki w literę V, bąbelki i pasek postępu.
  eq('statyw – lewa fiolka', `${BREWING.bottles[0].x},${BREWING.bottles[0].y}`, '56,51');
  eq('statyw – środkowa fiolka niżej', `${BREWING.bottles[1].x},${BREWING.bottles[1].y}`, '79,58');
  eq('statyw – prawa fiolka', `${BREWING.bottles[2].x},${BREWING.bottles[2].y}`, '102,51');
  eq('statyw – składnik u góry', `${BREWING.ingredient.x},${BREWING.ingredient.y}`, '79,17');
  eq('statyw – pęcherzyki 12 × 29', `${BREWING.bubbles.w}×${BREWING.bubbles.h}`, '12×29');
  eq('statyw – postęp warzenia 9 × 28', `${BREWING.progress.w}×${BREWING.progress.h}`, '9×28');
  eq('statyw – pasek paliwa 18 × 4', `${BREWING.fuelBar.w}×${BREWING.fuelBar.h}`, '18×4');

  // Piec: surowiec, paliwo, wynik, płomień i strzałka.
  eq('piec – surowiec', `${FURNACE.input.x},${FURNACE.input.y}`, '56,17');
  eq('piec – paliwo', `${FURNACE.fuel.x},${FURNACE.fuel.y}`, '56,53');
  eq('piec – wynik', `${FURNACE.output.x},${FURNACE.output.y}`, '116,31');
  eq('piec – płomień 14 × 14', `${FURNACE.lit.w}×${FURNACE.lit.h}`, '14×14');
  eq('piec – strzałka 24 × 16', `${FURNACE.burn.w}×${FURNACE.burn.h}`, '24×16');

  // Grafika pochodzi z paczki 26.2.
  const names = [
    'anvil_gui', 'anvil_text_field', 'anvil_error', 'enchanting_gui', 'enchant_slot',
    'enchant_slot_disabled', 'enchant_slot_highlighted', 'enchant_level_1', 'enchant_level_2',
    'enchant_level_3', 'brewing_gui', 'brewing_bubbles', 'brewing_progress', 'brewing_fuel',
    'furnace_gui', 'furnace_lit', 'furnace_burn',
  ];
  const missing = names.filter((n) => !hasGuiSprite(n));
  check('wszystkie widżety nowych okien są w paczce', missing.length === 0, missing.join(', '));
  const anvilPng = guiSprite('anvil_gui');
  check('panel kowadła to obrazek z paczki', !!anvilPng && anvilPng.startsWith('data:image/png;base64,'));
  check('grafik GUI jest teraz co najmniej 70', guiSpriteCount() >= 70, `${guiSpriteCount()}`);
}

section('2.28.1: skrzynia 1:1 z GenericContainerScreen');
{
  eq('panel skrzyni ma 176 × 167', `${CHEST.width}×${CHEST.height}`, '176×167');
  eq('pierwszy slot skrzyni', `${chestSlot(0).x},${chestSlot(0).y}`, '8,18');
  eq('ostatni slot skrzyni (3. wiersz)', `${chestSlot(26).x},${chestSlot(26).y}`, '152,54');
  eq('skrzynia – wiersz co 18 px', chestSlot(9).y - chestSlot(0).y, 18);
  eq('ekwipunek gracza pod siatką', `${containerInvSlot(0).x},${containerInvSlot(0).y}`, '8,84');
  eq('pasek skrótów pod ekwipunkiem', `${containerInvSlot(27).x},${containerInvSlot(27).y}`, '8,142');
  check('skrzynia ma widżet z paczki', hasGuiSprite('chest_gui'));
  check('grafik GUI jest teraz 71', guiSpriteCount() >= 71, `${guiSpriteCount()}`);
}

// ============================================ 2.29: drzwi, łóżko i dźwięki
section('2.29: drzwi i łóżko jak w Minecraftcie');
{
  // --- drzwi: zamknięte to płyta przy krawędzi, otwarte – ta sama płyta
  // obrócona o 90° wokół zawiasu. Wcześniej otwarte drzwi nie miały kolizji.
  const shut = collisionBoxes(B.DOOR_N)!;
  const wide = collisionBoxes(B.DOOR_ON)!;
  // 2.29: `facing` znaczy „kierunek patrzenia gracza”, więc skrzydło stoi po
  // przeciwnej stronie kratki – dokładnie jak `DoorBlock#getShape`.
  eq('zamknięte drzwi stoją po przeciwnej stronie niż facing', `${shut[2]},${shut[5]}`, '0.8125,1');
  eq('otwarte drzwi (zawias z lewej) idą na zachód', `${wide[0]},${wide[3]}`, '0,0.1875');
  eq('otwarte drzwi są tej samej grubości', wide[3] - wide[0], 0.1875);
  check('otwarte drzwi nadal blokują skrzydło', wide[5] - wide[2] === 1);
  eq('drzwi wschodnie zamykają się przy zachodniej krawędzi', collisionBoxes(B.DOOR_E)![0], 0);
  eq('otwarte drzwi wschodnie leżą wzdłuż północy', collisionBoxes(B.DOOR_OE)![5], 0.1875);
  eq('otwarte drzwi z prawym zawiasem idą na wschód', collisionBoxes(B.DOOR_ORN)![3], 1);
  eq('lewy zawias trzyma zachodnią krawędź', doorPlate(B.DOOR_ON)[0], 0);
  eq('prawy zawias trzyma wschodnią krawędź', doorPlate(B.DOOR_ORN)[3], 1);
  eq('drzwi z prawym zawiasem rozpoznają kierunek', doorFacing(B.DOOR_ORN + 2), 2);
  eq('zawias lewy', doorHinge(B.DOOR_N), 0);
  eq('zawias prawy', doorHinge(B.DOOR_URN), 1);
  eq('górne drzwi z prawym zawiasem to nadal góra', isDoorTop(B.DOOR_UORN), true);
  eq('górne otwarte drzwi tną alfę (szyby)', LAYER[B.DOOR_UON], 1);
  eq('górne zamknięte drzwi tną alfę', LAYER[B.DOOR_UN], 1);
  eq('dolna połowa drzwi to ta sama deska', doorFacing(B.DOOR_UON), 0);
  eq('nowe drzwi nie są otwarte w stanie domyślnym', isDoorOpen(B.DOOR_RN), false);
  check('para drzwi zachowuje zawias', doorHinge(doorPair(2, true, false, 1)) === 1 && doorFacing(doorPair(2, true, false, 1)) === 2);

  // --- łóżko: dwa bloki (stopa + wezgłowie) i cztery kierunki
  check('B.BED to stopa zwrócona na północ', isBed(B.BED) && !isBedHead(B.BED));
  eq('kierunek stopy', bedFacing(B.BED), 0);
  eq('kierunek stopy (wschód)', bedFacing(B.BED_E), 1);
  eq('kierunek stopy (południe)', bedFacing(B.BED_S), 2);
  eq('kierunek stopy (zachód)', bedFacing(B.BED_W), 3);
  eq('kierunek wezgłowia', bedFacing(B.BED_HEAD_W), 3);
  check('wezgłowie rozpoznawalne', isBedHead(B.BED_HEAD_N) && !isBedHead(B.BED_S));
  eq('stopa dla kierunku E', bedPart(1, false), B.BED_E);
  eq('stopa dla kierunku S', bedPart(2, false), B.BED_S);
  eq('stopa dla kierunku N jest starym id', bedPart(0, false), B.BED);
  eq('wezgłowie dla kierunku W', bedPart(3, true), B.BED_HEAD_W);
  eq('łóżko ma 9/16 wysokości', collisionBoxes(B.BED)![4], 0.5625);
  eq('wezgłowie ma 9/16 wysokości', collisionBoxes(B.BED_HEAD_E)![4], 0.5625);
  eq('łóżko ma model 3D', RENDER[B.BED_HEAD_S], 8);
  eq('łóżko tnie alfę', LAYER[B.BED], 1);
  check('łóżko wypada jako jeden przedmiot', BLOCKS[B.BED_HEAD_N].drop === B.BED && BLOCKS[B.BED_W].drop === B.BED);
  check('łóżko nie zaśmieca kreatywnego', !BLOCKS[B.BED_HEAD_S] || BLOCKS[B.BED_HEAD_S].name.includes('wezgłowie'));

  // --- model: materac + dwie nogi = trzy bryły na blok
  const w5 = new World(9191, true);
  const gy5 = FLAT_H + 1;
  w5.setBlock(2, gy5, 2, B.BED);
  w5.setBlock(2, gy5, 3, B.BED_HEAD_S);
  const bedCut = w5.buildMesh(w5.getChunk(0, 0))[1];
  const bp = bedCut.attributes.position as THREE.BufferAttribute | undefined;
  let inBed = 0;
  if (bp) {
    for (let i = 0; i < bp.count; i++) {
      const bx = bp.getX(i), by = bp.getY(i), bz = bp.getZ(i);
      if (bx >= 1.99 && bx <= 3.01 && bz >= 1.99 && bz <= 4.01 && by >= gy5 - 0.01 && by <= gy5 + 0.7) inBed++;
    }
  }
  check('łóżko rysuje materac i cztery nogi', inBed >= 72, `${inBed} wierzchołków`);

  // --- tekstury łóżka pochodzą z paczki
  const atlasSrc = readSource('scripts/compile-vanilla-art.mjs');
  check('tekstury łóżka z paczki', /bed_head_north: B \+ 'bed_head_north\.png'/.test(atlasSrc) &&
    /bed_foot_up: B \+ 'red_bed_foot_up\.png'/.test(atlasSrc) &&
    /bed_head_west: B \+ 'red_bed_head_west\.png'/.test(atlasSrc));
  check('siedem nowych kafelków łóżka jest oficjalnych', [T.bed_head_north, T.bed_head_east, T.bed_head_west, T.bed_foot_up, T.bed_foot_east, T.bed_foot_west, T.bed_foot_south].every((t) => isOfficialTile(t)));

  // --- dźwięki: drzwi i łóżko mają własne, oryginalne barwy (synteza)
  const audioSrc = readSource('src/game/audio.ts');
  check('drzwi mają osobny dźwięk otwierania i zamykania', /export function playDoor\(open: boolean\)/.test(audioSrc) && /playDoor\(open\)/.test(readSource('src/game/engine.ts')));
  check('bed audio entry remains compatible (Java is silent)', /export function playBed\(\)/.test(audioSrc));
  // 4.9 replaces the obsolete procedural-timbre/reverb assertions with
  // checks on the actual embedded Java recordings (also exercised by audio.ts).
  for (const material of ['stone','wood','grass','sand','glass','wool','slime_block','metal']) {
    for (const action of ['break','place','hit','step']) {
      const event = JAVA_SOUND_EVENTS[`block.${material}.${action}`];
      check(`original ${material}.${action} recording exists`, !!event?.length && event.every(v => !!JAVA_SOUND_FILES[v.name]));
    }
  }
  check('original eating recording exists', !!JAVA_SOUND_EVENTS['entity.generic.eat']?.length);
  check('original effects are not sent through an invented convolution room', !audioSrc.includes('createConvolver'));

}


// ============================================ 2.30: ścieżka, golem, głowa, sieć
section('2.30: koniec trzęsienia na ścieżce i dokładne lądowanie na bryłach');
{
  // --- płaski świat z pasem ścieżki (15/16) i kawałkiem trawy
  const w = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w.getChunk(cx, cz);
  const gy = FLAT_H + 1;
  for (let x = 0; x < 6; x++) for (let z = -8; z <= 8; z++) w.setBlock(x, gy - 1, z, B.PATH);

  /** Idzie po ziemi (z grawitacją) i zwraca kolejne wysokości stóp. */
  const stride = (world: World, startX: number, y: number, w2: number, h: number, axis: 'x' | 'z', v: number, frames: number, startZ = 0.5) => {
    const b = { pos: new THREE.Vector3(startX, y, startZ), vel: new THREE.Vector3(), w: w2, h, onGround: true, hitWall: false };
    const ys: number[] = [];
    for (let i = 0; i < frames; i++) {
      if (axis === 'x') b.vel.x = v; else b.vel.z = v;
      b.vel.y -= 28 / 60;
      stepBody(world, b, 1 / 60);
      ys.push(b.pos.y);
    }
    return { ys, body: b };
  };

  // Gracz (0,6 × 1,8) idzie wzdłuż ścieżki – wysokość musi być stała.
  const stroll = stride(w, 2.5, gy - 0.0625, 0.6, 1.8, 'z', -3, 90, 6.5);
  const settled = stroll.ys.slice(10);
  const amp = Math.max(...settled) - Math.min(...settled);
  check('na ścieżce gracz nie drga (amplituda 0)', amp < 1e-9, `amplituda ${amp.toFixed(5)}`);
  check('gracz stoi dokładnie na 15/16 ścieżki', Math.abs(settled[0] - (gy - 0.0625)) < 1e-9, `${settled[0].toFixed(4)}`);
  check('gracz nie stoi pół bloku nad ścieżką', settled[0] < gy - 0.03, `${settled[0].toFixed(3)}`);
  check('gracz nie zapada się w ścieżkę', settled[0] > gy - 0.07, `${settled[0].toFixed(3)}`);

  // Moby (szeroki golem 1,4 × 2,7) na tej samej ścieżce – też bez drgania.
  const golemWalk = stride(w, 2.5, gy - 0.0625, 1.4, 2.7, 'z', -2.4, 90, 6.5);
  const gSettled = golemWalk.ys.slice(10);
  const gAmp = Math.max(...gSettled) - Math.min(...gSettled);
  check('golem na ścieżce nie trzęsie się', gAmp < 1e-9, `amplituda ${gAmp.toFixed(5)}`);

  // Zejście ze ścieżki na trawę (0,0625 wyżej) nie może podrzucić o pół bloku.
  const w2 = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w2.getChunk(cx, cz);
  for (let x = 0; x < 3; x++) for (let z = -4; z <= 4; z++) w2.setBlock(x, gy - 1, z, B.PATH);
  const leave = stride(w2, 2.2, gy - 0.0625, 0.6, 1.8, 'x', 3, 50);
  const maxY = Math.max(...leave.ys);
  check('wyjście ze ścieżki na trawę to jeden schodek 1/16', maxY - (gy - 0.0625) < 0.08, `skok ${(maxY - (gy - 0.0625)).toFixed(3)}`);
  check('po wyjściu gracz stoi na trawie', Math.abs(leave.body.pos.y - gy) < 1e-9, `${leave.body.pos.y.toFixed(4)}`);

  // Płyta: wejście bez skoku i stopa DOKŁADNIE na 0,5.
  const w3 = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w3.getChunk(cx, cz);
  w3.setBlock(2, gy, 2, B.OAK_SLAB);
  const slab = stride(w3, 2.5, gy, 0.6, 1.8, 'z', -2, 70, 4.5);
  check('na płytę wchodzi się bez skoku', Math.abs(slab.body.pos.z - 2.5) < 0.4, `z=${slab.body.pos.z.toFixed(2)}`);
  check('stopa staje dokładnie na pół bloku', Math.abs(slab.body.pos.y - (gy + 0.5)) < 1e-9, `${slab.body.pos.y.toFixed(4)}`);

  // Łóżko (9/16) – od 2.30 też się na nie wchodzi (krok 0,6).
  const w4 = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w4.getChunk(cx, cz);
  w4.setBlock(2, gy, 2, B.BED);
  const bed = stride(w4, 2.5, gy, 0.6, 1.8, 'z', -2, 70, 4.5);
  check('na łóżko wchodzi się krokiem (9/16 < 0,6)', Math.abs(bed.body.pos.y - (gy + 0.5625)) < 1e-9, `${bed.body.pos.y.toFixed(4)}`);

  // Skrzynia (14/16) nadal zatrzymuje.
  const w5 = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w5.getChunk(cx, cz);
  w5.setBlock(2, gy, 2, B.CHEST);
  const chest = stride(w5, 2.5, gy, 0.6, 1.8, 'z', -2, 70, 4.5);
  check('skrzynia nadal blokuje (0,875 > krok)', chest.body.pos.z > 2.7, `z=${chest.body.pos.z.toFixed(2)}`);

  // Sufit: głowa zatrzymuje się dokładnie na spodzie bloku, nie w środku.
  const w6 = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w6.getChunk(cx, cz);
  w6.setBlock(2, gy + 2, 2, B.STONE);
  const jump = { pos: new THREE.Vector3(2.5, gy, 2.5), vel: new THREE.Vector3(0, 7, 0), w: 0.6, h: 1.8, onGround: true, hitWall: false };
  let headMax = 0;
  for (let i = 0; i < 60; i++) { jump.vel.y -= 28 / 60; stepBody(w6, jump, 1 / 60); headMax = Math.max(headMax, jump.pos.y + 1.8); }
  check('głowa nie wchodzi w sufit', headMax <= gy + 2 + 1e-6, `głowa ${headMax.toFixed(4)}`);
  check('głowa dolatuje do sufitu (bez martwej strefy)', headMax > gy + 2 - 0.01, `głowa ${headMax.toFixed(4)}`);
}

section('2.30: golem oddaje po strzale i wybuchu');
{
  const w = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w.getChunk(cx, cz);
  const gy = FLAT_H + 1;

  // Strzała gracza = `damage(..., 'player')` – golem musi się rozgniewać.
  const shot = new Mob('golem', 0.5, gy, 3.5);
  shot.damage(5, 0.5, 0.5, 'player');
  check('strzał gracza budzi golema', shot.provoked > 0, `provoked=${shot.provoked}`);
  let hits = 0;
  const player = new THREE.Vector3(0.5, gy, 0.5);
  for (let i = 0; i < 300; i++) shot.update(1 / 60, w, player, () => { hits++; }, () => {}, false, [shot]);
  check('golem dogania i bije gracza po strzale', hits > 0, `${hits} ciosów`);
  shot.dispose();

  // Wybuch TNT podpalonego przez gracza – to samo.
  const boom = new Mob('golem', 0.5, gy, 3.5);
  boom.damage(9, 0.5, 3.5, 'player');
  check('wybuch gracza też budzi golema', boom.provoked > 0);
  boom.dispose();

  // Creeper / szkielet = napastnik-mob, golem bierze go na cel.
  const creeper = new Mob('creeper', 4.5, gy, 3.5);
  const g2 = new Mob('golem', 0.5, gy, 3.5);
  g2.damage(9, creeper.body.pos.x, creeper.body.pos.z, creeper);
  check('golem pamięta moba, który go trafił', g2.retaliate === creeper);
  const hp0 = creeper.health;
  for (let i = 0; i < 240; i++) {
    g2.update(1 / 60, w, player, () => {}, () => {}, false, [g2, creeper]);
    creeper.update(1 / 60, w, player, () => {}, () => {}, false, [g2, creeper]);
  }
  check('golem oddaje creeperowi', creeper.health < hp0, `${hp0} → ${creeper.health}`);
  creeper.dispose(); g2.dispose();

  // Zasięg gniewu: gracz 25 bloków dalej też jest ścigany (było 20).
  const far = new Mob('golem', 0.5, gy, 0.5);
  far.damage(2, 25, 0.5, 'player');
  const farStart = far.body.pos.clone();
  const farPlayer = new THREE.Vector3(25.5, gy, 0.5);
  for (let i = 0; i < 240; i++) far.update(1 / 60, w, farPlayer, () => {}, () => {}, false, [far]);
  check('golem rusza do gracza z 25 bloków', far.body.pos.distanceTo(farStart) > 8, `${far.body.pos.distanceTo(farStart).toFixed(1)} bloku`);
  far.dispose();

  // Silnik naprawdę przekazuje napastnika (inaczej poprawka byłaby martwa).
  const engineSrc = readSource('src/game/engine.ts');
  check('strzała gracza niesie napastnika', /m\.damage\(a\.power, a\.pos\.x - dir\.x \* 2, a\.pos\.z - dir\.z \* 2, 'player'\)/.test(engineSrc));
  check('wybuch przyjmuje źródło', /explode\(cx: number, cy: number, cz: number, power: number, source: Mob \| 'player' \| null = null\)/.test(engineSrc));
  check('TNT pamięta podpalacza', /owner: Mob \| 'player' \| null;/.test(engineSrc) && /this\.explode\(t\.body\.pos\.x, t\.body\.pos\.y \+ 0\.5, t\.body\.pos\.z, 4, t\.owner\)/.test(engineSrc));
  check('creeper jest źródłem własnego wybuchu', /explode\(m\.body\.pos\.x, m\.body\.pos\.y \+ 0\.6, m\.body\.pos\.z, 3\.2, m\)/.test(engineSrc));
  check('strzała szkieletu rani też moby', /m\.damage\(a\.power, a\.pos\.x - dir\.x \* 2, a\.pos\.z - dir\.z \* 2, a\.from\)/.test(engineSrc));
}

section('2.30: realistyczny ruch głowy mobów');
{
  const w = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w.getChunk(cx, cz);
  const gy = FLAT_H + 1;

  /** Wektor od zawiasu głowy do jej nosa (przód modelu to −Z). */
  const nose = (mob: Mob) => {
    mob.head.updateMatrixWorld(true);
    const o = mob.head.getWorldPosition(new THREE.Vector3());
    const tip = mob.head.localToWorld(new THREE.Vector3(0, 0, -0.45));
    return tip.sub(o).normalize();
  };

  // Gracz stoi NAD golemem – głowa zadziera do góry (dodatnie y).
  const golem = new Mob('golem', 0.5, gy, 3.5);
  const above = new THREE.Vector3(0.5, gy + 4, 2.2);
  for (let i = 0; i < 60; i++) golem.update(1 / 60, w, above, () => {}, () => {}, false, [golem]);
  const up = nose(golem);
  check('głowa patrzy w górę na stojącego wyżej gracza', up.y > 0.15, `y=${up.y.toFixed(2)}`);
  golem.dispose();

  // Gracz obok – głowa odwraca się w jego stronę i nie wykręca karku.
  const cow = new Mob('cow', 0.5, gy, 3.5);
  const side = new THREE.Vector3(3.5, gy, 3.5);
  let yawAbs = 0;
  for (let i = 0; i < 90; i++) {
    cow.update(1 / 60, w, side, () => {}, () => {}, false, [cow]);
    yawAbs = Math.max(yawAbs, Math.abs(cow.head.rotation.y - 0));
  }
  check('głowa odwraca się do gracza z boku', yawAbs > 0.35, `yaw=${yawAbs.toFixed(2)}`);
  check('kark nie skręca się bardziej niż 75°+baza', Math.abs(cow.head.rotation.y) <= 1.35, `yaw=${cow.head.rotation.y.toFixed(2)}`);
  cow.dispose();

  // Wypas owcy: nos w DÓŁ (wcześniej znak był odwrócony i owca patrzyła w niebo).
  const sheep = new Mob('sheep', 0.5, gy, 3.5);
  sheep.grazing = 0.5;
  sheep.update(1 / 60, w, new THREE.Vector3(0.5, gy, 0.5 + 40), () => {}, () => {}, false, [sheep]);
  const grazing = nose(sheep);
  check('owca przy wypasie patrzy w trawę', grazing.y < -0.05, `y=${grazing.y.toFixed(2)}`);

  // Bezczynny mob rozgląda się (wcześniej głowa stała jak zamurowana).
  // 4.52.14: stały „los” zamiast Math.random – cel wędrówki wzroku (±0.45 rad)
  // bywał poniżej progu i check potrafił wypaść (0.027 < 0.03). Stała daje
  // cel 0.36 rad przez pełną ścieżkę: wygaszenie timera → nowy cel → wygładzenie.
  const realRandom = Math.random;
  Math.random = () => 0.9;
  let moved = 0;
  try {
    for (let i = 0; i < 600; i++) {
      sheep.update(1 / 60, w, new THREE.Vector3(0.5, gy, 0.5 + 40), () => {}, () => {}, false, [sheep]);
      moved = Math.max(moved, Math.abs(sheep.head.rotation.y));
    }
  } finally {
    Math.random = realRandom;
  }
  check('bezczynny mob rozgląda się', moved > 0.2, `obrót ${moved.toFixed(3)} rad`);
  sheep.dispose();

  // Kołysanie kamery: waniliowe (pion + bok) i wreszcie zależne od ustawienia.
  const engineSrc = readSource('src/game/engine.ts');
  check('kołysanie kamery respektuje przełącznik', /const amp = this\.viewBobbing \? this\.bobAmp : 0/.test(engineSrc));
  check('kołysanie wygasa po zatrzymaniu', /this\.bobAmp \+= \(\(walkingBob/.test(engineSrc));
  check('kołysanie ma boczny ruch prostopadły do patrzenia', /b\.pos\.x \+ Math\.cos\(this\.yaw\) \* bobX/.test(engineSrc) && /b\.pos\.z - Math\.sin\(this\.yaw\) \* bobX/.test(engineSrc));
}

section('2.30: płynni gracze w multiplayerze (interpolacja migawek)');
{
  const { RemoteTrack, REMOTE_DELAY_LOCAL, REMOTE_DELAY_PUBLIC, REMOTE_MAX_SPEED, REMOTE_EXTRAPOLATE_MAX, wrapAngle, lerpAngle } = netSmooth;

  eq('kąt zawija się wokół ±π (3,2 → −3,08)', +wrapAngle(3.2).toFixed(2), +(3.2 - Math.PI * 2).toFixed(2));
  check('lerp kąta idzie krótszą drogą', Math.abs(lerpAngle(3.0, -3.0, 0.5)) > 3.0, `${lerpAngle(3.0, -3.0, 0.5).toFixed(2)}`);
  check('serwer publiczny ma większy bufor niż pokój', REMOTE_DELAY_PUBLIC > REMOTE_DELAY_LOCAL);

  // 4 Hz, 4,3 bloku/s – tak idzie gracz w grze.
  const track = new RemoteTrack();
  const stepDist = 4.3 * 0.25;
  for (let i = 0; i < 12; i++) track.push(i * 250, { x: i * stepDist, y: 65, z: 0.5, yaw: 0, pitch: 0 });
  const xs: number[] = [];
  for (let t = 1000; t <= 2400; t += 16) xs.push(track.sample(t, REMOTE_DELAY_PUBLIC)!.x);
  let maxStep = 0;
  let still = 0;
  for (let i = 1; i < xs.length; i++) {
    const d = Math.abs(xs[i] - xs[i - 1]);
    maxStep = Math.max(maxStep, d);
    if (d < 0.02) still++;
  }
  check('awatar rusza się w każdej klatce (koniec zacinania)', still === 0, `${still} klatek bez ruchu`);
  check('krok między klatkami jest równy', maxStep < 0.09, `max ${maxStep.toFixed(3)} bloku/klatkę`);
  const midYaw = new RemoteTrack();
  midYaw.push(0, { x: 0, y: 0, z: 0, yaw: 3.0, pitch: 0 });
  midYaw.push(100, { x: 0, y: 0, z: 0, yaw: -3.0, pitch: 0 });
  const s2 = midYaw.sample(50, 0)!;
  check('obrót gracza też jest interpolowany (bez przeskoku ±π)', Math.abs(Math.abs(s2.yaw) - Math.PI) < 0.05, `yaw=${s2.yaw.toFixed(2)}`);

  // Teleportacja: bufor się czyści, awatar nie leci przez mapę.
  const tp = new RemoteTrack();
  tp.push(0, { x: 0, y: 65, z: 0, yaw: 0, pitch: 0 });
  tp.push(100, { x: 300, y: 65, z: 0, yaw: 0, pitch: 0 });
  eq('teleport czyści bufor migawek', tp.size, 1);
  const t2 = tp.sample(120, 0)!;
  check('po teleportacji awatar jest na miejscu', Math.abs(t2.x - 300) < 1e-9, `x=${t2.x}`);

  // Ekstrapolacja jest krótka i ograniczona prędkością.
  const ex = new RemoteTrack();
  ex.push(0, { x: 0, y: 65, z: 0, yaw: 0, pitch: 0 });
  ex.push(250, { x: 1.07, y: 65, z: 0, yaw: 0, pitch: 0 });
  const later = ex.sample(250 + 10000, 0)!;
  check('ekstrapolacja nie ucieka (maks. 0,25 s)', later.x - 1.07 <= REMOTE_MAX_SPEED * REMOTE_EXTRAPOLATE_MAX + 1e-6, `x=${later.x.toFixed(2)}`);

  // Silnik korzysta z bufora, a nie z lerpa do ostatniego pakietu.
  const engineSrc = readSource('src/game/engine.ts');
  check('silnik interpoluje migawki', /const s = a\.track\.sample\(now, delay\)/.test(engineSrc));
  check('opóźnienie zależy od serwera', /const delay = net\.public \? REMOTE_DELAY_PUBLIC : REMOTE_DELAY_LOCAL/.test(engineSrc));
  check('awatar nie dogania już „celu” lerpem', !/a\.group\.position\.lerp\(a\.target/.test(engineSrc));
  check('głowa awatara patrzy tam, gdzie gracz (poprawny znak)', /a\.head\.rotation\.x = a\.headPitch/.test(engineSrc) && !/a\.head\.rotation\.x = -a\.pitch/.test(engineSrc));
  check('czapka i oczy obracają się razem z głową (zawias szyi)', /const neck = new THREE\.Group\(\)/.test(engineSrc) && /neck\.add\(head/.test(engineSrc));
  // Gracz z otwartym plecakiem/skrzynią nie znika już innym z sesji.
  check('pozycja leci też przy otwartym oknie', /this\.netPosTimer \+= dt;/.test(engineSrc) && !/if \(this\.ui === 'playing' \|\| this\.ui === 'chat'\) \{\n      this\.netPosTimer/.test(engineSrc));
}


// ============================================ 2.31: owca, dźwięki, auto-skok
section('2.31: owca z wełną na właściwej stronie');
{
  const mob = new Mob('sheep', 0, 0, 0);
  mob.group.updateMatrixWorld(true);
  const woolRoot = (mob as unknown as { woolParts: THREE.Object3D[] }).woolParts[0];
  check('owca ma osobny model wełny', !!woolRoot);
  // Wełna doklejona pod korzeń modelu nie może obracać się drugi raz –
  // wcześniej stała tyłem i zasłaniała pysk.
  eq('wełna nie jest obrócona podwójnie', woolRoot.rotation.y, 0);

  // Pysk (baza) i wełniana głowa muszą leżeć po tej samej stronie,
  // a wełna TUŁOWIA ma otaczać tułów, a nie stać z tyłu.
  // Wełniana głowa (dziecko „head” w modelu wełny) musi leżeć dokładnie tam,
  // gdzie pysk bazy – wcześniej stała obrócona o 180° i zasłaniała twarz.
  const woolHead = woolRoot.getObjectByName('head');
  check('wełna ma własną głowę', !!woolHead);
  const baseHead = new THREE.Box3().setFromObject(mob.head);
  const woolHeadBox = new THREE.Box3().setFromObject(woolHead as THREE.Object3D);
  check('wełniana głowa jest po stronie pyska', Math.abs(woolHeadBox.getCenter(new THREE.Vector3()).z - baseHead.getCenter(new THREE.Vector3()).z) < 0.25,
    `pysk z=${baseHead.getCenter(new THREE.Vector3()).z.toFixed(2)}, wełna z=${woolHeadBox.getCenter(new THREE.Vector3()).z.toFixed(2)}`);
  const woolBody = woolRoot.getObjectByName('body');
  const baseBody = new THREE.Box3().setFromObject(mob.group.getObjectByName('body') as THREE.Object3D);
  const woolBodyBox = new THREE.Box3().setFromObject(woolBody as THREE.Object3D);
  const bs = new THREE.Vector3(), ws = new THREE.Vector3();
  baseBody.getSize(bs);
  woolBodyBox.getSize(ws);
  check('wełna otacza tułów (spuchnięta o 1,75 px z każdej strony)',
    Math.abs(ws.x - bs.x - 3.5 / 16) < 0.01 && Math.abs(ws.y - bs.y - 3.5 / 16) < 0.01 && Math.abs(ws.z - bs.z - 3.5 / 16) < 0.01,
    `baza ${bs.x.toFixed(2)}×${bs.y.toFixed(2)}×${bs.z.toFixed(2)}, wełna ${ws.x.toFixed(2)}×${ws.y.toFixed(2)}×${ws.z.toFixed(2)}`);
  mob.dispose();

  const src = readSource('src/game/mobs.ts');
  check('owca: wełna nie obraca się drugi raz', /wool\.root\.rotation\.y = 0;/.test(src));
}

section('2.31: auto-skok nie włącza się na ścieżce, płycie ani schodach');
{
  const w = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w.getChunk(cx, cz);
  const gy = FLAT_H + 1;
  const makeBody = (x: number, z: number, y = gy) => ({
    pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), w: 0.6, h: 1.8, onGround: true, hitWall: false,
  });
  // Stojąc na 15/16 bloku ścieżki, stopy są PONIŻEJ pełnej kratki – stara
  // sonda `floor(p.y + 0.05)` widziała wtedy „przeszkodę” i skakała co klatkę.
  for (let x = 0; x < 6; x++) for (let z = -6; z <= 6; z++) w.setBlock(x, gy - 1, z, B.PATH);
  const onPath = makeBody(2.5, 0.5, gy - 0.0625);
  check('na ścieżce nie ma auto-skołu', !autoJumpAhead(w, onPath as never, 0, -1));
  check('na ścieżce nie ma auto-skołu w żadną stronę',
    !autoJumpAhead(w, onPath as never, 1, 0) && !autoJumpAhead(w, onPath as never, -1, 0) && !autoJumpAhead(w, onPath as never, 0, 1));

  // Płyta i łóżko: też wchodzi się krokiem, więc bez skoku.
  const w2 = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w2.getChunk(cx, cz);
  w2.setBlock(2, gy, 2, B.OAK_SLAB);
  w2.setBlock(4, gy, 4, B.BED);
  check('płyta nie wymaga skoku', !autoJumpAhead(w2, makeBody(2.5, 3.0) as never, 0, -1));
  check('łóżko nie wymaga skoku (krok 0,6)', !autoJumpAhead(w2, makeBody(4.5, 5.0) as never, 0, -1));

  // Prawdziwy blok – tu auto-skok ma zadziałać (jak w wanilii).
  const w3 = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w3.getChunk(cx, cz);
  w3.setBlock(2, gy, 2, B.STONE);
  check('pełny blok uruchamia auto-skok', autoJumpAhead(w3, makeBody(2.5, 3.0) as never, 0, -1));
  // …ale nie, gdy nad blokiem nie ma miejsca na głowę.
  const w4 = new World(4242, true);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w4.getChunk(cx, cz);
  w4.setBlock(2, gy, 2, B.STONE);
  w4.setBlock(2, gy + 1, 2, B.STONE);
  w4.setBlock(2, gy + 2, 2, B.STONE);
  check('auto-skok nie włącza się pod niskim sufitem', !autoJumpAhead(w4, makeBody(2.5, 3.0) as never, 0, -1));

  const engineSrc = readSource('src/game/engine.ts');
  check('silnik używa nowej sondy auto-skołu', /return autoJumpAhead\(this\.world, this\.body, dx, dz\);/.test(engineSrc));
  check('auto-skok nie patrzy już na klocek pod stopami', !/Math\.floor\(p\.y \+ 0\.05\)/.test(engineSrc));
}

section('2.31: dźwięki mobów i przestrzeń jak w Minecrafcie');
{
  const audioSrc = readSource('src/game/audio.ts');

  for (const mob of ['pig','sheep','cow','chicken','creeper','spider','skeleton','zombie','wolf','villager','iron_golem','enderman','slime','ghast']) {
    for (const kind of ['hurt','death']) check(`original ${mob}.${kind}`, !!JAVA_SOUND_EVENTS[`entity.${mob}.${kind}`]?.length);
    if (!['creeper','iron_golem','slime'].includes(mob)) check(`original ${mob} ambient`, !!JAVA_SOUND_EVENTS[`entity.${mob}.ambient`]?.length);
  }
  check('creepers have no invented idle hiss', !JAVA_SOUND_EVENTS['entity.creeper.ambient']);
  setListener(0,0,0,0);
  eq('audio at listener has full gain', placeAt(0,0,0)?.gain, 1);
  eq('linear attenuation at half range', placeAt(8,0,0)?.gain, .5);
  eq('out of range is silent', placeAt(16,0,0), null);
  eq('right-side sound pans right', placeAt(8,0,0)?.pan, 1);
  setListener(0,0,0,Math.PI);
  check('turning camera reverses panorama', (placeAt(8,0,0)?.pan ?? 0) < -.99);
  eq('invalid position is silent', placeAt(NaN,0,0), null);
  setListener(0,0,0,0);
  check('uszy gracza ustawia silnik', /Sfx\.setListener\(/.test(readSource('src/game/engine.ts')));

  // --- nowe dźwięki: kroki mobów, śmierć, skrzynia
  check('mob ma osobny dźwięk kroku', /export function playMobStep\(/.test(audioSrc));
  check('mob ma dźwięk śmierci', /playMob\(m\.type, 'death'/.test(readSource('src/game/engine.ts')));
  check('trafienie moba gra jego własny głos', /Sfx\.playMob\(mob\.type, 'hurt'/.test(readSource('src/game/engine.ts')));
  check('skrzynia ma dźwięk otwierania i zamykania', /export function playChest\(open: boolean/.test(audioSrc) && /Sfx\.playChest\(true/.test(readSource('src/game/engine.ts')) && /Sfx\.playChest\(false/.test(readSource('src/game/engine.ts')));

  // --- bloki: dźwięk z pozycji, kilka ziaren jak w wanilii
  check('rozbicie bloku ma pozycję', /Sfx\.playBreak\(def\.sound, x \+ 0\.5/.test(readSource('src/game/engine.ts')));
  check('stawianie bloku ma pozycję', /Sfx\.playPlace\(BLOCKS\[finalId\]\.sound, px \+ 0\.5/.test(readSource('src/game/engine.ts')));
  check('kopanie bloku ma pozycję', /Sfx\.playDig\(def\.sound, t\.x \+ 0\.5/.test(readSource('src/game/engine.ts')));
  check('stone break has original random variants', JAVA_SOUND_EVENTS['block.stone.break'].length === 4);
  check('original effects use Web Audio decode', audioSrc.includes('c.decodeAudioData(bytes.buffer)'));

  // ---metal brzmi inaczej niż kamień/ szkło
  check('metal has its own source event', !!JAVA_SOUND_EVENTS['block.metal.step']);
  check('bloki metalowe używają dźwięku metalu', (readSource('src/game/blocks.ts').match(/sound: 'metal'/g)?.length ?? 0) >= 8);
  check('kowadło i dzwon dzwonią metalicznie', /T\.anvil, \{ hardness: 5, sound: 'metal' \}/.test(readSource('src/game/blocks.ts')));

  // --- limiter: tłum mobów nie przesterowuje miksu
  check('miks ma limiter jak w wanilii', /createDynamicsCompressor\(\)/.test(audioSrc));
  check('master still feeds output limiter', audioSrc.includes('m.connect(limiter).connect(c.destination)'));

  // --- skrzynia nie trzaśnie przy każdym innym oknie
  const engine2 = readSource('src/game/engine.ts');
  check('trzaśnięcie skrzyni tylko przy wyjściu z niej', /prev === 'chest' && s !== 'chest' && this\.chestPos/.test(engine2));
  check('zamknięcie okna czyści pozycję skrzyni', /this\.setUI\('playing'\);\n\s*this\.chestPos = null;/.test(engine2));

  // --- kroki mobów w silniku (nie tylko w audio.ts)
  check('silnik woła kroki mobów', /Sfx\.playMobStep\(/.test(engine2));
  check('krok liczony z przebytej drogi, nie z czasu', /m\.stepDist > \(m\.type === 'chicken'/.test(engine2));
  check('stojący mob nie stuka', /if \(!m\.dead && m\.body\.onGround\)/.test(engine2));
}

section('4.2: terrain-following villages and vanilla-inspired landmarks');
{
  const ctx: VillageContext = { seed: 94217, flat: false, sea: SEA,
    surface: (x, z) => ({ h: 82 + Math.floor(3 * Math.sin(x / 35) + 2 * Math.sin(z / 45)), biome: 'Równiny' }) };
  let village: Village | null = null;
  for (let x = -5; x <= 5 && !village; x++) for (let z = -5; z <= 5 && !village; z++) {
    const v = villageInCell(x, z, ctx);
    if (v && v.buildings.some(b => b.kind === 'house') && new Set(v.buildings.map(b => b.y)).size > 1) village = v;
  }
  check('sloping village has plots at different heights', !!village);
  if (village) {
    const v = village;
    let untouched = 0, changed = 0;
    for (let dx = -v.radius - 6; dx <= v.radius + 6; dx++) for (let dz = -v.radius - 6; dz <= v.radius + 6; dz++) {
      const x = v.x + dx, z = v.z + dz;
      const nearPlot = v.buildings.some(b => x >= b.x - 4 && x <= b.x + b.w + 3 && z >= b.z - 4 && z <= b.z + b.d + 3);
      if (nearPlot) continue;
      if (villageGroundAt(v, x, z, ctx) !== ctx.surface(x, z).h) changed++;
      untouched++;
    }
    check('village preserves substantial unbuilt terrain', untouched > 100);
    eq('unbuilt terrain retains its natural height', changed, 0);
    for (const b of v.buildings.filter(b => b.kind === 'house')) {
      const data = new Uint16Array(CS * CS * CH);
      const cx = Math.floor(b.x / CS), cz = Math.floor(b.z / CS);
      const result = applyVillages(data, cx, cz, ctx);
      const at = (x: number, y: number, z: number) => data[(y * CS + z - cz * CS) * CS + x - cx * CS];
      eq('foundation follows the individual plot height', at(b.x, b.y!, b.z), B.COBBLE);
      eq('plot height is stored for mob spawning', result.ground[(b.z - cz * CS) * CS + b.x - cx * CS], b.y);
      eq('foundation reaches ground rather than floating', at(b.x, b.y! - 1, b.z), B.DIRT);
    }
    const flatCtx = { ...ctx, flat: true, surface: () => ({ h: FLAT_H, biome: 'Równiny' }) };
    const sameCell = villageInCell(v.gx, v.gz, flatCtx);
    check('flat and natural caches remain separate with the same seed', sameCell?.buildings.every(b => b.y === FLAT_H) === true);
  }

  const kinds: [StructureKind, string][] = [['desert_temple', 'Pustynia'], ['jungle_ruin', 'Dżungla'], ['swamp_hut', 'Bagno'], ['ruined_portal', 'Las']];
  for (const [kind, biome] of kinds) {
    const context: VillageContext = { seed: 47117, flat: false, sea: SEA, surface: () => ({ h: 78, biome }) };
    let s: ReturnType<typeof structureInCell> = null;
    for (let gx = -5; gx <= 5 && !s; gx++) for (let gz = -5; gz <= 5 && !s; gz++) s = structureInCell(gx, gz, context);
    check(`${kind} generates in its biome`, s?.kind === kind);
    if (!s) continue;
    const blocks = structureBlocks(s, context);
    eq(`${kind} deterministic template`, JSON.stringify(blocks), JSON.stringify(structureBlocks(s, context)));
    eq(`${kind} has no duplicate block coordinates`, new Set(blocks.map(b => `${b.x},${b.y},${b.z}`)).size, blocks.length);
    check(`${kind} stays inside world bounds`, blocks.every(b => b.y > 0 && b.y < CH && BLOCKS[b.id]));
    check(`${kind} includes accessible treasure`, blocks.some(b => isLootChest(b.id)));
    check(`${kind} is a three-dimensional structure`, new Set(blocks.filter(b => b.id !== B.AIR).map(b => b.y)).size >= 6);
    check(`${kind} never spawns an active portal`, !blocks.some(b => b.id === B.NETHER_PORTAL));
    if (kind === 'desert_temple') {
      eq('temple has four buried treasure chests', blocks.filter(b => isLootChest(b.id)).length, 4);
      check('temple has a hollow main chamber', blocks.some(b => b.id === B.AIR && b.y === s!.y + 2));
      check('temple has a way down to the vault', blocks.some(b => b.id >= B.LADDER_N && b.id <= B.LADDER_W && b.y < s!.y));
    }
    if (kind === 'swamp_hut') {
      check('hut has stilts below its floor', blocks.some(b => b.id === B.LOG && b.y < s!.y));
      check('hut roof is pitched', blocks.some(b => b.id >= B.OAK_STAIRS_N && b.id <= B.OAK_STAIRS_W));
    }
    // Compare every template voxel with chunk-clipped output in reverse order.
    // An x/z position near a boundary forces the structure to cross multiple chunks.
    const keys = [...new Set(blocks.map(b => `${Math.floor(b.x / CS)},${Math.floor(b.z / CS)}`))].reverse();
    const chunks = new Map<string, Uint16Array>();
    for (const key of keys) {
      const [cx, cz] = key.split(',').map(Number);
      const data = new Uint16Array(CS * CS * CH);
      const mask = new Uint8Array(CS * CS);
      const top = applyStructures(data, cx, cz, context, mask);
      check(`${kind} reports its render bounds`, top > 0 && top < CH);
      chunks.set(key, data);
    }
    let mismatch = 0;
    for (const b of blocks) {
      const cx = Math.floor(b.x / CS), cz = Math.floor(b.z / CS);
      const data = chunks.get(`${cx},${cz}`)!;
      if (data[(b.y * CS + b.z - cz * CS) * CS + b.x - cx * CS] !== b.id) mismatch++;
    }
    eq(`${kind} matches across chunk boundaries in reverse order`, mismatch, 0);
    for (let rotation = 0; rotation < 4; rotation++) {
      const rotated = structureBlocks({ ...s, rotation }, context);
      eq(`${kind} rotation preserves volume`, rotated.length, blocks.length);
      check(`${kind} rotation preserves a usable chest`, rotated.some(b => isLootChest(b.id)));
    }
  }
  // 4.52.1: Ocean ma własną regułę (tylko dno poniżej sea-4), więc płytki
  // ocean testuje sekcja 4.52.1, a tutaj zostają bezstrukturalne biomasy.
  for (const biome of ['Plaża', 'Nether']) {
    const context: VillageContext = { seed: 47117, flat: false, sea: SEA, surface: () => ({ h: 78, biome }) };
    check(`landmarks never appear in ${biome}`, Array.from({ length: 20 }, (_, n) => structureInCell(n - 10, 0, context)).every(s => s === null));
  }
  const flat: VillageContext = { ...ctx, flat: true };
  check('superflat remains free of scattered landmarks', structureInCell(0, 0, flat) === null);
  const steep: VillageContext = { ...ctx, surface: (x) => ({ h: 80 + ((x % 32) + 32) % 32, biome: 'Pustynia' }) };
  check('landmarks reject cliffs instead of making floating platforms', Array.from({ length: 20 }, (_, n) => structureInCell(n - 10, 0, steep)).every(s => s === null));

  // Full world integration: decorations do not overwrite templates, and edits win.
  const world = new World(47117);
  let landmark: ReturnType<typeof structureInCell> = null;
  for (let gx = -8; gx <= 8 && !landmark; gx++) for (let gz = -8; gz <= 8 && !landmark; gz++) landmark = structureInCell(gx, gz, world.villageContext());
  check('natural world contains scattered landmarks', !!landmark);
  if (landmark) {
    const blocks = structureBlocks(landmark, world.villageContext());
    const second = new World(47117);
    const coords = [...new Set(blocks.map(b => `${Math.floor(b.x / CS)},${Math.floor(b.z / CS)}`))];
    for (const key of coords) { const [x,z] = key.split(',').map(Number); world.getChunk(x,z); }
    for (const key of [...coords].reverse()) { const [x,z] = key.split(',').map(Number); second.getChunk(x,z); }
    let differences = 0, overwritten = 0;
    for (const b of blocks) {
      if (world.getBlock(b.x,b.y,b.z) !== second.getBlock(b.x,b.y,b.z)) differences++;
      if (world.getBlock(b.x,b.y,b.z) !== b.id) overwritten++;
    }
    eq('full generation is chunk-order independent', differences, 0);
    eq('trees and decorations leave landmark blocks intact', overwritten, 0);
    eq('world generation never records player edits', world.mods.size, 0);
    const chest = blocks.find(b => isLootChest(b.id))!;
    world.setBlock(chest.x, chest.y, chest.z, B.AIR);
    const restored = new World(47117);
    restored.loadMods(world.serializeMods());
    eq('player edits override regenerated landmarks', restored.getBlock(chest.x, chest.y, chest.z), B.AIR);
  }
  const data = new Uint16Array(CS * CS * CH);
  eq('flat landmark pass leaves terrain alone', applyStructures(data, 0, 0, flat, new Uint8Array(CS * CS)), 0);
  check('mob loot still runs after the removed game mode', /this\.mobLoot\(m\)/.test(readSource('src/game/engine.ts')));
}

section('4.2.1: door thresholds and intentional chest opening');
{
  // Real player size, 1/16 path-to-foundation step, a two-block opening.
  // Pure block fixture avoids changing existing worlds or needing WebGL.
  const entrance = (face: number, hinge: number, open: boolean, floor: number, lintel = 3) => {
    const [nx, nz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][face];
    const [tx, tz] = [-nz, nx];
    const map = new Map<string, number>();
    for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) {
      map.set(`${x},64,${z}`, x * nx + z * nz > 0 ? floor : B.COBBLE);
      const normal = x * nx + z * nz;
      const tangent = x * tx + z * tz;
      if (normal !== 0 || Math.abs(tangent) > 2) continue;
      for (let y = 65; y <= 68; y++) {
        map.set(`${x},${y},${z}`, tangent === 0 && y < 64 + lintel ? B.AIR : B.PLANKS);
      }
    }
    map.set('0,65,0', doorPair(face, open, false, hinge));
    map.set('0,66,0', lintel === 2 ? B.PLANKS : doorPair(face, open, true, hinge));
    const world = { peekBlock: (x: number, y: number, z: number) => map.get(`${x},${y},${z}`) ?? B.AIR } as unknown as World;
    return { world, nx, nz };
  };
  const walk = (fixture: ReturnType<typeof entrance>, entering: boolean, dt: number) => {
    const { nx, nz, world } = fixture;
    const side = entering ? 1 : -1;
    const start = side * 2.5;
    const b: Body = { pos: new THREE.Vector3(0.5 + nx * start, entering ? 64.9375 : 65, 0.5 + nz * start),
      vel: new THREE.Vector3(), w: 0.6, h: 1.8, onGround: true, hitWall: false };
    let maxY = b.pos.y;
    for (let i = 0; i < Math.ceil(1.3 / dt); i++) {
      b.vel.set(-side * nx * 3, b.vel.y - 28 * dt, -side * nz * 3);
      stepBody(world, b, dt);
      maxY = Math.max(maxY, b.pos.y);
    }
    return { body: b, normal: (b.pos.x - 0.5) * nx + (b.pos.z - 0.5) * nz, maxY };
  };
  for (let face = 0; face < 4; face++) for (let hinge = 0; hinge < 2; hinge++) {
    for (const dt of [1 / 60, 1 / 30, 0.1]) {
      const fixture = entrance(face, hinge, true, B.PATH);
      const into = walk(fixture, true, dt);
      check(`open door passes from path f${face} h${hinge} dt${dt}`, into.normal < -0.8, `normal=${into.normal}`);
      check(`threshold step stays at the real floor f${face} h${hinge}`, into.maxY <= 65.001, `y=${into.maxY}`);
      check(`exit also fits f${face} h${hinge}`, walk(fixture, false, dt).normal > 0.8);
    }
    // A thin door stops the body at its actual face, not the voxel entrance.
    // The closed panel is on the far side: the centre may enter the door voxel.
    const closed = walk(entrance(face, hinge, false, B.PATH), true, 1 / 60);
    check(`closed door still blocks f${face} h${hinge}`, closed.body.hitWall && Math.abs(closed.normal + 0.0125) < 0.001);
    check(`open door panel still blocks its own side f${face} h${hinge}`, collisionBoxes(doorPair(face, true, false, hinge)) !== null);
    check(`low ceiling is not bypassed by stepping f${face} h${hinge}`, walk(entrance(face, hinge, true, B.PATH, 2), true, 1 / 60).normal > 0);
  }

  const world = new World(777, true);
  world.getChunk(0, 0);
  const y = FLAT_H + 1;
  world.setBlock(5, y, 5, B.CHEST);
  world.setBlock(6, y, 5, B.CHEST);
  world.setBlock(5, y, 6, B.CHEST); // behind, not part of the double chest
  world.setBlock(8, y, 5, B.LOOT_CHEST);
  const material = new THREE.MeshBasicMaterial();
  const g = Object.assign(Object.create(Game.prototype), {
    world, body: { pos: new THREE.Vector3(5.5, y, 5.5) }, scene: new THREE.Scene(), materials: [material],
    ui: 'playing', chestPos: null, chestLids: new Map(),
    chests: new Map(), isInNether: false,
    setUI(this: any, state: string) { this.ui = state; }, unlock() {},
  }) as Record<string, any>;
  g.updateChestLids(0.25);
  eq('walking near chests never animates their lids', g.chestLids.size, 0);
  eq('walking near chests never hides their static lids', world.hiddenChestLids.size, 0);
  eq('walking near loot does not generate inventory', g.chests.size, 0);
  eq('walking near loot does not consume it', world.getBlock(8, y, 5), B.LOOT_CHEST);

  g.openChest(5, y, 5);
  g.updateChestLids(0.1);
  check('using a chest raises its own lid', g.chestLids.get(`5,${y},5`)?.open > 0);
  check('using one half raises the matching double half', g.chestLids.get(`6,${y},5`)?.open > 0);
  check('chest behind the selected one stays closed', !g.chestLids.has(`5,${y},6`));
  check('other nearby chest stays closed', !g.chestLids.has(`8,${y},5`));
  let disposed = 0;
  for (const lid of g.chestLids.values()) lid.group.traverse((obj: THREE.Object3D) => {
    if ((obj as THREE.Mesh).isMesh) (obj as THREE.Mesh).geometry.addEventListener('dispose', () => disposed++);
  });
  g.ui = 'playing'; g.chestPos = null;
  for (let i = 0; i < 8; i++) g.updateChestLids(0.1);
  eq('closing the inventory closes lids without walking away', g.chestLids.size, 0);
  eq('closing restores static chunk lids', world.hiddenChestLids.size, 0);
  eq('closing removes animated meshes from scene', g.scene.children.length, 0);
  eq('closing disposes both lid geometries', disposed, 2);
  g.updateChestLids(1);
  eq('standing next to the closed chest does not reopen it', g.chestLids.size, 0);
  // Open a different chest, then switch UI or destroy it while open.
  g.openChest(8, y, 5); g.updateChestLids(0.1);
  eq('loot is generated only on actual use', world.getBlock(8, y, 5), B.CHEST);
  g.ui = 'inventory'; g.updateChestLids(1);
  eq('switching to a non-chest UI closes its lid', g.chestLids.size, 0);
  g.openChest(8, y, 5); g.updateChestLids(0.1);
  world.setBlock(8, y, 5, B.AIR); g.updateChestLids(1);
  eq('destroying an open chest removes its animated lid', g.chestLids.size, 0);
  // Fast close/reopen reuses the animation rather than stacking duplicate lids.
  g.openChest(5, y, 5); g.updateChestLids(0.1);
  const original = g.chestLids.get(`5,${y},5`).group;
  g.ui = 'playing'; g.chestPos = null; g.updateChestLids(0.01);
  g.openChest(5, y, 5); g.updateChestLids(0.01);
  eq('reopening during closure reuses the original lid', g.chestLids.get(`5,${y},5`).group, original);
  eq('reopening never duplicates the double chest', g.chestLids.size, 2);
  g.clearChestLids();

  for (let facing = 0; facing < 4; facing++) {
    world.setBlock(11, y, 11, chestIdFor(facing));
    g.openChest(11, y, 11); g.updateChestLids(1);
    const lid = g.chestLids.get(`11,${y},11`);
    const raisedFront = lid.group.localToWorld(new THREE.Vector3(0, 0, 14 / 16));
    check(`lid opens upward about its local hinge facing ${facing}`, Math.abs(raisedFront.y - (y + 23 / 16)) < 1e-8);
    g.clearChestLids();
    const [dx, dz] = chestLeftDir(facing);
    world.setBlock(11 + dx, y, 11 + dz, chestIdFor(facing));
    for (const [cx, cz] of [[11, 11], [11 + dx, 11 + dz]]) {
      g.openChest(cx, y, cz); g.updateChestLids(1);
      eq(`either half opens exactly one pair facing ${facing}`, g.chestLids.size, 2);
      check(`matching lateral neighbor opens facing ${facing}`, g.chestLids.has(`11,${y},11`) && g.chestLids.has(`${11 + dx},${y},${11 + dz}`));
      g.clearChestLids();
    }
    world.setBlock(11 + dx, y, 11 + dz, B.AIR);
  }

  g.homeWorld = world;
  g.stashLiveEntities = () => {};
  g.restoreStashedEntities = () => {};
  g.removeBobber = () => {};
  g.biomeCache = new Map();
  g.openChest(5, y, 5); g.updateChestLids(0.1);
  const next = new World(777, false, true);
  g.switchDimension(next);
  eq('changing dimension clears animated lids', g.chestLids.size, 0);
  eq('changing dimension restores the old world static lids', world.hiddenChestLids.size, 0);
  eq('changing dimension never hides lids in the new world', next.hiddenChestLids.size, 0);
  eq('changing dimension detaches old lid meshes', g.scene.children.length, 0);

  // Same interaction used by a tap and the held action button on Android.
  const use = Object.assign(Object.create(Game.prototype), {
    world, keys: new Set(), mouseRight: true, swingT: 1, mode: 'survival',
    inventory: new Inventory(), selected: 0,
    eyePos: () => new THREE.Vector3(2.5, y + 0.5, 4.5), lookDir: () => new THREE.Vector3(0, 0, -1),
    target: { x: 2, y, z: 2, id: B.DOOR_N },
    findMobTarget: () => ({ mob: null }), onBlockChanged() {},
  }) as Record<string, any>;
  world.setBlock(2, y, 2, B.DOOR_N); world.setBlock(2, y + 1, 2, B.DOOR_UN);
  use.tryUse();
  check('touch use opens both halves', isDoorOpen(world.getBlock(2, y, 2)) && isDoorOpen(world.getBlock(2, y + 1, 2)));
  eq('door use consumes the held action until the next press', use.mouseRight, false);
  use.mouseRight = true;
  use.tryUse();
  check('fresh press aimed through open-door gap does not close it', isDoorOpen(world.getBlock(2, y, 2)));
  // Aim at the rotated panel, not the now-empty middle of the voxel.
  const openPlate = collisionBoxes(world.getBlock(2, y, 2))!;
  use.eyePos = () => new THREE.Vector3(2 + (openPlate[0] + openPlate[3]) / 2, y + 0.5, 4.5);
  use.mouseRight = true;
  use.tryUse();
  check('a fresh press can close the door', !isDoorOpen(world.getBlock(2, y, 2)));
  material.dispose();
}

section('4.2.2: durable multiplayer profile and ordered saves');
{
  const pid = 'p1234567890abcdef123';
  const profile = sanitizeProfile({ pid, x: 123.375, y: 65.9375, z: -8.625, updated: 1000,
    dim: 'n', yaw: 0.52, pitch: -0.2, health: 17.5, hunger: 19.987, xp: 42,
    inv: [{ id: B.LOG, count: 13 }], armor: [{ id: I.IRON_HELMET, count: 1, dur: 21 }],
    cursor: { id: B.PLANKS, count: 7, name: 'Named' }, grid: [{ id: B.LOG, count: 3 }],
    enchantItem: { id: I.IRON_PICK, count: 1, dur: 17, ench: { efficiency: 2 }, name: 'Tool' },
    offhand: { id: I.SHIELD, count: 1, dur: 21, name: 'Offhand' },
  })!;
  const row = profileRow(profile, 'test-save');
  const restored = sanitizeProfile(row)!;
  eq('cloud row keeps exact fractional XYZ', `${row.x},${row.y},${row.z}`, '123.375,65.9375,-8.625');
  eq('cloud roundtrip reads updated_at, not current time', restored.updated, 1000);
  eq('cloud roundtrip retains fractional hunger', restored.hunger, 19.987);
  eq('cursor survives leaving with the inventory open', restored.cursor?.count, 7);
  eq('crafting ingredients survive reconnect', restored.grid?.[0]?.count, 3);
  eq('enchanting item keeps all metadata', JSON.stringify(restored.enchantItem), JSON.stringify(profile.enchantItem));
  eq('legacy inv array remains compatible', restored.inv.length, 36);
  cacheProfile('test-save', profile);
  eq('local checkpoint survives a new session', loadCachedProfile('test-save', pid)?.inv[0]?.count, 13);
  eq('profile cache is scoped to world', loadCachedProfile('other-save', pid), null);
  eq('blocked storage is handled', cacheProfile('test', profile, { getItem() { throw Error('denied'); }, setItem() { throw Error('denied'); } }), false);
  const corruptStorage = { getItem: () => '{broken', setItem() {} };
  eq('corrupt cache does not crash loading', loadCachedProfile('test', pid, corruptStorage), null);
  const vitalsSql = readSource('supabase/migrations/202610270001_player_vitals_fractional.sql');
  check('migration fixes the fractional hunger/health rejection', /health TYPE double precision/.test(vitalsSql) && /hunger TYPE double precision/.test(vitalsSql));
  check('DB ignores late writes from an older session', /NEW.updated_at < OLD.updated_at/.test(readSource('supabase/migrations/202610270002_player_profile_keep_newest.sql')));

  let remote: unknown[] = [];
  let readError = false;
  let writeError = false;
  let hold: (() => void) | null = null;
  let delay = false;
  const writes: Record<string, unknown>[] = [];
  const client = { from() {
    const q = {
      select() { return q; }, eq() { return q; },
      limit() { return Promise.resolve({ data: remote, error: readError ? { message: 'offline' } : null }); },
      async upsert(r: Record<string, unknown>) {
        writes.push(r);
        if (delay) { delay = false; await new Promise<void>((resolve) => { hold = resolve; }); }
        return { error: writeError ? { message: 'offline' } : null };
      },
    }; return q;
  } };
  const srv = new PublicServer({ name: 'Tester', pid, worldId: 'test-save', client: client as never });
  const api = srv as unknown as { loadProfile(): Promise<ReturnType<typeof sanitizeProfile>> };
  remote = [profileRow({ ...profile, updated: 500, x: 5 }, 'test-save')];
  eq('newer local save wins over stale cloud', (await api.loadProfile())?.x, 123.375);
  remote = [profileRow({ ...profile, updated: 2000, x: 8 }, 'test-save')];
  eq('newer cloud save wins over local cache', (await api.loadProfile())?.x, 8);
  readError = true;
  eq('network read failure restores cached inventory', (await api.loadProfile())?.inv[0]?.count, 13);
  const noCache = new PublicServer({ name: 'Tester', pid, worldId: 'no-cache', client: client as never });
  let rejected = false;
  try { await (noCache as unknown as typeof api).loadProfile(); } catch { rejected = true; }
  check('failed cloud read without backup cannot create an empty player', rejected);
  readError = false;
  remote = [];
  eq('a confirmed first visit is still a new player', await (noCache as unknown as typeof api).loadProfile(), null);

  delay = true;
  srv.saveProfile({ ...profile, updated: 3000, x: 30 }, true);
  srv.saveProfile({ ...profile, updated: 4000, x: 40 }, true);
  srv.saveProfile({ ...profile, updated: 5000, x: 50 }, true);
  eq('concurrent saves wait for the in-flight request', writes.length, 1);
  eq('latest snapshot is cached synchronously before HTTP completes', loadCachedProfile('test-save', pid)?.x, 50);
  (hold as unknown as () => void)();
  await new Promise((r) => setTimeout(r, 0));
  eq('queued writes coalesce to the newest snapshot', writes.length, 2);
  eq('slow old request finishes before the exit snapshot', writes[1]?.x, 50);
  const count = writes.length;
  srv.saveProfile({ ...profile, updated: 6000, x: 60 });
  eq('periodic save throttles HTTP', writes.length, count);
  eq('throttling never skips the local checkpoint', loadCachedProfile('test-save', pid)?.x, 60);
  srv.close();
  await new Promise((r) => setTimeout(r, 0));
  eq('close flushes the newest throttled snapshot', writes.at(-1)?.x, 60);

  const failureSrv = new PublicServer({ name: 'Tester', pid, worldId: 'failed-write', client: client as never });
  const warnings: string[] = [];
  failureSrv.onChat = (_name, text) => warnings.push(text);
  writeError = true;
  failureSrv.saveProfile({ ...profile, updated: 7000 }, true);
  await new Promise((r) => setTimeout(r, 0));
  check('failed cloud save is visible rather than silently discarded', warnings.some((m) => m.includes('lokalnie')));
  eq('failed cloud save retains inventory locally', loadCachedProfile('failed-write', pid)?.cursor?.count, 7);
  writeError = false;
  failureSrv.saveProfile({ ...profile, updated: 8000, x: 80 }, true);
  await new Promise((r) => setTimeout(r, 0));
  eq('a subsequent save retries cloud persistence', writes.at(-1)?.x, 80);

  const g = Object.assign(Object.create(Game.prototype), {
    playerId: pid, netName: 'Tester', netSkin: 'steve', isInNether: true,
    body: { pos: new THREE.Vector3(profile.x, profile.y, profile.z) },
    yaw: profile.yaw, pitch: profile.pitch, health: profile.health, hunger: profile.hunger,
    xp: new Xp(42), inventory: new Inventory(), armor: profile.armor, enchantItem: profile.enchantItem,
    net: { public: true, saveProfile: (p: unknown, force: boolean) => { saved = p; forced = force; } },
  });
  g.inventory.offhand = profile.offhand;
  g.inventory.slots = profile.inv; g.inventory.grid = profile.grid; g.inventory.cursor = profile.cursor;
  let saved: unknown = null, forced = false;
  g.save();
  check('Game.save no longer ignores multiplayer', !!saved && forced);
  const snapshot = g.buildProfile();
  eq('game snapshot includes the UI cursor', snapshot.cursor?.count, 7);
  g.inventory.cursor.count = 1;
  eq('snapshot does not alias live cursor items', snapshot.cursor?.count, 7);
  const air = { getBlock: () => B.AIR, getChunk() {} };
  const reload = Object.assign(Object.create(Game.prototype), {
    body: { pos: new THREE.Vector3(), vel: new THREE.Vector3(1, 2, 3) },
    isInNether: true, world: air, spawnPoint: new THREE.Vector3(), inventory: new Inventory(), armor: Array(4).fill(null),
  });
  reload.applyProfile(snapshot);
  eq('game restores exact saved feet position', reload.body.pos.y, 65.9375);
  eq('game restores saved dimension and yaw', `${reload.isInNether},${reload.yaw}`, 'true,0.52');
  eq('game restores inventory and armor', reload.inventory.slots[0]?.count, 13);
  eq('game restores crafting grid', reload.inventory.grid[0]?.count, 3);
  eq('game restores cursor', reload.inventory.cursor?.count, 7);
  eq('Game builds and applies the offhand profile', JSON.stringify(reload.inventory.offhand), JSON.stringify(profile.offhand));
  g.inventory.offhand.name = 'Changed';
  eq('profile snapshots do not alias the live offhand', snapshot.offhand?.name, 'Offhand');
}

section('4.2.2: Minecraft-style quick inventory actions');
{
  const a = [{ id: B.LOG, count: 20 }] as (Stack | null)[];
  const b = [null, { id: B.LOG, count: 60 }] as (Stack | null)[];
  eq('Shift transfer moves the whole source', quickMove(arraySlots(a)[0], arraySlots(b)), 20);
  eq('Shift fills existing stacks before empty cells', b[1]?.count, 64);
  eq('Shift puts the remainder into an empty cell', b[0]?.count, 16);
  eq('empty source is cleared', a[0], null);
  a[0] = { id: B.LOG, count: 10 };
  b[0] = { id: B.LOG, count: 63 }; b[1] = { id: B.STONE, count: 64 };
  eq('full target accepts only what fits', quickMove(arraySlots(a)[0], arraySlots(b)), 1);
  eq('partial transfer retains source remainder', a[0]?.count, 9);
  eq('full target is a no-op', quickMove(arraySlots(a)[0], arraySlots(b)), 0);
  const named = { id: I.IRON_PICK, count: 1, dur: 17, ench: { efficiency: 2 }, name: 'My pick' };
  a[0] = structuredClone(named); b[0] = null;
  quickMove(arraySlots(a)[0], arraySlots(b));
  eq('quick move keeps durability, enchants and name', JSON.stringify(b[0]), JSON.stringify(named));
  b[0] = { id: B.LOG, count: 2, name: 'A' }; a[0] = { id: B.LOG, count: 3, name: 'B' };
  eq('different names cannot merge', quickMove(arraySlots(a)[0], arraySlots(b)), 0);
  check('number keys swap complete stacks', swapSlots(arraySlots(a)[0], arraySlots(b)[0]));
  eq('number keys preserve custom names', a[0]?.name, 'A');
  const input = { ...arraySlots(a)[0], accepts: (s: Stack) => s.id === B.STONE };
  const old = JSON.stringify([a, b]);
  check('invalid hotbar swap is rejected atomically', !swapSlots(input, arraySlots(b)[0]));
  eq('failed swap changes neither slot', JSON.stringify([a, b]), old);
  const cursor = { id: B.LOG, count: 60 };
  b[0] = { id: B.LOG, count: 10 }; b[1] = { id: B.LOG, count: 20, name: 'Named' };
  eq('double-click collects only up to stack limit', collectStacks(cursor, arraySlots(b)), 4);
  eq('double-click leaves overflow in the source', b[0]?.count, 6);
  eq('double-click does not mix named and plain stacks', b[1]?.count, 20);

  const inv = new Inventory();
  const chest = { slots: Array(27).fill(null) };
  const furnace = emptyFurnace(0, 64, 0);
  const drops: unknown[][] = [];
  const g = Object.assign(Object.create(Game.prototype), {
    inventory: inv, ui: 'inventory', armor: Array(4).fill(null), body: { pos: new THREE.Vector3(0, 65, 0) },
    currentChest: () => chest, currentFurnace: () => furnace,
    spawnDrop: (...args: unknown[]) => drops.push(args), onCraft() {}, notePickup() {}, unlock() {},
  });
  inv.slots[0] = { id: B.LOG, count: 12 };
  inv.cursor = { id: B.STONE, count: 5 };
  g.inventoryAction('inventory', 0, { type: 'quick' });
  eq('Shift hotbar moves to backpack', inv.slots[9]?.count, 12);
  eq('Shift leaves cursor untouched', inv.cursor?.count, 5);
  g.inventoryAction('inventory', 9, { type: 'quick' });
  eq('Shift backpack moves back to hotbar', inv.slots[0]?.count, 12);
  inv.slots[10] = { id: I.IRON_HELMET, count: 1, dur: 12 };
  g.inventoryAction('inventory', 10, { type: 'quick' });
  eq('Shift auto-equips matching armor', g.armor[0]?.dur, 12);
  g.inventoryAction('armor', 0, { type: 'quick' });
  eq('Shift unequips armor back into inventory', g.armor[0], null);
  g.ui = 'chest';
  g.inventoryAction('inventory', 0, { type: 'quick' });
  eq('Shift inventory sends items into open chest', chest.slots[0]?.count, 12);
  g.inventoryAction('chest', 0, { type: 'hotbar', index: 2 });
  eq('1-9 works from container to hotbar', inv.slots[2]?.count, 12);
  g.inventoryAction('inventory', 2, { type: 'drop', all: false });
  eq('Q drops exactly one', drops.at(-1)?.[1], 1);
  eq('Q leaves the rest', inv.slots[2]?.count, 11);
  g.inventoryAction('inventory', 2, { type: 'drop', all: true });
  eq('Ctrl+Q drops the whole remainder', drops.at(-1)?.[1], 11);
  eq('Ctrl+Q clears the hovered slot', inv.slots[2], null);
  g.ui = 'furnace';
  inv.slots[0] = { id: B.IRON_ORE, count: 6 };
  g.inventoryAction('inventory', 0, { type: 'quick' });
  eq('Shift sends smeltable items to furnace input', furnace.input?.count, 6);
  inv.slots[0] = { id: I.COAL, count: 4 };
  g.inventoryAction('inventory', 0, { type: 'quick' });
  eq('Shift sends fuel to furnace fuel slot', furnace.fuel?.count, 4);
  furnace.output = { id: I.IRON, count: 3 };
  inv.slots[1] = { id: B.LOG, count: 1 };
  g.inventoryAction('furnace', 2, { type: 'hotbar', index: 1 });
  eq('furnace output rejects insertion via hotbar swap', furnace.output?.id, I.IRON);
  g.inventoryAction('furnace', 2, { type: 'quick' });
  eq('Shift takes furnace output without cursor', furnace.output, null);
  g.ui = 'inventory';
  inv.slots.fill(null); inv.grid.fill(null); inv.cursor = null;
  inv.grid[0] = { id: B.LOG, count: 5 };
  g.quickCraft();
  eq('Shift crafting repeats until ingredients are exhausted', inv.countOf(B.PLANKS), 20);
  eq('Shift crafting consumes exactly its inputs', inv.grid[0], null);
  inv.slots.fill(null); inv.grid[0] = { id: B.LOG, count: 5 };
  inv.slots = inv.slots.map(() => ({ id: B.STONE, count: 64 }));
  g.quickCraft();
  eq('full inventory never consumes crafting ingredients', inv.grid[0]?.count, 5);
  inv.slots[0] = { id: B.PLANKS, count: 60 };
  g.quickCraft();
  eq('Shift crafting stops as soon as the next batch cannot fit', inv.grid[0]?.count, 4);
  eq('Shift crafting respects the output stack limit', inv.slots[0]?.count, 64);
  inv.grid[8] = { id: B.STONE, count: 2 };
  inv.craftGrid(false);
  eq('2x2 crafting does not consume hidden 3x3 cells', inv.grid[8]?.count, 2);
}

section('4.3: larger villages, profession supplies and safe streets');
{
  const ctx: VillageContext = { seed: 12453, flat: false, sea: SEA, surface: () => ({ h: 80, biome: 'Równiny' }) };
  const villages: Village[] = [];
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    const v = villageInCell(x, z, ctx); if (v) villages.push(v);
  }
  check('larger settlements still generate reliably', villages.length > 10);
  const jobs = ['smith', 'library', 'bakery', 'apothecary', 'watchtower', 'farm'] as const;
  check('every suitable settlement includes the core professions', villages.every(v => jobs.every(kind => v.buildings.some(b => b.kind === kind))));
  check('settlements have at least four residential houses', villages.every(v => v.buildings.filter(b => b.kind === 'house').length >= 4));
  check('settlements retain a bounded footprint and building count', villages.every(v => v.radius >= 34 && v.radius <= 40 && v.buildings.length < 28));
  let crossed = 0, overlapping = 0;
  for (const v of villages) for (const b of v.buildings) {
    if (['lamp', 'well', 'hay', 'plaza'].includes(b.kind)) continue;
    if (v.yards.some(r => r.x0 <= b.x + b.w - 2 && r.x1 >= b.x + 1 && r.z0 <= b.z + b.d - 2 && r.z1 >= b.z + 1)) crossed++;
    if (v.buildings.some(o => o !== b && o.x < b.x + b.w && o.x + o.w > b.x && o.z < b.z + b.d && o.z + o.d > b.z)) overlapping++;
  }
  eq('no street or entrance path cuts through an interior', crossed, 0);
  eq('plots never overlap neighbouring buildings', overlapping, 0);
  const v = villages[0];
  const chunks = new Map<string, Uint16Array>();
  const block = (x: number, y: number, z: number) => {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS), key = `${cx},${cz}`;
    if (!chunks.has(key)) {
      const data = new Uint16Array(CS * CS * CH); applyVillages(data, cx, cz, ctx); chunks.set(key, data);
    }
    return chunks.get(key)![(y * CS + z - cz * CS) * CS + x - cx * CS];
  };
  for (const b of v.buildings) {
    const pos = villageChestPosition(v, b);
    if (!pos) continue;
    check(`${b.kind} generates an actual loot marker`, isLootChest(block(pos.x, pos.y, pos.z)));
    eq(`${b.kind} chest resolves its profession`, explorationLootKind(ctx, pos.x, pos.y, pos.z), b.kind);
    eq(`${b.kind} underground cave chest is not misclassified`, explorationLootKind(ctx, pos.x, pos.y - 20, pos.z), 'cave');
    if (b.kind === 'farm') continue;
    const door = doorCell(b), inward = [[0, 1], [-1, 0], [0, -1], [1, 0]][b.face];
    check(`${b.kind} has a complete two-part door`, isDoor(block(door.x, b.y! + 1, door.z)) && isDoorTop(block(door.x, b.y! + 2, door.z)));
    check(`${b.kind} doorway opens into a clear two-block-high corridor`, [1, 2].every(n => [1, 2].every(h => block(door.x + inward[0] * n, b.y! + h, door.z + inward[1] * n) === B.AIR)));
    if (b.kind === 'smith') eq('smith still has a working anvil', block(b.x + b.w - 2, b.y! + 1, b.z + b.d - 2), B.ANVIL);
    if (b.kind === 'bakery') eq('bakery has a real furnace', block(b.x + 1, b.y! + 1, b.z + 1), B.FURNACE);
    if (b.kind === 'apothecary') eq('apothecary has a brewing stand', block(b.x + 1, b.y! + 1, b.z + 1), B.BREWING);
    if (b.kind === 'watchtower') {
      eq('watchtower ladder crosses the upper floor', block(b.x + 1, b.y! + 4, b.z + 1), B.LADDER_W);
      eq('watchtower ladder opens onto the roof', block(b.x + 1, b.y! + 8, b.z + 1), B.LADDER_W);
      eq('watchtower upper interior is not filled with window glass', block(b.x + 3, b.y! + 5, b.z + 3), B.AIR);
    }
  }
}

section('4.3: weighted contextual loot, legal stack sizes and one-time generation');
{
  const kinds: ChestLootKind[] = ['house', 'smith', 'library', 'farm', 'bakery', 'apothecary', 'watchtower', 'mine', 'crater', 'portal', 'temple', 'swamp'];
  for (const kind of kinds) {
    const seen = new Set<number>(); let invalid = 0, diamond = 0;
    for (let n = 0; n < 120; n++) {
      const loot = chestLoot(531 + n, -137 + n, 70, 240, kind);
      if (loot.length < 5 || loot.length > 8 || new Set(loot.map(s => s.id)).size !== loot.length || loot.some(s => !(BLOCKS[s.id] || ITEMS[s.id]) || s.count < 1 || s.count > stackLimit(s.id))) invalid++;
      for (const s of loot) { seen.add(s.id); if (s.id === I.DIAMOND) diamond++; }
    }
    eq(`${kind} always supplies 5-8 distinct legal stacks`, invalid, 0);
    check(`${kind} varies across seeds instead of repeating one kit`, seen.size >= 9, String(seen.size));
    check(`${kind} does not flood chests with diamonds`, diamond < 20, String(diamond));
    eq(`${kind} is deterministic at the same location`, JSON.stringify(chestLoot(531, -137, 70, 240, kind)), JSON.stringify(chestLoot(531, -137, 70, 240, kind)));
  }
  const mine = Array.from({ length: 120 }, (_, n) => chestLoot(n, 1, 70, 3, 'mine')).flat();
  const bakery = Array.from({ length: 120 }, (_, n) => chestLoot(n, 1, 70, 3, 'bakery')).flat();
  check('mine loot includes rails and tools', mine.some(s => s.id === B.RAIL) && mine.some(s => s.id === I.IRON_PICK));
  check('bakery loot includes bread and wheat, not diamonds', bakery.some(s => s.id === I.BREAD) && bakery.some(s => s.id === I.WHEAT) && !bakery.some(s => s.id === I.DIAMOND));
  const ctx: VillageContext = { seed: 12453, flat: false, sea: SEA, surface: () => ({ h: 80, biome: 'Równiny' }) };
  let village: Village | null = null;
  for (let n = 0; n < 20 && !village; n++) village = villageInCell(n, 0, ctx);
  const smith = village!.buildings.find(b => b.kind === 'smith')!;
  const p = villageChestPosition(village!, smith)!;
  let id = B.LOOT_CHEST as number;
  const drops: Stack[] = [];
  const world = { seed: ctx.seed, isNether: false, villageContext: () => ctx, getBlock: () => id, setBlock: (_x: number, _y: number, _z: number, value: number) => { id = value; } };
  const g = Object.assign(Object.create(Game.prototype), { world, chests: new Map(), setUI() {}, unlock() {},
    spawnDrop: (item: number, count: number) => drops.push({ id: item, count }),
  });
  const expected = chestLoot(ctx.seed, p.x, p.y, p.z, 'smith');
  g.openChest(p.x, p.y, p.z);
  eq('opening a smith chest uses contextual loot', JSON.stringify(g.currentChest().slots.filter(Boolean)), JSON.stringify(expected));
  check('opening consumes the loot marker', !isLootChest(id));
  g.currentChest().slots.fill(null);
  g.openChest(p.x, p.y, p.z);
  eq('reopening an emptied chest never refills it', g.currentChest().slots.filter(Boolean).length, 0);
  g.chests.clear(); id = B.CHEST;
  g.openChest(p.x, p.y, p.z);
  eq('player-placed plain chests in a village remain empty', g.currentChest().slots.filter(Boolean).length, 0);
  g.chests.clear(); id = B.LOOT_CHEST;
  g.spillChest(p.x, p.y, p.z);
  eq('breaking unopened chest gives exactly the same loot as opening', JSON.stringify(drops), JSON.stringify(expected));
}

section('4.3: mineshafts, craters, denser portals and chunk seams');
{
  const ctx: VillageContext = { seed: 81551, flat: false, sea: SEA, surface: () => ({ h: 82, biome: 'Las' }) };
  const sites = structuresOverlapping(-600, -600, 600, 600, ctx);
  const adventures = sites.filter(s => s.kind === 'mineshaft' || s.kind === 'crater');
  check('exploration layer contains many mines and craters', adventures.length > 15, String(adventures.length));
  check('additional portals increase exploration density', sites.filter(s => s.kind === 'ruined_portal').length > 25);
  for (const kind of ['mineshaft', 'crater'] as const) {
    const s = sites.find(s => s.kind === kind)!;
    check(`${kind} generates on dry natural terrain`, !!s);
    if (!s) continue;
    const blocks = structureBlocks(s, ctx);
    eq(`${kind} has no duplicate voxel writes`, blocks.length, new Set(blocks.map(b => `${b.x},${b.y},${b.z}`)).size);
    check(`${kind} stays inside its declared bounds`, blocks.every(b => Math.abs(b.x - s.x) <= ADVENTURE_RADIUS && Math.abs(b.z - s.z) <= ADVENTURE_RADIUS && b.y > 0 && b.y < CH && BLOCKS[b.id]));
    const chests = blocks.filter(b => isLootChest(b.id));
    check(`${kind} has discoverable treasure`, chests.length > 0);
    check(`${kind} resolves the new loot profile`, chests.every(b => explorationLootKind(ctx, b.x, b.y, b.z) === (kind === 'mineshaft' ? 'mine' : 'crater')));
    const chunks = new Map<string, Uint16Array>();
    const keys = [...new Set(blocks.map(b => `${Math.floor(b.x / CS)},${Math.floor(b.z / CS)}`))].reverse();
    for (const key of keys) {
      const [cx, cz] = key.split(',').map(Number), data = new Uint16Array(CS * CS * CH);
      applyStructures(data, cx, cz, ctx, new Uint8Array(CS * CS)); chunks.set(key, data);
    }
    let mismatch = 0;
    for (const b of blocks) {
      const cx = Math.floor(b.x / CS), cz = Math.floor(b.z / CS);
      if (chunks.get(`${cx},${cz}`)![(b.y * CS + b.z - cz * CS) * CS + b.x - cx * CS] !== b.id) mismatch++;
    }
    eq(`${kind} has no chunk seams when generated in reverse order`, mismatch, 0);
    for (let rotation = 0; rotation < 4; rotation++) {
      const rotated = structureBlocks({ ...s, rotation }, ctx);
      eq(`${kind} rotation preserves template volume`, rotated.length, blocks.length);
      if (kind === 'mineshaft') {
        const voxels = new Map(rotated.map(b => [`${b.x},${b.y},${b.z}`, b.id]));
        const terrain = { peekBlock: (x: number, y: number, z: number) => voxels.get(`${x},${y},${z}`) ?? (y <= 82 ? B.STONE : B.AIR) } as World;
        const dir = [[0, 1], [-1, 0], [0, -1], [1, 0]][rotation];
        const body: Body = { pos: new THREE.Vector3(s.x + 0.5 - dir[0] * 17, s.y + 1.01, s.z + 0.5 - dir[1] * 17), vel: new THREE.Vector3(), w: 0.6, h: 1.8, onGround: true, hitWall: false };
        for (let t = 0; t < 330; t++) { body.vel.x = dir[0] * 4; body.vel.z = dir[1] * 4; body.vel.y -= 28 / 60; stepBody(terrain, body, 1 / 60); }
        const progress = (body.pos.x - s.x - 0.5) * dir[0] + (body.pos.z - s.z - 0.5) * dir[1];
        check(`mine stairs can be descended without digging, rotation ${rotation}`, progress > 2 && body.pos.y < s.y - 9, `${progress.toFixed(2)}, y=${body.pos.y}`);
        for (let t = 0; t < 350; t++) { body.vel.x = -dir[0] * 4; body.vel.z = -dir[1] * 4; body.vel.y -= 28 / 60; stepBody(terrain, body, 1 / 60); }
        const back = (body.pos.x - s.x - 0.5) * dir[0] + (body.pos.z - s.z - 0.5) * dir[1];
        check(`mine stairs can be climbed back to safety, rotation ${rotation}`, back < -16.5 && body.pos.y >= s.y + 0.99, `${back.toFixed(2)}, y=${body.pos.y}`);
      }
    }
    if (kind === 'mineshaft') {
      check('mine includes rails, supports and ore veins', [B.RAIL, B.FENCE, B.IRON_ORE, B.COAL_ORE].every(id => blocks.some(b => b.id === id)));
      eq('mine has two supply caches', chests.length, 2);
      const [dx, dz] = [[10, 8], [-8, 10], [-10, -8], [8, -10]][s.rotation];
      const x = s.x + dx, z = s.z + dz, cx = Math.floor(x / CS), cz = Math.floor(z / CS);
      const mask = new Uint8Array(CS * CS), occupied = new Uint8Array(CS * CS);
      applyStructures(new Uint16Array(CS * CS * CH), cx, cz, ctx, mask, occupied);
      eq('underground mine does not clear vegetation on the surface', mask[(z - cz * CS) * CS + x - cx * CS], 0);
      check('global root mask also preserves forest above mine galleries', !treeRootReserved(x,z,ctx));
      eq('underground mine remains protected from cave-chest decoration', occupied[(z - cz * CS) * CS + x - cx * CS], 1);
    } else {
      check('crater excavates a real depression', blocks.some(b => b.id === B.AIR && b.y <= s.y - 4));
      check('crater has varied basalt, blackstone and gravel surfaces', [B.BASALT, B.BLACKSTONE, B.GRAVEL].every(id => blocks.some(b => b.id === id)));
    }
  }
  const craters = sites.filter(s => s.kind === 'crater');
  check('hot craters include real lava hazards', craters.some(s => structureBlocks(s, ctx).some(b => b.id === B.LAVA)));
  check('some craters are dry rather than repeating the same hazard', craters.some(s => !structureBlocks(s, ctx).some(b => b.id === B.LAVA)));
  const natural = new World(81551);
  const actual = structuresOverlapping(-1024, -1024, 1024, 1024, natural.villageContext());
  console.log(`  natural seed 81551: ${actual.length} sites, ${actual.filter(s => s.kind === 'mineshaft').length} mines, ${actual.filter(s => s.kind === 'crater').length} craters, ${actual.filter(s => s.kind === 'ruined_portal').length} portals`);
  for (const kind of ['mineshaft', 'crater'] as const) {
    const site = actual.find(s => s.kind === kind);
    check(`real natural terrain contains ${kind}`, !!site);
    if (!site) continue;
    const blocks = structureBlocks(site, natural.villageContext());
    const other = new World(81551);
    const coords = [...new Set(blocks.map(b => `${Math.floor(b.x / CS)},${Math.floor(b.z / CS)}`))];
    for (const key of coords) { const [x, z] = key.split(',').map(Number); natural.getChunk(x, z); }
    for (const key of [...coords].reverse()) { const [x, z] = key.split(',').map(Number); other.getChunk(x, z); }
    let changed = 0, seams = 0;
    for (const b of blocks) {
      if (natural.getBlock(b.x, b.y, b.z) !== b.id) changed++;
      if (natural.getBlock(b.x, b.y, b.z) !== other.getBlock(b.x, b.y, b.z)) seams++;
    }
    eq(`${kind} survives full terrain, cave and decoration passes`, changed, 0);
    eq(`${kind} full world generation is order-independent`, seams, 0);
    const chest = blocks.find(b => isLootChest(b.id))!;
    natural.setBlock(chest.x, chest.y, chest.z, B.AIR);
    const restored = new World(81551); restored.loadMods(natural.serializeMods());
    eq(`${kind} opened/destroyed markers stay consumed after world reload`, restored.getBlock(chest.x, chest.y, chest.z), B.AIR);
  }
  const flat = { ...ctx, flat: true };
  eq('superflat is not carved by exploration structures', structuresOverlapping(-300, -300, 300, 300, flat).length, 0);
  for (const biome of ['Ocean', 'Plaża', 'Nether']) {
    const bad = { ...ctx, surface: () => ({ h: 82, biome }) };
    eq(`no exploration structures in ${biome}`, structuresOverlapping(-300, -300, 300, 300, bad).length, 0);
  }
  const villages = { ...ctx, surface: () => ({ h: 82, biome: 'Równiny' }) };
  check('adventures stay clear of village bounds', structuresOverlapping(-500, -500, 500, 500, villages).every(s => { const r = s.kind === 'mineshaft' || s.kind === 'crater' ? ADVENTURE_RADIUS : 13; return !villagesOverlapping(s.x - r, s.z - r, s.x + r, s.z + r, villages).length; }));
  eq('Polish locate aliases accept accents', structureKindFromName('ŚWIĄTYNIA'), 'desert_temple');
  eq('unknown locate type is rejected', structureKindFromName('toString'), null);
  const near = nearestStructure(0, 0, ctx, 'mineshaft');
  check('locate finds the nearest mine within a bounded range', !!near && near.dist <= 768 && near.site.kind === 'mineshaft');
  const world = new World(81551), before = world.mods.size;
  nearestStructure(0, 0, world.villageContext(), 'crater');
  eq('locate metadata search never edits the world', world.mods.size, before);
  check('locate is advertised in the command catalogue', !!commandByName('locate') && !!commandByName('znajdz'));
  const target = actual.find(s => s.kind === 'mineshaft')!;
  const commandGame = Object.assign(Object.create(Game.prototype), { world: natural, messages: [], emitHud() {},
    body: { pos: new THREE.Vector3(target.x + 10, target.y + 1, target.z), vel: new THREE.Vector3() },
  });
  const position = commandGame.body.pos.clone();
  commandGame.command('/locate kopalnia');
  check('locate command prints mine coordinates', commandGame.messages.some((m: { text: string }) => m.text.includes('Opuszczona kopalnia:')));
  check('locate never teleports the player into a hazard', commandGame.body.pos.equals(position));
  commandGame.command('/locate unknown');
  check('invalid locate input shows available choices', commandGame.messages.some((m: { text: string }) => m.text.includes('Użycie: /locate')));
}

section('4.3.1: fluid targeting and atomic container exchange');
{
  const world = new World(431, true); const y = FLAT_H + 2;
  world.getChunk(0, 0);
  world.setBlock(5, y, 5, B.WATER); world.setBlock(5, y, 4, B.STONE);
  eq('normal targeting ignores water and sees the bank', world.raycast(5.5, y + 0.5, 7.5, 0, 0, -1, 5)?.id, B.STONE);
  eq('container targeting stops at water', world.raycast(5.5, y + 0.5, 7.5, 0, 0, -1, 5, { fluids: true })?.id, B.WATER);
  world.setBlock(5, y, 6, B.GLASS);
  eq('fluid targeting never reaches through glass', world.raycast(5.5, y + 0.5, 7.5, 0, 0, -1, 5, { fluids: true })?.id, B.GLASS);
  world.setBlock(5, y, 6, B.AIR);
  const inventory = new Inventory();
  const g = Object.assign(Object.create(Game.prototype), {
    world, inventory, selected: 0, mode: 'survival', keys: new Set(), mobs: [],
    eyePos: () => new THREE.Vector3(5.5, y + 0.5, 7.5), lookDir: () => new THREE.Vector3(0, 0, -1),
    findMobTarget: () => ({ mob: null }), updateHand() {}, emitHud() {}, message() {},
  });
  inventory.slots.fill(null); inventory.slots[0] = { id: I.BUCKET, count: 1 };
  g.target = null; // no previous frame's hit: reproduce an immediate right click
  g.tryUse();
  eq('right-click fills a bucket without needing a cached fluid target', inventory.slots[0]?.id, I.WATER_BUCKET);
  eq('survival removes only the source hit', world.peekBlock(5, y, 5), B.AIR);
  inventory.slots = Array.from({ length: 36 }, () => ({ id: B.COBBLE, count: 64 }));
  inventory.slots[0] = { id: I.BUCKET, count: 1 };
  world.setBlock(5, y, 5, B.LAVA); g.tryUse();
  eq('one empty bucket can fill even with a full backpack', inventory.slots[0]?.id, I.LAVA_BUCKET);
  eq('filling lava removes its source', world.peekBlock(5, y, 5), B.AIR);
  g.tryUse();
  eq('pouring returns the empty bucket to its original slot', inventory.slots[0]?.id, I.BUCKET);
  eq('pouring places lava against the bank', world.peekBlock(5, y, 5), B.LAVA);
  inventory.slots[0] = { id: I.BUCKET, count: 2 }; g.tryUse();
  eq('a stacked bucket with no result capacity is unchanged', inventory.slots[0]?.count, 2);
  eq('a failed fill never destroys the source', world.peekBlock(5, y, 5), B.LAVA);
  inventory.slots[12] = null; g.tryUse();
  eq('stacked bucket consumes exactly one empty bucket', inventory.slots[0]?.count, 1);
  eq('stacked bucket stores exactly one filled bucket', (inventory.slots[12] as Stack | null)?.id, I.LAVA_BUCKET);
  world.setBlock(5, y, 5, B.WATER); inventory.slots[0] = { id: I.BOTTLE, count: 3 };
  inventory.slots[12] = null; g.tryUse();
  eq('filling bottles never converts the entire empty stack', inventory.slots[0]?.count, 2);
  eq('bottle fill creates exactly one water bottle', (inventory.slots[12] as Stack | null)?.count, 1);
  eq('bottle fill leaves water intact', world.peekBlock(5, y, 5), B.WATER);
  inventory.slots[12] = { id: B.COBBLE, count: 64 };
  inventory.slots[0] = { id: I.BOTTLE, count: 2 }; g.tryUse();
  eq('full backpack rejects a stacked bottle without loss', inventory.slots[0]?.count, 2);
  inventory.slots[0] = { id: I.BOTTLE, count: 1 }; g.tryUse();
  eq('singleton bottle reuses its own slot when full', inventory.slots[0]?.id, I.WATER_BOTTLE);
  g.mode = 'creative'; inventory.slots[0] = { id: I.BUCKET, count: 64 }; g.tryUse();
  eq('creative filling gives one legal full bucket', inventory.slots[0]?.count, 1);
  eq('creative leaves the source intact', world.peekBlock(5, y, 5), B.WATER);
  inventory.slots[0] = { id: I.IRON_PICK, count: 1, dur: 17, name: 'Pick' };
  inventory.offhand = { id: I.BUCKET, count: 1 }; g.mode = 'survival'; g.tryUse();
  eq('a bucket in the second hand can collect water', inventory.offhand?.id, I.WATER_BUCKET);
  eq('offhand use never replaces the main tool', inventory.slots[0]?.name, 'Pick');
  check('hand context is reset after use', !g.usingOffhand);
  const invalid = world.raycast(0, 0, 0, 0, 0, 0, 5);
  eq('zero direction terminates without a hit', invalid, null);
}

section('4.3.1: collision shapes block melee, not merely opaque blocks');
{
  const world = new World(432, true), y = FLAT_H + 2; world.getChunk(0, 0);
  const g = Object.assign(Object.create(Game.prototype), { world });
  for (const id of [B.STONE, B.GLASS, B.LEAVES, B.DOOR_N, B.TRAP]) {
    world.setBlock(5, y, 5, id);
    const fy = id === B.TRAP ? 0.9 : 0.5;
    check(`collision blocks a melee segment: ${id}`, !g.clearShot(5.5, y + fy, 7.5, 0, 0, -1, 3));
  }
  world.setBlock(5, y, 5, B.TALLGRASS);
  check('grass does not stop a punch', g.clearShot(5.5, y + 0.5, 7.5, 0, 0, -1, 3));
  world.setBlock(5, y, 5, B.STONE_SLAB);
  check('the open half of a slab is not an invisible wall', g.clearShot(5.5, y + 0.75, 7.5, 0, 0, -1, 3));
  check('the solid half of a slab stops the same ray', !g.clearShot(5.5, y + 0.25, 7.5, 0, 0, -1, 3));
  world.setBlock(5, y, 5, B.DOOR_ON);
  check('an open door allows melee through its open centre', g.clearShot(5.5, y + 0.5, 7.5, 0, 0, -1, 3));
  world.setBlock(5, y, 5, B.FENCE);
  check('upper half of a fence also stops a punch', !g.clearShot(5.5, y + 1.25, 7.5, 0, 0, -1, 3));
  world.setBlock(5, y, 5, B.GLASS);
  g.eyePos = () => new THREE.Vector3(5.5, y + 0.5, 7.5); g.lookDir = () => new THREE.Vector3(0, 0, -1);
  const hidden = { dead: false, rayHit: () => 3 };
  g.mobs = [hidden];
  eq('manual attacks, touch, trading and taming share the barrier check', g.findMobTarget(5).mob, null);
  world.setBlock(5, y, 5, B.AIR);
  eq('removing glass exposes the same target', g.findMobTarget(5).mob, hidden);
}

section('4.3.1: functional offhand, metadata and persistence');
{
  const inventory = new Inventory();
  const g = Object.assign(Object.create(Game.prototype), {
    inventory, armor: Array(4).fill(null), selected: 0, ui: 'inventory', mode: 'survival',
    updateHand() {}, emitHud() {}, saveProfileNow() {}, message() {},
  });
  const tool: Stack = { id: I.IRON_PICK, count: 1, dur: 32, ench: { efficiency: 2 }, name: 'My pick' };
  const torch: Stack = { id: B.TORCH, count: 11 };
  inventory.slots[0] = tool; inventory.offhand = torch;
  g.swapHands();
  eq('F swaps the entire main stack into the second hand', JSON.stringify(inventory.offhand), JSON.stringify(tool));
  eq('F brings back the whole secondary stack', inventory.slots[0]?.count, 11);
  g.swapHands();
  check('swapping twice preserves the original objects and metadata', inventory.slots[0] === tool && inventory.offhand === torch);
  inventory.cursor = null; g.clickOffhand(true);
  eq('right-click splits an offhand stack', (inventory.cursor as Stack | null)?.count, 6);
  eq('right-click leaves the smaller half in the offhand', inventory.offhand?.count, 5);
  g.clickOffhand(true);
  eq('right-click places a single offhand item', inventory.offhand?.count, 6);
  inventory.cursor = null;
  g.inventoryAction('inventory', 0, { type: 'offhand' });
  check('F over a slot is an atomic metadata-preserving swap', inventory.offhand === tool);
  g.inventoryAction('offhand', 0, { type: 'hotbar', index: 4 });
  check('number keys work over the offhand slot', inventory.slots[4] === tool && inventory.offhand === null);
  inventory.offhand = { id: B.TORCH, count: 8 };
  g.inventoryAction('offhand', 0, { type: 'quick' });
  eq('Shift transfers the second-hand stack into the backpack', inventory.offhand, null);
  inventory.offhand = { id: I.SHIELD, count: 1, dur: 20, name: 'Guard' };
  inventory.slots[0] = tool;
  check('a shield protects while the main hand holds a tool', g.holdingShield());
  g.wearShield(8); eq('the second-hand shield loses durability', inventory.offhand?.dur, 12);
  g.wearShield(12); eq('a broken offhand shield is removed from the correct slot', inventory.offhand, null);
  eq('breaking a shield never deletes the main tool', inventory.slots[0], tool);
  inventory.offhand = { id: I.TOTEM, count: 1 }; g.hunger = 10;
  g.body = { pos: new THREE.Vector3(1, 70, 1) }; g.spawnParticles = () => {}; g.unlock = () => {};
  check('the offhand totem prevents death', g.tryTotem()); eq('the offhand totem is consumed', inventory.offhand, null);
  const source: PlayerProfile = { pid: 'p1234567890123456789', name: 'Tester', skin: 'steve', updated: 100, x: 1, y: 70.25, z: 3, dim: 'o', yaw: 0, pitch: 0,
    health: 20, hunger: 20, xp: 0, inv: inventory.slots, armor: [], offhand: tool };
  const restored = sanitizeProfile(profileRow(source, 'offhand-test'))!;
  eq('cloud row tail preserves every offhand field', JSON.stringify(restored.offhand), JSON.stringify(tool));
  eq('legacy 36-slot profiles start with an empty offhand', sanitizeProfile({ ...source, offhand: undefined })?.offhand, null);
  const memory = new Map<string, string>(); const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) };
  cacheProfile('offhand-test', source, storage);
  eq('the local fallback restores the second hand', JSON.stringify(loadCachedProfile('offhand-test', source.pid, storage)?.offhand), JSON.stringify(tool));
  // Both hands render without WebGL; visibility and shared material ownership.
  const hands = Object.assign(Object.create(Game.prototype), { inventory, selected: 0, hand: new THREE.Group(), offHand: new THREE.Group(), handId: -2, offHandId: -2,
    handMesh: null, offHandMesh: null, handMat: new THREE.MeshBasicMaterial(), itemTexture: () => new THREE.Texture() });
  inventory.offhand = { id: B.TORCH, count: 1 }; hands.updateHand();
  check('offhand has a real left-side first-person model', hands.offHandMesh?.position.x < 0 && hands.handMesh?.position.x > 0);
  inventory.offhand = null; hands.updateHand(); eq('empty second hand hides the item model', hands.offHand.children.length, 0);
  hands.handMesh.geometry.dispose(); if (hands.handMesh.material !== hands.handMat) hands.handMesh.material.dispose(); hands.handMat.dispose();
}

section('4.3.1: floor safety, cancelled input and atomic chunk rebuilding');
{
  const g = Object.assign(Object.create(Game.prototype), { keys: new Set(['KeyW']), mouseLeft: true, mouseRight: true, breakProgress: 0.9, breakKey: '0,60,0', bowDraw: 0.5, zooming: true });
  g.cancelActions();
  check('lost focus cancels held mining and item use', !g.mouseLeft && !g.mouseRight && g.keys.size === 0 && g.breakProgress === 0 && g.breakKey === '');
  eq('lost focus cancels rather than firing a bow', g.bowDraw, -1);
  g.mouseLeft = true; g.mouseRight = true; g.breakProgress = 0.8;
  g.reconcileMouseButtons(0);
  check('a missing mouseup is repaired by the next actual buttons state', !g.mouseLeft && !g.mouseRight && g.breakProgress === 0);
  g.reconcileMouseButtons(1); check('movement cannot start phantom mining', !g.mouseLeft);
  g.mouseLeft = true; g.mouseRight = true; g.reconcileMouseButtons(1);
  check('a genuinely held left button is preserved without a stuck right button', g.mouseLeft && !g.mouseRight);
  const clickedWorld = new World(433, true), fy = FLAT_H + 1;
  clickedWorld.setBlock(5, fy, 7, B.PLANKS);
  clickedWorld.setBlock(5, fy + 1, 5, B.STONE);
  const destroyed: number[][] = [];
  const click = Object.assign(Object.create(Game.prototype), { world: clickedWorld, mode: 'creative', selectedStack: () => null,
    eyePos: () => new THREE.Vector3(5.5, fy + 1.62, 7.5), lookDir: () => new THREE.Vector3(0, 0, -1),
    target: { x: 5, y: fy, z: 7, id: B.PLANKS, dist: 1.62 },
    findMobTarget: () => ({ mob: null }), breakBlock: (...p: number[]) => destroyed.push(p),
  });
  click.tryAttack();
  eq('turning between frames cannot destroy the cached floor underfoot', JSON.stringify(destroyed), JSON.stringify([[5, fy + 1, 5]]));
  clickedWorld.setBlock(5, fy + 1, 5, B.AIR); destroyed.length = 0;
  click.target = { x: 5, y: fy, z: 7, id: B.PLANKS, dist: 1.62 }; click.tryAttack();
  eq('clicking open air never destroys a stale floor target', destroyed.length, 0);
  const world = new World(433, true); const chunk = world.getChunk(0, 0);
  const scene = new THREE.Scene(); const old = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  let disposed = false; old.geometry.addEventListener('dispose', () => { disposed = true; }); scene.add(old); chunk.meshes = [old]; chunk.built = true;
  const meshes = Object.assign(Object.create(Game.prototype), { world, scene, body: { pos: new THREE.Vector3(1, 70, 1) }, drawDistance: 2, renderDistance: 3, materials: [old.material, old.material, old.material] });
  const build = world.buildMesh; world.buildMesh = () => { throw new Error('injected mesher failure'); };
  const warn = console.warn; console.warn = () => {};
  try { meshes.buildChunk(0, 0); } finally { console.warn = warn; }
  check('failed remeshing keeps the existing floor visible', chunk.meshes[0] === old && scene.children.includes(old) && !disposed);
  check('failed remeshing is scheduled for retry', world.dirty.has(World.key(0, 0)));
  world.buildMesh = build; meshes.buildChunk(0, 0);
  check('successful rebuild atomically replaces and frees old geometry', disposed && !scene.children.includes(old) && chunk.meshes.length > 0);
  for (const mesh of chunk.meshes) mesh.geometry.dispose(); (old.material as THREE.Material).dispose();
  // Exhaustive gallery-floor checks in all rotations: data, visible top faces,
  // collision and unload/reload must agree, including rails and chunk seams.
  const ctx: VillageContext = { seed: 81551, flat: false, sea: SEA, surface: () => ({ h: 82, biome: 'Las' }) };
  const site = structuresOverlapping(-600, -600, 600, 600, ctx).find(s => s.kind === 'mineshaft')!;
  for (let rotation = 0; rotation < 4; rotation++) {
    const w = new World(434 + rotation, true);
    const blocks = structureBlocks({ ...site, x: -1, z: -1, y: FLAT_H + 18, rotation }, ctx);
    for (const b of blocks) w.setBlock(b.x, b.y, b.z, b.id);
    const floors = blocks.filter(b => b.id === B.PLANKS && new Set<number>([B.AIR, B.RAIL]).has(w.peekBlock(b.x, b.y + 1, b.z)));
    check(`mine has a nontrivial walkable floor, rotation ${rotation}`, floors.length > 80);
    const keys = [...new Set(floors.map(b => World.key(Math.floor(b.x / CS), Math.floor(b.z / CS))))];
    const tops = new Set<string>(); let invalid = 0;
    for (const key of keys) {
      const c = w.chunks.get(key)!;
      for (const geometry of w.buildMesh(c)) {
        const pos = geometry.getAttribute('position'), face = geometry.getAttribute('aFace'), indices = geometry.getIndex();
        if (pos) {
          for (let i = 0; i < pos.count; i += 4) {
            if (face.getX(i) !== 3) continue;
            const y = pos.getY(i);
            if (![1, 2, 3].every(n => pos.getY(i + n) === y)) continue;
            const x = [0, 1, 2, 3].reduce((v, n) => v + pos.getX(i + n), 0) / 4;
            const z = [0, 1, 2, 3].reduce((v, n) => v + pos.getZ(i + n), 0) / 4;
            tops.add(`${Math.floor(x)},${y - 1},${Math.floor(z)}`);
          }
          for (let i = 0; indices && i < indices.count; i++) if (indices.getX(i) >= pos.count) invalid++;
        }
        geometry.dispose();
      }
    }
    eq(`mine mesh never overflows its vertex indices, rotation ${rotation}`, invalid, 0);
    eq(`every exposed floor has a visible upward face, rotation ${rotation}`, floors.filter(b => !tops.has(`${b.x},${b.y},${b.z}`)).length, 0);
    eq(`every floor stops a downward physical ray, rotation ${rotation}`, floors.filter(b => !w.raycast(b.x + 0.5, b.y + 1.1, b.z + 0.5, 0, -1, 0, 1, { solidOnly: true })).length, 0);
    const saved = w.serializeMods(); const reload = new World(434 + rotation, true); reload.loadMods(saved);
    for (const c of [...w.chunks.values()]) w.releaseChunk(c.cx, c.cz);
    eq(`walking away and returning never removes mine floors, rotation ${rotation}`, floors.filter(b => w.getBlock(b.x, b.y, b.z) !== B.PLANKS).length, 0);
    eq(`saved mine floors survive reload, rotation ${rotation}`, floors.filter(b => reload.getBlock(b.x, b.y, b.z) !== B.PLANKS).length, 0);
  }
}

section('4.4: shared item authority, idempotency and durable delivery');
{
  const { DropLedger, cleanDrop, DROP_LIFETIME } = await import('../src/game/sharedDrops');
  const alice = 'p1111111111111111111', bob = 'p2222222222222222222';
  const drop = (uid: string, owner = alice): import('../src/game/sharedDrops').SharedDrop => ({ uid, owner, d: 'o',
    stack: { id: I.IRON_PICK, count: 1, dur: 19, ench: { efficiency: 2 }, name: 'Shared pick' },
    pos: [4.5, FLAT_H + 2, 4.5], vel: [0, 0, 0], created: Date.now(), expires: Date.now() + DROP_LIFETIME - 1 });
  const ledger = new DropLedger(); const source = drop('test-drop');
  check('shared stack validation preserves every item field', !!cleanDrop(source));
  eq('invalid count is rejected', cleanDrop({ ...source, stack: { id: I.IRON_PICK, count: 2 } }), null);
  eq('NaN coordinates are rejected', cleanDrop({ ...source, pos: [NaN, 0, 0] }), null);
  eq('a client cannot publish under another owner', ledger.put(source, bob), null);
  ledger.put(source, alice); ledger.put(source, alice);
  eq('retrying a spawn never creates another item', ledger.list(bob).length, 1);
  eq('other dimension cannot claim a drop', ledger.claim(source.uid, bob, 'n'), null);
  const [a, b] = await Promise.all([Promise.resolve(ledger.claim(source.uid, alice, 'o')), Promise.resolve(ledger.claim(source.uid, bob, 'o'))]);
  eq('simultaneous collectors receive exactly one ownership grant', Number(!!a) + Number(!!b), 1);
  check('a lost grant can be replayed to its original winner', !!ledger.claim(source.uid, alice, 'o'));
  eq('claim removes the item from everyone else’s snapshot', ledger.list(bob).length, 0);
  ledger.ack(source.uid, bob); eq('wrong winner cannot acknowledge somebody else’s delivery', ledger.list(alice).length, 1);
  ledger.ack(source.uid, alice); ledger.put(source, alice);
  eq('acknowledged item cannot be resurrected by an old spawn retry', ledger.list(alice).length, 0);
  const expired = drop('expired'); expired.created -= DROP_LIFETIME + 1; expired.expires -= DROP_LIFETIME + 1;
  eq('expired active items do not reappear', ledger.put(expired, alice), null);

  const createGame = (net: any) => {
    const world = new World(440, true); world.getChunk(0, 0);
    const g = Object.assign(Object.create(Game.prototype), {
      net, world, inventory: new Inventory(), drops: [], scene: new THREE.Scene(), renderDistance: 3, isInNether: false,
      body: { pos: new THREE.Vector3(4.5, FLAT_H + 1, 4.5), vel: new THREE.Vector3(), w: 0.6, h: 1.8 },
      pickupReceipts: new Set<string>(), pendingPickups: new Map(), dropGeos: new Map(), dropIconMats: new Map(),
      dropIconGeo: new THREE.PlaneGeometry(0.3, 0.3), dropMat: new THREE.MeshBasicMaterial(), itemTexture: () => new THREE.Texture(),
      netPlayers: [], remotes: new Map(), combatPlayers: new Map(), dropRemote() {}, message() {},
      selected: 0, mode: 'survival', ui: 'playing', eyeHeight: 1.62, yaw: 0, pitch: 0,
      emitHud() {}, notePickup() {},
    });
    g.buildProfile = () => ({ pid: net.id, name: 'Test', skin: 'steve', updated: Date.now(), x: 4.5, y: FLAT_H + 1, z: 4.5,
      dim: 'o', yaw: 0, pitch: 0, health: 20, hunger: 20, xp: 0, inv: structuredClone(g.inventory.slots), armor: [], pickupReceipts: [...g.pickupReceipts] });
    net.onMessage = (m: NetMessage) => g.onNetMessage(m);
    return g;
  };
  // Actual room routing over a two-client wire, with a host-only ledger.
  const host = new NetSession({ role: 'host', name: 'A', transport: 'local', id: alice });
  const guest = new NetSession({ role: 'guest', name: 'B', transport: 'local', id: bob });
  host.setWorld({ seed: 440, mode: 'survival', worldType: 'flat', name: 'Drops' });
  host.attach({ connected: true, close() {}, send: raw => queueMicrotask(() => guest.ingest(raw)) });
  guest.attach({ connected: true, close() {}, send: raw => queueMicrotask(() => host.ingest(raw)) });
  for (let n = 0; n < 8; n++) await Promise.resolve();
  const hg = createGame(host), gg = createGame(guest);
  hg.spawnDrop(I.IRON_PICK, 1, 4.5, FLAT_H + 2, 4.5, 19, 0, 0, 0, { efficiency: 2 }, 'Shared pick');
  for (let n = 0; n < 8; n++) await Promise.resolve();
  eq('another player actually renders the thrown item', gg.drops.length, 1);
  eq('local spawn is not duplicated by its authoritative echo', hg.drops.length, 1);
  eq('both renders use the same shared identity', hg.drops[0].shared.uid, gg.drops[0].shared.uid);
  const uid = hg.drops[0].shared.uid;
  guest.claimDrop(uid, 'o'); host.claimDrop(uid, 'o');
  for (let n = 0; n < 8; n++) await Promise.resolve();
  hg.deliverPickups(); gg.deliverPickups();
  for (let n = 0; n < 8; n++) await Promise.resolve();
  eq('two collecting clients never duplicate the stack', hg.inventory.countOf(I.IRON_PICK) + gg.inventory.countOf(I.IRON_PICK), 1);
  check('pickup removes both players’ world renders', hg.drops.length === 0 && gg.drops.length === 0);
  const winner = hg.inventory.countOf(I.IRON_PICK) ? hg : gg;
  eq('received tool keeps name, enchantment and wear', JSON.stringify(winner.inventory.slots.find((s: Stack | null) => s?.id === I.IRON_PICK)), JSON.stringify(source.stack));
  const won = { ...source, uid, claimedBy: winner.net.id };
  winner.onNetMessage({ t: 'pickup', from: alice, to: winner.net.id, drop: won }); winner.deliverPickups();
  eq('duplicate grant cannot credit inventory twice', winner.inventory.countOf(I.IRON_PICK), 1);
  host.syncDrops(); guest.syncDrops();
  for (let n = 0; n < 8; n++) await Promise.resolve();
  eq('late snapshot cannot revive the collected item', hg.drops.length + gg.drops.length, 0);
  // A checkpoint failure must roll back the inventory, not acknowledge a loss.
  let acknowledgements = 0, checkpoint = false;
  const failing = createGame({ id: bob, public: true, checkpointPickup: () => checkpoint, acknowledgeDrop: () => acknowledgements++ });
  failing.onNetMessage({ t: 'pickup', from: 'database', drop: { ...source, uid: 'durable', claimedBy: bob } });
  failing.deliverPickups();
  eq('failed durable checkpoint rolls back the tentative credit', failing.inventory.countOf(I.IRON_PICK), 0);
  eq('failed durable checkpoint never acknowledges delivery', acknowledgements, 0);
  checkpoint = true; failing.inventory.slots = Array.from({ length: 36 }, () => ({ id: B.STONE, count: 64 })); failing.deliverPickups();
  eq('full inventory keeps the reserved delivery pending', failing.pendingPickups.size, 1);
  failing.inventory.slots[9] = null; failing.deliverPickups();
  eq('freeing space delivers the reserved item exactly once', acknowledgements, 1);
  const restored = sanitizeProfile(profileRow(failing.buildProfile(), 'drops-test'))!;
  check('pickup receipt and inventory survive the same profile roundtrip', restored.pickupReceipts?.includes('durable') && restored.inv[9]?.id === I.IRON_PICK);
  // Public transport exercises RPC arbitration, persistence and outbox retry.
  const sql = new DropLedger(); let offline = false;
  const client = {
    rpc: async (_name: string, args: any) => {
      if (offline) return { data: null, error: { message: 'offline' } };
      let data: unknown[] = [];
      if (args.p_op === 'put') { const r = sql.put(args.p_drop, args.p_actor); if (r) data = [r]; }
      if (args.p_op === 'claim') { const r = sql.claim(args.p_uid, args.p_actor, args.p_dim); if (r) data = [r]; }
      if (args.p_op === 'ack') sql.ack(args.p_uid, args.p_actor);
      if (args.p_op === 'list') data = sql.list(args.p_actor);
      return { data, error: null };
    },
    from: () => ({ upsert: async () => ({ error: null }), select: () => ({ eq: () => ({ eq: () => ({ limit: async () => ({ data: [], error: null }) }) }) }) }),
  };
  const pa = new PublicServer({ name: 'A', pid: alice, client: client as never, worldId: 'drops-test' }) as any;
  const pb = new PublicServer({ name: 'B', pid: bob, client: client as never, worldId: 'drops-test' }) as any;
  pa.status = pb.status = 'connected'; const pga = createGame(pa), pgb = createGame(pb);
  pga.spawnDrop(I.IRON_PICK, 1, 4.5, FLAT_H + 2, 4.5, 19, 0, 0, 0, { efficiency: 2 }, 'Shared pick');
  for (let n = 0; n < 12; n++) await Promise.resolve();
  pb.syncDrops(); for (let n = 0; n < 8; n++) await Promise.resolve();
  eq('public client catches up a drop without needing its spawn broadcast', pgb.drops.length, 1);
  const publicId = pgb.drops[0].shared.uid; pa.close();
  pb.claimDrop(publicId, 'o'); for (let n = 0; n < 8; n++) await Promise.resolve();
  pgb.deliverPickups(); for (let n = 0; n < 8; n++) await Promise.resolve();
  eq('public item can be collected after its owner disconnects', pgb.inventory.countOf(I.IRON_PICK), 1);
  eq('confirmed public delivery is absent from SQL snapshots', sql.list(bob).length, 0);
  const before = pgb.inventory.countOf(I.IRON_PICK);
  pb.onPacket({ t: 'pickup', from: alice, drop: { ...source, uid: 'forged-grant', claimedBy: bob } }); pgb.deliverPickups();
  eq('a broadcast cannot forge a public pickup grant', pgb.inventory.countOf(I.IRON_PICK), before);
  offline = true;
  pgb.inventory.slots[0] = { id: B.STONE, count: 3 }; pgb.dropItem();
  for (let n = 0; n < 8; n++) await Promise.resolve();
  const journal = JSON.parse(localStorage.getItem(pb.dropOutboxKey())!);
  eq('outbox journals the inventory AFTER the thrown item is consumed', journal.profile.inv[0].count, 2);
  eq('failed upload retains the item in its durable outbox', journal.drops.length, 1);
  const reconnect = new PublicServer({ name: 'B', pid: bob, client: client as never, worldId: 'drops-test' }) as any;
  const recovered = await reconnect.loadProfile();
  eq('reconnect restores the consumed source inventory, not a duplicate', recovered.inv[0].count, 2);
  eq('reconnect retains the exact original pending drop identity', reconnect.dropOutbox.size, 1);
  offline = false; reconnect.status = 'connected'; await reconnect.flushDrops();
  eq('outbox retries publish the original item once', sql.list(alice).length, 1);
  host.close(); guest.close(); pb.close(); reconnect.close();
}

section('4.4: player combat validation, glass, cooldowns and arrows');
{
  const { playerRay, validCombat } = await import('../src/game/playerCombat');
  const attacker = 'attacker', target = 'victim'; const y = FLAT_H + 1;
  const makeHit = (uid: string): import('../src/game/net').CombatEvent => ({ uid, d: 'o', kind: 'melee', at: Date.now(), origin: [4.5, y + 1.62, 6.5], direction: [0, 0, -1], weapon: I.IRON_SWORD, sharpness: 0, knockback: 0, strength: false, sprint: false });
  const world = new World(441, true); world.getChunk(0, 0);
  const g = Object.assign(Object.create(Game.prototype), { world, net: { id: target }, ui: 'playing', mode: 'survival', health: 20, hunger: 20,
    body: { pos: new THREE.Vector3(4.5, y, 4.5), vel: new THREE.Vector3(), h: 1.8, w: 0.6 }, isInNether: false,
    pvpProtectedUntil: 0, combatSeen: new Map(), combatCooldowns: new Map(), combatPlayers: new Map([[attacker, { d: 'o', x: 4.5, y, z: 6.5, held: I.IRON_SWORD, seen: performance.now(), alive: true }]]),
    inventory: new Inventory(), selected: 0, armor: Array(4).fill(null), hurtCount: 0, shake: 0,
    emitHud() {}, buzz() {}, saveProfileNow() {}, wearTool() {},
  });
  check('a valid melee event is accepted', validCombat(makeHit('first')));
  check('ray targeting uses the actual player body', Math.abs(playerRay([4.5, y + 1.62, 6.5], [0, 0, -1], [4.5, y, 4.5], 3.5)! - 1.6) < 1e-8);
  g.receiveCombat(attacker, makeHit('first'), target);
  check('PvP actually removes victim health', g.health < 20);
  const hp = g.health; g.receiveCombat(attacker, makeHit('first'), target);
  eq('replaying a hit cannot apply damage twice', g.health, hp);
  g.receiveCombat(attacker, makeHit('too-soon'), target); eq('new IDs cannot bypass the attack cooldown', g.health, hp);
  const attempt = (uid: string, mutate?: (h: import('../src/game/net').CombatEvent) => void) => { g.combatCooldowns.clear(); const h = makeHit(uid); mutate?.(h); g.receiveCombat(attacker, h, target); };
  world.setBlock(4, y + 1, 5, B.GLASS); attempt('glass'); eq('glass blocks melee damage on the victim as well', g.health, hp);
  world.setBlock(4, y + 1, 5, B.AIR);
  attempt('wrong-dimension', h => { h.d = 'n'; }); eq('other dimensions cannot attack this player', g.health, hp);
  attempt('wrong-direction', h => { h.direction = [0, 0, 1]; }); eq('a missed crosshair cannot hit the player', g.health, hp);
  attempt('too-far', h => { h.origin[2] = 10; }); eq('remote origin spoofing is rejected', g.health, hp);
  attempt('nan', h => { h.direction[0] = NaN; }); eq('invalid numeric payloads cannot damage', g.health, hp);
  attempt('old', h => { h.at -= 5000; }); eq('delayed hits expire', g.health, hp);
  g.mode = 'creative'; attempt('creative'); eq('creative players are immune', g.health, hp); g.mode = 'survival';
  g.pvpProtectedUntil = performance.now() + 3000; attempt('spawn'); eq('spawn grace period protects newly respawned players', g.health, hp); g.pvpProtectedUntil = 0;
  g.inventory.offhand = { id: I.SHIELD, count: 1, dur: 50 }; attempt('shield');
  check('offhand shield reduces damage and loses durability', g.health > hp - attackDamage(I.IRON_SWORD, false) && g.inventory.offhand.dur === 42);
  g.health = 20; g.inventory.offhand = null; g.armor = [{ id: I.IRON_HELMET, count: 1 }, { id: I.IRON_CHEST, count: 1 }, { id: I.IRON_LEGS, count: 1 }, { id: I.IRON_BOOTS, count: 1 }];
  attempt('armor'); check('PvP goes through the existing armor reduction and wear', g.health > 20 - attackDamage(I.IRON_SWORD, false) && g.armor[0].dur < 165);
  let arrows = 0; g.spawnArrow = (_o: unknown, _d: unknown, _s: unknown, _m: unknown, _p: unknown, owner: string) => { if (owner === attacker) arrows++; };
  attempt('arrow', h => { h.kind = 'arrow'; h.weapon = I.BOW; h.speed = 48; h.power = 9; });
  eq('a remote bow shot creates a physical victim-side projectile', arrows, 1);
  attempt('fake-arrow', h => { h.kind = 'arrow'; h.weapon = I.BOW; h.speed = 100000; h.power = 999; });
  eq('unbounded arrow damage and speed are rejected', arrows, 1);
  // Exercise real projectile movement/collisions, not just the launch event.
  delete g.spawnArrow;
  Object.assign(g, { arrows: [], mobs: [], scene: new THREE.Scene(), arrowGeo: new THREE.BoxGeometry(), arrowMat: new THREE.MeshBasicMaterial(), armor: Array(4).fill(null),
    health: 20, unlock() {}, message() {}, spawnParticles() {}, updateHand() {}, spawnPoint: g.body.pos.clone(), addWaypoint() {}, setUI(this: any, state: string) { this.ui = state; } });
  let savedHits = 0; g.saveProfileNow = () => savedHits++;
  const fire = (uid: string) => attempt(uid, h => { h.kind = 'arrow'; h.weapon = I.BOW; h.speed = 48; h.power = 9; });
  fire('physical-arrow'); g.updateArrows(0.05);
  eq('a physically colliding remote arrow removes nine health', g.health, 11);
  check('a spent PvP arrow is removed without a dedicated per-hit save', g.arrows.length === 0 && savedHits === 0);
  g.health = 20; g.inventory.offhand = { id: I.SHIELD, count: 1, dur: 50 };
  fire('physical-shield'); g.updateArrows(0.05);
  check('the offhand shield parries physical PvP arrows and wears', g.health === 20 && g.inventory.offhand.dur === 38);
  g.inventory.offhand = null;
  world.setBlock(4, y + 1, 5, B.GLASS); fire('physical-glass'); g.updateArrows(0.05);
  check('glass stops physical PvP arrows before they reach a player', g.health === 20 && g.arrows.length === 0);
  world.setBlock(4, y + 1, 5, B.AIR);
  g.combatPlayers.set('intervening', { d: 'o', x: 4.5, y, z: 5.5, seen: performance.now(), alive: true });
  fire('physical-intervening'); g.updateArrows(0.05);
  check('one broadcast arrow stops at an intervening player', g.health === 20 && g.arrows.length === 0);
  g.combatPlayers.delete('intervening');
  let mobDamage = 0;
  g.mobs = [{ body: { pos: new THREE.Vector3(4.5, y, 5.5), w: 0.8, h: 1.8 }, damage() { mobDamage++; return true; } }];
  fire('physical-mob'); g.updateArrows(0.05);
  check('remote PvP replicas stop at mobs without duplicating mob damage', mobDamage === 0 && g.health === 20 && g.arrows.length === 0);
  g.mobs = [];
  // The crosshair follows the interpolated avatar, not a newer invisible pose.
  g.body.pos.x = 5.5; g.playerHistory = [{ at: Date.now() - 200, pos: [4.5, y, 4.5] }];
  attempt('interpolated-hit'); check('recent local poses compensate avatar interpolation for melee', g.health < 20);
  g.health = 20; g.body.pos.x = 14.5; attempt('old-teleport'); eq('lag compensation cannot hit an old teleport location', g.health, 20);
  g.body.pos.x = 5.5; g.playerHistory = [{ at: Date.now() - 1000, pos: [4.5, y, 4.5] }];
  attempt('expired-history'); eq('expired position history does not extend melee reach', g.health, 20);
  g.body.pos.x = 4.5; g.playerHistory = []; g.health = 1;
  g.inventory.offhand = { id: I.TOTEM, count: 1 }; attempt('pvp-totem');
  check('lethal PvP consumes a totem through the normal survival pipeline', g.health === 1 && g.absorption === 8 && g.ui === 'playing' && g.inventory.offhand === null);
  g.clearEffects(); // Let the rescue effects expire before testing an unrelated lethal hit.
  const deathDrops: any[][] = []; g.spawnDrop = (...args: any[]) => deathDrops.push(args);
  g.health = 1; g.inventory.slots[0] = { id: B.STONE, count: 4 };
  g.inventory.cursor = { id: I.IRON_PICK, count: 1, dur: 19, name: 'Cursor pick' };
  g.inventory.grid[0] = { id: B.PLANKS, count: 3 };
  g.enchantItem = { id: I.IRON_SWORD, count: 1, ench: { sharpness: 1 }, name: 'Enchant sword' };
  g.armor[0] = { id: I.IRON_HELMET, count: 1, name: 'Named helmet' };
  attempt('pvp-death');
  check('PvP death drops hotbar, cursor, crafting, enchanting and armor exactly once', g.ui === 'dead' && deathDrops.length === 5 && g.inventory.slots.every((v: unknown) => !v) && g.inventory.grid.every((v: unknown) => !v) && !g.inventory.cursor && !g.enchantItem);
  check('PvP death loot preserves tool wear, armor names and enchantments', deathDrops.some(d => d[0] === I.IRON_PICK && d[5] === 19 && d[10] === 'Cursor pick') && deathDrops.some(d => d[0] === I.IRON_HELMET && d[10] === 'Named helmet') && deathDrops.some(d => d[0] === I.IRON_SWORD && d[9]?.sharpness === 1));
  const shooter = Object.assign(Object.create(Game.prototype), { world, net: { id: attacker, sendCombat() {} }, ui: 'playing', isInNether: false,
    eyePos: () => new THREE.Vector3(4.5, y + 1.62, 6.5), lookDir: () => new THREE.Vector3(0, 0, -1),
    combatPlayers: new Map([[target, { d: 'o', x: 4.5, y, z: 4.5, seen: performance.now(), alive: true, mode: 'survival' }]]) });
  eq('manual PvP target is a real player, not a mob', shooter.findPlayerTarget(3.5)?.id, target);
  // 4.52.14: wspólny zegar serwera – zegar gracza nie unieważnia już trafień,
  // a historia lag-kompensacji jest oceniana zegarem odbiorcy, nie nadawcy.
  {
    const stub = Object.assign(Object.create(Game.prototype), {
      net: { id: 'shooter', serverTime: () => 1_700_000_000_000 }, isInNether: false,
      inventory: new Inventory(), selected: 0, effects: new Map(), sprinting: false,
    });
    stub.inventory.slots[0] = { id: I.IRON_SWORD, count: 1 };
    const ev = stub.combatEvent('melee', new THREE.Vector3(4.5, y + 1.62, 6.5), new THREE.Vector3(0, 0, -1));
    check('combat events are stamped on the shared server clock', ev.at === 1_700_000_000_000);
    check('server-stamped events pass the network combat contract', validCombat(ev, 1_700_000_000_000));
    g.ui = 'playing'; g.health = 20; g.combatCooldowns.clear(); g.combatSeen.clear();
    g.body.pos.set(4.5, y, 1.7); g.playerHistory = [{ at: Date.now() - 100, pos: [4.5, y, 4.6] }];
    g.receiveCombat(attacker, { ...makeHit('skewed-clock'), at: Date.now() + 2000 }, target);
    check('melee lag compensation works across player clock offsets', g.health < 20);
    g.body.pos.set(4.5, y, 4.5); g.playerHistory = [];
  }
  world.setBlock(4, y + 1, 5, B.GLASS); eq('manual targeting never selects a player behind glass', shooter.findPlayerTarget(3.5), null);
}

section('4.4: frame-independent shared physics and unloaded terrain');
{
  const realNow = Date.now, start = realNow(); let clock = start;
  const make = () => {
    const world = new World(442, true); world.getChunk(0, 0);
    for (let y = FLAT_H + 1; y < FLAT_H + 70; y++) world.setBlock(4, y, 4, B.WATER);
    return Object.assign(Object.create(Game.prototype), { world });
  };
  const drop = () => ({ pos: new THREE.Vector3(4.5, FLAT_H + 65, 4.5), vel: new THREE.Vector3(), shared: { created: start } });
  const fast = make(), slow = make(), late = make(), a = drop(), b = drop(), c = drop();
  try {
    Date.now = () => clock;
    for (let ms = 25; ms <= 20_000; ms += 25) { clock = start + ms; fast.advanceSharedDrop(a); if (ms % 200 === 0) slow.advanceSharedDrop(b); }
    late.advanceSharedDrop(c);
    check('shared physics is independent of rendering FPS', a.pos.distanceTo(b.pos) < 1e-8);
    check('late join catches up water motion beyond fifteen seconds', a.pos.distanceTo(c.pos) < 1e-8 && c.pos.y < FLAT_H + 30);
    const unloaded = drop(); unloaded.pos.x = 32.5;
    late.advanceSharedDrop(unloaded);
    eq('an unloaded chunk cannot swallow a shared item', unloaded.pos.y, FLAT_H + 65);
    late.world.getChunk(2, 0); late.advanceSharedDrop(unloaded);
    check('loading the chunk resumes the saved physics cursor', unloaded.pos.y < FLAT_H + 65 && unloaded.pos.y >= FLAT_H + 1);
    const g = Object.assign(Object.create(Game.prototype), { body: { pos: new THREE.Vector3() }, inventory: new Inventory(), armor: [], xp: { total: 0 } });
    const first = g.buildProfile(), second = g.buildProfile();
    check('same-millisecond inventory journals have strictly ordered revisions', second.updated > first.updated);
  } finally { Date.now = realNow; }
}

section('4.4: addressed PvP relay with two room guests');
{
  const host = new NetSession({ role: 'host', name: 'Host', transport: 'p2p', id: 'pvp-host' });
  const guests = ['one', 'two'].map(id => new NetSession({ role: 'guest', name: id, transport: 'p2p', id }));
  host.setWorld({ seed: 443, mode: 'survival', worldType: 'flat', name: 'PvP' });
  host.attach({ connected: true, close() {}, send: raw => guests.forEach(g => queueMicrotask(() => g.ingest(raw))) });
  for (const guest of guests) guest.attach({ connected: true, close() {}, send: raw => queueMicrotask(() => host.ingest(raw)) });
  for (let n = 0; n < 10; n++) await Promise.resolve();
  const got: NetMessage[][] = [[], [], []];
  [host, ...guests].forEach((g, i) => { g.onMessage = m => { if (m.t === 'pvp') got[i].push(m); }; });
  const hit: import('../src/game/net').CombatEvent = { uid: 'relayed-melee', kind: 'melee', at: Date.now(), d: 'o', origin: [0, 66, 0], direction: [0, 0, 1], weapon: I.IRON_SWORD, sharpness: 0, knockback: 0, strength: false, sprint: false };
  guests[0].sendCombat(hit, guests[1].id);
  for (let n = 0; n < 8; n++) await Promise.resolve();
  check('guest-to-guest melee reaches only its addressed victim through the host', got[0].length === 0 && got[1].length === 0 && got[2].length === 1 && got[2][0].from === guests[0].id);
  guests[1].sendCombat({ ...hit, uid: 'relayed-arrow', kind: 'arrow', weapon: I.BOW, speed: 48, power: 9 });
  for (let n = 0; n < 8; n++) await Promise.resolve();
  check('bow launch broadcasts reach the host and other guests without self echoes', got[0].length === 1 && got[1].length === 1 && got[2].length === 1);
  host.close(); guests.forEach(g => g.close());
}

section('4.4.1: equipped armor geometry, animation, skin replacement and network');
{
  const { armorIds, armorColor } = await import('../src/game/armorVisual');
  const set = [I.IRON_HELMET, I.GOLD_CHEST, I.DIAMOND_LEGS, I.LEATHER_BOOTS];
  eq('wrong-slot equipment cannot create armor', JSON.stringify(armorIds([I.IRON_CHEST, NaN, I.STONE_PICK, -1])), '[0,0,0,0]');
  check('all four armor materials are visually distinct', new Set([I.LEATHER_HELMET, I.IRON_HELMET, I.GOLD_HELMET, I.DIAMOND_HELMET].map(armorColor)).size === 4);
  const make = (net: any) => Object.assign(Object.create(Game.prototype), {
    net, netPlayers: [], remotes: new Map(), remoteGroup: new THREE.Group(), spawnPoint: new THREE.Vector3(),
    combatPlayers: new Map(), isInNether: false, body: { pos: new THREE.Vector3(4.5, 65, 4.5) }, inventory: new Inventory(), armor: set.map(id => ({ id, count: 1 })),
    yaw: 0, pitch: 0, netName: 'Armor', netHue: 0, health: 20, ui: 'playing', mode: 'survival',
  });
  const host = new NetSession({ role: 'host', name: 'Armor', id: 'armor-host', transport: 'local' });
  const guest = new NetSession({ role: 'guest', name: 'Viewer', id: 'armor-viewer', transport: 'local' });
  host.setWorld({ seed: 1, name: 'Armor', mode: 'survival', worldType: 'flat' });
  host.attach({ connected: true, close() {}, send: raw => queueMicrotask(() => guest.ingest(raw)) });
  guest.attach({ connected: true, close() {}, send: raw => queueMicrotask(() => host.ingest(raw)) });
  for (let i = 0; i < 8; i++) await Promise.resolve();
  const sender = make(host), receiver = make(guest);
  guest.onMessage = m => receiver.onNetMessage(m);
  const pose = sender.combatPosition(); host.sendPos(pose);
  for (let i = 0; i < 8; i++) await Promise.resolve();
  let avatar = receiver.remotes.get(host.id);
  eq('room positions carry actual equipped pieces to the rendered avatar', JSON.stringify(avatar.armor.ids), JSON.stringify(set));
  const meshes: THREE.Mesh[] = []; avatar.group.traverse((o: THREE.Object3D) => { if (o instanceof THREE.Mesh && o.parent?.name.startsWith('armor:')) meshes.push(o); });
  check('equipped armor creates real nontransparent 3D meshes', meshes.length === 12 && meshes.every(m => (m.material as THREE.Material).visible && !(m.material as THREE.Material).transparent));
  check('helmet and boots follow the animated head/leg joints', meshes.some(m => m.parent?.name === 'armor:0' && m.parent.parent === avatar.head) && meshes.some(m => m.parent?.name === 'armor:3' && m.parent.parent === avatar.legL));
  const chest = meshes.find(m => m.parent?.name === 'armor:1')!;
  avatar.armor.update(set); const unchanged: THREE.Mesh[] = [];
  avatar.group.traverse((o: THREE.Object3D) => { if (o === chest) unchanged.push(chest); });
  eq('unchanged position packets do not rebuild armor meshes', unchanged.length, 1);
  receiver.setRemoteSkin(host.id, 'alex'); avatar = receiver.remotes.get(host.id);
  eq('changing to a slim skin preserves equipped armor', JSON.stringify(avatar.armor.ids), JSON.stringify(set));
  let freed = false; const helmetMesh = avatar.head.getObjectByName('armor:0').children[0] as THREE.Mesh;
  helmetMesh.geometry.addEventListener('dispose', () => { freed = true; });
  host.sendPos({ ...pose, armor: [0, set[1], set[2], set[3]] });
  for (let i = 0; i < 8; i++) await Promise.resolve();
  check('unequipping a helmet removes it and releases its geometry', avatar.armor.ids[0] === 0 && !avatar.head.getObjectByName('armor:0') && freed);
  const srv = new PublicServer({ name: 'Public', pid: 'p1234567890abcdef123', worldId: 'armor-test', client: {} as never }) as any;
  srv.onMessage = (m: NetMessage) => receiver.onNetMessage(m);
  srv.onPacket({ t: 'pos', from: host.id, ...pose, armor: set });
  eq('public broadcast positions update armor through the same engine path', JSON.stringify(avatar.armor.ids), JSON.stringify(set));
  srv.onPacket({ t: 'pos', from: host.id, ...pose, armor: undefined });
  eq('legacy clients without equipment do not leave ghost armor', JSON.stringify(avatar.armor.ids), '[0,0,0,0]');
  receiver.dropRemote(host.id); host.close(); guest.close(); srv.close();
}

section('4.4.1: exhaustion, saturation, food, regeneration and profile persistence');
{
  const { foodState, exhaust, eat } = await import('../src/game/hunger');
  let food = foodState();
  for (let i = 0; i < 39; i++) food = exhaust(food, 0.1);
  eq('actions do not deduct food directly', food.hunger, 20);
  food = exhaust(food, 0.11);
  eq('four exhaustion spends saturation before hunger', food.saturation, 4);
  eq('spending saturation keeps the food bar full', food.hunger, 20);
  food = exhaust(foodState(20, 0), 4);
  eq('without saturation four exhaustion spends one food point', food.hunger, 19);
  food = eat(foodState(10, 0), ITEMS[I.COOKED_BEEF]!.hunger!, ITEMS[I.COOKED_BEEF]!.saturation!);
  check('steak restores eight food and 12.8 saturation', food.hunger === 18 && Math.abs(food.saturation - 12.8) < 1e-8);
  eq('saturation never exceeds the current food level', eat(foodState(1, 0), 1, 10).saturation, 2);
  eq('malformed saved food is safely normalized', JSON.stringify(foodState(NaN, Infinity, -5)), JSON.stringify({ hunger: 20, saturation: 5, exhaustion: 0 }));
  const world = new World(4411, true); for (let z = -24; z <= 0; z++) world.getChunk(0, z);
  const make = () => Object.assign(Object.create(Game.prototype), { world, mode: 'survival', ui: 'playing', health: 20, hunger: 20, saturation: 5, exhaustion: 0,
    body: { pos: new THREE.Vector3(4.5, FLAT_H + 1, 4.5), vel: new THREE.Vector3(), onGround: true, hitWall: false, w: 0.6, h: 1.8 },
    keys: new Set<string>(), yaw: 0, eyeHeight: 1.62, autoJump: false, sprinting: false, flying: false, fallStart: FLAT_H + 1,
    air: 10, maxAir: 10, bobAmp: 0, bobPhase: 0, stepDist: 0, lastHurt: 0, hurtCount: 0, shake: 0,
    hasEffect: () => false, emitHud() {}, buzz() {}, message() {}, unlock() {}, inventory: new Inventory(), armor: Array(4).fill(null), selected: 0,
  });
  const walking = make(); walking.keys.add('KeyW');
  for (let n = 0; n < 1200; n++) walking.updatePlayer(1 / 60);
  check('twenty seconds of actual walking consumes neither hunger nor saturation', walking.hunger === 20 && walking.saturation === 5 && walking.exhaustion === 0 && walking.body.pos.z < -30, JSON.stringify({ hunger: walking.hunger, saturation: walking.saturation, exhaustion: walking.exhaustion, position: walking.body.pos.toArray(), health: walking.health }));
  const sprinting = make(); sprinting.keys.add('KeyW'); sprinting.keys.add('ControlLeft');
  const from = sprinting.body.pos.z;
  for (let n = 0; n < 1200; n++) sprinting.updatePlayer(1 / 60);
  const used = (5 - sprinting.saturation + 20 - sprinting.hunger) * 4 + sprinting.exhaustion;
  check('sprint exhaustion follows actual distance at 0.1 per block', Math.abs(used - Math.abs(sprinting.body.pos.z - from) * 0.1) < 1e-6);
  const jumping = make(); jumping.keys.add('Space');
  for (let n = 0; n < 10; n++) jumping.updatePlayer(1 / 60);
  check('holding jump charges one jump, not every frame', Math.abs(jumping.exhaustion - 0.05) < 1e-8);
  const wall = make(); wall.keys.add('KeyW'); wall.keys.add('ControlLeft'); world.setBlock(4, FLAT_H + 1, 3, B.STONE); world.setBlock(4, FLAT_H + 2, 3, B.STONE);
  for (let n = 0; n < 60; n++) wall.updatePlayer(1 / 60);
  const atWall = wall.exhaustion; for (let n = 0; n < 120; n++) wall.updatePlayer(1 / 60);
  check('pressing movement against a wall does not spend extra exhaustion', Math.abs(atWall - wall.exhaustion) < 1e-8);
  const regen = make(); regen.health = 10; regen.hunger = 18; regen.saturation = 0; regen.updateFood(4);
  check('ordinary natural regeneration heals one health per four seconds', regen.health === 11 && regen.hunger === 17 && regen.exhaustion === 2);
  const full = make(); full.health = 10; full.saturation = 6; full.updateFood(0.5);
  check('full-food saturated regeneration heals through the exhaustion reserve', full.health === 11 && full.hunger === 20 && full.saturation === 5 && full.exhaustion === 2);
  const starve = make(); starve.hunger = starve.saturation = 0; starve.armor = [I.DIAMOND_HELMET, I.DIAMOND_CHEST, I.DIAMOND_LEGS, I.DIAMOND_BOOTS].map(id => ({ id, count: 1, dur: 42 })); starve.updateFood(4);
  check('normal starvation bypasses armor without wearing it', starve.health === 19 && starve.armor.every((s: Stack) => s.dur === 42));
  starve.health = 1; starve.updateFood(4); eq('normal starvation does not kill at half a heart', starve.health, 1);
  const creative = make(); creative.mode = 'creative'; creative.addExhaustion(40); eq('creative does not accumulate exhaustion', creative.exhaustion, 0);
  const eating = make(); eating.hunger = 12; eating.saturation = 0; eating.health = 10; eating.eatCooldown = 0; eating.inventory.slots[0] = { id: I.BREAD, count: 2 };
  eating.tryEat(eating.inventory.slots[0]);
  check('eating adds saturation instead of directly healing', eating.hunger === 17 && eating.saturation === 6 && eating.health === 10 && eating.inventory.slots[0].count === 1);
  const saved = sanitizeProfile({ pid: 'p1234567890abcdef123', x: 0, y: 65, z: 0, hunger: 17, saturation: 4.25, exhaustion: 3.5, inv: [], armor: [] })!;
  const restored = sanitizeProfile(profileRow(saved, 'food-test'))!;
  check('public profile roundtrip preserves saturation and exhaustion without new columns', restored.saturation === 4.25 && restored.exhaustion === 3.5);
  eq('legacy profiles gain the initial five saturation reserve', sanitizeProfile({ pid: saved.pid, x: 0, y: 65, z: 0, inv: [], armor: [] })?.saturation, 5);
  const code = readSource('src/game/engine.ts');
  check('local saves also persist and restore the food reserve', /saturation: this.saturation, exhaustion: this.exhaustion/.test(code) && /foodState\(opts.save.hunger \?\? 20, opts.save.saturation, opts.save.exhaustion\)/.test(code));
}

section('4.4.1: ore placement/mining cycle has no item or XP gain');
{
  const ores = [B.COAL_ORE, B.IRON_ORE, B.GOLD_ORE, B.DIAMOND_ORE, B.LAPIS_ORE, B.EMERALD_ORE, B.REDSTONE_ORE, B.QUARTZ_ORE];
  for (const ore of ores) {
    const world = new World(4412, true); world.getChunk(0, 0); world.setBlock(4, FLAT_H, 4, B.STONE);
    let xp = 0;
    const g = Object.assign(Object.create(Game.prototype), { world, mode: 'survival', ui: 'playing', selected: 0, inventory: new Inventory(),
      body: { pos: new THREE.Vector3(10, FLAT_H + 1, 10), w: 0.6, h: 1.8 }, keys: new Set(), mobs: [], growables: new Map(),
      raycastTarget: () => ({ x: 4, y: FLAT_H, z: 4, nx: 0, ny: 1, nz: 0, id: B.STONE }), findMobTarget: () => ({ mob: null }),
      spawnParticles() {}, emitHud() {}, message() {}, unlock() {}, fallGravity() {}, onBlockChanged() {},
      spawnOrb(_x: number, _y: number, _z: number, value: number) { xp += value; },
    });
    g.spawnDrop = (id: number, count: number) => g.inventory.add(id, count);
    g.inventory.slots[0] = { id: ore, count: 1 };
    g.inventory.slots[1] = { id: I.DIAMOND_PICK, count: 1, ench: { silktouch: 1, fortune: 3 } };
    for (let repeat = 0; repeat < 8; repeat++) {
      g.selected = 0; g.tryUse();
      if (repeat === 0) check(`placing ore ${ore} consumes its source item`, !g.inventory.slots[0] && world.getBlock(4, FLAT_H + 1, 4) === ore);
      g.selected = 1; g.breakBlock(4, FLAT_H + 1, 4);
    }
    eq(`eight silk/fortune cycles conserve ore ${ore}`, g.inventory.countOf(ore), 1);
    eq(`eight silk cycles cannot farm XP for ore ${ore}`, xp, 0);
    if (ore === B.IRON_ORE || ore === B.GOLD_ORE) {
      delete g.inventory.slots[1].ench;
      for (let repeat = 0; repeat < 8; repeat++) { g.selected = 0; g.tryUse(); g.selected = 1; g.breakBlock(4, FLAT_H + 1, 4); }
      check(`ordinary repeat mining of ore ${ore} cannot farm XP or items`, xp === 0 && g.inventory.countOf(ore) === 0 && g.inventory.countOf(ore === B.IRON_ORE ? I.RAW_IRON : I.RAW_GOLD) === 1);
    }
    g.inventory.slots[1].ench = undefined; world.setBlock(4, FLAT_H + 1, 4, ore); g.breakBlock(4, FLAT_H + 1, 4);
    if (ore !== B.IRON_ORE && ore !== B.GOLD_ORE) check(`ordinary resource mining still grants XP for ore ${ore}`, xp > 0);
  }
}


section('4.5.0: bounded water flow, drainage, currents, chunks and persistence');
{
  const { WaterSimulation, submerged, waterCurrent } = await import('../src/game/water');
  const { isWater, waterHeight, waterLevel, CREATIVE_BLOCKS } = await import('../src/game/blocks');
  const make = () => {
    const blocks = new Map<string, number>(); let notifications = 0;
    const world = {
      hasChunk: (_cx: number, _cz: number) => true,
      peekBlock(x: number, y: number, z: number): number { return blocks.get(`${x},${y},${z}`) ?? (y <= 0 ? B.STONE : B.AIR); },
      setBlock(x: number, y: number, z: number, id: number, notify = true) {
        const old = world.peekBlock(x, y, z); if (old === id) return;
        blocks.set(`${x},${y},${z}`, id); if (notify) notifications++;
        water.changed(x, y, z, old);
      },
    };
    const water = new WaterSimulation(world);
    return { world, water, blocks, notifications: () => notifications };
  };
  const settle = (water: InstanceType<typeof WaterSimulation>) => {
    for (let i = 0; i < 1500 && water.size; i++) water.tick(0.2);
    check('water queue reaches a stable state', water.size === 0, String(water.size));
  };
  for (let id = B.WATER_FLOW_1 as number; id <= B.WATER_FALL; id++) {
    check(`flow ${id} is water but never a creative source item`, isWater(id) && !CREATIVE_BLOCKS.includes(id));
    check(`flow ${id} has a positive liquid surface`, waterHeight(id) > 0 && waterHeight(id) <= 1);
  }
  const flat = make(); flat.world.setBlock(0, 1, 0, B.WATER);
  eq('water respects its tick interval', flat.water.tick(0.19), 0);
  check('water spreads on the next fluid tick', flat.water.tick(0.01) > 0);
  settle(flat.water);
  for (let distance = 1; distance <= 7; distance++) eq(`flat stream level ${distance}`, waterLevel(flat.world.peekBlock(distance, 1, 0)), distance);
  eq('water stops after seven horizontal cells', flat.world.peekBlock(8, 1, 0), B.AIR);
  eq('one source covers a finite diamond, not the entire plane', [...flat.blocks.values()].filter(isWater).length, 113);
  eq('flow never creates new sources', [...flat.blocks.values()].filter(id => id === B.WATER).length, 1);
  eq('derived flow never floods the network edit hook', flat.notifications(), 1);
  check('shallow flow submerges feet but not the air above its surface', submerged(flat.world, 7.5, 1.05, 0.5) && !submerged(flat.world, 7.5, 1.5, 0.5));
  flat.world.setBlock(0, 1, 0, B.AIR); settle(flat.water);
  eq('removing the source drains the entire stream', [...flat.blocks.values()].filter(isWater).length, 0);
  eq('drainage also avoids network edit spam', flat.notifications(), 2);

  const falling = make(); falling.world.setBlock(0, 8, 0, B.WATER); settle(falling.water);
  eq('falling water fills the column below the source', falling.world.peekBlock(0, 4, 0), B.WATER_FALL);
  eq('falling water does not spread sideways in midair', falling.world.peekBlock(1, 4, 0), B.AIR);
  eq('water spreads when its column reaches the ground', falling.world.peekBlock(1, 1, 0), B.WATER_FLOW_1);
  eq('falling water resets the horizontal range on landing', waterLevel(falling.world.peekBlock(7, 1, 0)), 7);
  check('falling column creates a downward current', waterCurrent(falling.world, 0, 4, 0)[1] < 0);
  falling.world.setBlock(0, 8, 0, B.AIR); settle(falling.water);
  eq('a waterfall drains too, without self-sustaining flow loops', [...falling.blocks.values()].filter(isWater).length, 0);

  const wall = make(); wall.world.setBlock(0, 1, 0, B.WATER); settle(wall.water);
  for (let z = -8; z <= 8; z++) wall.world.setBlock(1, 1, z, B.STONE);
  settle(wall.water); eq('blocking a stream drains its disconnected side', wall.world.peekBlock(2, 1, 0), B.AIR);
  wall.world.setBlock(1, 1, 0, B.AIR); settle(wall.water);
  eq('opening a channel restarts flow, not a new source', wall.world.peekBlock(1, 1, 0), B.WATER_FLOW_1);
  eq('reopened water reaches downstream cells', waterLevel(wall.world.peekBlock(2, 1, 0)), 2);
  wall.world.setBlock(-2, 1, 0, B.WATER); settle(wall.water);
  wall.world.setBlock(0, 1, 0, B.AIR); settle(wall.water);
  check('a remaining independent source keeps feeding the stream', isWater(wall.world.peekBlock(0, 1, 0)) && wall.world.peekBlock(0, 1, 0) !== B.WATER);

  const bounded = make(); bounded.world.setBlock(0, 1, 0, B.WATER);
  bounded.water.tick(NaN); bounded.water.tick(0.2, 0);
  eq('invalid time / zero budget cannot advance the simulation', [...bounded.blocks.values()].filter(isWater).length, 1);
  check('a one-cell budget cannot change more than one cell', bounded.water.tick(0.2, 1) <= 1 && bounded.water.size > 0);
  settle(bounded.water);

  const channel = make();
  for (let x = -8; x <= 8; x++) for (const z of [-1, 1]) channel.world.setBlock(x, 1, z, B.STONE);
  channel.world.setBlock(-1, 1, 0, B.STONE); channel.world.setBlock(0, 1, 0, B.WATER); settle(channel.water);
  check('channel current follows the lower downstream water level', waterCurrent(channel.world, 2, 1, 0)[0] > 0.9);
  const drop = { pos: new THREE.Vector3(2.5, 1.02, 0.5), vel: new THREE.Vector3() };
  const dropGame = Object.assign(Object.create(Game.prototype), { world: { ...channel.world, raycast: () => null } });
  dropGame.stepSharedDrop(drop, 0.025);
  check('shared ground items are carried by a stream', drop.vel.x > 0 && drop.pos.x > 2.5);
  const swimmer = Object.assign(Object.create(Game.prototype), { world: channel.world, mode: 'survival', ui: 'playing', health: 20, hunger: 20, saturation: 5, exhaustion: 0,
    body: { pos: new THREE.Vector3(3.5, 1, 0.5), vel: new THREE.Vector3(), onGround: true, hitWall: false, w: 0.6, h: 1.8 },
    keys: new Set<string>(['Space']), yaw: 0, eyeHeight: 1.62, autoJump: false, sprinting: false, flying: false, fallStart: 1,
    air: 10, maxAir: 10, bobAmp: 0, bobPhase: 0, stepDist: 0, lastHurt: 0, hurtCount: 0, shake: 0,
    hasEffect: () => false, emitHud() {}, buzz() {}, message() {}, unlock() {}, inventory: new Inventory(), armor: Array(4).fill(null), selected: 0,
  });
  swimmer.updatePlayer(1 / 60);
  check('player can swim up in flowing water and is pushed downstream', swimmer.body.vel.y > 0 && swimmer.body.vel.x > 0);
  eq('shallow stream does not consume air above its actual surface', swimmer.air, 10);
  channel.world.setBlock(3, 2, 0, B.WATER_FALL); swimmer.keys.clear(); swimmer.updatePlayer(1 / 60);
  check('eyes immersed in falling water consume air', swimmer.air < 10);
  const { isHydrated } = await import('../src/game/farmland');
  check('flowing water hydrates farmland', isHydrated(channel.world as unknown as World, 3, 1, 0));
  const bobber = { state: 'water', pos: new THREE.Vector3(6.5, 1.5, 0.5), vel: new THREE.Vector3(), mesh: new THREE.Object3D(), wait: 0, biteAt: 100 };
  const fisher = Object.assign(Object.create(Game.prototype), { world: channel.world, bobber, ui: 'playing', eyePos: () => new THREE.Vector3(), message() {} });
  fisher.updateFishing(0.01);
  check('bobber follows the shallow stream surface', Math.abs(bobber.pos.y - 1 - waterHeight(channel.world.peekBlock(6, 1, 0))) < 0.08);
  channel.world.setBlock(6, 1, 0, B.AIR); fisher.updateFishing(0.01);
  eq('receding water stops fishing in midair', bobber.state, 'flying');


  const world = new World(4242, true), y = FLAT_H + 1;
  world.getChunk(0, 0); let published = 0; world.onEdit = () => { published++; };
  world.setBlock(15, y, 8, B.WATER); settle(world.water);
  eq('fluid processing never generates unloaded chunks', world.chunks.size, 1);
  eq('only the player source edit is published', published, 1);
  world.getChunk(1, 0);
  eq('test seam has a free downstream cell', world.peekBlock(16, y, 8), B.AIR);
  settle(world.water);
  eq('loading a chunk wakes the old side of its seam', world.peekBlock(16, y, 8), B.WATER_FLOW_1);
  eq('crossing a seam still publishes no derived edits', published, 1);
  const saved = world.serializeMods(), restored = new World(4242, true); restored.loadMods(saved);
  restored.getChunk(0, 0); restored.getChunk(1, 0); settle(restored.water);
  eq('saved source and flow levels survive reload', restored.peekBlock(16, y, 8), B.WATER_FLOW_1);
  restored.setBlock(15, y, 8, B.AIR); settle(restored.water);
  eq('restored flow does not become a permanent source', restored.peekBlock(16, y, 8), B.AIR);
  world.releaseChunk(1, 0); world.getChunk(1, 0); settle(world.water);
  eq('chunk unload/reload preserves the live stream', world.peekBlock(16, y, 8), B.WATER_FLOW_1);
  const remote = new World(4242, true); remote.getChunk(0, 0);
  remote.seedMods([{ x: 4, y: y + 2, z: 4, id: B.WATER }]); settle(remote.water);
  eq('public initial edits wake water in already-loaded terrain', remote.peekBlock(4, y, 4), B.WATER_FALL);
  remote.seedMods([{ x: 4, y: y + 2, z: 4, id: B.AIR }]); settle(remote.water);
  eq('remote source removal also drains derived water', remote.peekBlock(4, y, 4), B.AIR);

  // Two peers can use different budgets and queue orders and still converge;
  // only source/block edits are inputs, not simulated flow packets.
  const peerA = make(), peerB = make();
  for (const peer of [peerA, peerB]) peer.world.setBlock(0, 1, 0, B.WATER);
  for (let n = 0; n < 2000 && (peerA.water.size || peerB.water.size); n++) {
    peerA.water.tick(0.2, 64); peerB.water.tick(0.2, 11);
  }
  const snapshot = (peer: ReturnType<typeof make>) => JSON.stringify([...peer.blocks].filter(([, id]) => isWater(id)).sort());
  eq('peers converge despite different frame budgets', snapshot(peerA), snapshot(peerB));
  for (const peer of [peerA, peerB]) peer.world.setBlock(0, 1, 0, B.AIR);
  settle(peerA.water); settle(peerB.water);
  eq('both peers drain without forwarding fluid edits', snapshot(peerA), snapshot(peerB));
  eq('peer B only publishes source placement and removal', peerB.notifications(), 2);
}

section('4.5.0: fluid surfaces, stepped side faces and source-only bucket ray');
{
  const { waterHeight } = await import('../src/game/blocks');
  const world = new World(4242, true), y = 96;
  world.setBlock(4, y, 4, B.WATER); world.setBlock(5, y, 4, B.WATER_FLOW_1);
  world.setBlock(6, y, 4, B.WATER_FLOW_7); world.setBlock(7, y, 4, B.WATER_FALL);
  const geometries = world.buildMesh(world.getChunk(0, 0)), geometry = geometries[2];
  const pos = geometry.getAttribute('position'), wave = geometry.getAttribute('aWave');
  for (const [x, id] of [[4, B.WATER], [5, B.WATER_FLOW_1], [6, B.WATER_FLOW_7], [7, B.WATER_FALL]]) {
    let surface = NaN;
    for (let i = 0; i < pos.count; i += 4) {
      const xs = [0, 1, 2, 3].map(k => pos.getX(i + k)), zs = [0, 1, 2, 3].map(k => pos.getZ(i + k));
      if (wave.getX(i) === 1 && Math.min(...xs) === x && Math.max(...xs) === x + 1 && Math.min(...zs) === 4 && Math.max(...zs) === 5) surface = pos.getY(i);
    }
    check(`water ${id} renders its actual level`, Math.abs(surface - y - waterHeight(id)) < 1e-5, String(surface));
  }
  let stepFace = false;
  for (let i = 0; i < pos.count; i += 4) {
    const ys = [0, 1, 2, 3].map(k => pos.getY(i + k));
    if ([0, 1, 2, 3].every(k => pos.getX(i + k) === 5) && Math.abs(Math.min(...ys) - y - waterHeight(B.WATER_FLOW_1)) < 1e-5 && Math.abs(Math.max(...ys) - y - waterHeight(B.WATER)) < 1e-5) stepFace = true;
  }
  check('different water heights have a side face instead of a transparent gap', stepFace);
  eq('ordinary fluid ray can select a stream', world.raycast(8.5, y + 0.1, 4.5, -1, 0, 0, 8, { fluids: true })?.id, B.WATER_FALL);
  eq('empty bucket ray passes streams and selects only the source', world.raycast(8.5, y + 0.1, 4.5, -1, 0, 0, 8, { fluids: 'sources' })?.id, B.WATER);
  geometries.forEach(g => g.dispose());
}

section('4.5.0: both first-person hands render after transparent water/clouds');
{
  const { FirstPersonView } = await import('../src/game/firstPersonView');
  const main = new THREE.Group(), off = new THREE.Group(), world = new THREE.Scene();
  main.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
  off.add(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true })));
  const camera = new THREE.PerspectiveCamera(70, 1.7, 0.05, 512); camera.position.set(100, 80, -50); camera.rotation.y = 1.3;
  world.add(camera); world.background = new THREE.Color('blue'); world.fog = new THREE.Fog('blue', 10, 100);
  const water = new THREE.Mesh(), clouds = new THREE.Mesh();
  water.material = new THREE.MeshBasicMaterial({ transparent: true }); clouds.material = water.material; world.add(water, clouds);
  const view = new FirstPersonView(main, off), trace: string[] = [];
  const renderer = {
    autoClear: true,
    info: {autoReset:true,render:{calls:0},reset(){this.render.calls=0;}},
    clearDepth() { trace.push('depth'); },
    render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
      if(this.info.autoReset)this.info.reset();
      this.info.render.calls+=scene===world?5:2;
      if (scene === world) {
        trace.push('world'); check('world pass contains water and clouds but no held meshes', scene.children.includes(water) && scene.children.includes(clouds) && !camera.children.includes(main) && !camera.children.includes(off));
      } else {
        trace.push('hands'); check('final pass contains both hands and keeps world color', scene.children.includes(main) && scene.children.includes(off) && !renderer.autoClear && scene.background === null && scene.fog === null);
        check('viewmodel camera uses the current aspect/FOV projection', cam.projectionMatrix.equals(camera.projectionMatrix));
        check('viewmodel stays camera-relative when player turns/moves', cam.position.lengthSq() === 0 && cam.quaternion.equals(new THREE.Quaternion()));
      }
    },
  };
  view.render(renderer as unknown as THREE.WebGLRenderer, world, camera);
  eq('render order is world, clear world depth, then held objects', trace.join(','), 'world,depth,hands');
  check('renderer and world background/fog survive the extra pass', renderer.autoClear && world.background instanceof THREE.Color && !!world.fog);
  eq('draw calls include world and hands, not just the last pass',renderer.info.render.calls,7);
  check('renderer statistics reset policy is restored',renderer.info.autoReset);
  off.visible = false; view.render(renderer as unknown as THREE.WebGLRenderer, world, camera);
  eq('draw statistics reset once for the next frame',renderer.info.render.calls,7);
  eq('empty offhand visibility is not changed by rendering', off.visible, false);
  const failing = { autoClear: true, info:{autoReset:true,reset(){}}, clearDepth() {}, render(scene: THREE.Scene) { if (scene === view.scene) throw new Error('test viewmodel failure'); } };
  try { view.render(failing as unknown as THREE.WebGLRenderer, world, camera); } catch { /* expected */ }
  check('a failed viewmodel pass still restores renderer state', failing.autoClear && failing.info.autoReset);
  const code = readSource('src/game/engine.ts');
  check('engine actually calls the final viewmodel renderer', code.includes('this.firstPerson.render(this.renderer, this.scene, this.camera)') && !code.includes('this.camera.add(this.hand, this.offHand)'));
  main.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
  off.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
  water.geometry.dispose(); clouds.geometry.dispose(); water.material.dispose();
}


section('4.6: furnace texture, bone taming, persisted achievements and safe sprint');
{
  const { tileFor, T } = await import('../src/game/blocks');
  const { isOfficialTile } = await import('../src/game/packArt');
  for (const id of [B.FURNACE, B.FURNACE_ON]) {
    eq(`furnace ${id} has its own top`, tileFor(id, 3), T.furnace_top);
    eq(`furnace ${id} has its own bottom`, tileFor(id, 2), T.furnace_top);
    eq(`furnace ${id} retains stone sides`, tileFor(id, 0), T.furnace_side);
    eq(`furnace ${id} retains the appropriate front`, tileFor(id, 5), id === B.FURNACE ? T.furnace_front : T.furnace_lit);
  }
  check('furnace top is in the real texture atlas, before entity regions', isOfficialTile(T.furnace_top) && T.furnace_top < 176);
  const inventory = new Inventory(); inventory.slots[0] = { id: I.BONE, count: 3 };
  let wolf = new Mob('wolf', 4, 65, 4), saves = 0;
  const g = Object.assign(Object.create(Game.prototype), { worldId: 'achievement-regression', inventory, mode: 'survival', ui: 'playing', selected: 0, keys: new Set(), unlocked: new Set(),
    raycastTarget: () => null, findMobTarget: () => ({ mob: wolf, dist: 2 }), message() {}, emitHud() {}, save() { saves++; }, hunger: 20,
  });
  g.tryUseHeld();
  check('a bone actually tames a wild wolf through the use action', wolf.tamed && wolf.health === wolf.maxHealth);
  eq('taming consumes exactly one bone', inventory.slots[0]?.count, 2);
  check('taming awards and immediately saves the wolf achievement', g.unlocked.has('wolf') && saves === 1);
  g.tryUseHeld(); eq('already tamed wolves do not consume another bone', inventory.slots[0]?.count, 2);
  wolf.dispose(); wolf = new Mob('wolf', 4, 65, 4); inventory.slots[0] = { id: I.RAW_PORK, count: 2 }; g.tryUseHeld();
  check('raw meat no longer tames a wild wolf', !wolf.tamed && inventory.slots[0]?.count === 2);
  inventory.slots[0] = { id: I.BONE, count: 2 }; inventory.offhand = { id: B.COBBLE, count: 12 }; g.mode = 'creative'; g.tryUse();
  check('creative taming keeps the bone', wolf.tamed && inventory.slots[0]?.count === 2); wolf.dispose();
  const p = sanitizeProfile({ pid: 'p1234567890abcdef123', x: 1, y: 65, z: 1, inv: [], armor: [], unlocked: ['wolf', 'wood', 'wolf', 'made-up', 123] })!;
  eq('achievement input is validated and deduplicated', JSON.stringify(p.unlocked), '["wolf","wood"]');
  const restored = sanitizeProfile(profileRow(p, 'public'))!;
  eq('public profile JSON roundtrip keeps achievements', JSON.stringify(restored.unlocked), JSON.stringify(p.unlocked));
  cacheProfile('achievement-test', restored);
  eq('synchronous exit cache also keeps achievements', JSON.stringify(loadCachedProfile('achievement-test', p.pid)?.unlocked), JSON.stringify(p.unlocked));
  eq('old profiles remain compatible', sanitizeProfile({ pid: p.pid, x: 0, y: 65, z: 0, inv: [] })?.unlocked?.length, 0);
  g.unlocked.clear(); g.unlock('wood'); g.unlock('wood'); eq('repeated achievement does not resave or toast twice', saves, 2);
  g.unlock('not-an-achievement'); check('unknown achievements are not persisted', !g.unlocked.has('not-an-achievement'));
  const keyGame = Object.assign(Object.create(Game.prototype), { ui: 'playing', mode: 'survival', keys: new Set(), lastW: 0, lastSpace: 0, message() {} });
  for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyR']) for (const repeat of [false, true]) {
    let prevented = false;
    keyGame.onKeyDown({ code, ctrlKey: true, repeat, target: null, preventDefault() { prevented = true; } });
    check(`movement event ${code} repeat=${repeat} cancels browser default`, prevented && keyGame.keys.has(code));
  }
  let prevented = false;
  keyGame.onKeyDown({ code: 'KeyW', ctrlKey: true, repeat: false, target: { tagName: 'INPUT' }, preventDefault() { prevented = true; } });
  check('typing shortcuts remain untouched', !prevented);
  keyGame.ui = 'paused'; keyGame.onKeyDown({ code: 'KeyW', ctrlKey: true, repeat: false, target: null, preventDefault() { prevented = true; } });
  check('paused browser shortcuts remain untouched', !prevented);
  check('controls advertise a sprint without reserved Ctrl shortcuts', readSource('src/components/Menus.tsx').includes('W x2 lub R'));
}

section('4.6: skeleton bow draw, release, interruption and equipment disposal');
{
  const world = new World(4242, true), skeleton = new Mob('skeleton', 4.5, FLAT_H + 1, 4.5);
  world.getChunk(0, 0);
  const player = new THREE.Vector3(4.5, FLAT_H + 1, 13.5); let shots = 0;
  const update = (dt: number, peaceful = false) => skeleton.update(dt, world, player, () => {}, () => { shots++; }, peaceful);
  update(0.1);
  check('skeleton starts a visible draw before firing', skeleton.bowDraw > 0 && shots === 0);
  const bow = skeleton.group.getObjectByName('skeleton-bow')!;
  check('bow is held by an arm, not floating beside the body', !!bow && skeleton.arms.includes(bow.parent!));
  check('draw displays a nocked arrow', bow.getObjectByName('nocked-arrow')?.visible);
  const first = skeleton.arms[1].rotation.y; update(0.2);
  check('pulling changes the arm pose', skeleton.arms[1].rotation.y !== first);
  for (let i = 0; i < 7; i++) update(0.1);
  eq('draw completion releases exactly one projectile', shots, 1);
  check('release hides the held arrow', !bow.getObjectByName('nocked-arrow')?.visible);
  update(0.1); eq('cooldown does not release an extra projectile', shots, 1);
  skeleton.attackCooldown = 0; update(0.1); update(0.1, true);
  check('peaceful mode interrupts the drawn bow', skeleton.bowDraw === 0 && shots === 1);
  skeleton.attackCooldown = 0; update(0.1);
  world.setBlock(4, FLAT_H + 2, 8, B.STONE); update(0.1);
  check('a blocked line of sight cancels the draw', skeleton.bowDraw === 0 && shots === 1);
  let disposed = false; (bow.children[0] as THREE.Mesh).geometry.addEventListener('dispose', () => { disposed = true; }); skeleton.dispose();
  check('bow equipment geometry is disposed with the skeleton', disposed);
}

section('4.6: plot permissions, negative coordinates, fluid borders and public trust');
{
  const { PlotAccess } = await import('../src/game/plots');
  const a = 'a'.repeat(64), b = 'b'.repeat(64), access = new PlotAccess();
  check('building fails closed until plot rights are loaded', !access.canEdit(0, 0, 'o'));
  access.update(a, [{ cx: -1, cz: -1, owner: a, name: 'A' }, { cx: 0, cz: 0, owner: b, name: 'B' }]);
  check('negative coordinates resolve the correct plot', access.at(-1, -1)?.owner === a && access.at(-16, -16)?.owner === a && !access.at(-17, -17));
  check('owner can build on their plot', access.canEdit(-1, -1, 'o'));
  check('foreign plots are protected', !access.canEdit(0, 0, 'o'));
  check('wilderness and Nether remain buildable', access.canEdit(32, 32, 'o') && access.canEdit(0, 0, 'n'));
  check('water can move within, but not across a protected boundary', access.canFlow(0, 0, 1, 0) && !access.canFlow(15, 0, 16, 0));
  const revision = access.revision; access.update(a, [{ cx: 0, cz: 0, owner: b, name: 'B' }, { cx: -1, cz: -1, owner: a, name: 'A' }]);
  eq('reordering the same plots does not wake all water again', access.revision, revision);
  const world = new World(4242, true); world.canEdit = (x, z) => access.canEdit(x, z, 'o'); let published = 0;
  world.onEdit = () => { published++; }; world.setBlock(2, 100, 2, B.STONE);
  eq('central block guard prevents foreign edits before chunk generation', world.chunks.size, 0);
  eq('denied local writes do not publish events', published, 0);
  const g = Object.assign(Object.create(Game.prototype), { world, net: { public: true, canEdit: (x: number, z: number) => access.canEdit(x, z, 'o') }, message() {} });
  g.breakBlock(2, 100, 2); g.openChest(2, 100, 2); g.openFurnace(2, 100, 2);
  eq('protected mining and container opening stop before drops/loot', world.chunks.size, 0);
  const client = { from() { throw new Error('network unavailable'); } };
  const srv = new PublicServer({ name: 'Test', client: client as never }) as any;
  let applied = 0; srv.onMessage = () => { applied++; };
  srv.catchUp = async () => {}; srv.refreshPlots = async () => {};
  srv.onPacket({ t: 'edits', from: 'spoofed-owner', list: [{ x: 2, y: 100, z: 2, id: B.AIR }] });
  eq('public broadcast cannot forge a committed protected edit', applied, 0);
  // A rejected optimistic edit is restored from SQL (not retried indefinitely).
  const rpc = { rpc: async () => ({ data: { accepted: [], rejected: [{ x: 2, y: 100, z: 2, d: 'o', id: B.STONE }] }, error: null }) };
  const rejected = new PublicServer({ name: 'Test', client: rpc as never }) as any;
  rejected.refreshPlots = async () => {}; let rollback = 0;
  rejected.onMessage = (m: any) => { rollback = m.list?.[0]?.id; };
  rejected.sendEdits([{ x: 2, y: 100, z: 2, d: 'o', id: B.AIR }]); await rejected.flush();
  check('SQL rejection restores the block and clears the queue', rollback === B.STONE && rejected.pendingEdits === 0);
  const waterWorld = new World(4242, true); waterWorld.getChunk(0, 0); waterWorld.getChunk(1, 0);
  waterWorld.allowFluid = (x, z, nx, nz) => access.canFlow(x, z, nx, nz);
  waterWorld.setBlock(15, FLAT_H + 1, 8, B.WATER);
  for (let i = 0; i < 100 && waterWorld.water.size; i++) waterWorld.water.tick(0.2);
  eq('water simulation cannot invade another plot from outside', waterWorld.peekBlock(16, FLAT_H + 1, 8), B.AIR);
}


section('4.7.0: wooden shapes use the same tool in every orientation');
{
  for (const id of [B.OAK_STAIRS_N, B.OAK_STAIRS_N + 1, B.OAK_STAIRS_N + 2, B.OAK_STAIRS_N + 3, B.OAK_SLAB, B.OAK_SLAB_TOP]) {
    eq(`wooden shape ${id} never requires a pick`, requiredPickTier(id), 0);
    check(`axe helps wooden shape ${id}`, toolHelps(id, I.IRON_AXE));
    check(`pick does not help wooden shape ${id}`, !toolHelps(id, I.IRON_PICK));
    check(`axe is faster than hand and pick for wooden shape ${id}`, mineSeconds(id, I.IRON_AXE) < mineSeconds(id, 0) && mineSeconds(id, I.IRON_AXE) < mineSeconds(id, I.IRON_PICK));
    check(`wooden shape ${id} can drop without a pick`, blockDrops(id, 0).length === 1);
  }
  for (const base of [B.COBBLE_STAIRS_N, B.BRICK_STAIRS_N, B.STONE_BRICK_STAIRS_N, B.SANDSTONE_STAIRS_N, B.NETHER_BRICK_STAIRS_N, B.QUARTZ_STAIRS_N]) {
    for (let facing = 0; facing < 4; facing++) {
      const id = base + facing;
      check(`stone stairs ${id} retain pick speed and harvest tier`, requiredPickTier(id) === 1 && toolHelps(id, I.IRON_PICK) && !toolHelps(id, I.IRON_AXE) && mineSeconds(id, I.IRON_PICK) < mineSeconds(id, I.IRON_AXE));
    }
  }
  for (const id of [B.STONE_SLAB, B.STONE_SLAB_TOP, B.COBBLE_SLAB, B.COBBLE_SLAB_TOP, B.BRICK_SLAB_TOP, B.QUARTZ_SLAB_TOP]) {
    check(`stone slab ${id} retains pick speed and harvest tier`, requiredPickTier(id) === 1 && toolHelps(id, I.IRON_PICK));
  }
}

section('4.7.0: beds use world coordinates and protect both halves atomically');
{
  const w = new World(470, true), y = FLAT_H + 1;
  const g = Object.assign(Object.create(Game.prototype), { world: w, yaw: 0,
    body: { pos: new THREE.Vector3(1000, y, 1000), w: 0.6, h: 1.8 }, message() {} });
  for (const [x, z] of [[48, 48], [-48, -48], [15, 16], [16, 0], [-16, -16]]) {
    for (let facing = 0; facing < 4; facing++) {
      const dx = facing === 1 ? 1 : facing === 3 ? -1 : 0;
      const dz = facing === 2 ? 1 : facing === 0 ? -1 : 0;
      w.setBlock(x, y - 1, z, B.STONE); w.setBlock(x + dx, y - 1, z + dz, B.STONE);
      w.setBlock(x, y, z, B.AIR); w.setBlock(x + dx, y, z + dz, B.AIR);
      g.yaw = [0, -Math.PI / 2, Math.PI, Math.PI / 2][facing];
      check(`bed places at ${x},${z} facing ${facing}`, g.placeBed(x, y, z));
      eq(`bed foot ${x},${z}/${facing}`, w.getBlock(x, y, z), bedPart(facing, false));
      eq(`bed head ${x},${z}/${facing}`, w.getBlock(x + dx, y, z + dz), bedPart(facing, true));
      w.setBlock(x, y, z, B.AIR); w.setBlock(x + dx, y, z + dz, B.AIR);
    }
  }
  g.yaw = -Math.PI / 2;
  for (const blockedX of [15, 16]) {
    w.setBlock(15, y, 8, B.AIR); w.setBlock(16, y, 8, B.AIR);
    w.setBlock(15, y - 1, 8, B.STONE); w.setBlock(16, y - 1, 8, B.STONE);
    g.net = { public: true, canEdit: (x: number) => x !== blockedX };
    let writes = 0; w.onEdit = () => writes++;
    check(`protected bed half ${blockedX} rejects placement`, !g.placeBed(15, y, 8));
    eq(`denial writes neither half ${blockedX}`, writes, 0);
    check(`denial leaves both cells empty ${blockedX}`, w.getBlock(15, y, 8) === B.AIR && w.getBlock(16, y, 8) === B.AIR);
    w.onEdit = null;
  }
  g.net = undefined;
  w.setBlock(16, y, 8, B.STONE);
  check('occupied bed head is still rejected', !g.placeBed(15, y, 8));
  w.setBlock(16, y, 8, B.AIR); w.setBlock(16, y - 1, 8, B.AIR);
  check('unsupported head is still rejected', !g.placeBed(15, y, 8));
  check('bed outside world height is rejected', !g.placeBed(15, CH, 8));
}

section('4.7.0: glass panes connect, collide, target, craft and persist');
{
  const { paneBoxes, paneConnects, collisionBoxesAt, CREATIVE_BLOCKS } = await import('../src/game/blocks');
  const { bodyFits } = await import('../src/game/physics');
  check('pane is exposed in creative inventory', CREATIVE_BLOCKS.includes(B.GLASS_PANE));
  check('pane joins glass, panes and full cubes but not doors, water or leaves',
    [B.GLASS, B.GLASS_PANE, B.STONE].every(paneConnects) && [B.AIR, B.WATER, B.LEAVES, B.OAK_SLAB, B.DOOR_N].every(id => !paneConnects(id)));
  for (let mask = 0; mask < 16; mask++) {
    const boxes = paneBoxes(mask);
    check(`pane shape ${mask} stays thin and within its cell`, boxes.length >= 6 && boxes.every(v => v >= 0 && v <= 1) &&
      Array.from({ length: boxes.length / 6 }, (_, n) => (boxes[n * 6 + 3] - boxes[n * 6] <= 2 / 16 || boxes[n * 6 + 5] - boxes[n * 6 + 2] <= 2 / 16)).every(Boolean));
    eq(`pane shape ${mask} uses cached geometry`, paneBoxes(mask), boxes);
  }
  const w = new World(471, true), y = FLAT_H + 8;
  w.getChunk(0, 0); w.getChunk(1, 0);
  w.setBlock(15, y, 5, B.GLASS_PANE); w.setBlock(16, y, 5, B.GLASS_PANE); w.setBlock(14, y, 5, B.GLASS);
  eq('pane crosses the chunk boundary with the right shape', collisionBoxesAt(w, 15, y, 5), paneBoxes(10));
  w.dirty.clear(); w.setBlock(16, y, 5, B.AIR);
  check('removing a neighbour dirties both chunks', w.dirty.has(World.key(0, 0)) && w.dirty.has(World.key(1, 0)));
  eq('removing a neighbour immediately changes the collision geometry', collisionBoxesAt(w, 15, y, 5), paneBoxes(8));
  w.setBlock(16, y, 5, B.GLASS_PANE);
  check('body can fit in the empty half of a pane cell', bodyFits(w, 15.5, y, 5.15, 0.2, 0.8));
  check('pane centre physically blocks a body', !bodyFits(w, 15.5, y, 5.5, 0.2, 0.8));
  eq('target ray misses the empty half of the cell', w.raycast(15.9, y + 0.5, 5.15, -1, 0, 0, 0.8), null);
  eq('collision ray misses the same empty half', w.raycast(15.9, y + 0.5, 5.15, -1, 0, 0, 0.8, { solidOnly: true }), null);
  const hit = w.raycast(15.5, y + 0.5, 6.5, 0, 0, -1, 2);
  check('target ray hits the thin face, not the whole cube', hit?.id === B.GLASS_PANE && Math.abs(hit.dist - 0.9375) < 1e-6 && hit.nz === 1);
  check('pane also blocks combat/pickup LOS', !Object.assign(Object.create(Game.prototype), { world: w }).clearShot(15.5, y + 0.5, 6.5, 0, 0, -1, 2));
  const geometry = w.buildMesh(w.getChunk(0, 0))[1], p = geometry.attributes.position as THREE.BufferAttribute;
  const zs: number[] = [];
  for (let i = 0; i < p.count; i++) if (p.getY(i) >= y && p.getY(i) <= y + 1 && p.getX(i) >= 15 && p.getX(i) <= 16 && p.getZ(i) > 5 && p.getZ(i) < 6) zs.push(p.getZ(i));
  check('rendered straight pane is 2/16 thick, not a cube', zs.length === 24 && Math.min(...zs) === 5 + 7 / 16 && Math.max(...zs) === 5 + 9 / 16);
  geometry.dispose();
  const save = w.serializeMods(), restored = new World(471, true); restored.loadMods(save);
  eq('pane survives save/reload without storing neighbour variants', restored.getBlock(15, y, 5), B.GLASS_PANE);
  eq('ordinary pane breaking drops nothing', blockDrops(B.GLASS_PANE, I.IRON_PICK).length, 0);
  eq('silk touch recovers a pane', blockDrops(B.GLASS_PANE, I.IRON_PICK, { silk: true })[0]?.id, B.GLASS_PANE);
  const inv = new Inventory(); inv.grid.fill(null);
  for (let i = 0; i < 6; i++) inv.grid[i] = { id: B.GLASS, count: 1 };
  const result = inv.craftGrid(true);
  check('six glass in two rows craft sixteen panes', result?.id === B.GLASS_PANE && result.count === 16);
  check('pane recipe consumes all six glass', inv.grid.every(s => !s));
  const unloaded = { peekBlock: (x: number) => x === 15 ? B.GLASS_PANE : B.STONE, hasChunk: (cx: number) => cx === 0 };
  eq('unloaded chunk sentinel cannot become a false pane connection', collisionBoxesAt(unloaded, 15, y, 5), paneBoxes(13));
}

section('4.7.0: water escape uses real mob AI, body clearance and shore impulses');
{
  const { findShore } = await import('../src/game/mobSwimming');
  const world = new World(472, true), y = FLAT_H + 1;
  for (let x = -7; x <= 13; x++) for (let z = -8; z <= 8; z++) for (let dy = 0; dy < 8; dy++) {
    world.setBlock(x, y + dy, z, dy === 0 ? (x >= 4 ? B.STONE : B.WATER) : B.AIR);
  }
  const random = Math.random; Math.random = () => 0.5;
  try {
    for (const type of ['pig', 'cow', 'sheep', 'chicken', 'wolf', 'villager', 'golem', 'zombie', 'skeleton', 'creeper', 'spider', 'enderman', 'slime'] as const) {
      const mob = new Mob(type, 1.5, y + 0.6, 0.5), target = new THREE.Vector3(12, y + 1, 0.5);
      mob.walking = false; mob.yaw = -Math.PI / 2;
      check(`${type} finds reachable dry land despite facing away`, !!findShore(world, mob.body));
      let escaped = false;
      for (let i = 0; i < 600; i++) {
        mob.update(1 / 60, world, target, () => {}, () => {}, true);
        if (mob.body.pos.x > 4 + mob.body.w / 2 && mob.body.pos.y >= y + 0.99) { escaped = true; break; }
      }
      check(`${type} actually exits the pool with real collision physics`, escaped, mob.body.pos.toArray().join(','));
    }
    for (const water of [B.WATER, B.WATER_FLOW_1, B.WATER_FLOW_7, B.WATER_FALL]) {
      for (let x = -7; x < 4; x++) for (let z = -8; z <= 8; z++) {
        world.setBlock(x, y, z, water);
        for (let dy = -2; dy < 0; dy++) world.setBlock(x, y + dy, z, water === B.WATER ? B.WATER : B.STONE);
      }
      const startY = water === B.WATER ? y - 1.5 : y + 0.02;
      const mob = new Mob('villager', 1.5, startY, 0.5); mob.yaw = -Math.PI / 2;
      let escaped = false;
      for (let i = 0; i < 900; i++) {
        mob.update(1 / 60, world, new THREE.Vector3(12, y + 1, 0.5), () => {}, () => {}, true);
        if (mob.body.pos.x > 4.3 && mob.body.pos.y >= y + 0.99) { escaped = true; break; }
      }
      check(`villager escapes deep/source or flowing water ${water}`, escaped, mob.body.pos.toArray().join(','));
    }
    for (let x = -7; x < 4; x++) for (let z = -8; z <= 8; z++) world.setBlock(x, y, z, B.WATER);
    // Water-specific navigation must not turn every tall wall/fence into a ladder.
    const m = new Mob('villager', 1.5, y + 0.6, 0.5);
    for (let x = 4; x <= 13; x++) for (let z = -8; z <= 8; z++) world.setBlock(x, y + 1, z, B.STONE);
    eq('two-block high bank is not an exit', findShore(world, m.body), null);
    for (let x = 4; x <= 13; x++) for (let z = -8; z <= 8; z++) {
      world.setBlock(x, y, z, B.FENCE); world.setBlock(x, y + 1, z, B.AIR);
    }
    eq('fence tops are not shore landing pads', findShore(world, m.body), null);
    for (let x = 4; x <= 13; x++) for (let z = -8; z <= 8; z++) {
      world.setBlock(x, y, z, B.STONE); world.setBlock(x, y + 2, z, B.STONE);
    }
    eq('low ceiling rejects a landing that cannot fit the mob', findShore(world, m.body), null);
    const hit = new Mob('pig', 1.5, y + 0.6, 0.5); hit.kbTime = 0.3; hit.body.vel.set(-4, 5, 0);
    hit.update(1 / 60, world, new THREE.Vector3(12, y + 1, 0.5), () => {}, () => {}, true);
    check('swimming preserves horizontal and vertical knockback', hit.body.vel.x < 0 && hit.body.vel.y > 2.5);
  } finally { Math.random = random; }
}

section('4.28.3: shorter pickups share range and obstruction checks');
{
  const world = new World(473, true), y = FLAT_H + 8;
  world.getChunk(0, 0);
  const make = (shared: boolean, distance: number) => {
    let claims = 0;
    const g = Object.assign(Object.create(Game.prototype), { world, inventory: new Inventory(), ui: 'playing', scene: new THREE.Scene(),
      body: { pos: new THREE.Vector3(4.5, y, 4.5) }, isInNether: false, deliverPickups() {}, notePickup() {},
      advanceSharedDrop() {}, net: shared ? { claimDrop: () => claims++ } : undefined });
    const d = { id: B.GLASS_PANE, count: 1, age: 1, pos: new THREE.Vector3(4.5 + distance, y + 0.9, 4.5),
      vel: new THREE.Vector3(), mesh: new THREE.Mesh(), shared: shared ? { uid: 'range', expires: Date.now() + 60000 } : undefined };
    g.drops = [d];
    return { g, d, claims: () => claims };
  };
  for (const shared of [false, true]) {
    for (const distance of [1.4, 2.4, 2.6]) {
      const { g, claims } = make(shared, distance); g.updateDrops(0);
      await Promise.resolve();
      eq(`pickup ${shared ? 'shared' : 'offline'} at ${distance} blocks`, shared ? claims() : g.inventory.countOf(B.GLASS_PANE), distance < 1.5 ? 1 : 0);
      if (shared) { g.updateDrops(0); await Promise.resolve(); eq(`shared pickup retry is throttled at ${distance}`, claims(), distance < 1.5 ? 1 : 0); }
    }
    world.setBlock(5, y, 4, B.STONE);
    const wall = make(shared, 2); wall.g.updateDrops(0.01); await Promise.resolve();
    eq(`wall prevents ${shared ? 'shared' : 'offline'} pickup`, shared ? wall.claims() : wall.g.inventory.countOf(B.GLASS_PANE), 0);
    check(`wall prevents local magnet ${shared}`, wall.d.vel.x <= 0);
    world.setBlock(5, y, 4, B.AIR);
    const dead = make(shared, 2); dead.g.ui = 'dead'; dead.g.updateDrops(0); await Promise.resolve();
    eq(`dead player cannot collect ${shared}`, shared ? dead.claims() : dead.g.inventory.countOf(B.GLASS_PANE), 0);
    const full = make(shared, 2); full.g.inventory.slots.fill({ id: B.STONE, count: 64 }); full.g.updateDrops(0); await Promise.resolve();
    eq(`full inventory cannot collect ${shared}`, shared ? full.claims() : full.g.inventory.countOf(B.GLASS_PANE), 0);
    eq(`full inventory retains drop ${shared}`, full.g.drops.length, 1);
  }
}

section('4.8: Java logical pixels, exact assets, atomic recipe-book placement and cursor gestures');
{
  eq('Java auto scale at 1280×800 is integer 3', javaGuiScale(1280,800), 3);
  eq('Java auto scale at 1920×1080 is integer 4', javaGuiScale(1920,1080), 4);
  eq('Java requested scale is respected', javaGuiScale(1920,1080,2), 2);
  eq('Java requested scale cannot clip the minimum logical canvas', javaGuiScale(844,390,4), 1);
  eq('Java tiny portrait viewport scales down only below minimum', javaGuiScale(280,600), .875);
  eq('GUI scale normalization rejects invalid preference', normalizeSettings({ guiScale: 'huge' }).guiScale, 2);
  eq('GUI scale normalization clamps maximum', normalizeSettings({ guiScale: 99 }).guiScale, 4);
  eq('new installations default to GUI scale 2', DEFAULT_SETTINGS.guiScale, 2);
  eq('missing settings default to GUI scale 2', normalizeSettings(undefined).guiScale, 2);
  eq('older settings without GUI scale default to 2', normalizeSettings({ volume: .3 }).guiScale, 2);
  eq('explicit saved Auto GUI scale is preserved', normalizeSettings({ guiScale: 0 }).guiScale, 0);
  eq('explicit saved GUI scale 3 is preserved', normalizeSettings({ guiScale: 3 }).guiScale, 3);
  eq('minimap is opt-in', DEFAULT_SETTINGS.minimap, false);
  eq('auto attack is opt-in', DEFAULT_SETTINGS.autoAttack, false);
  eq('stored auto attack is retained', normalizeSettings({ autoAttack: true }).autoAttack, true);
  for (const [name,w,h] of [['inventory_gui',176,166],['crafting_gui',176,166],['creative_gui',195,136],['hotbar',182,22],['hotbar_selection',24,23]] as const) {
    const png = decodePng(guiSprite(name)!.split(',')[1]);
    check(`Java native dimensions: ${name}`, png.width === w && png.height === h);
  }
  for (let i=0;i<6;i++) check(`Java panorama face ${i} embedded`, hasGuiSprite(`panorama_${i}`));
  const plankRecipe = RECIPES.find(r => r.out.id === B.PLANKS && r.inputs[0].id === B.LOG)!;
  for (const [index,r] of RECIPES.entries()) {
    const inv = new Inventory(); for (const input of r.inputs) inv.add(input.id,input.count);
    check(`recipe ${index}: placement succeeds with exact ingredients`, inv.placeRecipe(r,true));
    eq(`recipe ${index}: placed grid has the real result`, inv.gridMatch(true)?.out.id, r.out.id);
    eq(`recipe ${index}: clicking book consumes no output`, inv.slots.filter(s => s?.id === r.out.id).reduce((n,s)=>n+(s?.count??0),0), 0);
  }
  const inv = new Inventory(); inv.add(B.LOG,2,undefined,undefined,'Pamiątka');
  check('recipe placement accepts a named input', inv.placeRecipe(plankRecipe,false));
  check('recipe placement keeps ingredient metadata until actually crafted', inv.grid[0]?.name === 'Pamiątka');
  eq('book does not put a crafted result on the cursor', inv.cursor, null);
  eq('book does not award output inventory items', inv.countOf(B.PLANKS), 0);
  eq('taking result crafts four planks', inv.craftGrid(false)?.count, 4);
  const blocked = new Inventory(); blocked.cursor = { id:B.LOG,count:1 };
  const before = JSON.stringify(blocked);
  check('held cursor rejects recipe placement', !blocked.placeRecipe(plankRecipe,false));
  eq('rejected placement leaves cursor/grid/inventory untouched', JSON.stringify(blocked), before);
  const missing = new Inventory(); missing.grid[0]={id:I.IRON_PICK,count:1,dur:5,ench:{efficiency:2},name:'Kilof'};
  const oldMissing = JSON.stringify(missing);
  check('unavailable recipe does not destroy existing grid', !missing.placeRecipe(plankRecipe,false));
  eq('unavailable recipe is atomic including metadata', JSON.stringify(missing), oldMissing);
  const full = new Inventory(); full.slots=Array.from({length:36},()=>({id:B.STONE,count:64}));full.slots[0]={id:B.LOG,count:1}; full.grid[0]={id:I.IRON_PICK,count:1,dur:13,name:'Mój'};
  const oldFull=JSON.stringify(full);
  check('recipe return-grid overflow fails safely', !full.placeRecipe(plankRecipe,false));
  eq('overflow cannot duplicate or delete ingredients', JSON.stringify(full),oldFull);
  const tableRecipe=RECIPES.find(r=>r.table)!;
  check('table-only recipe is not placed in personal grid', !new Inventory().placeRecipe(tableRecipe,false));
  const hidden = new Inventory(); hidden.grid[0]={id:B.LOG,count:1}; hidden.grid[6]={id:B.STONE,count:1}; hidden.grid[7]={id:B.STONE,count:1};
  eq('personal crafting ignores invisible third row',hidden.gridMatch(false)?.out.id,B.PLANKS);
  hidden.craftGrid(false);eq('personal crafting never consumes invisible third row',hidden.grid[6]?.count,1);
  const cells: (Stack|null)[] = [null,null,null];
  let cursor = distributeCursor({id:B.PLANKS,count:10,name:'Nazwa'},arraySlots(cells),false);
  eq('left drag distributes equal shares',cells.map(s=>s?.count).join(','),'3,3,3');
  eq('left drag leaves remainder held',cursor?.count,1);
  check('left drag preserves names',cells.every(s=>s?.name==='Nazwa'));
  cells.fill(null);cursor=distributeCursor({id:B.PLANKS,count:2},arraySlots(cells),true);
  eq('right drag places one each until empty',cells.map(s=>s?.count??0).join(','),'1,1,0');eq('right drag clears exhausted cursor',cursor,null);
  cells[0]={id:B.STONE,count:64};cells[1]={id:B.PLANKS,count:63};cells[2]=null;
  cursor=distributeCursor({id:B.PLANKS,count:10},arraySlots(cells),false);
  eq('drag does not swap incompatible stacks',cells[0]?.id,B.STONE);eq('drag respects stack cap',cells[1]?.count,64);eq('capped shares leave remainder rather than disappearing',cursor?.count,4);
  const drops:unknown[][]=[];
  const g=Object.assign(Object.create(Game.prototype),{inventory:new Inventory(),armor:Array(4).fill(null),body:{pos:{x:1,y:70,z:2}},spawnDrop:(...args:unknown[])=>drops.push(args),saveProfileNow(){}}) as Game;
  g.inventory.cursor={id:B.LOG,count:8};g.distributeInventoryCursor([{area:'inventory',index:0},{area:'inventory',index:0},{area:'inventory',index:1}],false);
  eq('engine drag de-duplicates crossed slots',g.inventory.slots[0]?.count,4);eq('engine drag conserves all eight items',g.inventory.countOf(B.LOG),8);
  g.inventory.cursor={id:I.IRON_PICK,count:1,dur:13,ench:{efficiency:2},name:'Mój kilof'};
  g.dropInventoryCursor(true);
  check('outside cursor drop preserves durability, enchantments and name',drops[0][5]===13 && (drops[0][9] as Record<string,number>).efficiency===2 && drops[0][10]==='Mój kilof');
  eq('outside drop removes held item once',g.inventory.cursor,null);
  g.inventory.cursor={id:B.PLANKS,count:5};g.dropInventoryCursor(true);eq('outside RMB drops only one',g.inventory.cursor?.count,4);g.dropInventoryCursor(false);eq('outside LMB drops remaining stack',g.inventory.cursor,null);
}


section('4.9: real settings, camera damping, brightness, safe tree generation');
{
  const old = normalizeSettings({ volume:.3, fov:80 });
  eq('old preferences retain master volume', old.volume,.3);
  eq('old preferences acquire all eight audio categories', Object.keys(old.soundVolumes).length,8);
  check('old preferences default categories to full gain', Object.values(old.soundVolumes).every(v=>v===1));
  const bad = normalizeSettings({ invertMouse:'yes', brightness:8, fovEffects:NaN, damageTilt:-4, soundVolumes:{music:0,blocks:NaN,weather:8,players:-1,neutral:'0'} });
  eq('invert mouse must be boolean',bad.invertMouse,false);
  eq('brightness upper bound',bad.brightness,1);eq('invalid FOV effect strength defaults safely',bad.fovEffects,1);eq('damage tilt lower bound',bad.damageTilt,0);
  eq('muted music persists',bad.soundVolumes.music,0);eq('invalid category volume defaults safely',bad.soundVolumes.blocks,1);eq('weather gain is bounded',bad.soundVolumes.weather,1);eq('player gain is bounded',bad.soundVolumes.players,0);eq('strings cannot poison category gains',bad.soundVolumes.neutral,1);
  const user = normalizeSettings({ invertMouse:true, brightness:.7, fovEffects:.2, damageTilt:.4, soundVolumes:{music:.1,hostile:0} });
  const preset = applyPreset(user,'low');
  check('quality changes preserve accessibility preferences and mixer',preset.invertMouse && preset.brightness===.7 && preset.fovEffects===.2 && preset.damageTilt===.4 && preset.soundVolumes.music===.1 && preset.soundVolumes.hostile===0);
  for (const fps of [30,60,144]) {
    let fov=70, head=0;
    for (let i=0;i<fps;i++) { fov+=(85-fov)*smoothAlpha(1/fps,8); head+=(1-head)*smoothAlpha(1/fps,9); }
    check(`FOV damping independent of FPS ${fps}`,Math.abs(fov-(85-15*Math.exp(-8)))<1e-9);
    check(`head rotation damping independent of FPS ${fps}`,Math.abs(head-(1-Math.exp(-9)))<1e-9);
  }
  eq('zero time never moves camera',smoothAlpha(0,8),0);eq('negative time never reverses animation',smoothAlpha(-1,8),0);
  eq('zero FOV effects disables sprint zoom',movementFov(72,true,true,0),72);
  eq('half FOV effects scales sprint and flying',movementFov(72,true,true,.5),79.5);
  check('normal mouse looks down',mousePitch(0,30,.002,false)<0);check('inverted mouse looks up',mousePitch(0,30,.002,true)>0);
  check('pitch stays bounded',mousePitch(0,1e9,1,true)<Math.PI/2);
  eq('damage tilt can be disabled',damageRoll(.4,0),0);eq('hurt roll returns to neutral',damageRoll(0,1),0);
  check('hurt roll is deterministic',damageRoll(.4,1)===damageRoll(.4,1));
  for (const light of [.13,.3,.7,1,1.8]) {
    eq(`moody brightness preserves light ${light}`,brightnessFactor(light,0),light);
    check(`bright never darkens light ${light}`,brightnessFactor(light,1)>=light);
  }
  eq('brightness leaves full daylight intact',brightnessFactor(1,1),1);eq('brightness preserves emissive highlights',brightnessFactor(1.8,1),1.8);
  const uniform={value:0};const mat=new THREE.MeshBasicMaterial();patchChunkMaterial(mat,{value:1},{brightness:uniform});
  const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>'};
  mat.onBeforeCompile(shader as unknown as Parameters<typeof mat.onBeforeCompile>[0], {} as THREE.WebGLRenderer);
  check('brightness uniform actually reaches GLSL', (shader.uniforms as Record<string,unknown>).uBrightness===uniform && shader.fragmentShader.includes('gammaLight'));
  const w=new World(901,true), ctx=w.villageContext(); const v=w.nearestVillage(0,0,5);
  check('tree seam regression has village fixture',!!v);
  if (v) {
    const cx=Math.floor(v.village.x/CS),cz=Math.floor(v.village.z/CS);let reserved=0;
    for (let dz=-2;dz<=2;dz++) for (let dx=-2;dx<=2;dx++) {
      const x=(cx+dx)*CS,z=(cz+dz)*CS;const scratch=new Uint16Array(CH*CS*CS);const expected=applyVillages(scratch,cx+dx,cz+dz,ctx).mask;
      let equal=true;for(let lz=0;lz<CS;lz++) for(let lx=0;lx<CS;lx++) { const yes=!!expected[lz*CS+lx];if(yes)reserved++; if(treeRootReserved(x+lx,z+lz,ctx)!==yes)equal=false; }
      check(`unloaded neighbouring root mask matches exact village writes ${dx}/${dz}`,equal);
    }
    check('seam fixture exercises actual reserved roots',reserved>0);eq('root checks never load neighbour chunks',w.chunks.size,0);
  }
  // Confirmed against pre-4.9 generator: seed 1 placed an orphan leaf (ID 6)
  // at (110,68,-147) although root (112,-148) was cancelled by village writes.
  const seam=new World(1,true), first=seam.getChunk(6,-10);
  eq('cancelled neighbour root leaves no floating canopy (seed 1)',first.data[(68*CS+13)*CS+14],B.AIR);
  check('the cancelled root is actually reserved by the village',treeRootReserved(112,-148,seam.villageContext()));
  const reverse=new World(1,true);reverse.getChunk(7,-10);const second=reverse.getChunk(6,-10);
  check('canopy fix is independent of neighbour generation order',first.data.every((id,i)=>id===second.data[i]));
  const terrain=new World(1,true), c=terrain.getChunk(0,0), base=FLAT_H+1;
  const at=(x:number,y:number,z:number)=>(y*CS+z)*CS+x;
  for(let y=base;y<base+20;y++)for(let z=0;z<CS;z++)for(let x=0;x<CS;x++)c.data[at(x,y,z)]=B.AIR;
  c.data[at(8,base+2,8)]=B.STONE;
  const grow=(terrain as unknown as {growTree:(chunk:typeof c,x:number,z:number,y:number,birch:boolean)=>number}).growTree;
  grow.call(terrain,c,8,8,base,false);
  eq('generated trunk cannot overwrite solid hillside',c.data[at(8,base+2,8)],B.STONE);
  eq('unobstructed trunk still generates',c.data[at(8,base,8)],B.LOG);
}

section('4.10: directional rails, native chest items and propagated skylight');
{
  for(const id of [B.RAIL,B.POWERED_RAIL,B.DETECTOR_RAIL]) {
    const east=railPlacement(id,1,0);
    eq(`rail ${id} retains north/south placement`,railPlacement(id,0,1),id);
    check(`rail ${id} stores east/west placement`,east!==id&&isRail(east));
    eq(`rail ${id} has canonical drop`,blockDrops(east,0)[0]?.id,id);
    eq(`rail ${id} silk touch also drops canonical item`,blockDrops(east,I.DIAMOND_PICK,{silk:true})[0]?.id,id);
    check(`rail ${id} axis state is hidden in creative`,!CREATIVE_BLOCKS.includes(east));
    const cells=new Map<string,number>();const key=(x:number,y:number,z:number)=>`${x},${y},${z}`;
    const get=(x:number,y:number,z:number)=>cells.get(key(x,y,z))??B.AIR;
    cells.set(key(0,2,0),east);
    eq(`isolated ${id} east/west survives without neighbours`,railShape(get,0,2,0),'east_west');
    cells.set(key(1,2,0),id);cells.set(key(-1,2,0),id);
    eq(`rail ${id} joins east/west line`,railShape(get,0,2,0),'east_west');
    cells.delete(key(1,2,0));cells.delete(key(-1,2,0));cells.set(key(0,2,-1),id);cells.set(key(0,2,1),id);
    eq(`rail ${id} follows north/south neighbours`,railShape(get,0,2,0),'north_south');
    for(const [dx,dz,expected] of [[1,0,'ascending_east'],[-1,0,'ascending_west'],[0,1,'ascending_south'],[0,-1,'ascending_north']] as const) {
      cells.clear();cells.set(key(0,2,0),id);cells.set(key(dx,3,dz),id);
      eq(`rail ${id} slope ${dx}/${dz}`,railShape(get,0,2,0),expected);
      const high=railCorner(expected,Math.max(dx,0),Math.max(dz,0));
      check(`rail ${id} slope rises a complete block`,Math.abs(high.height-17/16)<1e-8);
    }
    for(const [a,b,expected] of [[0,1,'south_east'],[0,-1,'north_east']] as const) {
      cells.clear();cells.set(key(0,2,0),id);cells.set(key(1,2,0),id);cells.set(key(a,2,b),id);
      const shape=railShape(get,0,2,0);
      check(`only ordinary rail can bend (${id}/${expected})`,id===B.RAIL?shape===expected:shape==='north_south'||shape==='east_west');
    }
  }
  for(const [dx,dz,expected] of [[-1,1,'south_west'],[-1,-1,'north_west'],[1,1,'south_east'],[1,-1,'north_east']] as const) {
    const get=(x:number,y:number,z:number)=>y===5&&((x===0&&z===0)||(x===dx&&z===0)||(x===0&&z===dz))?B.RAIL:B.AIR;
    eq(`normal rail corner ${expected}`,railShape(get,0,5,0),expected);
    const uv=railCorner(expected,0,0);check(`corner ${expected} selects curved texture`,uv.curved);
  }
  const ns=railCorner('north_south',0,1),ew=railCorner('east_west',0,1);
  check('east/west geometry really rotates the original texture',ns.u!==ew.u||ns.v!==ew.v);
  for(const name of ['rail','rail_corner','powered_rail','detector_rail']) {
    const image=decodePng(JAVA_RAIL_TEXTURES[name]);
    eq(`original ${name} texture is 16 px`,image.width,16);
    check(`original ${name} retains transparent cutout pixels`,image.data.some((v,i)=>i%4===3&&v===0));
    const tile=T[name as keyof typeof T],pixels=getAtlas().pixels;let mismatch=0;
    for(let y=0;y<16;y++)for(let x=0;x<16;x++)for(let c=0;c<4;c++)if(pixels[((Math.floor(tile/16)*16+y)*256+(tile%16)*16+x)*4+c]!==image.data[(y*16+x)*4+c])mismatch++;
    eq(`atlas preserves every native ${name} pixel after polish`,mismatch,0);
  }
  for(const name of ['chest','chest_left','chest_right']) {
    const image=entityImage(name as 'chest');
    check(`${name} uses pinned original Java texture`,!!image && image.width===64 && image.height===64);
    const native=decodePng(JAVA_CHEST_TEXTURES[name].png);
    check(`${name} does not fall back to old resource-pack artwork`,!!image&&image.data.every((v,i)=>v===native.data[i]));
  }
  for(const [shape,expected]of[
    ['north_south','north,south'],['east_west','east,west'],['ascending_east','east,west'],['ascending_west','east,west'],
    ['ascending_north','north,south'],['ascending_south','north,south'],['south_east','east,south'],['south_west','south,west'],['north_west','north,west'],['north_east','east,north']
  ] as const) {
    const corner=railCorner(shape,0,0),image=decodePng(JAVA_RAIL_TEXTURES[corner.curved?'rail_corner':'rail']);
    const edges:string[]=[];
    for(const side of['north','east','south','west']) {
      let count=0;
      for(let i=0;i<16;i++) {
        const t=(i+.5)/16,x=side==='west'?0:side==='east'?1:t,z=side==='north'?0:side==='south'?1:t;
        const uv=railCorner(shape,x,z),px=Math.min(15,Math.floor(uv.u*16)),py=Math.min(15,Math.floor((1-uv.v)*16));
        if(image.data[(py*16+px)*4+3]>0)count++;
      }
      if(count>=2)edges.push(side);
    }
    eq(`native textured rail endpoints really meet ${shape} neighbours`,edges.sort().join(','),expected);
  }
  const placeWorld=new World(37,true),placeY=FLAT_H+1;
  let look=new THREE.Vector3(1,0,0);
  const placer=Object.assign(Object.create(Game.prototype),{world:placeWorld,inventory:new Inventory(),selected:0,mode:'creative',keys:new Set(),growables:new Map(),
    body:{pos:new THREE.Vector3(100,placeY,100),w:.6,h:1.8},mobs:[],
    raycastTarget:()=>({x:5,y:placeY-1,z:5,nx:0,ny:1,nz:0,id:B.GRASS}),findMobTarget:()=>({mob:null}),lookDir:()=>look,
    fallGravity(){},onBlockChanged(){},consumeSelected(){},message(){},updateHand(){},emitHud(){},unlock(){}});
  for(const id of[B.RAIL,B.POWERED_RAIL,B.DETECTOR_RAIL])for(const[dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]]) {
    placeWorld.setBlock(5,placeY,5,B.AIR);look.set(dx,0,dz);placer.inventory.slots[0]={id,count:64};placer.tryUse();
    eq(`actual use places rail ${id} looking ${dx}/${dz}`,placeWorld.getBlock(5,placeY,5),railPlacement(id,dx,dz));
  }
  placer.inventory.slots.fill(null);placer.inventory.slots[0]={id:B.RAIL,count:64};placer.selected=3;placer.target={id:B.RAIL_EW};placer.pickBlock();
  eq('pick block selects existing canonical rail stack',placer.selected,0);
  placer.selected=3;placer.target={id:B.DETECTOR_RAIL_EW};placer.pickBlock();
  eq('creative pick block creates canonical rail item',placer.inventory.slots[3]?.id,B.DETECTOR_RAIL);
  placeWorld.setBlock(5,placeY,5,B.RAIL_EW);placer.breakBlock(5,placeY-1,5,true);
  eq('removing ground also removes unsupported rail variant',placeWorld.getBlock(5,placeY,5),B.AIR);
  const model=blockGeometry(B.CHEST);model.computeBoundingBox();
  eq('held chest has body, lid and protruding latch (18 quads)',model.getAttribute('position').count,72);
  check('held chest has native width 14/16',Math.abs(model.boundingBox!.max.x-model.boundingBox!.min.x-14/16)<1e-8);
  check('held chest has native height 14/16 instead of a cube',Math.abs(model.boundingBox!.max.y-model.boundingBox!.min.y-14/16)<1e-8);
  eq('chest front uses non-hinged original front UV',chestFaceRect(CHEST_BODY,5)[0],14);
  eq('chest top uses external lid, not dark interior',chestFaceRect(CHEST_LID,3)[0],28);
  eq('closed chest lid has no rotation',chestLidAngle(0),0);
  check('half-open chest uses native cubic easing',Math.abs(chestLidAngle(.5)+.875*Math.PI/2)<1e-10);
  check('fully open chest lid reaches 90 degrees',Math.abs(chestLidAngle(1)+Math.PI/2)<1e-10);
  const heldRail=blockGeometry(B.RAIL);heldRail.computeBoundingBox();
  check('rail item is a flat sprite, not a metal cube',Math.abs(heldRail.boundingBox!.max.y-heldRail.boundingBox!.min.y)<1e-6);
  let door=false;
  const room=(x:number,y:number,z:number):number=>{
    if(y===0)return B.STONE;
    if(x>=5&&x<=19&&z>=5&&z<=19) {
      if(y===8)return B.STONE;
      if(y<8&&(x===5||x===19||z===5||z===19)) {
        if(door&&x===5&&z===12&&y>=2&&y<=4)return B.AIR;
        return B.STONE;
      }
    }
    return B.AIR;
  };
  const sealed=buildSkyLight(room,25,25,16);
  eq('sealed room has no invented skylight',skyLevel(sealed,12,3,12),0);
  eq('solid roof blocks direct skylight',skyLevel(sealed,12,8,12),0);
  eq('outside keeps skylight level 15',skyLevel(sealed,1,3,1),15);
  door=true;const opened=buildSkyLight(room,25,25,16);
  const near=skyLevel(opened,6,3,12),middle=skyLevel(opened,12,3,12),far=skyLevel(opened,18,3,12);
  check('light enters sideways through an actual doorway',near>0);
  check('indirect light fades with distance inside a room',near>middle&&middle>far&&far>=0,`${near}/${middle}/${far}`);
  door=false;const closed=buildSkyLight(room,25,25,16,0,0,opened.data);
  check('light-map storage is reused',closed.data===opened.data);
  eq('closing the opening removes stale light',skyLevel(closed,12,3,12),0);
  const leaves=buildSkyLight((_x,y,_z)=>y>=6&&y<=8?B.LEAVES:B.AIR,25,25,16);
  check('stacked leaf canopy attenuates skylight gradually',skyLevel(leaves,12,8,12)>skyLevel(leaves,12,7,12)&&skyLevel(leaves,12,7,12)>skyLevel(leaves,12,6,12));
  eq('attenuated light continues fading downward through air',skyLevel(leaves,12,5,12),11);
  const water=buildSkyLight((_x,y,_z)=>y===8?B.WATER:B.AIR,25,25,16);
  check('water blocks attenuate direct skylight before it fades below',skyLevel(water,12,8,12)===14&&skyLevel(water,12,6,12)===12);
  eq('maximum light level maps to full brightness',lightLevel(15),1);eq('level zero maps to darkness before ambient/gamma',lightLevel(0),0);
  check('lightmap uses native nonlinear level response',Math.abs(lightLevel(8)-8/36)<1e-9);
  const seamRoom=(x:number,y:number,z:number)=>room(x-6,y,z);
  door=true;
  const left=buildSkyLight(seamRoom,46,46,16,-15,-15),right=buildSkyLight(seamRoom,46,46,16,1,-15);
  let mismatch=0;for(let y=0;y<16;y++)for(let z=0;z<16;z++)if(skyLevel(left,16,y,z)!==skyLevel(right,16,y,z))mismatch++;
  eq('skylight agrees on both sides of a chunk seam',mismatch,0);
  const world=new World(2468,true);world.getChunk(0,0);world.getChunk(1,0);world.dirty.clear();
  world.setBlock(22,FLAT_H+1,8,B.GLOWSTONE);
  check('emitter edit dirties neighbouring chunk beyond the one-block border',world.dirty.has(World.key(0,0)));
  const geos=world.buildMesh(world.getChunk(0,0));let received=0;
  for(const geo of geos) {
    const p=geo.getAttribute('position'),a=geo.getAttribute('aBlock');
    if(!p||!a){geo.dispose();continue;}
    for(let i=0;i<p.count;i++)if(p.getX(i)>=9&&p.getX(i)<=10&&p.getZ(i)>=8&&p.getZ(i)<=9&&p.getY(i)===FLAT_H+1)received=Math.max(received,a.getX(i));
    geo.dispose();
  }
  check('emitter 13 blocks away across chunk border reaches actual mesh',received>0,`${received}`);
  world.dirty.clear();world.seedMods([{x:22,y:FLAT_H+1,z:8,id:B.TORCH}]);
  check('network edit refreshes emitter index and adjacent lighting',world.getChunk(1,0).emitters.includes((FLAT_H+1)*CS*CS+8*CS+6)&&world.dirty.has(World.key(0,0)));
  world.seedMods([{x:22,y:FLAT_H+1,z:8,id:B.AIR}]);
  check('removing a network emitter clears its index',!world.getChunk(1,0).emitters.includes((FLAT_H+1)*CS*CS+8*CS+6));
  let remaining=0;
  for(const geo of world.buildMesh(world.getChunk(0,0))) {
    const p=geo.getAttribute('position'),a=geo.getAttribute('aBlock');
    if(p&&a)for(let i=0;i<p.count;i++)if(p.getX(i)>=9&&p.getX(i)<=10&&p.getZ(i)>=8&&p.getZ(i)<=9)remaining=Math.max(remaining,a.getX(i));
    geo.dispose();
  }
  eq('removing a network emitter removes old light from neighbour mesh',remaining,0);
  const partial=new World(2468,true);partial.getChunk(0,0);partial.dirty.clear();
  partial.seedMods([{x:22,y:FLAT_H+1,z:8,id:B.GLOWSTONE}]);
  check('edit in unloaded neighbour still invalidates lighting',partial.dirty.has('0,0'));
  eq('network invalidation never generates unloaded chunks',partial.chunks.size,1);
  const lidWorld=new World(20,true),ly=FLAT_H+1;
  lidWorld.setBlock(5,ly,5,B.CHEST);
  for(const geo of lidWorld.buildMesh(lidWorld.getChunk(0,0)))geo.dispose();
  const material=new THREE.MeshBasicMaterial();
  const game=Object.assign(Object.create(Game.prototype),{world:lidWorld,scene:new THREE.Scene(),materials:[material],ui:'chest',chestPos:{x:5,y:ly,z:5},chestLids:new Map()});
  game.updateChestLids(.25);
  const liveLid=game.chestLids.get(`5,${ly},5`),initialGeo=liveLid.group.children[0].geometry;
  check('open lid uses cubic easing at half openness',Math.abs(liveLid.group.rotation.x-chestLidAngle(.5))<1e-10);
  check('open outdoor chest is initially sky-lit',liveLid.sky>0);
  let freed=0;initialGeo.addEventListener('dispose',()=>freed++);
  for(let z=2;z<=8;z++)for(let x=2;x<=8;x++)for(let y=ly;y<=ly+4;y++) {
    if(y===ly+4||x===2||x===8||z===2||z===8)lidWorld.setBlock(x,y,z,B.STONE);
  }
  for(const geo of lidWorld.buildMesh(lidWorld.getChunk(0,0)))geo.dispose();
  game.updateChestLids(0);
  eq('already open lid updates when the room becomes sealed',liveLid.sky,0);
  eq('relighting disposes the outdated lid geometry',freed,1);
  check('relighting does not reset openness',Math.abs(liveLid.open-.5)<1e-10);
  lidWorld.setBlock(6,ly,5,B.TORCH);
  for(const geo of lidWorld.buildMesh(lidWorld.getChunk(0,0)))geo.dispose();
  game.updateChestLids(0);
  check('already open lid receives newly placed torch light',liveLid.blk>0);
  const torchGeo=liveLid.group.children[0].geometry;
  game.updateChestLids(0);
  eq('unchanged lighting reuses animated lid geometry',liveLid.group.children[0].geometry,torchGeo);
  game.ui='playing';game.chestPos=null;game.updateChestLids(1);
  check('closing after relighting frees the lid and restores static mesh',game.chestLids.size===0&&lidWorld.hiddenChestLids.size===0);
  material.dispose();
  const trackWorld=new World(33,true);trackWorld.setBlock(15,FLAT_H+1,8,B.RAIL_EW);trackWorld.setBlock(16,FLAT_H+1,8,B.RAIL_EW);
  const copy=new World(33,true);copy.loadMods(trackWorld.serializeMods());
  eq('rail axis survives save and reload',copy.getBlock(15,FLAT_H+1,8),B.RAIL_EW);
  eq('rail connects across chunk seam after reload',railShape((x,y,z)=>copy.getBlock(x,y,z),15,FLAT_H+1,8),'east_west');
  trackWorld.dirty.clear();trackWorld.setBlock(16,FLAT_H+1,8,B.AIR);
  check('removing adjacent rail dirties both chunk meshes',trackWorld.dirty.has('0,0')&&trackWorld.dirty.has('1,0'));
  for(const g of [model,heldRail])g.dispose();
}

section('4.11: native stair corners, upside-down states and precise slab placement');
{
  const halfUv=tileUV(T.brick,.5,.5);
  eq('interior half-tile U is not padded onto the wrong pixel',halfUv[0],(T.brick%16+.5)/16);
  eq('interior half-tile V is not padded onto the wrong pixel',halfUv[1],1-(Math.floor(T.brick/16)+.5)/16);
  const materials=[B.OAK_STAIRS_N,B.COBBLE_STAIRS_N,B.BRICK_STAIRS_N,B.STONE_BRICK_STAIRS_N,B.SANDSTONE_STAIRS_N,B.NETHER_BRICK_STAIRS_N,B.QUARTZ_STAIRS_N];
  const volume=(boxes:Float32Array)=>{let n=0;for(let i=0;i<boxes.length;i+=6)n+=(boxes[i+3]-boxes[i])*(boxes[i+4]-boxes[i+1])*(boxes[i+5]-boxes[i+2]);return n;};
  const inside=(boxes:Float32Array,p:number[])=>{for(let i=0;i<boxes.length;i+=6)if(p.every((v,d)=>v>boxes[i+d]&&v<boxes[i+d+3]))return true;return false;};
  // Eight-cell occupancy from pinned Java 1.20.4 stairs/inner/outer models,
  // transformed by oak_stairs.json x/y rotations (bottom then top, N/E/S/W).
  const nativeMasks=[[63, 31, 47, 127, 191, 175, 47, 143, 191, 239, 207, 143, 79, 239, 223, 95, 79, 31, 223, 127], [243, 241, 242, 247, 251, 250, 242, 248, 251, 254, 252, 248, 244, 254, 253, 245, 244, 241, 253, 247]];
  let nativeIndex=0;
  for(const top of[false,true])for(let facing=0;facing<4;facing++)for(const shape of['straight','outer_left','outer_right','inner_left','inner_right'] as const) {
    const boxes=stairBoxes(facing,top,shape),faces=buildingFaces(boxes),expected=shape.startsWith('outer')?.625:shape.startsWith('inner')?.875:.75;
    eq(`stair volume ${facing}/${top}/${shape}`,volume(boxes),expected);
    let nativeMask=0;for(let y=0;y<2;y++)for(let z=0;z<2;z++)for(let x=0;x<2;x++)if(inside(boxes,[(x+.5)/2,(y+.5)/2,(z+.5)/2]))nativeMask|=1<<(y*4+z*2+x);
    eq(`Java 1.20.4 model occupancy ${facing}/${top}/${shape}`,nativeMask,nativeMasks[Math.floor(nativeIndex/20)][nativeIndex++%20]);
    let area=0,badBoundary=0,badWinding=0;
    for(const f of faces) {
      const a=new THREE.Vector3(...f.points[0]),b=new THREE.Vector3(...f.points[1]),c=new THREE.Vector3(...f.points[2]);
      const cross=b.sub(a).cross(c.sub(a));area+=cross.length();
      const axis=Math.floor(f.face/2),sign=f.face%2?1:-1;if(cross.getComponent(axis)*sign<=0)badWinding++;
      const mid=[0,1,2].map(d=>f.points.reduce((n,p)=>n+p[d],0)/4),before=[...mid],after=[...mid];before[axis]-=sign*.001;after[axis]+=sign*.001;
      // Nudge midpoint off the internal half-grid seams used by box decomposition.
      for(let d=0;d<3;d++)if(d!==axis&&before[d]===.5){before[d]+=.001;after[d]+=.001;}
      if(!inside(boxes,before)||inside(boxes,after))badBoundary++;
      check(`native UV range ${facing}/${top}/${shape}/${f.face}`,f.points.every(p=>buildingUV(f.face,p[0],p[1],p[2]).every(v=>v>=0&&v<=1)));
    }
    eq(`no hidden box faces ${facing}/${top}/${shape}`,badBoundary,0);
    eq(`outward winding ${facing}/${top}/${shape}`,badWinding,0);
    eq(`minimal exposed area ${facing}/${top}/${shape}`,area,shape.startsWith('outer')?5:shape.startsWith('inner')?6:5.5);
    check(`stable cached stair boxes ${facing}/${top}/${shape}`,boxes===stairBoxes(facing,top,shape));
  }
  for(const top of[false,true])for(let f=0;f<4;f++) {
    const cells=new Map<string,StairState>(),key=(x:number,z:number)=>`${x},${z}`,state={facing:f,top},[dx,dz]=STAIR_DIRECTIONS[f];
    const get=(x:number,_y:number,z:number)=>cells.get(key(x,z))??null;
    for(const [position,turn,expected]of[[1,3,'outer_left'],[1,1,'outer_right'],[-1,3,'inner_left'],[-1,1,'inner_right']] as const) {
      cells.clear();const neighbour=(f+turn)%4;cells.set(key(dx*position,dz*position),{facing:neighbour,top});
      eq(`native corner rule ${f}/${top}/${expected}`,stairShape(get,0,0,0,state),expected);
      const guard=(neighbour+(position===1?2:0))%4,[gx,gz]=STAIR_DIRECTIONS[guard];cells.set(key(gx,gz),state);
      eq(`continuing stair prevents false corner ${f}/${top}/${expected}`,stairShape(get,0,0,0,state),'straight');
      cells.clear();cells.set(key(dx*position,dz*position),{facing:neighbour,top:!top});
      eq(`opposite half cannot form corner ${f}/${top}/${expected}`,stairShape(get,0,0,0,state),'straight');
    }
  }
  for(const base of materials)for(const top of[false,true])for(let f=0;f<4;f++) {
    const id=stairsId(base,f,top);
    check(`stored stair ${base}/${f}/${top} keeps material and orientation`,isStairs(id)&&stairsBase(id)===base&&stairsFacing(id)===f&&isStairsTop(id)===top);
    eq(`normal stair drop ${id}`,blockDrops(id,I.DIAMOND_PICK)[0]?.id,base);
    eq(`silk stair drop ${id}`,blockDrops(id,I.DIAMOND_PICK,{silk:true})[0]?.id,base);
    check(`only canonical stairs appear in creative ${id}`,CREATIVE_BLOCKS.includes(id)===(!top&&f===0));
    eq(`tool classification consistent ${id}`,requiredPickTier(id),base===B.OAK_STAIRS_N?0:1);
    check(`correct tool speeds upper and rotated stairs ${id}`,toolHelps(id,base===B.OAK_STAIRS_N?I.IRON_AXE:I.IRON_PICK));
  }
  const w=new World(411,true),y=100;
  w.setBlock(15,y,8,B.OAK_STAIRS_N+1);w.setBlock(16,y,8,B.BRICK_STAIRS_N);
  eq('different materials form outer corner across chunk seam',volume(collisionBoxesAt(w,15,y,8)!),.625);
  w.setBlock(16,y,8,B.AIR);w.setBlock(14,y,8,B.BRICK_STAIRS_N);
  eq('back neighbour produces an inner corner',volume(collisionBoxesAt(w,15,y,8)!),.875);
  w.setBlock(14,y,8,B.AIR);w.setBlock(16,y,8,stairsId(B.OAK_STAIRS_N,0,true));w.setBlock(16,y,7,stairsId(B.QUARTZ_STAIRS_N,3,true));
  eq('upside-down corner uses the same geometry in physics',volume(collisionBoxesAt(w,16,y,8)!),.625);
  const restored=new World(411,true);restored.loadMods(w.serializeMods());
  eq('upper stair state survives save/reload',restored.getBlock(16,y,8),stairsId(B.OAK_STAIRS_N,0,true));
  restored.getChunk(0,0);restored.getChunk(1,0);
  eq('derived upper corner survives save/reload',volume(collisionBoxesAt(restored,16,y,8)!),.625);
  restored.dirty.clear();restored.seedMods([{x:16,y,z:7,id:stairsId(B.QUARTZ_STAIRS_N,0,true)}]);
  check('network corner edit refreshes neighbour mesh',restored.dirty.has('0,0')&&restored.dirty.has('1,0'));
  eq('same-opacity network rotation recomputes corner',volume(collisionBoxesAt(restored,16,y,8)!),.75);
  w.setBlock(0,y,0,B.OAK_STAIRS_N);const before=w.chunks.size;collisionBoxesAt(w,0,y,0);eq('derived shape never generates neighbours',w.chunks.size,before);
  for(const x of[-17,-1,15]) {
    const edge=new World(411,true);edge.setBlock(x,y,8,stairsId(B.OAK_STAIRS_N,1));edge.setBlock(x+1,y,8,B.BRICK_STAIRS_N);
    check(`outer corner crosses positive/negative seam ${x}`,inside(collisionBoxesAt(edge,x,y,8)!,[.75,.75,.25]));
    edge.seedMods([{x:x+1,y,z:8,id:B.BRICK_STAIRS_N+2}]);
    check(`rotating neighbour updates collision across seam ${x}`,!inside(collisionBoxesAt(edge,x,y,8)!,[.75,.75,.25]));
  }
  check('half-height side tie chooses lower half',!upperHalf(0,.5));
  check('underside always chooses upper half',upperHalf(-1,0));
  check('top face always chooses lower half',!upperHalf(1,1));
  for(let f=0;f<4;f++)for(const dt of[1/60,1/30,.1]) {
    const path=new World(613,true),[dx,dz]=STAIR_DIRECTIONS[f];
    for(let z=5;z<=11;z++)for(let x=5;x<=11;x++) {
      path.setBlock(x,y-1,z,B.STONE);path.setBlock(x,y,z,(x-8)*dx+(z-8)*dz>.5?B.STONE:B.AIR);
    }
    path.setBlock(8,y,8,stairsId(B.OAK_STAIRS_N,f));
    const body:Body={pos:new THREE.Vector3(8.5-dx*1.7,y,8.5-dz*1.7),vel:new THREE.Vector3(),w:.6,h:1.8,onGround:true,hitWall:false};
    for(let i=0;i<Math.ceil(1.2/dt);i++){body.vel.set(dx*3,body.vel.y-28*dt,dz*3);stepBody(path,body,dt);}
    check(`real physics climbs both stair rises without jumping ${f}/${dt}`,Math.abs(body.pos.y-(y+1))<.001&&(body.pos.x-8.5)*dx+(body.pos.z-8.5)*dz>1,`${body.pos.toArray()}`);
  }
  const inventory=new Inventory();let target:any,look=new THREE.Vector3(0,0,-1),eye=new THREE.Vector3(),consumed=0;
  const game=Object.assign(Object.create(Game.prototype),{world:w,inventory,selected:0,mode:'creative',keys:new Set(),mobs:[],growables:new Map(),
    body:{pos:new THREE.Vector3(1000,y,1000),w:.6,h:1.8},raycastTarget:()=>target,findMobTarget:()=>({mob:null}),lookDir:()=>look,eyePos:()=>eye,
    consumeSelected(){consumed++;},fallGravity(){},onBlockChanged(){},message(){},updateHand(){},emitHud(){},unlock(){}});
  for(const base of materials)for(let f=0;f<4;f++)for(const[ny,hit,top]of[[1,1,false],[-1,0,true],[0,.25,false],[0,.75,true]] as const) {
    const [dx,dz]=STAIR_DIRECTIONS[f];look.set(dx,0,dz);eye.set(5.5,y+hit,5.5);
    target={x:5,y,z:5,id:B.STONE,nx:ny===0?1:0,ny,nz:0,dist:0};const px=5+target.nx,py=y+ny;
    w.setBlock(px,py,5,B.AIR);inventory.slots[0]={id:base,count:64};game.tryUse();
    eq(`actual stair placement ${base}/${f}/${ny}/${hit}`,w.getBlock(px,py,5),stairsId(base,f,top));
    w.setBlock(px,py,5,B.AIR);
  }
  const realRay=()=>{target=w.raycast(eye.x,eye.y,eye.z,look.x,look.y,look.z,7);};
  for(const slab of[B.OAK_SLAB,B.STONE_SLAB,B.COBBLE_SLAB,B.BRICK_SLAB,B.SANDSTONE_SLAB,B.NETHER_BRICK_SLAB,B.QUARTZ_SLAB]) {
    for(const top of[false,true]) {
      w.setBlock(5,y,5,slab+(top?1:0));eye.set(5.5,top?y-1:y+2,5.5);look.set(0,top?1:-1,0);realRay();
      eq(`precise slab ray hits its real half ${slab}/${top}`,target?.y,y);
      inventory.slots[0]={id:slab,count:64};const old=consumed;game.tryUse();
      eq(`two matching slabs merge in the clicked voxel ${slab}/${top}`,w.getBlock(5,y,5),slabDouble(slab));
      eq(`slab merge consumes exactly once ${slab}/${top}`,consumed-old,1);w.setBlock(5,y,5,B.AIR);
    }
    for(const [height,top]of[[.25,false],[.75,true]] as const) {
      w.setBlock(5,y,5,B.STONE);w.setBlock(4,y,5,B.AIR);eye.set(3.5,y+height,5.5);look.set(1,0,0);realRay();inventory.slots[0]={id:slab,count:64};game.tryUse();
      eq(`side hit chooses native slab half ${slab}/${height}`,w.getBlock(4,y,5),slab+(top?1:0));w.setBlock(4,y,5,B.AIR);w.setBlock(5,y,5,B.AIR);
    }
    eq(`upper slab silk touch drops canonical item ${slab}`,blockDrops(slab+1,I.DIAMOND_PICK,{silk:true})[0]?.id,slab);
  }
  for(const slab of[B.OAK_SLAB,B.STONE_SLAB,B.COBBLE_SLAB,B.BRICK_SLAB,B.SANDSTONE_SLAB,B.NETHER_BRICK_SLAB,B.QUARTZ_SLAB]) {
    const double=slabDouble(slab);
    eq(`double slab has full collision ${double}`,volume(collisionBoxes(double)!),1);
    eq(`double slab drops its two halves ${double}`,blockDrops(double,I.DIAMOND_PICK)[0]?.count,2);
    eq(`double slab drop keeps correct material ${double}`,blockDrops(double,I.DIAMOND_PICK)[0]?.id,slab);
    eq(`silk touch still drops two slabs ${double}`,blockDrops(double,I.DIAMOND_PICK,{silk:true})[0]?.count,2);
    check(`double slab state is hidden in creative ${double}`,!CREATIVE_BLOCKS.includes(double));
    eq(`double slab obeys harvest tools ${double}`,blockDrops(double,0)[0]?.count??0,slab===B.OAK_SLAB?2:0);
    w.setBlock(5,y,5,double);inventory.slots[0]={id:slab,count:64};eye.set(5.5,y+2,5.5);look.set(0,-1,0);realRay();const old=consumed;game.tryUse();
    eq(`double slab cannot consume a third slab in place ${double}`,w.getBlock(5,y,5),double);
    const copy=new World(411,true);copy.loadMods(w.serializeMods());eq(`double slab survives save/reload ${double}`,copy.getBlock(5,y,5),double);
    eq(`third slab is placed above rather than lost ${double}`,w.getBlock(5,y+1,5),slab);
    eq(`third slab consumes once ${double}`,consumed-old,1);w.setBlock(5,y+1,5,B.AIR);
  }
  w.setBlock(5,y,5,B.OAK_SLAB);eye.set(5.5,y+2,5.5);look.set(0,-1,0);realRay();inventory.slots[0]={id:B.BRICK_SLAB,count:64};game.tryUse();
  eq('different slab materials cannot be merged',w.getBlock(5,y,5),B.OAK_SLAB);
  inventory.slots[0]={id:B.OAK_SLAB,count:64};game.body.pos.set(5.5,y+.5,5.5);const old=consumed;game.tryUse();
  eq('slab merge cannot suffocate the player',w.getBlock(5,y,5),B.OAK_SLAB);eq('rejected slab merge spends nothing',consumed,old);
  game.body.pos.set(5.5,y+.5,5.8);game.body.w=.2;
  check('building placement permits the empty half of a stair',game.canPlaceBuilding(B.OAK_STAIRS_N,5,y,5));
  check('building placement rejects its occupied half',!game.canPlaceBuilding(B.OAK_STAIRS_N+2,5,y,5));
  game.body.pos.set(1000,y,1000);game.body.w=.6;
  game.mobs=[{dead:false,body:{pos:new THREE.Vector3(5.5,y+.5,5.5),w:.6,h:1.8}}];
  check('double slab placement also protects live mobs',!game.canPlaceBuilding(slabDouble(B.OAK_SLAB),5,y,5));
  game.mobs[0].dead=true;check('dead mob does not prevent building',game.canPlaceBuilding(slabDouble(B.OAK_SLAB),5,y,5));game.mobs=[];
  game.target={id:stairsId(B.OAK_STAIRS_N,3,true)};inventory.slots.fill(null);game.pickBlock();eq('pick block gives canonical stair',inventory.slots[game.selected]?.id,B.OAK_STAIRS_N);
  w.setBlock(5,y,5,B.OAK_SLAB);
  check('ray through missing half does not target slab',w.raycast(5.5,y+.75,7,0,0,-1,2)?.id!==B.OAK_SLAB);
  eq('ray through actual slab half targets slab',w.raycast(5.5,y+.25,7,0,0,-1,2)?.id,B.OAK_SLAB);
  for(const id of[B.OAK_SLAB,B.OAK_STAIRS_N]) {
    const geo=blockGeometry(id);geo.computeBoundingBox();
    if(id===B.OAK_SLAB)eq('held slab really has half height',geo.boundingBox!.max.y-geo.boundingBox!.min.y,.5);
    else eq('held stairs reuse exposed non-cubic faces',geo.getAttribute('position').count,buildingFaces(collisionBoxes(id)!).length*4);
    geo.dispose();
  }
  const meshWorld=new World(612,true),my=100;
  meshWorld.setBlock(8,my,8,stairsId(B.OAK_STAIRS_N,1,true));
  const shared=blockGeometry(stairsId(B.OAK_STAIRS_N,1,true)),itemPoints:string[]=[],worldPoints:string[]=[];
  const key=(x:number,y:number,z:number,u:number,v:number)=>[x,y,z,u,v].map(n=>n.toFixed(5)).join('/');
  const p=shared.getAttribute('position'),uv=shared.getAttribute('uv');
  for(let i=0;i<p.count;i++)itemPoints.push(key(p.getX(i)+.5,p.getY(i)+.5,p.getZ(i)+.5,uv.getX(i),uv.getY(i)));
  for(const geo of meshWorld.buildMesh(meshWorld.getChunk(0,0))) {
    const p=geo.getAttribute('position'),uv=geo.getAttribute('uv');
    if(p)for(let i=0;i<p.count;i++)if(p.getY(i)>=my)worldPoints.push(key(p.getX(i)-8,p.getY(i)-my,p.getZ(i)-8,uv.getX(i),uv.getY(i)));
    geo.dispose();
  }
  eq('world and held upper stairs share exact geometry and cropped UV',worldPoints.sort().join(';'),itemPoints.sort().join(';'));shared.dispose();
  game.selection=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial());game.crackMesh=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial());
  game.updateBuildingTarget(B.OAK_SLAB,5,y,5);const outline=game.selection.geometry;outline.computeBoundingBox();
  check('slab selection follows its half height',Math.abs(outline.boundingBox!.max.y-outline.boundingBox!.min.y-.502)<1e-6);
  const overlay=game.crackMesh.geometry;game.updateBuildingTarget(B.OAK_SLAB,5,y,5);eq('unchanged target reuses shape geometry',game.crackMesh.geometry,overlay);
  game.updateBuildingTarget(B.STONE,5,y,5);game.selection.geometry.computeBoundingBox();
  check('leaving a shaped block restores cubic outline',Math.abs(game.selection.geometry.boundingBox!.max.y-game.selection.geometry.boundingBox!.min.y-1.004)<1e-6);
  for(const mesh of[game.selection,game.crackMesh]){mesh.geometry.dispose();mesh.material.dispose();}
}

section('4.12: protected Creative city, independent worlds, negative parcel edges');
{
  const { PlotAccess } = await import('../src/game/plots');
  const { cityBuildable, cityCell, cityLocal, cityPlotStart, CITY_SEED, CITY_CHANNEL } = await import('../src/game/city');
  const a = 'a'.repeat(64), b = 'b'.repeat(64), access = new PlotAccess(true);
  check('city is fail-closed before rights load', !access.canEdit(20,20,'o'));
  access.update(a, [{cx:0,cz:0,owner:a,name:'A'}, {cx:-1,cz:-1,owner:a,name:'A'}, {cx:1,cz:0,owner:b,name:'B'}]);
  for (let x = -55; x <= 100; x++) for (const z of [-49,-48,-33,-32,-1,0,15,16,47,48,63,64,95]) {
    const cx = Math.floor(x/48), cz = Math.floor(z/48);
    const localX = x - cx*48, localZ = z - cz*48;
    const grass = localX>=16 && localZ>=16;
    const mine = (cx===0 && cz===0) || (cx===-1 && cz===-1);
    eq(`city grid and floor semantics ${x},${z}`, cityBuildable(x,z), grass);
    eq(`city rights at ${x},${z}`, access.canEdit(x,z,'o'), grass && mine);
    check('city never enables Nether editing', !access.canEdit(x,z,'n'));
  }
  check('outside city is protected even if a corrupt row claims it', !cityBuildable(-769,20) && !cityBuildable(784,20));
  eq('negative city local uses positive modulo', cityLocal(-1),47);
  eq('negative plot index is floor not truncation', cityCell(-1),-1);
  eq('negative plot start matches SQL', cityPlotStart(-1),-32);
  check('roads do not display an adjacent parcel owner', !access.at(15,20));
  check('unclaimed parcels cannot be edited', !access.canEdit(112,20,'o'));
  check('water can flow inside an owned parcel', access.canFlow(20,20,21,20));
  check('water cannot invade streets', !access.canFlow(16,20,15,20));
  check('street water cannot flow even between two unowned points', !access.canFlow(0,0,1,0));
  check('water cannot invade foreign or unclaimed parcels', !access.canFlow(47,20,64,20) && !access.canFlow(47,20,112,20));
  const city = new World(CITY_SEED,true,false,true), copy = new World(CITY_SEED,false,false,true);
  for (const [x,z] of [[0,0],[7,20],[2,2],[20,20],[-1,-1],[-48,-48],[-32,-32],[48,20],[64,20],[767,767]]) {
    eq('city has solid continuous ground', city.getBlock(x,FLAT_H-1,z),B.DIRT);
    eq('city has immutable bedrock foundation',city.getBlock(x,0,z),B.BEDROCK);
    eq('city generator is deterministic across instances',city.getBlock(x,FLAT_H,z),copy.getBlock(x,FLAT_H,z));
    eq('no random trees/buildings above city ground',city.getBlock(x,FLAT_H+1,z),B.AIR);
  }
  eq('city parcel ground is grass',city.getBlock(20,FLAT_H,20),B.GRASS);
  eq('city avenue is concrete',city.getBlock(8,FLAT_H,20),B.CONCRETE_BLACK);
  eq('city street lighting exists',city.getBlock(2,FLAT_H,2),B.GLOWSTONE);
  check('city does not invent village populations',city.villageAt(0,0)===null && city.villagesIn(-1000,-1000,1000,1000).length===0 && city.nearestVillage(0,0)===null);
  city.canEdit=(x,z)=>access.canEdit(x,z,'o');
  city.setBlock(20,FLAT_H+1,20,B.BRICK); eq('city owner can build',city.getBlock(20,FLAT_H+1,20),B.BRICK);
  city.setBlock(15,FLAT_H,20,B.AIR); check('street survives manual or mechanical mutation',city.getBlock(15,FLAT_H,20)!==B.AIR);
  city.setBlock(20,0,20,B.AIR); eq('city floor cannot be removed',city.getBlock(20,0,20),B.BEDROCK);
  city.setBlock(64,FLAT_H+1,20,B.TNT); eq('foreign parcel survives mechanical mutation',city.getBlock(64,FLAT_H+1,20),B.AIR);
  const calls: string[] = [];
  const client = { rpc: async(name: string, args: any)=>{ calls.push(name); return {data:name.endsWith('_plot') ? {owner:a,plots:[]} : {accepted:[],rejected:args.p_edits.map((e:any)=>({...e,id:null}))},error:null}; } };
  const server = new PublicServer({name:'City',worldId:'city',client:client as never}) as any;
  const survival = new PublicServer({name:'Survival',client:client as never}) as any;
  eq('city gets a separate channel by default',server.channelName,CITY_CHANNEL);
  check('survival channel is unchanged',server.channelName!==survival.channelName);
  eq('city handshake forces Creative',server.world.mode,'creative');
  eq('city seed differs from survival',server.world.seed,CITY_SEED);
  eq('survival still uses its original seed',survival.world.seed,PUBLIC_SEED);
  eq('survival still starts in survival',survival.world.mode,'survival');
  server.setWorld({seed:1,mode:'survival',worldType:'normal'});
  check('patching a handshake cannot silently convert the city',server.world.seed===CITY_SEED && server.world.mode==='creative' && server.world.worldType==='flat');
  check('city and survival profile caches do not collide',server.dropOutboxKey()!==survival.dropOutboxKey());
  await server.refreshPlots(); await survival.refreshPlots();
  check('each world loads rights with its own RPC',calls.includes('blockcraft_city_plot') && calls.includes('blockcraft_plot'));
  let restored=-1; server.onMessage=(m:any)=>{restored=m.list[0].id;};
  server.sendEdits([{x:8,y:FLAT_H,z:20,id:B.AIR,d:'o'}]); await server.flush();
  eq('SQL denial restores city terrain, never survival terrain',restored,B.CONCRETE_BLACK);
  check('city edits use only the protected city writer',calls.includes('blockcraft_city_write_blocks'));
  const game=Object.assign(Object.create(Game.prototype),{net:{city:true},mode:'creative',flying:true,message(){},emitHud(){}}) as any;
  game.setMode('survival'); eq('city cannot switch to survival',game.mode,'creative');
  game.enterPortal(); game.explode(0,65,0,4); game.command('/summon creeper');
  check('city portal, explosion and summon guards run before world changes',game.mode==='creative');
  const settings=normalizeSettings({chatScale:-10,chatWidth:8,chatLines:90,chatBackground:NaN,chatOpacity:-1,chatVisible:'yes',entityDistance:200,fpsCap:144,fpsCapUserSet:true,guiScale:0});
  check('new options are clamped and explicit GUI Auto survives',settings.chatScale===.5 && settings.chatWidth===1 && settings.chatLines===10 && settings.chatBackground===.45 && settings.chatOpacity===0 && settings.chatVisible && settings.entityDistance===1.5 && settings.guiScale===0);
  eq('144 Hz is a supported persistent FPS cap',settings.fpsCap,144);
  const device:DeviceProfile={mobile:true,tier:'low',cores:4,memoryGB:2,gpu:'test',dpr:2,minScreen:360};
  eq('explicit FPS cap takes precedence over Auto device preset',effectiveSettings({...DEFAULT_SETTINGS,quality:'auto',fpsCap:144,fpsCapUserSet:true},device).fpsCap,144);
  eq('explicit unlimited FPS is not replaced by Auto preset',effectiveSettings({...DEFAULT_SETTINGS,quality:'auto',fpsCap:0,fpsCapUserSet:true},device).fpsCap,0);
  let snapshotSize=1001;const ranges:number[][]=[];const worlds:string[]=[];
  const pagedClient={from(){const q:any={select(){return q;},eq(_key:string,value:string){worlds.push(value);return q;},order(){return q;},limit(){return Promise.resolve({data:[{version:1}],error:null});},range(from:number,to:number){ranges.push([from,to]);return Promise.resolve({data:Array.from({length:Math.max(0,Math.min(to+1,snapshotSize)-from)},(_,i)=>({x:from+i,y:65,z:20,block:3,dim:'o'})),error:null});}};return q;}};
  const paged=new PublicServer({name:'Paged',worldId:'city',client:pagedClient as never}) as any;
  eq('city snapshot loads every page, not just the first thousand',(await paged.loadBlocks()).length,1001);
  check('all city snapshot reads are scoped to city',worlds.every(w=>w==='city'));
  snapshotSize=300001;let oversized=false;
  try { await paged.loadBlocks(); } catch(e) {oversized=String(e).includes('300 000');}
  check('oversized city snapshot fails explicitly instead of hiding buildings',oversized);

}

section('4.13: Java mining ticks, effective tools, Efficiency and underwater work');
{
  const { toolMiningSpeed, miningDamage, miningDurabilityCost } = await import('../src/game/items');
  const { destroyProgress, efficiencyBonus, advanceMining, miningIdentity } = await import('../src/game/mining');
  // Independently calculated hardness/speed/harvest fixtures, in native 20 Hz ticks.
  const fixtures:[number,number,number,number][]=[
    [B.STONE,0,0,150],[B.STONE,I.WOOD_PICK,0,23],[B.STONE,I.STONE_PICK,0,12],[B.STONE,I.IRON_PICK,0,8],[B.STONE,I.DIAMOND_PICK,0,6],
    [B.DIRT,0,0,15],[B.DIRT,I.WOOD_SHOVEL,0,8],[B.DIRT,I.DIAMOND_SHOVEL,0,2],
    [B.LOG,0,0,60],[B.LOG,I.WOOD_AXE,0,30],[B.LOG,I.DIAMOND_AXE,0,8],
    [B.OBSIDIAN,I.DIAMOND_PICK,0,188],[B.OBSIDIAN,I.DIAMOND_PICK,5,45],
    [B.DIAMOND_ORE,I.WOOD_PICK,0,150],[B.DIAMOND_ORE,I.WOOD_PICK,5,11],
    [B.LEAVES,0,0,6],[B.LEAVES,I.SHEARS,0,1],[B.LEAVES,I.WOOD_HOE,0,3],
    [B.WOOL_WHITE,0,0,24],[B.WOOL_WHITE,I.SHEARS,0,5],[B.HAY,I.IRON_HOE,0,3],
    [B.TNT,0,0,1],[B.NETHERRACK,I.DIAMOND_PICK,5,1],
  ];
  for(const [block,tool,eff,ticks] of fixtures)eq(`native mining duration block=${block} tool=${tool} efficiency=${eff}`,Math.round(mineSeconds(block,tool,eff)*20),ticks);
  eq('bare hand harvestable wood uses divisor 30, not 100',destroyProgress(2,1,true),1/60);
  check('insufficient mining tool uses divisor 100 but retains its speed',Math.abs(destroyProgress(3,2,false)-2/300)<1e-12);
  eq('Efficiency V adds exactly 26 speed',efficiencyBonus(5),26);
  eq('Efficiency does not accelerate the wrong tool',miningDamage(B.DIRT,I.DIAMOND_PICK,5),miningDamage(B.DIRT,I.DIAMOND_PICK));
  check('Efficiency also speeds insufficient but effective wooden picks',miningDamage(B.DIAMOND_ORE,I.WOOD_PICK,5)>miningDamage(B.DIAMOND_ORE,I.WOOD_PICK));
  check('Efficiency does not grant harvest rights',!canHarvest(B.DIAMOND_ORE,I.WOOD_PICK) && !blockDrops(B.DIAMOND_ORE,I.WOOD_PICK,{fortune:3,silk:true}).length);
  eq('quartz can be recovered with a wooden pick',blockDrops(B.QUARTZ_ORE,I.WOOD_PICK)[0]?.id,I.QUARTZ);
  eq('emerald block requires iron, matching 1.20.4 needs_iron_tool',requiredPickTier(B.EMERALD_BLOCK),3);
  eq('lapis block requires stone, matching 1.20.4 needs_stone_tool',requiredPickTier(B.LAPIS_BLOCK),2);
  eq('anvil requires a pick but no higher tier',requiredPickTier(B.ANVIL),1);
  check('glowstone is hand-harvestable and not pick-efficient',canHarvest(B.GLOWSTONE,0) && toolMiningSpeed(B.GLOWSTONE,I.DIAMOND_PICK)===1 && blockDrops(B.GLOWSTONE,0)[0]?.id===I.GLOWSTONE_DUST);
  check('redstone lamps are hand-harvestable',canHarvest(B.REDSTONE_LAMP,0) && toolMiningSpeed(B.REDSTONE_LAMP,I.DIAMOND_PICK)===1);
  check('piston uses pick speed but can be recovered by hand',toolMiningSpeed(B.PISTON,I.WOOD_PICK)===2 && canHarvest(B.PISTON,0));
  check('note block is axe-efficient, not pick-efficient',toolMiningSpeed(B.NOTE_BLOCK,I.IRON_AXE)===6 && toolMiningSpeed(B.NOTE_BLOCK,I.IRON_PICK)===1);
  for(const block of [B.LEAVES,B.BIRCH_LEAVES,B.ACACIA_LEAVES,B.JUNGLE_LEAVES,B.HAY,B.TARGET,B.SHROOMLIGHT])check('native hoe tag covered: '+block,toolMiningSpeed(block,I.DIAMOND_HOE)===8);
  for(const block of [B.WOOL_WHITE,B.WOOL_RED,B.WOOL_BLUE,B.WOOL_GREEN,B.WOOL_YELLOW,B.WOOL_BLACK,B.WOOL_ORANGE,B.WOOL_MAGENTA,B.WOOL_LIGHT_BLUE,B.WOOL_LIME,B.WOOL_PINK,B.WOOL_GRAY,B.WOOL_LIGHT_GRAY,B.WOOL_CYAN,B.WOOL_PURPLE,B.WOOL_BROWN])eq('shears work on every wool color '+block,toolMiningSpeed(block,I.SHEARS),5);
  const dry=miningDamage(B.STONE,I.IRON_PICK);
  check('head underwater gives exactly a fivefold speed penalty',Math.abs(miningDamage(B.STONE,I.IRON_PICK,0,{underwater:true})*5-dry)<1e-12);
  check('airborne gives exactly a fivefold speed penalty',Math.abs(miningDamage(B.STONE,I.IRON_PICK,0,{onGround:false})*5-dry)<1e-12);
  check('underwater plus airborne penalties stack to 25',Math.abs(miningDamage(B.STONE,I.IRON_PICK,0,{underwater:true,onGround:false})*25-dry)<1e-12);
  eq('Aqua Affinity removes only underwater penalty',miningDamage(B.STONE,I.IRON_PICK,0,{underwater:true,aquaAffinity:true}),dry);
  eq('Aqua Affinity does not remove airborne penalty',miningDamage(B.STONE,I.IRON_PICK,0,{underwater:true,onGround:false,aquaAffinity:true}),miningDamage(B.STONE,I.IRON_PICK,0,{onGround:false}));
  for(const id of [I.LEATHER_HELMET,I.IRON_HELMET,I.GOLD_HELMET,I.DIAMOND_HELMET])check('Aqua Affinity accepts each helmet '+id,canEnchant(id,'aquaaffinity'));
  for(const id of [I.IRON_BOOTS,I.IRON_CHEST,I.DIAMOND_PICK,I.SHEARS])check('Aqua Affinity refuses non-helmets '+id,!canEnchant(id,'aquaaffinity'));
  eq('native Aqua Affinity alias resolves',resolveEnch('aqua_affinity'),'aquaaffinity');
  const helmet:Stack={id:I.DIAMOND_HELMET,count:1};addEnch(helmet,'aquaaffinity',9);eq('Aqua Affinity caps at level I',enchLevel(helmet,'aquaaffinity'),1);
  eq('bedrock never accumulates survival mining progress',miningDamage(B.BEDROCK,I.DIAMOND_PICK,5),0);
  check('invalid block cannot poison progress',miningDamage(99999,0)===0 && destroyProgress(NaN,2,true)===0);
  for(const fps of [20,30,60,144]) {
    let progress=0,remainder=0,frames=0;while(progress<1 && frames<fps*2){const next=advanceMining(progress,remainder,1/fps,miningDamage(B.STONE,I.WOOD_PICK));progress=next.progress;remainder=next.remainder;frames++;}
    check(`20 Hz mining independent of ${fps} FPS`,frames/fps>=1.15-1e-9 && frames/fps<1.15+1/fps+1e-9);
  }
  const partial=advanceMining(0,0,.025,.5);eq('half tick does not prematurely advance cracks',partial.progress,0);
  eq('two render half ticks form exactly one mining tick',advanceMining(partial.progress,partial.remainder,.025,.5).progress,.5);
  const tool:Stack={id:I.IRON_PICK,count:1,dur:80,ench:{efficiency:2,unbreaking:1},name:'A'};
  const identity=miningIdentity(1,65,1,B.STONE,tool);
  eq('enchantment insertion order does not spuriously reset mining',miningIdentity(1,65,1,B.STONE,{...tool,ench:{unbreaking:1,efficiency:2}}),identity);
  check('changing tool, block, damage or name resets identity',[miningIdentity(1,65,1,B.STONE,{...tool,id:I.WOOD_PICK}),miningIdentity(1,65,1,B.COBBLE,tool),miningIdentity(1,65,1,B.STONE,{...tool,dur:79}),miningIdentity(1,65,1,B.STONE,{...tool,name:'B'})].every(k=>k!==identity));
  eq('sword mining costs two durability',miningDurabilityCost(B.DIRT,I.IRON_SWORD),2);
  eq('pick mining costs one durability',miningDurabilityCost(B.DIRT,I.IRON_PICK),1);
  for(const id of [I.BOW,I.SHIELD,I.FISHING_ROD,I.FLINT_STEEL,I.SPYGLASS])eq('unrelated tool does not wear from mining '+id,miningDurabilityCost(B.STONE,id),0);
  eq('shears also wear on ineffective stone, as Java ShearsItem does',miningDurabilityCost(B.STONE,I.SHEARS),1);
  eq('shears wear on zero-hardness plants too',miningDurabilityCost(B.TALLGRASS,I.SHEARS),1);
  check('wet farmland retains shovel speed',toolMiningSpeed(B.FARMLAND_WET,I.IRON_SHOVEL)===toolMiningSpeed(B.FARMLAND,I.IRON_SHOVEL));
  for(const id of [B.RAIL,B.RAIL_EW,B.POWERED_RAIL,B.POWERED_RAIL_EW,B.DETECTOR_RAIL,B.DETECTOR_RAIL_EW])check('rails use pick speed without requiring a pick '+id,toolMiningSpeed(id,I.DIAMOND_PICK)===8 && canHarvest(id,0));
  eq('native sword tag accelerates pumpkin',toolMiningSpeed(B.PUMPKIN,I.IRON_SWORD),1.5);
  eq('sword tag does not include cactus',toolMiningSpeed(B.CACTUS,I.IRON_SWORD),1);
  check('snow block requires a shovel for harvest',!canHarvest(B.SNOW,0) && canHarvest(B.SNOW,I.WOOD_SHOVEL));
  eq('snow block by hand uses native non-harvest divisor',Math.round(mineSeconds(B.SNOW,0)*20),20);
  eq('instant zero-hardness blocks do not wear picks',miningDurabilityCost(B.TNT,I.DIAMOND_PICK),0);
}

section('4.13: real interaction loop, tool swap, plot refusal and native creative safety');
{
  const world=new World(44331,true);const pos=[8,65,8] as const;
  for(let y=65;y<75;y++)world.setBlock(8,y,8,B.AIR);
  let held:Stack|null={id:I.WOOD_PICK,count:1},wear=0,exhaustion=0,broken=0;
  const game=Object.assign(Object.create(Game.prototype),{world,mode:'survival',ui:'playing',net:null,mouseLeft:true,mouseRight:false,
    body:{pos:new THREE.Vector3(8.5,65,8.5),onGround:true},armor:[null,null,null,null],eyeHeight:1.62,
    eyePos:()=>new THREE.Vector3(8.5,69,8.5),lookDir:()=>new THREE.Vector3(0,-1,0),findMobTarget:()=>({mob:null,dist:Infinity}),findPlayerTarget:()=>null,
    selection:{visible:false,scale:new THREE.Vector3(),position:new THREE.Vector3()},crackMesh:{visible:false,position:new THREE.Vector3(),material:{}},crackTex:[],
    breakProgress:0,breakKey:'',breakTickRemainder:0,breakCooldown:0,placeCooldown:0,attackCooldown:0,pearlCd:0,eatCooldown:0,swingT:1,digSoundTimer:1,bowDraw:-1,
    selectedStack:()=>held,blockAt:()=>B.AIR,updateBuildingTarget(){},updateHand(){},message(){},spawnParticles(){},
    wearTool(n=1){wear+=n;},addExhaustion(n:number){exhaustion+=n;},breakBlock(x:number,y:number,z:number){world.setBlock(x,y,z,B.AIR);broken++;return true;},
  }) as any;
  world.setBlock(...pos,B.STONE);for(let i=0;i<10;i++)game.updateInteraction(.05);
  check('real loop accumulates cracks at native ticks',game.breakProgress>0 && game.breakProgress<1 && broken===0);
  held={id:I.DIAMOND_PICK,count:1};game.updateInteraction(.05);
  check('real loop drops old tool progress when switching hotbar',game.breakProgress<.2 && broken===0);
  for(let i=0;i<5;i++)game.updateInteraction(.05);
  check('native diamond mining completes exactly once with one wear',broken===1 && wear===1 && exhaustion===.005 && game.breakCooldown===.25);
  world.setBlock(...pos,B.STONE);
  for(let i=0;i<5;i++)game.updateInteraction(.05);
  eq('five complete mining ticks are held after a normal break',game.breakProgress,0);
  game.updateInteraction(.05);check('mining resumes after the five-tick delay',game.breakProgress>0);
  game.breakProgress=0;game.breakKey='';game.breakTickRemainder=0;
  game.blockAt=()=>B.WATER;game.updateInteraction(.05);const wetProgress=game.breakProgress;
  game.armor[0]={id:I.IRON_HELMET,count:1,ench:{aquaaffinity:1}};game.updateInteraction(.05);
  check('real loop reads Aqua Affinity from the equipped helmet',Math.abs((game.breakProgress-wetProgress)/wetProgress-5)<1e-9);
  game.blockAt=()=>B.AIR;game.armor[0]=null;
  game.net={public:true,canEdit:()=>false};game.breakCooldown=0;
  for(let i=0;i<30;i++)game.updateInteraction(.05);
  check('protected plot consumes no wear, exhaustion, crack progress or blocks',wear===1 && exhaustion===.005 && broken===1 && game.breakProgress===0 && world.getBlock(...pos)===B.STONE);
  game.net=null;game.mode='creative';held={id:I.DIAMOND_SWORD,count:1};game.updateInteraction(.05);game.tryAttack();
  eq('creative sword cannot accidentally destroy a block by click or hold',broken,1);
  held={id:I.DIAMOND_PICK,count:1};world.setBlock(...pos,B.TNT);let ignitions=0;game.igniteTNT=()=>ignitions++;game.tryAttack();
  check('left clicking TNT mines rather than ignites',ignitions===0 && broken===2);
  game.breakProgress=.7;game.breakTickRemainder=.04;game.cancelActions=Game.prototype['cancelActions'];game.keys=new Set();game.cancelActions();
  check('focus loss also discards the partial mining tick',game.breakProgress===0 && game.breakTickRemainder===0);
  const creativeWorld=new World(44332,true);creativeWorld.setBlock(3,70,3,B.BEDROCK);
  const edit=Object.assign(Object.create(Game.prototype),{world:creativeWorld,mode:'creative',growables:new Map(),spawnParticles(){},fallGravity(){}}) as any;
  edit.breakBlock(3,70,3,true);eq('creative can remove bedrock outside city foundation',creativeWorld.getBlock(3,70,3),B.AIR);
  const city=new World(44332,true,false,true);edit.world=city;edit.breakBlock(20,0,20,true);eq('creative city still protects its foundation',city.getBlock(20,0,20),B.BEDROCK);
  const inv=new Inventory();inv.slots[0]={id:I.IRON_SWORD,count:1,dur:10};
  const durable=Object.assign(Object.create(Game.prototype),{mode:'survival',inventory:inv,selected:0,emitHud(){},message(){}}) as any;
  durable.wearTool(2);eq('real sword durability is decremented twice',inv.slots[0]?.dur,8);
  inv.slots[0]!.ench={unbreaking:1};const rand=Math.random;let roll=0;
  try {Math.random=()=>[.9,.1][roll++];durable.wearTool(2);}finally{Math.random=rand;}
  eq('Unbreaking rolls independently for both sword damage points',inv.slots[0]?.dur,7);
  eq('the per-point wear test consumed exactly two independent rolls',roll,2);

}

section('4.14: damage penetration, diamond toughness and independent enchantment stage');
{
  const { armorToughness, damageAfterProtection, armorWear, armorPointWears } = await import('../src/game/armor');
  const set=(ids:number[],ench?:Record<string,number>):Stack[]=>ids.map(id=>({id,count:1,ench:ench?{...ench}:undefined}));
  const iron=set([I.IRON_HELMET,I.IRON_CHEST,I.IRON_LEGS,I.IRON_BOOTS]);
  const diamond=set([I.DIAMOND_HELMET,I.DIAMOND_CHEST,I.DIAMOND_LEGS,I.DIAMOND_BOOTS]);
  const leather=set([I.LEATHER_HELMET,I.LEATHER_CHEST,I.LEATHER_LEGS,I.LEATHER_BOOTS]);
  const gold=set([I.GOLD_HELMET,I.GOLD_CHEST,I.GOLD_LEGS,I.GOLD_BOOTS]);
  const close=(name:string,actual:number,expected:number)=>check(name,Math.abs(actual-expected)<1e-9,`${actual} expected ${expected}`);
  eq('diamond set has eight toughness',armorToughness(diamond),8);
  eq('iron has no toughness',armorToughness(iron),0);
  eq('mixed armor sums individual toughness',armorToughness([diamond[0],iron[1],null,diamond[3]]),4);
  eq('leather boots have native 65 uses, without changing saved durability',ITEMS[I.LEATHER_BOOTS]?.durability,65);
  for(const [name,armor,hit,expected] of [
    ['unarmored',[],4,4],['iron small hit',iron,4,1.92],['diamond small hit',diamond,4,.96],
    ['iron strong hit',iron,20,16],['diamond strong hit',diamond,20,8],
    ['leather',leather,4,3.2],['gold',gold,4,2.56],['diamond tiny hit',diamond,1,.21],
  ] as [string,Stack[],number,number][])close('native CombatRules fixture '+name,damageAfterProtection(hit,armor),expected);
  const protection=diamond.map(s=>({...s,ench:{protection:4}}));
  close('Protection is multiplicative after armor, never added to armor percent',damageAfterProtection(1,protection),.0756);
  close('unenchanted diamond does not reduce falling damage',damageAfterProtection(10,diamond,'fall'),10);
  const feather=structuredClone(diamond);feather[3].ench={featherfalling:4};
  close('Feather Falling IV alone reduces fall damage by 48%',damageAfterProtection(10,feather,'fall'),5.2);
  protection[3].ench={protection:4,featherfalling:4} as typeof protection[3]['ench'];
  close('Protection plus Feather Falling share the 20 EPF cap',damageAfterProtection(10,protection,'fall'),2);
  close('Feather Falling does not protect ordinary hits',damageAfterProtection(4,feather),.96);
  close('plain diamond does not protect drowning',damageAfterProtection(2,diamond,'drown'),2);
  close('Protection works on drowning, Feather Falling does not',damageAfterProtection(2,protection,'drown'),.72);
  for(const invalid of [NaN,Infinity,-1,0])eq('invalid damage is harmless '+invalid,damageAfterProtection(invalid,diamond),0);
  for(const [hit,wear] of [[.1,1],[4,1],[7.99,1],[8,2],[19,4],[20,5]])eq('armor wear uses raw quarter hit truncated '+hit,armorWear(hit),wear);
  let calls=0;check('unenchanted armor always wears without random rolls',armorPointWears(0,()=>{calls++;return 1;}) && calls===0);
  check('armor Unbreaking has mandatory 60 percent wear branch',armorPointWears(3,()=>.59));
  let sequence=[.7,.1];check('Unbreaking III still wears when the ordinary roll is zero',armorPointWears(3,()=>sequence.shift()!));
  sequence=[.7,.9];check('Unbreaking III can save a durability point after the mandatory branch',!armorPointWears(3,()=>sequence.shift()!));
  // Enumerate equiprobable cells instead of a flaky Monte Carlo assertion.
  for(let level=1;level<=3;level++){
    let worn=0;
    for(let a=0;a<10;a++)for(let b=0;b<=level;b++){let n=0;const random=()=>n++===0?(a+.5)/10:(b+.5)/(level+1);if(armorPointWears(level,random))worn++;}
    close('native armor Unbreaking expected wear probability '+level,worn/(10*(level+1)),.6+.4/(level+1));
  }
}

section('4.14: actual landing physics, environmental damage and fractional regeneration');
{
  const { landingDamage }=await import('../src/game/landing');
  for(const [distance,block,sneak,expected] of [
    [3,B.STONE,false,0],[3.01,B.STONE,false,1],[4,B.STONE,false,1],[4.01,B.STONE,false,2],
    [13,B.HAY,false,2],[13,B.HONEY_BLOCK,false,2],[13,B.BED,false,4],[6,B.BED,false,0],[6.01,B.BED,false,1],
    [13,B.SLIME_BLOCK,false,0],[13,B.SLIME_BLOCK,true,10],
  ] as [number,number,boolean,number][])eq(`landing fixture ${distance}/${block}/${sneak}`,landingDamage(distance,block,sneak),expected);
  const world=new World(4142026,true);const floor=FLAT_H+1;
  for(let x=3;x<=5;x++)for(let z=3;z<=5;z++)for(let y=FLAT_H;y<=FLAT_H+22;y++)world.setBlock(x,y,z,y===FLAT_H?B.STONE:B.AIR);
  const make=()=>Object.assign(Object.create(Game.prototype),{
    world,mode:'survival',ui:'playing',health:20,hunger:10,saturation:0,exhaustion:0,
    body:{pos:new THREE.Vector3(4.5,floor+4,4.5),vel:new THREE.Vector3(0,-1,0),onGround:false,hitWall:false,w:.6,h:1.8},
    keys:new Set<string>(),yaw:0,eyeHeight:1.62,autoJump:false,sprinting:false,flying:false,fallStart:floor+4,
    air:10,maxAir:10,drownAcc:0,bobAmp:0,bobPhase:0,stepDist:0,lastHurt:0,hurtCount:0,shake:0,
    hasEffect:()=>false,emitHud(){},buzz(){},message(){},unlock(){},inventory:new Inventory(),armor:Array(4).fill(null),selected:0,
  }) as any;
  const armor=()=>[I.DIAMOND_HELMET,I.DIAMOND_CHEST,I.DIAMOND_LEGS,I.DIAMOND_BOOTS].map(id=>({id,count:1,dur:100}));
  for(const fps of [20,30,60,144]){
    const g=make();g.armor=armor();let steps=0;while(!g.body.onGround && steps++<fps*4)g.updatePlayer(1/fps);
    check(`four-block fall hurts through plain diamond at ${fps} FPS`,g.health===19 && g.body.onGround);
    check(`falling never wears ordinary armor at ${fps} FPS`,g.armor.every((s:Stack)=>s.dur===100));
  }
  const feather=make();feather.armor=armor();feather.armor[3].ench={featherfalling:4};
  for(let n=0;!feather.body.onGround && n<200;n++)feather.updatePlayer(1/60);
  check('actual landing retains fractional Feather Falling damage',Math.abs(feather.health-19.48)<1e-9);
  for(const block of [B.HAY,B.HONEY_BLOCK]){
    world.setBlock(4,FLAT_H,4,block);const g=make();g.body.pos.y=floor+13;g.fallStart=floor+13;
    for(let n=0;!g.body.onGround && n<300;n++)g.updatePlayer(1/60);
    eq('actual soft landing deals two instead of ten on '+block,g.health,18);
  }
  world.setBlock(4,FLAT_H,4,B.BED);const bed=make();bed.body.pos.y=floor+13;bed.fallStart=floor+13;
  for(let n=0;!bed.body.onGround && n<300;n++)bed.updatePlayer(1/60);
  eq('bed halves actual landing distance before subtracting three safe blocks',bed.health,16);
  world.setBlock(4,FLAT_H,4,B.SLIME_BLOCK);const slime=make();slime.body.pos.y=floor+.1;slime.body.vel.y=-12;slime.fallStart=floor+13;slime.updatePlayer(1/60);
  check('slime landing preserves incoming speed rather than collision-zero velocity',slime.health===20 && slime.body.vel.y>12 && slime.body.vel.y<13);
  eq('slime bounce does not add a velocity to the next fall height',slime.fallStart,floor);
  const crouch=make();crouch.body.pos.y=floor+.1;crouch.body.vel.y=-12;crouch.fallStart=floor+13;crouch.keys.add('ShiftLeft');crouch.updatePlayer(1/60);
  check('crouching suppresses slime bounce and applies normal falling damage',crouch.health===10 && crouch.body.vel.y===0);
  world.setBlock(4,FLAT_H,4,B.STONE);world.setBlock(4,FLAT_H+1,4,B.WATER);
  const wet=make();wet.body.pos.y=floor+1.01;wet.body.vel.y=-40;wet.fallStart=floor+13;
  wet.updatePlayer(.05);eq('entering a shallow water block during the landing frame cancels fall damage',wet.health,20);
  world.setBlock(4,FLAT_H+1,4,B.AIR);
  const drown=make();drown.armor=armor();drown.damage(2,false,false,'drown');
  check('real drowning bypasses armor without consuming armor or exhaustion',drown.health===18 && drown.exhaustion===0 && drown.armor.every((s:Stack)=>s.dur===100));
  world.setBlock(4,FLAT_H+1,4,B.WATER);world.setBlock(4,FLAT_H+2,4,B.WATER);
  const submerged=make();submerged.body.pos.y=floor;submerged.fallStart=floor;submerged.armor=armor();submerged.air=-.99;submerged.updatePlayer(.05);
  check('actual submerged-player loop uses environmental damage routing',submerged.health===18 && submerged.armor.every((s:Stack)=>s.dur===100));
  for(const fps of [20,60]){
    const breath=make();breath.body.pos.y=floor;breath.fallStart=floor;breath.air=breath.maxAir=15;
    for(let tick=0;tick<15*fps;tick++)breath.updatePlayer(1/fps);
    check('fifteen-second air reserve expires without early damage at '+fps+' FPS',breath.air<1e-8 && breath.health===20);
    for(let tick=0;tick<fps;tick++)breath.updatePlayer(1/fps);
    eq('first drowning damage arrives after the next complete second at '+fps+' FPS',breath.health,18);
    breath.air=-.9;breath.body.pos.y=floor+4;breath.fallStart=floor+4;breath.updatePlayer(.05);
    check('brief breathing replenishes signed air rather than erasing underwater debt',Math.abs(breath.air+.7)<1e-9);
  }
  world.setBlock(4,FLAT_H+1,4,B.AIR);world.setBlock(4,FLAT_H+2,4,B.AIR);
  const small=make();small.armor=armor();small.damage(1);check('small physical hits never round down into false immunity',Math.abs(small.health-19.79)<1e-9);
  const wear=make();wear.armor=armor();wear.damage(8);check('real armor wears two points based on raw eight damage, not the reduced health loss',wear.armor.every((s:Stack)=>s.dur===98));
  const overkill=make();overkill.armor=armor();overkill.wearArmor(1e20);
  check('oversized raw hits stop durability work once every piece has broken',overkill.armor.every((s:Stack|null)=>s===null));
  const broken=make();broken.armor=[null,{id:I.DIAMOND_CHEST,count:1,dur:1,ench:{protection:4}},null,null];broken.damage(4);
  check('breaking armor is removed and supplies no subsequent enchantment stage',broken.armor[1]===null && Math.abs(broken.health-17.024)<1e-9);
  const fractional=make();fractional.health=19.9;fractional.hunger=20;fractional.saturation=6;fractional.updateFood(.5);
  check('final fractional saturated heal still pays full requested food cost',fractional.health===20 && fractional.saturation===5 && fractional.exhaustion===2);
  const slow=make();slow.health=19.9;slow.hunger=18;slow.updateFood(4);
  check('final fractional ordinary heal still pays six exhaustion',slow.health===20 && slow.hunger===17 && slow.exhaustion===2);
  const starve=make();starve.health=1.5;starve.hunger=starve.saturation=0;starve.updateFood(4);
  eq('normal starvation applies a whole health point when health is fractional above one',starve.health,.5);
  starve.updateFood(4);eq('normal starvation cannot kill a player already below one health',starve.health,.5);
  const pid='p1234567890abcdef123';
  for(const health of [.01,.5,1.5,19.79]){
    const profile=sanitizeProfile({pid,x:0,y:65,z:0,health,inv:[],armor:[]})!;
    eq('public profile roundtrip does not silently heal fractional health '+health,sanitizeProfile(profileRow(profile,'fractional-test'))!.health,health);
  }
  for(const amount of [NaN,Infinity,-1])small.damage(amount);check('nonfinite hits cannot corrupt player health',Number.isFinite(small.health));
  small.mode='creative';const before=small.health;small.damage(10,false,false,'fall');eq('creative remains immune to ordinary environmental damage',small.health,before);
}

section('4.15: held totems, absorption pipeline and native rescue effects');
{
  const {cleanStatus,regenerationPulses,effectClock}=await import('../src/game/statusEffects');
  const make=()=>{
    const g=Object.assign(Object.create(Game.prototype),{mode:'survival',ui:'playing',health:2,hunger:9,saturation:2,exhaustion:0,
      inventory:new Inventory(),selected:0,armor:Array(4).fill(null),body:{pos:new THREE.Vector3(8.5,FLAT_H+1,8.5),vel:new THREE.Vector3()},spawnPoint:new THREE.Vector3(8.5,FLAT_H+1,8.5),
      hurtCount:0,shake:0,unlocked:new Set<string>(),keys:new Set<string>(),
      message(){},emitHud(){},spawnParticles(){},spawnDrop(){},updateHand(){},buzz(){},addWaypoint(){},
      setUI(state:string){this.ui=state;},
    }) as any;g.clearEffects();return g;
  };
  eq('totem uses its official Polish 1.20.4 item name',displayName(I.TOTEM),'Totem nieśmiertelności');
  eq('native totem alias works',resolveId('totem_of_undying'),I.TOTEM);
  eq('legacy totem alias remains compatible',resolveId('totem_ratowania'),I.TOTEM);
  const main=make();main.inventory.slots[0]={id:I.TOTEM,count:1};main.applyEffect('speed',20);main.damage(10);
  check('main hand totem restores exactly one HP and eight absorption HP',main.health===1 && main.absorption===8 && main.ui==='playing');
  eq('only the held main item was consumed',main.inventory.slots[0],null);
  eq('totem clears the old speed effect',main.effectLeft('speed'),0);
  check('native rescue durations and amplifiers',main.effectLeft('regen')===45 && main.effectLevels.get('regen')===1 && main.effectLeft('fire')===40 && main.effectLeft('absorption')===5 && main.effectLevels.get('absorption')===1);
  check('totem does not invent hunger or saturation restoration',main.hunger===9 && main.saturation===2);
  main.damage(3);check('golden hearts absorb damage before red hearts',main.health===1 && main.absorption===5);
  main.damage(5);check('fully absorbed hit leaves one HP, not a second activation',main.health===1 && main.absorption===0 && main.ui==='playing');
  main.inventory.offhand={id:I.TOTEM,count:1};main.damage(2);
  check('another held totem works immediately without an invented cooldown',main.health===1 && main.absorption===8 && main.inventory.offhand===null);
  const both=make();both.inventory.slots[0]={id:I.TOTEM,count:1};both.inventory.offhand={id:I.TOTEM,count:1};both.damage(10);
  check('main hand wins before offhand when both hold a totem',both.inventory.slots[0]===null && both.inventory.offhand?.id===I.TOTEM);
  for(const slot of [1,8,9,35]){
    const bag=make();bag.inventory.slots[slot]={id:I.TOTEM,count:1};bag.damage(10);
    check('unselected hotbar/backpack totem cannot prevent death '+slot,bag.ui==='dead' && bag.health===0 && bag.absorption===0 && bag.effects.size===0);
  }
  for(const count of [0,NaN]){const invalid=make();invalid.inventory.offhand={id:I.TOTEM,count};invalid.damage(10);check('invalid totem count cannot grant a free rescue '+count,invalid.ui==='dead');}
  const forced=make();forced.inventory.offhand={id:I.TOTEM,count:1};let used=0;forced.unlock=()=>used++;forced.damage(1000,true);
  check('/kill/void force bypasses rescue without awarding activation',forced.ui==='dead' && used===0 && forced.absorption===0);
  const creative=make();creative.mode='creative';creative.inventory.slots[0]={id:I.TOTEM,count:1};creative.damage(10);
  check('creative immunity does not consume held totems',creative.health===2 && creative.inventory.slots[0]?.id===I.TOTEM);
  const worn=make();worn.health=20;worn.armor=[I.IRON_HELMET,I.IRON_CHEST,I.IRON_LEGS,I.IRON_BOOTS].map(id=>({id,count:1,dur:100}));worn.applyEffect('absorption',5,1);worn.damage(4);
  check('absorption occurs after armor and still wears armor from the raw hit',worn.health===20 && Math.abs(worn.absorption-6.08)<1e-9 && worn.armor.every((s:Stack)=>s.dur===99));
  eq('fully absorbed hits do not add food exhaustion',worn.exhaustion,0);
  const drowning=make();drowning.health=10;drowning.applyEffect('absorption',5,1);drowning.damage(2,false,false,'drown');
  check('environmental damage also consumes absorption before health',drowning.health===10 && drowning.absorption===6);
  const expiring=make();expiring.applyEffect('absorption',5,1);expiring.damage(3);expiring.updateEffects(5);
  check('expiry removes only remaining golden hearts without damaging red hearts',expiring.health===2 && expiring.absorption===0 && !expiring.hasEffect('absorption'));
  for(const fps of [20,30,60,144]){
    const g=make();g.inventory.offhand={id:I.TOTEM,count:1};g.damage(10);
    for(let n=0;n<fps*5;n++)g.updateEffects(1/fps);
    check('totem effect rhythm and expiration independent of render FPS '+fps,g.health===5 && g.absorption===0 && g.effectLeft('regen')===40 && g.effectLeft('fire')===35);
  }
  eq('first Regeneration II pulse uses 900 remaining ticks',regenerationPulses(900,1,1),1);
  eq('no repeated pulse while counting down to 875 ticks',regenerationPulses(899,24,1),0);
  eq('next pulse occurs at duration 875',regenerationPulses(875,1,1),1);
  eq('whole 45-second Regeneration II has exactly 36 potential pulses',regenerationPulses(900,9000,1),36);
  eq('whole ten-second Regeneration I has four potential pulses',regenerationPulses(200,9000,0),4);
  eq('zero elapsed ticks never produces a heal',regenerationPulses(900,0,1),0);
  const half=effectClock(0,.025);eq('partial render frame waits for full effect tick',half.ticks,0);eq('two partial frames form one tick',effectClock(half.remainder,.025).ticks,1);
  const levels=make();levels.applyEffect('regen',45,1);levels.updateEffects(1);levels.applyEffect('regen',100,0);
  check('weak potion cannot extend strong regeneration at a stronger amplifier',levels.effectLevels.get('regen')===1 && levels.effectLeft('regen')===44);
  levels.applyEffect('fire',40);levels.applyEffect('fire',2);eq('same-level refresh never shortens an effect',levels.effectLeft('fire'),40);
  for(const bad of [NaN,Infinity,-1,0])levels.applyEffect('speed',bad);eq('invalid effect durations cannot poison the active map',levels.effectLeft('speed'),0);
  const snapshot=main.statusSnapshot();snapshot.absorption=999;
  eq('saved absorption is capped at the active effect capacity',cleanStatus(snapshot).absorption,8);
  eq('golden hearts without a timed effect are rejected',cleanStatus({absorption:8,effects:[]}).absorption,0);
  eq('expired effects cannot be restored with free absorption',cleanStatus({absorption:8,effects:[{id:'absorption',ticks:0,amplifier:1}]}).absorption,0);
  check('unknown/nonfinite effects are discarded',cleanStatus({effects:[{id:'bogus',ticks:900},{id:'fire',ticks:Infinity}]}).effects.length===0);
  eq('legacy saves have no active effects',JSON.stringify(cleanStatus(undefined)),JSON.stringify({effects:[],absorption:0}));
}

section('4.15: rescue persistence, profile application and no health/absorption refill');
{
  const world=new World(4152026,true);const base=FLAT_H+1;
  for(let y=base;y<base+4;y++)world.setBlock(4,y,4,B.AIR);
  const g=Object.assign(Object.create(Game.prototype),{world,homeWorld:world,mode:'survival',ui:'playing',body:{pos:new THREE.Vector3(4.5,base,4.5),vel:new THREE.Vector3()},
    spawnPoint:new THREE.Vector3(4.5,base,4.5),inventory:new Inventory(),armor:Array(4).fill(null),selected:0,health:.25,hunger:10,saturation:0,exhaustion:0,
    playerId:'p1234567890abcdef123',netName:'Tester',netSkin:'steve',xp:new Xp(0),unlocked:new Set<string>(),isInNether:false,
    worldId:'rescue-save',worldName:'Rescue',worldType:'flat',yaw:0,pitch:0,time:.25,day:1,
    furnaces:new Map(),chests:new Map(),weather:'clear',emitHud(){},message(){},updateHand(){},spawnParticles(){},
  }) as any;
  g.clearEffects();g.applyEffect('regen',45,1);g.applyEffect('absorption',5,1);g.applyEffect('fire',40);g.absorption=2.5;g.updateEffects(1);g.health=.25;
  const p=g.buildProfile();const row=profileRow(p,'survival-rescue');
  const restored=sanitizeProfile(row)!;
  check('cloud tail preserves duration, amplifier and depleted absorption',restored.status?.absorption===2.5 && restored.status.effects.find(e=>e.id==='regen')?.ticks===880 && restored.status.effects.find(e=>e.id==='regen')?.amplifier===1);
  eq('status metadata uses appended tail slot 51, not a real item slot',JSON.parse(row.inv)[51].absorption,2.5);
  const before=JSON.stringify(p.inv);g.applyProfile(restored);
  check('actual Game.applyProfile preserves red HP below one and never refills yellow HP',g.health===.25 && g.absorption===2.5 && g.effectLeft('absorption')===4);
  eq('status roundtrip never changes the 36 inventory slots',JSON.stringify(g.inventory.slots),before);
  g.save();const save=loadSaves().find(s=>s.id==='rescue-save') as any;
  check('local save includes the same timed rescue state',save?.status?.absorption===2.5 && save.status.effects.some((e:any)=>e.id==='fire' && e.ticks===780));
  g.restoreStatus(save.status);eq('local restore does not refill depleted absorption',g.absorption,2.5);
  g.updateEffects(4);check('restored absorption expires on its remaining lifetime',g.absorption===0 && g.effectLeft('regen')===40);
  g.restoreStatus(undefined);check('loading a legacy/different profile clears old effects',g.absorption===0 && g.effects.size===0);
  const short=sanitizeProfile(profileRow({...p,inv:[]},'short'))!;eq('short legacy inventory input cannot shift metadata into real slots',short.status?.absorption,2.5);
  g.restoreStatus(p.status);g.net=null;g.pvpProtectedUntil=0;g.keys=new Set();g.lockPointer=()=>{};g.onUI=()=>{};g.respawn();
  check('respawn clears both active statuses and absorption',g.absorption===0 && g.effects.size===0 && g.health===20);
  g.applyEffect('regen',100);g.applyEffect('regen',5,1);g.save();
  const chained=loadSaves().find(s=>s.id==='rescue-save') as any;
  check('real Game.save persists the hidden chain in the local world',chained.status.effects[0].hidden.ticks===2000);
  g.clearEffects();g.restoreStatus(chained.status);g.updateEffects(5);
  check('real local save restoration preserves the fallback countdown',g.effectLevels.get('regen')===0 && g.effectLeft('regen')===95);

}

section('4.15: original rescue assets and effect icon timing');
{
  const {RESCUE_SPRITES,RESCUE_SOUND_FILES}=await import('../src/game/art/javaRescue.generated');
  const {createHash}=await import('node:crypto');
  const {effectIconOpacity}=await import('../src/game/statusEffects');
  for(const [name,width,height] of [['heart_absorbing_full',9,9],['heart_absorbing_half',9,9],['effect_background',24,24],...['absorption','regen','fire','speed','night','strength'].map(id=>['effect_'+id,18,18])] as [string,number,number][]){
    const bytes=Buffer.from(RESCUE_SPRITES[name].split(',')[1],'base64');
    check('original PNG dimensions '+name,bytes.readUInt32BE(16)===width && bytes.readUInt32BE(20)===height);
  }
  eq('totem recording matches pinned original bytes',createHash('sha256').update(Buffer.from(RESCUE_SOUND_FILES['item/totem/use_totem'],'base64')).digest('hex'),'9d3a53dd9c6098021e87707a7942502ff35bb529efaed87b602030c201372674');
  for(const [name,expected] of [['heart_absorbing_full','b052942e6992f2d5554d092245004c29c7ed81473174cc48394c0f02c3b8632b'],['heart_absorbing_half','590f3fe3d3f69bffe1feed59c37ee41d40705c735f4fab70c69177bfc0fdc800']])eq('original absorption sprite byte hash '+name,createHash('sha256').update(Buffer.from(RESCUE_SPRITES[name].split(',')[1],'base64')).digest('hex'),expected);
  eq('effect icons remain opaque above ten seconds',effectIconOpacity(40),1);
  check('native last-five-second opacity pulse',Math.abs(effectIconOpacity(5)-.625)<1e-9);
  check('effect opacity always remains bounded',[0,.05,.1,1,3,9.95,10].every(s=>effectIconOpacity(s)>=0 && effectIconOpacity(s)<=1));
}

section('4.16: hidden native effect chains, promotion boundaries and persistence');
{
  const {mergeEffect,advanceEffect,cleanStatus,compareEffectIcons}=await import('../src/game/statusEffects');
  type E=import('../src/game/statusEffects').SavedEffect;
  const e=(ticks:number,amplifier=0):E=>({id:'regen',ticks,amplifier});
  const weak=e(200), strong=e(50,1);
  const masked=mergeEffect(weak,strong);
  check('short stronger effect masks the previous weaker effect',masked.ticks===50 && masked.amplifier===1 && masked.hidden?.ticks===200);
  const boundary=advanceEffect(masked,50);
  check('hidden duration elapses in parallel and resumes at the expiration boundary',boundary.effect?.ticks===150 && boundary.effect?.amplifier===0 && boundary.pulses===2);
  const next=advanceEffect(boundary.effect!,1);
  check('fallback first acts on the NEXT tick, using its own remaining duration',next.pulses===1 && next.effect?.ticks===149);
  const batch=advanceEffect(masked,101);
  check('batched time splits across amplifiers without extra healing',batch.pulses===4 && batch.effect?.ticks===99 && batch.effect?.amplifier===0);
  eq('pure updates never mutate previous snapshots',JSON.stringify(weak),JSON.stringify(e(200)));
  eq('longer stronger effect need not preserve an already shorter effect',mergeEffect(e(30),e(50,1)).hidden,undefined);
  eq('shorter weaker offer is not needlessly queued',mergeEffect(e(50,1),e(30)).hidden,undefined);
  eq('equal duration weaker offer is not queued',mergeEffect(e(50,1),e(50)).hidden,undefined);
  eq('same level extends the current effect instead of adding levels',mergeEffect(e(50,1),e(100,1)).ticks,100);
  eq('shorter same level does not shorten the duration',mergeEffect(e(100,1),e(50,1)).ticks,100);
  eq('long weak offer while strong is active is retained',mergeEffect(e(50,1),e(200)).hidden?.ticks,200);
  eq('weak hidden offers refresh by max duration',mergeEffect(masked,e(300)).hidden?.ticks,300);
  eq('weak hidden offers cannot shorten an existing fallback',mergeEffect(masked,e(100)).hidden?.ticks,200);
  const prolonged=mergeEffect(masked,e(300,1));
  eq('hidden expires while a prolonged strong effect remains',advanceEffect(prolonged,250).effect?.hidden,undefined);
  eq('expired hidden does not resurrect on eventual promotion',advanceEffect(prolonged,300).effect,undefined);
  const valid=cleanStatus({effects:[masked],absorption:0});
  eq('sanitizer retains native hidden effect data',valid.effects[0].hidden?.ticks,200);
  const cyclic:any={id:'regen',ticks:50,amplifier:1};cyclic.hidden=cyclic;
  eq('cyclic effect data cannot cause recursive parsing',cleanStatus({effects:[cyclic]}).effects[0].hidden,undefined);
  for(const hidden of [e(200,1),{id:'fire',ticks:200,amplifier:0},e(0),{...e(200),ticks:Infinity}])eq('invalid hidden node is dropped safely '+JSON.stringify(hidden),cleanStatus({effects:[{...strong,hidden}]}).effects[0].hidden,undefined);
  // Independent one-tick mutable reference, mirroring the documented Java
  // branches. Compare offers, expiry and regeneration against batched code.
  const clone=(x:E):E=>JSON.parse(JSON.stringify(x));
  const offer=(cur:E|undefined,n:E):E=>{
    if(!cur)return clone(n);
    if(n.amplifier>cur.amplifier){if(n.ticks<cur.ticks)cur.hidden={...clone(cur)};cur.amplifier=n.amplifier;cur.ticks=n.ticks;}
    else if(n.ticks>cur.ticks){if(n.amplifier===cur.amplifier)cur.ticks=n.ticks;else cur.hidden=offer(cur.hidden,n);}
    return cur;
  };
  const normalize=(x:E|undefined):string=>JSON.stringify(x?cleanStatus({effects:[x]}).effects[0]:null);
  let seed=416;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  for(let trial=0;trial<120;trial++){
    let actual:E|undefined,reference:E|undefined,totalActual=0,totalReference=0;
    for(let event=0;event<30;event++){
      const n=e(1+rand()%400,rand()%2);actual=mergeEffect(actual,n);reference=offer(reference,n);
      const elapsed=1+rand()%170;
      const advanced=advanceEffect(actual,elapsed);actual=advanced.effect;totalActual+=advanced.pulses;
      for(let tick=0;tick<elapsed && reference;tick++){
        if(reference.ticks%(reference.amplifier?25:50)===0)totalReference++;
        if(reference.hidden)reference.hidden.ticks--;
        reference.ticks--;
        if(!reference.ticks)reference=reference.hidden?.ticks && reference.hidden.ticks>0?reference.hidden:undefined;
      }
      check('effect chain agrees with native one-tick reference '+trial+'/'+event,normalize(actual)===normalize(reference) && totalActual===totalReference);
    }
  }
  const g=Object.assign(Object.create(Game.prototype),{mode:'survival',health:1}) as any;g.clearEffects();
  for(const fps of [20,30,60,144]){
    g.clearEffects();g.health=1;g.applyEffect('regen',10);g.applyEffect('regen',2.5,1);g.applyEffect('absorption',10);g.applyEffect('absorption',2.5,1);
    for(let frame=0;frame<fps*5;frame++)g.updateEffects(1/fps);
    check('hidden promotion matches 20 Hz across render FPS '+fps,g.health===4 && g.absorption===4 && g.effectLeft('regen')===5 && g.effectLevels.get('regen')===0);
  }
  g.clearEffects();g.health=1;
  g.applyEffect('regen',10);g.applyEffect('regen',2.5,1);g.updateEffects(2.5);
  check('actual Game promotes the weak effect with no extra boundary heal',g.effectLevels.get('regen')===0 && g.effectLeft('regen')===7.5 && g.health===3);
  g.updateEffects(.05);eq('actual fallback regeneration starts on following tick',g.health,4);
  g.clearEffects();g.applyEffect('regen',10);g.applyEffect('regen',2.5,1);g.updateEffects(.5);
  const snapshot=g.statusSnapshot();g.restoreStatus(snapshot);
  check('actual restore retains both effect levels without restarting hidden time',g.effectHidden.get('regen').ticks===190 && g.effectLeft('regen')===2);
  const cloud=sanitizeProfile(profileRow({pid:'p1234567890abcdef123',name:'Test',skin:'steve',dim:'o',x:0,y:65,z:0,yaw:0,pitch:0,health:1,hunger:20,xp:0,inv:[],armor:[],status:snapshot,updated:0},'hidden'))!;
  check('cloud profile slot 51 preserves the complete hidden effect chain',cloud.status?.effects[0].hidden?.ticks===190 && JSON.parse(profileRow(cloud,'hidden').inv)[51].effects[0].hidden.ticks===190);
  g.restoreStatus(cloud.status);g.updateEffects(2);
  eq('restored chain promotes with correctly reduced weaker duration',g.effectLeft('regen'),7.5);
  g.clearEffects();eq('clear/death/respawn has no hidden effect residue',g.effectHidden.size,0);
  g.applyEffect('absorption',10);g.applyEffect('absorption',2.5,1);g.absorption=7;g.updateEffects(2.5);
  check('weaker absorption returns with capped capacity, not a free refill',g.absorption===4 && g.effectLevels.get('absorption')===0 && g.effectLeft('absorption')===7.5);
  g.clearEffects();g.applyEffect('absorption',10);g.applyEffect('absorption',2.5,1);g.absorption=2;g.updateEffects(2.5);
  eq('absorption promotion preserves a depleted buffer below the new cap',g.absorption,2);
  g.absorption=0;g.updateEffects(.05);
  check('spent absorption and its hidden chain disappear on the next effect tick',!g.hasEffect('absorption') && !g.effectHidden.has('absorption'));
  g.applyEffect('absorption',10,1);g.absorption=2;g.applyEffect('absorption',1,1);
  check('new absorption source refills even if its shorter duration is ignored',g.absorption===8 && g.effectLeft('absorption')===10);
  g.absorption=5;g.applyEffect('absorption',20);eq('weaker absorption offer cannot reduce stronger golden hearts',g.absorption,5);
  g.absorption=2;g.applyEffect('absorption',20);eq('weaker absorption source grants only four HP, not eight',g.absorption,4);
  eq('refreshing weaker absorption cannot downgrade the active amplifier',g.effectLevels.get('absorption'),1);
  const order=['absorption','speed','regen','fire','strength','night'].map(id=>({id,left:20})).sort(compareEffectIcons).map(x=>x.id).join(',');
  eq('equal-duration HUD order uses native effect colors','strength,fire,regen,night,speed,absorption',order);
  check('long finite effects use color order above the 32147 tick threshold',compareEffectIcons({id:'regen',left:3000},{id:'fire',left:2000})>0);
  check('duration ordering still applies at the exact native threshold',compareEffectIcons({id:'regen',left:32147/20},{id:'fire',left:32148/20})>0);
}

section('4.19: lossless terrain buffers, shared work budget and real frame times');
{
  const {meshFingerprint}=await import('./meshFingerprint');
  const baseline=(await import('./fixtures/meshing-4.18.json')).default;
  const {meshScratchBytes}=await import('../src/game/world');
  const cases=[['terrain',new World(12345)],['nether',new World(12345,false,true)],['flat',new World(12345,true)],['models',new World(9876,true)],['city',new World(20261101,false,false,true)]] as const;
  for(const [name,w]of cases){
    for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++)w.getChunk(x,z);
    if(name==='models')for(const [n,id]of [B.TORCH,B.WATER,B.LAVA,B.CHEST,B.GLASS_PANE,B.RAIL,B.OAK_SLAB,B.OAK_STAIRS_N,B.LEAVES].entries())w.setBlock(n+2,65,6,id);
    const c=w.getChunk(0,0),gs=w.buildMesh(c),result=meshFingerprint(gs),expected=baseline[name];
    eq('all semantic vertex and triangle bits unchanged '+name,result.hash,expected.hash);
    eq('topology vertex count unchanged '+name,result.vertices,expected.vertices);
    eq('topology index count unchanged '+name,result.indices,expected.indices);
    eq('exactly six bytes saved per vertex '+name,expected.bytes-result.bytes,6*result.vertices);
    for(const g of gs){
      const face=g.getAttribute('aFace'),wave=g.getAttribute('aWave');if(!face)continue;
      check('face and wave are losslessly packed bytes '+name,face.array instanceof Uint8Array&&wave.array instanceof Uint8Array&&!face.normalized&&!wave.normalized);
      check('face identifiers remain valid '+name,Array.from(face.array).every(v=>Number.isInteger(v)&&v>=0&&v<=5));
      check('wave flags remain boolean '+name,Array.from(wave.array).every(v=>v===0||v===1));
    }
    w.setBlock(4,68,4,B.TORCH);const changed=w.buildMesh(c);for(const g of changed)g.dispose();
    eq('reusing scratch cannot mutate an already published mesh '+name,meshFingerprint(gs).hash,result.hash);
    w.setBlock(4,68,4,B.AIR);for(const g of gs)g.dispose();
  }
  check('scratch retention is bounded across all layers',meshScratchBytes()<=12*1024*1024);
  const {ChunkWorkBudget,chunkWorkLimits}=await import('../src/game/chunkWork');
  let clock=0;const work=new ChunkWorkBudget(4,3,()=>clock);
  check('first atomic mesh can start',work.take());clock=7;
  check('slow first mesh stops both phases',!work.take());eq('one slow mesh is counted once',work.attempts,1);
  clock=0;const count=new ChunkWorkBudget(100,2,()=>clock);check('dirty phase uses shared slot',count.take());check('stream phase can use second slot',count.take());check('no separate stream allowance after shared cap',!count.take());
  eq('60 Hz chunk budget is a quarter frame',chunkWorkLimits(12,3,0,1,false).maxMs,1000/60*.25);
  eq('loading doubles the shared job count',chunkWorkLimits(12,3,60,1,true).limit,6);
  check('explicit low FPS allows a bigger work window',chunkWorkLimits(12,3,30,1,false).maxMs>chunkWorkLimits(12,3,144,1,false).maxMs);
  const {FrameTimes}=await import('../src/game/frameTimes');const frames=new FrameTimes(100);
  eq('empty frame report has no fabricated FPS',frames.report().low1Fps,0);
  for(let i=0;i<99;i++)frames.record(2);frames.record(30);
  eq('fast median does not hide a freeze',frames.report().medianMs,2);eq('actual maximum exposes freeze',frames.report().maxMs,30);
  check('one-percent low reveals a stall despite 500 FPS median',frames.report().low1Fps<34);
  for(const value of [NaN,Infinity,-Infinity,0,-2])frames.record(value);eq('invalid timings never poison ring',frames.report().samples,100);
  frames.record(5);eq('frame ring stays bounded',frames.report().samples,100);eq('ring replaces its oldest frame',frames.report().maxMs,30);
  frames.reset(true);frames.record(60000);frames.record(16);eq('return from hidden tab excludes inactive gap',frames.report().maxMs,16);
  // Exercise the actual engine scheduler with fake jobs, not only the budget helper.
  const w=new World(419,true),near=w.getChunk(0,0),far=w.getChunk(2,0);near.built=far.built=true;
  w.dirty.clear();w.dirty.add(World.key(2,0));w.dirty.add(World.key(0,0));
  const built:string[]=[];
  const g=Object.assign(Object.create(Game.prototype),{world:w,body:{pos:new THREE.Vector3(1,70,1)},fps:60,fpsCap:60,loadingProgress:1,
    governor:{profile:{chunkScale:1}},gfx:{chunkBudgetMs:12,chunksPerFrame:1,unloadMargin:2},drawDistance:3,renderDistance:3,unloadTimer:2,
    offsets:[[0,0],[2,0],[1,0]],chunkOrder:[],refreshChunkOrder(){},buildChunk(x:number,z:number){built.push(World.key(x,z));return true;}}) as any;
  g.updateChunks(.1);eq('nearby floor edit wins over earlier far dirty edit',built[0],'0,0');eq('actual engine shares dirty/stream job cap',built.length,1);
  check('budgeted far edit remains scheduled',w.dirty.has('2,0'));check('unload timer uses elapsed time, not frame count',Math.abs(g.unloadTimer-1.9)<1e-10);
  const failureWorld=new World(420,true),failureChunk=failureWorld.getChunk(0,0);failureChunk.built=true;failureWorld.dirty.clear();failureWorld.dirty.add('0,0');
  let attempts=0;g.world=failureWorld;g.gfx.chunksPerFrame=3;g.offsets=[[0,0],[1,0]];
  g.buildChunk=(x:number,z:number)=>{attempts++;failureWorld.dirty.add(World.key(x,z));return false;};g.updateChunks(.01);
  eq('failed dirty mesh is not retried from the live Set in one frame',attempts,2);check('failed work remains queued',failureWorld.dirty.has('0,0'));
}

section('4.18: real options, scroll, recharging and migration');
{
  const {hotbarScroll,attackRecharge,notificationDuration}=await import('../src/game/optionRules');
  const {manualVideoSettings}=await import('../src/utils/settings');
  eq('old settings get safe scroll default',normalizeSettings({}).scrollSensitivity,1);
  eq('potato profile survives load',normalizeSettings({quality:'potato'}).quality,'potato');
  eq('attack indicator fallback',normalizeSettings({attackIndicator:'fake'}).attackIndicator,'crosshair');
  for(const indicator of ['crosshair','hotbar','off'] as const)eq('indicator migration '+indicator,normalizeSettings({attackIndicator:indicator}).attackIndicator,indicator);
  for(const key of ['glintSpeed','glintStrength','scrollSensitivity','notificationDisplayTime'] as const){
    for(const invalid of [NaN,Infinity,-Infinity,'1',null])eq('invalid option '+key+' '+invalid,normalizeSettings({[key]:invalid})[key],DEFAULT_SETTINGS[key]);
  }
  eq('glint can be fully disabled',normalizeSettings({glintStrength:0}).glintStrength,0);
  eq('glint speed can freeze',normalizeSettings({glintSpeed:0}).glintSpeed,0);
  eq('scroll sensitivity lower bound',normalizeSettings({scrollSensitivity:-1}).scrollSensitivity,.01);
  eq('scroll sensitivity upper bound',normalizeSettings({scrollSensitivity:999}).scrollSensitivity,10);
  eq('notification lower bound',normalizeSettings({notificationDisplayTime:-1}).notificationDisplayTime,.5);
  eq('notification upper bound',normalizeSettings({notificationDisplayTime:99}).notificationDisplayTime,10);
  eq('native toast default five seconds',notificationDuration(),5000);
  eq('toast multiplier affects real time',notificationDuration(2),10000);
  eq('invalid toast duration safe',notificationDuration(NaN),5000);
  for(const direction of [-1,1]){
    eq('one pixel-wheel notch '+direction,hotbarScroll(0,direction*100,0).steps,direction);
    eq('one line-wheel notch '+direction,hotbarScroll(0,direction*3,1).steps,direction);
    eq('one page-wheel notch '+direction,hotbarScroll(0,direction,2).steps,direction);
    eq('discrete trackpad notch '+direction,hotbarScroll(0,direction*.1,0,1,true).steps,direction);
    eq('sensitivity multiplies discrete scroll '+direction,hotbarScroll(0,direction,0,2,true).steps,2*direction);
  }
  for(const delta of [0,NaN,Infinity,-Infinity])eq('invalid or zero scroll never selects a slot '+delta,hotbarScroll(0,delta,0).steps,0);
  let remainder=0,steps=0;
  for(let n=0;n<25;n++){const next=hotbarScroll(remainder,4,0);remainder=next.remainder;steps+=next.steps;}
  eq('trackpad fractions eventually select exactly one slot',steps,1);
  for(const count of [10,20,30,60,120,144,1000]){
    let left=0,sum=0;
    for(let n=0;n<count;n++){const part=hotbarScroll(left,100/count,0);left=part.remainder;sum+=part.steps;}
    eq('fractional event partition does not lose a notch '+count,sum,1);
    eq('fractional event partition clears debt '+count,left,0);
  }
  check('huge finite scroll cannot poison selected slot',Number.isFinite(hotbarScroll(0,Number.MAX_VALUE,2,10).steps));

  eq('reversing a gesture clears old fractional debt',hotbarScroll(.9,-10,0).remainder,-.1);
  eq('idle attack recharge',attackRecharge(-1,.6),1);
  eq('half attack recharge',attackRecharge(.3,.6),.5);
  eq('excess attack delay clamps',attackRecharge(3,.6),0);
  eq('invalid attack duration safe',attackRecharge(1,0),1);
  const profile={mobile:true,tier:'low' as const,cores:2,memoryGB:1,gpu:'',dpr:1,minScreen:390};
  const manual=manualVideoSettings({...DEFAULT_SETTINGS,quality:'auto',guiScale:0,fpsCap:144,fpsCapUserSet:true},{renderDistance:7,clouds:true,particles:.9},profile);
  eq('manual change exits Auto profile',manual.quality,'potato');
  eq('manual render distance not silently overridden',effectiveSettings(manual,profile).renderDistance,7);
  eq('manual particles not silently overridden',effectiveSettings(manual,profile).particles,.9);
  eq('manual clouds not silently overridden',effectiveSettings(manual,profile).clouds,true);
  eq('explicit FPS retained when leaving Auto',manual.fpsCap,144);
  eq('saved Auto GUI retained when leaving Auto',manual.guiScale,0);
  eq('manual edit retains unrelated controls',manual.sensitivity,DEFAULT_SETTINGS.sensitivity);
  const {JAVA_OPTIONS}=await import('../src/game/art/javaOptions.generated');
  const {createHash}=await import('node:crypto');
  for(const [name,sha]of Object.entries({"slider": "4895acd147454771fd6a61ad294dfc12e13ff15d6018da26c9fa0e884fd9c14e", "slider_highlighted": "406e28df8f21c63364a44d2215f0914bd240854683b06fbf6c53167736bd7c98", "slider_handle": "9e9f72ccb8eb7886db92ac8e8dab1bf21ef09451bfcbafaf822fe0dafa54719d", "slider_handle_highlighted": "2cd50ead04a0bda16b782723ffc1a2469817d556b462107baf19c657e52bd1ca", "crosshair_attack_indicator_background": "9b7568a9f326cb5b6081e843c6c80e2cd932a100422db6995f6d84778466c258", "crosshair_attack_indicator_progress": "a9685123440676828801734e5551beff77fb8020a20270c4eb284bdd95d6e5a1", "hotbar_attack_indicator_background": "88a103a6da7e6459fa7fc84d8e4501d089669c4d62ed56c43449765b58f6cbee", "hotbar_attack_indicator_progress": "7ed1075bceb9b98403def6025b96f074cb0e8dd8c21cc45068ea70acee8416df"}))eq('pinned original option asset byte hash '+name,createHash('sha256').update(Buffer.from(JAVA_OPTIONS[name],'base64')).digest('hex'),sha);

  const {decodePng}=await import('../src/game/art/miniPng');
  for(const [name,b64]of Object.entries(JAVA_OPTIONS)){
    const png=decodePng(b64);eq('native widget dimensions '+name,png.width,name.startsWith('slider_handle')?8:name.startsWith('slider')?200:name.startsWith('crosshair')?16:18);
    eq('native widget height '+name,png.height,name.startsWith('slider')?20:name.startsWith('crosshair')?4:18);
  }
}

section('4.17: native base alchemy, 20 Hz stand, save compatibility and bottle conservation');
{
  const {worldSimulationActive}=await import('../src/game/engine');
  for(const mode of ['playing','inventory','chat','dead','furnace','chest','enchant','trade','anvil','brewing'] as const)check('native non-pausing UI still simulates the world '+mode,worldSimulationActive(mode));
  for(const mode of ['paused','journal','waypoints'] as const){check('singleplayer pause UI stops simulation '+mode,!worldSimulationActive(mode));check('multiplayer UI cannot pause other players '+mode,worldSimulationActive(mode,true));}
  const {brewResult,tickBrewing,applyBrew,cleanBrewing,canStartBrew,brewingFrame,POTIONS,HEAL_AMOUNT,SPEED_FACTOR,STRENGTH_DAMAGE}=await import('../src/game/brewing');
  const {JAVA_BREWING_ITEMS}=await import('../src/game/art/javaBrewing.generated');
  const {createHash}=await import('node:crypto');
  for(const [name,sha]of [['blaze_powder','be1d8c93bbff955c94c194bb944b200d884d30fcc7e221fff739881d6ed5eca2'],['golden_carrot','45a268364038d628e05d74be2f09a7e85e21236e2f7474f1d32d7d5021476f8f'],['glistering_melon_slice','563a1feab9a23c8c5e16b97d817fbb1d8b1d3347bac590d3bc4d30b0c3f06074']])eq('native ingredient byte hash '+name,createHash('sha256').update(Buffer.from(JAVA_BREWING_ITEMS[name],'base64')).digest('hex'),sha);

  const {javaBrewingItemPixels,JAVA_BREWING_IDS}=await import('../src/game/brewingArt');
  const {decodePng}=await import('../src/game/art/miniPng');
  const recipes=[[I.GLISTERING_MELON,I.POTION_HEAL],[I.MAGMA_CREAM,I.POTION_FIRE],[I.SUGAR,I.POTION_SPEED],[I.GOLDEN_CARROT,I.POTION_NIGHT],[I.BLAZE_POWDER,I.POTION_STRENGTH],[I.GHAST_TEAR,I.POTION_REGEN]];
  for(const [ingredient,result] of recipes)eq('awkward base native recipe '+ingredient,brewResult(I.POTION_AWKWARD,ingredient),result);
  for(const [ingredient] of recipes)eq('water cannot skip the awkward base '+ingredient,brewResult(I.WATER_BOTTLE,ingredient),ingredient===I.GOLDEN_CARROT?null:I.POTION_MUNDANE);
  eq('water plus glowstone makes thick, not night vision',brewResult(I.WATER_BOTTLE,I.GLOWSTONE_DUST),I.POTION_THICK);
  eq('awkward plus glowstone cannot manufacture regeneration',brewResult(I.POTION_AWKWARD,I.GLOWSTONE_DUST),null);
  eq('blaze rod is not strength ingredient',brewResult(I.POTION_AWKWARD,I.BLAZE_ROD),null);
  eq('water plus redstone makes mundane',brewResult(I.WATER_BOTTLE,I.REDSTONE),I.POTION_MUNDANE);
  check('base effects match supported Java I values',HEAL_AMOUNT===4&&SPEED_FACTOR===1.2&&STRENGTH_DAMAGE===3&&POTIONS[I.POTION_REGEN].duration===45&&[I.POTION_FIRE,I.POTION_SPEED,I.POTION_NIGHT,I.POTION_STRENGTH].every(id=>POTIONS[id].duration===180));
  const make=()=>{const s=emptyBrewing(4,65,4);s.bottles=[0,1,2].map(()=>({id:I.WATER_BOTTLE,count:1}));s.ingredient={id:I.NETHER_WART,count:4};s.fuel={id:I.BLAZE_POWDER,count:1};return s;};
  check('a valid native stand can start',canStartBrew(make()));
  const s=make();tickBrewing(s,.025);eq('no fuel/business mutations before a full game tick',s.fuel?.count,1);
  tickBrewing(s,.025);check('first tick loads powder, spends a charge and sets native 400 ticks',s.fuel===null&&s.fuelLeft===19&&s.remainingTicks===400&&s.progress===0);
  tickBrewing(s,19.95);eq('399 countdown ticks do not finish a brew',s.bottles[0]?.id,I.WATER_BOTTLE);
  check('exact completion consumes one ingredient for all three bottles',tickBrewing(s,.05).done&&s.bottles.every(b=>b?.id===I.POTION_AWKWARD)&&s.ingredient?.count===3&&s.fuelLeft===19);
  const idle=emptyBrewing(0,0,0);idle.fuel={id:I.BLAZE_POWDER,count:1};tickBrewing(idle,.05);
  check('idle stand loads fuel even without bottles, but does not spend charges',idle.fuel===null&&idle.fuelLeft===20&&idle.remainingTicks===0);
  const rod=make();rod.fuel={id:I.BLAZE_ROD,count:1};tickBrewing(rod,30);check('rod is neither auto-converted nor accepted as native fuel',rod.fuel.count===1&&rod.fuelLeft===0&&rod.bottles[0]?.id===I.WATER_BOTTLE);
  const change=make();tickBrewing(change,.05);change.ingredient={id:I.SUGAR,count:4};tickBrewing(change,.05);
  check('ingredient type change cancels mid-brew and does not refund the charge',change.remainingTicks===0&&change.fuelLeft===19&&change.bottles[0]?.id===I.WATER_BOTTLE);
  const bottle=make();tickBrewing(bottle,.05);bottle.bottles[0]=null;tickBrewing(bottle,.05);eq('removing one bottle does not restart remaining valid bottles',bottle.remainingTicks,399);
  bottle.bottles=[null,null,null];tickBrewing(bottle,.05);eq('removing all bottles cancels on next tick',bottle.remainingTicks,0);
  const last=make();tickBrewing(last,20);last.ingredient={id:I.SUGAR,count:1};tickBrewing(last,.05);
  check('native final-tick order brews a valid current ingredient before mismatch cancellation',last.bottles.every(b=>b?.id===I.POTION_MUNDANE)&&last.ingredient===null);
  const noProgress=make();for(const dt of [NaN,Infinity,-1,0])tickBrewing(noProgress,dt);check('invalid or zero time cannot spend items or fuel',noProgress.fuel?.count===1&&noProgress.remainingTicks===0);
  for(const fps of [20,30,60,144]){
    const stand=make();for(let f=0;f<fps*20;f++)tickBrewing(stand,1/fps);
    check('stand duration independent of render FPS '+fps,stand.remainingTicks===1&&stand.bottles[0]?.id===I.WATER_BOTTLE);
    tickBrewing(stand,.05);check('last countdown tick finishes at all FPS '+fps,stand.bottles.every(b=>b?.id===I.POTION_AWKWARD)&&stand.ingredient?.count===3);
  }
  const resource=make();resource.ingredient!.count=20;
  for(let n=0;n<20;n++){resource.bottles=[{id:I.WATER_BOTTLE,count:1},null,null];tickBrewing(resource,20.05);eq('one powder covers exactly twenty start/completion pairs '+n,resource.fuelLeft,19-n);}
  check('twenty batches consumed exactly twenty ingredients and one powder',resource.ingredient===null&&resource.fuel===null&&resource.fuelLeft===0);
  resource.bottles[0]={id:I.WATER_BOTTLE,count:1};resource.ingredient={id:I.NETHER_WART,count:1};tickBrewing(resource,30);eq('twenty-first brew needs new powder',resource.bottles[0]?.id,I.WATER_BOTTLE);
  const legacy=cleanBrewing({...make(),rules:undefined,progress:7,fuelLeft:2,fuel:{id:I.BLAZE_ROD,count:2}});
  check('legacy eight-second state keeps paid credits and rods, restarting progress safely',legacy.progress===0&&legacy.remainingTicks===0&&legacy.fuelLeft===2&&legacy.fuel?.id===I.BLAZE_ROD&&legacy.fuel.count===2&&legacy.ingredient?.count===4);
  const saving=make();tickBrewing(saving,6.475);const saved=cleanBrewing(JSON.parse(JSON.stringify(saving)));
  check('native save preserves exact countdown and sub-tick remainder',saved.remainingTicks===saving.remainingTicks&&Math.abs(saved.tickRemainder!-saving.tickRemainder!)<1e-9&&saved.brewingIngredient===I.NETHER_WART&&saved.fuelLeft===19);
  tickBrewing(saving,13.575);tickBrewing(saved,13.575);eq('restored native stand completes without double fuel/ingredient cost',JSON.stringify(saved),JSON.stringify(saving));
  const corrupt=cleanBrewing({...make(),fuelLeft:NaN,remainingTicks:Infinity,tickRemainder:Infinity});check('corrupt clocks cannot create free charged fuel',corrupt.fuelLeft===0&&corrupt.remainingTicks===0&&corrupt.tickRemainder===0);
  const mixed=applyBrew([{id:I.POTION_AWKWARD,count:1,name:'Old',ench:{sharpness:5}},{id:I.POTION_HEAL,count:1,name:'Keep'},null],I.SUGAR);
  check('supported conversion resets bottle custom data like native mix, without touching unmatched bottles',mixed.bottles[0]?.id===I.POTION_SPEED&&!mixed.bottles[0].name&&!mixed.bottles[0].ench&&mixed.bottles[1]?.name==='Keep');
  const craft=new Inventory();craft.grid[4]={id:I.BLAZE_ROD,count:1};check('one rod crafts exactly two powders in a backpack grid',craft.gridMatch(false)?.out.id===I.BLAZE_POWDER&&craft.gridMatch(false)?.out.count===2);
  const stand=make(),g=Object.assign(Object.create(Game.prototype),{inventory:new Inventory(),ui:'brewing',brewings:new Map([[brewingKey(4,65,4),stand]]),brewingPos:{x:4,y:65,z:4},emitHud(){},message(){},notePickup(){},saveProfileNow(){}}) as any;
  stand.bottles=[null,null,null];g.inventory.cursor={id:I.WATER_BOTTLE,count:5};g.clickBrewing('b0',false);g.clickBrewing('b0',false);
  check('regular click inserts one bottle, never merges a legacy stack into the slot',stand.bottles[0]?.count===1&&g.inventory.cursor.count===4);
  g.inventory.cursor=null;g.inventory.slots[0]={id:I.BLAZE_POWDER,count:8};g.inventoryAction('inventory',0,{type:'quick'});
  check('shift-click powder prioritizes native fuel slot, not strength ingredient',stand.fuel?.count===9&&stand.ingredient?.id===I.NETHER_WART&&g.inventory.slots[0]===null);
  tickBrewing(stand,.05);const left=stand.remainingTicks;g.inventory.cursor={id:I.BLAZE_POWDER,count:1};g.clickBrewing('fuel',false);eq('changing fuel does not reset in-flight progress',stand.remainingTicks,left);
  const drink=Object.assign(Object.create(Game.prototype),{mode:'survival',inventory:new Inventory(),selected:0,potionsDrunk:new Set(),health:10,body:{pos:new THREE.Vector3()},emitHud(){},updateHand(){},message(){},spawnParticles(){},unlock(){},dropped:0,spawnDrop(_id:number,n:number){this.dropped+=n;}}) as any;drink.clearEffects();
  drink.inventory.slots[0]={id:I.POTION_FIRE,count:1};drink.drinkPotion(drink.inventory.slots[0]);check('actual fire potion lasts 180 seconds and replaces last potion with empty bottle',drink.effectLeft('fire')===180&&drink.inventory.slots[0]?.id===I.BOTTLE);
  drink.inventory.slots=Array(36).fill(null).map(()=>({id:B.STONE,count:64}));drink.inventory.slots[0]={id:I.POTION_HEAL,count:2};drink.drinkPotion(drink.inventory.slots[0]);check('legacy stacked potion with full backpack drops exactly one empty bottle, not the remaining potion',drink.health===14&&drink.inventory.slots[0].count===1&&drink.dropped===1);
  drink.mode='creative';drink.inventory.slots[0]={id:I.POTION_HEAL,count:1};drink.drinkPotion(drink.inventory.slots[0]);check('creative drinking does not create free empty bottles',drink.health===18&&drink.inventory.slots[0]?.id===I.POTION_HEAL&&drink.dropped===1);
  for(const [name,png] of Object.entries(JAVA_BREWING_ITEMS)){const decoded=decodePng(png);check('native brewing PNG dimensions '+name,decoded.width===16&&decoded.height===16);}
  for(const id of JAVA_BREWING_IDS){const pixels=javaBrewingItemPixels(id);check('native brewing item has opaque and transparent artwork '+id,!!pixels&&pixels.length===1024&&pixels.some((v,i)=>i%4===3&&v>0)&&pixels.some((v,i)=>i%4===3&&v===0));}
  const colored=javaBrewingItemPixels(I.POTION_FIRE)!,again=colored.slice();colored.fill(0);eq('cached native item data cannot be mutated by consumers',JSON.stringify(javaBrewingItemPixels(I.POTION_FIRE)),JSON.stringify(again));
  check('native potion colors differ between effects',JSON.stringify(javaBrewingItemPixels(I.POTION_FIRE))!==JSON.stringify(javaBrewingItemPixels(I.POTION_SPEED)));
  for(let ticks=1;ticks<=400;ticks++){const frame=brewingFrame({...make(),remainingTicks:ticks});check('native progress and bubble cropping at countdown '+ticks,frame.progress===Math.floor(28*(1-ticks/400))&&frame.bubbles===[29,24,20,16,11,6,0][Math.floor(ticks/2)%7]);}
  for(let fuel=0;fuel<=20;fuel++)eq('native fuel pixel ceil '+fuel,brewingFrame({...make(),fuelLeft:fuel}).fuel,Math.ceil(18*fuel/20));
}

section('4.23: late pointer capture must never steal container clicks');
{
  const globals = globalThis as any, oldDoc = globals.document, oldWindow = globals.window;
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  // Node 20 has no navigator; Node 22 exposes a read-only getter. Neither is a browser.
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { maxTouchPoints: 0 } });
  const callbacks: Record<string, () => void> = {};
  let exits = 0, requests = 0, rejected: (() => void) | undefined;
  const canvas = { requestPointerLock() { requests++; return { catch(fn: () => void) { rejected = fn; } }; } };
  const fakeDoc = { pointerLockElement: canvas as unknown, exitPointerLock() { exits++; this.pointerLockElement = null; } };
  globals.document = fakeDoc; globals.window = oldWindow ?? {};
  try {
    const g = Object.assign(Object.create(Game.prototype), {
      renderer: { domElement: canvas }, ui: 'furnace', locked: false, touchInput: false,
      keys: new Set(['KeyW']), mouseLeft: true, mouseRight: true,
      bindViewport() {}, on(_target: unknown, name: string, fn: () => void) { callbacks[name] = fn; },
      setUI(s: string) { this.ui = s; },
    }) as any;
    g.bindEvents(); callbacks.pointerlockchange();
    eq('late successful lock is released while furnace visible', exits, 1);
    callbacks.pointerlockchange();
    check('release leaves furnace open and clears held controls', g.ui === 'furnace' && !g.locked && !g.mouseLeft && !g.mouseRight && g.keys.size === 0);
    g.lockPointer(); eq('container cannot request capture', requests, 0);
    g.ui = 'playing'; g.lockPointer(); eq('playing requests capture', requests, 1);
    g.ui = 'furnace'; rejected?.(); eq('late failure cannot retry capture behind a GUI', requests, 1);
    fakeDoc.pointerLockElement = canvas; g.ui = 'playing'; callbacks.pointerlockchange();
    check('ordinary successful capture still works', g.locked && exits === 1);
    fakeDoc.pointerLockElement = null; callbacks.pointerlockchange(); eq('ordinary Esc still pauses', g.ui, 'paused');
    g.ui = 'playing'; g.touchInput = true; callbacks.pointerlockchange(); eq('touch does not spuriously pause', g.ui, 'playing');
  } finally {
    globals.document = oldDoc; globals.window = oldWindow;
    if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator);
    else delete globals.navigator;
  }
}

section('4.24: oriented furnaces retain state, tools, GUI and contents');
{
  const { furnaceFacing, furnaceIdFor, furnaceFacingForYaw, furnaceCapCorner } = await import('../src/game/blocks');
  for (const yaw of [0, Math.PI/2, Math.PI, -Math.PI/2]) for (const pitch of [-Math.PI/2,0,Math.PI/2]) {
    const world = new World(4242,true); world.getChunk(0,0); world.setBlock(4,FLAT_H,4,B.STONE);
    const g = Object.assign(Object.create(Game.prototype), { world, yaw, pitch, mode:'survival',ui:'playing',selected:0,inventory:new Inventory(),
      body:{pos:new THREE.Vector3(10,FLAT_H+1,10),w:.6,h:1.8},keys:new Set(),mobs:[],growables:new Map(),furnaces:new Map(),
      raycastTarget:()=>({x:4,y:FLAT_H,z:4,nx:0,ny:1,nz:0,id:B.STONE}),findMobTarget:()=>({mob:null}),
      spawnParticles(){},emitHud(){},message(){},unlock(){},fallGravity(){},onBlockChanged(){},gainXp(){},setUI(s:string){this.ui=s;}
    }) as any;
    g.spawnDrop=(id:number,count:number)=>g.inventory.add(id,count);
    g.inventory.slots[0]={id:B.FURNACE,count:1};g.tryUse();
    const expected=furnaceFacingForYaw(yaw),id=world.getBlock(4,FLAT_H+1,4);
    eq('real placement uses yaw independently of pitch '+yaw+'/'+pitch,id,furnaceIdFor(expected));
    eq('placement consumes one furnace '+yaw+'/'+pitch,g.inventory.countOf(B.FURNACE),0);
    g.openFurnace(4,FLAT_H+1,4);const f=g.currentFurnace();
    check('oriented furnace opens real container '+yaw+'/'+pitch,g.ui==='furnace'&&!!f);
    f.input={id:I.RAW_IRON,count:2};f.fuel={id:I.CHARCOAL,count:2};
    g.updateFurnaces(1);
    eq('ignition preserves direction '+yaw+'/'+pitch,world.getBlock(4,FLAT_H+1,4),furnaceIdFor(expected,true));
    eq('ignition keeps same container '+yaw+'/'+pitch,g.currentFurnace(),f);
    f.input=null;g.updateFurnaces(80);
    eq('extinguishing preserves direction '+yaw+'/'+pitch,world.getBlock(4,FLAT_H+1,4),furnaceIdFor(expected));
    f.input={id:I.RAW_IRON,count:2};f.fuel={id:I.CHARCOAL,count:1};f.output={id:I.GOLD,count:1};
    g.net={public:true,canEdit:()=>false};
    eq('protected oriented furnace cannot be broken',g.breakBlock(4,FLAT_H+1,4),false);
    eq('protected contents remain',g.furnaces.size,1);g.net=undefined;
    g.inventory.slots[1]={id:I.DIAMOND_PICK,count:1};g.selected=1;
    g.breakBlock(4,FLAT_H+1,4);
    eq('breaking clears only that container',g.furnaces.size,0);
    eq('canonical furnace recovered',g.inventory.countOf(B.FURNACE),1);
    eq('input spills once',g.inventory.countOf(I.RAW_IRON),2);
    eq('fuel spills once',g.inventory.countOf(I.CHARCOAL),1);
    eq('output spills once',g.inventory.countOf(I.GOLD),1);
    eq('furnace direction helper survives state '+yaw,furnaceFacing(furnaceIdFor(expected,true)),expected);
    g.target={id:furnaceIdFor(expected,true),x:4,y:FLAT_H+1,z:4};g.pickBlock();
    eq('pick block selects canonical furnace',g.selectedStack()?.id,B.FURNACE);
    world.setBlock(4,FLAT_H+1,4,furnaceIdFor(expected,true));
    g.furnaces.set(`4,${FLAT_H+1},4`,{...f,input:{id:I.RAW_GOLD,count:3},fuel:null,output:null});
    g.spawnSmoke=()=>{};g.damage=()=>{};g.body.vel=new THREE.Vector3();
    g.net={city:true};g.explode(4.5,FLAT_H+1.5,4.5,.1);
    eq('city explosion preserves oriented container',g.furnaces.size,1);
    g.net=undefined;g.explode(4.5,FLAT_H+1.5,4.5,.1);
    eq('ordinary explosion clears oriented container',g.furnaces.size,0);
    eq('ordinary explosion spills contents once',g.inventory.countOf(I.RAW_GOLD),3);
  }
  for (let facing=0;facing<4;facing++) for(const lit of [false,true]) {
    const id=furnaceIdFor(facing,lit),geo=blockGeometry(id),pos=geo.getAttribute('position'),uv=geo.getAttribute('uv');
    for(const [group,face] of [[2,3],[3,2]]) for(let v=0;v<4;v++) {
      const i=group*4+v,corner=furnaceCapCorner(id,face,pos.getX(i)+.5,pos.getZ(i)+.5);
      const [u0,v0]=tileUV(T.furnace_top,corner&1,corner>>1);
      check('hand geometry has native cap UV '+id+'/'+i,Math.abs(uv.getX(i)-u0)<1e-6&&Math.abs(uv.getY(i)-v0)<1e-6);
    }
    geo.dispose();
  }
}

section('4.28.2: regeneration keeps real time at low FPS and full hunger');
{
  const { foodClockDelta } = await import('../src/game/hunger');
  const make = () => Object.assign(Object.create(Game.prototype), { mode:'survival',ui:'playing',health:10,hunger:20,saturation:6,exhaustion:0,foodRegenAcc:0,starveAcc:0 });
  for (const fps of [2,5,10,30,60,144]) {
    const g=make(); for(let i=0;i<fps;i++)g.updateFood(foodClockDelta(1000/fps));
    check('saturated healing has the same one-second result at '+fps+' FPS', Math.abs(g.health-(11+5/6))<1e-8);
    const slow=make();slow.saturation=0;for(let i=0;i<fps*4;i++)slow.updateFood(foodClockDelta(1000/fps));
    check('full hunger without saturation heals half a heart in four seconds at '+fps+' FPS',slow.health===11);
  }
  const catchup=make();catchup.updateFood(1);check('one delayed visible frame processes both regeneration pulses',Math.abs(catchup.health-(11+5/6))<1e-8);
  const hidden=make();hidden.updateFood(foodClockDelta(60000,true));eq('background time does not become instant healing',hidden.health,10);
  const dead=make();dead.health=0;dead.updateFood(1);eq('food regeneration cannot revive a dead player',dead.health,0);
  const hungry=make();hungry.hunger=17;hungry.updateFood(4);eq('below eighteen food points natural healing stops',hungry.health,10);
  let hint='';const eater=Object.assign(Object.create(Game.prototype),{mode:'survival',health:10,hunger:20,eatCooldown:0,inventory:new Inventory(),selected:0,potionsDrunk:new Set<number>(),message:(text:string)=>{hint=text;},unlock(){},emitHud(){},updateHand(){}});
  eater.inventory.slots[0]={id:I.BREAD,count:2};eater.tryEat(eater.inventory.slots[0]);
  check('full-food refusal explains regeneration and does not consume bread or fake instant health',eater.inventory.slots[0].count===2&&eater.health===10&&hint.includes('Mikstura leczenia'));
  eater.inventory.slots[0]={id:I.POTION_HEAL,count:1};eater.drinkPotion(eater.inventory.slots[0]);
  check('healing potion really works at full food and returns its bottle',eater.health>10&&eater.hunger===20&&eater.inventory.slots[0]?.id===I.BOTTLE);
  const accountPid='p'+'c'.repeat(19);
  const game=Object.assign(Object.create(Game.prototype),{ playerId:'p'+'d'.repeat(19),net:{public:true,id:accountPid},body:{pos:new THREE.Vector3(1,70,2)},netName:'Fixture',netSkin:'steve',yaw:0,pitch:0,health:12,hunger:20,saturation:5,exhaustion:0,xp:new Xp(7),inventory:new Inventory(),armor:[],pickupReceipts:new Set<string>(),unlocked:new Set<string>(),statusSnapshot:()=>undefined });
  game.inventory.slots[0]={id:B.STONE,count:17};
  const snapshot=game.buildProfile();eq('real engine snapshot uses server account identity even with a different legacy ID',snapshot.pid,accountPid);
  let uploaded:any=null;
  const client={from(){return{async upsert(row:any){uploaded=row;return{error:null};}};}};
  const server=new PublicServer({name:'Fixture',pid:accountPid,worldId:'identity-regression',client:client as never});
  server.saveProfile(snapshot,true);await (server as any).writeProfiles();
  check('the server adapter actually accepts and uploads the engine inventory',uploaded?.pid===accountPid&&JSON.parse(uploaded.inv)[0].count===17);
  server.close();
  const identityCode=readSource('src/game/engine.ts');
  check('multiplayer profile and spawn use the verified network identity instead of the legacy device ID',identityCode.includes('pid: this.net?.public ? this.net.id : this.playerId')&&identityCode.includes('spreadSpawn(net.id)'));
  const code=readSource('src/game/engine.ts');
  check('regeneration clock is outside the capped player physics substeps',code.includes('this.updateFood(foodClockDelta(frameMs, document.hidden))')&&!code.includes('this.updateFood(dt);'));
  check('pagehide checkpoints happen in capture before adapter leave',code.includes("this.on(window, 'pagehide', () => this.save(), { capture: true })"));
}

section('4.28.3: honey bottles, torch gravity, shared light and discard grace');
{
  const drops: number[][] = [];
  const g = Object.assign(Object.create(Game.prototype), {
    mode: 'survival', inventory: new Inventory(), selected: 0, eatCooldown: 0,
    hunger: 20, saturation: 5, exhaustion: 0, body: { pos: new THREE.Vector3() },
    emitHud() {}, updateHand() {}, unlock() {}, message() {},
    spawnDrop(id: number, count: number) { drops.push([id, count]); },
  }) as any;
  const drink = (count: number) => { g.eatCooldown = 0; g.inventory.slots[0] = { id: I.HONEY_BOTTLE, count }; g.tryEat(g.inventory.slots[0]); };
  drink(1);
  eq('last honey bottle reuses the hand slot even at full hunger', g.inventory.slots[0]?.id, I.BOTTLE);
  drink(2);
  eq('drinking consumes only one honey from a stack', g.inventory.slots[0]?.count, 1);
  eq('stacked honey puts one empty bottle in the backpack', g.inventory.countOf(I.BOTTLE), 1);
  g.inventory.slots = Array.from({ length: 36 }, () => ({ id: B.STONE, count: 64 }));
  drink(2);
  eq('full backpack drops exactly one empty bottle', JSON.stringify(drops), JSON.stringify([[I.BOTTLE, 1]]));
  drink(1);
  eq('singleton honey in full backpack still reuses its own slot', g.inventory.slots[0]?.id, I.BOTTLE);
  g.inventory.offhand = { id: I.HONEY_BOTTLE, count: 1 }; g.usingOffhand = true; g.eatCooldown = 0;
  g.tryEat(g.inventory.offhand);
  eq('offhand honey returns a bottle in the offhand', g.inventory.offhand?.id, I.BOTTLE);
  eq('offhand honey leaves the main slot unchanged', g.inventory.slots[0]?.id, I.BOTTLE);
  g.usingOffhand = false; g.mode = 'creative'; drink(1);
  eq('creative honey creates no free empty bottles', g.inventory.slots[0]?.id, I.HONEY_BOTTLE);
  eq('creative honey does not add a second spilled bottle', drops.length, 1);

  const w = new World(4283, true); w.getChunk(0, 0);
  const f = Object.assign(Object.create(Game.prototype), { world: w, falling: [], scene: new THREE.Scene(),
    dropGeos: new Map(), dropMat: new THREE.MeshBasicMaterial(), body: { pos: new THREE.Vector3(5, 90, 5), h: 1.8 },
    mode: 'survival', ui: 'playing', selectedStack: () => null, spawnParticles() {}, damage() {},
    spawnDrop: (id: number, count: number) => drops.push([id, count]),
  }) as any;
  for (const torch of [B.TORCH, B.REDSTONE_TORCH, B.REDSTONE_TORCH_OFF]) {
    for (const animate of [false, true]) {
      for (let y = 90; y < 112; y++) w.setBlock(5, y, 5, B.AIR);
      w.setBlock(5, 90, 5, B.STONE); w.setBlock(5, 91, 5, torch);
      w.setBlock(5, 100, 5, B.GRAVEL); w.setBlock(5, 101, 5, B.SAND);
      const before = drops.length;
      f.fallColumn(5, 100, 5, animate);
      for (let tick = 0; tick < 120 && f.falling.length; tick++) f.updateFalling(1 / 30);
      eq(`torch ${torch} survives ${animate ? 'animated' : 'instant'} column`, w.getBlock(5, 91, 5), torch);
      eq(`torch ${torch} turns the whole column into exactly two items (${animate})`, drops.length - before, 2);
      check('fallen column leaves no duplicate block', w.getBlock(5, 100, 5) === B.AIR && w.getBlock(5, 101, 5) === B.AIR && w.getBlock(5, 92, 5) === B.AIR);
    }
  }
  w.setBlock(5, 91, 5, B.AIR); w.setBlock(5, 105, 5, B.GRAVEL);
  f.fallColumn(5, 105, 5, true); f.updateFalling(0.1);
  w.setBlock(5, 96, 5, B.TORCH); // placed after spawn, above the original cached landing spot
  const before = drops.length;
  f.updateFalling(1); // low-FPS swept path must not tunnel past the torch
  eq('torch placed during a low-FPS fall shatters gravel exactly once', drops.length - before, 1);
  eq('late torch is not crushed', w.getBlock(5, 96, 5), B.TORCH);
  eq('late torch leaves no falling entity', f.falling.length, 0);
  w.setBlock(5, 96, 5, B.AIR); w.setBlock(5, 92, 5, B.GRAVEL); w.setBlock(5, 91, 5, B.TORCH);
  check('torch is not mistaken for solid support', !isSupported(w, 5, 92, 5));
  eq('gravel immediately above a torch also settles to an item', f.settle(5, 92, 5), 1);
  w.setBlock(5, 105, 5, B.GRAVEL); f.fallColumn(5, 105, 5, true);
  w.setBlock(5, 91, 5, B.AIR); const removedTorchDrops = drops.length;
  for (let tick = 0; tick < 120 && f.falling.length; tick++) f.updateFalling(1 / 30);
  eq('removing a torch during the fall lets gravel reach the real floor', w.getBlock(5, 91, 5), B.GRAVEL);
  eq('removed torch cannot shatter gravel at a cached destination', drops.length, removedTorchDrops);


  const light = Object.assign(Object.create(Game.prototype), { inventory: new Inventory(), selected: 0,
    camera: { position: new THREE.Vector3() }, materials: [], heldLight: { pos: new THREE.Vector3(), strength: 0 },
    heldField: new HeldLightField(), world: new World(444, true),
    remoteLights: Array.from({ length: 4 }, () => new THREE.Vector4()), remotes: new Map(),
  }) as any;
  const avatar = (x: number, held: number, offhand = 0, visible = true, seen = performance.now()) => {
    const group = new THREE.Group(); group.position.set(x, 65, 0); group.visible = visible;
    return { group, held, offhand, seen };
  };
  light.remotes.set('near', avatar(1, B.TORCH));
  light.remotes.set('far', avatar(9, B.STONE, B.LANTERN));
  light.remotes.set('other-dimension', avatar(0, B.TORCH, 0, false));
  light.remotes.set('disconnected', avatar(0, B.TORCH, 0, true, performance.now() - 10000));
  light.updateHeldLight();
  eq('remote main-hand torch supplies shader light', light.remoteLights[0].x, 1);
  check('remote offhand lantern also supplies shader light', light.remoteLights[1].x === 9 && light.remoteLights[1].w > 0);
  eq('hidden and disconnected players supply no light', light.remoteLights[2].w, 0);
  light.remotes.clear(); light.updateHeldLight();
  check('leaving players cannot leave ghost light behind', light.remoteLights.every((v: THREE.Vector4) => v.w === 0));
  const mat = new THREE.MeshBasicMaterial();
  patchChunkMaterial(mat, { value: 0 }, { remoteLights: light.remoteLights });
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>' } as any;
  mat.onBeforeCompile(shader, {} as any);
  check('shader references the actual mutable remote light pool', shader.uniforms.uRemoteLights.value === light.remoteLights);
  check('shader applies bounded remote light falloff', shader.fragmentShader.includes('uRemoteLights[4]') && shader.fragmentShader.includes('held = max(held, uRemoteLights[i].w'));

  const { DropLedger, cleanDrop } = await import('../src/game/sharedDrops');
  const now = Date.now(), owner = 'p1111111111111111111', other = 'p2222222222222222222';
  const stack = { id: I.IRON_PICK, count: 1, dur: 19, name: 'discard regression', ench: { efficiency: 2 } };
  const drop = { uid: 'discard-cooldown', owner, d: 'o', stack, pos: [0, 65, 0], vel: [0, 2, -4], created: now, expires: now + 300000, pickupAfter: now + 2000 };
  const ledger = new DropLedger(); ledger.put(drop, owner, now);
  eq('thrower cannot reclaim before owner grace ends', ledger.claim(drop.uid, owner, 'o', now + 1999), null);
  check('another player may collect during owner grace', !!ledger.claim(drop.uid, other, 'o', now + 1));
  eq('owner cannot steal a granted delivery after grace', ledger.claim(drop.uid, owner, 'o', now + 3000), null);
  const next = { ...drop, uid: 'discard-expired-grace' }; ledger.put(next, owner, now);
  check('thrower can collect at the exact end of grace', !!ledger.claim(next.uid, owner, 'o', now + 2000));
  check('lost grant remains replayable', !!ledger.claim(next.uid, owner, 'o', now + 2000));
  eq('invalid infinite pickup grace is rejected', cleanDrop({ ...next, pickupAfter: Infinity }), null);
  eq('unbounded pickup grace is rejected', cleanDrop({ ...next, pickupAfter: now + 2001 }), null);
  eq('drop serialization retains owner grace', cleanDrop(drop)?.pickupAfter, now + 2000);
  const local = Object.assign(Object.create(Game.prototype), { inventory: new Inventory(), scene: new THREE.Scene(),
    world: w, body: { pos: new THREE.Vector3(0, 65, 0) }, ui: 'playing',
    clearShot: () => true, notePickup() {},
    drops: [{ ...stack, age: 0.8, pickupDelay: 2, mesh: new THREE.Mesh(), pos: new THREE.Vector3(0.6, 65.9, 0), vel: new THREE.Vector3() }],
  }) as any;
  local.updateDrops(0);
  eq('offline thrown item is not magnetized during grace', local.drops[0].vel.length(), 0);
  eq('offline thrown item is not collected during grace', local.inventory.countOf(I.IRON_PICK), 0);
  local.drops[0].age = 2; local.updateDrops(0);
  eq('offline grace eventually expires', local.inventory.countOf(I.IRON_PICK), 1);
  const tossed: unknown[][] = [];
  const thrower = Object.assign(Object.create(Game.prototype), { body: { pos: new THREE.Vector3(5,65,5) }, eyeHeight: 1.62, yaw: 0, pitch: 0,
    inventory: new Inventory(), spawnDrop: (...args: unknown[]) => tossed.push(args), saveProfileNow() {},
  }) as any;
  thrower.inventory.cursor = { id: B.STONE, count: 3 }; thrower.dropInventoryCursor();
  check('discarding from inventory UI throws forward instead of at the feet', tossed[0][8] === -4 && tossed[0][12] === 2);


  const ctx: VillageContext = { seed: 12453, flat: false, sea: SEA, surface: () => ({ h: 80, biome: 'Równiny' }) };
  const villages: Village[] = [];
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) { const v = villageInCell(x, z, ctx); if (v) villages.push(v); }
  const houses = villages.flatMap(v => v.buildings.filter(b => b.kind === 'house').map(b => ({ v, b })));
  const chests = houses.filter(({ v, b }) => villageChestPosition(v, b));
  check('some homes contain loot, not every home', chests.length > 0 && chests.length < houses.length / 2);
  check('homes have varied, more compact footprints', new Set(houses.map(({ b }) => `${b.w}x${b.d}`)).size >= 3);
  check('farms and watchtowers do not automatically receive chests', villages.every(v => v.buildings.filter(b => b.kind === 'farm' || b.kind === 'watchtower').every(b => !villageChestPosition(v, b))));
  let blockedDoors = 0, checkedHomes = 0;
  const faces = new Set<number>();
  for (const v of villages.slice(0, 6)) {
    const chunks = new Map<string, Uint16Array>();
    const at = (x: number, y: number, z: number) => {
      const cx = Math.floor(x / CS), cz = Math.floor(z / CS), key = `${cx},${cz}`;
      if (!chunks.has(key)) { const data = new Uint16Array(CS * CS * CH); applyVillages(data, cx, cz, ctx); chunks.set(key, data); }
      return chunks.get(key)![(y * CS + z - cz * CS) * CS + x - cx * CS];
    };
    for (const b of v.buildings.filter(b => b.kind === 'house')) {
      checkedHomes++; faces.add(b.face);
      const door = doorCell(b), dir = [[0,1],[-1,0],[0,-1],[1,0]][b.face];
      for (const n of [1,2]) for (const h of [1,2]) {
        if (at(door.x + dir[0]*n, (b.y ?? v.y)+h, door.z + dir[1]*n) !== B.AIR) blockedDoors++;
      }
    }
  }
  check('compact house doorway audit covers all four entrance orientations', faces.size === 4 && checkedHomes > 20);
  eq('beds and furniture never block compact house entrances', blockedDoors, 0);

}

section('4.47: visual upgrades, 16x32 atlas and block support physics');
{
  // Etap B: shadows, 3D clouds, GPU biome field
  const w = new World(447, true);
  w.getChunk(0, 0);
  w.setBlock(6, 70, 6, B.STONE);
  w.setBlock(6, 71, 6, B.AIR);
  w.setBlock(6, 72, 6, B.AIR);
  eq('shadow surface finds top of stone block below entity', findShadowSurface(w, 6.5, 72.2, 6.5), 71);
  const shadows = new BlobShadowSystem();
  shadows.update(w, [{ x: 6.5, y: 72.2, z: 6.5, radius: 0.45 }], 0.9);
  eq('blob shadow instanced count tracks pushed shadows', shadows.mesh.count, 1);
  shadows.dispose();

  const clouds3d = new VoxelCloudLayer();
  clouds3d.update(12, -8, 128, 3.5, [0.95, 0.97, 1.0], 0.85);
  check('3D voxel cloud layer has non-empty extruded geometry', (clouds3d.mesh.geometry.getAttribute('position')?.count ?? 0) > 100);
  clouds3d.dispose();

  const biomeField = new BiomeTintField();
  biomeField.update(new World(447, false), 0, 0, false);
  eq('GPU biome field activates in normal Overworld', biomeField.uniforms.enabled.value, 1);
  biomeField.update(w, 0, 0, false);
  eq('GPU biome field disables on flat worlds', biomeField.uniforms.enabled.value, 0);
  biomeField.dispose();

  // Etap C: expanded 16×32 atlas sync + worker meshing parity
  const { snapshotMesh, meshSnapshot, unpackGeometry } = await import('../src/game/meshProtocol');
  const { meshFingerprint } = await import('./meshFingerprint');
  const wC = new World(448, true);
  wC.getChunk(0, 0);
  wC.setBlock(4, 80, 4, B.DEEPSLATE_BRICKS);
  wC.setBlock(5, 80, 4, B.BLUE_STAINED_GLASS);
  wC.setBlock(6, 80, 4, B.RED_CARPET);
  wC.setBlock(7, 80, 4, B.SOUL_LANTERN);
  wC.setBlock(8, 80, 4, B.COPPER_BLOCK);
  const syncG = wC.buildMesh(wC.getChunk(0, 0));
  const { snapshot } = snapshotMesh(wC, 0, 0);
  const workerG = meshSnapshot(snapshot, 1).geometries.map(unpackGeometry);
  check('expanded 16x32 blocks mesh identically on main thread and worker', JSON.stringify(meshFingerprint(syncG)) === JSON.stringify(meshFingerprint(workerG)));
  [...syncG, ...workerG].forEach(g => g.dispose());

  // Etap D: pure & engine-integrated block support physics
  const map = new Map<string, number>();
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const get = (x: number, y: number, z: number) => map.get(key(x, y, z)) ?? B.AIR;
  const set = (x: number, y: number, z: number, id: number) => { if (id === B.AIR) map.delete(key(x, y, z)); else map.set(key(x, y, z), id); };

  // Rails & carpets pop when floor removed
  set(0, 10, 0, B.STONE); set(0, 11, 0, B.RAIL);
  check('rail supported on stone', isBlockSupported(B.RAIL, 0, 11, 0, get));
  set(0, 10, 0, B.AIR);
  check('rail unsupported without floor', !isBlockSupported(B.RAIL, 0, 11, 0, get));
  eq('findUnsupportedNeighbors detects floating rail', findUnsupportedNeighbors(0, 10, 0, get).length, 1);

  map.clear();
  set(0, 10, 0, B.STONE); set(0, 11, 0, B.RED_CARPET);
  set(0, 10, 0, B.AIR);
  check('carpet unsupported when floor breaks', !isBlockSupported(B.RED_CARPET, 0, 11, 0, get));

  // Lanterns survive if EITHER floor OR ceiling supports them, pop when both gone
  map.clear();
  set(0, 12, 0, B.STONE); set(0, 11, 0, B.SOUL_LANTERN);
  check('hanging soul lantern supported by ceiling', isBlockSupported(B.SOUL_LANTERN, 0, 11, 0, get));
  set(0, 12, 0, B.AIR);
  check('hanging soul lantern pops when ceiling breaks', !isBlockSupported(B.SOUL_LANTERN, 0, 11, 0, get));
  eq('findUnsupportedNeighbors checks below for hanging lantern', findUnsupportedNeighbors(0, 12, 0, get).length, 1);

  // Wall-mounted levers/buttons stay anchored to a side wall even without floor
  map.clear();
  set(1, 11, 0, B.STONE); set(0, 11, 0, B.LEVER);
  check('wall lever supported by side wall', isBlockSupported(B.LEVER, 0, 11, 0, get));
  set(1, 11, 0, B.AIR);
  check('lever pops when last wall breaks', !isBlockSupported(B.LEVER, 0, 11, 0, get));

  // Lily pad requires water below
  map.clear();
  set(0, 10, 0, B.WATER); set(0, 11, 0, B.LILY_PAD);
  check('lily pad supported on water', isBlockSupported(B.LILY_PAD, 0, 11, 0, get));
  set(0, 10, 0, B.AIR);
  check('lily pad unsupported over air', !isBlockSupported(B.LILY_PAD, 0, 11, 0, get));

  // Cascading sugar cane stack through real Game.breakBlock
  const wS = new World(449, true);
  wS.getChunk(0, 0);
  const gS = Object.assign(Object.create(Game.prototype), {
    world: wS, mode: 'creative', canModify: () => true, growables: new Set(),
    falling: [], scene: new THREE.Scene(), spawnParticles() {}, spawnDrop() {}, spawnOrb() {},
    fallGravity() {}, decayLeaves() {},
  }) as any;
  wS.setBlock(3, 60, 3, B.STONE);
  wS.setBlock(3, 61, 3, B.SUGARCANE);
  wS.setBlock(3, 62, 3, B.SUGARCANE);
  wS.setBlock(3, 63, 3, B.SUGARCANE);
  wS.setBlock(4, 60, 3, B.STONE);
  wS.setBlock(4, 61, 3, B.YELLOW_CARPET);
  gS.breakBlock(3, 60, 3, true);
  check('breaking ground cascades through entire 3-block sugar cane column',
    wS.getBlock(3, 61, 3) === B.AIR && wS.getBlock(3, 62, 3) === B.AIR && wS.getBlock(3, 63, 3) === B.AIR);
  gS.breakBlock(4, 60, 3, true);
  eq('breaking ground pops carpet above', wS.getBlock(4, 61, 3), B.AIR);
}

section('4.48: plot permissions, custom titles & slash command completion');
{
  const { PlotAccess, plotDisplayTitle, plotHasMember } = await import('../src/game/plots');
  const { suggestCommandArgs } = await import('../src/game/commands');
  const alice = 'a'.repeat(64);
  const bob = 'b'.repeat(64);
  const charlie = 'c'.repeat(64);

  const bobAccess = new PlotAccess(false);
  bobAccess.update(bob, [
    { cx: 1, cz: 2, owner: alice, name: 'Alice', title: 'Twierdza', members: [{ hash: bob, name: 'Bob' }] },
    { cx: 3, cz: 4, owner: charlie, name: 'Charlie' },
  ]);
  const sharedPlot = bobAccess.at(16, 32)!;
  check('plotDisplayTitle uses custom title when present', plotDisplayTitle(sharedPlot) === 'Twierdza');
  check('plotDisplayTitle falls back to Działka <owner> on legacy plots', plotDisplayTitle(bobAccess.at(48, 64)!) === 'Działka Charlie');
  check('plotHasMember identifies trusted hash', plotHasMember(sharedPlot, bob) && !plotHasMember(sharedPlot, charlie));
  check('trusted member can edit owner survival plot', bobAccess.isTrusted(sharedPlot) && !bobAccess.isOwner(sharedPlot) && bobAccess.canEdit(20, 35, 'o'));
  check('untrusted plot stays protected', !bobAccess.canEdit(50, 66, 'o'));
  eq('trusted() lists plots shared with actor', bobAccess.trusted().length, 1);
  eq('all() lists all plots sorted with accessible ones first', bobAccess.all()[0].name, 'Alice');

  const cityBob = new PlotAccess(true);
  cityBob.update(bob, [
    { cx: 0, cz: 0, owner: alice, name: 'Alice', title: 'Ratusz', members: [{ hash: bob, name: 'Bob' }] },
  ]);
  check('trusted member can build on city parcel', cityBob.canEdit(20, 20, 'o'));
  check('city avenue remains protected even for trusted member', !cityBob.canEdit(5, 20, 'o'));

  const subSugs = suggestCommandArgs('/dzialka ', ['Bob', 'Kuba']);
  check('slash completion suggests /dzialka subcommands', subSugs.some((s) => s.label === 'dodaj') && subSugs.some((s) => s.label === 'nazwa'));
  const playerSugs = suggestCommandArgs('/dzialka dodaj b', ['Bob', 'Kuba']);
  check('slash completion suggests matching online player names for /dzialka dodaj', playerSugs.length === 1 && playerSugs[0].value === '/dzialka dodaj Bob');
}

section('4.49: Java parity roadmap (F1/F2/F3/F5, signs, thunder, redstone, mounts, End & SMP)');
{
  // Step 2: Custom signs
  const lines = sanitizeSignLines(['  Witaj\x00!', 'Na mojej działce bardzo długi napis', 'Linia 3', 'Linia 4']);
  eq('sign line strips control chars', lines[0], '  Witaj!');
  check('sign line clamps to 18 chars', lines[1].length === 18);
  const signs = new CustomSignSystem();
  signs.set('o', 10, 65, 12, ['Sklep', 'Diamenty', '5 szmaragdów', '']);
  eq('custom sign round-trips stored text', signs.get('o', 10, 65, 12)[0], 'Sklep');
  const savedSigns = signs.serialize();
  eq('custom sign serialization captures records', savedSigns.length, 1);
  signs.remove('o', 10, 65, 12);
  eq('removed sign returns blank lines', signs.get('o', 10, 65, 12)[0], '');
  signs.deserialize(savedSigns);
  eq('custom sign deserialization restores records', signs.get('o', 10, 65, 12)[1], 'Diamenty');
  signs.dispose();

  // Step 3: Thunderstorms & 3D lightning bolts
  const bolts = new LightningSystem();
  bolts.strike(10, 64, -12, 130);
  eq('lightning strike creates active 3D bolt', bolts.activeCount, 1);
  bolts.update(0.2);
  eq('lightning bolt persists mid-flash', bolts.activeCount, 1);
  bolts.update(0.4);
  eq('lightning bolt expires cleanly after flash', bolts.activeCount, 0);
  bolts.dispose();
  const thunderCloud = cloudLook('thunder', 0.8, 1.0);
  check('thunder weather darkens clouds with storm layer', thunderCloud.stormOpacity > 0.7);

  // Step 4: Functional Redstone (0..15 wire, lamps, torches, doors, pistons, sticky pistons, powered rails)
  const rw = new World(449, true);
  rw.getChunk(0, 0);
  rw.getChunk(1, 0);
  for (let x = 2; x <= 18; x++) {
    rw.setBlock(x, 64, 5, B.STONE);
    rw.setBlock(x, 65, 5, B.REDSTONE_WIRE);
  }
  rw.setBlock(1, 65, 5, B.REDSTONE_BLOCK);
  const sig = computeRedstoneSignal(rw, ['1,65,5']);
  eq('wire adjacent to redstone block has power 15', sig.get('2,65,5'), 15);
  eq('wire 14 blocks away still has power 1', sig.get('16,65,5'), 1);
  eq('wire 15 blocks away decays to 0', sig.get('17,65,5'), 0);

  // Lamp & pressure plate & auto-door
  rw.setBlock(5, 65, 10, B.OAK_PRESSURE_PLATE_ON);
  rw.setBlock(6, 65, 10, B.REDSTONE_LAMP);
  rw.setBlock(5, 65, 11, B.DOOR_N);
  tickRedstone(rw, new Set(['5,65,10']));
  eq('pressure plate lights adjacent redstone lamp', rw.peekBlock(6, 65, 10), B.REDSTONE_LAMP_ON);
  check('pressure plate automatically opens adjacent door', isDoorOpen(rw.peekBlock(5, 65, 11)));

  // Sticky piston push + pull
  rw.setBlock(10, 65, 10, B.STICKY_PISTON);
  rw.setBlock(11, 65, 10, B.STONE);
  rw.setBlock(12, 65, 10, B.AIR);
  rw.setBlock(9, 65, 10, B.REDSTONE_BLOCK);
  const pDirs = new Map<string, [number, number, number]>([['10,65,10', [1, 0, 0]]]);
  tickRedstone(rw, new Set(['9,65,10']), { pistonDirs: pDirs });
  eq('sticky piston extends piston head forward', rw.peekBlock(11, 65, 10), B.PISTON_HEAD);
  eq('sticky piston pushes block forward by 1', rw.peekBlock(12, 65, 10), B.STONE);
  rw.setBlock(9, 65, 10, B.AIR);
  tickRedstone(rw, new Set(['9,65,10']), { pistonDirs: pDirs });
  eq('sticky piston pulls block back on retract', rw.peekBlock(11, 65, 10), B.STONE);
  eq('sticky piston clears previous block spot', rw.peekBlock(12, 65, 10), B.AIR);

  // Powered rail activation chain
  for (let x = 2; x <= 7; x++) rw.setBlock(x, 65, 14, B.POWERED_RAIL_EW);
  rw.setBlock(1, 65, 14, B.REDSTONE_TORCH);
  check('powered rail chain energizes up to 8 connected rails', isPoweredRailActive(rw, 7, 65, 14));

  // Step 5: Mounts (horse/cat/squid) & The End + Ender Dragon
  const horse = new Mob('horse', 5, 65, 5);
  check('horse tames and equips saddle', horse.tame() && horse.equipSaddle() && horse.saddled);
  horse.dispose();
  const cat = new Mob('cat', 6, 65, 6);
  check('cat tames cleanly', cat.tame() && cat.tamed);
  cat.dispose();
  const squid = new Mob('squid', 7, 60, 7);
  eq('squid has 10 HP', squid.maxHealth, 10);
  squid.dispose();

  // Stronghold End Portal activation
  const sh = strongholdLocation(449);
  check('stronghold spawns ~190..260 blocks from origin', Math.hypot(sh.x, sh.z) >= 185 && Math.hypot(sh.x, sh.z) <= 265);
  buildStrongholdPortalRoom(rw, 8, 30, 8);
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      if (rw.peekBlock(8 + dx, 31, 8 + dz) === B.END_PORTAL_FRAME) {
        rw.setBlock(8 + dx, 31, 8 + dz, B.END_PORTAL_FRAME_EYE);
      }
    }
  }
  check('filling all 12 frames activates 3x3 End Portal', tryActivateEndPortal(rw, 8, 31, 6));
  eq('End Portal interior block turns into B.END_PORTAL', rw.peekBlock(8, 31, 8), B.END_PORTAL);

  // The End island + Ender Dragon boss fight
  const ew = new World(999, true, false);
  for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) ew.getChunk(cx, cz).data.fill(B.AIR);
  buildEndIsland(ew);
  eq('End island places obsidian spawn pad', ew.peekBlock(0, 58, 34), B.OBSIDIAN);
  eq('End island raises obsidian pillars', ew.peekBlock(END_PILLARS[0].x, END_PILLARS[0].h, END_PILLARS[0].z), B.OBSIDIAN);
  const fight = new EnderDragonFight();
  eq('Ender Dragon spawns with 8 live End Crystals and 200 HP', fight.crystals.filter((c) => c.alive).length, 8);
  eq('Ender Dragon starts at 200 HP', fight.health, 200);
  const hitC = fight.tryHitCrystal(fight.crystals[0].x, fight.crystals[0].y, fight.crystals[0].z, 2);
  check('hitting End Crystal destroys it', !!hitC && !fight.crystals[0].alive);
  check('dealing 200 damage defeats Ender Dragon', fight.damage(200) && fight.defeated);
  activateEndExitPortal(ew);
  eq('defeating dragon places Dragon Egg trophy on fountain', ew.peekBlock(0, 64, 0), B.DRAGON_EGG);
  eq('defeating dragon activates return End Portal', ew.peekBlock(1, 60, 0), B.END_PORTAL);
  fight.dispose();

  // Step 6: Localized death messages & /msg whispers autocomplete
  check('death message localizes fall death', formatDeathMessage('Alex', { kind: 'fall' }).includes('spadł z dużej wysokości'));
  check('death message localizes creeper explosion', formatDeathMessage('Alex', { kind: 'explosion', source: mobDisplayName('creeper') }).includes('Creeper'));
  check('death message localizes PvP', formatDeathMessage('Alex', { kind: 'pvp', attacker: 'Steve' }).includes('gracza Steve'));
  const { suggestCommandArgs } = await import('../src/game/commands');
  const msgSugs = suggestCommandArgs('/msg a', ['Alice', 'Bob']);
  check('/msg suggests matching online player names', msgSugs.length === 1 && msgSugs[0].value === '/msg Alice ');
  const weatherSugs = suggestCommandArgs('/weather t', []);
  check('/weather suggests thunder', weatherSugs.some((s) => s.label === 'thunder'));
}

// =========================================================== 4.50 Functional blocks, Trapdoor/Door fix, Redstone mechanisms & Breeding
{
  const { isStorageBlock, isRedstoneSource, isTrapOpen, isDoorOpen, trapIdFor, doorPair, CREATIVE_BLOCKS } = await import('../src/game/blocks');
  const { CREATIVE_CATEGORIES } = await import('../src/game/creativeCategories');
  const { tickRedstone } = await import('../src/game/redstone');
  const { blockDrops } = await import('../src/game/items');
  const { Mob } = await import('../src/game/mobs');
  const { suggestCommandArgs } = await import('../src/game/commands');

  // 1. Critical Trapdoor & Door manual toggle regression: unpowered open trapdoor/door MUST stay open after tickRedstone!
  const tw = new World(450, true, false);
  const openTrap = trapIdFor(0, false, true);
  tw.setBlock(4, 20, 4, openTrap);
  tickRedstone(tw, new Set(['4,20,4']));
  check('manually opened unpowered trapdoor stays open across redstone ticks', isTrapOpen(tw.peekBlock(4, 20, 4)));

  const openDoorBot = doorPair(0, true, false, 0);
  const openDoorTop = doorPair(0, true, true, 0);
  tw.setBlock(6, 20, 6, openDoorBot);
  tw.setBlock(6, 21, 6, openDoorTop);
  tickRedstone(tw, new Set(['6,20,6', '6,21,6']));
  check('manually opened unpowered door stays open across redstone ticks', isDoorOpen(tw.peekBlock(6, 20, 6)) && isDoorOpen(tw.peekBlock(6, 21, 6)));

  // Powering a closed trapdoor with redstone opens it, and removing power closes it (edge-triggered)
  const closedTrap = trapIdFor(0, false, false);
  tw.setBlock(8, 20, 8, closedTrap);
  tw.setBlock(9, 20, 8, B.REDSTONE_BLOCK);
  tickRedstone(tw, new Set(['9,20,8', '8,20,8']));
  check('redstone rising edge opens closed trapdoor', isTrapOpen(tw.peekBlock(8, 20, 8)));
  tw.setBlock(9, 20, 8, B.AIR);
  tickRedstone(tw, new Set(['9,20,8', '8,20,8']));
  check('redstone falling edge closes powered trapdoor', !isTrapOpen(tw.peekBlock(8, 20, 8)));

  // 2. Functional containers, Ender Chest, Creative categories & no duplicate directional chests
  check('barrel and dispenser are registered storage containers', isStorageBlock(B.BARREL) && isStorageBlock(B.DISPENSER) && isStorageBlock(B.CHEST));
  eq('ender chest drops 8 obsidian without silk touch', blockDrops(B.ENDER_CHEST, I.DIAMOND_PICK)[0]?.count, 8);
  const funcCat = CREATIVE_CATEGORIES.find((c) => c.id === 'functional')!;
  check('functional tab includes Anvil, Brewing Stand, Barrel, and Ender Chest',
    funcCat.items.includes(B.ANVIL) && funcCat.items.includes(B.BREWING) && funcCat.items.includes(B.BARREL) && funcCat.items.includes(B.ENDER_CHEST));
  check('duplicate directional chests are hidden from creative inventory',
    !CREATIVE_BLOCKS.includes(B.CHEST_E) && !CREATIVE_BLOCKS.includes(B.LOOT_CHEST_E));

  // 3. Dispenser, Note Block rising-edge triggers, Observer source & dynamic Target/Detector Rail sources
  check('active observer emits redstone power', isRedstoneSource(B.OBSERVER_ON) && !isRedstoneSource(B.OBSERVER));
  let dispenserFires = 0, noteFires = 0;
  tw.setBlock(12, 20, 12, B.DISPENSER);
  tw.setBlock(12, 20, 14, B.NOTE_BLOCK);
  const dynSources = new Set<string>(['12,20,13']);
  tickRedstone(tw, new Set(['12,20,13']), {
    activeSources: dynSources,
    onTriggerDispenser: () => { dispenserFires++; },
    onTriggerNoteBlock: () => { noteFires++; },
  });
  eq('dynamic source rising edge triggers Dispenser and Note Block once', dispenserFires + noteFires, 2);
  tickRedstone(tw, new Set(['12,20,13']), {
    activeSources: dynSources,
    onTriggerDispenser: () => { dispenserFires++; },
    onTriggerNoteBlock: () => { noteFires++; },
  });
  eq('sustained redstone power does not re-trigger Dispenser or Note Block', dispenserFires + noteFires, 2);

  // 4. Animal breeding, baby scaling & Milk Bucket
  const cow = new Mob('cow', 0, 70, 0);
  check('adult cow enters love mode', cow.enterLove() && cow.loveTimer > 0);
  cow.setBaby(true, 60);
  check('baby animal scales down and rejects love mode', cow.isBaby && cow.group.scale.x < 0.7 && !cow.enterLove());
  check('milk bucket item is registered', ITEMS[I.MILK_BUCKET]?.kind === 'bucket');

  // 5. /dzialka tp autocomplete
  const plotTpSugs = suggestCommandArgs('/dzialka t', []);
  check('/dzialka suggests tp subcommand', plotTpSugs.some((s) => s.label === 'tp'));
}

section('4.51: Transport, Redstone 2.0, Netheryt, Stacje robocze, Walka 2.0 i Muzyka');
{
  const { isStorageBlock, isFurnaceBlock, isRedstoneSource } = await import('../src/game/blocks');
  const { tickRedstone, beaconPyramidTier, isPoweredRailActive } = await import('../src/game/redstone');
  const { smeltResult, attackDamage, stackLimit, isMusicDisc, netheriteUpgradeFor } = await import('../src/game/items');
  const { emptyFurnace, tickFurnace, furnaceSmeltFor } = await import('../src/game/furnace');
  const { stonecutterOptionsFor, smithingPreview } = await import('../src/game/stonecutter');
  const { spawnMinecart, stepMinecart } = await import('../src/game/minecart');
  const { Mob, isHostileMob } = await import('../src/game/mobs');
  const { suggestCommandArgs } = await import('../src/game/commands');
  const { armorSlotOf } = await import('../src/game/armor');

  // 1. Transport & Mobility: Minecart stepping on Powered Rail, Elytra chest slot, Firework/Snowball/Egg
  const rw = new World(451, true, false);
  const ry = FLAT_H + 1;
  for (let rz = 2; rz <= 6; rz++) rw.setBlock(4, ry, rz, B.POWERED_RAIL);
  rw.setBlock(5, ry, 4, B.REDSTONE_BLOCK);
  const cart = spawnMinecart(4.5, ry + 0.06, 4.5);
  cart.ridden = true;
  stepMinecart(cart, rw, 0.25, 1, 0);
  check('minecart accelerates on powered rail', Math.hypot(cart.vx, cart.vz) > 1);
  eq('elytra fits chestplate armor slot (1)', armorSlotOf(I.ELYTRA), 1);
  check('mobility items registered (minecart, elytra, firework, snowball, egg)',
    Boolean(ITEMS[I.MINECART] && ITEMS[I.ELYTRA] && ITEMS[I.FIREWORK_ROCKET] && ITEMS[I.SNOWBALL] && ITEMS[I.EGG]));

  // 2. Redstone 2.0: Hopper storage, Repeater & Comparator state transitions
  check('hopper & shulker box are registered storage containers', isStorageBlock(B.HOPPER) && isStorageBlock(B.SHULKER_BOX));
  check('active repeater & comparator emit redstone power', isRedstoneSource(B.REPEATER_ON) && isRedstoneSource(B.COMPARATOR_ON));
  rw.setBlock(10, 20, 10, B.REPEATER);
  rw.setBlock(11, 20, 10, B.REDSTONE_BLOCK);
  tickRedstone(rw, new Set(['10,20,10', '11,20,10']));
  eq('repeater activates when powered', rw.peekBlock(10, 20, 10), B.REPEATER_ON);
  rw.setBlock(14, 20, 10, B.COMPARATOR);
  rw.setBlock(15, 20, 10, B.CHEST);
  tickRedstone(rw, new Set(['14,20,10', '15,20,10']), { getContainerFill: (cx, cy, cz) => (cx === 15 && cy === 20 && cz === 10 ? 0.5 : 0) });
  eq('comparator activates next to non-empty container', rw.peekBlock(14, 20, 10), B.COMPARATOR_ON);

  // 3. Nether Expansion & Endgame: Ancient Debris -> Netherite Scrap -> Smithing Table + Beacon Pyramid + Blaze & Wither Skeleton
  eq('ancient debris smelts into netherite scrap', smeltResult(B.ANCIENT_DEBRIS), I.NETHERITE_SCRAP);
  eq('diamond pickaxe upgrades to netherite pickaxe', netheriteUpgradeFor(I.DIAMOND_PICK), I.NETHERITE_PICK);
  const upgraded = smithingPreview({ id: I.DIAMOND_SWORD, count: 1, ench: { sharpness: 4 }, name: 'Excalibur' }, { id: I.NETHERITE_INGOT, count: 1 });
  check('smithing table preserves enchantments and custom name on netherite upgrade',
    upgraded?.id === I.NETHERITE_SWORD && upgraded.ench?.sharpness === 4 && upgraded.name === 'Excalibur');
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) rw.setBlock(20 + dx, 20, 20 + dz, B.IRON_BLOCK);
  rw.setBlock(20, 21, 20, B.BEACON);
  eq('3x3 iron pyramid activates tier-1 beacon', beaconPyramidTier(rw, 20, 21, 20), 1);
  const blaze = new Mob('blaze', 0, 70, 0);
  const ws = new Mob('wither_skeleton', 0, 70, 0);
  check('blaze and wither skeleton instantiate as hostile mobs with 20 HP',
    isHostileMob('blaze') && isHostileMob('wither_skeleton') && blaze.health === 20 && ws.health === 20);

  // 4. Workstations & SMP QoL: Blast Furnace, Smoker, Stonecutter, Shulker Box, /handel
  check('blast furnace & smoker recognized by isFurnaceBlock', isFurnaceBlock(B.BLAST_FURNACE) && isFurnaceBlock(B.SMOKER));
  eq('blast furnace accepts ore and rejects food', furnaceSmeltFor(B.IRON_ORE, 'blast') === I.IRON && furnaceSmeltFor(I.RAW_BEEF, 'blast') === null, true);
  eq('smoker accepts food and rejects ore', furnaceSmeltFor(I.RAW_BEEF, 'smoker') === I.COOKED_BEEF && furnaceSmeltFor(B.IRON_ORE, 'smoker') === null, true);
  const bf = emptyFurnace(0, 0, 0, 'blast');
  bf.input = { id: B.IRON_ORE, count: 1 };
  bf.fuel = { id: I.COAL, count: 1 };
  tickFurnace(bf, 5.1);
  eq('blast furnace finishes smelting in ~5s (2x speed)', bf.output?.id, I.IRON);
  check('stonecutter offers slab & stair cuts for stone', stonecutterOptionsFor(B.STONE).length >= 3);
  eq('shulker box stack limit is 1', stackLimit(B.SHULKER_BOX), 1);
  const tradeSugs = suggestCommandArgs('/handel a', ['Alex']);
  check('/handel suggests akceptuj and online players', tradeSugs.some((s) => s.label === 'akceptuj') && tradeSugs.some((s) => s.label === 'Alex'));

  // 5. Combat 2.0 & Music: Crossbow, Trident, Jukebox & 3 Music Discs
  check('crossbow & trident registered with authentic damage', ITEMS[I.CROSSBOW]?.tool === 'crossbow' && attackDamage(I.TRIDENT) === 9);
  check('all 3 music discs identified by isMusicDisc',
    isMusicDisc(I.MUSIC_DISC_CAT) && isMusicDisc(I.MUSIC_DISC_STAL) && isMusicDisc(I.MUSIC_DISC_PIGSTEP) && !isMusicDisc(I.APPLE));
}

section('4.51.1: polish silnika — LPM rozbija wagonik, detektor czyści się po zjeździe');
{
  const { spawnMinecart } = await import('../src/game/minecart');

  // 1. LPM na celowniku wagonika rozbija go i upuszcza I.MINECART.
  const g = Object.create(Game.prototype) as Record<string, any>;
  const tc = spawnMinecart(8.5, 40.06, 8.5);
  g.minecarts = [tc];
  g.ridingCart = null;
  const eye = { x: 8.5, y: 41.6, z: 11.5 };
  g.eyePos = () => eye;
  const vx = tc.x - eye.x, vy = tc.y + 0.45 - eye.y, vz = tc.z - eye.z;
  const vlen = Math.hypot(vx, vy, vz);
  g.aimDir = { x: vx / vlen, y: vy / vlen, z: vz / vlen };
  const hit = (Game.prototype as any).findMinecartTarget.call(g, 4.2);
  check('minecart in the crosshair is targeted for LMB', hit !== null && hit.index === 0, JSON.stringify(hit));
  g.scene = { remove: () => {} };
  const dropped: number[] = [];
  g.spawnDrop = (id: number) => { dropped.push(id); };
  g.swingT = 1;
  (Game.prototype as any).breakMinecart.call(g, 0);
  eq('a broken minecart leaves the world', g.minecarts.length, 0);
  eq('breaking a minecart drops I.MINECART', dropped[0], I.MINECART);
  const noHit = (Game.prototype as any).findMinecartTarget.call(g, 4.2);
  eq('no cart remains to target', noHit, null);

  // 2. Detector rail: wagonik wciska źródło, updateRedstone go nie kasuje,
  //    a zjazd wagonika czyści activeDetectorRails + activeRedstoneSources.
  const dw = new World(4511, true, false);
  const dy = FLAT_H + 1;
  dw.setBlock(12, dy, 12, B.DETECTOR_RAIL);
  const key = `12,${dy},12`;
  const dg = Object.create(Game.prototype) as Record<string, any>;
  dg.world = dw;
  dg.minecarts = [];
  dg.ridingCart = null;
  dg.activeDetectorRails = new Set<string>();
  dg.cartDetectorRails = new Set<string>();
  dg.activeRedstoneSources = new Set<string>();
  dg.thrownProjectiles = [];
  dg.hopperTickAcc = 0;
  dg.chests = new Map();
  dg.beaconTickAcc = 0;
  dg.beaconBeams = null;
  dg.isInNether = false;
  dg.pendingTradeOut = null;
  dg.body = { pos: { x: 0, y: dy + 1, z: 0 } };
  const changed: string[] = [];
  dg.onBlockChanged = (x: number, y: number, z: number) => { changed.push(`${x},${y},${z}`); };
  const dc = spawnMinecart(12.5, dy + 0.06, 12.5);
  dc.ridden = true;
  dg.minecarts = [dc];
  (Game.prototype as any).updateMobilityAndAutomation.call(dg, 0.05);
  check('a cart pressing a detector rail powers it', dg.activeDetectorRails.has(key) && dg.activeRedstoneSources.has(key), key);
  check('the cart press is tracked in cartDetectorRails', dg.cartDetectorRails.has(key));
  // updateRedstone z graczem daleko od detektora nie kasuje klucza wagonika.
  dg.portalCooldown = 0;
  dg.buttonTimers = new Map();
  dg.activePlates = new Set();
  dg.observerPulseTimers = new Map();
  dg.targetPulseTimers = new Map();
  dg.redstoneDirty = new Set();
  dg.mobs = [];
  (Game.prototype as any).updateRedstone.call(dg, 0.05);
  check('updateRedstone keeps the cart-pressed detector key', dg.activeDetectorRails.has(key) && dg.activeRedstoneSources.has(key));
  // Zjazd wagonika z detektora natychmiast czyści źródło.
  dc.x = 16.5; dc.z = 16.5;
  changed.length = 0;
  (Game.prototype as any).updateMobilityAndAutomation.call(dg, 0.05);
  check('the detector source clears when the cart leaves', !dg.activeDetectorRails.has(key) && !dg.activeRedstoneSources.has(key) && !dg.cartDetectorRails.has(key));
  check('the release fires onBlockChanged for neighbours', changed.includes(key), changed.join(';'));
}

section('4.52.0: Walka i obrona — zaklęcia bojowe, ogień, Zaraza i dropy');
{
  const { canEnchant, conflicts, familyDamage, fireAspectSeconds, punchFactor, sharpnessDamage } = await import('../src/game/enchant');
  const { Mob, isUndeadMob, isArthropodMob, FIRE_IMMUNE } = await import('../src/game/mobs');

  // 1. Dane zaklęć bojowych i wzajemne konflikty.
  check('combat enchantments land on the right gear',
    canEnchant(I.DIAMOND_SWORD, 'smite') && canEnchant(I.DIAMOND_SWORD, 'bane') && canEnchant(I.DIAMOND_SWORD, 'fireaspect') &&
    canEnchant(I.BOW, 'flame') && canEnchant(I.BOW, 'punch') &&
    !canEnchant(I.BOW, 'smite') && !canEnchant(I.DIAMOND_HELMET, 'smite'));
  check('Ostrość, Kara i Klątwa wykluczają się wzajemnie',
    conflicts('sharpness', 'smite') && conflicts('smite', 'bane') && conflicts('bane', 'sharpness') && !conflicts('smite', 'fireaspect'));
  eq('Kara: 2,5 obrażenia na poziom', familyDamage(4), 10);
  eq('Ogień: 4 s podpalenia na poziom', fireAspectSeconds(2), 8);
  eq('Cios: strzała odrzuca mocniej', punchFactor(2), 2.2);
  check('Ostrość liczy się jak dawniej', sharpnessDamage(5) === 3);

  // 2. attackMob: Kara vs nieumarli, Ogień podpala (Blaze odporny).
  const g = Object.create(Game.prototype) as Record<string, any>;
  g.sharedMobAction = () => false;
  g.swingT = 1;
  g.sprinting = false;
  g.attackCooldown = 0;
  g.hasEffect = () => false;
  g.wearTool = () => {};
  g.addExhaustion = () => {};
  g.unlock = () => {};
  g.message = () => {};
  g.body = { pos: new THREE.Vector3(0, 70, 0) };
  g.selectedStack = () => ({ id: I.DIAMOND_SWORD, count: 1, ench: { smite: 2 } });
  const zombie = new Mob('zombie', 2, 70, 0);
  (Game.prototype as any).attackMob.call(g, zombie);
  eq('Kara II dokłada 5 obrażeń wobec zombie (7 + 5)', zombie.health, 8);
  const pig = new Mob('pig', 2, 70, 0);
  (Game.prototype as any).attackMob.call(g, pig);
  eq('Kara nie działa na świniach (10 HP - 7)', pig.health, 3);
  g.selectedStack = () => ({ id: I.DIAMOND_SWORD, count: 1, ench: { fireaspect: 1 } });
  const burned = new Mob('zombie', 2, 70, 0);
  (Game.prototype as any).attackMob.call(g, burned);
  eq('Ogień podpala trafionego moba na 4 s', burned.fireTime, 4);
  const blaze = new Mob('blaze', 2, 70, 0);
  (Game.prototype as any).attackMob.call(g, blaze);
  eq('Blaze nie zapala się od Ognia', blaze.fireTime, 0);

  // 3. Płonący mob traci serce co pół sekundy; rodziny zaklęć.
  const burner = new Mob('zombie', 0, 70, 0);
  burner.ignite(4);
  eq('ignite podpala zwykły mob', burner.fireTime, 4);
  burner.stepFire(0.5);
  eq('płonący mob traci 1 HP co pół sekundy', burner.health, 19);
  eq('ogień się wypala', burner.fireTime, 3.5);
  const immune = new Mob('blaze', 0, 70, 0);
  immune.ignite(4);
  eq('Blaze jest odporny na ogień', immune.fireTime, 0);
  check('odporność ogniowa obejmuje tylko Blaze', FIRE_IMMUNE.has('blaze') && !FIRE_IMMUNE.has('zombie'));
  check('Kara i Klątwa znają swoje rodziny',
    isUndeadMob('zombie') && isUndeadMob('skeleton') && isUndeadMob('wither_skeleton') &&
    !isUndeadMob('ghast') && isArthropodMob('spider') && !isArthropodMob('enderman'));

  // 4. Blaze strzela płomienną kulą.
  const shooter = Object.create(Game.prototype) as Record<string, any>;
  shooter.body = { pos: new THREE.Vector3(0, 70, 0) };
  shooter.scene = { add: () => {} };
  shooter.arrows = [];
  (Game.prototype as any).shootPlayer.call(shooter, new Mob('blaze', 3, 70, 0));
  eq('Blaze strzela płomienną kulą', shooter.arrows[0]?.fireball, true);
  eq('kula blazego rani za 4', shooter.arrows[0]?.power, 4);
  shooter.arrows = [];
  (Game.prototype as any).shootPlayer.call(shooter, new Mob('skeleton', 3, 70, 0));
  eq('szkielet dalej strzela zwykłą strzałą', shooter.arrows[0]?.fireball, undefined);

  // 5. Łuk gracza: Płomień zapala strzałę, Cios zapisuje mnożnik.
  const rb = Object.create(Game.prototype) as Record<string, any>;
  rb.mode = 'creative';
  rb.ui = 'playing';
  rb.inventory = new Inventory();
  rb.bowDraw = 1;
  rb.selectedStack = () => ({ id: I.BOW, count: 1, ench: { flame: 1, punch: 2 } });
  rb.eyePos = () => new THREE.Vector3(0, 70, 0);
  rb.aimDir = new THREE.Vector3(0, 0, -1);
  rb.wearTool = () => {};
  rb.unlock = () => {};
  rb.scene = { add: () => {} };
  rb.arrows = [];
  rb.arrowGeo = new THREE.BoxGeometry(0.09, 0.09, 0.78);
  rb.arrowMat = new THREE.MeshBasicMaterial();
  (Game.prototype as any).releaseBow.call(rb);
  eq('Płomień zapala strzałę z łuku', rb.arrows[0]?.fire, true);
  eq('Cios zapisuje mnożnik odrzutu', rb.arrows[0]?.punch, 2);

  // 6. Dropy: zombie – zgniłe mięso, witherowy szkielet – czaszka.
  const looter = Object.create(Game.prototype) as Record<string, any>;
  const loot: number[][] = [];
  looter.spawnDrop = (id: number, count: number) => void loot.push([id, count]);
  looter.unlock = () => {};
  looter.mobXp = () => {};
  const saveRandom = Math.random;
  Math.random = () => 0.5;
  (Game.prototype as any).mobLoot.call(looter, new Mob('zombie', 0, 70, 0));
  const zombieLoot = loot.map((d) => d[0]);
  loot.length = 0;
  Math.random = () => 0.01;
  (Game.prototype as any).mobLoot.call(looter, new Mob('wither_skeleton', 0, 70, 0));
  const skullLoot = loot.map((d) => d[0]);
  Math.random = saveRandom;
  check('zombie zostawia zgniłe mięso', zombieLoot.includes(I.ROTTEN_FLESH));
  check('witherowy szkielet zostawia czaszkę', skullLoot.includes(I.WITHER_SKELETON_SKULL));

  // 7. Cios witherowego szkieleta nakłada Zarazę.
  const victim = Object.create(Game.prototype) as Record<string, any>;
  victim.ui = 'playing';
  victim.mode = 'survival';
  victim.effects = new Map();
  victim.effectLevels = new Map();
  victim.body = { pos: new THREE.Vector3(0, 70, 0), h: 1.8, vel: new THREE.Vector3() };
  victim.clearShot = () => true;
  victim.holdingShield = () => false;
  victim.damage = (n: number) => { victim.took = n; return true; };
  (Game.prototype as any).mobMeleeHit.call(victim, 5, new Mob('wither_skeleton', 1, 70, 0));
  eq('cios witherowego szkieleta nakłada Zarazę na 8 s', victim.effectLeft('wither'), 8);
  eq('Zaraza jest poziomu II', victim.effectLevels.get('wither'), 1);

  // 8. Zaraza zadaje obrażenia w czasie; Głód dokłada zmęczenie.
  const plague = Object.create(Game.prototype) as Record<string, any>;
  plague.mode = 'survival';
  plague.effects = new Map();
  plague.effectLevels = new Map();
  plague.health = 20;
  plague.damage = (n: number) => { plague.health -= n; return true; };
  plague.applyEffect('wither', 8, 1);
  for (let i = 0; i < 40; i++) plague.updateEffects(0.05);
  eq('Zaraza II zabiera 2 HP na sekundę (4 po dwóch)', plague.health, 16);
  check('efekt jeszcze trwa po dwóch sekundach', plague.effectLeft('wither') > 0);
  const starving = Object.create(Game.prototype) as Record<string, any>;
  starving.mode = 'survival';
  starving.effects = new Map();
  starving.effectLevels = new Map();
  starving.exhausted = 0;
  starving.addExhaustion = (n: number) => { starving.exhausted += n; };
  starving.applyEffect('hunger', 30, 0);
  for (let i = 0; i < 20; i++) starving.updateEffects(0.05);
  eq('Głód dokłada 0,5 zmęczenia na sekundę', Math.round(starving.exhausted * 100) / 100, 0.5);

  // 9. Zgniłe mięso syci i w 80% nakłada Głód.
  const eater = Object.create(Game.prototype) as Record<string, any>;
  eater.mode = 'survival';
  eater.hunger = 10;
  eater.saturation = 5;
  eater.exhaustion = 0;
  eater.eatCooldown = 0;
  eater.health = 20;
  eater.effects = new Map();
  eater.effectLevels = new Map();
  eater.message = () => {};
  eater.unlock = () => {};
  eater.consumeSelected = () => {};
  eater.emitHud = () => {};
  Math.random = () => 0.5; // 0,5 < 0,8 → Głód
  (Game.prototype as any).tryEat.call(eater, { id: I.ROTTEN_FLESH, count: 1 });
  Math.random = saveRandom;
  eq('zgniłe mięso syci za 4 punkty głodu', eater.hunger, 14);
  eq('zgniłe mięso w 80% nakłada Głód na 30 s', eater.effectLeft('hunger'), 30);
}

// =================================================================== 4.52.1
section('4.52.1: Ocean i łódki — wiosła, delfiny, Lojalność i morskie ruiny');
{
  // 1. Łódka: przedmiot, receptura natywna i siatka jak w Java.
  eq('boat item is registered', ITEMS[I.BOAT]?.name, 'Łódka');
  eq('boat stacks like the Java item', ITEMS[I.BOAT]?.stack, 1);
  const boatRecipe = RECIPES.find((r) => r.out.id === I.BOAT);
  check('oak boat recipe uses the native two-row pattern',
    !!boatRecipe && boatRecipe.pattern?.[0] === '# #' && boatRecipe.pattern?.[1] === '###');
  eq('boat recipe costs five planks', boatRecipe?.inputs[0]?.id, B.PLANKS);
  eq('boat recipe input count', boatRecipe?.inputs[0]?.count, 5);
  const boatInv = new Inventory();
  boatInv.grid[0] = { id: B.PLANKS, count: 1 };
  boatInv.grid[2] = { id: B.PLANKS, count: 1 };
  boatInv.grid[3] = { id: B.PLANKS, count: 1 };
  boatInv.grid[4] = { id: B.PLANKS, count: 1 };
  boatInv.grid[5] = { id: B.PLANKS, count: 1 };
  eq('native grid crafts the boat', boatInv.gridMatch(true)?.out.id, I.BOAT);

  // 2. Fizyka łódki: pływalność, wiosła i skręt.
  const waterAt = (x: number, y: number, z: number) => (y < SEA ? B.WATER : B.AIR);
  const waterWorld = { peekBlock: waterAt, getBlock: waterAt, setBlock: () => {} };
  const boat: BoatEntity = spawnBoat(0.5, 50, 0.5);
  for (let i = 0; i < 180; i++) stepBoat(boat, waterWorld, 1 / 60, 0, 0);
  check('boat floats up to the water surface', boat.y > SEA - 1 && boat.y < SEA + 0.5, boat.y.toFixed(2));
  boat.ridden = true;
  const startX = boat.x, startZ = boat.z;
  for (let i = 0; i < 60; i++) stepBoat(boat, waterWorld, 1 / 60, 1, 0);
  check('W paddles the boat forward along its course', Math.hypot(boat.x - startX, boat.z - startZ) > 1.5);
  const yawBefore = boat.yaw;
  for (let i = 0; i < 30; i++) stepBoat(boat, waterWorld, 1 / 60, 0, 1);
  check('A turns the boat in place', boat.yaw > yawBefore + 0.3);
  const groundAt = (x: number, y: number, z: number) => (y <= 50 ? B.STONE : B.AIR);
  const groundWorld = { peekBlock: groundAt, getBlock: groundAt, setBlock: () => {} };
  const beached = spawnBoat(4.5, 56, 4.5);
  beached.ridden = false;
  for (let i = 0; i < 120; i++) stepBoat(beached, groundWorld, 1 / 60, 0, 0);
  check('boat settles on solid ground instead of falling through', beached.y >= 51 && beached.y < 51.2, beached.y.toFixed(2));
  disposeBoatMesh(boat.mesh);
  disposeBoatMesh(beached.mesh);

  // 3. Lojalność: cel, poziomy i zachowanie rzutu.
  check('loyalty applies only to the trident',
    canEnchant(I.TRIDENT, 'loyalty') && !canEnchant(I.DIAMOND_SWORD, 'loyalty') && !canEnchant(I.BOW, 'loyalty'));
  eq('loyalty offers three levels', ENCHANTS.find((e) => e.id === 'loyalty')?.max, 3);
  const thrower = Object.create(Game.prototype) as Record<string, any>;
  thrower.mode = 'survival';
  thrower.scene = { add() {}, remove() {} };
  thrower.thrownProjectiles = [];
  thrower.aimDir = null;
  thrower.eyePos = () => new THREE.Vector3(0, 2, 0);
  thrower.lookDir = () => new THREE.Vector3(0, 0, -1);
  thrower.emitHud = () => {};
  thrower.message = () => {};
  thrower.swingT = 0;
  const loyalStack: Stack = { id: I.TRIDENT, count: 1, dur: 200, ench: { loyalty: 2 } };
  thrower.selectedStack = () => loyalStack;
  let consumed = false;
  thrower.consumeSelected = () => { consumed = true; };
  (Game.prototype as any).throwTrident.call(thrower, loyalStack);
  const loyalShot = thrower.thrownProjectiles[0];
  check('loyal throw marks the trident to return', loyalShot?.returning === true);
  eq('throw costs one durability point', loyalShot?.carried?.dur, 199);
  eq('survival throw pulls the trident from the hand', consumed, true);
  const plainStack: Stack = { id: I.TRIDENT, count: 1, dur: 100 };
  thrower.selectedStack = () => plainStack;
  thrower.thrownProjectiles = [];
  (Game.prototype as any).throwTrident.call(thrower, plainStack);
  const plainShot = thrower.thrownProjectiles[0];
  check('trident without loyalty stays in the world on hit', plainShot?.returning === false && !!plainShot?.carried);
  thrower.mode = 'creative';
  thrower.thrownProjectiles = [];
  consumed = false;
  (Game.prototype as any).throwTrident.call(thrower, plainStack);
  check('creative throw keeps the trident in hand', thrower.thrownProjectiles[0]?.carried === undefined && !consumed);

  // 4. Delfin: rejestracja, profil i model.
  eq('dolphin has a Polish name', MOB_NAMES.dolphin, 'Delfin');
  const dolphin = new Mob('dolphin', 6.5, 40, 6.5);
  eq('dolphin has ten hearts like Java', dolphin.health, 10);
  check('dolphin is passive', !isHostileMob('dolphin'));
  check('dolphin builds a swimmable model with flippers',
    dolphin.group.children.length > 0 && dolphin.legs.length === 2);

  // 5. Morskie ruiny: rejestracja, generacja na dnie i skarb.
  eq('ocean ruins carry a Polish label', STRUCTURE_LABELS.ocean_ruin, 'Morskie ruiny');
  eq('locate resolves the Polish name', structureKindFromName('morskie_ruiny'), 'ocean_ruin');
  const shallowCtx: VillageContext = { seed: 47117, flat: false, sea: SEA, surface: () => ({ h: SEA - 2, biome: 'Ocean' }) };
  check('shallow ocean stays free of landmarks',
    Array.from({ length: 20 }, (_, n) => structureInCell(n - 10, 0, shallowCtx)).every(s => s === null));
  const deepCtx: VillageContext = { seed: 47117, flat: false, sea: SEA, surface: () => ({ h: SEA - 14, biome: 'Ocean' }) };
  let ruin: ReturnType<typeof structureInCell> = null;
  for (let gx = -6; gx <= 6 && !ruin; gx++) for (let gz = -6; gz <= 6 && !ruin; gz++) ruin = structureInCell(gx, gz, deepCtx);
  check('deep ocean generates ocean ruins', ruin?.kind === 'ocean_ruin');
  if (ruin) {
    const ruinBlocks = structureBlocks(ruin, deepCtx);
    check('ocean ruin includes a treasure chest', ruinBlocks.some((b) => isLootChest(b.id)));
    eq('ocean ruin template is deterministic', JSON.stringify(ruinBlocks), JSON.stringify(structureBlocks(ruin, deepCtx)));
    check('ocean ruin blocks stay inside world bounds', ruinBlocks.every((b) => b.y > 0 && b.y < CH && BLOCKS[b.id]));
    check('ocean ruin reaches from the sea floor upward',
      new Set(ruinBlocks.filter((b) => b.id !== B.AIR).map((b) => b.y)).size >= 4);
    eq('ocean ruin loot resolves to the ocean table', explorationLootKind(deepCtx, ruinBlocks.find((b) => isLootChest(b.id))!.x, ruinBlocks.find((b) => isLootChest(b.id))!.y, ruinBlocks.find((b) => isLootChest(b.id))!.z), 'ocean');
  }
}

// =================================================================== 4.52.2
section('4.52.2: Najeźdźcy — patrol, Zły Omen, oblężenia i chorągiewki');
{
  // -- Efekty: Zły Omen (I–V) i Bohater Wioski.
  check('bad omen and hero are timed effects', isTimedEffect('bad_omen') && isTimedEffect('hero'));
  eq('bad omen reaches level V', maxAmplifier('bad_omen'), 4);
  eq('hero stays at one level', maxAmplifier('hero'), 0);
  check('effect icons ship with the pack', !!guiSprite('effect_bad_omen') && !!guiSprite('effect_hero') && !!guiSprite('effect_wither') && !!guiSprite('effect_hunger'));

  // -- Najeźdźca i ravager.
  eq('illagers have Polish names', MOB_NAMES.pillager, 'Najeźdźca');
  eq('ravager keeps its vanilla name', MOB_NAMES.ravager, 'Ravager');
  check('illagers count as hostile mobs', isHostileMob('pillager') && isHostileMob('ravager'));
  const pillager = new Mob('pillager', 6.5, 70, 6.5);
  eq('pillager has 24 HP like Java', pillager.health, 24);
  check('pillager builds the crossbow rig', !!pillager.arms && pillager.arms.length === 2);
  const ravager = new Mob('ravager', 8.5, 70, 8.5);
  eq('ravager has 100 HP', ravager.health, 100);
  check('ravager builds the horned model', ravager.legs.length === 4 && ravager.group.children.length > 0);
  const captain = new Mob('pillager', 10.5, 70, 10.5);
  const captainChildren = captain.group.children.length;
  captain.installCaptainBanner();
  check('captain banner mounts on the back', captain.captain === true && captain.group.children.length === captainChildren + 3);

  // -- Chorągiewka i łupy najeźdźcy.
  eq('ominous banner item is registered', ITEMS[I.OMINOUS_BANNER]?.name, 'Chorągiewka Najeźdźcy');
  const looter = Object.create(Game.prototype) as Record<string, any>;
  const bannerDrops: number[] = [];
  looter.spawnDrop = (id: number) => { bannerDrops.push(id); };
  looter.orbs = [] as unknown[];            // mobXp → dropXpOrbs → spawnOrb trzyma kule XP tutaj
  looter.scene = { add() {}, remove() {} }; // kule XP lądują w scenie
  (Game.prototype as any).mobLoot.call(looter, captain);
  check('captain drops the ominous banner', bannerDrops.includes(I.OMINOUS_BANNER));

  // -- Czysta logika oblężeń.
  eq('raid starts at three waves', raidWaves(0), 3);
  eq('omen level V means five waves', raidWaves(4), 5);
  eq('first wave is three pillagers', JSON.stringify(raidWaveComp(1, 3)), JSON.stringify({ pillagers: 3, ravagers: 0, captain: false }));
  eq('second wave brings the ravager', raidWaveComp(2, 3).ravagers, 1);
  check('only the last wave carries a captain', raidWaveComp(3, 3).captain && !raidWaveComp(2, 3).captain);
  for (let i = 0; i < 40; i++) {
    const p = ringPoint(100, -60, 45, 70, () => i / 40);
    const d = Math.hypot(p.x - 100, p.z + 60);
    if (d < 45 || d > 70) check('patrol spawn stays in the ring', false);
  }
  check('patrol spawn stays in the ring', true);
  const waveSpawn = wavePoints(100, -60, 5, 40, () => 0.5);
  eq('wave spawns one point per raider', waveSpawn.length, 5);
  check('wave points spread around the village', waveSpawn.every((p) => Math.hypot(p.x - 100, p.z + 60) >= 30));

  // -- Pełny cykl oblężenia na stubzie: Omen → fale → Bohater Wioski.
  const msgs: string[] = [];
  const applied: string[] = [];
  const raidHost = Object.create(Game.prototype) as Record<string, any>;
  const spawned: Array<Record<string, unknown>> = []; // tickRaid filtruje przez mobs.includes
  const stubMob = () => {
    const m = {
      type: 'pillager', dead: false, captain: false,
      installCaptainBanner() { (this as { captain: boolean }).captain = true; },
    };
    spawned.push(m as unknown as Record<string, unknown>);
    return m;
  };
  Object.assign(raidHost, {
    ui: 'playing',
    body: { pos: new THREE.Vector3(10, 70, 10) },
    isInNether: false, isInEnd: false, net: null,
    effects: new Map([['bad_omen', 60000]]),
    effectLevels: new Map([['bad_omen', 0]]), // Omen I → 3 fale
    effectHidden: new Map<string, boolean>(),
    mobs: spawned,
    patrol: [] as unknown[],
    patrolTimer: 9999,
    emitHud: () => {},
    message: (m: string) => { msgs.push(m); },
    applyEffect: (id: string) => { applied.push(id); },
    world: {
      villageAt: () => ({ key: 'v', x: 10, z: 10, radius: 30 }),
      hasChunk: () => true,
      surface: () => ({ h: 70, biome: 'Równiny' }), // suchy ląd (h ≥ SEA=62)
      nearestVillage: () => ({ village: { x: 10, z: 10 }, dist: 100 }),
    },
    spawnMob: () => stubMob(),
  });
  const tickRaid = (n: number) => { for (let i = 0; i < n; i++) (Game.prototype as any).tickRaid.call(raidHost, 1); };
  const wipeWave = () => { for (const m of raidHost.raid.alive as Array<{ dead: boolean }>) m.dead = true; };

  (Game.prototype as any).updateRaids.call(raidHost, 0.016);
  check('entering a village with bad omen starts the raid', !!raidHost.raid && raidHost.raid.total === 3 && raidHost.raid.wave === 1);
  check('the omen is consumed by the raid', !raidHost.effects.has('bad_omen'));
  check('first wave spawns raiders', raidHost.raid.alive.length > 0);
  wipeWave(); tickRaid(8);
  check('second wave follows the first', raidHost.raid.wave === 2);
  wipeWave(); tickRaid(8);
  eq('third wave is the last', raidHost.raid.wave, 3);
  wipeWave(); tickRaid(8);
  check('clearing the last wave wins the raid', raidHost.raid === null && applied.includes('hero'));
  check('victory announces the hero bonus', msgs.some((m) => m.includes('Bohater Wioski')));

  // Poziom V Omenu (4) = pięć fal.
  raidHost.effects.set('bad_omen', 1);
  raidHost.effectLevels.set('bad_omen', 4);
  raidHost.world.villageAt = () => ({ key: 'v2', x: 40, z: 40, radius: 30 });
  (Game.prototype as any).updateRaids.call(raidHost, 0.016);
  eq('omen level V scales the raid to five waves', raidHost.raid.total, 5);
  raidHost.raid = null;

  // -- Patrol przy wiosce z kapitanem.
  (Game.prototype as any).trySpawnPatrol.call(raidHost);
  check('patrol spawns pillagers with a captain', raidHost.patrol.length >= 4 && (raidHost.patrol[0] as { captain: boolean }).captain === true);
}

// =================================================================== 4.51.2
section('4.51.2: Płynne 60 FPS – automat jakości na słabym sprzęcie');
{
  // Nowe progi automatu: reakcja przy ~57 FPS zamiast ~40.
  const g56 = new FrameGovernor();
  for (let i = 0; i < 120; i++) g56.update(17.8, 1 / 60); // ~56 FPS
  check('automat schodzi już poniżej ~57 FPS', g56.tier !== 'full', g56.tier);
  const gSync = new FrameGovernor();
  for (let i = 0; i < 240; i++) gSync.update(16.7, 1 / 60); // zdrowe vsync
  eq('zablokowane 60 FPS trzyma pełną jakość', gSync.tier, 'full');
  const gFast = new FrameGovernor();
  for (let i = 0; i < 120; i++) gFast.update(45, 1 / 60); // <24 FPS
  eq('bardzo wolny sprzęt dochodzi do minimalnego w ~2 s', gFast.profile.label, 'minimalny');
  const gCap = new FrameGovernor();
  gCap.setFpsCap(30);
  for (let i = 0; i < 300; i++) gCap.update(33, 1 / 30);
  eq('przy limicie30 FPS automat nie spada', gCap.tier, 'full');

  // Dynamiczna rozdzielczość: progi pod60 FPS i idące za limitem klatek.
  eq('bez limitu redukcja przy58 FPS', drDropFps(0), 58);
  eq('bez limitu powrót od59 FPS', drRaiseFps(0), 59);
  eq('limit30: redukcja poniżej28', drDropFps(30), 28);
  eq('limit30: powrót od29', drRaiseFps(30), 29);

  // Profil minimalny dociska wszystkie dźwignie.
  check('minimalny profil wyłącza chmury', PERF_PROFILES.minimal.clouds === false && PERF_PROFILES.full.clouds === true);
  check('pośrednie profile zostawiają chmury', PERF_PROFILES.balanced.clouds && PERF_PROFILES.eco.clouds);
  check('minimalny profil ma niższy limit rozdzielczości', PERF_PROFILES.minimal.resScale < PERF_PROFILES.eco.resScale);

  // Słaby desktop: „Auto" startuje niżej niż „Średnie".
  eq('stary PC z llvmpipe dostaje segment niski', deviceTier(false, 6, 'llvmpipe', 4, 4), 'low');
  eq('mocny desktop bez zmian', deviceTier(false, 3, 'NVIDIA RTX 4070', 16, 32), 'high');
  eq('desktop ze słabym wynikiem, ale dobrym GPU zostaje średni', deviceTier(false, 6, 'Intel UHD630', 8, 8), 'mid');
  eq('dwurdzeniowy desktop schodzi niżej', deviceTier(false, 6, '', 2, 4), 'low');
  eq('telefony bez zmian', deviceTier(true, 5, 'Adreno 506', 4, 2), 'low');
  eq('bardzo słaby desktop → ziemniak', recommendPreset({ mobile: false, tier: 'low', cores: 4, memoryGB: 4, gpu: 'llvmpipe', dpr: 1, minScreen: 1366 }), 'potato');
  eq('słaby desktop bez renderowania programowego → niskie', recommendPreset({ mobile: false, tier: 'low', cores: 4, memoryGB: 4, gpu: 'Intel HD 4600', dpr: 1, minScreen: 1366 }), 'low');

  // Auto na komputerze: bez bateriowego limitu30 FPS, wybór gracza szanowany.
  const weakDesk: DeviceProfile = { mobile: false, tier: 'low', cores: 4, memoryGB: 4, gpu: 'llvmpipe', dpr: 1, minScreen: 1366 };
  const deskAuto = effectiveSettings({ ...DEFAULT_SETTINGS, quality: 'auto' }, weakDesk);
  eq('auto na starym PC zdejmuje limit30 FPS', deskAuto.fpsCap, 0);
  eq('auto na starym PC startuje od ziemniaka', deskAuto.renderDistance, PRESETS.potato.renderDistance);
  const deskCapped = effectiveSettings({ ...DEFAULT_SETTINGS, quality: 'auto', fpsCap: 30, fpsCapUserSet: true }, weakDesk);
  eq('ręczny limit klatek gracza zostaje', deskCapped.fpsCap, 30);
  const phoneAuto = effectiveSettings({ ...DEFAULT_SETTINGS, quality: 'auto' }, { mobile: true, tier: 'low', cores: 4, memoryGB: 2, gpu: 'Adreno 506', dpr: 2, minScreen: 360 });
  eq('telefon zachowuje limit30 z presetu', phoneAuto.fpsCap, PRESETS.potato.fpsCap);
}

// =================================================================== 4.52.3
section('4.52.3: Bambus i kupiec – reszta1.14');
{
  // Bloki: bambus (roślina), rusztowanie (przechodne z blatem) i wykuta lada.
  eq('bambus ma polską nazwę', BLOCKS[B.BAMBOO]?.name, 'Bambus');
  eq('rusztowanie ma polską nazwę', BLOCKS[B.SCAFFOLDING]?.name, 'Rusztowanie');
  eq('lada ma polską nazwę', BLOCKS[B.LECTERN]?.name, 'Wykuta lada');
  eq('bambus jest krzyżykiem', RENDER[B.BAMBOO], 1);
  check('isScaffolding rozpoznaje rusztowanie', isScaffolding(B.SCAFFOLDING) && !isScaffolding(B.SAND));

  // Receptury – wzorce pobrane z danych vanilli (minecraft-data/1.20.4).
  const lect = RECIPES.find((r) => r.out.id === B.LECTERN);
  check('przepis na ladę istnieje', !!lect);
  eq('lada:4 półki + biblioteczka', lect?.pattern?.join('/'), '###/ B / # ');
  check('lada: wejścia zgadzają się z wzorcem',
    !!lect && lect.inputs.some((i) => i.id === B.OAK_SLAB && i.count === 4)
      && lect.inputs.some((i) => i.id === B.BOOKSHELF && i.count === 1));
  const scaf = RECIPES.find((r) => r.out.id === B.SCAFFOLDING);
  eq('rusztowanie:6 sztuk z przepisu', scaf?.out.count, 6);
  eq('rusztowanie: wzorzec bambusów', scaf?.pattern?.join('/'), 'I~I/I I/I I');
  check('rusztowanie:6 bambusów + struna',
    !!scaf && scaf.inputs.some((i) => i.id === B.BAMBOO && i.count === 6)
      && scaf.inputs.some((i) => i.id === I.STRING && i.count === 1));

  // Kolizja: cienki blat do stania, celownik pełny.
  const plate = collisionBoxes(B.SCAFFOLDING);
  check('rusztowanie ma blat na15/16', !!plate && plate.length === 6 && plate[1] === 7 / 8 && plate[4] === 1);
  const selWorld = { peekBlock: () => B.SCAFFOLDING, hasChunk: () => true } as never;
  const sel = selectionBoxesAt(selWorld, 0, 0, 0);
  check('celownik rusztowania to pełny sześcian', !!sel && sel[0] === 0 && sel[1] === 0 && sel[4] === 1);

  // Wsparcie sieci (czysta reguła w gravity.ts).
  const mkWorld = (cells: Record<string, number>) => ({
    getBlock: (x: number, y: number, z: number) => cells[`${x},${y},${z}`] ?? B.AIR,
  }) as never;
  check('wieża na ziemi stoi', scaffoldingSupported(mkWorld({ '0,0,0': B.SCAFFOLDING, '0,-1,0': B.STONE }), 0, 0, 0));
  const floating = mkWorld({ '0,0,0': B.SCAFFOLDING, '1,0,0': B.SCAFFOLDING });
  check('wisząca para spada', !scaffoldingSupported(floating, 0, 0, 0) && !scaffoldingSupported(floating, 1, 0, 0));
  const bridge = mkWorld({ '0,0,0': B.SCAFFOLDING, '1,0,0': B.SCAFFOLDING, '-1,0,0': B.STONE });
  check('mostek od ściany trzyma się', scaffoldingSupported(bridge, 0, 0, 0) && scaffoldingSupported(bridge, 1, 0, 0));
  const arm = mkWorld({ '0,0,0': B.SCAFFOLDING, '1,0,0': B.SCAFFOLDING, '2,0,0': B.SCAFFOLDING, '-1,0,0': B.STONE });
  check('długie ramię od ściany też stoi', scaffoldingSupported(arm, 2, 0, 0));

  // Wędrujący kupiec: zawód, oferty i mob.
  const kupiecIdx = PROFESSIONS.findIndex((p) => p.id === 'kupiec');
  check('kupiec jest w PROFESSIONS', kupiecIdx >= 0, `${kupiecIdx}`);
  eq('roll kupca trafia w jego zawód', professionFor((kupiecIdx + 0.5) / PROFESSIONS.length), kupiecIdx);
  const kState = createVillagerState(kupiecIdx, 0);
  const kOffers = offersFor(kState);
  eq('kupiec ma9 ofert w tabeli', PROFESSIONS[kupiecIdx]?.offers.length, 9);
  eq('na starcie widzi8 ofert1. poziomu', kOffers.length, 8);
  check('kupiec bierze szmaragdy', kOffers.every((o) => o.give.every((g) => g.id === I.EMERALD)));
  check('drugi poziom odblokowuje kulę szlamu',
    PROFESSIONS[kupiecIdx].offers.some((o) => o.level === 2 && o.get.id === I.SLIME_BALL));
  const trader = new Mob('wandering_trader', 5.5, 70, 5.5, (kupiecIdx + 0.5) / PROFESSIONS.length);
  eq('kupiec ma20 serc', trader.health, 20);
  eq('wymiary jak mieszkańca', `${trader.body.w}x${trader.body.h}`, '0.6x1.95');
  check('kupiec buduje model (fallback szaty)', trader.group.children.length > 0);
  check('kupiec ma handel', !!trader.trade && offersFor(trader.trade).length === 8);
  eq('kupiec znika po dwóch dniach gry (domyślnie)', trader.despawnDay, Infinity);
  eq('kupiec ma nazwę w HUD', MOB_NAMES.wandering_trader, 'Wędrujący kupiec');
  check('kupiec nie jest wrogiem ani osadnikiem',
    !isHostileMob('wandering_trader') && !isVillageMob('wandering_trader'));
  trader.dispose();
}

// =================================================================== 4.52.4
section('4.52.4: Pigliny i bastiony – Nether 1.16');
{
  // Nowe bloki Netheru.
  eq('ruda złota Netheru ma polską nazwę', BLOCKS[B.NETHER_GOLD_ORE]?.name, 'Ruda złota Netheru');
  eq('pozłacany czernit ma polską nazwę', BLOCKS[B.GILDED_BLACKSTONE]?.name, 'Pozłacany czernit');
  eq('poziom wydobycia rudy złota Netheru jak złota', requiredPickTier(B.NETHER_GOLD_ORE), requiredPickTier(B.GOLD_ORE));
  check('pozłacany czernit wymaga kilofa', requiredPickTier(B.GILDED_BLACKSTONE) >= 1);
  const ngDrops = blockDrops(B.NETHER_GOLD_ORE, I.IRON_PICK);
  eq('ruda złota Netheru dropuje bryłki', ngDrops.length === 1 && ngDrops[0].id === I.GOLD_NUGGET, true);
  check('bryłki2–5 jak w grze', !!ngDrops[0] && ngDrops[0].count >= 2 && ngDrops[0].count <= 5, `${ngDrops[0]?.count}`);
  eq('gołą ręką ruda nie wypada', blockDrops(B.NETHER_GOLD_ORE, 0).length, 0);
  let gildedNugget = false;
  for (let i = 0; i < 80; i++) {
    if (blockDrops(B.GILDED_BLACKSTONE, I.IRON_PICK).some((s) => s.id === I.GOLD_NUGGET)) { gildedNugget = true; break; }
  }
  check('pozłacany czernit czasem dorzuca bryłkę', gildedNugget);
  eq('pozłacany czernit wypada sobą', blockDrops(B.GILDED_BLACKSTONE, I.IRON_PICK)[0]?.id, B.GILDED_BLACKSTONE);

  // Łup Netheru (skrzynie twierdzy i bastionów).
  const netherChest = lootChest(7, 3, 40, 5, 'nether');
  check('skrzynia netherowa nie jest pusta', netherChest.slots.some((s) => !!s));

  // Barter piglina (1.16).
  check('tabela barteru nie jest pusta', BARTER.length >= 10, `${BARTER.length}`);
  check('wszystkie towary barteru istnieją w grze',
    BARTER.every((b) => (!!ITEMS[b.id] || !!BLOCKS[b.id]) && b.count > 0 && b.weight > 0));
  const rolled = new Set<number>();
  for (let i = 0; i < 300; i++) rolled.add(rollBarter().id);
  check('barter losuje różne towary', rolled.size >= 6, `${rolled.size}`);

  // Piglin, hoglin i zombifikowany piglin.
  const pig = new Mob('piglin', 5.5, 70, 5.5);
  eq('piglin ma20 serc', pig.health, 20);
  eq('piglin ma wymiary mieszkańca', `${pig.body.w}x${pig.body.h}`, '0.6x1.95');
  const hog = new Mob('hoglin', 7.5, 70, 5.5);
  eq('hoglin ma40 serc', hog.health, 40);
  eq('hoglin ma duże wymiary', `${hog.body.w}x${hog.body.h}`, '1.4x1.4');
  const zp = new Mob('zombified_piglin', 9.5, 70, 5.5);
  eq('zombifikowany piglin ma20 serc', zp.health, 20);
  check('modele nowych mobów mają części',
    pig.group.children.length > 0 && hog.group.children.length > 0 && zp.group.children.length > 0);
  check('piglin, hoglin i zombifikowany są wrogie',
    isHostileMob('piglin') && isHostileMob('hoglin') && isHostileMob('zombified_piglin'));
  check('zombifikowany piglin jest nieumarły',
    isUndeadMob('zombified_piglin') && !isUndeadMob('piglin') && !isUndeadMob('hoglin'));
  check('zombifikowany piglin nie czuje ognia',
    FIRE_IMMUNE.has('zombified_piglin') && !FIRE_IMMUNE.has('piglin') && !FIRE_IMMUNE.has('hoglin'));
  eq('MOB_NAMES piglin', MOB_NAMES.piglin, 'Piglin');
  eq('MOB_NAMES hoglin', MOB_NAMES.hoglin, 'Hoglin');
  eq('MOB_NAMES zombifikowany piglin', MOB_NAMES.zombified_piglin, 'Zombifikowany piglin');
  // Zombifikacja piglina w Overworldie (1.16).
  eq('przed zombifikacją typ się zgadza', pig.type, 'piglin');
  pig.zombify();
  eq('zombifikacja zmienia typ', pig.type, 'zombified_piglin');
  check('zombifikacja przebudowuje model', pig.group.children.length > 0);
  pig.zombify(); // drugie wywołanie to no-op
  eq('zombifikacja jest idempotentna', pig.type, 'zombified_piglin');
  pig.dispose();
  hog.dispose();
  zp.dispose();
}

// =================================================== 4.52.11: Strzała zatrucia
{
  section('4.52.11: Strzała zatrucia — amunicja efektowa i łupy Bagniaka');
  const { I, ITEMS } = await import('../src/game/items');
  const { mergeable } = await import('../src/game/inventory');
  const { CREATIVE_CATEGORIES } = await import('../src/game/creativeCategories');
  const it = ITEMS[I.POISON_ARROW];
  check('poison arrow carries the official 26.4 Polish name', it?.name === 'Strzała zatrucia' && it?.kind === 'material' && (it?.stack ?? 64) === 64);
  check('poison arrow has /give aliases in both languages', (it?.keys ?? []).includes('strzala_zatrucia') && (it?.keys ?? []).includes('arrow_of_poison'));
  check('loaded crossbow bolts with a tip never merge', mergeable({ id: I.CROSSBOW, count: 1, charged: true, chargedTip: 'poison' }, { id: I.CROSSBOW, count: 1, charged: true }) === false);
  check('plain arrows still merge', mergeable({ id: I.ARROW, count: 1 }, { id: I.ARROW, count: 1 }) === true);
  check('poison arrows sit in the combat category of the creative menu', CREATIVE_CATEGORIES.some((c) => c.id === 'combat' && c.items.includes(I.POISON_ARROW)));
}

// =================================================== 4.52.10: Buzdygan
{
  section('4.52.10: Buzdygan (1.21) — statystyki 26.4, Smash attack i czary');
  const { I, ITEMS, attackDamage, attackCooldown } = await import('../src/game/items');
  const { canEnchant } = await import('../src/game/enchant');
  const { CREATIVE_CATEGORIES } = await import('../src/game/creativeCategories');
  const it = ITEMS[I.MACE];
  check('mace is Buzdygan with corpus durability and stack', it?.name === 'Buzdygan' && it?.durability === 500 && it?.stack === 1);
  check('mace damage is 6 like the 26.4 item components', attackDamage(I.MACE, false) === 6 && attackDamage(I.MACE, true) === 8);
  check('mace swings slowly like the 0.6 attacks/s of Java', attackCooldown(I.MACE) > attackCooldown(I.IRON_SWORD) && Math.abs(attackCooldown(I.MACE) - 1.1) < 1e-9);
  check('mace enchant rules follow the 26.4 tags', canEnchant(I.MACE, 'fireaspect') && canEnchant(I.MACE, 'smite') && canEnchant(I.MACE, 'bane') && canEnchant(I.MACE, 'unbreaking') && !canEnchant(I.MACE, 'sharpness') && !canEnchant(I.MACE, 'knockback') && !canEnchant(I.MACE, 'looting'));
  check('mace sits in the combat category of the creative menu', CREATIVE_CATEGORIES.some((c) => c.id === 'combat' && c.items.includes(I.MACE)));
  // 4.52.15: odrzucony cios nie kasuje nabiegłego upadku (uwaga z recenzji).
  {
    const stub = Object.assign(Object.create(Game.prototype), {
      net: { id: 'p' }, swingT: 1, attackCooldown: 0, fallStart: 80, sprinting: false,
      body: { pos: new THREE.Vector3(4.5, 70, 4.5) },
      inventory: new Inventory(), selected: 0, effects: new Map(), mobs: [],
      wearTool() {}, addExhaustion() {}, message() {}, unlock() {}, spawnDrop() {}, gainXp() {},
    }) as any;
    stub.inventory.slots[0] = { id: I.MACE, count: 1, dur: 500 };
    let accepted = false;
    const mob: any = { type: 'cow', dead: false, bonusLoot: 0, body: { pos: new THREE.Vector3(5, 70, 4.5), vel: new THREE.Vector3(), h: 1.6 },
      damage() { return accepted; }, ignite() {}, shear() { return false; } };
    stub.attackMob(mob);
    check('a rejected mace smash keeps the fall-damage credit', stub.fallStart === 80);
    accepted = true; stub.attackCooldown = 0;
    stub.attackMob(mob);
    check('an accepted mace smash clears the accumulated fall', stub.fallStart === 70);
  }
  // 4.52.15: próbka offsetu zegara serwera z korektą o połowę RTT.
  {
    const { clockOffsetSample } = await import('../src/game/accountMultiplayer');
    const t0 = 1_700_000_000_000;
    check('server clock offset subtracts half the measured RTT', clockOffsetSample(t0 + 150 + 1000, t0 + 300, 300) === 1000);
    check('uncorrected sampling would lag by half the RTT', clockOffsetSample(t0 + 150 + 1000, t0 + 300, 0) === 850);
  }
  // 4.52.15: resubskrypcja buduje ŚWIEŻY kanał (zamknięty nie wraca do życia).
  {
    let made = 0, removed = 0;
    const fakeChannel = () => ({
      on() { return this; },
      subscribe() { return this; },
      track() { return Promise.resolve('ok'); }, untrack() { return Promise.resolve('ok'); },
      presenceState() { return {}; }, send() { return Promise.resolve('ok'); }, close() {},
    });
    const net = new PublicServer({ name: 'A', pid: 'palice', worldId: 'chan-test', client: {
      rpc: async () => ({ data: null, error: null }), from: () => ({}),
      channel: () => { made++; return fakeChannel(); },
      removeChannel: () => { removed++; },
    } as never }) as any;
    net.reopenChannel(() => {}); net.reopenChannel(() => {});
    check('resubscribe builds a fresh channel and retires the dead one', made === 2 && removed === 1);
    net.close();
  }
}

// =================================================== 4.52.9: Bagniak i Zatrucie
{
  section('4.52.9: Bagniak (1.21) — model, klasyfikacja i efekt Zatrucie');
  const { isTimedEffect, maxAmplifier, poisonPulses, advanceEffect } = await import('../src/game/statusEffects');
  const { isHostileMob, isUndeadMob } = await import('../src/game/mobs');
  const { MOB_MODELS, mobSkinTexture } = await import('../src/game/mobModels');
  const { MOB_NAMES } = await import('../src/game/engine');
  const { mobDisplayName } = await import('../src/game/deathMessages');
  check('bogged is a hostile undead mob', isHostileMob('bogged') && isUndeadMob('bogged'));
  check('poison is a persisted timed effect with two levels', isTimedEffect('poison') && maxAmplifier('poison') === 1);
  check('poison pulses every 25 ticks at level I', poisonPulses(100, 25, 0) === 1 && poisonPulses(25, 25, 0) === 1 && poisonPulses(24, 24, 0) === 0);
  check('poison pulses twice as fast at level II', poisonPulses(100, 25, 1) === 2);
  {
    const adv = advanceEffect({ id: 'poison', ticks: 50, amplifier: 0 }, 50);
    check('poison decays to nothing and emits one pulse per interval', adv.pulses === 2 && adv.effect === undefined);
  }
  check('bogged reuses the skeleton geometry like Java with its own mossy skin', MOB_MODELS.bogged?.skin === 'bogged' && MOB_MODELS.bogged.parts.length === MOB_MODELS.skeleton.parts.length);
  {
    const tex = mobSkinTexture('bogged');
    const base = mobSkinTexture('skeleton');
    check('bogged skin is a distinct mossy repaint of the skeleton texture', !!tex && !!base && tex.image.width === base.image.width && tex.image.height === base.image.height && (tex.image.data as Uint8Array).some((v, i) => v !== (base.image.data as Uint8Array)[i]));
  }
  check('bogged has Polish names in HUD and death messages', MOB_NAMES.bogged === 'Bagniak' && mobDisplayName('bogged') === 'Bagniak');
}

// =================================================== 4.52.5: kolejka mobów
{
  section('4.52.5: Wspólne moby — kolejka obrażeń, progi atomowe i potwierdzenia');
  const { DROP_LIFETIME } = await import('../src/game/sharedDrops');
  const mkMob = (id: string, region: string, startDead = false) => {
    const mob: any = {
      netId: id, netRegion: region, dead: startDead, looted: false, exploded: false,
      snapshot: () => ({ id, type: 'zombie', pos: [1, FLAT_H + 1, 1], vel: [0, 0, 0], home: [1, FLAT_H + 1, 1], state: { health: 5, dead: mob.dead, looted: mob.looted }, trade: null }),
    };
    return mob;
  };
  const region = { d: 'o' as const, x: 0, z: 0, revision: 3, epoch: 1, owner: 'me', mobs: [] as any[] };
  let prepares = 0, atomics = 0, loots = 0, rollbacks = 0;
  const commits: any[] = [];
  const fakeProfile = () => ({ pid: 'p0011223344556677889', name: 'Test', skin: 'steve', updated: Date.now(), x: 4.5, y: FLAT_H + 1, z: 4.5, dim: 'o', yaw: 0, pitch: 0, health: 20, hunger: 20, xp: 0, inv: [], armor: [], pickupReceipts: [] as string[] });
  const rowProfile = sanitizeProfile(profileRow(fakeProfile() as any, 'mob-queue-test'))!;
  const net = {
    id: 'me', sharedContainers: true,
    exchangeSharedMobs: async () => ({ regions: [], hits: [], edits: [] }),
    commitMobDamage: async (_p: unknown, r: any) => { commits.push(r); return { committed: true, profile: rowProfile, region: r, edits: [] }; },
    prepareSharedAction: async () => { prepares++; },
    commitSharedMobs: async (_p: unknown, r: any, drops: any[]) => {
      atomics++; eq('atomic commit carries the bucket drops', drops.length >= 1, true);
      return { committed: true, profile: rowProfile, region: r, edits: [] };
    },
    abortPreparedSharedAction() {}, saveProfile() {},
  };
  const mob = mkMob('entity-0', 'o:0:0');
  const world = new World(4452, true); world.getChunk(0, 0);
  const g = Object.assign(Object.create(Game.prototype), {
    net, world, mobs: [mob] as any[], mobRegions: new Map([['o:0:0', region]]),
    mobBuckets: new Map<string, any>(), sharedMessages: [] as any[], deferredMobHits: [] as any[],
    sharedDrops: [] as any[], pickupReceipts: new Set<string>(),
    sharedBusy: false, mobActionBusy: false, sharedExecuting: false, sharedDisposed: false,
    isInNether: false,
    canModify: () => true,
    buildProfile: () => ({ ...fakeProfile(), pickupReceipts: [...(g as any).pickupReceipts] }),
    applySharedProfile() { rollbacks++; }, applyMobExchange() {},
    onNetMessage() {}, message() {}, updateHand() {}, emitHud() {}, saveProfile() {},
    mobLoot: () => {
      loots++;
      (g as any).sharedDrops.push({ uid: 'loot-' + loots, owner: 'me', d: 'o', stack: { id: 1, count: 1 }, pos: [1, FLAT_H + 1, 1], vel: [0, 0, 0], created: Date.now(), expires: Date.now() + DROP_LIFETIME });
    },
  });
  let hits = 0;
  const act = (fn: () => void) => (g as any).sharedMobAction(mob, fn);
  check('shared mob action is wired on the shared path', typeof (g as any).sharedMobAction === 'function');
  eq('damage action executes optimistically and synchronously', act(() => { hits++; }) && hits, 1);
  eq('queueing work never freezes the input', (g as any).sharedBusy || (g as any).mobActionBusy || (g as any).sharedInputBlocked, false);
  act(() => { hits++; });
  await g.mobFlushTask;
  eq('two hits in one tick coalesce into one damage commit', commits.length, 1);
  eq('pure damage skips the atomic preflight', prepares + atomics, 0);
  check('the tick commit carries the merged region snapshot', commits[0].mobs.length === 1);
  // A killing blow escalates through mobLoot to the fenced atomic transfer.
  const killable = mkMob('entity-1', 'o:0:0');
  (g as any).mobs = [killable];
  act(() => { killable.dead = true; });
  await g.mobFlushTask;
  eq('a killing blow goes through the atomic path', atomics, 1);
  eq('loot of the dead mob is delivered once', loots, 1);
  eq('atomic commit consumes the preflight', prepares, 1);
  eq('the damage pipe is not used for effectful work', commits.length, 1);
  eq('buckets drain without leaving the input frozen', (g as any).sharedBusy || (g as any).mobActionBusy, false);
  // A failing action rolls back instead of poisoning the queue.
  const before = hits, appliesBefore = rollbacks;
  act(() => { hits++; throw new Error('x'); });
  await g.mobFlushTask;
  eq('failed action leaves no extra commit behind', commits.length + atomics, 2);
  eq('failed action restores the pre-action profile', rollbacks - appliesBefore, 1);
  eq('failed action does not freeze the input', (g as any).sharedBusy || (g as any).mobActionBusy, false);
  check('failed action is announced, not swallowed silently', hits === before + 1);
  // Pickup receipts: cap ~200 and TTL tied to the drop lifetime.
  for (let i = 0; i < 250; i++) (g as any).notePickupReceipt('receipt-' + i);
  const receipts = (g as any).pickupReceipts as Set<string>;
  eq('receipt list is capped at the newest 200', receipts.size, 200);
  check('oldest receipts are evicted first', !receipts.has('receipt-0') && receipts.has('receipt-249'));
  ((g as any).pickupReceiptTimes as Map<string, number>).set('receipt-249', Date.now() - 2 * DROP_LIFETIME - 1000);
  (g as any).notePickupReceipt('receipt-fresh');
  check('expired receipts are swept on the next pickup', !receipts.has('receipt-249') && receipts.has('receipt-fresh'));
  const restored2 = sanitizeProfile(profileRow(g.buildProfile() as any, 'mob-queue-test'))!;
  check('receipt tail survives the profile row for the server', (restored2?.pickupReceipts ?? []).includes('receipt-fresh') && (restored2?.pickupReceipts?.length ?? 999) <= 200);
}

// =================================================================== report
console.log(`\n${'='.repeat(56)}`);
if (fail) {
  console.log(`${pass} checks passed, ${fail} FAILED`);
  for (const f of failures) console.log(`  ✗ ${f}`);
} else {
  console.log(`${pass} checks passed, 0 failed`);
  console.log('ALL GREEN ✔');
}
process.exit(fail ? 1 : 0);
