import { EntityLighting } from './entityLighting';
import { BlobShadowSystem, type ShadowCaster } from './shadows';
import { VoxelCloudLayer } from './clouds3d';
import { BiomeTintField } from './biomeMap';
import { HeldLightField } from './heldLightField';
import { blastExposure } from './blast';
import { officialBlockAtlas, isOfficialTile } from './packArt';
import { MobMotion, mobAreaLoaded, mobFits, mobNeighbours } from './mobMotion';
import { portraitGameplayBlocked } from '../utils/screen';
import { trapdoorItemGeometry } from './trapdoorItem';
import { hasReferenceItemDisplay, applyReferenceItemDisplay, referenceGroundOffset } from './blockItemDisplay';
import { CloudMotion } from './sky';
import { bedItemGeometry, createBedItemMaterial } from './bedItem';
import { itemBox, itemCrop } from './itemShape';
import { spriteItemGeometry, spritePixelsGeometry } from './spriteItem';
import { MOB_REGION_SIZE, mobRegionKey, type MobRegion, type MobUpdate, type MobExchange, type MobHit } from './sharedMobs';
import type { SharedChest, ChestRef } from './sharedState';
import ChunkMeshWorker from './chunkMesh.worker?worker&inline';
import { AsyncMesher } from './asyncMesher';
import { ChunkWorkBudget, chunkWorkLimits } from './chunkWork';
import { FrameTimes, type FrameReport } from './frameTimes';
import { hotbarScroll, attackRecharge, notificationDuration } from './optionRules';
import { cleanStatus, isTimedEffect, maxAmplifier, effectClock, mergeEffect, advanceEffect, type SavedEffect, type StatusSnapshot } from './statusEffects';
import { landingDamage } from './landing';
import { advanceMining, miningIdentity } from './mining';
import { upperHalf } from './buildingShapes';
import { chestLidAngle } from './chestModel';
import { railPlacement, railBase } from './rails';
import { spawnMinecart as createMinecart, stepMinecart, createProjectileMesh, disposeMinecartMesh, BeaconBeamManager, type MinecartEntity, type ThrownProjectile, type ProjectileKind } from './minecart';
import { spawnBoat as createBoat, stepBoat, disposeBoatMesh, type BoatEntity } from './boat';
import { smoothAlpha, movementFov, mousePitch, damageRoll } from './cameraEffects';
import { lightFire } from './fire';
import { isFire, isWater, waterHeight } from './blocks';
import { submerged, waterCurrent } from './water';
import { FirstPersonView } from './firstPersonView';
import { ArmorVisual } from './armorVisual';
import { foodState, exhaust, eat, foodClockDelta } from './hunger';
import { playerRay, validCombat } from './playerCombat';
import { cleanDrop, DROP_LIFETIME, validVector, type SharedDrop } from './sharedDrops';
import { nearestStructure, structureKindFromName, STRUCTURE_LABELS } from './structures';
import { explorationLootKind } from './explorationLoot';
import * as THREE from 'three';
import { World, CS, CH, SEA, plantTree, chestLidGeometry, closedChestGeometry, buildingBlockGeometry, type Biome, type Chunk } from './world';
import { hardwareHint, shouldRestoreTouch, type HardwareKind, type InputKind } from '../utils/input';
import { B, BLOCKS, isRail, isFurnace, isFurnaceBlock, furnaceFacing, furnaceIdFor, furnaceFacingForYaw, furnaceCapCorner, IS_SOLID, RENDER, collisionBoxesAt, selectionBoxesAt, isFence, tileFor, isDoor, isDoorOpen, isDoorTop, isLadder, isTrap, isTrapOpen, isTrapTop, trapFacing, trapIdFor, doorFacing, doorHinge, doorPair, facingFromNormal, isStairs, stairsId, buildingItem, isSlab, isSlabTop, slabBase, slabDouble, isSlabDouble, isPiston, isPressurePlate, isPressurePlateOn, isBed, isBedHead, bedFacing, bedPart, isChestBlock, isStorageBlock, isLootChest, chestFacing, chestIdFor, chestFacingTowards, chestLeftDir } from './blocks';
import { tickRedstone, toggleLever as rsToggleLever, pressButton as rsPressButton, tryLightPortalAt, isPoweredRailActive, tryActivateEndPortal, beaconPyramidTier } from './redstone';
import { biteDelay, cookedOf, isFishStack, rollCatch, BITE_WINDOW, PATIENCE } from './fishing';
import { anvilKey, anvilResult, cleanItemName, emptyAnvil, type AnvilResult, type AnvilState } from './anvil';
import {
  BREWING_INGREDIENTS, HEAL_AMOUNT, SPEED_FACTOR, STRENGTH_DAMAGE, POTIONS,
  brewingKey, emptyBrewing, cleanBrewing, tickBrewing,
  type BrewingState, type PotionEffectId,
} from './brewing';
import { getAtlas, tileUV, tileUVInset, tileUVRect, AVG_COLOR, ATLAS_ROWS, ATLAS_TILES } from './textures';
import { autoJumpAhead, stepBody, aabbIntersectsBlock, slimeBounce, type Body } from './physics';
import { fallPath, isFallBreaker, isCrushable, isFallingBlock, isPassableForFall, scaffoldingSupported } from './gravity';
import { findUnsupportedNeighbors } from './support';
import { isFarmland, isHydrated, updateFarmland } from './farmland';
import { FrameGovernor, drawDistanceChunks, drDropFps, drRaiseFps, entityTickInterval, lodRange, lodStepFor, profileResScale, sortChunkOffsets, type PerfProfile } from './perf';
import { LOD_TILE, buildLodTile, lodRing } from './lod';
import { Mob, mobVariantForBiome, isHostileMob, isUndeadMob, isArthropodMob, type MobType } from './mobs';

const GREY: readonly number[] = [90, 90, 90];

/** 2.8.2: prędkość wiatru dla chmur w jednostkach świata na sekundę. */
const CLOUD_SPEED = 6.5;
/** 2.14: zasięg auto-bicia – tyle samo, ile ręczny cios (3,5 klocka + promień moba). */
const AUTO_ATTACK_RANGE = 3.5;

/** 2.8.1: przedmioty, które świecą także wtedy, gdy trzyma je gracz. */
const HELD_LIGHT_ITEMS: ReadonlySet<number> = new Set<number>([
  B.TORCH, B.LANTERN, B.SOUL_LANTERN, B.SEA_LANTERN, B.GLOWSTONE, B.CAMPFIRE, B.SHROOMLIGHT, B.REDSTONE_LAMP_ON, B.REDSTONE_TORCH, B.MAGMA,
]);

/** Mobs that attack the player – used for the night/cave spawn cap. */
const HOSTILE_MOBS: ReadonlySet<MobType> = new Set<MobType>(['zombie', 'creeper', 'skeleton', 'bogged', 'spider', 'enderman', 'slime', 'ghast', 'blaze', 'wither_skeleton', 'pillager', 'ravager', 'piglin', 'hoglin', 'zombified_piglin']);
import { Inventory, RECIPES, mergeable, copyStack, type Stack } from './inventory';
import { arraySlots, quickMove, swapSlots, collectStacks, distributeCursor, slotLimit, type StackSlot, type SlotArea, type SlotAction } from './inventoryNavigation';
import { COMMANDS, commandByName, searchCommands } from './commands';
import {
  POS_HZ,
  publicDay,
  publicTime,
  publicWeather,
  type CombatEvent,
  type NetPos,
  type NetEdit,
  type NetLike,
  type NetMessage,
  type NetPlayer,
} from './net';
import { PUBLIC_POS_HZ } from './online';
import { REMOTE_DELAY_LOCAL, REMOTE_DELAY_PUBLIC, RemoteTrack } from './netSmooth';
import { fallbackSkin, loadSkinId, skinById } from './skins';
import { sanitizeProfile, loadPlayerId, spreadSpawn, cleanStacks, type PlayerProfile } from './profile';
import { AVATAR_KINDS, avatarMaterial } from './mobTextures';
import { hasPackSkin, isSlimSkin, playerSkinTexture, skinnedBox, skinnedHat } from './skinArt';
import {
  rollEnchantOptions, countShelves, canAddEnch, addEnch, enchLevel, enchName,
  canEnchant, resolveEnch, ENCHANTS, enchList, wearChance,
  sharpnessDamage, knockbackFactor, powerFactor,
  familyDamage, fireAspectSeconds, punchFactor,
  type EnchOption,
} from './enchant';
import * as Sfx from './audio';
import { patchChunkMaterial, HELD_POWER, type HeldLightState, type SunState } from './lighting';
import { cloudLook, rainFogMix } from './sky';
import { spriteTexture } from './art/spriteTex';
import { buildItemIcons } from './itemIcons';
import {
  ITEMS, I, displayName, isItem, isFood, isPotion, isHoe, canHarvest, miningDamage, miningDurabilityCost, attackDamage, attackCooldown,
  blockDrops, isOre, smeltResult, fuelSeconds, resolveId, stackLimit, pickHint, oreXp, isMusicDisc,
} from './items';
import { type FurnaceState, type FurnaceKind, emptyFurnace, furnaceKey, tickFurnace } from './furnace';
import { type ChestState, chestKey, emptyChest, lootChest, brushLoot } from './chest';
import { achievementById } from './achievements';
import { upsertSave } from './saves';
import { Xp } from './xp';
import { armorPoints, damageAfterArmor, damageAfterEnchantments, armorWear, armorPointWears, usesArmor, type DamageKind, armorSlotOf, ARMOR_SLOT_COUNT } from './armor';
import {
  applyTrade,
  canTrade,
  offersFor,
  professionFor,
  restockIfDue,
  restockIn,
  usesLeft,
  villagerLevel,
  villagerProgress,
  villagerTitle,
  PROFESSIONS,
  createVillagerState,
  rollBarter,
  type TradeBlock,
  type TradeOffer,
  type VillagerState,
} from './trading';
import { villageSpawnSpots, type Village } from './village';
import { raidWaves, raidWaveComp, ringPoint, wavePoints } from './raid';
import { isVillageMob } from './mobs';
import { PlotSignSystem } from './plotSigns';
import { PLOT_SIZE, plotDisplayTitle, plotHasMember } from './plots';
import { cityPlotStart } from './city';
import { LightningSystem } from './lightning';
import { formatDeathMessage, mobDisplayName, type DeathCause } from './deathMessages';
import { CustomSignSystem, type SignLines, type SignRecord } from './signs';
import {
  EnderDragonFight, END_SPAWN, activateEndExitPortal, buildEndIsland,
  buildStrongholdPortalRoom, strongholdLocation,
} from './endDimension';

export type GameMode = 'survival' | 'creative';
export type UIState = 'playing' | 'paused' | 'inventory' | 'chat' | 'dead' | 'furnace' | 'chest' | 'enchant' | 'trade' | 'journal' | 'waypoints' | 'anvil' | 'brewing' | 'plots' | 'sign' | 'stonecutter' | 'smithing' | 'bundle';
/** Exhaustive so a new container cannot accidentally freeze the whole world. */
const SIMULATING_UI: Record<UIState, boolean> = {
  playing: true, paused: false, inventory: true, chat: true, dead: true,
  furnace: true, chest: true, enchant: true, trade: true, journal: false,
  waypoints: false, anvil: true, brewing: true, plots: true, sign: true,
  stonecutter: true, smithing: true, bundle: true,
};
export function worldSimulationActive(ui: UIState, multiplayer = false): boolean {
  return multiplayer || SIMULATING_UI[ui];
}


export interface Waypoint {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  dimension: 'overworld' | 'nether';
  kind?: 'custom' | 'death';
}

/** 2.10: awatar zdalnego gracza w scenie (bloki + sprite z nazwą). */
interface RemoteAvatar {
  armor: ArmorVisual;
  group: THREE.Group;
  figure: THREE.Group;
  /** 2.30: zawias szyi – obraca całą głowę razem z czapką, włosami i oczami. */
  head: THREE.Object3D;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  hand: THREE.Mesh;
  offHand: THREE.Mesh;
  offhandId: number;
  /** 2.30: bufor migawek – ruch jest interpolowany, a nie „doganiany”. */
  track: RemoteTrack;
  yaw: number;
  pitch: number;
  held: number;
  heldId: number;
  offhand: number;
  alive: boolean;
  sneak: boolean;
  sneakBlend: number;
  swingSeq: number;
  swingAnim: number;
  name: string;
  walk: number;
  /** 2.30: wygładzona amplituda kroku (nogi nie przeskakują w miejscu). */
  swing: number;
  /** 2.30: wygładzone pochylenie głowy zdalnego gracza. */
  headPitch: number;
  seen: number;
  /** 2.12: aktualna skórka (żeby nie odtwarzać awatara bez potrzeby). */
  skinId: string;
  /** Floating nametag sprite above avatar (dimmed & depth-tested when sneaking). */
  tag?: THREE.Sprite;
}

export interface HUDState {
  /** 2.10: gracze w sesji (własny wpis pierwszy; puste w trybie solo). */
  players?: NetPlayer[];
  netRole?: 'host' | 'guest' | null;
  /** 2.11: gra na publicznym serwerze (jeden świat dla wszystkich). */
  netPublic?: boolean;
  /** 2.11: ile zmian bloków czeka jeszcze na zapis w serwerze. */
  netSaving?: number;
  hotbar: (Stack | null)[];
  selected: number;
  health: number;
  absorption?: number;
  air: number;
  maxAir: number;
  mode: GameMode;
  fps: number;
  pos: [number, number, number];
  facing: string;
  biome: Biome;
  chunks: number;
  time: number;
  target: string;
  underwater: boolean;
  inLava: boolean;
  flying: boolean;
  debug: boolean;
  attackProgress?: number;
  attackIndicator?: 'crosshair' | 'hotbar' | 'off';
  hurtCount: number;
  mobs: number;
  seed: number;
  messages: { text: string; t: number }[];
  loading: number;
  day: number;
  locked: boolean;
  hunger: number;
  weather: 'clear' | 'rain' | 'thunder';
  toast: { title: string; text: string } | null;
  sprinting: boolean;
  worldName: string;
  worldType: 'normal' | 'flat';
  minimap: boolean;
  heldHint: string | null;
  /** -1 when the bow is idle, otherwise the draw charge 0–1. */
  bow: number;
  /** Experience level (bar above the hotbar). */
  level: number;
  /** 0–1 progress inside the current level. */
  xpFrac: number;
  /** Four equipped armor pieces (head, chest, legs, feet). */
  armor: (Stack | null)[];
  offhand?: Stack | null;
  /** 2.28: profil automatu wydajności (widoczny w debug-HUD). */
  perf: 'minimalny' | 'oszczędny' | 'zrównoważony' | 'pełny';
  /** 2.28: zasięg terenu w oddali w blokach (0 = LOD wyłączony). */
  lodRange: number;
  /** Sum of armor points of the equipped pieces. */
  armorPoints: number;
  /** 1.6: co jest pod celownikiem (mob) – nazwa i wskazówka. */
  mobHint: string | null;
  /** 1.6: opis najbliższej wioski, gdy gracz jest na jej terenie. */
  village: string | null;
  /** 1.6: liczba udanych wymian z mieszkańcami. */
  trades: number;
  /** 2.0: bieżąca skala rozdzielczości (dynamiczna rozdzielczość). */
  resScale: number;
  /** 2.5: czy gra używa wersji dotykowej (podpowiedzi HUD adaptują treść). */
  touch: boolean;
  /** 2.5: chwilowe „cooldown” po wyjściu z blokady kursora (Esc w Chrome). */
  lockCooldown: boolean;
  /** 2.0: czy pokazywać wzmocniony licznik FPS w HUD. */
  showFps: boolean;
  /** 2.0: wywołania rysowania w ostatniej klatce (debug). */
  drawCalls: number;
  frameTimes?: FrameReport;
  mesher?: ReturnType<AsyncMesher['report']>;
  chunkWork?: { attempts: number; ms: number; budgetMs: number };
  /** 2.2: aktywny cel nawigacji w tym wymiarze. */
  waypoint: { name: string; distance: number; direction: string; bearing: number } | null;
  /** 2.3: lorneta w dłoni – pole widzenia jest zwężone. */
  zoom: boolean;
  /** 2.3: stan wędkarstwa: 'idle' | 'cast' | 'waiting' | 'bite'. */
  fishing: 'idle' | 'cast' | 'waiting' | 'bite';
  /** 2.4: aktywne efekty napojów (ikona, nazwa, sekundy pozostałe). */
  effects: { id: string; icon: string; name: string; left: number }[];
  /** 2.19: oczekująca prośba o teleportację (przycisk „Przyjmij”). */
  tpa: { from: string; name: string } | null;
  /** 2.19: wysłana prośba – czekamy na odpowiedź. */
  tpaSent: { name: string } | null;
  /** Claimed plot under the player on public servers (for HUD sign/ownership banner). */
  plot?: {
    title: string;
    owner: string;
    role: 'owner' | 'trusted' | 'other';
    membersCount: number;
  } | null;
  /** F1 toggle: hides the entire HUD and first-person hand. */
  hideHud?: boolean;
  /** F5 camera perspective: 0 = 1st person, 1 = 3rd person back, 2 = 3rd person front. */
  cameraMode?: 0 | 1 | 2;
  /** Exact F3 light levels & target block coords. */
  skyLight?: number;
  blockLight?: number;
  targetCoords?: [number, number, number] | null;
  /** Ender Dragon top boss bar while in The End. */
  bossBar?: { title: string; frac: number } | null;
  /** Horse jump charge bar (0..1) while riding a horse. */
  horseJump?: number | null;
  /** True while riding a horse. */
  riding?: boolean;
}

export interface TradeRow {
  /** Pozycja oferty w liście – podawana do tradeWith(). */
  index: number;
  offer: TradeOffer;
  /** Ile wymian zostało do wyczerpania zapasów. */
  left: number;
  max: number;
  blocked: 'ok' | 'uses' | 'items' | 'space';
}

export interface SaveData {
  seed: number;
  mode: GameMode;
  mods: Record<string, number[]>;
  pos: [number, number, number];
  yaw: number;
  pitch: number;
  inv: (Stack | null)[];
  offhand?: Stack | null;
  time: number;
  health: number;
  status?: StatusSnapshot;
  day: number;
  id?: string;
  name?: string;
  worldType?: 'normal' | 'flat';
  updated?: number;
  hunger?: number;
  saturation?: number;
  exhaustion?: number;
  spawn?: [number, number, number];
  furnaces?: FurnaceState[];
  chests?: ChestState[];
  unlocked?: string[];
  signs?: SignRecord[];
  weather?: 'clear' | 'rain' | 'thunder';
  xp?: number;
  armor?: (Stack | null)[];
  /** 1.6: licznik wymian (osiągnięcie „Kupiec”). */
  trades?: number;
  /** 1.8: modyfikacje bloków w Netherze – osobny wymiar, osobny zapis. */
  netherMods?: Record<string, number[]>;
  /** 1.8: czy zapis jest w środku Netheru. */
  isInNether?: boolean;
  /** 1.8: powrót do nadświatu – pozycja portalu, przez który gracz wszedł. */
  portalExit?: [number, number, number];
  /** 2.2: własne punkty nawigacyjne i aktualnie śledzony punkt. */
  waypoints?: Waypoint[];
  activeWaypointId?: string | null;
  /** 2.3: zawartość kowadeł (scalanie i przemianowywanie narzędzi). */
  anvils?: AnvilState[];
  /** 2.3: ile ryb udało się złowić (osiągnięcie „Wędkarz”). */
  fishCaught?: number;
  /** 2.4: zawartość statywów alchemicznych (fiolki, składnik, paliwo). */
  brewings?: BrewingState[];
  /** 2.4: wypiłe typy napojów (osiągnięcie „Mistrz eliksirów”). */
  potionsDrunk?: number[];
}

export const SAVE_KEY = 'blockcraft-save-v1';

/** 2.4: ikona i nazwa wzmocnienia dla HUD-u (klucz = PotionEffectId bez 'none'). */
const EFFECT_META: Record<Exclude<PotionEffectId, 'none'>, { icon: string; name: string }> = {
  heal: { icon: '❤', name: 'Leczenie' },
  fire: { icon: '🔥', name: 'Ognioodporność' },
  speed: { icon: '🏃', name: 'Szybkość' },
  night: { icon: '👁', name: 'Noktowizja' },
  strength: { icon: '💪', name: 'Siła' },
  regen: { icon: '✚', name: 'Regeneracja' },
  absorption: { icon: '♥', name: 'Absorpcja' },
  wither: { icon: '☠', name: 'Zaraza' },
  poison: { icon: '🧪', name: 'Zatrucie' },
  hunger: { icon: '🍖', name: 'Głód' },
  bad_omen: { icon: '👹', name: 'Zły Omen' },
  hero: { icon: '🏆', name: 'Bohater Wioski' },
  darkness: { icon: '🌑', name: 'Ciemność' },
};

/** Polskie nazwy mobów – używane w podpowiedzi pod celownikiem. */
export const MOB_NAMES: Record<MobType, string> = {
  pig: 'Świnia',
  sheep: 'Owca',
  cow: 'Krowa',
  chicken: 'Kurczak',
  wolf: 'Wilk',
  zombie: 'Zombie',
  creeper: 'Creeper',
  spider: 'Pająk',
  skeleton: 'Szkielet',
  bogged: 'Bagniak',
  villager: 'Mieszkaniec',
  wandering_trader: 'Wędrujący kupiec',
  golem: 'Żelazny golem',
  enderman: 'Enderman',
  slime: 'Slime',
  ghast: 'Ghast',
  horse: 'Koń',
  cat: 'Kot',
  squid: 'Kałamarnica',
  glow_squid: 'Świecąca kałamarnica',
  axolotl: 'Ambystoma',
  goat: 'Koza',
  dolphin: 'Delfin',
  blaze: 'Płomyk',
  wither_skeleton: 'Witherowy szkielet',
  pillager: 'Najeźdźca',
  ravager: 'Ravager',
  piglin: 'Piglin',
  hoglin: 'Hoglin',
  zombified_piglin: 'Zombifikowany piglin',
  warden: 'Warden',
  camel: 'Wielbłąd',
};

/** A sand/gravel block tumbling down until it lands. */
interface FallingBlock {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: number;
  id: number;
  /** 2.25: kratka, z której blok wypadł. */
  x: number;
  z: number;
  /** 2.25: kratka, w której ma wylądować (wyliczona w chwili startu). */
  landY: number;
}

/**
 * Everything that lives in ONE dimension and must never leak into the other:
 * mobs, ground items, arrows, TNT, XP orbs, falling blocks and the redstone
 * timers. Stashed whole (meshes included) when the player uses a portal.
 */
interface DimStash {
  mobs: Mob[];
  drops: DropEntity[];
  arrows: ArrowEntity[];
  tnts: TNTEntity[];
  orbs: { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; value: number; age: number }[];
  falling: FallingBlock[];
  buttons: [string, number][];
  redstone: string[];
}

function emptyStash(): DimStash {
  return { mobs: [], drops: [], arrows: [], tnts: [], orbs: [], falling: [], buttons: [], redstone: [] };
}

/**
 * 2.8: cząstka to lekki rekord (bez własnej siatki). Wszystkie cząstki jednego
 * koloru rysuje JEDEN InstancedMesh, więc eksplozja z 80 cząstek to nadal
 * jedno wywołanie rysowania zamiast osiemdziesięciu osobnych obiektów.
 */
interface Particle {
  p: THREE.Vector3;
  v: THREE.Vector3;
  size: number;
  life: number;
  max: number;
  gravity: number;
  grow: number;
}

interface ParticlePool {
  mesh: THREE.InstancedMesh;
  mat: THREE.MeshBasicMaterial;
  list: Particle[];
  cap: number;
}

interface TNTEntity {
  mesh: THREE.Mesh;
  body: Body;
  fuse: number;
  /** 2.30: kto podpalił ładunek – golem wie, komu oddać za wybuch. */
  owner: Mob | 'player' | null;
}

interface ArrowEntity {
  pvpOwner?: string;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  power: number;
  /** The mob that fired it, or null when the player shot it. */
  from: Mob | null;
  /** Perła Endu: nie rani, tylko teleportuje gracza w miejsce upadku (1.9). */
  pearl?: boolean;
  /** 4.52: Płomień – strzała podpala trafiony cel. */
  fire?: boolean;
  /** 4.52.11: Strzała zatrucia – po trafieniu nakłada Zatrucie. */
  tip?: 'poison';
  /** 4.52: Cios – mnożnik odrzutu nadany przy wystrzale. */
  punch?: number;
  /** 4.52: płomienna kula blazego – leci prosto, bez grawitacji. */
  fireball?: boolean;
}

interface DropEntity {
  shared?: SharedDrop;
  claimAt?: number;
  pickupDelay?: number;
  simulated?: number;
  id: number;
  count: number;
  dur?: number;
  ench?: Record<string, number>;
  name?: string;
  shulker?: (Stack | null)[];
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
}

/** 2.3: spławik wędkarstwa – lekki, tonie w wodzie i czeka na brań. */
interface Bobber {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  /** flying – w locie, rest – leży, water – czeka, bite – brań, reeling – wraca. */
  state: 'flying' | 'rest' | 'water' | 'bite' | 'reeling';
  /** Ile przynęta czeka (s) – po tym czasie woda ją zmywa. */
  wait: number;
  /** Kiedy nadeszła brań – czas oczekiwania na branie (s). */
  biteAt: number;
  /** Ile zostało na branie (s). */
  window: number;
}

export function blockGeometry(id: number): THREE.BufferGeometry {
  if (isTrap(id)) return trapdoorItemGeometry((u,v) => tileUVRect(tileFor(B.TRAP,0), [0,0,16,16], u/16, 1-v/16));
  if (isBed(id)) return bedItemGeometry();
  if (isChestBlock(id)) return closedChestGeometry();
  if (isStairs(id) || isSlab(id)) return buildingBlockGeometry(id);
  if (RENDER[id] === 1) {
    const t = tileFor(id, 0), atlas = officialBlockAtlas();
    let pixels: Uint8Array | null = null;
    if (atlas && isOfficialTile(t)) {
      pixels = new Uint8Array(16 * 16 * 4);
      const ox = (t % 16) * 16, oy = Math.floor(t / 16) * 16;
      for (let y = 0; y < 16; y++) {
        const offset = ((oy + y) * atlas.width + ox) * 4;
        pixels.set(atlas.data.subarray(offset, offset + 16 * 4), y * 16 * 4);
      }
    }
    const g = spritePixelsGeometry(pixels), uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = tileUV(t, uv.getX(i), uv.getY(i));
      uv.setXY(i, u, v);
    }
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    return g;
  }
  const faceMap = [1, 0, 3, 2, 5, 4];
  const shades = [0.62, 0.62, 1, 0.5, 0.8, 0.8];
  // 2.20: kaktus (14/16) i łóżko (9/16) trzymają w ręce ten sam kształt co
  // w świecie – wcześniej w ekwipunku były pełnymi sześcianami.
  // 2.21: w ręce trzymamy ten sam kształt, co w świecie – płot to słupek,
  // pochodnia patyczek, skrzynia korpus 14/16, a lilia to płaski liść.
  const rt = RENDER[id];
  const shape = itemBox(id);
  const inset = rt === 7 ? 1 : 0;
  // 2.21: w ręce bierzemy ten sam wycinek tekstury co model w świecie
  // (latarnia – korpus, statyw – słupek), a nie rozciągnięty kafelek.
  const handCrop = itemCrop(id);
  if (rt === 11 || rt === 6) {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    const planeUv = g.attributes.uv as THREE.BufferAttribute;
    const t = tileFor(id, 0);
    for (let i = 0; i < planeUv.count; i++) {
      const [U, V] = tileUV(t, Math.round(planeUv.getX(i)), Math.round(planeUv.getY(i)));
      planeUv.setXY(i, U, V);
    }
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(planeUv.count * 3).fill(1), 3));
    return g;
  }
  const g = new THREE.BoxGeometry(
    shape ? shape[2] - shape[0] : 1,
    shape ? shape[5] - shape[4] : 1,
    shape ? shape[3] - shape[1] : 1,
  );
  if (shape) {
    g.translate(
      (shape[0] + shape[2]) / 2 - 0.5,
      (shape[4] + shape[5]) / 2 - 0.5,
      (shape[1] + shape[3]) / 2 - 0.5,
    );
  }
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const cols = new Float32Array(uv.count * 3);
  for (let f = 0; f < 6; f++) {
    const tile = tileFor(id, rt === 16 && f < 2 ? 2 : faceMap[f]);
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      let cu = Math.round(uv.getX(i)), cv = Math.round(uv.getY(i));
      if (isFurnace(id) && (faceMap[f] === 2 || faceMap[f] === 3)) {
        const pos = g.attributes.position as THREE.BufferAttribute;
        const corner = furnaceCapCorner(id,faceMap[f],pos.getX(i)+.5,pos.getZ(i)+.5);
        cu = corner & 1; cv = corner >> 1;
      }
      const [U, V] = handCrop
        ? tileUVRect(tile, handCrop, cu, cv)
        : tileUVInset(tile, cu, cv, inset);
      uv.setXY(i, U, V);
      const s = shades[f] * shades[f];
      cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = s;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

/**
 * 2.8.2: bezszwowa tekstura chmur z szumu wartości (fBm).
 *
 * Wcześniejsze „chmury” były losowymi prostokątami w siatce 128×128 – z bliska
 * wyglądały jak piksele, a przy powtarzaniu atlasu zdradzały kafel. Szum
 * wartości z zawijaniem na krawędziach daje miękkie, organiczne kłęby, które
 * łączą się w nieskończoną warstwę.
 */
function makeCloudTexture(size: number, seed: number, coverage: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  let st = seed >>> 0;
  const rnd = () => {
    st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
    return st / 4294967296;
  };
  const octaves = [4, 8, 16, 32];
  const weights = [0.5, 0.28, 0.15, 0.07];
  const grids = octaves.map((n) => {
    const a = new Float32Array(n * n);
    for (let i = 0; i < a.length; i++) a[i] = rnd();
    return a;
  });
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const at = (grid: Float32Array, n: number, x: number, y: number) =>
    grid[(((y % n) + n) % n) * n + (((x % n) + n) % n)];
  const sample = (grid: Float32Array, n: number, x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = smooth(x - x0), fy = smooth(y - y0);
    const a = at(grid, n, x0, y0), b = at(grid, n, x0 + 1, y0);
    const c = at(grid, n, x0, y0 + 1), d = at(grid, n, x0 + 1, y0 + 1);
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0;
      for (let o = 0; o < octaves.length; o++) {
        v += weights[o] * sample(grids[o], octaves[o], (x / size) * octaves[o], (y / size) * octaves[o]);
      }
      const t = Math.max(0, Math.min(1, (v - coverage) / Math.max(0.001, 1 - coverage)));
      const a = Math.min(1, smooth(t) * 1.25);
      const i = (y * size + x) * 4;
      image.data[i] = 255;
      image.data[i + 1] = 255;
      image.data[i + 2] = 255;
      image.data[i + 3] = Math.round(255 * a);
    }
  ctx.putImageData(image, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Miękkie wygaszenie chmur przy horyzoncie – brak widocznej krawędzi planu. */
function makeCloudFade(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, '#d8d8d8');
  g.addColorStop(0.82, '#5a5a5a');
  g.addColorStop(1, '#000000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function makeCanvasTex(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const FACING = ['Północ (-Z)', 'Zachód (-X)', 'Południe (+Z)', 'Wschód (+X)'];

const USE_ITEMS: ReadonlySet<number> = new Set([I.BONE, I.BUCKET, I.WATER_BUCKET, I.LAVA_BUCKET, I.MILK_BUCKET, I.SHEARS, I.BOTTLE, I.FLINT_STEEL, I.SEEDS, I.BOW, I.FISHING_ROD, I.SPYGLASS, I.ENDER_PEARL, I.EYE_OF_ENDER, I.REDSTONE, I.SADDLE, I.RAW_FISH, I.RAW_SALMON, I.APPLE, I.WHEAT, I.MINECART, I.BOAT, I.FIREWORK_ROCKET, I.SNOWBALL, I.EGG, I.CROSSBOW, I.TRIDENT, I.MUSIC_DISC_CAT, I.MUSIC_DISC_STAL, I.MUSIC_DISC_PIGSTEP]);
// Stateful ranged/zoom actions use the main hand; F always transfers them.
const MAIN_HAND_USE_ITEMS: ReadonlySet<number> = new Set([I.BOW, I.FISHING_ROD, I.SPYGLASS]);

export class Game {
  container: HTMLElement;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  world: World;
  /** Nadświat – zawsze tickuje i zapisuje się niezależnie od tego, gdzie jest gracz. */
  homeWorld: World;
  /** Nether – osobny wymiar z własnymi chunkami i modyfikacjami. */
  netherWorld: World;
  /** The End – wymiar Kresu ze Smokiem Kresu i obsydianowymi filarami. */
  endWorld: World | null = null;
  /** Powrót: pozycja (stopy) portalu w nadświanie, przez który gracz wszedł. */
  portalExit: [number, number, number] | null = null;
  /** Obiekty odłożone na czas pobytu w drugim wymiarze. */
  private dimStash = { home: emptyStash(), nether: emptyStash(), end: emptyStash() };
  mode: GameMode;
  ui: UIState = 'paused';
  orientationBlocked = false;
  inventory = new Inventory();
  selected = 0;
  icons: Record<number, string>;
  craftingTable = false;
  renderDistance = 6;
  sensitivity = 1;
  fovBase = 72;
  invertMouse = false;
  brightness = { value: .5 };
  fovEffects = 1;
  damageTilt = 1;

  // ——— 2.0: automat graficzny ———
  /** Sprzętowy pixel ratio ograniczony do 2 – punkt wyjścia dla skalowania. */
  basePixelRatio = 1;
  /** Bieżąca skala rozdzielczości (dynamiczna rozdzielczość, 0.55–1). */
  resScale = 1;
  /** Czy silnik może sam zmieniać rozdzielczość (DRS). */
  drEnabled = true;
  private drCooldown = 2;
  /** Twardy limit klatek (0 = bez limitu). Oszczędza baterię na telefonach. */
  fpsCap = 0;
  /** Budżety jakości ustawiane przez applyGfx(). */
  gfx = { chunkBudgetMs: 12, chunksPerFrame: 3, unloadMargin: 2, particleScale: 1, clouds: true };
  /** 4.51.2: ustawienie gracza „chmury" – automat jakości może je na
   * profilu minimalnym wymusić wyłączone i przy wróceniu przywrócić. */
  private cloudsUser = true;
  /** Automatyczne wskakiwanie na 1-blokowe schodki (sterowanie mobilne). */
  autoJump = false;
  /** 2.14: automatyczne bicie wrogich mobów w zasięgu ręki. */
  autoAttack = false;
  /** Krótkie wibracje przy kopaniu i obrażeniach. */
  haptics = false;
  viewBobbing = true;
  showFps = false;
  /** Telefon nie używa Pointer Lock — blokował on gesty w części mobilnych przeglądarek. */
  touchInput = false;
  /**
   * 2.32: automatyczne wykrywanie fizycznej klawiatury i myszy.
   *
   * Tablet z klawiaturą/myszką Bluetooth zgłasza się jako urządzenie
   * dotykowe, więc gra pokazywała drążek i sprzęt był bezużyteczny. Gdy
   * `autoControl` jest włączone (opcja „Automat”), pierwszy realny ruch myszy
   * albo klawisz gry przełącza sterowanie na komputerowe w locie – bez
   * restartu świata. Po 15 s ciszy i trzech dotknięciach ekranu wracamy do
   * dotyku (odłączona klawiatura nie zostawia gracza bez drążka).
   */
  autoControl = true;
  /** Wywoływane przy automatycznej zmianie trybu – React chowa/pokazuje drążek. */
  onControlChange: ((kind: InputKind, auto: boolean) => void) | null = null;
  private lastHardwareAt = 0;
  private hardwareSeen: HardwareKind | null = null;
  /** Mysza bez Pointer Lock (tablet) – ruch obraca kamerę po delcie kursora. */
  private mouseFallback = false;
  private lastMouseX = Number.NaN;
  private lastMouseY = Number.NaN;
  private touchTaps = 0;
  /** Cel dotyku w NDC (-1..1) – gdy ustawione, celownik podąża za palcem. */
  touchAim: { x: number; y: number } | null = null;
  /** Kierunek celowania z ostatniej klatki (crosshair albo palec). */
  aimDir: THREE.Vector3 | null = null;
  /** Ostatni automatyczny skok – anty-drganiowa przerwa. */
  private autoJumpCd = 0;

  // player
  body: Body = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), w: 0.6, h: 1.8, onGround: false, hitWall: false };
  yaw = 0;
  pitch = 0;
  health = 20;
  hunger = 20;
  saturation = 5;
  exhaustion = 0;
  private foodRegenAcc = 0;
  air = 15;
  maxAir = 15;
  flying = false;
  sprinting = false;
  eyeHeight = 1.62;
  fallStart = 0;
  hurtCount = 0;
  lastHurt = 0;
  regenAcc = 0;
  starveAcc = 0;
  lavaAcc = 0;
  stepDist = 0;
  bobPhase = 0;
  /**
   * 2.30: amplituda kołysania kamery (0 = stoi, 1 = pełny bieg). Dzięki niej
   * kołysanie wygasa razem z ruchem i nie zostawia stałego przesunięcia,
   * gdy postać stoi – a przełącznik „Kołysanie kamery” wreszcie działa.
   */
  bobAmp = 0;
  shake = 0;
  spawnPoint = new THREE.Vector3();

  // input
  keys = new Set<string>();
  mouseLeft = false;
  mouseRight = false;
  locked = false;
  /** 2.5: kiedy ostatnio utracono blokadę kursora (Esc cooldown w Chrome). */
  lastLockExit = 0;
  lastSpace = 0;
  lastW = 0;
  debug = false;

  // interaction
  target: ReturnType<World['raycast']> = null;
  breakProgress = 0;
  breakTickRemainder = 0;
  breakKey = '';
  breakCooldown = 0;
  placeCooldown = 0;
  attackCooldown = 0;
  scrollSensitivity = 1;
  discreteScroll = false;
  wheelRemainder = 0;
  notificationDisplayTime = 1;
  attackIndicator: 'crosshair' | 'hotbar' | 'off' = 'crosshair';
  digSoundTimer = 0;
  swingT = 1;

  // world time
  time = 0.03;
  day = 1;

  // rendering
  materials: THREE.Material[];
  atlasTex: THREE.Texture;
  selection: THREE.LineSegments;
  crackMesh: THREE.Mesh;
  crackTex: THREE.Texture[];
  hand = new THREE.Group();
  offHand = new THREE.Group();
  private firstPerson = new FirstPersonView(this.hand, this.offHand);
  offHandMesh: THREE.Mesh | null = null;
  offHandId = -2;
  private usingOffhand = false;
  handMesh: THREE.Mesh | null = null;
  handId = -2;
  handMat: THREE.MeshBasicMaterial;
  sun: THREE.Mesh;
  moon: THREE.Mesh;
  stars: THREE.Points;
  clouds: THREE.Mesh;
  cloudTex: THREE.Texture;
  private voxelClouds: VoxelCloudLayer | null = null;
  private blobShadows: BlobShadowSystem | null = null;
  private plotSigns: PlotSignSystem | null = null;
  private lightningBolts: LightningSystem | null = null;
  private selfAvatar: RemoteAvatar | null = null;
  /** F5 camera perspective: 0 = 1st person, 1 = 3rd person back, 2 = 3rd person front. */
  cameraMode: 0 | 1 | 2 = 0;
  /** F1 toggle: hide HUD and first-person hands. */
  hideHud = false;
  private lastDeathCause: DeathCause | null = null;
  private bubbleTimer = 0;
  private lastHudPlotKey = '';
  /** Initial text placed into chat input when opened (e.g. '/' on Slash key, '' on T). */
  chatInitialText = '';
  private shadowCasters: ShadowCaster[] = [];
  private ambientParticleTimer = 0;
  private rainSplashTimer = 0;
  private entityLighting?: EntityLighting;
  private cloudMotion = new CloudMotion(CLOUD_SPEED);
  /** 2.8.1: gęsta warstwa chmur widoczna tylko podczas deszczu. */
  stormClouds!: THREE.Mesh;
  stormTex!: THREE.Texture;
  /** 2.8.2: wspólne wygaszenie chmur przy horyzoncie. */
  cloudFadeTex!: THREE.Texture;
  /** Płynne przejście pogody (0 = jasno, 1 = pełny deszcz). */
  private stormBlend = 0;
  /** 2.8.1: światło trzymanego przedmiotu (pochodnia, latarnia…). */
  private remoteLights = Array.from({ length: 4 }, () => new THREE.Vector4(0, -1000, 0, 0));
  private heldField = new HeldLightField();
  private biomeField = new BiomeTintField();
  private heldLight: HeldLightState = { pos: new THREE.Vector3(0, -1000, 0), strength: 0 };
  /** 2.10: sesja multiplayer (null = gra jednoosobowa). */
  net: NetLike | null = null;
  /** Lista graczy do HUD (własny wpis na początku). */
  netPlayers: NetPlayer[] = [];
  private netEditQueue: NetEdit[] = [];
  private netEditTimer = 0;
  private netPosTimer = 0;
  private netLastSwingT = 1;
  private netSwingSeq = 0;
  private netApplying = false;
  private remotes = new Map<string, RemoteAvatar>();
  private remoteGroup: THREE.Group | null = null;
  private netName = 'Gracz';
  private netHue = 0;
  /** 2.12: skórka gracza wysyłana w pozycjach (i widoczna u innych). */
  private netSkin = '';
  /** Legacy device ID; account multiplayer MUST use the verified net.id. */
  private readonly playerId = loadPlayerId();
  /** 2.19: prośby o teleportację między graczami. */
  private tpaIn: { from: string; name: string; at: number } | null = null;
  private tpaOut: { to: string; name: string; at: number } | null = null;
  private profileTimer = 0;
  /** 2.8.2: kierunkowe słońce – shader liczy nim `dot(ściana, słońce)`. */
  private sunState: SunState = { dir: new THREE.Vector3(0.35, 1, 0.2).normalize(), power: 0.8 };
  ambient: THREE.HemisphereLight;
  dirLight: THREE.DirectionalLight;
  particleGeo = new THREE.BoxGeometry(1, 1, 1);
  /** 2.8: pule instancjonowanych cząstek (klucz = kolor/blok albo „smoke”). */
  private particlePools = new Map<string, ParticlePool>();
  private particleDummy = new THREE.Object3D();
  /** 2.8: czas dla shadera (fala wody). */
  private uTime = { value: 0 };
  /** 2.8: gradientowe niebo zamiast jednego płaskiego koloru. */
  private skyDome: THREE.Mesh | null = null;
  private skyDomeTex: THREE.CanvasTexture | null = null;
  /** 2.8: współdzielone materiały ikon na ziemi (koniec alokacji na upadek). */
  private dropIconGeo = new THREE.PlaneGeometry(0.32, 0.32);
  private dropIconMats = new Map<number, THREE.MeshBasicMaterial>();
  tnts: TNTEntity[] = [];
  mobs: Mob[] = [];
  tntGeo: THREE.BufferGeometry;
  drops: DropEntity[] = [];
  private pickupReceipts = new Set<string>();
  /** Receipt ages for the TTL sweep; re-seeded to "now" when a profile loads. */
  private pickupReceiptTimes = new Map<string, number>();
  private pendingPickups = new Map<string, SharedDrop>();
  private dropSyncTimer = 0;
  private combatPlayers = new Map<string, NetPos & { seen: number }>();
  private combatSeen = new Map<string, number>();
  private combatCooldowns = new Map<string, number>();
  private profileRevision = 0;
  private playerHistory: { at: number; pos: [number, number, number] }[] = [];
  private pvpProtectedUntil = performance.now() + 3000;
  furnaces = new Map<string, FurnaceState>();
  furnacePos: { x: number; y: number; z: number } | null = null;
  chests = new Map<string, ChestState>();
  private sharedDisposed = false;
  private disposed = false;
  private mobContainerBackup: {furnaces:Map<string,FurnaceState>;anvils:Map<string,AnvilState>;brewings:Map<string,BrewingState>}|null=null;
  private mobRegions = new Map<string,MobRegion>();
  private mobUpdates: MobUpdate[] = [];
  private mobTask: Promise<void> | null = null;
  private mobPollAt = 0;
  private mobStepAt = 0;
  private mobMotion = new WeakMap<Mob, MobMotion>();
  private mobElapsed = new WeakMap<Mob, number>();
  private mobSimulating = false;
  private mobCaptureRegion = '';
  private mobTargetId = '';
  private mobCaptures = new Map<string,{drops:SharedDrop[];hits:MobHit[];edits:NetEdit[]}>();
  private get sharedMobs() { return !!this.net?.sharedContainers && !!this.net?.exchangeSharedMobs; }
  // Mob commits keep `sharedBusy` (transfer fences, save suppression, idle())
  // but must never freeze gameplay input: only container work freezes input.
  get sharedInputBlocked() { return !!((this.sharedBusy && !this.mobActionBusy)||this.mobContainerBackup)&&!this.sharedExecuting&&!this.mobSimulating; }
  sharedBusy = false;
  /** True while a mob action/commit holds the shared fences. Input stays live. */
  private mobActionBusy = false;
  /** Coalesced optimistic mob effects: one region commit per tick, loot atomic. */
  private mobBuckets = new Map<string, { before: PlayerProfile; original: ReturnType<Mob['snapshot']>[]; drops: SharedDrop[]; edits: NetEdit[]; effectful: boolean }>();
  private mobFlushTask: Promise<void> | null = null;
  private sharedExecuting = false;
  private sharedDrops: SharedDrop[] = [];
  private sharedMessages: NetMessage[] = [];
  private sharedPollAt = 0;
  chestPos: { x: number; y: number; z: number } | null = null;

  /**
   * 2.32: otwierane wieka skrzyń.
   *
   * W grze klapa skrzyni podnosi się, gdy gracz stoi w promieniu 5 bloków
   * (`ChestBlockEntity#getOpenCount`), i opada po odejściu. Siatka chunka
   * rysuje tylko korpus, a wieko z zamkiem to osobny model z zawiasem
   * w punkcie (0, 9/16, 1/16), obracany o `rotation.x` od 0 do −π/2.
   */
  private chestLids = new Map<string, { group: THREE.Group; open: number; target: number; x: number; y: number; z: number; sky:number; blk:number }>();
  /** 2.3: kowadła – PPM otwiera ekran scalania i przemianowywania. */
  anvils = new Map<string, AnvilState>();
  anvilPos: { x: number; y: number; z: number } | null = null;
  /** 2.4: statywy alchemiczne – PPM otwiera ekran warzenia napojów. */
  brewings = new Map<string, BrewingState>();
  brewingPos: { x: number; y: number; z: number } | null = null;
  /** Timed effects: remaining tick-aligned milliseconds, persisted with amplifier. */
  private effects = new Map<PotionEffectId, number>();
  private effectLevels = new Map<PotionEffectId, number>();
  private effectsTickRemainder = 0;
  private effectHidden = new Map<PotionEffectId, SavedEffect>();
  absorption = 0;
  /** 2.4: jakie butelki gracz kiedykolwiek wypił (osiągnięcie „Mistrz eliksirów”). */
  potionsDrunk = new Set<number>();
  /** 2.3: aktywna wędka (spławik w locie / w wodzie). */
  private bobber: Bobber | null = null;
  private bobberGeo: THREE.BoxGeometry | null = null;
  private bobberMat: THREE.MeshBasicMaterial | null = null;
  /** 2.3: licznik złowionych ryb (zapisuje się ze światem). */
  fishCaught = 0;
  /** 2.3: lorneta – prawy przycisk myszy w dłoni. */
  private zooming = false;
  /** 2.5: podgląd lornety dla sterowania dotykowego (spowolnienie gestu). */
  isZooming() {
    return this.zooming;
  }
  private campfireHurt = 0;
  private arrows: ArrowEntity[] = [];
  private arrowGeo!: THREE.BufferGeometry;
  private arrowMat!: THREE.MeshBasicMaterial;
  /** Experience – persisted as a total, level derived from the curve. */
  xp = new Xp(0);
  /** Equipped armor: [head, chest, legs, feet]. */
  armor: (Stack | null)[] = new Array(ARMOR_SLOT_COUNT).fill(null);
  /** Floating XP orbs dropped by mobs and ores. */
  private orbs: { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; value: number; age: number }[] = [];
  private orbGeo!: THREE.BufferGeometry;
  private orbMat!: THREE.MeshBasicMaterial;
  /** Seconds the bow has been drawn, -1 when idle. */
  private bowDraw = -1;
  /** Rzuty perłą Endu mają krótki odstęp (1.9). */
  private pearlCd = 0;
  private pearlGeo: THREE.SphereGeometry | null = null;
  private pearlMat: THREE.MeshBasicMaterial | null = null;
  private biomeCache = new Map<string, Biome>();
  /** Stół zaklęć: gdzie stoi i co właśnie w nim siedzi. */
  enchantPos: { x: number; y: number; z: number } | null = null;
  enchantItem: Stack | null = null;
  enchOptions: EnchOption[] = [];
  /** 1.6: mieszkaniec, z którym właśnie handlujemy. */
  tradeMob: Mob | null = null;
  /** 1.6: liczba udanych wymian i wioski już odwiedzone w tej sesji. */
  trades = 0;
  private villageSeen = new Set<string>();
  private villageName: string | null = null;
  private villageCheck = 0;
  worldId = '';
  worldName = 'Świat';
  worldType: 'normal' | 'flat' = 'normal';
  unlocked = new Set<string>();
  toast: { title: string; text: string; at: number } | null = null;
  showMinimap = true;
  /** 2.2: maksymalnie 12 znaczników na świat, w tym automatyczny punkt śmierci. */
  waypoints: Waypoint[] = [];
  activeWaypointId: string | null = null;
  minimapCanvas!: HTMLCanvasElement;
  private minimapCtx!: CanvasRenderingContext2D;
  private minimapImg: ImageData | null = null;
  /** 2.8: numeryczny indeks chunków + odcisk stanu – minimapa nie liczy się bez potrzeby. */
  private miniChunks = new Map<number, Chunk>();
  private miniSig = '';
  private uDay = { value: 1 };
  private bedItemMat?:THREE.MeshBasicMaterial;
  private dropMat!: THREE.MeshBasicMaterial;
  private itemTex = new Map<number, THREE.Texture>();
  private dropGeos = new Map<number, THREE.BufferGeometry>();
  private falling: FallingBlock[] = [];
  /** Leaves waiting to fall apart after their tree lost its last log. */
  private leafDecay: { x: number; y: number; z: number; t: number }[] = [];
  private growables = new Map<string, number>();
  private buttonTimers = new Map<string, number>();
  private redstoneDirty = new Set<string>();
  portalCooldown = 0;
  isInNether = false;
  isInEnd = false;
  private customSigns: CustomSignSystem | null = null;
  editingSign: { x: number; y: number; z: number; d: 'o' | 'n' | 'e'; lines: SignLines } | null = null;
  private pistonDirs = new Map<string, [number, number, number]>();
  private dispenserDirs = new Map<string, [number, number, number]>();
  private observerDirs = new Map<string, [number, number, number]>();
  private observerPulseTimers = new Map<string, number>();
  private targetPulseTimers = new Map<string, number>();
  private activeDetectorRails = new Set<string>();
  /** 4.51.1: klucze detektorów wciśniętych przez wagoniki — czyścimy je dopiero gdy wagonik zjedzie. */
  private cartDetectorRails = new Set<string>();
  private activeRedstoneSources = new Set<string>();
  private notePitches = new Map<string, number>();
  private enderChest: ChestState = emptyChest(0, -1, 0);
  private enderChestOpen = false;
  private activePlates = new Set<string>();
  private ridingMob: Mob | null = null;
  private horseJumpCharge = 0;
  private horseSpaceWasDown = false;
  private minecarts: MinecartEntity[] = [];
  private ridingCart: MinecartEntity | null = null;
  /** 4.52.1: łódki – jak wagoniki, ale pływają i sterują wiosłami (W/S + A/D). */
  private boats: BoatEntity[] = [];
  private ridingBoat: BoatEntity | null = null;
  /** 4.52.2: patrole i oblężenia wioski (1.14 – Najeźdźcy). */
  private patrolTimer = 45;
  private patrol: Mob[] = [];
  private raid: {
    key: string;
    x: number;
    z: number;
    radius: number;
    wave: number;
    total: number;
    alive: Mob[];
    timer: number;
  } | null = null;
  /** 4.52.3: zegar wędrującego kupca – jeden gość co10–20 min real. */
  private traderTimer = 300;
  private gliding = false;
  private glideSpaceWasDown = false;
  private thrownProjectiles: ThrownProjectile[] = [];
  private beaconBeams: BeaconBeamManager | null = null;
  private beaconTickAcc = 0;
  private hopperTickAcc = 0;
  private jukeboxRecords = new Map<string, number>();
  private activeJukeboxKey: string | null = null;
  private pendingTradeIn: { fromId: string; fromName: string; offer: { id: number; count: number; dur?: number; ench?: Record<string, number>; name?: string }; expires: number } | null = null;
  private pendingTradeOut: { toId: string; toName: string; offer: Stack; expires: number } | null = null;
  private dragonFight: EnderDragonFight | null = null;
  private strongholdBuilt = false;
  private eyeProjectiles: { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; life: number }[] = [];
  private growAcc = 0;
  private growCursor = 0;
  private eatCooldown = 0;
  private toldPick = false;
  private wasInWater = false;
  weather: 'clear' | 'rain' | 'thunder' = 'clear';
  private weatherTimer = 70;
  private lightning = 0;
  private musicTimer = 90 + Math.random() * 150;
  private ambientTimer = 12 + Math.random() * 18;
  private underground = false;
  private nextBolt = 12;
  private rain!: THREE.Points;
  private rainGeo!: THREE.BufferGeometry;

  private offsets: [number, number][] = [];
  /**
   * 2.28: kolejność budowy chunków wg kierunku patrzenia (Sodium). Liczona
   * od nowa, gdy gracz obróci się o ~0,4 rad albo co pół sekundy – sortowanie
   * kilkuset offsetów na każdą klatkę byłoby droższe niż sam zysk.
   */
  private chunkOrder: [number, number][] = [];
  private chunkOrderYaw = Number.NaN;
  private chunkOrderTimer = 0;
  /** 2.28: automat jakości (odpowiednik presetów w modach). */
  private governor = new FrameGovernor();
  /**
   * 2.32: ostatnio zastosowany profil automatu jakości.
   *
   * Zmiana profilu to nie tylko budżet chunków: skraca się zasięg rysowania
   * (mniej siatek i pikseli) i obniża limit rozdzielczości. Stosujemy to
   * dopiero przy realnej zmianie stopnia, nie co klatkę.
   */
  private appliedTier = 'full';
  /** Zasięg rysowania w chunkach po uwzględnieniu profilu. */
  drawDistance = 6;
  /** 2.28: licznik klatek – decyduje, które moby tickują w danej klatce. */
  private frameNo = 0;
  readonly frameTimes = new FrameTimes();
  private meshWorker?: AsyncMesher;
  private meshRetry = new Map<string, number>();
  private chunkWork = { attempts: 0, ms: 0, budgetMs: 0 };
  /** 2.28: pasmo terenu w oddali (Distant Horizons). */
  private lodGroup = new THREE.Group();
  private lodMat!: THREE.MeshBasicMaterial;
  private lodTiles: THREE.Mesh[] = [];
  private lodKey = '';
  private lodTimer = 0;
  private lodEnabled = true;
  /** 2.28: Entity Culling – moby daleko aktualizują się rzadziej. */
  entityCulling = true;
  entityDistance = 1;
  /** 2.28: automat jakości (można wyłączyć w opcjach). */
  autoQuality = true;
  /** Profil wydajności wybrany przez automat (HUD/dziennik). */
  perfLabel = 'pełny';
  private raf = 0;
  private lastTime = performance.now();
  private hudTimer = 0;
  private fpsFrames = 0;
  private fpsTime = 0;
  private fps = 0;
  private spawnTimer = 0;
  private unloadTimer = 0;
  private saveTimer = 0;
  private messages: { text: string; t: number }[] = [];
  private loadingProgress = 0;
  private onHud: (h: HUDState) => void;
  private onUI: (s: UIState) => void;
  private listeners: [EventTarget, string, EventListener, AddEventListenerOptions | undefined][] = [];
  /** 2.15: ostatni zmierzony rozmiar płótna (CSS px) – chroni przed zbędnym setSize. */
  private viewW = 0;
  private viewH = 0;
  /** 2.15: obserwator rozmiaru kontenera (działa też w pełnym ekranie i po obrocie). */
  private viewRO: ResizeObserver | null = null;
  private viewTimers: number[] = [];
  private viewCheck = 0;

  constructor(
    container: HTMLElement,
    opts: { seed: number; mode: GameMode; save?: SaveData; renderDistance?: number; worldId?: string; worldName?: string; worldType?: 'normal' | 'flat'; net?: NetLike },
    cb: { onHud: (h: HUDState) => void; onUI: (s: UIState) => void; onControl?: (kind: InputKind) => void }
  ) {
    this.container = container;
    this.onHud = cb.onHud;
    this.onUI = cb.onUI;
    // 2.32: React dostaje informację o automatycznej zmianie trybu sterowania
    // (tablet + klawiatura/mysz Bluetooth), żeby schować drążek i gesty.
    if (cb.onControl) this.onControlChange = (kind) => cb.onControl?.(kind);
    this.mode = opts.net?.city ? 'creative' : opts.save ? opts.save.mode : opts.mode;
    this.renderDistance = opts.renderDistance ?? 6;
    this.worldId = opts.worldId || opts.save?.id || 'w' + Date.now().toString(36);
    this.worldName = opts.worldName || opts.save?.name || 'Świat';
    const seed = opts.save ? opts.save.seed : opts.seed;
    const worldType = opts.save?.worldType ?? opts.worldType ?? 'normal';
    this.worldType = worldType;
    this.world = new World(seed, worldType === 'flat', false, !!opts.net?.city);
    this.homeWorld = this.world;
    // Nether istnieje od razu jako osobny wymiar – nigdy nie nadpisuje nadświatu.
    this.netherWorld = new World(seed, false, true);
    if (opts.save) {
      this.world.loadMods(opts.save.mods);
      this.netherWorld.loadMods(opts.save.netherMods ?? {});
    }

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.domElement.dataset.gameCanvas = 'true';
    this.basePixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(Math.min(this.basePixelRatio, 1.5));
    this.renderer.domElement.style.display = 'block';
    // 2.15: płótno zawsze wypełnia kontener przez CSS (100%), a bufor rysowania
    // dopasowuje `syncViewport`. Dzięki temu nawet spóźniony `resize` po
    // pełnym ekranie nie rozciąga obrazu (wcześniej wyglądał jak zoom kamery).
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2.15: kontener bywa chwilowo zerowy (montowanie po fullscreenie) –
    // dzielenie 0/0 dawało kamerze nieskończone proporcje i „zoom”.
    const aspect0 = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(this.fovBase, aspect0, 0.05, 1200);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    // Pierwszy pomiar robimy dopiero z gotową kamerą – wcześniej nie ma czego
    // przeliczać, a `setSize` i tak musi znać proporcje.
    this.syncViewport();
    this.remoteGroup = new THREE.Group();
    this.remoteGroup.name = 'gracze';
    this.scene.add(this.remoteGroup);
    // 2.28: pasmo LOD rysujemy przed pełnymi chunkami (renderOrder −2),
    // z włączoną mgłą, żeby zlewało się z horyzontem. Jeden materiał na
    // wszystkie kafle – kolory są w wierzchołkach, więc nie ma tekstur.
    this.lodMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    this.lodGroup.name = 'teren-w-oddali';
    this.lodGroup.renderOrder = -2;
    this.scene.add(this.lodGroup);
    this.scene.fog = new THREE.Fog(0x88bbff, 20, this.renderDistance * CS);
    this.drawDistance = this.renderDistance;

    const atlas = getAtlas();
    this.icons = { ...atlas.icons, ...buildItemIcons() };
    const tex = new THREE.CanvasTexture(atlas.canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    // 4.46: Map legacy V ∈ [0,1] (rows 0..15) to top half [0.5,1] and extended V ∈ [-1,0]
    // (rows 16..31) to bottom half [0,0.5] of the 256×512 CanvasTexture.
    const vScale = ATLAS_TILES / ATLAS_ROWS;
    tex.repeat.set(1, vScale);
    tex.offset.set(0, 1 - vScale);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    this.atlasTex = tex;
    this.materials = [
      new THREE.MeshBasicMaterial({ map: tex, vertexColors: true }),
      new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    ];
    // 2.8: warstwa przezroczysta (woda, szkło, portal) dostaje delikatną falę.
    this.materials.forEach((m, i) =>
      patchChunkMaterial(m as THREE.MeshBasicMaterial, this.uDay, { water: i === 2, fire: i === 1, time: this.uTime, held: this.heldLight, remoteLights: this.remoteLights, heldField: this.heldField.texture, biome: this.biomeField.uniforms, atlasRows: ATLAS_ROWS, sun: this.sunState, brightness: this.brightness })
    );
    this.dropMat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide });
    // 2.18: pęknięcia bloku wprost z paczki (10 faz, jak w grze). Gdyby
    // grafiki zabrakło – zostają proceduralne szczeliny z atlasu.
    this.crackTex = Array.from({ length: 10 }, (_, i) => spriteTexture(`destroy_${i}`))
      .filter((t): t is THREE.Texture => !!t);
    if (this.crackTex.length < 10) {
      this.crackTex = atlas.cracks.map((c) => {
        const t = new THREE.CanvasTexture(c);
        t.magFilter = THREE.NearestFilter;
        t.minFilter = THREE.NearestFilter;
        return t;
      });
    }

    // selection box
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this.selection = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }));
    this.selection.visible = false;
    this.scene.add(this.selection);
    this.crackMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.006, 1.006, 1.006),
      new THREE.MeshBasicMaterial({ map: this.crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    this.crackMesh.visible = false;
    this.scene.add(this.crackMesh);

    // lights for mobs
    this.ambient = new THREE.HemisphereLight(0xffffff, 0x666666, 1.2);
    this.dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    this.scene.add(this.ambient, this.dirLight, this.dirLight.target);

    // sky objects
    // 2.18: słońce i księżyc wprost z paczki (pikselowe, jak w grze).
    const sunTex = spriteTexture('sun') ?? makeCanvasTex(32, (c) => {
      c.fillStyle = 'rgba(255,240,150,0.25)';
      c.fillRect(0, 0, 32, 32);
      c.fillStyle = '#fff8c0';
      c.fillRect(6, 6, 20, 20);
      c.fillStyle = '#ffffff';
      c.fillRect(9, 9, 14, 14);
    });
    // 2.20: tarcze świecą addytywnie – czerń w teksturze znika całkowicie
    // (wcześniej rysował się czarny kwadrat wokół słońca i księżyca).
    this.sun = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, blending: THREE.AdditiveBlending, fog: false, depthWrite: false }));
    const moonTex = spriteTexture('moon') ?? makeCanvasTex(32, (c) => {
      c.fillStyle = '#dde2ee';
      c.fillRect(8, 8, 16, 16);
      c.fillStyle = '#9aa0b0';
      c.fillRect(11, 11, 4, 4);
      c.fillRect(18, 16, 3, 3);
      c.fillRect(13, 19, 2, 2);
    });
    this.moon = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, blending: THREE.AdditiveBlending, fog: false, depthWrite: false }));
    this.sun.renderOrder = -1;
    this.moon.renderOrder = -1;
    this.scene.add(this.sun, this.moon);
    const starPos: number[] = [];
    for (let i = 0; i < 1500; i++) {
      const v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(500);
      starPos.push(v.x, v.y, v.z);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    this.scene.add(this.stars);

    // 2.8: niebo z gradientem (zenit → jasny horyzont) zamiast jednego koloru.
    // Zwykła tekstura + MeshBasicMaterial – zero własnych shaderów do awarii.
    this.skyDomeTex = makeCanvasTex(64, (c) => {
      const grad = c.createLinearGradient(0, 0, 0, 64);
      grad.addColorStop(0, '#9fb8e8');
      grad.addColorStop(0.55, '#cfe0ff');
      grad.addColorStop(0.82, '#f4f1ee');
      grad.addColorStop(1, '#fff6e8');
      c.fillStyle = grad;
      c.fillRect(0, 0, 64, 64);
    });
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(620, 24, 14),
      new THREE.MeshBasicMaterial({ map: this.skyDomeTex, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false })
    );
    this.skyDome.renderOrder = -20;
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);

    // 2.8.2: chmury z prawdziwego szumu, wolniejsze i dwuwarstwowe.
    // Warstwa podstawowa: rzadkie, jasne kłęby. Warstwa burzowa: gęsta,
    // niska i ciemniejsza – pojawia się płynnie wraz z deszczem.
    // 2.18: chmury w kształtach z paczki (maska 1-bitowa → białe kłęby
    // z przezroczystym tłem). Gdyby grafiki brakowało, zostaje szum 2.8.
    const packClouds = spriteTexture('clouds');
    if (packClouds) {
      this.cloudTex = packClouds;
      this.cloudTex.wrapS = this.cloudTex.wrapT = THREE.RepeatWrapping;
    } else {
      this.cloudTex = makeCloudTexture(256, 0x5eed1, 0.54);
    }
    this.cloudTex.repeat.set(3, 3);
    this.stormTex = makeCloudTexture(256, 0xb017, 0.42);
    this.stormTex.repeat.set(2.2, 2.2);
    this.cloudFadeTex = makeCloudFade(128);
    this.clouds = new THREE.Mesh(
      new THREE.PlaneGeometry(3200, 3200),
      new THREE.MeshBasicMaterial({
        map: this.cloudTex,
        alphaMap: this.cloudFadeTex,
        transparent: true,
        opacity: 0.8,
        fog: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.clouds.rotation.x = -Math.PI / 2;
    this.clouds.renderOrder = -5;
    this.scene.add(this.clouds);

    this.stormClouds = new THREE.Mesh(
      new THREE.PlaneGeometry(3400, 3400),
      new THREE.MeshBasicMaterial({
        map: this.stormTex,
        alphaMap: this.cloudFadeTex,
        transparent: true,
        opacity: 0,
        fog: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.stormClouds.rotation.x = -Math.PI / 2;
    this.stormClouds.renderOrder = -4;
    this.stormClouds.visible = false;
    this.scene.add(this.stormClouds);

    // 3D extruded blocky clouds ("Fancy Clouds") floating beneath the high cirrus layer.
    this.voxelClouds = new VoxelCloudLayer(0x5eed1, 0.58);
    this.scene.add(this.voxelClouds.mesh);

    // Single-draw-call projected soft blob shadows under mobs, remote players, and item drops.
    this.blobShadows = new BlobShadowSystem(192);
    this.scene.add(this.blobShadows.mesh);

    // 3D oak-sign plaques labeling claimed plots in the world.
    this.plotSigns = new PlotSignSystem();
    this.scene.add(this.plotSigns.group);

    // 3D jagged lightning bolts for thunderstorms.
    this.lightningBolts = new LightningSystem();
    this.scene.add(this.lightningBolts.group);

    // 3D custom wooden sign text plaques.
    this.customSigns = new CustomSignSystem();
    this.scene.add(this.customSigns.group);
    this.beaconBeams = new BeaconBeamManager();
    this.scene.add(this.beaconBeams.group);
    if (opts.net?.loadSigns) {
      void opts.net.loadSigns().then((rows) => {
        if (this.disposed || !this.customSigns) return;
        for (const row of rows) this.customSigns.set(row.d, row.x, row.y, row.z, row.lines);
      }).catch(() => {});
    }

    // hand
    this.handMat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, depthTest: true, depthWrite: true, alphaTest: 0.3, side: THREE.FrontSide });
    // Held meshes belong to the final viewmodel pass, never the world pass.
    this.tntGeo = blockGeometry(B.TNT);
    this.arrowGeo = new THREE.BoxGeometry(0.09, 0.09, 0.78);
    this.arrowMat = new THREE.MeshBasicMaterial({ color: 0x9a7a4a });
    this.orbGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    this.orbMat = new THREE.MeshBasicMaterial({ color: 0x8ef55a });

    this.computeOffsets();

    // Player setup
    if (opts.save) {
      this.body.pos.set(...opts.save.pos);
      this.yaw = opts.save.yaw;
      this.pitch = opts.save.pitch;
      this.time = opts.save.time;
      this.health = opts.save.health > 0 ? opts.save.health : 20;
      Object.assign(this, foodState(opts.save.hunger ?? 20, opts.save.saturation, opts.save.exhaustion));
      this.restoreStatus(opts.save.status);
      this.day = opts.save.day || 1;
      this.inventory.offhand = cleanStacks([opts.save.offhand], 1)[0];
      opts.save.inv.forEach((s, i) => (this.inventory.slots[i] = s ? { ...s } : null));
      for (const f of opts.save.furnaces ?? []) this.furnaces.set((f.dim ? 'n:' : '') + furnaceKey(f.x, f.y, f.z), { ...f, input: f.input ? { ...f.input } : null, fuel: f.fuel ? { ...f.fuel } : null, output: f.output ? { ...f.output } : null });
      for (const c of opts.save.chests ?? []) this.chests.set((c.dim ? 'n:' : '') + chestKey(c.x, c.y, c.z), { x: c.x, y: c.y, z: c.z, dim: c.dim, shared: c.shared, revision: c.revision, slots: (c.slots ?? []).slice(0, 27).map((s) => (s ? { ...s } : null)) });
      for (const a of opts.save.anvils ?? []) {
        if (!a || typeof a.x !== 'number' || typeof a.y !== 'number' || typeof a.z !== 'number') continue;
        this.anvils.set((a.dim ? 'n:' : '') + anvilKey(a.x, a.y, a.z), {
          x: a.x, y: a.y, z: a.z, dim: a.dim,
          a: a.a ? { ...a.a, ench: a.a.ench ? { ...a.a.ench } : undefined } : null,
          b: a.b ? { ...a.b, ench: a.b.ench ? { ...a.b.ench } : undefined } : null,
          name: cleanItemName(a.name ?? ''),
          burn: a.burn ?? 0, burnMax: a.burnMax ?? 0,
        });
      }
      // 2.4: statywy alchemiczne – fiolki, składnik i paliwo wracają do kotła.
      for (const b of opts.save.brewings ?? []) {
        if (!b || ![b.x,b.y,b.z].every(Number.isFinite)) continue;
        const clean = cleanBrewing(b);
        this.brewings.set((b.dim ? 'n:' : '') + brewingKey(b.x, b.y, b.z), clean);
      }
      if (opts.save.signs) this.customSigns?.deserialize(opts.save.signs);
      this.fishCaught = Math.max(0, Math.floor(opts.save.fishCaught ?? 0));
      for (const id of Array.isArray(opts.save.potionsDrunk) ? opts.save.potionsDrunk : []) {
        if (typeof id === 'number' && POTIONS[id]) this.potionsDrunk.add(id);
      }
      for (const id of opts.save.unlocked ?? []) this.unlocked.add(id);
      this.weather = opts.save.weather === 'thunder' ? 'thunder' : opts.save.weather === 'rain' ? 'rain' : 'clear';
      this.xp = new Xp(opts.save.xp ?? 0);
      this.trades = opts.save.trades ?? 0;
      this.waypoints = (opts.save.waypoints ?? []).filter((w) =>
        w && typeof w.id === 'string' && typeof w.name === 'string' &&
        Number.isFinite(w.x) && Number.isFinite(w.y) && Number.isFinite(w.z) &&
        (w.dimension === 'overworld' || w.dimension === 'nether')
      ).slice(0, 12).map((w) => ({ ...w, name: w.name.slice(0, 32) }));
      this.activeWaypointId = this.waypoints.some((w) => w.id === opts.save?.activeWaypointId) ? (opts.save.activeWaypointId ?? null) : null;
      if (opts.save.armor) {
        for (let i = 0; i < ARMOR_SLOT_COUNT; i++) {
          const s = opts.save.armor[i];
          this.armor[i] = s ? { id: s.id, count: s.count, dur: s.dur, ench: s.ench ? { ...s.ench } : undefined } : null;
        }
      }
      if ((opts.save.day || 1) >= 2) this.unlocked.add('night');
      this.findSpawn();
      if (opts.save.spawn) this.spawnPoint.set(...opts.save.spawn);
      // Zapis w Netherze: aktywuj wymiar PRZED wczytaniem chunków wokół gracza.
      if (opts.save.isInNether) {
        this.world = this.netherWorld;
        this.isInNether = true;
        this.portalExit = opts.save.portalExit ?? null;
      }
      this.world.getChunk(Math.floor(this.body.pos.x / CS), Math.floor(this.body.pos.z / CS));
    } else {
      this.findSpawn();
      this.body.pos.copy(this.spawnPoint);
      this.giveStarterItems();
    }
    this.fallStart = this.body.pos.y;

    // Build nearby chunks right away
    const pcx = Math.floor(this.body.pos.x / CS), pcz = Math.floor(this.body.pos.z / CS);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) this.buildChunk(pcx + dx, pcz + dz);

    this.meshWorker = new AsyncMesher(() => new ChunkMeshWorker());

    this.bindEvents();
    this.updateHand();
    this.initWeather();
    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.width = this.minimapCanvas.height = 96;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;
    if (opts.net) this.bindNet(opts.net);
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);

  }

  // ------------------------------------------------------- 2.10: multiplayer

  /**
   * Podpina sesję sieciową do świata. Gość dostaje migawkę zmian bloków od
   * gospodarza (terenu nie wysyłamy – świat jest deterministyczny), a każda
   * dalsza zmiana leci do pozostałych graczy.
   */
  /** Hook `World.onEdit` dla danego wymiaru – zbiera zmiany do wysyłki. */
  private editHook(dim: 'o' | 'n') {
    return (x: number, y: number, z: number, id: number) => {
      if (this.netApplying) return;
      this.netEditQueue.push({ x, y, z, id, d: dim });
      if (this.netEditQueue.length > 400) this.flushNetEdits();
    };
  }

  private bindNet(net: NetLike) {
    this.net = net;
    if (net.public) for (const [world, dim] of [[this.homeWorld, 'o'], [this.netherWorld, 'n']] as const) {
      world.canEdit = (x, z) => this.netApplying || !net.canEdit || net.canEdit(x, z, dim);
      if (dim === 'o') world.allowFluid = (x, z, nx, nz) => !net.canFlow || net.canFlow(x, z, nx, nz);
    }
    if (net.public) net.onPlotsChanged = () => {
      this.homeWorld.wakeWater();
      this.refreshPlotVisuals(true);
    };
    this.netName = net.name;
    this.netSkin = loadSkinId();
    net.name = this.netName;
    net.skin = this.netSkin;
    const me = net.players.find((p) => p.id === net.id);
    this.netHue = me?.hue ?? 0;
    this.netPlayers = net.players.length ? net.players : [{ id: net.id, name: net.name, hue: this.netHue, ping: -1, self: true, skin: this.netSkin }];

    // --- wspólne dla wszystkich transportów: obsługa zdarzeń sesji
    net.onMessage = (m) => this.onNetMessage(m);
    net.onPeers = (players) => {
      const before = new Set(this.netPlayers.map((p) => p.id));
      this.netPlayers = players;
      const meNow = players.find((p) => p.id === this.net!.id);
      if (meNow) this.netHue = meNow.hue;
      for (const p of players) {
        if (p.self) continue;
        this.ensureRemote(p);
        // Nowy gracz w trakcie gry – warto go przywitać w czacie.
        if (before.size > 0 && !before.has(p.id)) this.message(`${p.name} dołączył do gry.`);
      }
      for (const id of [...this.remotes.keys()]) if (!players.some((p) => p.id === id)) { this.dropRemote(id); this.combatPlayers.delete(id); }
      this.emitHud();
    };
    net.onChat = (name, text) => this.message(`<${name}> ${text}`);
    if (net.profileRecoveryNotice) this.message(net.profileRecoveryNotice);
    net.onStatus = (status, error) => {
      if (status === 'error' && error) this.message('Sieć: ' + error);
      else if (status === 'closed') this.message('Rozłączono z sesją.');
      this.emitHud();
    };
    // Każda zmiana bloku (poza odtwarzaniem zmian z sieci) idzie do innych.
    // Oba wymiary mają własny hook – dzięki temu Nether też się synchronizuje.
    this.homeWorld.onEdit = this.editHook('o');
    this.netherWorld.onEdit = this.editHook('n');
    // Start świata obsługuje ekran multiplayer – tu go już nie potrzebujemy.
    net.onStart = undefined;

    // --- publiczny serwer: jeden świat, zapisywany w chmurze
    if (net.public) {
      // Świat wchodzi przez `seedMods`, zanim wygenerują się chunki – inaczej
      // każdy zbudowany blok wymagałby osobnej przebudowy siatki.
      if (net.world?.edits?.length) {
        this.homeWorld.seedMods(net.world.edits.filter((e) => e.d !== 'n'));
        this.netherWorld.seedMods(net.world.edits.filter((e) => e.d === 'n'));
      }
      if (net.world) {
        this.time = net.world.time;
        this.day = net.world.day;
        this.applyNetWeather(net.world.weather);
      }
      // 2.19: każdy nowy gracz zaczyna w innym miejscu świata (losowo, ale
      // zawsze na lądzie), żeby ludzie nie rodzili się jeden na drugim.
      const profile = net.world?.profile;
      if (profile) {
        this.applyProfile(profile);
        this.message(`Witaj ponownie, ${profile.name}! Wracasz tam, gdzie skończyłeś – ekwipunek też czeka.`);
      } else {
        const spread = spreadSpawn(net.id);
        if (net.city) { spread.radius = 8; spread.angle = Math.PI / 4; }
        const spot = this.findSpawnSpot(
          Math.round(Math.cos(spread.angle) * spread.radius),
          Math.round(Math.sin(spread.angle) * spread.radius)
        );
        const ground = this.homeWorld.heightAt(spot.x, spot.z) + 1;
        this.body.pos.set(spot.x + 0.5, ground, spot.z + 0.5);
        this.spawnPoint.copy(this.body.pos);
        this.fallStart = this.body.pos.y;
        this.message(
          net.city ? 'Witaj w Mieście budowniczych! Masz Creative i lot (2× Spacja). Naciśnij P (menu GUI działek) albo wpisz /dzialka zajmij na trawiastej działce 32×32 (maks. 4, możesz nazywać działki i dawać uprawnienia innym graczom).' : `Witaj na serwerze publicznym! Zaczynasz w nowym miejscu (${spot.x}, ${spot.z}) – świat jest duży, więc łatwiej znaleźć własny kąt. ` +
            'T – czat, / – komendy, P – menu działek (nazwy i uprawnienia), /tpa nick – teleport.'
        );
      }
      this.profileReady = true;
      this.emitHud();
      return;
    }

    // Migawka świata od gospodarza.
    if (net.role === 'guest' && net.world) {
      this.netApplying = true;
      try {
        if (net.world.edits?.length) this.applyNetEdits(net.world.edits);
        if (Number.isFinite(net.world.time)) this.time = net.world.time;
        if (Number.isFinite(net.world.day)) this.day = Math.max(1, net.world.day);
        this.applyNetWeather(net.world.weather);
      } finally {
        this.netApplying = false;
      }
      // Spóźniony gość pojawia się obok gospodarza, a nie w tym samym punkcie
      // co on (i co drugi gość) – inaczej awatary nachodzą na kamerę.
      const hostSpawn = net.world.spawn;
      if (hostSpawn && hostSpawn.d === 'o') {
        const angle = ((this.netHue % 360) * Math.PI) / 180;
        const gx = Math.round(hostSpawn.x + Math.cos(angle) * 3);
        const gz = Math.round(hostSpawn.z + Math.sin(angle) * 3);
        const ground = this.homeWorld.heightAt(gx, gz) + 1;
        this.body.pos.set(gx + 0.5, Math.max(hostSpawn.y, ground), gz + 0.5);
        this.spawnPoint.copy(this.body.pos);
        this.fallStart = this.body.pos.y;
      }
    }
    // To, co gospodarz pokaże nowym graczom.
    net.setWorld({ seed: this.world.seed, mode: this.mode as 'survival' | 'creative', worldType: this.worldType, name: this.worldName, time: this.time, day: this.day, weather: this.weather } as never);
    this.message(
      net.role === 'host'
        ? 'Sesja utworzona. Kod pokoju podaj znajomym, żeby dołączyli.'
        : `Dołączono do sesji ${net.world?.name ?? ''} – grasz z gospodarzem.`
    );
  }

  /**
   * 2.19: wraca do zapisanego stanu gracza („niewidzialna sesja”). Odtwarzamy
   * pozycję, wymiar, ekwipunek, zbroję, zdrowie i doświadczenie – wszystko to,
   * co gracz zostawił po wyjściu.
   */
  private applyProfile(p: PlayerProfile) {
    this.profileRevision = p.updated;
    const nether = !this.net?.city && p.dim === 'n';
    if (nether !== this.isInNether) this.switchDimension(nether ? this.netherWorld : this.homeWorld);
    this.body.pos.set(p.x, p.y, p.z);
    this.body.vel.set(0, 0, 0);
    // Gdyby świat zdążył się zmienić (albo zapis był z innej wersji generatora),
    // nie zostawiamy gracza w środku bloku – podnosimy go na powierzchnię.
    for (let i = 0; i < 8; i++) {
      const under = this.world.getBlock(
        Math.floor(this.body.pos.x),
        Math.floor(this.body.pos.y + 0.2),
        Math.floor(this.body.pos.z)
      );
      if (under === B.AIR || isWater(under)) break;
      this.body.pos.y += 1;
    }
    this.yaw = Number.isFinite(p.yaw) ? p.yaw : 0;
    this.pitch = Number.isFinite(p.pitch) ? p.pitch : 0;
    this.spawnPoint.copy(this.body.pos);
    this.fallStart = p.y;
    if (Array.isArray(p.inv)) for (let i = 0; i < this.inventory.slots.length; i++) this.inventory.slots[i] = p.inv[i] ?? null;
    if (Array.isArray(p.armor)) for (let i = 0; i < this.armor.length; i++) this.armor[i] = p.armor[i] ?? null;
    this.inventory.offhand = cleanStacks([p.offhand], 1)[0];
    this.pickupReceipts = new Set(p.pickupReceipts ?? []);
    this.pickupReceiptTimes = new Map((p.pickupReceipts ?? []).map((uid: string) => [uid, Date.now()]));
    for (const id of p.unlocked ?? []) if (achievementById(id)) this.unlocked.add(id);
    this.inventory.cursor = p.cursor ?? null;
    this.inventory.grid = p.grid?.slice() ?? new Array(9).fill(null);
    this.enchantItem = p.enchantItem ?? null;
    if (Number.isFinite(p.health)) this.health = p.health > 0 ? Math.min(20, p.health) : 1;
    this.restoreStatus(p.status);
    Object.assign(this, foodState(p.hunger, p.saturation, p.exhaustion));
    if (Number.isFinite(p.xp)) this.xp = new Xp(Math.max(0, p.xp));
    this.world.getChunk(Math.floor(p.x / CS), Math.floor(p.z / CS));
  }

  /**
   * 2.19: szuka suchego miejsca na spawn w okolicy podanych współrzędnych.
   * Pierścienie wokół punktu (co 16 bloków, do 512) – pierwszy kawałek lądu
   * wygrywa, więc gracz nigdy nie startuje w oceanie ani na urwisku.
   */
  findSpawnSpot(x: number, z: number): { x: number; z: number } {
    const ok = (sx: number, sz: number) => {
      const s = this.homeWorld.surface(sx, sz);
      if (s.biome === 'Ocean' || s.h <= SEA + 1) return false;
      if (isWater(this.homeWorld.getBlock(sx, s.h, sz))) return false;
      return true;
    };
    if (ok(x, z)) return { x, z };
    for (let r = 16; r <= 512; r += 16) {
      const steps = Math.max(8, Math.round((Math.PI * 2 * r) / 24));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const sx = Math.round(x + Math.cos(a) * r);
        const sz = Math.round(z + Math.sin(a) * r);
        if (ok(sx, sz)) return { x: sx, z: sz };
      }
    }
    // Awaryjnie: punkt na lądzie w promieniu 800 bloków od środka.
    for (let r = 32; r <= 800; r += 32) {
      const a = r * 0.7;
      const sx = Math.round(Math.cos(a) * r);
      const sz = Math.round(Math.sin(a) * r);
      if (ok(sx, sz)) return { x: sx, z: sz };
    }
    return { x: 0, z: 0 };
  }

  /** 2.19: bieżący stan gracza do zapisu na serwerze. */
  buildProfile(): PlayerProfile {
    const p = this.body.pos;
    this.profileRevision = Math.max(Date.now(), (this.profileRevision ?? 0) + 1);
    return {
      // Account multiplayer identity comes from the verified server, not the
      // unrelated legacy device ID. Otherwise PublicServer rejects every save.
      pid: this.net?.public ? this.net.id : this.playerId,
      name: this.netName,
      skin: this.netSkin,
      updated: this.profileRevision,
      x: p.x,
      y: p.y,
      z: p.z,
      dim: this.isInNether ? 'n' : 'o',
      yaw: this.yaw,
      pitch: this.pitch,
      health: this.health,
      hunger: this.hunger,
      saturation: this.saturation, exhaustion: this.exhaustion,
      status: this.statusSnapshot(),
      xp: this.xp.total,
      cursor: this.inventory.cursor ? structuredClone(this.inventory.cursor) : null,
      grid: this.inventory.grid.map((st) => st ? structuredClone(st) : null),
      enchantItem: this.enchantItem ? structuredClone(this.enchantItem) : null,
      offhand: this.inventory.offhand ? structuredClone(this.inventory.offhand) : null,
      pickupReceipts: [...(this.pickupReceipts ?? [])].slice(-200),
      unlocked: [...(this.unlocked ?? [])],
      inv: this.inventory.slots.map((st) => (st ? { ...st, ench: st.ench ? { ...st.ench } : undefined } : null)),
      armor: this.armor.map((st) => (st ? { ...st, ench: st.ench ? { ...st.ench } : undefined } : null)),
    };
  }

  /** 2.19: zapis postępu bez czekania na koniec (np. przed wyjściem). */
  saveProfileNow(force = true) {
    if (!this.sharedBusy && this.net?.public && this.net.saveProfile) this.net.saveProfile(this.buildProfile(), force);
  }

  /** 2.19: prośba o teleportację do gracza o podanym nicku (lub id). */
  requestTeleport(who: string): boolean {
    const net = this.net;
    if (!net) {
      this.message('Teleportacja działa w grze wieloosobowej.');
      return false;
    }
    const q = who.trim().toLowerCase();
    if (!q) {
      this.message('Użycie: /tpa <nick>  (np. /tpa Ziomek)');
      return false;
    }
    const target =
      this.netPlayers.find((p) => !p.self && p.name.toLowerCase() === q) ??
      this.netPlayers.find((p) => !p.self && p.name.toLowerCase().startsWith(q)) ??
      this.netPlayers.find((p) => !p.self && p.id === who.trim());
    if (!target) {
      const names = this.netPlayers.filter((p) => !p.self).map((p) => p.name);
      this.message(names.length ? `Nie widzę takiego gracza. W grze: ${names.join(', ')}` : 'Nikogo innego nie ma teraz na serwerze.');
      return false;
    }
    if (this.tpaOut && Date.now() - this.tpaOut.at < 60_000) {
      this.message(`Już czekasz na odpowiedź od ${this.tpaOut.name}.`);
      return false;
    }
    if (!net.sendTeleport) {
      this.message('Ta sesja nie obsługuje teleportacji.');
      return false;
    }
    this.tpaOut = { to: target.id, name: target.name, at: Date.now() };
    net.sendTeleport(target.id, { kind: 'ask', name: this.netName });
    this.message(`Wysłano prośbę o teleportację do ${target.name}. Poczekaj na zgodę.`);
    this.emitHud();
    return true;
  }

  /** 2.19: zgoda na teleportację – nadawca przeskoczy do nas. */
  acceptTeleport(): boolean {
    const req = this.tpaIn;
    const net = this.net;
    if (!req || !net) return false;
    const p = this.body.pos;
    net.sendTeleport?.(req.from, {
      kind: 'ok',
      name: this.netName,
      x: p.x,
      y: p.y,
      z: p.z,
      d: this.isInNether ? 'n' : 'o',
    });
    const who = req.name;
    this.tpaIn = null;
    this.message(`Wpuszczasz ${who} na swoją pozycję.`);
    this.emitHud();
    return true;
  }

  /** 2.19: odmowa teleportacji. */
  denyTeleport(): boolean {
    const req = this.tpaIn;
    const net = this.net;
    if (!req || !net) return false;
    net.sendTeleport?.(req.from, { kind: 'no', name: this.netName });
    this.tpaIn = null;
    this.message(`Odmówiono teleportacji dla ${req.name}.`);
    this.emitHud();
    return true;
  }

  /** 2.19: reakcja na odpowiedź na własną prośbę (`ok` teleportuje). */
  private onTeleportReply(m: { kind: 'ask' | 'ok' | 'no'; name: string; x?: number; y?: number; z?: number; d?: 'o' | 'n' }) {
    if (m.kind === 'ask') {
      if (this.tpaIn && Date.now() - this.tpaIn.at < 60_000) {
        this.message(`${m.name} też prosi o teleportację – najpierw odpowiedz na pierwszą prośbę.`);
        return;
      }
      this.tpaIn = { from: (m as { from?: string }).from ?? '', name: m.name, at: Date.now() };
      this.message(`${m.name} prosi o teleportację do Ciebie. Wpisz /tpaccept albo /tpdeny (albo użyj przycisku).`);
      this.emitHud();
      return;
    }
    if (m.kind === 'ok') {
      const out = this.tpaOut;
      this.tpaOut = null;
      if (!Number.isFinite(m.x) || !Number.isFinite(m.y) || !Number.isFinite(m.z)) {
        this.message('Teleportacja nie powiodła się (brak pozycji).');
        return;
      }
      const nether = !this.net?.city && m.d === 'n';
      if (nether !== this.isInNether) this.switchDimension(nether ? this.netherWorld : this.homeWorld);
      this.body.pos.set(m.x as number, m.y as number, m.z as number);
      this.body.vel.set(0, 0, 0);
      this.fallStart = this.body.pos.y;
      this.world.getChunk(Math.floor(this.body.pos.x / CS), Math.floor(this.body.pos.z / CS));
      this.message(out ? `Teleportowano do ${out.name}.` : `Teleportacja do ${m.name} gotowa.`);
      this.emitHud();
      return;
    }
    if (m.kind === 'no') {
      const out = this.tpaOut;
      this.tpaOut = null;
      this.message(`${out?.name ?? m.name} nie zgodził się na teleportację.`);
      this.emitHud();
    }
  }

  private onNetMessage(m: NetMessage) {
    if (this.sharedBusy && (m.t === 'pvp' || m.t === 'tpa')) { this.sharedMessages.push(m); return; }
    switch (m.t) {
      case 'drops':
        this.receiveSharedDrops(m.list, !!m.snapshot);
        break;
      case 'pickup': {
        const drop = cleanDrop(m.drop);
        if (drop && drop.claimedBy === this.net?.id) this.pendingPickups.set(drop.uid, drop);
        break;
      }
      case 'pvp':
        this.receiveCombat(m.from, m.hit, m.to);
        break;
      case 'edits':
        this.netApplying = true;
        try {
          this.applyNetEdits(m.list);
        } finally {
          this.netApplying = false;
        }
        break;
      case 'pos': {
        if (m.from === this.net?.id) break;
        if (!validVector([m.x, m.y, m.z]) || !Number.isFinite(m.yaw) || !Number.isFinite(m.pitch)) break;
        this.combatPlayers.set(m.from, { ...m, seen: performance.now() });
        const player = this.netPlayers.find((p) => p.id === m.from);
        const avatar = this.ensureRemote(player ?? { id: m.from, name: m.name, hue: m.hue, ping: -1 });
        // Awatara widać tylko wtedy, gdy gracz jest w tym samym wymiarze.
        if ((m.d === 'n') !== this.isInNether) {
          avatar.group.visible = false;
          break;
        }
        avatar.group.visible = true;
        // 2.30: pakiet trafia do bufora, a nie do „celu” lerpa.
        avatar.track.push(performance.now(), { x: m.x, y: m.y, z: m.z, yaw: m.yaw, pitch: m.pitch });
        avatar.armor?.update(m.armor);
        avatar.yaw = m.yaw;
        avatar.pitch = m.pitch;
        avatar.held = m.held ?? 0;
        avatar.offhand = m.offhand ?? 0;
        avatar.alive = m.alive !== false;
        avatar.sneak = Boolean(m.sneak);
        if (typeof m.swing === 'number' && Number.isFinite(m.swing) && m.swing !== avatar.swingSeq) {
          if (avatar.swingSeq >= 0) avatar.swingAnim = 1;
          avatar.swingSeq = m.swing;
        }
        avatar.seen = performance.now();
        if (m.skin && m.skin !== avatar.skinId) this.setRemoteSkin(m.from, m.skin);
        break;
      }
      case 'tpa':
        this.onTeleportReply(m);
        break;
      case 'trade':
        this.onTradeMessage(m);
        break;
      case 'sign':
        if (Number.isFinite(m.x) && Number.isFinite(m.y) && Number.isFinite(m.z)) {
          const allEmpty = Array.isArray(m.lines) && m.lines.every((l) => !l);
          const sd: 'o' | 'n' | 'e' = m.d === 'n' ? 'n' : m.d === 'e' ? 'e' : 'o';
          if (allEmpty) this.customSigns?.remove(sd, m.x, m.y, m.z);
          else this.customSigns?.set(sd, m.x, m.y, m.z, m.lines);
        }
        break;
      case 'state':
        if (this.net?.role !== 'guest') break;
        if (Number.isFinite(m.time)) this.time = m.time;
        if (Number.isFinite(m.day)) this.day = Math.max(1, m.day);
        this.applyNetWeather(m.weather);
        break;
      case 'bye': {
        const who = this.netPlayers.find((p) => p.id === m.from);
        if (who && !who.self) this.message(`${who.name} opuścił grę.`);
        this.dropRemote(m.from);
        this.combatPlayers.delete(m.from);
        break;
      }
      default:
        break;
    }
  }

  /** Pogoda z sieci: bez lokalnego komunikatu i bez przestawiania zegara. */
  private applyNetWeather(w: 'clear' | 'rain' | 'thunder') {
    if (this.weather === w) return;
    this.weather = w;
    Sfx.setRain(w !== 'clear');
  }

  private applyNetEdits(list: NetEdit[]) {
    for (const e of list) {
      if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.z) || !Number.isFinite(e.id)) continue;
      const world = e.d === 'n' ? this.netherWorld : this.homeWorld;
      if (!world) continue;
      world.setBlock(Math.round(e.x), Math.round(e.y), Math.round(e.z), e.id);
    }
  }

  /**
   * 2.11: na serwerze publicznym porę dnia i pogodę wylicza zegar (`net.ts`),
   * więc nie trzeba ich rozsyłać ani trzymać w bazie – wszyscy liczą to samo.
   */
  private syncPublicClock() {
    const net = this.net;
    if (!net?.public) return;
    const now = Date.now();
    this.time = publicTime(now);
    this.day = publicDay(now);
    const weather = publicWeather(now);
    if (weather !== this.weather) this.applyNetWeather(weather);
  }

  private flushNetEdits() {
    if (!this.net || !this.netEditQueue.length) return;
    const list = this.netEditQueue.splice(0, this.netEditQueue.length);
    this.net.sendEdits(list);
  }

  /** Wywoływane z pętli gry: wysyłka, zegar sesji i płynne awatary. */
  private tickNet(dt: number) {
    const net = this.net;
    if (!net) return;
    const now = performance.now();
    net.tick();
    if (net.sharedContainers && net.openSharedChest && this.ui === 'chest' && this.chestPos && !this.sharedBusy && now-this.sharedPollAt>800) {
      this.sharedPollAt = now;
      const p = this.chestPos, key = this.cKey(p.x,p.y,p.z), d = this.isInNether ? 'n' : 'o';
      void net.openSharedChest({...p,d},[]).then(c => {
        if (!this.sharedBusy && this.ui==='chest' && this.chestPos && this.cKey(this.chestPos.x,this.chestPos.y,this.chestPos.z)===key && c.revision >= (this.chests.get(key)?.revision ?? 0)) { this.acceptSharedChest(c); this.emitHud(); }
      }).catch(() => {});
    }
    this.syncPublicClock();
    // 2.19: „niewidzialna sesja” – co kilka sekund zapisujemy pozycję
    // i ekwipunek, żeby po wyjściu gracz wrócił dokładnie tutaj.
    if (net.public && net.saveProfile) {
      this.profileTimer += dt;
      if (this.profileTimer >= 6) {
        this.profileTimer = 0;
        net.saveProfile(this.buildProfile());
      }
    }
    this.netEditTimer += dt;
    if (this.netEditTimer >= 0.06) {
      this.netEditTimer = 0;
      this.flushNetEdits();
    }
    // 2.30: pozycja leci w KAŻDYM stanie gry, nie tylko przy zamkniętym
    // ekwipunku. Wcześniej gracz, który otworzył plecak, skrzynię albo mapę,
    // przestawał nadawać i po 9 sekundach znikał innym z sesji („zniknął
    // z sesji”), a jego awatar zamarzał w miejscu.
    this.dropSyncTimer += dt;
    if (this.dropSyncTimer >= 2.5) { this.dropSyncTimer = 0; net.syncDrops?.(); }
    const wallNow = Date.now();
    this.playerHistory ??= [];
    if (!this.playerHistory.length || wallNow - this.playerHistory[this.playerHistory.length - 1].at >= 40) {
      this.playerHistory.push({ at: wallNow, pos: this.body.pos.toArray() });
      this.playerHistory = this.playerHistory.filter(sample => wallNow - sample.at <= 500);
    }
    if (this.swingT < this.netLastSwingT - 0.1) this.netSwingSeq = (this.netSwingSeq + 1) & 0xffff;
    this.netLastSwingT = this.swingT;
    this.netPosTimer += dt;
    // Publiczny serwer wysyła 6 pozycji/s (interpolacja netSmooth) wraz z kucaniem i zamachem ręki.
    const posHz = net.public ? PUBLIC_POS_HZ : POS_HZ;
    if (this.netPosTimer >= 1 / posHz) {
      this.netPosTimer = 0;
      const p = this.body.pos;
      net.sendPos({
        d: this.isInNether ? 'n' : 'o',
        x: p.x, y: p.y, z: p.z,
        yaw: this.yaw, pitch: this.pitch,
        held: this.inventory.slots[this.selected]?.id ?? 0, offhand: this.inventory.offhand?.id ?? 0,
        armor: this.armor.map(s => s?.id ?? 0),
        mode: this.mode, alive: this.ui !== 'dead' && this.health > 0,
        name: net.name,
        hue: this.netHue,
        skin: this.netSkin,
        sneak: !this.flying && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')),
        swing: this.netSwingSeq,
      });
    }
    // `pushState` sam pilnuje odstępu (STATE_EVERY) i zapisuje dane w migawce;
    // wołanie `setWorld` co klatkę kopiowałoby listę edytów bez potrzeby.
    if (net.role === 'host') {
      net.pushState({ time: this.time, day: this.day, weather: this.weather });
      // `setWorld` jest teraz tanie (bez kopiowania listy edytów), więc migawka
      // dla nowych graczy zna aktualną pozycję gospodarza.
      const p = this.body.pos;
      net.setWorld({ spawn: { x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), d: this.isInNether ? 'n' : 'o' } });
    }
    // Awatary: interpolacja z bufora migawek (2.30) + animacja nóg.
    //
    // Wcześniej pozycja „doganiała” ostatni pakiet z prędkością dt*10, więc
    // przy 4 Hz awatar skakał i zamierał na 0,2 s. Teraz rysujemy go
    // w środku przedziału między dwiema migawkami – ruch jest ciągły.
    const delay = net.public ? REMOTE_DELAY_PUBLIC : REMOTE_DELAY_LOCAL;
    for (const [id, a] of this.remotes) {
      if (now - a.seen > 9000) {
        this.message(`${a.name} zniknął z sesji.`);
        this.dropRemote(id);
        continue;
      }
      const s = a.track.sample(now, delay);
      if (s) {
        a.group.position.set(s.x, s.y, s.z);
        a.group.rotation.y = s.yaw;
        // Głowa patrzy tam, gdzie gracz – w tę samą stronę co kamera.
        a.headPitch += (s.pitch - a.headPitch) * Math.min(1, dt * 14);
        a.head.rotation.x = a.headPitch;
        // Tempo i amplituda kroku z faktycznej prędkości (nie z „dogonienia”).
        const want = Math.min(1, s.speed / 3.2) * 0.55;
        a.swing += (want - a.swing) * Math.min(1, dt * 9);
        a.walk += dt * Math.min(9, s.speed * 1.7);
        const swing = Math.sin(a.walk) * a.swing;
        a.sneakBlend += ((a.sneak ? 1 : 0) - a.sneakBlend) * Math.min(1, dt * 14);
        a.figure.position.y = -0.18 * a.sneakBlend;
        a.figure.rotation.x = 0.24 * a.sneakBlend;
        if (a.tag) {
          const mat = a.tag.material as THREE.SpriteMaterial;
          mat.depthTest = a.sneak;
          mat.opacity = a.sneak ? 0.38 : 1;
          a.tag.position.y = 2.12 - 0.16 * a.sneakBlend;
        }
        if (a.swingAnim > 0) a.swingAnim = Math.max(0, a.swingAnim - dt * 4.5);
        const punch = a.swingAnim > 0 ? Math.sin(a.swingAnim * Math.PI) * 1.15 : 0;
        a.legL.rotation.x = swing;
        a.legR.rotation.x = -swing;
        a.armL.rotation.x = -swing * 0.8;
        a.armR.rotation.x = swing * 0.8 + punch;
      }
      a.group.visible = ((this.combatPlayers.get(id)?.d === 'n') === this.isInNether) && a.group.position.distanceToSquared(this.body.pos) <= (96 * this.entityDistance) ** 2;
      this.updateRemoteHeld(a);
    }
  }

  /** Independent caches for both hands. The meshes are children of the arm
   * meshes, so arm motion cannot leave the held item behind in world space.
   */
  private updateRemoteHeld(a: RemoteAvatar) {
    a.heldId = this.updateRemoteHand(a.hand, a.held, a.heldId, false);
    if (a.offHand) a.offhandId = this.updateRemoteHand(a.offHand, a.offhand, a.offhandId, true);
    if (a.alive === false) { a.hand.visible = false; if (a.offHand) a.offHand.visible = false; }
  }

  private updateRemoteHand(hand: THREE.Mesh, value: number, previous: number, left: boolean): number {
    // A malformed/stale peer packet is not permission to allocate arbitrary
    // geometry or show a fictitious item. Empty hands are genuinely empty.
    const id = Number.isInteger(value) && value > 0 && (BLOCKS[value] || isItem(value)) ? value : 0;
    hand.userData.itemAnchor ??= hand.position.clone();
    hand.visible = id !== 0;
    hand.userData.itemId = id;
    if (!id) { hand.userData.displaySource = 'empty'; return id; }
    if (id === previous) return id;
    hand.geometry.dispose();
    if (Array.isArray(hand.material)) hand.material.forEach(m => m.dispose());
    else hand.material.dispose();
    hand.position.copy(hand.userData.itemAnchor);
    hand.rotation.set(0, 0, 0);
    hand.scale.setScalar(1);
    if (isItem(id)) {
      hand.geometry = spriteItemGeometry(id, this.icons?.[id]);
      hand.material = new THREE.MeshBasicMaterial({ map: this.itemTexture(id), transparent: true, alphaTest: 0.12, side: THREE.DoubleSide });
      hand.scale.setScalar(0.32);
    } else {
      hand.geometry = blockGeometry(id);
      const material = isBed(id) ? createBedItemMaterial() : this.handMat.clone();
      if (RENDER[id] === 1) material.side = THREE.DoubleSide;
      hand.material = material;
      if (hasReferenceItemDisplay(id)) applyReferenceItemDisplay(hand, id, 'thirdperson', left);
      else hand.scale.setScalar(0.25);
    }
    // Atlas, sprite icon and bed textures belong to their caches, not to an
    // avatar. Retiring this material must never invalidate another renderer.
    hand.material.userData.borrowedMap = true;
    hand.userData.displaySource = hasReferenceItemDisplay(id) ? 'java-model-display-26.3' : 'project-fallback';
    return id;
  }

  private ensureRemote(p: NetPlayer): RemoteAvatar {
    const existing = this.remotes.get(p.id);
    if (existing) {
      // 2.12: skórka mogła się zmienić w trakcie sesji (presence/hello).
      if (p.skin && p.skin !== existing.skinId) {
        this.setRemoteSkin(p.id, p.skin);
        return this.remotes.get(p.id) ?? existing;
      }
      return existing;
    }
    const avatar = this.makeAvatar(p.name, p.hue, p.skin);
    avatar.group.position.copy(this.spawnPoint);
    // Do pierwszej wiadomości `pos` nie wiemy, gdzie gracz jest – lepiej go
    // nie pokazywać na środku własnej postaci.
    avatar.group.visible = false;
    this.remoteGroup?.add(avatar.group);
    this.remotes.set(p.id, avatar);
    return avatar;
  }

  private dropRemote(id: string) {
    const a = this.remotes.get(id);
    if (!a) return;
    this.remoteGroup?.remove(a.group);
    a.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      for (const one of Array.isArray(mat) ? mat : mat ? [mat] : []) {
        const map = (one as THREE.SpriteMaterial).map;
        // Atlas, icons, bed and skin maps belong to shared caches. Only owned
        // maps, such as the avatar's nameplate, retire with this avatar.
        if (map !== this.atlasTex && !one.userData.borrowedMap) map?.dispose();
        one.dispose();
      }
    });
    this.remotes.delete(id);
  }

  /**
   * Prostoliniowy awatar z bloków: tułów, głowa, ręce i nogi. Nazwa gracza
   * jest sprite'em z kanwy, więc widać ją z daleka i nie trzeba czcionek 3D.
   */
  private makeAvatar(name: string, hue: number, skinId?: string): RemoteAvatar {
    const skin = skinId ? skinById(skinId) : fallbackSkin(hue);
    const group = new THREE.Group();
    // 2.16: pikselowe tekstury skórki (tkanina, jeans, skóra, włosy) zamiast
    // jednego płaskiego koloru na każdą część ciała.
    const mat = (color: number, kind: keyof typeof AVATAR_KINDS) => avatarMaterial(AVATAR_KINDS[kind], color);

    // 2.19: KAŻDA skórka to prawdziwy plik 64×64 z paczki (9 domyślnych
    // postaci Minecrafta) rozłożony na waniliowy układ UV.
    const packTex = hasPackSkin(skin.id) ? playerSkinTexture(skin.id) : null;
    const slim = skin.slim === true || isSlimSkin(skin.id);
    const part = (size: [number, number, number], piece: 'body' | 'head' | 'rightArm' | 'rightLeg' | 'leftLeg' | 'leftArm', color: number, kind: 'shirt' | 'head' | 'sleeve' | 'pants') =>
      packTex
        ? skinnedBox(size, piece, packTex, slim, true)
        : new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat(color, kind));

    // Proporcje 1:1 z gry: głowa 8 px, tułów 12 px, nogi 12 px (32 px = 2 bloki),
    // a cała postać ma 15/16 skali, czyli 1,875 bloku – jak w Minecrafcie.
    const AVATAR_SCALE = 0.9375;
    const armW = slim ? 0.1875 : 0.25;
    const body = part([0.5, 0.75, 0.25], 'body', skin.shirt, 'shirt');
    body.position.y = 1.125;
    // 2.30: głowa to grupa z zawiasem na szyi (y = 1,5 – dolna krawędź
    // sześcianu głowy). Wcześniej obracał się sam sześcian, a czapka, włosy
    // i oczy zostawały w miejscu, więc przy każdym spojrzeniu w górę/dół
    // głowa „rozdzielała się” na kawałki.
    const NECK_Y = 1.5;
    const neck = new THREE.Group();
    neck.position.y = NECK_Y;
    const head = part([0.5, 0.5, 0.5], 'head', skin.skin, 'head');
    head.position.y = 1.75 - NECK_Y;
    // 2.19: czapka/włosy to druga warstwa skórki (jak w grze).
    const hat = packTex ? skinnedHat([0.5, 0.5, 0.5], packTex, true) : null;
    if (hat) hat.position.y = 1.75 - NECK_Y;
    // Włosy i oczy rysujemy tylko dla starych, kolorowych skórek.
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.1, 0.52), mat(skin.hair, 'hair'));
    hair.position.y = 1.98 - NECK_Y;
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.08), mat(skin.hair, 'hair'));
    hairBack.position.set(0, 1.8 - NECK_Y, 0.24);
    const eyeMat = new THREE.MeshBasicMaterial({ color: skin.eye ?? 0x2b2b2b });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), eyeMat);
    eyeL.position.set(-0.11, 1.8 - NECK_Y, -0.255);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    if (packTex) {
      hair.visible = false;
      hairBack.visible = false;
      eyeL.visible = false;
      eyeR.visible = false;
    }
    const armL = part([armW, 0.75, 0.25], 'leftArm', skin.sleeve, 'sleeve');
    armL.position.set(-(0.25 + armW / 2), 1.125, 0);
    const armR = part([armW, 0.75, 0.25], 'rightArm', skin.sleeve, 'sleeve');
    armR.position.set(0.25 + armW / 2, 1.125, 0);
    const legL = part([0.25, 0.75, 0.25], 'leftLeg', skin.pants, 'pants');
    legL.position.set(-0.125, 0.375, 0);
    const legR = part([0.25, 0.75, 0.25], 'rightLeg', skin.pants, 'pants');
    legR.position.set(0.125, 0.375, 0);
    const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.16, 0.27), mat(skin.shoes, 'shoes'));
    shoeL.position.set(-0.125, 0.08, -0.01);
    const shoeR = shoeL.clone();
    shoeR.position.x = 0.125;
    if (packTex) {
      shoeL.visible = false;
      shoeR.visible = false;
    }
    const hand = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    const offHand = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    // Keep the old resting anchor (.82, -.26) in figure space; convert only
    // its parent. Both meshes now follow their own arm's existing animation.
    hand.position.set(0, 0.82 - armR.position.y, -0.26);
    offHand.position.set(0, 0.82 - armL.position.y, -0.26);
    hand.name = 'held:main'; offHand.name = 'held:offhand';
    hand.visible = offHand.visible = false;
    armR.add(hand);
    armL.add(offHand);
    // Skóra całej postaci jest skalowana jak w wanilii (15/16), ale stopy
    // zostają na y = 0, żeby `body.pos` dalej oznaczał ziemię.
    neck.add(head, ...(hat ? [hat] : []), hair, hairBack, eyeL, eyeR);
    const figure = new THREE.Group();
    figure.scale.setScalar(AVATAR_SCALE);
    figure.add(body, neck, armL, armR, legL, legR, shoeL, shoeR);
    // Packed skin and procedural part textures are cache-owned as well. The
    // nameplate below is outside figure and retains its own texture lifetime.
    figure.traverse(object => {
      const material = (object as THREE.Mesh).material;
      for (const one of Array.isArray(material) ? material : material ? [material] : []) {
        if ((one as THREE.MeshBasicMaterial).map) one.userData.borrowedMap = true;
      }
    });
    group.add(figure);

    // Etykieta z nazwą.
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 12, 256, 40);
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name.slice(0, 16), 128, 33);
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true }));
    sprite.scale.set(1.7, 0.42, 1);
    sprite.position.y = 2.12;
    group.add(sprite);

    return {
      group, figure, head: neck, armL, armR, legL, legR, hand, offHand, offhandId: -1, tag: sprite,
      armor: new ArmorVisual({ head: neck, body, armL, armR, legL, legR }),
      track: new RemoteTrack(),
      yaw: 0, pitch: 0, held: 0, heldId: -1, offhand: 0, alive: true,
      sneak: false, sneakBlend: 0, swingSeq: -1, swingAnim: 0,
      name, walk: 0, swing: 0, headPitch: 0, seen: performance.now(), skinId: skin.id,
    };
  }

  /**
   * 2.12: zmiana skórki zdalnego gracza w locie. Awatar jest mały, więc
   * najprościej i najbezpieczniej jest odtworzyć go od zera – zmiana zdarza
   * się raz na sesję, a nie w każdej klatce.
   */
  private setRemoteSkin(id: string, skinId: string) {
    const old = this.remotes.get(id);
    if (!old) return;
    const player = this.netPlayers.find((p) => p.id === id);
    const fresh = this.makeAvatar(old.name, player?.hue ?? 0, skinId);
    fresh.group.position.copy(old.group.position);
    fresh.group.quaternion.copy(old.group.quaternion);
    for (const key of ['head', 'armL', 'armR', 'legL', 'legR'] as const) fresh[key].rotation.copy(old[key].rotation);
    fresh.armor.update(old.armor?.ids);
    fresh.track = old.track;
    fresh.yaw = old.yaw;
    fresh.pitch = old.pitch;
    fresh.held = old.held;
    fresh.offhand = old.offhand;
    fresh.alive = old.alive;
    fresh.seen = old.seen;
    fresh.walk = old.walk;
    fresh.swing = old.swing;
    fresh.headPitch = old.headPitch;
    fresh.group.visible = old.group.visible;
    this.updateRemoteHeld(fresh);
    this.remoteGroup?.add(fresh.group);
    this.dropRemote(id);
    this.remotes.set(id, fresh);
  }

  /** 2.13: aktualna skórka gracza – także poza sesją sieciową (podgląd w plecaku). */
  getSkinId(): string {
    if (!this.netSkin) this.netSkin = loadSkinId();
    return this.netSkin;
  }

  /** Zmiana własnej skórki (z ekranu opcji/poczekalni) – bez restartu świata. */
  setSkin(id: string) {
    const prev = this.netSkin;
    this.netSkin = skinById(id).id;
    if (this.selfAvatar && this.selfAvatar.skinId !== this.netSkin) this.disposeSelfAvatar();
    // Własna głowa w HUD zmienia się natychmiast, bez czekania na obsadę.
    this.netPlayers = this.netPlayers.map((p) => (p.self ? { ...p, skin: this.netSkin } : p));
    if (this.net) {
      this.net.skin = this.netSkin;
      // 2.12: inni widzą nową skórkę od razu – odświeżamy wpis w presence.
      if (prev !== this.netSkin) this.net.updatePresence?.();
    }
    this.message(`Skórka zmieniona na „${skinById(id).name}”.`);
    this.emitHud();
  }

  /** Czy gra jest w sesji sieciowej (UI ukrywa wtedy ekran pauzy „pauzujący świat”). */
  get multiplayer(): boolean {
    return !!this.net;
  }

  /** True when solid rock covers the player – used for cave ambience. */
  private checkUnderground() {
    const x = Math.floor(this.body.pos.x), y = Math.floor(this.body.pos.y), z = Math.floor(this.body.pos.z);
    for (let dy = 1; dy <= 26; dy++) {
      const id = this.world.peekBlock(x, y + dy, z);
      if (id === B.AIR) continue;
      this.underground = IS_SOLID[id] !== 0 || RENDER[id] === 1;
      return;
    }
    this.underground = false;
  }

  private initWeather() {
    const N = 420;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 36;
      pos[i * 3 + 1] = Math.random() * 22;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 36;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // 2.18: kropla deszczu to pikselowy „pasek” z paczki (`environment/rain.png`).
    const rainTex = spriteTexture('rain');
    this.rain = new THREE.Points(
      this.rainGeo,
      rainTex
        ? new THREE.PointsMaterial({ map: rainTex, color: 0xffffff, size: 1.1, sizeAttenuation: true, transparent: true, opacity: 0.75, alphaTest: 0.05, fog: false, depthWrite: false })
        : new THREE.PointsMaterial({ color: 0xb7d4ff, size: 2.1, sizeAttenuation: false, transparent: true, opacity: 0.55, fog: false, depthWrite: false })
    );
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.scene.add(this.rain);
  }

  giveStarterItems() {
    const inv = this.inventory;
    if (this.mode === 'creative') {
      const hot = [B.GRASS, B.STONE, B.PLANKS, B.LOG, B.GLASS, B.BRICK, B.TORCH, B.GLOWSTONE, B.TNT];
      hot.forEach((id, i) => (inv.slots[i] = { id, count: 64 }));
    } else {
      inv.slots.fill(null);
    }
  }

  findSpawn() {
    for (let r = 0; r < 800; r += 8) {
      for (let a = 0; a < Math.max(1, r / 2); a++) {
        const ang = (a / Math.max(1, r / 2)) * Math.PI * 2;
        const x = Math.floor(Math.cos(ang) * r), z = Math.floor(Math.sin(ang) * r);
        const s = this.world.surface(x, z);
        if (s.h > SEA + 1 && s.biome !== 'Ocean' && s.biome !== 'Góry') {
          // 2.8.1: liście są pełnymi blokami, więc `heightAt` może wskazać
          // koronę drzewa. Zejdź do prawdziwego gruntu, żeby gracz nie
          // zaczynał na czubku dębu.
          let y = this.world.heightAt(x, z);
          let guard = 0;
          while (y > 1 && guard++ < 96) {
            const id = this.world.getBlock(x, y, z);
            if (id === B.LEAVES || id === B.BIRCH_LEAVES || id === B.ACACIA_LEAVES || id === B.JUNGLE_LEAVES || id === B.LOG || id === B.BIRCH_LOG || id === B.ACACIA_LOG) y--;
            else break;
          }
          while (y > 1 && !IS_SOLID[this.world.getBlock(x, y, z)]) y--;
          // Nie startuj w wodzie ani pod nią.
          if (isWater(this.world.getBlock(x, y, z))) continue;
          this.spawnPoint.set(x + 0.5, y + 1, z + 0.5);
          return;
        }
      }
    }
    this.spawnPoint.set(0.5, 100, 0.5);
  }

  computeOffsets() {
    const R = this.renderDistance;
    this.offsets = [];
    for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) if (dx * dx + dz * dz <= R * R + 1) this.offsets.push([dx, dz]);
    this.offsets.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]));
    // 2.28: nowa kolejka – wymuś przeliczenie pod kątem patrzenia.
    this.chunkOrder = this.offsets.slice();
    this.chunkOrderTimer = 0;
  }

  /**
   * 2.28 (odpowiednik Sodium): chunki w polu widzenia i blisko gracza budują
   * się pierwsze. Sortowanie jest leniwe – tylko po obrocie o ~0,4 rad albo
   * co pół sekundy, bo sortowanie kilkuset par na każdą klatkę zjadłoby zysk.
   */
  private refreshChunkOrder(dt: number) {
    if (!this.offsets.length) return;
    this.chunkOrderTimer -= dt;
    const dyaw = Math.abs(this.yaw - this.chunkOrderYaw);
    const turned = !(dyaw < 0.4) && !(dyaw > Math.PI * 2 - 0.4);
    if (!turned && this.chunkOrderTimer > 0) return;
    this.chunkOrderTimer = 0.5;
    this.chunkOrderYaw = this.yaw;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    this.chunkOrder = sortChunkOffsets(this.offsets, fx, fz);
  }

  /** 2.28: zasięg pasma LOD w blokach (0 = wyłączone / Nether). */
  lodFar(): number {
    if (!this.lodEnabled || this.isInNether || this.world.city) return 0;
    return lodRange(this.renderDistance, CS) * this.governor.profile.lodScale;
  }

  /** Włącz/wyłącz teren w oddali (ekran ustawień). */
  setLodEnabled(on: boolean) {
    if (this.lodEnabled === on) return;
    this.lodEnabled = on;
    this.clearLod();
  }

  private clearLod() {
    for (const m of this.lodTiles) {
      this.lodGroup.remove(m);
      m.geometry.dispose();
    }
    this.lodTiles = [];
    this.lodKey = '';
  }

  /**
   * 2.28 (Distant Horizons): tani teren **za horyzontem**.
   *
   * Kafle powstają partiami (inaczej pierwszy skok o 128 bloków zamroziłby
   * klatkę), a stare znikają od razu. Siatki są obniżone o 1,6 bloku, więc
   * pod prawdziwymi chunkami chowają się w depth-buforze i nie migoczą.
   */
  private updateLod(dt: number) {
    this.lodTimer -= dt;
    if (this.lodTimer > 0) return;
    this.lodTimer = 0.5;
    const outer = this.lodFar();
    if (!outer || this.loadingProgress < 0.9) {
      if (this.lodTiles.length) this.clearLod();
      return;
    }
    const px = this.body.pos.x, pz = this.body.pos.z;
    const inner = this.renderDistance * CS;
    const ring = lodRing(px, pz, inner, outer, LOD_TILE);
    // Pierścień zmienia się dopiero po przekroczeniu granicy kafla (albo
    // zasięgu), więc klucz opiera się na pozycji kafla, nie na pikselach.
    const key = Math.floor(px / LOD_TILE) + ',' + Math.floor(pz / LOD_TILE) + ':' + Math.round(outer);
    if (key === this.lodKey) return;
    const want = new Map<string, number>();
    for (const r of ring) want.set(r.ox + ',' + r.oz, r.dist);

    // Usuń kafle, których już nie ma w pierścieniu.
    if (this.lodTiles.length) {
      const kept: THREE.Mesh[] = [];
      for (const m of this.lodTiles) {
        if (want.has(m.userData.k as string)) kept.push(m);
        else {
          this.lodGroup.remove(m);
          m.geometry.dispose();
        }
      }
      this.lodTiles = kept;
    }
    const have = new Set(this.lodTiles.map((m) => m.userData.k as string));
    let budget = 12;
    for (const r of ring) {
      const k = r.ox + ',' + r.oz;
      if (have.has(k)) continue;
      if (budget-- <= 0) break;
      const t = buildLodTile(this.world, r.ox, r.oz, LOD_TILE, lodStepFor(r.dist), 1.6);
      // Kolory wierzchołków idą do GPU jako liniowe – bez tej korekty
      // horyzont byłby wyprany (renderer robi konwersję sRGB na wyjściu).
      for (let i = 0; i < t.colors.length; i++) t.colors[i] = Math.pow(t.colors[i], 2.2);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(t.positions, 3));
      g.setAttribute('color', new THREE.BufferAttribute(t.colors, 3));
      g.setIndex(new THREE.BufferAttribute(t.indices, 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.lodMat);
      mesh.userData.k = k;
      mesh.renderOrder = -2;
      mesh.frustumCulled = true;
      this.lodGroup.add(mesh);
      this.lodTiles.push(mesh);
    }
    // Klucz zapamiętujemy tylko po zbudowaniu kompletu – inaczej budżet
    // przerwałby pracę i kolejne wywołanie uznałoby, że nic nie zostało.
    this.lodKey = this.lodTiles.length >= want.size ? key : '';
  }

  setRenderDistance(r: number) {
    this.renderDistance = r;
    this.drawDistance = drawDistanceChunks(r, this.governor.profile);
    this.computeOffsets();
    this.updateChunkVisibility(true);
  }

  /**
   * 2.32: realna odległość widzenia w blokach (zasięg rysowania × 16).
   *
   * Mgła kończy się dokładnie tam, gdzie kończą się siatki, więc obcięcie
   * zasięgu przez automat jakości nie zostawia „urwanego” horyzontu.
   */
  viewDistance(): number {
    return Math.max(2, Math.min(this.drawDistance, this.renderDistance)) * CS;
  }

  /**
   * 2.32: nakłada profil automatu jakości na renderowanie.
   *
   * Na słabym sprzęcie najdroższe są wierzchołki i wypełnianie pikseli, a nie
   * sama logika gry. Dlatego automat nie tylko zwalnia budowę chunków, ale
   * przede wszystkim zmniejsza zasięg rysowania, obniża rozdzielczość i tnie
   * cząsteczki. Chunki zostają w pamięci – powrót do wyższej jakości jest
   * natychmiastowy, bez ponownego generowania świata.
   */
  private applyPerfProfile(p: PerfProfile) {
    this.appliedTier = this.governor.tier;
    this.drawDistance = drawDistanceChunks(this.renderDistance, p);
    this.gfx.particleScale = p.particleScale;
    // 4.51.2: profil minimalny wyłącza chmury (duże pole półprzezroczystego
    // wypełnienia); przy powrocie w górę wraca wybór gracza.
    this.gfx.clouds = this.cloudsUser && p.clouds;
    if (this.rainGeo) this.rainGeo.setDrawRange(0, Math.floor(420 * p.particleScale));
    this.updateChunkVisibility(true);
    this.applyResScale();
    this.emitHud();
  }

  /**
   * 2.32: rysuje tylko chunki w zasięgu `drawDistance`.
   *
   * Wołane przy zmianie profilu i przy przejściu gracza do następnego chunka
   * (a nie co klatkę), więc koszt to jedno przejście po ~170 siatkach.
   */
  private updateChunkVisibility(force = false) {
    const pcx = Math.floor(this.body.pos.x / CS), pcz = Math.floor(this.body.pos.z / CS);
    if (!force && pcx === this.visCx && pcz === this.visCz) return;
    this.visCx = pcx;
    this.visCz = pcz;
    const r = Math.min(this.drawDistance, this.renderDistance);
    for (const c of this.world.chunks.values()) {
      if (!c.built) continue;
      const d = Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz));
      const vis = d <= r;
      for (const m of c.meshes) m.visible = vis;
    }
  }

  private visCx = Number.NaN;
  private visCz = Number.NaN;

  /**
   * 2.0: nakłada ustawienia graficzne w czasie rzeczywistym – wywoływane
   * przez ekran opcji i automat ustawień. Nie wymaga restartu świata.
   */
  applyGfx(o: {
    renderDistance?: number;
    pixelRatio?: number;
    particles?: number;
    clouds?: boolean;
    dynamicResolution?: boolean;
    fpsCap?: number;
    lod?: boolean;
    autoQuality?: boolean;
    chunkBudgetMs?: number;
    chunksPerFrame?: number;
    unloadMargin?: number;
    autoJump?: boolean;
    autoAttack?: boolean;
    haptics?: boolean;
    viewBobbing?: boolean;
    showFps?: boolean;
    entityDistance?: number;
  }) {
    if (o.renderDistance !== undefined && o.renderDistance !== this.renderDistance) this.setRenderDistance(o.renderDistance);
    if (o.pixelRatio !== undefined) {
      this.basePixelRatio = Math.max(0.6, Math.min(3, o.pixelRatio));
      this.applyResScale();
    }
    if (o.particles !== undefined) {
      this.gfx.particleScale = Math.max(0, Math.min(1, o.particles));
      if (this.rainGeo) this.rainGeo.setDrawRange(0, Math.floor(420 * this.gfx.particleScale));
    }
    if (o.clouds !== undefined) {
      this.cloudsUser = o.clouds;
      this.gfx.clouds = o.clouds && this.governor.profile.clouds;
    }
    if (o.dynamicResolution !== undefined) {
      this.drEnabled = o.dynamicResolution;
      if (!this.drEnabled && this.resScale !== 1) {
        this.resScale = 1;
        this.applyResScale();
      }
    }
    if (o.fpsCap !== undefined) {
      this.fpsCap = o.fpsCap > 0 ? Math.max(10, Math.min(240, o.fpsCap)) : 0;
      this.governor.setFpsCap(this.fpsCap);
    }
    if (o.lod !== undefined) this.setLodEnabled(o.lod);
    if (o.autoQuality !== undefined && o.autoQuality !== this.autoQuality) {
      this.autoQuality = o.autoQuality;
      this.governor.reset();
      this.perfLabel = 'pełny';
    }
    if (o.chunkBudgetMs !== undefined) this.gfx.chunkBudgetMs = Math.max(3, Math.min(24, o.chunkBudgetMs));
    if (o.chunksPerFrame !== undefined) this.gfx.chunksPerFrame = Math.max(1, Math.min(6, o.chunksPerFrame));
    if (o.unloadMargin !== undefined) this.gfx.unloadMargin = Math.max(1, Math.min(4, o.unloadMargin));
    if (o.autoJump !== undefined) this.autoJump = o.autoJump;
    if (o.autoAttack !== undefined) this.autoAttack = o.autoAttack;
    if (o.haptics !== undefined) this.haptics = o.haptics;
    if (o.viewBobbing !== undefined) this.viewBobbing = o.viewBobbing;
    if (o.showFps !== undefined) this.showFps = o.showFps;
    if (o.entityDistance !== undefined) this.entityDistance = Math.max(.5, Math.min(1.5, o.entityDistance));
    this.emitHud();
  }

  /** Stosuje bieżącą skalę rozdzielczości do renderera. */
  private applyResScale() {
    try {
      const scale = profileResScale(this.resScale, this.governor.profile);
      // 4.51.2: podłoga0,4 – na najwolniejszym sprzęcie liczy się każdy
      // piksel, a profil minimalny właśnie tam schodzi.
      this.renderer.setPixelRatio(Math.max(0.4, this.basePixelRatio * scale));
    } catch {
      /* renderer może być już zniszczony przy wyłączaniu gry */
    }
  }

  /** Krótkie wibracje (jeśli urządzenie wspiera i gracz ich chce). */
  private buzz(ms: number) {
    if (!this.haptics) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* brak wsparcia – ignoruj */
    }
  }

  /** Publiczne: przelicza cel (crosshair albo palec) bez czekania na klatkę. */
  refreshTarget() {
    this.updateInteraction(0);
  }

  /**
   * 2.0: tapnięcie palcem (tryb „Tapnij”). Najpierw sprawdzamy, czy pod
   * palcem jest mob (atak), a gdy nie – używamy/postawiamy jak PPM.
   * 2.5: tapnięcie po mieszkańcu otwiera handel (wcześniej uderzało go, co
   * budziło golemy!), a tapnięcie wilka z surowym mięsem go oswoiło.
   */
  touchTap(nx: number, ny: number) {
    if (this.ui !== 'playing') return;
    const prev = this.touchAim;
    this.touchAim = { x: nx, y: ny };
    this.refreshTarget();
    const { mob, dist } = this.findMobTarget(3.5);
    const blockDist = this.target ? this.target.dist : Infinity;
    const held = this.selectedStack();
    const player = this.findPlayerTarget(3.5);
    if (player && (!mob || player.dist < dist)) {
      if (this.attackCooldown <= 0) this.attackPlayer(player.id);
      this.touchAim = prev;
      return;
    }
    if (mob && dist < blockDist && (mob.type === 'villager' || mob.type === 'wandering_trader') && !mob.dead) {
      this.openTrade(mob);
    } else if (mob && dist < blockDist && mob.type === 'piglin' && !mob.dead && mob.goldSafe && held?.id === I.GOLD) {
      // 4.52.4: barter (1.16) – neutralny piglin przyjmuje sztabkę złota
      // i rzuca losowy towar z przybliżonej tabeli.
      this.placeCooldown = 0;
      this.consumeSelected();
      const drop = rollBarter();
      if (!this.inventory.add(drop.id, drop.count)) {
        this.spawnDrop(drop.id, drop.count, mob.body.pos.x, mob.body.pos.y + 1, mob.body.pos.z);
      }
      this.message(`Piglin handluje: ${ITEMS[drop.id]?.name ?? '?'} ×${drop.count}.`);
    } else if (mob && dist < blockDist && mob.type === 'wolf' && !mob.tamed && !mob.dead && held?.id === I.BONE) {
      this.placeCooldown = 0;
      this.tryUse();
    } else if (mob && dist < blockDist && this.attackCooldown <= 0) {
      this.tryAttack();
    } else {
      this.placeCooldown = 0;
      this.tryUse();
    }
    this.touchAim = prev;
  }

  // ---------- Events ----------
  private on(t: EventTarget, type: string, fn: EventListener, opts?: AddEventListenerOptions) {
    t.addEventListener(type, fn, opts);
    this.listeners.push([t, type, fn, opts]);
  }

  /**
   * 2.15: dopasowanie płótna do **faktycznego** rozmiaru kontenera.
   *
   * Kontener (`absolute inset-0` w powłoce przypiętej do widocznego ekranu)
   * ma zawsze realny rozmiar – także po pełnym ekranie i wymuszonym obrocie.
   * Zmieniamy bufor rysowania tylko wtedy, gdy rozmiar naprawdę się zmienił,
   * więc metoda jest tania i można ją wołać często.
   */
  syncViewport() {
    const el = this.container;
    if (!el || !this.renderer || !this.camera) return;
    const w = Math.max(1, Math.round(el.clientWidth || 0));
    const h = Math.max(1, Math.round(el.clientHeight || 0));
    if (w === this.viewW && h === this.viewH) return;
    this.viewW = w;
    this.viewH = h;
    // updateStyle = false: rozmiar CSS trzyma `width/height: 100%`,
    // więc przeglądarka nigdy nie rozciąga starego bufora.
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /**
   * 2.15: po pełnym ekranie/orientacji przeglądarki zgłaszają nowy rozmiar
   * z opóźnieniem (animacja, obrót, pasek adresu). Mierzymy od razu i jeszcze
   * kilka razy w ciągu sekundy – każdy pomiar jest darmowy, gdy nic się nie
   * zmieniło.
   */
  scheduleViewportSync() {
    this.syncViewport();
    // Nie trzymamy nieskończonej listy timerów przy częstych zmianach paska
    // adresu – wystarczy kilka ostatnich serii.
    if (this.viewTimers.length > 64) {
      for (const t of this.viewTimers) clearTimeout(t);
      this.viewTimers = [];
    }
    for (const ms of [80, 200, 500, 1000]) {
      this.viewTimers.push(window.setTimeout(() => this.syncViewport(), ms));
    }
  }

  private bindViewport() {
    const bump = () => this.scheduleViewportSync();
    this.on(window, 'resize', bump);
    this.on(window, 'orientationchange', bump);
    this.on(document, 'fullscreenchange', bump);
    this.on(document, 'webkitfullscreenchange', bump);
    const vv = window.visualViewport;
    if (vv) this.on(vv, 'resize', bump);
    // ResizeObserver łapie zmiany, przy których `resize` nie leci (np. panel
    // chowany przez Reacta albo nowy rozmiar tuż po wejściu w pełny ekran).
    if (typeof ResizeObserver !== 'undefined') {
      try {
        this.viewRO = new ResizeObserver(() => this.syncViewport());
        this.viewRO.observe(this.container);
      } catch {
        this.viewRO = null;
      }
    }
  }

  private bindEvents() {
    const canvas = this.renderer.domElement;
    this.bindViewport();
    this.on(document, 'pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      // A successful asynchronous request may arrive after a container opened.
      // Never leave a visible GUI routing mouse input to the world canvas.
      if (this.locked && (this.orientationBlocked || portraitGameplayBlocked() || this.ui !== 'playing')) {
        document.exitPointerLock();
        return;
      }
      // 2.32: udało się przechwycić kursor – wracamy do zwykłego sterowania.
      if (this.locked) this.mouseFallback = false;
      // Sterowanie dotykowe nie korzysta z Pointer Lock. Na części telefonów
      // jego nieudana aktywacja natychmiast pauzowała grę i zerowała gesty.
      if (!this.touchInput && !this.locked && this.ui === 'playing') this.setUI('paused');
      if (!this.locked && !this.touchInput) { this.mouseLeft = false; this.mouseRight = false; this.keys.clear(); }
      if (was && !this.locked) this.lastLockExit = performance.now();
    });
    // 2.5: odrzucona blokada kursora (np. cooldown Chrome po Esc) nie może
    // zostawić gracza bez żadnej reakcji – gra czeka na kolejne kliknięcie.
    this.on(document, 'pointerlockerror', () => {
      this.locked = false;
    });
    this.on(canvas, 'mousedown', ((e: MouseEvent) => {
      if (this.ui !== 'playing') return;
      // 2.32: gdy przeglądarka nie umie przechwycić kursora (iPad), mysz
      // i tak działa – nie blokujemy wtedy kliknięć próbą blokady, bo gracz
      // nigdy nie mógłby zaatakować ani postawić bloku.
      if (!this.locked && !this.mouseFallback) { this.lockPointer(); return; }
      Sfx.unlockAudio();
      if (e.button === 0) { this.mouseLeft = true; this.tryAttack(); }
      else if (e.button === 2) { this.mouseRight = true; this.placeCooldown = 0; this.tryUse(); }
      else if (e.button === 1) { e.preventDefault(); this.pickBlock(); }
    }) as EventListener);
    this.on(window, 'mouseup', ((e: MouseEvent) => {
      if (e.button === 0) { this.mouseLeft = false; this.breakProgress = 0; this.breakKey = ''; this.breakTickRemainder = 0; }
      if (e.button === 2) this.mouseRight = false;
    }) as EventListener);
    this.on(canvas, 'contextmenu', (e) => e.preventDefault());
    this.on(window, 'mousemove', ((e: MouseEvent) => {
      if (!this.locked) return;
      // 2.3: przy lornetcie celownik musi dać się ustawić precyzyjnie.
      const s = 0.0022 * this.sensitivity * (this.zooming ? 0.4 : 1);
      this.yaw -= e.movementX * s;
      this.pitch = mousePitch(this.pitch, e.movementY, s, this.invertMouse);
    }) as EventListener);
    this.on(document, 'visibilitychange', (() => {
      this.frameTimes?.reset(true);
      this.lastTime = performance.now();
      this.fpsFrames = this.fpsTime = 0;
    }) as EventListener);
    this.on(window, 'wheel', ((e: WheelEvent) => {
      if(this.sharedInputBlocked)return;
      if ((!this.locked && !this.mouseFallback) || this.ui !== 'playing') return;
      const scroll = hotbarScroll(this.wheelRemainder, e.deltaY, e.deltaMode, this.scrollSensitivity, this.discreteScroll);
      this.wheelRemainder = scroll.remainder;
      if (!scroll.steps) return;
      this.selected = (this.selected + scroll.steps % 9 + 9) % 9;
      this.emitHud();
    }) as EventListener, { passive: true });
    // 2.32: nasłuch sprzętu – klawiatura i mysz Bluetooth podłączone do
    // tabletu przełączają sterowanie zanim gracz zdąży się zdziwić.
    this.on(window, 'keydown', ((e: KeyboardEvent) => {
      this.noteHardware(e);
      this.onKeyDown(e);
    }) as EventListener);
    // Mysz bez Pointer Lock (typowy tablet): pozycja kursora jest znana,
    // więc obracamy kamerę o różnicę względem poprzedniego zdarzenia.
    this.on(window, 'mousemove', ((e: MouseEvent) => {
      this.noteHardware(e);
      if (!this.touchInput && !this.locked && this.mouseFallback && this.ui === 'playing') {
        const dx = Number.isFinite(this.lastMouseX) ? e.clientX - this.lastMouseX : 0;
        const dy = Number.isFinite(this.lastMouseY) ? e.clientY - this.lastMouseY : 0;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        const s = 0.0022 * this.sensitivity * (this.zooming ? 0.4 : 1) * 1.6;
        if (dx || dy) {
          this.yaw -= dx * s;
          this.pitch = mousePitch(this.pitch, dy, s, this.invertMouse);
        }
      }
    }) as EventListener);
    this.on(window, 'pointerdown', ((e: PointerEvent) => {
      if (e.pointerType === 'mouse') this.noteHardware(e);
      else if (e.pointerType === 'touch') this.noteTouch();
    }) as EventListener);
    this.on(window, 'pointermove', ((e: PointerEvent) => {
      if (e.pointerType === 'mouse') this.noteHardware(e);
    }) as EventListener, { passive: true });
    this.on(window, 'wheel', (() => {
      this.noteHardware({ type: 'wheel' });
    }) as EventListener, { passive: true });
    this.on(window, 'keyup', ((e: KeyboardEvent) => {
      this.keys.delete(e.code);
      // 2.5: dwuklik W na sprint liczony od nowa po puszczeniu klawisza –
      // wcześniej W→S→W w krótkim odstępie uruchamiało sprint.
      if (e.code === 'KeyW') this.lastW = 0;
    }) as EventListener);
    // Capture precedes the adapter's bubbling pagehide/leave listener.
    this.on(window, 'pagehide', () => this.save(), { capture: true });
    this.on(window, 'blur', () => this.cancelActions());
    this.on(window, 'pointercancel', () => this.cancelActions());
    this.on(window, 'mousemove', ((e: MouseEvent) => {
      if (!this.touchInput && this.ui === 'playing') this.reconcileMouseButtons(e.buttons);
    }) as EventListener);
    this.on(document, 'visibilitychange', () => {
      if (document.hidden) {
        this.cancelActions();
        this.save();
      }
    });
  }

  /** A missing mouseup (Alt-Tab, cancelled capture) must not keep mining
   * the floor while the player walks. Never infer a new press from movement. */
  private cancelActions() {
    this.keys.clear();
    this.mouseLeft = this.mouseRight = false;
    this.breakProgress = 0;
    this.breakKey = ''; this.breakTickRemainder = 0;
    this.bowDraw = -1;
    this.zooming = false;
    this.touchAim = this.aimDir = null;
  }

  private reconcileMouseButtons(buttons: number) {
    if (!(buttons & 1)) { this.mouseLeft = false; this.breakProgress = 0; this.breakKey = ''; this.breakTickRemainder = 0; }
    if (!(buttons & 2)) this.mouseRight = false;
  }

  /** Klawisze ruchu – powtórzenia (e.repeat) mają je po prostu utrzymywać. */
  static readonly HOLD_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight']);

  /**
   * 2.32: zapisuje sygnał sprzętu i ewentualnie przełącza tryb sterowania.
   *
   * Klawiatura wymaga dwóch sygnałów w krótkim odstępie (pojedyncze
   * przypadkowe naciśnięcie nie zmienia sterowania), mysz – jednego, bo
   * ruch względny to jednoznaczny dowód na prawdziwy wskaźnik.
   */
  private noteHardware(ev: Parameters<typeof hardwareHint>[0]) {
    // 2.32: czytamy pola WPROST ze zdarzenia. `code`, `pointerType` i
    // `movementX` to gettery na prototypie, więc kopiowanie przez
    // `{ ...ev }` gubiłoby je i wykrywanie nigdy by nie zadziałało.
    if (this.orientationBlocked) return;
    const kind = hardwareHint(ev);
    if (!kind) return;
    const now = performance.now();
    const gap = this.lastHardwareAt > 0 ? now - this.lastHardwareAt : Infinity;
    this.lastHardwareAt = now;
    this.hardwareSeen = kind;
    this.touchTaps = 0;
    if (!this.autoControl || !this.touchInput) return;
    if (kind === 'mouse' || gap < 2500) this.switchControl('desktop', true);
  }

  /** Dotknięcie ekranu – liczy się do powrotu na drążek po odłączeniu sprzętu. */
  private noteTouch() {
    if (!this.touchInput) this.touchTaps++;
  }

  /** Publiczne: przełączenie trybu sterowania (także z opcji w pauzie). */
  switchControl(kind: InputKind, auto = false) {
    const touch = kind === 'touch';
    if (touch === this.touchInput) return;
    this.touchInput = touch;
    this.mouseFallback = !touch;
    this.keys.clear();
    this.mouseLeft = this.mouseRight = false;
    if (!touch) {
      // Wyjście z trybu dotykowego: chowamy palec z celownika.
      this.touchAim = null;
      if (!document.pointerLockElement) this.lockPointer();
    } else if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        /* ignore */
      }
    }
    this.onControlChange?.(kind, auto);
    this.emitHud();
  }

  /**
   * 2.32: powrót na dotyk po ciszy w eterze (odłączone BT).
   *
   * Wołane raz na klatkę, koszt: jedna arytmetyka. Warunek jest celowo
   * ostrożny – 15 s bez sprzętu i trzy realne dotknięcia ekranu.
   */
  private checkHardwareIdle() {
    if (!this.autoControl || this.touchInput || !this.mouseFallback) return;
    if (this.hardwareSeen === null) return;
    const idle = performance.now() - this.lastHardwareAt;
    if (!shouldRestoreTouch(idle, this.touchTaps)) return;
    this.hardwareSeen = null;
    this.touchTaps = 0;
    this.switchControl('touch', true);
  }

  private onKeyDown(e: KeyboardEvent) {
    if (this.orientationBlocked || portraitGameplayBlocked()) return;
    if(this.sharedBusy&&!this.mobActionBusy){if(e.code==='Escape'){e.preventDefault();this.setUI('paused');}return;}
    if (this.ui === 'chat') return;
    // 2.5: Escape działa nawet, gdy fokus ma pole tekstowe (szukanie w
    // dzienniku, suwak w opcjach) – bez tego Esc „nic nie robił”, dopóki
    // gracz nie kliknął poza polem.
    if (e.code === 'Escape') {
      if (this.ui === 'paused' || this.ui === 'journal' || this.ui === 'waypoints') {
        e.preventDefault();
        this.setUI('playing');
        return;
      }
      if (['inventory', 'furnace', 'chest', 'enchant', 'trade', 'anvil', 'brewing'].includes(this.ui)) {
        e.preventDefault();
        this.closeInventory();
        return;
      }
      // 2.5: Esc pauzuje także, gdy blokada kursora nie jest aktywna (gdy jest,
      // wyjście z blokady samo wywołuje pauzę przez pointerlockchange).
      if (this.ui === 'playing' && !this.locked && !this.touchInput) {
        e.preventDefault();
        this.setUI('paused');
        return;
      }
    }
    // 2.3: pole nazwy w kowadle (i każdy inny input) ma pierwszeństwo dla
    // pozostałych klawiszy – inaczej litera „e” zamykałaby ekran w trakcie pisania.
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    if (this.ui === 'journal' || this.ui === 'waypoints' || this.ui === 'plots') {
      if (
        e.code === 'Escape' ||
        (this.ui === 'waypoints' && e.code === 'KeyK') ||
        (this.ui === 'plots' && e.code === 'KeyP')
      ) {
        e.preventDefault();
        this.setUI('playing');
      }
      return;
    }
    if (this.ui === 'inventory' || this.ui === 'furnace' || this.ui === 'chest' || this.ui === 'enchant' || this.ui === 'trade' || this.ui === 'anvil' || this.ui === 'brewing') {
      if (e.code === 'KeyE') {
        e.preventDefault();
        this.closeInventory();
      }
      return;
    }
    // 2.5: ekran śmierci obsługuje klawiaturę – Enter albo R odradza.
    if (this.ui === 'dead') {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyR') {
        e.preventDefault();
        this.respawn();
      }
      return;
    }
    // 2.5: Esc w pauzie wraca do gry (jak w klasyku); wcześniej pauzę można
    // było opuścić wyłącznie myszą.
    if (this.ui === 'paused') {
      if (e.code === 'Escape') {
        e.preventDefault();
        this.setUI('playing');
      }
      return;
    }
    // 2.5: klawisze działają też bez aktywnej blokady kursora (np. po
    // Alt-Tabs albo odrzuconym Pointer Lock) – blokada jest potrzebna tylko
    // do rozglądania się myszą. Wcześniej całe sterowanie „zamierało”,
    // dopóki gracz nie kliknął ponownie w ekran.
    if (this.ui !== 'playing') return;
    // Prevent browser shortcuts before the repeat branch too (Ctrl+W closes
    // tabs, Ctrl+S saves the page). Do not intercept typing or menu shortcuts.
    if (Game.HOLD_KEYS.has(e.code) || (e.ctrlKey && ['KeyQ', 'KeyE', 'KeyF'].includes(e.code))) e.preventDefault();
    if (e.repeat) {
      // Przytrzymane klawisze pozostają wciśnięte, ale akcje jednorazowe
      // (E, Q, J…) nie mogą odpalać się wielokrotnie – wcześniej trzymanie
      // „E” otwierało i zamykało ekwipunek w kółko.
      if (Game.HOLD_KEYS.has(e.code)) this.keys.add(e.code);
      return;
    }
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') this.message('Sprint: R lub dwa razy W. Ctrl+W bywa zarezerwowane przez przeglądarkę.');
    if (e.code === 'F1') { e.preventDefault(); this.hideHud = !this.hideHud; this.emitHud(); return; }
    if (e.code === 'F2') { e.preventDefault(); this.takeScreenshot(); return; }
    if (e.code === 'F3') { e.preventDefault(); this.debug = !this.debug; this.emitHud(); return; }
    if (e.code === 'F5') { e.preventDefault(); this.cameraMode = ((this.cameraMode + 1) % 3) as 0 | 1 | 2; this.emitHud(); return; }
    if (e.code === 'KeyM') { this.showMinimap = !this.showMinimap; this.emitHud(); return; }
    if (e.code === 'KeyJ') { e.preventDefault(); this.setUI('journal'); return; }
    if (e.code === 'KeyK') { e.preventDefault(); this.setUI('waypoints'); return; }
    if (e.code === 'KeyP') { e.preventDefault(); this.setUI('plots'); return; }
    if (e.code.startsWith('Digit') || e.code.startsWith('Numpad')) {
      const n = parseInt(e.code.slice(e.code.startsWith('Digit') ? 5 : 6), 10);
      if (n >= 1 && n <= 9) { this.selected = n - 1; this.emitHud(); }
    }
    if (e.code === 'KeyE') { this.openInventory(false); return; }
    if (e.code === 'KeyT') { e.preventDefault(); this.chatInitialText = ''; this.setUI('chat'); return; }
    if (e.code === 'Slash' || e.key === '/') { e.preventDefault(); this.chatInitialText = '/'; this.setUI('chat'); return; }
    // 2.5: Ctrl+Q wyrzuca cały stos (Q – pojedynczy przedmiot, jak w klasyku).
    if (e.code === 'KeyQ') { this.dropItem(e.ctrlKey); }
    if (e.code === 'KeyF' && !e.repeat) { e.preventDefault(); this.swapHands(); }
    if (e.code === 'Space') {
      const now = performance.now();
      if (this.mode === 'creative' && now - this.lastSpace < 300) { this.toggleFly(); }
      this.lastSpace = now;
    }
    if (e.code === 'KeyW') {
      const now = performance.now();
      if (this.lastW > 0 && now - this.lastW < 280) this.sprinting = true;
      this.lastW = now;
    }
    if (['Space', 'ControlLeft', 'ControlRight', 'Tab'].includes(e.code)) e.preventDefault();
    this.keys.add(e.code);
  }

  lockPointer() {
    if (this.orientationBlocked || portraitGameplayBlocked() || this.touchInput || this.ui !== 'playing') return;
    const c = this.renderer.domElement as HTMLCanvasElement & {
      requestPointerLock: (opts?: { unadjustedMovement?: boolean }) => unknown;
    };
    // 2.5: surowy ruch myszy (bez przyspieszania z ustawień systemowych) daje
    // celowanie jak w prawdziwym FPS; starsze przeglądarki dostają zwykłą wersję.
    // 2.32: na tablecie blokada kursora często nie jest dostępna (Safari
    // na iPadzie nie ma jej wcale). Wtedy nie poddajemy się – kamerę
    // obraca różnica pozycji kursora, a nie `movementX`, więc mysz i tak
    // działa. Włączamy to po pierwszej nieudanej próbie.
    // 2.32: tryb „bez blokady” włączamy TYLKO na urządzeniu dotykowym
    // (tam Pointer Lock często nie istnieje – iPad). Na komputerze nieudana
    // próba (np. cooldown Chrome po Esc) nie może przestawić sterowania:
    // gracz dostaje normalną podpowiedź „kliknij, aby kontynuować”.
    const touchDevice = (navigator.maxTouchPoints ?? 0) > 0;
    const enableFallback = () => {
      if (!touchDevice) return;
      this.mouseFallback = true;
      this.lastMouseX = Number.NaN;
      this.lastMouseY = Number.NaN;
      this.emitHud();
    };
    try {
      const p = c.requestPointerLock({ unadjustedMovement: true });
      if (p && typeof (p as Promise<void>).catch === 'function') {
        (p as Promise<void>).catch(() => {
          if (this.ui !== 'playing') return;
          try {
            const fallback = c.requestPointerLock();
            if (fallback && typeof (fallback as Promise<void>).catch === 'function') (fallback as Promise<void>).catch(enableFallback);
            else enableFallback();
          } catch { enableFallback(); }
        });
      }
    } catch { enableFallback(); }
  }

  /** Landscape-only gameplay. Keep open containers/cursor intact; do not
   * resume held actions automatically when the phone rotates back.
   */
  setOrientationBlocked(blocked: boolean) {
    if (this.orientationBlocked === blocked) return;
    this.orientationBlocked = blocked;
    if (!blocked) return;
    this.cancelActions();
    this.sprinting = false;
    if (this.ui === 'playing') this.setUI('paused');
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* unsupported */ }
  }

  setUI(s: UIState) {
    if ((this.orientationBlocked || portraitGameplayBlocked()) && s !== 'paused' && s !== 'dead') return;
    if (this.sharedBusy && !this.sharedExecuting && !this.mobActionBusy) { if (s === 'paused') { this.ui = s; this.onUI(s); } return; }
    this.wheelRemainder = 0;
    const prev = this.ui;
    this.ui = s;
    this.breakProgress = 0; this.breakKey = ''; this.breakTickRemainder = 0;
    try {
      if (s === 'playing') {
        this.lockPointer();
        Sfx.unlockAudio();
      } else if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch (e) {
      // Pointer lock / audio can be blocked by the browser: never let that
      // stop the game from switching state (the React UI stays in sync).
      console.warn('setUI side effect failed', e);
    }
    // 2.31: zamknięcie skrzyni ma własny dźwięk, jak `block.chest.close`.
    // Tylko przy realnym wyjściu ze skrzyni – inaczej każde inne okno
    // powtarzałoby trzaśnięcie wiekiem.
    if (prev === 'chest' && s !== 'chest' && this.chestPos) {
      if (this.enderChestOpen) {
        this.saveEnderChest();
        this.enderChestOpen = false;
      }
      Sfx.playChest(false, this.chestPos.x + 0.5, this.chestPos.y + 0.5, this.chestPos.z + 0.5);
      this.chestPos = null;
    }
    if (s === 'paused') this.save();
    // Leaving the inventory must never eat the items sitting in the grid.
    if (s !== 'inventory' && s !== 'chest' && s !== 'furnace' && s !== 'enchant') {
      for (const left of this.inventory.returnGrid()) {
        if (left) this.spawnDrop(left.id, left.count, this.body.pos.x, this.body.pos.y + 1, this.body.pos.z, left.dur, undefined, undefined, undefined, left.ench, left.name);
      }
    }
    // …i dla mieszkańca, z którym właśnie handlowano.
    if (s !== 'trade' && this.tradeMob) this.tradeMob = null;
    // …same for the item waiting in the enchanting table.
    if (s !== 'enchant' && this.enchantItem) {
      const it = this.enchantItem;
      this.enchantItem = null;
      this.enchOptions = [];
      if (!this.inventory.add(it.id, it.count, it.dur, it.ench, it.name)) {
        this.spawnDrop(it.id, it.count, this.body.pos.x, this.body.pos.y + 1, this.body.pos.z, it.dur, undefined, undefined, undefined, it.ench, it.name);
      }
    }
    this.keys.clear();
    this.mouseLeft = this.mouseRight = false;
    this.bowDraw = -1;
    this.zooming = false;
    this.touchAim = null;
    if (s !== 'anvil') this.anvilPos = null;
    if (s !== 'brewing') this.brewingPos = null;
    if (s === 'anvil' && this.anvilPos) this.returnHeldStack();
    this.onUI(s);
  }

  openInventory(table: boolean) {
    this.craftingTable = table;
    this.setUI('inventory');
  }

  /** Returns a held UI stack safely, spilling it instead of silently dropping it. */
  private returnHeldStack() {
    const held = this.inventory.cursor;
    if (!held || this.inventory.returnCursor()) return;
    this.inventory.cursor = null;
    this.discardStack(held, held.count);
    this.message('Brak miejsca – przedmiot z kursora upadł na ziemię.');
  }

  closeInventory() {
    if (this.sharedBusy && !this.mobActionBusy) return;
    if(this.inventory.cursor&&this.ui==='chest'&&this.net?.sharedContainers){
      if (this.sharedBusy) return; // a mob commit holds the transfer fence; the cursor returns after it lands
      const c=this.currentChest();if(c?.revision!==undefined)void this.performSharedChestAction({...c,d:this.isInNether?'n':'o',revision:c.revision,destroyed:false},()=>this.returnHeldStack()).then(ok=>{if(ok&&!this.sharedDisposed)this.closeInventory();});return;
    }
    this.returnHeldStack();
    this.furnacePos = null;
    this.enchantPos = null;
    // `setUI` gra trzaśnięcie wiekiem skrzyni (prev === 'chest') i samo
    // zeruje `chestPos`; zerujemy go też tutaj, gdy okno było inne.
    this.enderChestOpen = false;
    this.setUI('playing');
    this.chestPos = null;
    this.emitHud();
  }

  // ---------- Handel z mieszkańcami (1.6) ----------

  openTrade(mob: Mob) {
    if ((mob.type !== 'villager' && mob.type !== 'wandering_trader') || mob.dead) return;
    if (!mob.trade) mob.trade = createVillagerState(mob.profession, this.nowSeconds());
    this.tradeMob = mob;
    this.setUI('trade');
  }

  closeTrade() {
    if(this.sharedInputBlocked)return;
    this.returnHeldStack();
    this.tradeMob = null;
    this.setUI('playing');
    this.emitHud();
  }

  /** Czas w sekundach – używany do uzupełniania zapasów mieszkańców. */
  private nowSeconds(): number {
    return performance.now() / 1000;
  }

  /** Nazwa rozmówcy razem z jego poziomem („Rolnik (Czeladnik)”). */
  tradeTitle(): string {
    const st = this.tradeMob?.trade;
    return st ? villagerTitle(st) : 'Mieszkaniec';
  }

  tradeLevel(): number {
    const st = this.tradeMob?.trade;
    return st ? villagerLevel(st) : 1;
  }

  tradeProgress(): number {
    const st = this.tradeMob?.trade;
    return st ? villagerProgress(st) : 0;
  }

  /** Ile sekund zostało do uzupełnienia zapasów. */
  tradeRestockIn(): number {
    const st = this.tradeMob?.trade;
    return st ? restockIn(st, this.nowSeconds()) : 0;
  }

  /** Bieżące oferty mieszkańca, gotowe do wyświetlenia. */
  tradeRows(): TradeRow[] {
    const st = this.tradeMob?.trade;
    if (!st) return [];
    restockIfDue(st, this.nowSeconds());
    return offersFor(st).map((offer, index) => ({
      index,
      offer,
      left: usesLeft(st, offer),
      max: offer.uses,
      blocked: this.tradeBlocked(st, offer),
    }));
  }

  private tradeBlocked(st: VillagerState, offer: TradeOffer): TradeBlock {
    if (usesLeft(st, offer) <= 0) return 'uses';
    // W trybie kreatywnym towar jest darmowy (zapasy nadal obowiązują),
    // ale pełny ekwipunek nie może po cichu pożreć odebranego przedmiotu.
    if (this.mode === 'creative') return this.inventory.canAdd(offer.get.id, offer.get.count) ? 'ok' : 'space';
    return canTrade(st, this.inventory, offer);
  }

  /** Wykonuje wymianę o podanym numerze. Zwraca false, gdy się nie udała. */
  tradeWith(i: number): boolean {
    if(this.tradeMob?.dead)return false;
    if(this.tradeMob&&this.sharedMobAction(this.tradeMob,()=>{const mob=this.mobs.find(m=>m.netId===this.tradeMob?.netId);if(mob)this.tradeMob=mob;this.tradeWith(i);}))return false;
    const st = this.tradeMob?.trade;
    if (!st) return false;
    const row = this.tradeRows()[i];
    if (!row) return false;
    if (row.blocked === 'uses') {
      this.message('Zapasy tej oferty się wyczerpały – mieszkaniec uzupełni je po chwili.');
      return false;
    }
    if (row.blocked === 'items') {
      this.message('Nie masz dość towaru na tę wymianę.');
      return false;
    }
    if (row.blocked === 'space') {
      this.message('Brak miejsca w ekwipunku na towar z wymiany.');
      return false;
    }
    const before = villagerLevel(st);
    if (this.mode === 'creative') {
      if (!this.inventory.add(row.offer.get.id, row.offer.get.count)) return false;
      st.used[row.offer.key] = (st.used[row.offer.key] ?? 0) + 1;
      st.xp += row.offer.xp;
    } else if (!applyTrade(st, this.inventory, row.offer)) {
      return false;
    }
    this.trades++;
    this.gainXp(row.offer.xp);
    this.unlock('trade');
    if (this.trades >= 25) this.unlock('merchant');
    Sfx.playPop();
    const got = `${displayName(row.offer.get.id)} ×${row.offer.get.count}`;
    const after = villagerLevel(st);
    this.message(after > before ? `${got} – mieszkańcowi przybyło doświadczenia (poziom ${after}).` : `${got} w zamian za towar.`);
    this.emitHud();
    return true;
  }

  /** Klucz pieca z prefiksem wymiaru – piec w Netherze nie koliduje z piecem w nadświecie. */
  private fKey(x: number, y: number, z: number) {
    return (this.isInNether ? 'n:' : '') + furnaceKey(x, y, z);
  }

  /** Klucz skrzyni z prefiksem wymiaru. */
  private cKey(x: number, y: number, z: number) {
    return (this.isInNether ? 'n:' : '') + chestKey(x, y, z);
  }

  openFurnace(x: number, y: number, z: number) {
    if (!this.canModify(x, z)) { this.message('Ten pojemnik jest na chronionej działce.'); return; }
    const key = this.fKey(x, y, z);
    const bid = this.world.peekBlock(x, y, z);
    const kind: FurnaceKind = bid === B.BLAST_FURNACE ? 'blast' : bid === B.SMOKER ? 'smoker' : 'furnace';
    if (!this.furnaces.has(key)) {
      const f = emptyFurnace(x, y, z, kind);
      f.dim = this.isInNether ? 1 : 0;
      this.furnaces.set(key, f);
    } else {
      const existing = this.furnaces.get(key)!;
      existing.kind = kind;
    }
    this.furnacePos = { x, y, z };
    this.setUI('furnace');
  }

  playUiClick() { Sfx.playClick(); }
  playSmithingSound() { Sfx.playBell(); Sfx.playLevelUp(); }

  currentFurnace(): FurnaceState | null {
    if(this.mobContainerBackup)return null;
    if (!this.furnacePos || !this.canModify(this.furnacePos.x, this.furnacePos.z)) return null;
    return this.furnaces.get(this.fKey(this.furnacePos.x, this.furnacePos.y, this.furnacePos.z)) ?? null;
  }

  /** Stół zaklęć: liczba biblioteczek w pierścieniu 5×5 wokół stołu. */
  enchantPower(): number {
    if (!this.enchantPos) return 0;
    const { x, y, z } = this.enchantPos;
    return countShelves((bx, by, bz) => this.world.peekBlock(bx, by, bz), x, y, z);
  }

  openEnchant(x: number, y: number, z: number) {
    this.enchantPos = { x, y, z };
    this.enchOptions = rollEnchantOptions(this.enchantItem, this.enchantPower(), Math.random);
    this.setUI('enchant');
    this.emitHud();
  }

  /** Moves the item between the cursor and the table's single slot. */
  clickEnchantSlot(right: boolean) {
    if(this.sharedInputBlocked)return;
    this.transfer(() => this.enchantItem, (s) => { this.enchantItem = s; }, right);
    this.enchOptions = rollEnchantOptions(this.enchantItem, this.enchantPower(), Math.random);
    this.emitHud();
  }

  /** True when the offer can be bought right now (levels, lapis, room on the stack). */
  canEnchantWith(i: number): boolean {
    const opt = this.enchOptions[i];
    if (!opt || !this.enchantItem) return false;
    if (!canAddEnch(this.enchantItem, opt.ench)) return false;
    if (this.mode === 'creative') return true;
    return this.xp.canSpend(opt.cost) && this.inventory.countOf(I.LAPIS) >= opt.lapis;
  }

  /** Buys offer `i`: spends levels + lapis, stamps the enchantment on the item. */
  enchantWith(i: number): boolean {
    if(this.sharedInputBlocked)return false;
    const opt = this.enchOptions[i];
    const item = this.enchantItem;
    if (!opt || !item || !canAddEnch(item, opt.ench)) return false;
    if (this.mode !== 'creative') {
      if (!this.xp.spend(opt.cost)) { this.message('Za mało doświadczenia.'); return false; }
      if (this.inventory.countOf(I.LAPIS) < opt.lapis) { this.message('Potrzebny jest lazuryt.'); return false; }
      this.inventory.remove(I.LAPIS, opt.lapis);
    }
    addEnch(item, opt.ench, opt.level);
    Sfx.playEnchant();
    this.spawnParticles(this.body.pos.x, this.body.pos.y + 1.4, this.body.pos.z, B.GLOWSTONE, 18, 1.1);
    this.message(`Zaklęcie: ${enchName(opt.ench, opt.level)}.`);
    this.unlock('enchant');
    if (opt.level >= 4) this.unlock('enchant_master');
    // nowa partia ofert na tym samym przedmiocie
    this.enchOptions = rollEnchantOptions(item, this.enchantPower(), Math.random);
    this.emitHud();
    return true;
  }

  /** Opening and breaking an unopened marker must award the same themed loot. */
  private generatedChest(x: number, y: number, z: number) {
    const ctx = this.world.villageContext?.();
    // 4.52.4: skrzynie w Netherze (twierdza i bastiony) mają własny łup (1.16).
    const kind = this.isInNether ? 'nether' : ctx ? explorationLootKind(ctx, x, y, z) : 'cave';
    return lootChest(this.world.seed, x, y, z, kind);
  }

  /** 4.52.4: gracz ma na sobie choć jeden element złotego pancerza (1.16). */
  private wearsGoldArmor() {
    return this.armor.some((s) => !!s && (s.id === I.GOLD_HELMET || s.id === I.GOLD_CHEST || s.id === I.GOLD_LEGS || s.id === I.GOLD_BOOTS));
  }

  private enderChestStorageKey(): string {
    const scope = this.net?.public ? `pub:${this.net.city ? 'city' : 'main'}` : `world:${this.world.seed}`;
    return `mconline-enderchest:${scope}`;
  }

  private loadEnderChest(): ChestState {
    try {
      const raw = localStorage.getItem(this.enderChestStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.enderChest.slots = cleanStacks(parsed, 27);
        }
      }
    } catch { /* ignore storage errors */ }
    while (this.enderChest.slots.length < 27) this.enderChest.slots.push(null);
    return this.enderChest;
  }

  private saveEnderChest() {
    const slots = this.enderChest.slots.slice(0, 27);
    try {
      localStorage.setItem(this.enderChestStorageKey(), JSON.stringify(slots));
    } catch { /* ignore storage errors */ }
    this.net?.saveEnderChest?.(slots);
  }

  openEnderChest(x: number, y: number, z: number) {
    this.loadEnderChest();
    this.enderChestOpen = true;
    this.chestPos = { x, y, z };
    Sfx.playChest(true, x + 0.5, y + 0.5, z + 0.5);
    this.spawnParticles(x + 0.5, y + 0.9, z + 0.5, B.ENDER_CHEST, 8, 0.35);
    this.setUI('chest');
    if (this.net?.loadEnderChest) {
      void this.net.loadEnderChest().then((cloud) => {
        if (!cloud || this.disposed) return;
        const cleaned = cleanStacks(cloud, 27);
        while (cleaned.length < 27) cleaned.push(null);
        this.enderChest.slots = cleaned;
        try { localStorage.setItem(this.enderChestStorageKey(), JSON.stringify(cleaned)); } catch { /* ignore */ }
        this.emitHud();
      }).catch(() => {});
    }
  }

  currentChestTitle(): string {
    if (this.enderChestOpen) return 'Skrzynia Kresu';
    if (!this.chestPos) return 'Skrzynia';
    const id = this.world.peekBlock(this.chestPos.x, this.chestPos.y, this.chestPos.z);
    if (id === B.BARREL) return 'Beczka';
    if (id === B.DISPENSER) return 'Dozownik';
    if (id === B.HOPPER) return 'Lej';
    if (id === B.SHULKER_BOX) return 'Shulkerowa skrzynia';
    return 'Skrzynia';
  }

  /** 4.52.8: indeks torby otwartej w UI (1.20.5); -1 = brak. */
  bundleSlot = -1;

  /** 4.52.8: torba (1.20.5) – PPM z torbą w ręce otwiera jej zawartość. */
  openBundle() {
    const idx = this.inventory.slots.findIndex((s) => s && s.id === I.BUNDLE);
    if (idx < 0) return;
    this.bundleSlot = idx;
    Sfx.playChest(true);
    this.setUI('bundle');
  }

  openChest(x: number, y: number, z: number) {
    if (this.sharedBusy) return;
    this.enderChestOpen = false;
    if (this.net?.sharedContainers) { void this.loadSharedChest({ x, y, z, d: this.isInNether ? 'n' : 'o' }); return; }
    if (!this.canModify(x, z)) { this.message('Ten pojemnik jest na chronionej działce.'); return; }
    const key = this.cKey(x, y, z);
    let chest = this.chests.get(key);
    if (!chest) {
      const id = this.world.getBlock(x, y, z);
      chest = isLootChest(id) ? this.generatedChest(x, y, z) : emptyChest(x, y, z);
      chest.dim = this.isInNether ? 1 : 0;
      if (isLootChest(id)) {
        // 2.32: po opróżnieniu skrzynia z łupem staje się zwykłą – ale musi
        // zostać odwrócona tak, jak stała (`facing` z ID).
        this.world.setBlock(x, y, z, chestIdFor(chestFacing(id), false));
        this.unlock('loot');
      }
      this.chests.set(key, chest);
    }
    while (chest.slots.length < 27) chest.slots.push(null);
    this.chestPos = { x, y, z };
    // 2.31: waniliowe `block.chest.open` – skrzynia skrzypi przy otwieraniu.
    Sfx.playChest(true, x + 0.5, y + 0.5, z + 0.5);
    this.setUI('chest');
  }

  private acceptSharedChest(c: SharedChest) {
    const key = (c.d === 'n' ? 'n:' : '') + chestKey(c.x, c.y, c.z);
    this.chests.set(key, { x: c.x, y: c.y, z: c.z, dim: c.d === 'n' ? 1 : 0, slots: c.slots, shared: true, revision: c.revision });
    if (c.destroyed && this.chestPos?.x === c.x && this.chestPos?.y === c.y && this.chestPos?.z === c.z) { this.chestPos = null; this.ui = 'playing'; this.onUI('playing'); }
  }
  private async loadSharedChest(ref: ChestRef, show = true): Promise<SharedChest | null> {
    if (!this.canModify(ref.x, ref.z) || !this.net?.openSharedChest || this.sharedBusy) return null;
    this.sharedBusy = true;
    try {
      this.flushNetEdits();
      const old = this.chests.get(this.cKey(ref.x, ref.y, ref.z));
      const legacy = old && !old.shared ? old.slots : undefined;
      if (legacy) {
        const backup = `mconline-chest-legacy:${this.net.id}:${this.net.world?.seed}:${ref.d}:${ref.x},${ref.y},${ref.z}`;
        if (!localStorage.getItem(backup)) localStorage.setItem(backup, JSON.stringify(old));
      }
      const id = this.world.getBlock(ref.x, ref.y, ref.z);
      const seed = !old && isLootChest(id) ? this.generatedChest(ref.x, ref.y, ref.z).slots : Array(27).fill(null);
      const c = await this.net.openSharedChest(ref, seed, legacy);
      if(this.sharedDisposed)return null;
      this.acceptSharedChest(c);
      if (c.destroyed) { this.message('Ta skrzynia została zniszczona.'); return null; }
      if (c.legacyPending) this.message('Starsza zawartość została zachowana w archiwum serwera. Zwolnij miejsca w skrzyni i otwórz ją ponownie, aby dokończyć import.');
      if (isLootChest(id)) this.world.setBlock(ref.x, ref.y, ref.z, chestIdFor(chestFacing(id), false));
      if (show) {
        this.chestPos = { x: ref.x, y: ref.y, z: ref.z };
        this.sharedBusy = false; this.setUI('chest');
        Sfx.playChest(true, ref.x+.5, ref.y+.5, ref.z+.5);
      }
      return c;
    } catch (e) { this.message(e instanceof Error ? e.message : 'Nie można wczytać wspólnej skrzyni.'); return null; }
    finally { this.sharedBusy = false; if(!this.sharedDisposed)this.emitHud(); }
  }
  private sharedContainerAction(action: () => void): boolean {
    if (this.enderChestOpen) return false;
    if (this.sharedExecuting) return false;
    if (this.sharedBusy||this.mobContainerBackup) return true;
    if (this.ui !== 'chest' || !this.net?.sharedContainers) return false;
    const c = this.currentChest();
    if (!c || c.revision === undefined) return true;
    const ref: SharedChest = { ...c, d: this.isInNether ? 'n' : 'o', revision: c.revision, destroyed: false };
    void this.performSharedChestAction(ref, action);
    return true;
  }
  private applySharedProfile(p: PlayerProfile) {
    this.inventory.slots = p.inv; this.armor = p.armor;
    this.inventory.cursor = p.cursor ?? null; this.inventory.offhand = p.offhand ?? null;
    this.inventory.grid = p.grid ?? Array(9).fill(null); this.enchantItem = p.enchantItem ?? null;
    this.health = p.health; Object.assign(this, foodState(p.hunger, p.saturation, p.exhaustion));
    this.xp = new Xp(p.xp); this.pickupReceipts = new Set(p.pickupReceipts ?? []);
    this.pickupReceiptTimes = new Map((p.pickupReceipts ?? []).map((uid: string) => [uid, Date.now()]));
    this.unlocked=new Set(p.unlocked??[]);this.restoreStatus(p.status);
  }
  private async performSharedChestAction(ref: SharedChest, action: () => void, destroy = false, dropBlock = false) {
    const net = this.net;
    if (!net?.prepareSharedAction || !net.commitSharedChest || this.sharedBusy || this.sharedDisposed) return;
    this.sharedBusy = true;
    const before = this.buildProfile(), original = structuredClone(this.chests.get(this.cKey(ref.x, ref.y, ref.z)));
    let completed = false,accepted=false;
    try {
      this.flushNetEdits(); await net.prepareSharedAction(before);
      if(this.sharedDisposed){net.abortPreparedSharedAction?.();return;}
      this.sharedDrops = []; this.sharedExecuting = true;
      try { action(); } finally { this.sharedExecuting = false; }
      const c = this.chests.get(this.cKey(ref.x, ref.y, ref.z));
      const result = await net.commitSharedChest(this.buildProfile(), { ...ref, slots: c?.slots ?? Array(27).fill(null) }, this.sharedDrops, destroy, dropBlock);
      if(this.sharedDisposed)return;
      const p = sanitizeProfile(result.profile); if (!p) throw Error('Nieprawidłowe potwierdzenie ekwipunku.');
      this.applySharedProfile(p); this.acceptSharedChest(result.chest); completed = true;accepted=result.committed;
      if (!result.committed) this.message('Zawartość skrzyni zmieniła się. Odświeżono sloty; operacja nie zabrała przedmiotów.');
      if (destroy && result.committed) {
        this.netApplying = true; try { this.world.setBlock(ref.x,ref.y,ref.z,B.AIR); } finally { this.netApplying = false; }
        if(dropBlock)this.wearTool();
      }
    } catch (error) {
      net.abortPreparedSharedAction?.();
      this.applySharedProfile(before);
      if (original) this.chests.set(this.cKey(ref.x, ref.y, ref.z), original);
      this.message(error instanceof Error ? error.message : 'Transfer nie został potwierdzony.');
    } finally {
      this.sharedExecuting = false; this.sharedBusy = false; this.sharedDrops = [];
      if(this.sharedDisposed)return;
      this.updateHand(); this.emitHud();
      // Deliver combat only after the indivisible inventory operation.
      for (const m of this.sharedMessages.splice(0)) this.onNetMessage(m);
      if (completed) this.saveProfileNow(false);
      if(this.deferredMobHits.length)this.applyMobExchange({regions:[...this.mobRegions.values()],hits:this.deferredMobHits.splice(0),edits:[]});
    }
    return accepted;
  }
  clickInventorySlot(index: number, right: boolean) {
    if (this.sharedContainerAction(() => this.clickInventorySlot(index, right))) return;
    this.inventory.clickSlot(index, right); this.saveProfileNow(false);
  }

  currentChest(): ChestState | null {
    if (this.enderChestOpen) return this.enderChest;
    if (!this.chestPos || !this.canModify(this.chestPos.x, this.chestPos.z)) return null;
    return this.chests.get(this.cKey(this.chestPos.x, this.chestPos.y, this.chestPos.z)) ?? null;
  }

  /** Shared keyboard/Shift navigation for the backpack and container screens. */
  private navigationSlots(area: SlotArea): StackSlot[] {
    if (area === 'inventory') return arraySlots(this.inventory.slots);
    if (area === 'offhand') return [{ get: () => this.inventory.offhand, set: (s) => { this.inventory.offhand = s; } }];
    if (area === 'grid') return arraySlots(this.inventory.grid);
    if (area === 'armor') return arraySlots(this.armor).map((slot, i) => ({ ...slot, limit: 1, accepts: (s: Stack) => armorSlotOf(s.id) === i }));
    if (area === 'chest') return arraySlots(this.currentChest()?.slots ?? []);
    if (area === 'enchant') return [{ get: () => this.enchantItem, set: (s) => { this.enchantItem = s; this.enchOptions = rollEnchantOptions(s, this.enchantPower(), Math.random); }, limit: 1, accepts: (s) => ENCHANTS.some((e) => canEnchant(s.id, e.id)) }];
    const furnace = area === 'furnace' ? this.currentFurnace() : null;
    if (furnace) return (['input', 'fuel', 'output'] as const).map((key) => ({
      get: () => furnace[key],
      set: (s: Stack | null) => { const prev = furnace.input?.id; furnace[key] = s; if (furnace.input?.id !== prev) furnace.cook = 0; },
      accepts: (s: Stack) => key === 'input' ? smeltResult(s.id) != null : key === 'fuel' && fuelSeconds(s.id) > 0,
    }));
    const anvil = area === 'anvil' ? this.currentAnvil() : null;
    if (anvil) return (['a', 'b'] as const).map((key) => ({ get: () => anvil[key], set: (s: Stack | null) => { anvil[key] = s; } }));
    const brewing = area === 'brewing' ? this.currentBrewing() : null;
    if (brewing) return [0, 1, 2, 3, 4].map((i) => ({
      get: () => i < 3 ? brewing.bottles[i] : i === 3 ? brewing.ingredient : brewing.fuel,
      set: (s: Stack | null) => { if (i < 3) brewing.bottles[i] = s; else if (i === 3) brewing.ingredient = s; else brewing.fuel = s; },
      limit: i < 3 ? 1 : 64,
      accepts: (s: Stack) => i < 3 ? !!POTIONS[s.id] : i === 3 ? BREWING_INGREDIENTS.has(s.id) : s.id === I.BLAZE_POWDER,
    }));
    return [];
  }

  canPlaceInventoryCursor(area: SlotArea, index: number): boolean {
    const slot = this.navigationSlots(area)[index], held = this.inventory.cursor;
    return !!slot && !!held && slotLimit(slot, held) > 0;
  }

  placeInventoryCursor(area: SlotArea, index: number, right: boolean) {
    if (this.sharedContainerAction(() => { this.placeInventoryCursor(area, index, right); })) return;
    const slot = this.navigationSlots(area)[index], held = this.inventory.cursor;
    if (!slot || !held || !this.canPlaceInventoryCursor(area, index)) return;
    const s = slot.get();
    if (!s || mergeable(s, held)) this.inventory.cursor = distributeCursor(held, [slot], right);
    else if (slotLimit(slot, held) >= held.count) { slot.set(held); this.inventory.cursor = s; }
    this.saveProfileNow(false);
  }

  distributeInventoryCursor(targets: { area: SlotArea; index: number }[], right: boolean) {
    if (this.sharedContainerAction(() => { this.distributeInventoryCursor(targets, right); })) return;
    const unique = [...new Map(targets.map(t => [`${t.area}:${t.index}`, t])).values()];
    const slots = unique.map(t => this.navigationSlots(t.area)[t.index]).filter((s): s is StackSlot => !!s);
    this.inventory.cursor = distributeCursor(this.inventory.cursor, slots, right);
    this.saveProfileNow(false);
  }

  dropInventoryCursor(right = false) {
    if (this.sharedContainerAction(() => { this.dropInventoryCursor(right); })) return;
    const s = this.inventory.cursor; if (!s) return;
    const count = right ? 1 : s.count;
    this.discardStack(s, count);
    s.count -= count; if (!s.count) this.inventory.cursor = null;
    this.saveProfileNow(false);
  }

  inventoryAction(area: SlotArea, index: number, action: SlotAction) {
    if (this.sharedContainerAction(() => { this.inventoryAction(area, index, action); })) return;
    const source = this.navigationSlots(area)[index];
    if (!source) return;
    const previous = source.get();
    const previousCount = previous?.count ?? 0;
    const inventory = this.navigationSlots('inventory');
    const containerArea = (['chest', 'furnace', 'enchant', 'anvil', 'brewing'] as const).find((a) => this.ui === a);
    const container = containerArea ? this.navigationSlots(containerArea) : [];
    if (action.type === 'quick') {
      if (area !== 'inventory') quickMove(source, [...inventory.slice(9), ...inventory.slice(0, 9)]);
      else if (containerArea === 'brewing' && source.get()?.id === I.BLAZE_POWDER) quickMove(source, [container[4]]);
      else if (container.length && source.get() && container.some((slot) => slot.accepts?.(source.get()!) !== false)) quickMove(source, container);
      else {
        const stack = source.get();
        const armor = stack ? armorSlotOf(stack.id) : null;
        if (this.ui === 'inventory' && armor !== null && !this.armor[armor]) quickMove(source, [this.navigationSlots('armor')[armor]]);
        else quickMove(source, index < 9 ? inventory.slice(9) : inventory.slice(0, 9));
      }
    } else if (action.type === 'offhand') {
      swapSlots(source, this.navigationSlots('offhand')[0]);
    } else if (action.type === 'hotbar') {
      if (action.index >= 0 && action.index < 9) swapSlots(source, inventory[action.index]);
    } else if (action.type === 'collect') {
      if (!this.inventory.cursor) { this.inventory.cursor = source.get(); source.set(null); }
      const grid = this.ui === 'inventory' ? this.navigationSlots('grid').filter((_, i) => !!this.craftingTable || [0, 1, 3, 4].includes(i)) : [];
      collectStacks(this.inventory.cursor, [...inventory, ...container, ...grid, ...this.navigationSlots('offhand')]);
    } else if (action.type === 'drop') {
      const stack = source.get();
      if (stack) {
        const n = action.all ? stack.count : 1;
        this.discardStack(stack, n);
        stack.count -= n;
        if (!stack.count) source.set(null);
      }
    }
    if (action.type !== 'drop' && area !== 'inventory' && area !== 'grid' && area !== 'armor' && area !== 'offhand' && previous && (source.get() !== previous || previousCount > (source.get()?.count ?? 0))) {
      this.notePickup(previous.id);
      if (area === 'furnace' && index === 2 && previous.id === I.IRON) this.unlock('iron');
    }
    this.saveProfileNow(false);
  }

  clickOffhand(right: boolean) {
    if (this.sharedContainerAction(() => { this.clickOffhand(right); })) return;
    this.transfer(() => this.inventory.offhand, (s) => { this.inventory.offhand = s; }, right);
    this.updateHand();
    this.emitHud();
    this.saveProfileNow(false);
  }

  swapHands() {
    if (this.sharedContainerAction(() => { this.swapHands(); })) return;
    swapSlots(this.navigationSlots('inventory')[this.selected], this.navigationSlots('offhand')[0]);
    this.bowDraw = -1;
    this.zooming = false;
    this.breakProgress = 0;
    this.breakKey = ''; this.breakTickRemainder = 0;
    this.updateHand();
    this.emitHud();
    this.saveProfileNow(false);
  }

  quickCraft() {
    if(this.sharedInputBlocked)return;
    // Check capacity BEFORE consuming ingredients; never spill a full-inventory craft.
    for (let n = 0; n < 1024; n++) {
      const recipe = this.inventory.gridMatch(!!this.craftingTable);
      if (!recipe) break;
      const s = recipe.out;
      if (!this.inventory.canAdd(s.id, s.count, s.dur, s.ench, s.name)) break;
      const made = this.inventory.craftGrid(!!this.craftingTable);
      if (!made) break;
      this.inventory.add(made.id, made.count, made.dur, made.ench, made.name);
      this.onCraft(made.id);
    }
    this.saveProfileNow(false);
  }

  clickChest(i: number, right: boolean) {
    if (this.sharedContainerAction(() => { this.clickChest(i, right); })) return;
    const c = this.currentChest();
    if (!c || i < 0 || i >= c.slots.length) return;
    this.transfer(() => c.slots[i], (s) => { c.slots[i] = s; }, right);
    if (this.enderChestOpen) this.saveEnderChest();
    if (this.inventory.cursor) this.notePickup(this.inventory.cursor.id);
  }

  private spillChest(x: number, y: number, z: number) {
    const key = this.cKey(x, y, z);
    const saved = this.chests.get(key);
    const id = this.world.getBlock(x, y, z);
    const stacks = saved ? saved.slots : isLootChest(id) ? this.generatedChest(x, y, z).slots : [];
    for (const s of stacks) {
      if (s) this.spawnDrop(s.id, s.count, x + 0.5, y + 0.5, z + 0.5, s.dur, (Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2, s.ench, s.name);
    }
    this.chests.delete(key);
  }

  // ---------- 2.3: kowadło ----------
  private aKey(x: number, y: number, z: number) {
    return (this.isInNether ? 'n:' : '') + anvilKey(x, y, z);
  }

  openAnvil(x: number, y: number, z: number) {
    const key = this.aKey(x, y, z);
    let anvil = this.anvils.get(key);
    if (!anvil) {
      anvil = emptyAnvil(x, y, z);
      anvil.dim = this.isInNether ? 1 : 0;
      this.anvils.set(key, anvil);
    }
    this.anvilPos = { x, y, z };
    this.setUI('anvil');
    this.emitHud();
  }

  currentAnvil(): AnvilState | null {
    if(this.mobContainerBackup)return null;
    if (!this.anvilPos) return null;
    return this.anvils.get(this.aKey(this.anvilPos.x, this.anvilPos.y, this.anvilPos.z)) ?? null;
  }

  /** What the anvil would hand over right now (pure – see game/anvil.ts). */
  anvilOffer(): AnvilResult {
    const a = this.currentAnvil();
    return a ? anvilResult(a.a, a.b, a.name) : { out: null, action: 'none', cost: 0, label: '' };
  }

  /** True when the player can afford the offered operation. */
  canAnvilTake(): boolean {
    const offer = this.anvilOffer();
    if (!offer.out) return false;
    if (this.mode === 'creative') return true;
    return this.xp.canSpend(offer.cost);
  }

  /**
   * Takes the result: charges levels, clears the inputs it consumed and adds
   * the intact output to inventory (or drops it if the inventory is full).
   */
  takeAnvilResult(): boolean {
    if(this.sharedInputBlocked)return false;
    const a = this.currentAnvil();
    const offer = this.anvilOffer();
    if (!a || !offer.out) return false;
    if (this.mode !== 'creative' && !this.xp.spend(offer.cost)) {
      this.message('Za mało poziomów doświadczenia.');
      return false;
    }
    // Never merge into the cursor by id alone: anvil outputs may have a new
    // name, durability or enchantments, and tools themselves are unstackable.
    if (!this.giveOrDrop(offer.out)) return false;
    if (offer.action === 'merge') { a.a = null; a.b = null; this.unlock('smith'); }
    if (offer.action === 'rename') { a.a = null; a.name = ''; this.unlock('namer'); }
    a.burn = offer.cost;
    a.burnMax = Math.max(a.burnMax, offer.cost * 8);
    Sfx.playPlace('stone');
    this.message(offer.action === 'merge' ? 'Przedmioty połączone.' : 'Nowa nazwa nadana.');
    this.emitHud();
    return true;
  }

  /** Cursor → inventory, or onto the ground when everything else is full. */
  private giveOrDrop(stack: Stack): boolean {
    if (this.inventory.add(stack.id, stack.count, stack.dur, stack.ench, stack.name)) return true;
    this.spawnDrop(stack.id, stack.count, this.body.pos.x, this.body.pos.y + 1, this.body.pos.z, stack.dur, undefined, undefined, undefined, stack.ench, stack.name, undefined, 2);
    this.message('Brak miejsca – przedmiot upadł na ziemię.');
    return true;
  }

  /** Rename field: the screen keeps the text, the rules live in game/anvil.ts. */
  setAnvilName(name: string) {
    const a = this.currentAnvil();
    if (a) a.name = cleanItemName(name);
  }

  clickAnvilSlot(slot: 'a' | 'b', right: boolean) {
    if(this.sharedInputBlocked)return;
    const a = this.currentAnvil();
    if (!a) return;
    this.transfer(() => (slot === 'a' ? a.a : a.b), (s) => { if (slot === 'a') a.a = s; else a.b = s; }, right);
    if (slot === 'a' && a.a && !a.name) a.name = '';
  }

  /** Returns both inputs to the player when the screen is closed. */
  private spillAnvil(x: number, y: number, z: number) {
    const key = this.aKey(x, y, z);
    const anvil = this.anvils.get(key);
    if (!anvil) return;
    for (const s of [anvil.a, anvil.b]) {
      if (s) this.spawnDrop(s.id, s.count, x + 0.5, y + 0.6, z + 0.5, s.dur, undefined, undefined, undefined, s.ench, s.name);
    }
    this.anvils.delete(key);
  }

  // ---------- 2.4: statyw alchemiczny ----------
  private bKey(x: number, y: number, z: number) {
    return (this.isInNether ? 'n:' : '') + brewingKey(x, y, z);
  }

  openBrewing(x: number, y: number, z: number) {
    const key = this.bKey(x, y, z);
    let stand = this.brewings.get(key);
    if (!stand) {
      stand = emptyBrewing(x, y, z);
      stand.dim = this.isInNether ? 1 : 0;
      this.brewings.set(key, stand);
    }
    while (stand.bottles.length < 3) stand.bottles.push(null);
    this.brewingPos = { x, y, z };
    this.setUI('brewing');
    this.emitHud();
  }

  currentBrewing(): BrewingState | null {
    if(this.mobContainerBackup)return null;
    if (!this.brewingPos) return null;
    return this.brewings.get(this.bKey(this.brewingPos.x, this.brewingPos.y, this.brewingPos.z)) ?? null;
  }

  /**
   * Move stacks between the cursor and a stand slot. `slot` is one of the
   * three bottles, the ingredient cup or the fuel tray. The fuel tray only
   * accepts blaze powder; the cup only accepts real brewing ingredients.
   */
  clickBrewing(slot: 'b0' | 'b1' | 'b2' | 'ingredient' | 'fuel', right: boolean) {
    if(this.sharedInputBlocked)return;
    const s = this.currentBrewing();
    if (!s) return;
    const cur = this.inventory.cursor;
    if (slot.startsWith('b') && cur) {
      if (!POTIONS[cur.id]) return;
      const index = Number(slot[1]), previous = s.bottles[index];
      if (!previous) {
        s.bottles[index] = { ...cur, count: 1 };
        if (--cur.count <= 0) this.inventory.cursor = null;
      } else if (cur.count === 1) { s.bottles[index] = cur; this.inventory.cursor = previous; }
      if (this.inventory.cursor) this.notePickup(this.inventory.cursor.id);
      this.emitHud(); return;
    }
    if (slot === 'fuel' && cur && cur.id !== I.BLAZE_POWDER) {
      this.message('Paliwem statywu jest płomienny proszek.');
      return;
    }
    if (slot === 'ingredient' && cur && !BREWING_INGREDIENTS.has(cur.id)) {
      this.message('To nie jest składnik do warzenia.');
      return;
    }
    const get = () => (slot === 'b0' ? s.bottles[0] : slot === 'b1' ? s.bottles[1] : slot === 'b2' ? s.bottles[2] : slot === 'ingredient' ? s.ingredient : s.fuel);
    const set = (v: Stack | null) => {
      if (slot === 'b0') s.bottles[0] = v;
      else if (slot === 'b1') s.bottles[1] = v;
      else if (slot === 'b2') s.bottles[2] = v;
      else if (slot === 'ingredient') s.ingredient = v;
      else s.fuel = v;
    };
    this.transfer(get, set, right);
    if (this.inventory.cursor) this.notePickup(this.inventory.cursor.id);
    this.emitHud();
  }

  /** Spills bottles, ingredient and fuel when the stand block is gone. */
  private spillBrewing(x: number, y: number, z: number) {
    const key = this.bKey(x, y, z);
    const s = this.brewings.get(key);
    if (!s) return;
    for (const stack of [...s.bottles, s.ingredient, s.fuel]) {
      if (stack) this.spawnDrop(stack.id, stack.count, x + 0.5, y + 0.6, z + 0.5, stack.dur, undefined, undefined, undefined, stack.ench, stack.name, undefined, 2);
    }
    this.brewings.delete(key);
  }

  /** Ticks every stand in the current dimension; a vanished block spills. */
  private updateBrewings(dt: number) {
    const dim = this.isInNether ? 1 : 0;
    for (const s of this.brewings.values()) {
      if ((s.dim ?? 0) !== dim) continue;
      if (!this.world.hasChunk(Math.floor(s.x / CS), Math.floor(s.z / CS))) continue;
      if (this.world.peekBlock(s.x, s.y, s.z) !== B.BREWING) {
        if (this.brewingPos && this.brewingPos.x === s.x && this.brewingPos.y === s.y && this.brewingPos.z === s.z) this.closeInventory();
        this.spillBrewing(s.x, s.y, s.z);
        continue;
      }
      const before = s.bottles.map((b) => (b ? b.id : 0));
      const { done } = tickBrewing(s, dt);
      if (done) {
        const after = s.bottles.map((b) => (b ? b.id : 0));
        const first = after.findIndex((id, i) => id !== before[i] && id !== 0);
        if (first >= 0) {
          Sfx.playBrew(s.x + .5, s.y + .5, s.z + .5);
          this.unlock('alchemist');
        }
      }
    }
  }

  /** Strong effects may mask a weaker one; hidden time still elapses. */
  applyEffect(id: PotionEffectId, seconds: number, amplifier = 0) {
    if (!isTimedEffect(id) || !Number.isFinite(seconds) || seconds <= 0) return;
    const ticks = Math.min(72000, Math.floor(seconds * 20));
    if (ticks <= 0) return;
    const level = Number.isFinite(amplifier) ? Math.max(0, Math.min(maxAmplifier(id), Math.floor(amplifier))) : 0;
    const next = mergeEffect(this.savedEffect(id), { id, ticks, amplifier: level });
    this.storeEffect(next);
    // onEffectStarted runs even when the offered duration/level is ignored.
    // Weak absorption must never reduce a stronger existing buffer.
    if (id === 'absorption') this.absorption = Math.min(4 * (next.amplifier + 1), Math.max(this.absorption ?? 0, 4 * (level + 1)));
  }

  private savedEffect(id: PotionEffectId): SavedEffect | undefined {
    const ms = this.effects.get(id);
    if (!ms || !isTimedEffect(id)) return;
    return { id, ticks: Math.ceil(ms / 50), amplifier: this.effectLevels.get(id) ?? 0, ...(this.effectHidden?.has(id) ? { hidden: this.effectHidden.get(id) } : {}) };
  }

  private storeEffect(effect: SavedEffect) {
    this.effects.set(effect.id, effect.ticks * 50); this.effectLevels.set(effect.id, effect.amplifier);
    this.effectHidden ??= new Map();
    if (effect.hidden) this.effectHidden.set(effect.id, effect.hidden);
    else this.effectHidden.delete(effect.id);
  }

  private clearEffects() {
    this.effects = new Map(); this.effectLevels = new Map(); this.effectHidden = new Map();
    this.effectsTickRemainder = 0; this.absorption = 0;
  }

  private statusSnapshot(): StatusSnapshot {
    return cleanStatus({ effects: [...(this.effects ?? [])].map(([id]) => this.savedEffect(id)), absorption: this.absorption ?? 0 });
  }

  private restoreStatus(raw: unknown) {
    const snapshot = cleanStatus(raw); this.clearEffects();
    for (const effect of snapshot.effects) {
      this.storeEffect(effect);
    }
    this.absorption = snapshot.absorption; // Never refill depleted golden hearts on reload.
  }

  effectLeft(id: PotionEffectId): number {
    return Math.max(0, this.effects.get(id) ?? 0) / 1000;
  }

  hasEffect(id: PotionEffectId): boolean { return this.effectLeft(id) > 0; }

  /** Native regeneration pulses are based on remaining duration, before decrement. */
  private updateEffects(dt: number) {
    const clock = effectClock(this.effectsTickRemainder ?? 0, dt);
    this.effectsTickRemainder = clock.remainder;
    if (!clock.ticks) return;
    for (const [id] of this.effects) {
      const current = this.savedEffect(id)!;
      // Java removes exhausted absorption on its next effect tick, including
      // its hidden chain. A spent effect cannot later restore golden hearts.
      const next = id === 'absorption' && this.absorption <= 0 ? { effect: undefined, pulses: 0 } : advanceEffect(current, clock.ticks);
      if (id === 'regen' && this.mode === 'survival' && this.health > 0) this.health = Math.min(20, this.health + next.pulses);
      // 4.52: Zaraza zadaje obrażenia w czasie (minie pancerz), Głód dokłada
      // zmęczenie – oba działają tylko w survivalu, jak w Java.
      if (id === 'wither' && next.pulses > 0 && this.mode === 'survival' && this.health > 0) {
        this.damage(next.pulses, false, true, 'normal', { kind: 'wither' });
      }
      // 4.52.9 (1.21): Zatrucie omija pancerz, ale nigdy nie zabija – jak
      // PoisonMobEffect w Java (próg 1 HP). Przyczyna techniczna, bo zejść
      // od trucizny nie można.
      if (id === 'poison' && next.pulses > 0 && this.mode === 'survival' && this.health > 1) {
        const capped = Math.min(next.pulses, this.health - 1);
        if (capped > 0) this.damage(capped, false, true, 'normal', { kind: 'generic' });
      }
      if (id === 'hunger' && this.mode === 'survival') this.addExhaustion(0.5 * clock.ticks / 20);
      if (next.effect) {
        this.storeEffect(next.effect);
        if (id === 'absorption') this.absorption = Math.min(this.absorption, 4 * (next.effect.amplifier + 1));
      } else {
        this.effects.delete(id); this.effectLevels.delete(id); this.effectHidden?.delete(id);
        if (id === 'absorption') this.absorption = 0;
      }
    }
  }

  /** 2.4: drinks the selected bottle. Awkward brews taste like dirt. */
  private drinkPotion(s: Stack) {
    const def = POTIONS[s.id];
    if (!def) return;
    if (this.mode === 'survival') {
      this.consumeSelected();
      if (!this.selectedStack()) this.setSelectedStack({ id: I.BOTTLE, count: 1 });
      else if (!this.inventory.add(I.BOTTLE, 1)) this.spawnDrop(I.BOTTLE, 1, this.body.pos.x, this.body.pos.y + 1, this.body.pos.z);
    }
    Sfx.playDrink();
    this.swingT = 0;
    // Mistrz eliksirów: only real (non-awkward) potions count, once per type.
    if (def.effect !== 'none') {
      this.potionsDrunk.add(s.id);
      if (this.potionsDrunk.size >= 6) this.unlock('potioneer');
    }
    if (def.effect === 'none') {
      return;
    }
    if (def.effect === 'heal') {
      this.health = Math.min(20, this.health + HEAL_AMOUNT);
      this.unlock('tonic');
    } else {
      this.applyEffect(def.effect, def.duration);
    }
    this.emitHud();
  }

  /** Move stacks between the cursor and a furnace slot. Output can only be taken. */
  clickFurnace(slot: 'input' | 'fuel' | 'output', right: boolean) {
    if(this.sharedInputBlocked)return;
    const f = this.currentFurnace();
    if (!f) return;
    const cur = this.inventory.cursor;
    if (slot === 'output') {
      const o = f.output;
      if (!o) return;
      if (!cur) {
        if (right && o.count > 1) {
          const half = Math.ceil(o.count / 2);
          this.inventory.cursor = { id: o.id, count: half };
          o.count -= half;
        } else {
          this.inventory.cursor = o;
          f.output = null;
        }
      } else if (cur.id === o.id && cur.dur === undefined) {
        const n = Math.min(stackLimit(o.id) - cur.count, o.count);
        cur.count += n;
        o.count -= n;
        if (o.count <= 0) f.output = null;
      }
      if (this.inventory.cursor) this.notePickup(this.inventory.cursor.id);
      if (f.output?.id === I.IRON || this.inventory.cursor?.id === I.IRON) this.unlock('iron');
      return;
    }
    if (cur && slot === 'input' && smeltResult(cur.id) == null) {
      this.message('Tego nie da się przetopić.');
      return;
    }
    if (cur && slot === 'fuel' && fuelSeconds(cur.id) <= 0) {
      this.message('To nie jest paliwo. Węgiel, deski, patyki albo pnie.');
      return;
    }
    const prev = f.input?.id;
    const get = () => (slot === 'input' ? f.input : f.fuel);
    const set = (s: Stack | null) => { if (slot === 'input') f.input = s; else f.fuel = s; };
    this.transfer(get, set, right);
    if (f.input?.id !== prev) f.cook = 0;
  }

  private transfer(get: () => Stack | null, set: (s: Stack | null) => void, right: boolean) {
    const s = get();
    const c = this.inventory.cursor;
    if (!c) {
      if (!s) return;
      if (right && s.count > 1) {
        const half = Math.ceil(s.count / 2);
        // 2.3: połówka musi zachować zaklęcia i własną nazwę (jak w ekwipunku).
        this.inventory.cursor = { id: s.id, count: half, dur: s.dur, ench: s.ench ? { ...s.ench } : undefined, name: s.name };
        s.count -= half;
      } else {
        this.inventory.cursor = s;
        set(null);
      }
      return;
    }
    if (!s) {
      if (right) {
        set({ id: c.id, count: 1, dur: c.dur, ench: c.ench ? { ...c.ench } : undefined, name: c.name });
        c.count--;
        if (c.count <= 0) this.inventory.cursor = null;
      } else {
        set(c);
        this.inventory.cursor = null;
      }
      return;
    }
    // 2.3: stosy o różnej nazwie (albo o zaklęciach/wytrzymałości) nigdy się nie łączą.
    if (s.id === c.id && s.dur === undefined && c.dur === undefined && !s.ench && !c.ench && s.name === c.name) {
      const n = Math.min(stackLimit(s.id) - s.count, right ? 1 : c.count);
      s.count += n;
      c.count -= n;
      if (c.count <= 0) this.inventory.cursor = null;
      return;
    }
    set(c);
    this.inventory.cursor = s;
  }

  onCraft(outId: number) {
    this.unlock('craft');
    if (ITEMS[outId]?.tool === 'pick') this.unlock('pick');
    if (outId === B.IRON_BLOCK) this.unlock('foundry');
    if (outId === I.BOOK) this.unlock('book');
    if (outId === B.ENCHANT) this.unlock('table');
    this.notePickup(outId);
  }

  achievementIds(): string[] {
    return [...this.unlocked];
  }

  private unlock(id: string) {
    if (this.unlocked.has(id)) return;
    const a = achievementById(id);
    if (!a) return;
    this.unlocked.add(id);
    this.toast = { title: a.title, text: a.text, at: performance.now() };
    this.message(`Osiągnięcie: ${a.title}`);
    this.emitHud();
    // Synchronous public fallback plus queued cloud save; offline progress is
    // saved immediately rather than waiting for the 30-second autosave.
    if (this.worldId) this.save();
  }

  private notePickup(id: number) {
    if (id === B.LOG || id === B.BIRCH_LOG) this.unlock('wood');
    if (id === I.COAL) this.unlock('coal');
    if (id === I.DIAMOND) this.unlock('diamond');
    if (id === I.IRON) this.unlock('iron');
    if (id === I.WHEAT) this.unlock('farm');
    if (id === I.LAPIS) this.unlock('lapis');
    if (id === I.EMERALD) this.unlock('emerald');
    if (id === B.SUGARCANE) this.unlock('cane');
  }

  private setSelectedStack(stack: Stack | null) {
    if (this.usingOffhand) this.inventory.offhand = stack;
    else this.inventory.slots[this.selected] = stack;
  }

  /** Reserve the result before modifying the world. A singleton frees its
   * own hand slot, even when all 36 backpack slots are occupied. */
  private exchangeContainer(result: number): boolean {
    const source = this.selectedStack();
    if (!source) return false;
    if (source.count === 1) this.setSelectedStack({ id: result, count: 1 });
    else {
      if (!this.inventory.canAdd(result, 1)) return false;
      this.inventory.add(result, 1);
      source.count--;
    }
    this.updateHand();
    this.emitHud();
    return true;
  }

  private consumeSelected(n = 1) {
    if (this.mode !== 'survival') return;
    const s = this.selectedStack();
    if (!s) return;
    s.count -= n;
    if (s.count <= 0) this.setSelectedStack(null);
    this.emitHud();
  }

  private wearTool(amount = 1) {
    if (this.mode !== 'survival') return;
    const s = this.selectedStack();
    if (!s) return;
    const max = ITEMS[s.id]?.durability;
    if (!max) return;
    const lvl = enchLevel(s, 'unbreaking');
    if (s.dur === undefined) s.dur = max;
    // Roll Unbreaking separately for each durability point, not once for a sword's two.
    for (let i = 0; i < amount; i++) if (lvl <= 0 || Math.random() <= wearChance(lvl)) s.dur--;
    if (s.dur <= 0) {
      this.setSelectedStack(null);
      Sfx.playBreak('wood');
      this.message(`${displayName(s.id)} się zniszczyło.`);
    }
    this.emitHud();
  }

  // ---------- Experience ----------

  /** Grants XP; a level-up plays a chime and pops green particles. */
  gainXp(n: number) {
    const before = this.xp.info().level;
    this.xp.add(n);
    const after = this.xp.info().level;
    if (after > before) {
      Sfx.playLevelUp();
      this.spawnParticles(this.body.pos.x, this.body.pos.y + 1.1, this.body.pos.z, B.WOOL_GREEN, 24, 1.4);
      this.message(`Poziom doświadczenia: ${after}!`);
      if (after >= 10) this.unlock('xp10');
      this.emitHud();
    }
  }

  /** One XP orb; mobs and ores scatter 1–3 of them around the kill site. */
  spawnOrb(x: number, y: number, z: number, value: number) {
    if(this.sharedMobs){this.spawnDrop(65535,value,x,y,z,undefined,0,1.5,0);return;}
    if (this.orbs.length > 48) return;
    const pos = new THREE.Vector3(x, y, z);
    const mesh = new THREE.Mesh(this.orbGeo, this.orbMat);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.orbs.push({
      mesh,
      pos,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, 1.4 + Math.random() * 1.6, (Math.random() - 0.5) * 1.6),
      value,
      age: 0,
    });
  }

  /** Splits `total` XP into 1–3 orbs around a point. */
  private dropXpOrbs(total: number, x: number, y: number, z: number) {
    const n = total > 4 ? 3 : total > 2 ? 2 : 1;
    let left = total;
    for (let i = 0; i < n; i++) {
      const v = i === n - 1 ? left : Math.max(1, Math.round(left / (n - i)));
      left -= v;
      this.spawnOrb(x + (Math.random() - 0.5) * 0.9, y, z + (Math.random() - 0.5) * 0.9, Math.max(1, v));
    }
  }

  /** Mobs drop XP worth their type: hostiles 3–7, passives 1–3, wolves 2–5. */
  private mobXp(m: Mob, x: number, y: number, z: number) {
    if (m.type === 'villager' || m.type === 'wandering_trader') return; // wieśniak i kupiec nie dają doświadczenia
    const total = m.type === 'golem'
      ? 5 + Math.floor(Math.random() * 4)
      : m.type === 'wolf'
      ? 2 + Math.floor(Math.random() * 4)
      : isHostileMob(m.type)
        ? 3 + Math.floor(Math.random() * 5)
        : 1 + Math.floor(Math.random() * 3);
    this.dropXpOrbs(total, x, y, z);
  }

  private updateOrbs(dt: number) {
    const p = this.body.pos;
    this.orbs = this.orbs.filter((o) => {
      o.age += dt;
      if (o.age > 300) { this.scene.remove(o.mesh); return false; }
      o.vel.y -= 22 * dt;
      o.pos.addScaledVector(o.vel, dt);
      const bx = Math.floor(o.pos.x), by = Math.floor(o.pos.y), bz = Math.floor(o.pos.z);
      if (this.world.isSolid(bx, by, bz)) {
        o.pos.y = by + 1.02;
        o.vel.y = Math.max(0, -o.vel.y * 0.25);
        o.vel.x *= 0.82;
        o.vel.z *= 0.82;
      }
      const dist = Math.hypot(o.pos.x - p.x, o.pos.z - p.z, o.pos.y - (p.y + 0.9));
      if (o.age > 0.5 && dist < 5 && dist > 0.2) {
        o.vel.x += ((p.x - o.pos.x) / dist) * dt * 16;
        o.vel.z += ((p.z - o.pos.z) / dist) * dt * 16;
        o.vel.y += ((p.y + 0.6 - o.pos.y) / dist) * dt * 10;
      }
      if (o.age > 0.4 && dist < 1.4 && this.ui !== 'dead') {
        this.gainXp(o.value);
        Sfx.playPop();
        this.scene.remove(o.mesh);
        return false;
      }
      o.mesh.position.set(o.pos.x, o.pos.y + 0.12 + Math.sin(o.age * 3.2) * 0.06, o.pos.z);
      o.mesh.rotation.y += dt * 3;
      return true;
    });
  }

  // ---------- Armor ----------

  /** Inventory-screen click on one of the four armor slots. */
  clickArmorSlot(i: number) {
    if(this.sharedInputBlocked)return;
    if (i < 0 || i >= ARMOR_SLOT_COUNT) return;
    const cur = this.inventory.cursor;
    const slot = this.armor[i];
    if (!cur) {
      if (!slot) return;
      this.inventory.cursor = slot;
      this.armor[i] = null;
    } else if (armorSlotOf(cur.id) === i) {
      this.armor[i] = cur;
      this.inventory.cursor = slot ?? null;
      this.emitHud();
    } else return;
    if (this.armor.every((s) => s)) this.unlock('armor');
    this.emitHud();
  }

  /** Every equipped piece wears from the raw hit, before damage reduction. */
  private wearArmor(incoming: number) {
    if (this.mode !== 'survival') return;
    const wear = armorWear(incoming);
    for (let i = 0; i < ARMOR_SLOT_COUNT; i++) {
      const s = this.armor[i];
      if (!s || ITEMS[s.id]?.kind !== 'armor') continue;
      const lvl = enchLevel(s, 'unbreaking');
      const max = ITEMS[s.id]?.durability;
      if (!max) continue;
      if (s.dur === undefined) s.dur = max;
      for (let point = 0; point < wear && s.dur > 0; point++) if (armorPointWears(lvl)) s.dur--;
      if (s.dur <= 0) {
        this.armor[i] = null;
        Sfx.playBreak('cloth');
        this.message(`${displayName(s.id)} się zniszczyło.`);
      }
    }
  }

  /** Shield takes durability damage; used by parried hits and blocked arrows. */
  private wearShield(n: number) {
    if (this.mode !== 'survival') return;
    const main = this.inventory.slots[this.selected];
    const inMain = main?.id === I.SHIELD;
    const s = inMain ? main : this.inventory.offhand;
    if (!s || s.id !== I.SHIELD) return;
    const lvl = enchLevel(s, 'unbreaking');
    if (lvl > 0 && Math.random() > wearChance(lvl)) return;
    s.dur = (s.dur ?? ITEMS[s.id]?.durability ?? 1) - n;
    if (s.dur <= 0) {
      if (inMain) this.inventory.slots[this.selected] = null;
      else this.inventory.offhand = null;
      Sfx.playBreak('wood');
      this.message('Tarcza się zniszczyła.');
      this.updateHand();
    }
    this.emitHud();
  }

  private holdingShield(): boolean {
    return this.inventory.slots[this.selected]?.id === I.SHIELD || this.inventory.offhand?.id === I.SHIELD;
  }

  private addExhaustion(amount: number) {
    if (this.mode !== 'survival' || this.health <= 0 || this.ui === 'dead') return;
    Object.assign(this, exhaust(foodState(this.hunger, this.saturation, this.exhaustion), amount));
  }

  private updateFood(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0 || this.health <= 0 || this.ui === 'dead') return;
    if (this.mode === 'creative') {
      if (this.health < 20 && performance.now() - this.lastHurt > 4000) {
        this.foodRegenAcc = (this.foodRegenAcc ?? 0) + dt;
        if (this.foodRegenAcc >= 2.5) { this.foodRegenAcc -= 2.5; this.health = Math.min(20, this.health + 1); }
      } else this.foodRegenAcc = 0;
      return;
    }
    Object.assign(this, foodState(this.hunger, this.saturation, this.exhaustion));
    if (this.health < 20 && this.hunger >= 18) {
      this.foodRegenAcc = (this.foodRegenAcc ?? 0) + Math.min(dt, 32);
      for (let pulses = 0; pulses < 64 && this.health < 20 && this.hunger >= 18; pulses++) {
        const saturated = this.hunger >= 20 && this.saturation > 0;
        const interval = saturated ? 0.5 : 4;
        if (this.foodRegenAcc + 1e-9 < interval) break;
        this.foodRegenAcc = Math.max(0, this.foodRegenAcc - interval);
        const heal = saturated ? Math.min(this.saturation, 6) / 6 : 1;
        this.health = Math.min(20, this.health + heal);
        this.addExhaustion(heal * 6);
      }
      if (this.health >= 20 || this.hunger < 18) this.foodRegenAcc = 0;
    } else this.foodRegenAcc = 0;
    if (this.hunger <= 0) {
      this.starveAcc = (this.starveAcc ?? 0) + dt;
      if (this.starveAcc >= 4) {
        this.starveAcc -= 4;
        if (this.health > 1) this.damage(1, false, true, 'normal', { kind: 'starve' });
      }
    } else this.starveAcc = 0;
  }

  private tryEat(s: Stack) {
    const food = ITEMS[s.id];
    if (!food || food.kind !== 'food') return;
    if (this.eatCooldown > 0) return;
    if (this.hunger >= 20 && s.id !== I.HONEY_BOTTLE) {
      this.message(this.health < 20 ? 'Pełny głód: zwykłe jedzenie nie leczy bezpośrednio. Odpocznij — regeneracja zużywa nasycenie; bez niego pół serca co 4 s. Mikstura leczenia działa także przy pełnym głodzie.' : 'Nie jesteś głodny.');
      return;
    }
    Object.assign(this, eat(foodState(this.hunger, this.saturation, this.exhaustion), food.hunger ?? 0, food.saturation ?? 0.6));
    this.eatCooldown = 0.7;
    this.swingT = 0;
    Sfx.playEat();
    this.unlock('food');
    // 4.52: zgniłe mięso w 80% przynosi Głód na 30 s (jak w Java).
    if (s.id === I.ROTTEN_FLESH && Math.random() < 0.8) this.applyEffect('hunger', 30);
    this.consumeSelected();
    if (s.id === I.HONEY_BOTTLE && this.mode === 'survival') {
      if (!this.selectedStack()) this.setSelectedStack({ id: I.BOTTLE, count: 1 });
      else if (!this.inventory.add(I.BOTTLE, 1)) this.spawnDrop(I.BOTTLE, 1, this.body.pos.x, this.body.pos.y + 1, this.body.pos.z);
    }
    this.emitHud();
  }

  private tryTill(t: NonNullable<ReturnType<World['raycast']>>): boolean {
    if (t.ny !== 1) return false;
    const id = this.world.getBlock(t.x, t.y, t.z);
    if (id !== B.DIRT && id !== B.GRASS) return false;
    const above = this.world.getBlock(t.x, t.y + 1, t.z);
    if (above !== B.AIR && RENDER[above] !== 1) return false;
    if (RENDER[above] === 1) this.breakBlock(t.x, t.y + 1, t.z);
    // 2.26: grządka od razu wie, czy jest przy wodzie (inna tekstura).
    this.world.setBlock(t.x, t.y, t.z, isHydrated(this.world, t.x, t.y, t.z) ? B.FARMLAND_WET : B.FARMLAND);
    Sfx.playDig('grass');
    this.swingT = 0;
    this.wearTool();
    return true;
  }

  private tryPlant(t: NonNullable<ReturnType<World['raycast']>>, s: Stack): boolean {
    let x = t.x, y = t.y, z = t.z;
    if (isFarmland(this.world.getBlock(x, y, z))) y += 1;
    else if (t.ny === 1 && isFarmland(this.world.getBlock(x, y, z))) y += 1;
    else {
      x = t.x + t.nx; y = t.y + t.ny; z = t.z + t.nz;
    }
    if (!isFarmland(this.world.getBlock(x, y - 1, z))) return false;
    if (this.world.getBlock(x, y, z) !== B.AIR) return false;
    this.world.setBlock(x, y, z, B.CROP0);
    this.growables.set(`${x},${y},${z}`, performance.now());
    Sfx.playPlace('grass');
    this.swingT = 0;
    void s;
    this.consumeSelected();
    return true;
  }

  private tryBucket(t: NonNullable<ReturnType<World['raycast']>>, s: Stack) {
    if (s.id === I.BUCKET) {
      if (t.id !== B.WATER && t.id !== B.LAVA) {
        this.message('Najedź na wodę albo lawę.');
        return;
      }
      const filled = t.id === B.WATER ? I.WATER_BUCKET : I.LAVA_BUCKET;
      if (this.mode === 'survival') {
        if (!this.exchangeContainer(filled)) {
          this.message('Brak miejsca na wiadro.');
          return;
        }
        this.world.setBlock(t.x, t.y, t.z, B.AIR);
        Sfx.playSplash();
      } else {
        // 2.4 fix: w trybie kreatywnym wiadro nie rozbierało już źródła wody
        // ani lawy – a samo zamieniało się w pełne wiadro.
        this.setSelectedStack({ id: filled, count: 1 });
        Sfx.playSplash();
        this.updateHand();
        this.emitHud();
      }
      return;
    }
    const fluid = s.id === I.WATER_BUCKET ? B.WATER : B.LAVA;
    let px = t.x + t.nx, py = t.y + t.ny, pz = t.z + t.nz;
    if (RENDER[t.id] === 1 || isFire(t.id)) { px = t.x; py = t.y; pz = t.z; }
    const cur = this.world.getBlock(px, py, pz);
    if (cur !== B.AIR && RENDER[cur] !== 1 && !isFire(cur) && !isWater(cur) && cur !== B.LAVA) return;
    if (py < 0 || py >= CH) return;
    if (this.mode === 'survival' && !this.exchangeContainer(I.BUCKET)) {
      this.message('Brak miejsca na puste wiadro.');
      return;
    }
    this.world.setBlock(px, py, pz, fluid);
    Sfx.playSplash();
    this.swingT = 0;

  }

  private facingOf(nx: number, ny: number, nz: number): number {
    if (ny !== 0) {
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      return facingFromNormal(fx, fz);
    }
    return facingFromNormal(nx, nz);
  }

  private placeDoor(x: number, y: number, z: number, _nx: number, _ny: number, _nz: number): boolean {
    if (y + 1 >= CH) { this.message('Drzwi potrzebują dwóch wolnych kratek.'); return false; }
    const above = this.world.getBlock(x, y + 1, z);
    if (above !== B.AIR && RENDER[above] !== 1 && RENDER[above] !== 2) { this.message('Drzwi potrzebują dwóch wolnych kratek.'); return false; }
    const b = this.body;
    if (aabbIntersectsBlock(b.pos.x, b.pos.y, b.pos.z, b.w, b.h, x, y + 1, z)) return false;
    const ground = this.world.getBlock(x, y - 1, z);
    if (ground === B.AIR || !IS_SOLID[ground]) { this.message('Drzwi muszą stać na solidnym podłożu.'); return false; }
    // 2.29: jak w wanilii – `facing` to kierunek patrzenia gracza, a zawias
    // wybiera ta strona kratki, po której gracz stoi (lewa/prawa ręka).
    const look = this.lookDir();
    const face = facingFromNormal(look.x, look.z);
    const right: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    const [rx, rz] = right[face];
    const hinge = (b.pos.x - (x + 0.5)) * rx + (b.pos.z - (z + 0.5)) * rz > 0 ? 1 : 0;
    this.world.setBlock(x, y, z, doorPair(face, false, false, hinge));
    this.world.setBlock(x, y + 1, z, doorPair(face, false, true, hinge));
    return true;
  }

  private toggleDoor(x: number, y: number, z: number) {
    const id = this.world.getBlock(x, y, z);
    const face = doorFacing(id);
    if (face < 0) return;
    const top = isDoorTop(id);
    const open = !isDoorOpen(id);
    // 2.29: zawias zostaje tam, gdzie go postawiono – inaczej drzwi przy
    // każdym kliknięciu przeskakiwałyby na drugą stronę ościeżnicy.
    const hinge = doorHinge(id);
    const otherY = top ? y - 1 : y + 1;
    const other = this.world.getBlock(x, otherY, z);
    this.world.setBlock(x, y, z, doorPair(face, open, top, hinge));
    if (other === B.AIR || isDoor(other)) this.world.setBlock(x, otherY, z, doorPair(face, open, !top, hinge));
    // 2.29: drzwi mają własny dźwięk (skrzypnięcie + klaśnięcie), a nie
    // odgłos stawiania bloku – wcześniej brzmiały jak deska wbijana w ścianę.
    Sfx.playDoor(open);
    this.swingT = 0;
    this.onBlockChanged(x, y, z);
    this.onBlockChanged(x, otherY, z);
  }

  /**
   * 2.29: stawianie łóżka – stopa w miejscu kliknięcia, wezgłowie o kratkę
   * dalej w kierunku patrzenia. Wymaga dwóch wolnych kratek i podłoża.
   */
  private placeBed(x: number, y: number, z: number): boolean {
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const facing = facingFromNormal(fx, fz);
    const dx = facing === 1 ? 1 : facing === 3 ? -1 : 0;
    const dz = facing === 2 ? 1 : facing === 0 ? -1 : 0;
    const hx = x + dx;
    const hz = z + dz;
    if (y <= 0 || y >= CH) { this.message('Łóżko nie mieści się na tej wysokości.'); return false; }
    if (!this.canModify(x, z) || !this.canModify(hx, hz)) { this.message('Ten teren jest chroniony działką.'); return false; }
    const ground = this.world.getBlock(x, y - 1, z);
    const groundHead = this.world.getBlock(hx, y - 1, hz);
    if (ground === B.AIR || isWater(ground) || ground === B.LAVA || !IS_SOLID[ground] ||
        groundHead === B.AIR || isWater(groundHead) || groundHead === B.LAVA || !IS_SOLID[groundHead]) {
      this.message('Łóżko musi stać na solidnym podłożu.');
      return false;
    }
    for (const [bx, bz] of [[x, z], [hx, hz]] as [number, number][]) {
      const cur = this.world.getBlock(bx, y, bz);
      if (cur !== B.AIR && RENDER[cur] !== 1) { this.message('Łóżko potrzebuje dwóch wolnych kratek.'); return false; }
    }
    const b = this.body;
    if (aabbIntersectsBlock(b.pos.x, b.pos.y, b.pos.z, b.w, b.h, x, y, z) ||
        aabbIntersectsBlock(b.pos.x, b.pos.y, b.pos.z, b.w, b.h, hx, y, hz)) {
      this.message('Nie możesz położyć łóżka na sobie.');
      return false;
    }
    this.world.setBlock(x, y, z, bedPart(facing, false));
    this.world.setBlock(hx, y, hz, bedPart(facing, true));
    return true;
  }

  /** Druga połowa łóżka – bez niej niszczenie zostawiłoby sierotę. */
  private bedOther(x: number, y: number, z: number): [number, number, number] | null {
    const id = this.world.getBlock(x, y, z);
    if (!isBed(id)) return null;
    const facing = bedFacing(id);
    const dx = facing === 1 ? 1 : facing === 3 ? -1 : 0;
    const dz = facing === 2 ? 1 : facing === 0 ? -1 : 0;
    const other: [number, number, number] = isBedHead(id) ? [x - dx, y, z - dz] : [x + dx, y, z + dz];
    const oid = this.world.getBlock(other[0], other[1], other[2]);
    return isBed(oid) && bedFacing(oid)===facing && isBedHead(oid) === !isBedHead(id) ? other : null;
  }

  private toggleTrap(x: number, y: number, z: number, nx: number, nz: number) {
    const id = this.world.getBlock(x, y, z);
    if (!isTrap(id)) return;
    const stored = trapFacing(id);
    // Only an unoriented legacy closed panel needs a one-time inferred edge.
    const face = stored >= 0 ? stored : nx !== 0 || nz !== 0
      ? facingFromNormal(nx, nz) : this.facingOf(0, 1, 0);
    this.world.setBlock(x, y, z, trapIdFor(face, isTrapTop(id), !isTrapOpen(id)));
    this.onBlockChanged(x, y, z);
    Sfx.playPlace('wood');
    this.swingT = 0;
  }

  private toggleLever(x: number, y: number, z: number) {
    if (rsToggleLever(this.world, x, y, z)) {
      Sfx.playPlace('stone');
      this.swingT = 0;
      this.onBlockChanged(x, y, z);
      this.unlock('redstone');
    }
  }

  private pressButton(x: number, y: number, z: number) {
    if (rsPressButton(this.world, x, y, z)) {
      Sfx.playPlace('stone');
      this.swingT = 0;
      this.onBlockChanged(x, y, z);
      this.buttonTimers.set(`${x},${y},${z}`, 1.2);
      this.unlock('redstone');
    }
  }

  private playNoteBlock(x: number, y: number, z: number, tune = true) {
    const key = `${x},${y},${z}`;
    let pitch = this.notePitches.get(key) ?? 0;
    if (tune) {
      pitch = (pitch + 1) % 25;
      this.notePitches.set(key, pitch);
      this.swingT = 0;
    }
    const below = this.world.getBlock(x, y - 1, z);
    Sfx.playNote(pitch, below);
    this.spawnParticles(x + 0.5, y + 1.05, z + 0.5, B.NOTE_BLOCK, 5, 0.25);
    if (tune) {
      const notes = ['F#3', 'G3', 'G#3', 'A3', 'A#3', 'B3', 'C4', 'C#4', 'D4', 'D#4', 'E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'A#4', 'B4', 'C5', 'C#5', 'D5', 'D#5', 'E5', 'F5', 'F#5'];
      this.message(`Blok dźwiękowy: ton ${notes[pitch]} (${pitch}/24)`);
    }
  }

  private teleportDragonEgg(x: number, y: number, z: number) {
    if (!this.canModify(x, z)) return;
    for (let attempt = 0; attempt < 48; attempt++) {
      const nx = x + Math.floor((Math.random() - 0.5) * 15);
      const ny = Math.max(2, Math.min(CH - 3, y + Math.floor((Math.random() - 0.5) * 7)));
      const nz = z + Math.floor((Math.random() - 0.5) * 15);
      if (nx === x && ny === y && nz === z) continue;
      if (this.world.peekBlock(nx, ny, nz) === B.AIR && this.canModify(nx, nz)) {
        this.world.setBlock(x, y, z, B.AIR);
        this.world.setBlock(nx, ny, nz, B.DRAGON_EGG);
        this.onBlockChanged(x, y, z);
        this.onBlockChanged(nx, ny, nz);
        this.spawnParticles(x + 0.5, y + 0.5, z + 0.5, B.ENDER_CHEST, 12, 0.45);
        this.spawnParticles(nx + 0.5, ny + 0.5, nz + 0.5, B.ENDER_CHEST, 12, 0.45);
        Sfx.playPop();
        this.swingT = 0;
        return;
      }
    }
  }

  private triggerDispenser(x: number, y: number, z: number) {
    const key = `${x},${y},${z}`;
    const [dx, dy, dz] = this.dispenserDirs.get(key) ?? [0, 0, 1];
    const fx = x + dx, fy = y + dy, fz = z + dz;
    const chest = this.chests.get(this.cKey(x, y, z));
    const idx = chest ? chest.slots.findIndex((s) => s && s.count > 0) : -1;
    if (!chest || idx < 0) {
      Sfx.playPlace('stone', x + 0.5, y + 0.5, z + 0.5);
      this.spawnParticles(fx + 0.5, fy + 0.5, fz + 0.5, B.STONE, 4, 0.15);
      return;
    }
    const stack = chest.slots[idx]!;
    const takeOne = () => {
      stack.count--;
      if (stack.count <= 0) chest.slots[idx] = null;
    };
    if (stack.id === I.ARROW || stack.id === I.POISON_ARROW) {
      takeOne();
      const origin = new THREE.Vector3(x + 0.5 + dx * 0.7, y + 0.5 + dy * 0.7, z + 0.5 + dz * 0.7);
      const dir = new THREE.Vector3(dx, dy + 0.08, dz).normalize();
      this.spawnArrow(origin, dir, 24, null, 5, undefined, stack.id === I.POISON_ARROW ? { tip: 'poison' } : undefined);
      Sfx.playBow();
    } else if (stack.id === B.TNT) {
      if (!this.net?.city && !this.world.city && this.world.peekBlock(fx, fy, fz) === B.AIR && this.canModify(fx, fz)) {
        takeOne();
        this.world.setBlock(fx, fy, fz, B.TNT);
        this.igniteTNT(fx, fy, fz, 3.5, 'player');
      }
    } else if (stack.id === I.WATER_BUCKET || stack.id === I.LAVA_BUCKET) {
      const target = this.world.peekBlock(fx, fy, fz);
      if ((target === B.AIR || isFire(target)) && this.canModify(fx, fz)) {
        const fluid = stack.id === I.WATER_BUCKET ? B.WATER : B.LAVA;
        chest.slots[idx] = { id: I.BUCKET, count: 1 };
        this.world.setBlock(fx, fy, fz, fluid);
        this.onBlockChanged(fx, fy, fz);
        Sfx.playSplash();
      }
    } else if (stack.id === I.BUCKET) {
      const target = this.world.peekBlock(fx, fy, fz);
      if ((target === B.WATER || target === B.LAVA) && this.canModify(fx, fz)) {
        chest.slots[idx] = { id: target === B.WATER ? I.WATER_BUCKET : I.LAVA_BUCKET, count: 1 };
        this.world.setBlock(fx, fy, fz, B.AIR);
        this.onBlockChanged(fx, fy, fz);
        Sfx.playSplash();
      }
    } else {
      takeOne();
      this.spawnDrop(stack.id, 1, x + 0.5 + dx * 0.7, y + 0.5 + dy * 0.7, z + 0.5 + dz * 0.7, stack.dur, dx * 4.5, Math.max(1.5, dy * 4.5 + 1.5), dz * 4.5, stack.ench, stack.name);
      Sfx.playPop();
    }
    this.spawnParticles(fx + 0.5, fy + 0.5, fz + 0.5, B.COBBLE, 4, 0.2);
  }

  private triggerTargetBlock(x: number, y: number, z: number) {
    const key = `${x},${y},${z}`;
    this.targetPulseTimers.set(key, 1.0);
    this.activeRedstoneSources.add(key);
    this.onBlockChanged(x, y, z);
    Sfx.playBell();
    this.spawnParticles(x + 0.5, y + 0.5, z + 0.5, B.TARGET, 8, 0.3);
    this.unlock('redstone');
  }

  private drinkMilk(s: Stack) {
    if (s.id !== I.MILK_BUCKET) return;
    this.effects.clear();
    if (this.mode === 'survival') {
      this.setSelectedStack({ id: I.BUCKET, count: 1 });
    }
    Sfx.playEat();
    this.message('Wypito mleko — wszystkie efekty mikstur zostały usunięte.');
    this.updateHand();
    this.emitHud();
    this.swingT = 0;
  }

  private tryBreedAnimal(mob: Mob, held: Stack): boolean {
    const valid =
      ((mob.type === 'cow' || mob.type === 'sheep') && held.id === I.WHEAT) ||
      (mob.type === 'pig' && (held.id === I.APPLE || held.id === I.WHEAT)) ||
      (mob.type === 'chicken' && held.id === I.SEEDS);
    if (!valid || !mob.enterLove()) return false;
    if (this.mode === 'survival') this.consumeSelected();
    Sfx.playEat();
    this.spawnParticles(mob.body.pos.x, mob.body.pos.y + mob.body.h + 0.2, mob.body.pos.z, B.WOOL_RED, 6, 0.35);
    // Find a partner of the same species in love mode within 7 blocks
    const partner = this.mobs.find((other) =>
      other !== mob && !other.dead && other.type === mob.type && other.loveTimer > 0 &&
      other.body.pos.distanceTo(mob.body.pos) < 7
    );
    if (partner) {
      mob.loveTimer = 0;
      partner.loveTimer = 0;
      mob.breedCooldown = 60;
      partner.breedCooldown = 60;
      const mx = (mob.body.pos.x + partner.body.pos.x) * 0.5;
      const my = Math.max(mob.body.pos.y, partner.body.pos.y) + 0.1;
      const mz = (mob.body.pos.z + partner.body.pos.z) * 0.5;
      const baby = new Mob(mob.type, mx, my, mz, 0, mob.variant, mob.woolColor);
      baby.setBaby(true, 120);
      this.mobs.push(baby);
      this.scene.add(baby.group);
      this.gainXp(3);
      Sfx.playLevelUp();
      this.spawnParticles(mx, my + 0.8, mz, B.WOOL_RED, 12, 0.5);
      this.message('Narodziło się młode zwierzę! (+3 PD)');
    } else {
      this.message('Nakarmiono zwierzę — nakarm drugie tego samego gatunku, aby je rozmnożyć.');
    }
    this.swingT = 0;
    return true;
  }

  teleportToPlot(query: string): boolean {
    if (!this.net?.public || !this.net.allPlots) {
      this.message('Działki są dostępne na serwerze publicznym.');
      return false;
    }
    if (this.isInNether || this.isInEnd) {
      this.message('Teleportacja na działki działa w świecie głównym.');
      return false;
    }
    const q = query.trim().toLowerCase();
    const list = this.net.allPlots();
    const found = list.find((p) => {
      const title = (p.title ?? '').toLowerCase();
      const owner = p.name.toLowerCase();
      return !q ? owner === (this.net?.name?.toLowerCase() ?? '') : (title === q || title.includes(q) || owner === q || owner.includes(q) || `${p.cx},${p.cz}` === q);
    });
    if (!found) {
      this.message(q ? `Nie znaleziono działki „${query}”.` : 'Nie masz jeszcze żadnej działki lub podaj jej nazwę/właściciela.');
      return false;
    }
    const isCity = !!this.net.city;
    const sx = isCity ? cityPlotStart(found.cx) : found.cx * PLOT_SIZE;
    const sz = isCity ? cityPlotStart(found.cz) : found.cz * PLOT_SIZE;
    const size = isCity ? 32 : PLOT_SIZE;
    const midX = sx + Math.floor(size / 2);
    const midZ = sz + Math.floor(size / 2);
    const cy = isCity ? 65 : Math.max(2, this.world.heightAt(midX, midZ) + 1.1);
    this.body.pos.set(midX + 0.5, cy, midZ + 0.5);
    this.body.vel.set(0, 0, 0);
    this.fallStart = cy;
    this.setUI('playing');
    Sfx.playPortal();
    this.message(`Teleportowano na działkę „${plotDisplayTitle(found)}” (${midX}, ${Math.floor(cy)}, ${midZ}).`);
    this.emitHud();
    return true;
  }

  private enterPortal() {
    if (this.net?.city) return;
    if (this.portalCooldown > 0 || this.ui !== 'playing') return;
    if (this.isInNether) { this.leaveNether(); return; }
    this.message('Wkraczasz do portalu Netheru...');
    this.portalCooldown = 4;
    const px = this.body.pos.x, py = this.body.pos.y, pz = this.body.pos.z;
    this.portalExit = [px, py, pz];
    // Osobny wymiar: nadświat zostaje nietknięty w pamięci, gracz ląduje w
    // zupełnie nowym świecie (współrzędne /8 jak w klasyku).
    this.switchDimension(this.netherWorld);
    const spot = this.prepareNetherArrival(px / 8, pz / 8);
    this.body.pos.set(spot.x, spot.y, spot.z);
    this.body.vel.set(0, 0, 0);
    this.fallStart = spot.y;
    this.spawnParticles(spot.x, spot.y + 1, spot.z, B.NETHER_PORTAL, 20, 0.5);
    Sfx.playPortal();
    this.message('Przeniesiono do Netheru! Uważaj na lawę i Ghasty.');
    this.unlock('nether');
    this.emitHud();
  }

  /** Powrót przez portal do nadświatu – dokładnie w miejsce, z którego gracz wszedł. */
  private leaveNether() {
    if (!this.isInNether) return;
    this.portalCooldown = 4;
    this.switchDimension(this.homeWorld);
    const [ex, ey, ez] = this.portalExit ?? [this.spawnPoint.x, this.spawnPoint.y, this.spawnPoint.z];
    this.portalExit = null;
    // Stań TUŻ OBOK portalu – w środku natychmiast odbiłbyś się z powrotem.
    let sx = ex, sy = ey, sz = ez;
    const inPortal = (x: number, y: number, z: number) =>
      this.world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)) === B.NETHER_PORTAL ||
      this.world.getBlock(Math.floor(x), Math.floor(y) + 1, Math.floor(z)) === B.NETHER_PORTAL;
    if (inPortal(sx, sy, sz)) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]) {
        const tx = sx + dx, tz = sz + dz;
        const below = this.world.getBlock(Math.floor(tx), Math.floor(sy) - 1, Math.floor(tz));
        if (!inPortal(tx, sy, tz) && IS_SOLID[below]) { sx = tx; sz = tz; break; }
      }
    }
    this.body.pos.set(sx, sy, sz);
    this.body.vel.set(0, 0, 0);
    this.fallStart = sy;
    this.spawnParticles(sx, sy + 1, sz, B.NETHER_PORTAL, 20, 0.5);
    Sfx.playPortal();
    this.message('Wróciłeś do normalnego świata.');
    this.emitHud();
  }

  /**
   * Zamienia aktywny wymiar. Chunki wymiaru, z którego wychodzimy, zostają
   * w pamięci (raz z siatkami) – powrót jest natychmiastowy, bez regeneracji.
   * Wszystkie żyjące obiekty (moby, przedmioty, strzały, TNT, XP) są
   * przełączane razem ze światem, więc nigdy nie „wchodzą" na siebie.
   */
  private switchDimension(next: World) {
    this.meshWorker?.cancel();
    this.meshRetry?.clear();
    const prev = this.world;
    if (prev === next) return;
    this.playerHistory = [];

    // Restore hidden static lids before changing their owning world.
    this.clearChestLids();

    // 1. odepnij siatki wymiaru, z którego wychodzimy (geometria zostaje)
    for (const c of prev.chunks.values()) for (const m of c.meshes) this.scene.remove(m);
    // 2. odłóż jego żyjące obiekty
    this.stashLiveEntities();

    // 3. przeskocz
    this.world = next;
    this.isInNether = next === this.netherWorld;
    this.isInEnd = next === this.endWorld;
    this.customSigns?.setDimension(this.isInEnd ? 'e' : this.isInNether ? 'n' : 'o');
    if (this.dragonFight) this.dragonFight.group.visible = this.isInEnd;
    this.dismountHorse();
    // 4.51.1: transport i pociski nie przechodzą między wymiarami, a klucze
    // detektorów i wiązki beacona są współrzędne starego świata.
    // (bezpieczne dla prototypowych stubów w testach – pola mogą nie istnieć)
    if (this.ridingCart) { this.ridingCart.ridden = false; this.ridingCart = null; this.emitHud(); }
    for (const c of this.minecarts ?? []) { this.scene.remove(c.mesh); disposeMinecartMesh(c.mesh); }
    this.minecarts = [];
    if (this.ridingBoat) { this.ridingBoat.ridden = false; this.ridingBoat = null; this.emitHud(); }
    for (const b of this.boats ?? []) { this.scene.remove(b.mesh); disposeBoatMesh(b.mesh); }
    this.boats = [];
    for (const p of this.thrownProjectiles ?? []) { this.scene.remove(p.mesh); disposeMinecartMesh(p.mesh); }
    this.thrownProjectiles = [];
    for (const dk of this.activeDetectorRails ?? []) this.activeRedstoneSources?.delete(dk);
    this.activeDetectorRails?.clear();
    this.cartDetectorRails?.clear();
    this.beaconBeams?.clear();
    Sfx.stopJukebox();

    // 4. przypnij siatki nowego wymiaru
    for (const c of next.chunks.values()) for (const m of c.meshes) this.scene.add(m);
    // 5. przywróć jego obiekty
    this.restoreStashedEntities();

    // 6. cache'e i stan przejściowy
    this.biomeCache.clear();
    this.villageName = null;
    this.chestPos = null;
    this.furnacePos = null;
    this.enchantPos = null;
    this.anvilPos = null;
    // 2.3: przynęta i tak nie przeżyłaby zmiany wymiaru.
    this.removeBobber();
    this.tradeMob = null;
    this.breakProgress = 0;
    this.breakKey = ''; this.breakTickRemainder = 0;
    this.loadingProgress = 0;
    this.unloadTimer = 0;
  }

  private dimKey(): 'home' | 'nether' | 'end' {
    return this.isInEnd ? 'end' : this.isInNether ? 'nether' : 'home';
  }

  private stashLiveEntities() {
    const s = this.dimStash[this.dimKey()];
    for (const m of this.mobs) this.scene.remove(m.group);
    for (const d of this.drops) this.scene.remove(d.mesh);
    // Awatary są przywiązane do współrzędnych wymiaru – po przejściu chowamy
    // je do pierwszej wiadomości `pos` z właściwego świata.
    for (const a of this.remotes?.values() ?? []) a.group.visible = false;
    for (const a of this.arrows) this.scene.remove(a.mesh);
    for (const t of this.tnts) this.scene.remove(t.mesh);
    for (const o of this.orbs) this.scene.remove(o.mesh);
    for (const f of this.falling) this.scene.remove(f.mesh);
    s.mobs = this.mobs;
    s.drops = this.drops;
    s.arrows = this.arrows;
    s.tnts = this.tnts;
    s.orbs = this.orbs;
    s.falling = this.falling;
    s.buttons = [...this.buttonTimers.entries()];
    s.redstone = [...this.redstoneDirty];
    this.mobs = [];
    this.drops = [];
    this.arrows = [];
    this.tnts = [];
    this.orbs = [];
    this.falling = [];
    this.buttonTimers.clear();
    this.redstoneDirty.clear();
    this.tradeMob = null;
    // cząstki są ulotne – znikają razem z wymiarem (pule zostają w scenie,
    // ale bez instancji nie kosztują ani jednego wywołania rysowania)
    this.clearParticles();
  }

  private restoreStashedEntities() {
    const s = this.dimStash[this.dimKey()];
    for (const m of s.mobs) this.scene.add(m.group);
    for (const d of s.drops) this.scene.add(d.mesh);
    for (const a of s.arrows) this.scene.add(a.mesh);
    for (const t of s.tnts) this.scene.add(t.mesh);
    for (const o of s.orbs) this.scene.add(o.mesh);
    for (const f of s.falling) this.scene.add(f.mesh);
    this.mobs = s.mobs;
    this.drops = s.drops;
    this.arrows = s.arrows;
    this.tnts = s.tnts;
    this.orbs = s.orbs;
    this.falling = s.falling;
    this.buttonTimers.clear();
    for (const [k, v] of s.buttons) this.buttonTimers.set(k, v);
    this.redstoneDirty.clear();
    for (const k of s.redstone) this.redstoneDirty.add(k);
    s.buttons = [];
    s.redstone = [];
  }

  /**
   * Lądowanie w Netherze: wyrównuje mały plac, stawia ramę portalu z powrotem
   * do nadświatu i zwraca punkt, w którym staje gracz (PRZED portalem).
   * Maksymalnie dwa chunki generowane synchronicznie – reszta doładuje się
   * budżetowo w pętli, więc wejście nie zawiesza klatek.
   */
  private prepareNetherArrival(nx: number, nz: number): { x: number; y: number; z: number } {
    const w = this.netherWorld;
    const cx = Math.floor(nx / CS), cz = Math.floor(nz / CS);
    w.getChunk(cx, cz);
    // Kandydaci na plac – w całości w środku chunka (max 2 generacje synchroniczne).
    let bx = cx * CS + 6, bz = cz * CS + 6, h = 0;
    for (const [ox, oz] of [[6, 6], [6, 9], [9, 6], [9, 9], [4, 4], [11, 11]]) {
      const hh = w.heightAt(cx * CS + ox, cz * CS + oz);
      if (hh >= 16) { bx = cx * CS + ox; bz = cz * CS + oz; h = hh; break; }
      if (hh > h) { bx = cx * CS + ox; bz = cz * CS + oz; h = hh; }
    }
    h = Math.max(8, Math.min(CH - 10, h));
    for (let dx = 0; dx <= 3; dx++) {
      for (let dz = -1; dz <= 2; dz++) {
        const x = bx + dx, z = bz + dz;
        for (let y = h + 1; y <= h + 5; y++) if (w.getBlock(x, y, z) !== B.AIR) w.setBlock(x, y, z, B.AIR);
        if (!IS_SOLID[w.getBlock(x, h, z)]) w.setBlock(x, h, z, B.NETHERRACK); // likwiduje dziury i lawę
      }
    }
    // klasyczna rama 4×5 z wnętrzem 2×3
    for (let dx = 0; dx <= 3; dx++) {
      w.setBlock(bx + dx, h, bz, B.OBSIDIAN);
      w.setBlock(bx + dx, h + 4, bz, B.OBSIDIAN);
    }
    for (let y = h + 1; y <= h + 3; y++) {
      w.setBlock(bx, y, bz, B.OBSIDIAN);
      w.setBlock(bx + 3, y, bz, B.OBSIDIAN);
      w.setBlock(bx + 1, y, bz, B.NETHER_PORTAL);
      w.setBlock(bx + 2, y, bz, B.NETHER_PORTAL);
    }
    return { x: bx + 1.5, y: h + 1, z: bz + 2 };
  }

  private onBlockChanged(x: number, y: number, z: number) {
    this.redstoneDirty.add(`${x},${y},${z}`);
    // also add neighbors and trigger any Observer watching (x, y, z)
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as [number, number, number][]) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      const nKey = `${nx},${ny},${nz}`;
      this.redstoneDirty.add(nKey);
      if (this.world.peekBlock(nx, ny, nz) === B.OBSERVER && !this.observerPulseTimers.has(nKey)) {
        const dir = this.observerDirs.get(nKey);
        const watchesThis = !dir || (nx + dir[0] === x && ny + dir[1] === y && nz + dir[2] === z);
        if (watchesThis) {
          this.world.setBlock(nx, ny, nz, B.OBSERVER_ON);
          this.observerPulseTimers.set(nKey, 0.16);
          this.redstoneDirty.add(nKey);
          for (const [odx, ody, odz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as [number, number, number][]) {
            this.redstoneDirty.add(`${nx + odx},${ny + ody},${nz + odz}`);
          }
        }
      }
    }
  }

  private cookOnCampfire(s: Stack): boolean {
    // mięso i ryby piecze się tu jak w piecu – cookedOf() łączy reguły 2.3
    const meats: Record<number, number> = { [I.RAW_PORK]: I.COOKED_PORK, [I.RAW_BEEF]: I.COOKED_BEEF, [I.RAW_CHICKEN]: I.COOKED_CHICKEN };
    const out = meats[s.id] ?? cookedOf(s.id);
    if (!out) return false;
    this.consumeSelected();
    if (!this.inventory.add(out, 1)) {
      this.spawnDrop(out, 1, this.body.pos.x, this.body.pos.y + 1, this.body.pos.z);
      this.message('Brak miejsca – mięso upadło na ziemię.');
    } else this.message(`Upieczono: ${displayName(out)}.`);
    Sfx.playEat();
    this.unlock('food');
    if (out === I.COOKED_FISH || out === I.COOKED_SALMON) this.unlock('chef');
    this.swingT = 0;
    return true;
  }

  private trySleep(x: number, y: number, z: number) {
    if (this.isInNether) {
      this.message('W Netheru nie da się spać – wróć przez portal.');
      return;
    }
    // 2.29: punkt odrodzenia staje przy stopie łóżka, na środku kratki.
    const id = this.world.getBlock(x, y, z);
    const other = this.bedOther(x, y, z);
    const foot = id >= 0 && isBed(id) && isBedHead(id) && other ? other : [x, y, z];
    this.spawnPoint.set(foot[0] + 0.5, foot[1] + 1, foot[2] + 0.5);
    if (this.daylight() > 0.55) {
      this.message('Punkt odrodzenia ustawiony – spać można tylko w nocy.');
      return;
    }
    const near = this.mobs.some((m) => !m.dead && (m.type === 'zombie' || m.type === 'creeper') && m.body.pos.distanceTo(this.body.pos) < 8);
    if (near) {
      this.message('Nie możesz spać – potwory są zbyt blisko.');
      return;
    }
    this.time = 0.03;
    this.day++;
    this.health = Math.min(20, this.health + 2);
    this.unlock('bed');
    Sfx.playBed();
    this.message('Przespałeś noc. Dzień ' + this.day + '.');
    this.emitHud();
  }

  private spillFurnace(x: number, y: number, z: number) {
    const f = this.furnaces.get(this.fKey(x, y, z));
    if (!f) return;
    for (const s of [f.input, f.fuel, f.output]) {
      // 2.3: zaklęty przedmiot w rozbitym piecu nie może stracić zaklęć ani nazwy.
      if (s) this.spawnDrop(s.id, s.count, x + 0.5, y + 0.6, z + 0.5, s.dur, undefined, undefined, undefined, s.ench, s.name);
    }
    this.furnaces.delete(this.fKey(x, y, z));
  }

  private itemTexture(id: number): THREE.Texture {
    let t = this.itemTex.get(id);
    if (t) return t;
    t = new THREE.Texture();
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    const img = new Image();
    img.onload = () => { t!.image = img; t!.needsUpdate = true; };
    img.src = this.icons[id] || '';
    this.itemTex.set(id, t);
    return t;
  }

  spawnDrop(id: number, count: number, x: number, y: number, z: number, dur?: number, vx = (Math.random() - 0.5) * 2.2, vy = 2.4 + Math.random() * 1.5, vz = (Math.random() - 0.5) * 2.2, ench?: Record<string, number>, name?: string, shared?: SharedDrop, pickupDelay = 0) {
    if (count <= 0) return;
    if(this.mobSimulating) {
      const created=Date.now(),capture=this.mobCaptures.get(this.mobCaptureRegion);
      for(let n=count;n>0;n-=64)capture?.drops.push({uid:crypto.randomUUID(),owner:this.net!.id,d:this.isInNether?'n':'o',stack:{id,count:Math.min(64,n),...(dur!==undefined?{dur}:{}),...(ench?{ench}:{}),...(name?{name}:{})},pos:[x,y,z],vel:[vx,vy,vz],created,expires:created+DROP_LIFETIME});
      return;
    }
    if (this.sharedExecuting) {
      const created = Date.now();
      for (let n = count; n > 0; n -= stackLimit(id)) this.sharedDrops.push({ uid: `${this.net!.id}:${crypto.randomUUID()}`, owner: this.net!.id,
        d: this.isInNether ? 'n' : 'o', stack: { id, count: Math.min(n,stackLimit(id)), ...(dur !== undefined ? {dur} : {}), ...(ench ? {ench} : {}), ...(name ? {name} : {}) },
        pos: [x,y,z], vel: [vx,vy,vz], created, expires: created+DROP_LIFETIME, ...(pickupDelay ? { pickupAfter: created+2000 } : {}) });
      return;
    }
    let publish = false;
    if (!shared && this.net?.publishDrop) {
      const limit = stackLimit(id);
      if (count > limit) {
        for (let n = count; n > 0; n -= limit) this.spawnDrop(id, Math.min(n, limit), x, y, z, dur, vx, vy, vz, ench, name, undefined, pickupDelay);
        return;
      }
      const created = Date.now();
      shared = cleanDrop({ uid: `${this.net.id}:${crypto.randomUUID()}`, owner: this.net.id, d: this.isInNether ? 'n' : 'o',
        stack: { id, count, dur, ench, name }, pos: [x, y, z], vel: [vx, vy, vz], ...(pickupDelay ? { pickupAfter: created + pickupDelay * 1000 } : {}), created, expires: created + DROP_LIFETIME }) ?? undefined;
      if (!shared) return;
      publish = true;
    }
    // The oldest drop makes room instead of silently eating the new item.
    while (this.drops.length >= (this.net ? 512 : 120)) {
      const victim = this.drops.shift();
      if (!victim) break;
      // 2.8: materiały i geometrie są współdzielone – usuwamy tylko obiekt.
      this.scene.remove(victim.mesh);
    }
    let mesh: THREE.Object3D;
    if(id===65535)mesh=new THREE.Mesh(this.orbGeo,this.orbMat);
    else if (BLOCKS[id]) {
      let geo = this.dropGeos.get(id);
      if (!geo) { geo = blockGeometry(id); this.dropGeos.set(id, geo); }
      mesh = new THREE.Mesh(geo, isBed(id)?this.bedItemMat??=createBedItemMaterial():this.dropMat);
      mesh.scale.setScalar(hasReferenceItemDisplay(id) ? 1 : RENDER[id] === 1 ? 0.4 : 0.28);
    } else {
      // 2.8: geometria i materiał są współdzielone – upadek przedmiotu nie
      // alokuje już nowej tekstury, geometrii ani materiału.
      let mat = this.dropIconMats.get(id);
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({ map: this.itemTexture(id), transparent: true, alphaTest: 0.2, side: THREE.DoubleSide });
        this.dropIconMats.set(id, mat);
      }
      let geo=this.dropGeos.get(id);if(!geo){geo=spriteItemGeometry(id,this.icons?.[id]);this.dropGeos.set(id,geo);}
      mesh = new THREE.Mesh(geo, mat);mesh.scale.setScalar(.32);
    }
    mesh.position.set(x, y, z);
    if (hasReferenceItemDisplay(id)) applyReferenceItemDisplay(mesh, id, 'ground');
    this.scene.add(mesh);
    this.drops.push({ id, count, dur, ench, name, mesh, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(vx, vy, vz), age: 0, pickupDelay, ...(shared ? { shared } : {}) });
    if (publish && shared) {
      const net = this.net, drop = shared;
      // Inventory/death mutations finish in this JS turn. Publish together
      // with the resulting profile, not the pre-drop inventory snapshot.
      queueMicrotask(() => net?.publishDrop?.(drop, net.public ? this.buildProfile() : undefined));
    }
  }

  // ---------- Messages & commands ----------
  message(text: string) {
    this.messages.push({ text, t: performance.now() });
    if (this.messages.length > 50) this.messages.shift();
    this.emitHud();
  }

  command(input: string) {
    if(this.sharedBusy&&!this.sharedExecuting&&!this.mobActionBusy)return;
    const txt = input.trim();
    if (!txt) return;
    if (!txt.startsWith('/')) {
      // 2.10: w sesji zwykła wiadomość leci do wszystkich graczy.
      if (this.net) {
        this.net.say(txt);
        this.message(`<${this.netName}> ${txt}`);
      } else {
        this.message(`<${this.netName}> ${txt}`);
      }
      return;
    }
    const [cmd, ...args] = txt.slice(1).split(/\s+/);
    const lc = cmd.toLowerCase();
    const publicSurvival = !!(this.net?.public && !this.net?.city);
    if (publicSurvival && ['gamemode', 'gm', 'give', 'enchant', 'xp', 'heal', 'summon', 'tp', 'village', 'wioska', 'time', 'weather', 'pogoda'].includes(lc)) {
      this.message('Ta komenda nie jest dostępna na publicznym serwerze przetrwania.');
      return;
    }
    switch (lc) {
      case 'dzialka': case 'działka': case 'plot': {
        if (!this.net?.public || !this.net.plotCommand) { this.message('Działki są dostępne na serwerze publicznym.'); return; }
        const op = args[0]?.toLowerCase() ?? 'menu';
        if (op === 'menu' || op === 'gui') {
          this.setUI('plots');
          return;
        }
        if (op === 'tp' || op === 'teleport') {
          this.teleportToPlot(args.slice(1).join(' '));
          return;
        }
        if (this.isInNether) { this.message('Działki są dostępne w świecie głównym.'); return; }
        const allowed = ['info', 'lista', 'zajmij', 'claim', 'zwolnij', 'release', 'nazwa', 'name', 'rename', 'dodaj', 'trust', 'uprawnienia', 'usun', 'usuń', 'untrust'];
        if (!allowed.includes(op)) {
          this.message('/dzialka menu|tp <nazwa>|info|lista|zajmij [nazwa]|nazwa <nazwa>|dodaj <nick>|usun <nick>|zwolnij (lub klawisz P)');
          return;
        }
        const arg = args.length > 1 ? args.slice(1).join(' ') : undefined;
        this.flushNetEdits();
        void this.net.plotCommand(op, this.body.pos.x, this.body.pos.z, arg); return;
      }
      case 'kopie': case 'backups': {
        try {
          const backup = this.net?.profileRecovery?.();
          if (!backup?.count) { this.message('Brak rozbieżnych kopii postępu na tym urządzeniu.'); return; }
          const url = URL.createObjectURL(new Blob([backup.json], { type: 'application/json' }));
          const link = document.createElement('a');
          link.href = url; link.download = `minecraft-kopie-${this.net?.city ? 'miasto' : 'survival'}.json`;
          document.body.appendChild(link); link.click(); link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
          this.message(`Pobrano kopie odzyskiwania: ${backup.count}. Aktualny ekwipunek nie został zmieniony.`);
        } catch { this.message('Nie udało się pobrać kopii. Zachowane dane nie zostały zmienione.'); }
        return;
      }
      case 'help': {
        // 2.9: pomoc pochodzi z tego samego katalogu, co lista w czacie.
        const wanted = commandByName(args[0] || '');
        if (wanted) {
          this.message(`/${wanted.usage} – ${wanted.description} Np. ${wanted.example}`);
        } else {
          this.message('Komendy: ' + COMMANDS.map((c) => `/${c.name}`).join(', '));
          this.message(
            'Pełna lista z opisami jest w czacie: przycisk „Komendy” (na telefonie 💬 → Komendy). ' +
              'Szczegóły jednej komendy: /help give.'
          );
        }
        break;
      }
      case 'enchant': {
        const ench = resolveEnch(args[0] || '');
        const held = this.selectedStack();
        if (!ench) { this.message(`Zaklęcia: ${ENCHANTS.map((e) => e.id).join(', ')}`); break; }
        if (!held) { this.message('Trzymaj przedmiot w ręce.'); break; }
        if (!canEnchant(held.id, ench)) { this.message(`${displayName(held.id)} nie przyjmuje tego zaklęcia.`); break; }
        const lvl = Math.max(1, Math.min(10, parseInt(args[1] || '1', 10) || 1));
        addEnch(held, ench, lvl);
        this.message(`${displayName(held.id)}: ${enchName(ench, lvl)}.`);
        this.unlock('enchant');
        break;
      }
      case 'waypoint': case 'punkt': {
        const action = (args.shift() || 'list').toLowerCase();
        if (['add', 'dodaj'].includes(action)) {
          const point = this.addWaypoint(args.join(' ') || `Punkt ${this.waypoints.length + 1}`);
          this.message(point ? `Dodano punkt „${point.name}” (${point.x}, ${point.y}, ${point.z}).` : 'Nie można dodać punktu — limit to 12.');
        } else if (['list', 'lista'].includes(action)) {
          this.message(this.waypoints.length ? this.waypoints.map((w, i) => `${i + 1}:${w.name}${w.id === this.activeWaypointId ? '*' : ''}`).join(', ') : 'Nie masz jeszcze punktów. Użyj /waypoint add <nazwa>.');
        } else if (['select', 'wybierz'].includes(action)) {
          const index = parseInt(args[0] || '', 10) - 1;
          const point = this.waypoints[index];
          if (point) { this.activateWaypoint(point.id); this.message(`Śledzisz punkt „${point.name}”.`); }
          else this.message('Podaj numer z /waypoint list.');
        } else if (['remove', 'usun', 'usuń'].includes(action)) {
          const index = parseInt(args[0] || '', 10) - 1;
          const point = this.waypoints[index];
          if (point) { this.removeWaypoint(point.id); this.message(`Usunięto punkt „${point.name}”.`); }
          else this.message('Podaj numer z /waypoint list.');
        } else this.message('Użycie: /waypoint <add|list|select|remove> [nazwa/numer]');
        break;
      }
      case 'gamemode': case 'gm': {
        const m = (args[0] || '').toLowerCase();
        if (['creative', 'c', '1', 'kreatywny'].includes(m)) this.setMode('creative');
        else if (['survival', 's', '0', 'przetrwanie'].includes(m)) this.setMode('survival');
        else this.message('Użycie: /gamemode <survival|creative>');
        break;
      }
      case 'time': {
        const v = (args[1] || args[0] || '').toLowerCase();
        const map: Record<string, number> = { day: 0.05, dzien: 0.05, noon: 0.25, night: 0.55, noc: 0.55, midnight: 0.75 };
        const parsed = parseFloat(v);
        if (v in map) this.time = map[v];
        else if (Number.isFinite(parsed)) this.time = (((parsed / 24000) % 1) + 1) % 1;
        else { this.message('Użycie: /time set <day|night|noon|midnight>'); break; }
        this.message('Ustawiono czas.');
        break;
      }
      case 'tp': {
        const [x, y, z] = args.map(Number);
        if ([x, y, z].some((n) => !Number.isFinite(n)) || Math.abs(x) > 30_000_000 || Math.abs(z) > 30_000_000 || y < -64 || y > 512) {
          this.message('Użycie: /tp x y z (x,z w [-30000000, 30000000], y w [-64, 512])');
          break;
        }
        this.body.pos.set(x, y, z);
        this.body.vel.set(0, 0, 0);
        this.fallStart = y;
        this.message(`Teleportowano do ${x} ${y} ${z}`);
        break;
      }
      case 'tpa': case 'teleport': {
        // 2.19: prośba o teleportację do innego gracza (bezpieczna – wymaga zgody).
        this.requestTeleport(args.join(' '));
        break;
      }
      case 'tpaccept': case 'tpayes': case 'tpaaccept': {
        if (!this.acceptTeleport()) this.message('Nie masz teraz żadnej prośby o teleportację.');
        break;
      }
      case 'tpdeny': case 'tpano': case 'tpadeny': {
        if (!this.denyTeleport()) this.message('Nie masz teraz żadnej prośby o teleportację.');
        break;
      }
      case 'handel': case 'trade': case 'wymiana': {
        this.handlePlayerTradeCommand(args);
        break;
      }
      case 'give': {
        const id = resolveId(args[0] || '');
        if (id == null) { this.message('Nie znam takiego przedmiotu. Np. /give kilof, /give wegiel 16, /give 5'); break; }
        const fallback = ITEMS[id]?.kind === 'tool' || ITEMS[id]?.kind === 'bucket' || ITEMS[id]?.stack === 1 ? 1 : 64;
        const n = args[1] ? parseInt(args[1], 10) : fallback;
        const count = Number.isNaN(n) ? fallback : Math.max(1, Math.min(fallback === 1 ? 1 : 256, n));
        if (this.inventory.add(id, count)) {
          this.message(`Otrzymano ${count}x ${displayName(id)}`);
        } else {
          this.spawnDrop(id, count, this.body.pos.x, this.body.pos.y + 1, this.body.pos.z);
          this.message(`Brak miejsca – ${count}x ${displayName(id)} upadło obok.`);
        }
        this.notePickup(id);
        break;
      }
      case 'weather': case 'pogoda': {
        const v = (args[0] || '').toLowerCase();
        if (['clear', 'sun', 'slonce', 'słońce', 'jasno'].includes(v)) this.setWeather('clear');
        else if (['rain', 'deszcz'].includes(v)) this.setWeather('rain');
        else if (['thunder', 'burza', 'storm'].includes(v)) this.setWeather('thunder');
        else this.message('Użycie: /weather <clear|rain|thunder>');
        break;
      }
      case 'msg': case 'w': case 'tell': {
        if (!this.net?.whisper) { this.message('Szepty /msg są dostępne w trybie wieloosobowym.'); break; }
        const targetNick = args[0] ?? '';
        const textBody = args.slice(1).join(' ').trim();
        if (!targetNick || !textBody) { this.message('Użycie: /msg <nick> <wiadomość>'); break; }
        const target = this.netPlayers.find((p) => !p.self && p.name.toLowerCase() === targetNick.toLowerCase());
        if (!target) { this.message(`Nie znaleziono gracza online: ${targetNick}.`); break; }
        this.net.whisper(target.id, textBody);
        this.message(`[Ty → ${target.name}] ${textBody}`);
        break;
      }
      case 'xp': {
        const n = parseInt(args[0] || '', 10);
        if (Number.isNaN(n) || n <= 0) { this.message('Użycie: /xp <ilość>  (np. /xp 50)'); break; }
        this.gainXp(Math.min(5000, n));
        this.message(`Dodano ${Math.min(5000, n)} doświadczenia. Poziom: ${this.xp.info().level}.`);
        break;
      }
      case 'heal':
        this.health = 20;
        this.hunger = 20;
        this.saturation = 5; this.exhaustion = 0; this.foodRegenAcc = 0; this.starveAcc = 0;
        this.air = this.maxAir;
        this.message('Uleczono.');
        break;
      case 'blocks':
        this.message(BLOCKS.filter((b) => b && b.id > 0).map((b) => `${b.id}:${b.name}`).join(', '));
        break;
      case 'summon': case 'przyzwij': {
        if (this.net?.city) { this.message('Miasto jest przeznaczone do budowania, bez przyzywania mobów.'); return; }
        const raw = (args[0] || 'pig').toLowerCase();
        const map: Record<string, MobType> = {
          pig: 'pig', swinia: 'pig', świnia: 'pig', sheep: 'sheep', owca: 'sheep', zombie: 'zombie',
          cow: 'cow', krowa: 'cow', chicken: 'chicken', kurczak: 'chicken', creeper: 'creeper',
          spider: 'spider', pająk: 'spider', pajak: 'spider', skeleton: 'skeleton', szkielet: 'skeleton', bogged: 'bogged', bagniak: 'bogged',
          wolf: 'wolf', wilk: 'wolf', pies: 'wolf',
          villager: 'villager', mieszkaniec: 'villager', wieśniak: 'villager', wiesniak: 'villager',
          golem: 'golem', zelazny_golem: 'golem', 'żelazny_golem': 'golem',
          enderman: 'enderman', endermen: 'enderman', enderman_pl: 'enderman',
          wandering_trader: 'wandering_trader', kupiec: 'wandering_trader', wędrujący: 'wandering_trader', wandering: 'wandering_trader',
          slime: 'slime', szlam: 'slime',
          ghast: 'ghast',
          horse: 'horse', kon: 'horse', koń: 'horse',
          cat: 'cat', kot: 'cat',
          squid: 'squid', kalamarnica: 'squid', kałamarnica: 'squid',
          glow_squid: 'glow_squid', swiecaca_kalamarnica: 'glow_squid', świecąca_kalamarnica: 'glow_squid',
          axolotl: 'axolotl', ambystoma: 'axolotl',
          goat: 'goat', koza: 'goat',
          warden: 'warden',
          camel: 'camel', wielblad: 'camel',
          dolphin: 'dolphin', delfin: 'dolphin',
          pillager: 'pillager', najeźdzca: 'pillager', najezdzca: 'pillager',
          ravager: 'ravager',
          blaze: 'blaze', plomyk: 'blaze', 'płomyk': 'blaze',
          wither_skeleton: 'wither_skeleton', wither: 'wither_skeleton', mroczny_szkielet: 'wither_skeleton',
          piglin: 'piglin', hoglin: 'hoglin', zombified_piglin: 'zombified_piglin', zombifikowany: 'zombified_piglin', piglin_zombifikowany: 'zombified_piglin',
        };
        const t = map[raw];
        if (!t) {
          this.message('Moby: pig, sheep, cow, chicken, wolf, horse, camel, cat, goat, squid, glow_squid, axolotl, dolphin, pillager, ravager, zombie, creeper, spider, skeleton, bogged, villager, wandering_trader, piglin, hoglin, zombified_piglin, golem, enderman, slime, ghast, blaze, wither_skeleton, warden');
          break;
        }
        const d = this.lookDir();
        // Zawód mieszkańca można wybrać: /summon villager kowal
        let profession = Math.random();
        if (t === 'villager' && args[1]) {
          const want = args[1].toLowerCase();
          const idx = PROFESSIONS.findIndex((pr) => pr.id === want || pr.name.toLowerCase() === want);
          if (idx < 0) {
            this.message(`Zawody: ${PROFESSIONS.map((pr) => `${pr.id} (${pr.name})`).join(', ')}`);
            break;
          }
          profession = (idx + 0.5) / PROFESSIONS.length;
        }
        const mob = this.spawnMob(t, this.body.pos.x + d.x * 3, this.body.pos.y + 1, this.body.pos.z + d.z * 3, profession);
        if (!mob) { this.message('Brak miejsca na tego moba. Wybierz wolną przestrzeń.'); break; }
        if (t === 'golem') this.unlock('golem');
        this.message('Przyzwano: ' + (t === 'villager' ? `mieszkańca (${villagerTitle(mob.trade ?? createVillagerState(professionFor(profession), this.nowSeconds()))})` : t));
        break;
      }
      case 'locate': case 'znajdz': {
        const kind = structureKindFromName(args[0] ?? '');
        if (!kind) { this.message('Użycie: /locate <kopalnia|krater|portal|świątynia|ruiny|chatka|miasto|morskie_ruiny>'); break; }
        if (this.isInNether || this.world.flat) { this.message('Te struktury występują w naturalnym nadświecie, nie w Netherze ani na superflat.'); break; }
        const near = nearestStructure(this.body.pos.x, this.body.pos.z, this.world.villageContext(), kind);
        if (!near) { this.message('Nie znaleziono takiej struktury w promieniu 768 bloków. Spróbuj dalej od tego miejsca.'); break; }
        this.message(`${STRUCTURE_LABELS[kind]}: ${near.site.x} ${near.site.y} ${near.site.z} · ${Math.round(near.dist)} bloków. Uważaj na spadki terenu i lawę; ruiny portalu nie są aktywne.`);
        break;
      }
      case 'village': case 'wioska': {
        const near = this.world.nearestVillage(this.body.pos.x, this.body.pos.z, 4);
        if (!near) { this.message('Nie znalazłem wioski w pobliżu – spróbuj w innym miejscu albo w nowym świecie.'); break; }
        const v = near.village;
        this.body.pos.set(v.x + 4.5, v.y + 1.4, v.z + 4.5);
        this.body.vel.set(0, 0, 0);
        this.fallStart = this.body.pos.y;
        this.message(`Wioska ${Math.round(v.x)} ${Math.round(v.z)} – ${Math.round(near.dist)} bloków stąd, ${v.buildings.length} budynków.`);
        break;
      }
      case 'kill':
        this.damage(1000, true, false, 'normal', { kind: 'kill' });
        break;
      case 'end': case 'kres':
        if (this.isInEnd) this.exitEnd();
        else this.enterEnd();
        break;
      case 'stronghold': case 'twierdza': {
        if (this.isInNether || this.isInEnd) this.switchDimension(this.homeWorld);
        const loc = strongholdLocation(this.homeWorld.seed);
        this.ensureStronghold();
        this.body.pos.set(loc.x + 0.5, loc.y + 1.5, loc.z + 3.2);
        this.body.vel.set(0, 0, 0);
        this.fallStart = this.body.pos.y;
        this.message(`Przeniesiono do Twierdzy (${loc.x}, ${loc.y}, ${loc.z}). Włóż Oczy Kresu w ramy Portalu Kresu!`);
        break;
      }
      case 'seed':
        this.message('Ziarno świata: ' + this.world.seed);
        break;
      case 'spawn':
        // W Netherze komenda najpierw odsyła gracza do nadświatu.
        if (this.isInNether) this.switchDimension(this.homeWorld);
        this.body.pos.copy(this.spawnPoint);
        this.body.vel.set(0, 0, 0);
        this.fallStart = this.body.pos.y;
        break;
      case 'clear':
        this.inventory.slots.fill(null);
        this.inventory.offhand = null;
        this.inventory.cursor = null;
        this.armor.fill(null);
        this.message('Wyczyszczono ekwipunek.');
        break;
      default: {
        // 2.9: zamiast samego „nie znam” – najbliższe komendy do tapnięcia.
        const near = searchCommands(cmd, 3).map((c) => `/${c.name}`);
        this.message(
          near.length
            ? `Nie znam komendy /${cmd}. Może: ${near.join(', ')}? Pełna lista: /help`
            : `Nie znam komendy /${cmd}. Wpisz /help`
        );
        break;
      }
    }
    this.emitHud();
  }

  currentDimension(): Waypoint['dimension'] {
    return this.isInNether ? 'nether' : 'overworld';
  }

  addWaypoint(name: string, kind: Waypoint['kind'] = 'custom', at: { x: number; y: number; z: number } = this.body.pos): Waypoint | null {
    // Some embedders/tests create a lightweight Game-shaped object without
    // running the constructor; keep this helper defensive as the rest of API.
    if (!Array.isArray(this.waypoints)) this.waypoints = [];
    const clean = name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 32);
    if (!clean) return null;
    if (kind === 'death') {
      this.waypoints = this.waypoints.filter((w) => w.kind !== 'death');
      if (this.waypoints.length >= 12) this.waypoints.shift();
    }
    if (this.waypoints.length >= 12) return null;
    const waypoint: Waypoint = {
      id: `p${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      x: Math.floor(at.x), y: Math.floor(at.y), z: Math.floor(at.z),
      dimension: this.currentDimension(), kind,
    };
    this.waypoints.push(waypoint);
    this.activeWaypointId = waypoint.id;
    if (kind === 'custom' && this.unlocked instanceof Set) this.unlock('cartographer');
    this.emitHud();
    return waypoint;
  }

  activateWaypoint(id: string | null) {
    this.activeWaypointId = id && this.waypoints.some((w) => w.id === id) ? id : null;
    this.emitHud();
  }

  removeWaypoint(id: string) {
    this.waypoints = this.waypoints.filter((w) => w.id !== id);
    if (this.activeWaypointId === id) this.activeWaypointId = null;
    this.emitHud();
  }

  /** Toggle creative flight (used by F, double-space and the touch controls). */
  toggleFly() {
    if (this.mode !== 'creative') return;
    this.flying = !this.flying;
    this.body.vel.y = 0;
    this.emitHud();
  }

  setMode(m: GameMode) {
    if (this.net?.city && m !== 'creative') { this.message('Miasto budowniczych ma stały tryb Creative.'); return; }
    this.mode = m;
    this.breakProgress = 0; this.breakKey = ''; this.breakTickRemainder = 0;
    if (m === 'survival') this.flying = false;
    this.health = 20;
    this.message(m === 'creative' ? 'Tryb gry: Kreatywny' : 'Tryb gry: Przetrwanie');
    this.emitHud();
  }

  // ---------- Save ----------
  save() {
    // 2.10: sesje multiplayer nie zapisują się do slotów – świat należy do
    // gospodarza, a każda rozgrywka miałaby inny identyfikator.
    if (this.net) { this.saveProfileNow(); return; }
    try {
      // homeWorld zawsze istnieje w pełnej grze; defensywny fallback
      // przydaje się też testom, które budują obiekt przez Game.prototype.
      const home = this.homeWorld ?? this.world;
      const data: SaveData = {
        id: this.worldId,
        name: this.worldName,
        worldType: this.worldType,
        seed: home.seed,
        mode: this.mode,
        mods: home.serializeMods(),
        // 1.8: Nether zapisywany jest osobno – stare zapisy bez netherMods
        // po prostu dostają pusty (nowy) wymiar.
        netherMods: this.netherWorld ? this.netherWorld.serializeMods() : {},
        isInNether: !!this.isInNether,
        portalExit: this.portalExit ?? undefined,
        signs: this.customSigns?.serialize() ?? [],
        pos: [this.body.pos.x, this.body.pos.y, this.body.pos.z],
        yaw: this.yaw,
        pitch: this.pitch,
        offhand: this.inventory.offhand ? structuredClone(this.inventory.offhand) : null,
        inv: this.inventory.slots.map((s) => (s ? { ...s, ench: s.ench ? { ...s.ench } : undefined } : null)),
        time: this.time,
        health: this.health,
        hunger: this.hunger,
        saturation: this.saturation, exhaustion: this.exhaustion,
        status: this.statusSnapshot(),
        day: this.day,
        spawn: [this.spawnPoint.x, this.spawnPoint.y, this.spawnPoint.z],
        furnaces: [...this.furnaces.values()],
        chests: [...this.chests.values()],
        anvils: this.anvils ? [...this.anvils.values()] : [],
        brewings: this.brewings ? [...this.brewings.values()] : [],
        potionsDrunk: this.potionsDrunk ? [...this.potionsDrunk] : [],
        unlocked: [...(this.unlocked ?? [])],
        weather: this.weather,
        xp: this.xp.total,
        trades: this.trades,
        waypoints: (this.waypoints ?? []).map((w) => ({ ...w })),
        activeWaypointId: this.activeWaypointId ?? null,
        armor: this.armor.map((s) => (s ? { ...s, ench: s.ench ? { ...s.ench } : undefined } : null)),
        fishCaught: this.fishCaught,
        updated: Date.now(),
      };
      // 4.52.12: zapis może przepisać identyfikator na schemat konta (świat
      // gościnny sprzed logowania) – silnik przyjmuje nowe id, żeby kolejne
      // zapisy nie tworzyły kopii i nie wracały do odrzucanego identyfikatora.
      this.worldId = upsertSave({ ...data, id: this.worldId });
    } catch (e) {
      console.warn('Save failed', e);
    }
  }

  // ---------- Chunks ----------
  buildChunk(cx: number, cz: number) {
    let geos: THREE.BufferGeometry[] = [];
    try {
      const c = this.world.getChunk(cx, cz);
      geos = this.world.buildMesh(c);
      return this.publishChunk(c, geos);
    }
    catch (error) {
      for (const g of geos) g.dispose();
      // Preserve the last valid floor instead of leaving an invisible chunk.
      this.world.dirty.add(World.key(cx, cz));
      (this.meshRetry ??= new Map()).set(World.key(cx,cz),performance.now()+250);
      console.warn(`Chunk ${cx},${cz} mesh rebuild failed; keeping previous geometry`, error);
      return false;
    }
  }

  /** Both paths publish only a complete mesh; live data and the old floor stay intact. */
  private publishChunk(c: Chunk, geos: THREE.BufferGeometry[]) {
    const { cx, cz } = c;
    const previous = c.meshes;
    const next: THREE.Mesh[] = [];
    // 2.32: nowy chunk od razu dostaje widoczność zgodną z zasięgiem
    // rysowania – inaczej po zwolnieniu jakości „wskakiwałyby” siatki
    // spoza horyzontu, dopóki gracz nie zmieni chunka.
    const pcx = Math.floor(this.body.pos.x / CS), pcz = Math.floor(this.body.pos.z / CS);
    const vis = Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) <= Math.min(this.drawDistance, this.renderDistance);
    try {
      geos.forEach((g, i) => {
        if (!g.getAttribute('position')) { g.dispose(); return; }
        const m = new THREE.Mesh(g, this.materials[i]);
        m.matrixAutoUpdate = false;
        m.renderOrder = i;
        m.visible = vis;
        next.push(m);
      });
      this.scene.add(...next);
    } catch (error) {
      for (const m of next) this.scene.remove(m);
      throw error;
    }
    c.meshes = next;
    for (const m of previous) { this.scene.remove(m); m.geometry.dispose(); }
    c.built = true;
    this.meshRetry?.delete(World.key(cx,cz));
    return true;
  }

  private requestChunk(cx: number, cz: number): boolean {
    if (!this.meshWorker?.available) return this.buildChunk(cx, cz);
    const queued = this.meshWorker.submit(this.world, cx, cz, (chunk, geometries) => {
      this.publishChunk(chunk, geometries);
    });
    // Unsupported/CSP/errors and repeated stale edits get a synchronous repair.
    if (!queued && !this.meshWorker.busy) return this.buildChunk(cx, cz);
    return false; // Scheduled is not built. Progress advances after a valid reply.
  }

  private updateChunks(dt = 1 / 60) {
    const pcx = Math.floor(this.body.pos.x / CS), pcz = Math.floor(this.body.pos.z / CS);
    const adaptive = (this.fps > 0 && this.fps < 28 ? 0.65 : 1) * this.governor.profile.chunkScale;
    this.refreshChunkOrder(dt);
    const loading = this.loadingProgress < .999;
    const limits = chunkWorkLimits(this.gfx.chunkBudgetMs, this.gfx.chunksPerFrame, this.fpsCap, adaptive, loading);
    const work = new ChunkWorkBudget(limits.maxMs, limits.limit);
    // Snapshot avoids retrying a failed/reinserted Set entry repeatedly in one frame.
    // Nearby edits (especially the player's floor) win over remote dirty meshes.
    const dirty: Chunk[] = [];
    const buildLimit = this.drawDistance + 1;
    const retryReady = (key: string) => (this.meshRetry?.get(key) ?? 0) <= work.start;
    // Teleport/fast flight must not wait behind a remote worker for the floor.
    // Initial 3x3 spawn meshes still use buildChunk before this worker exists.
    const floorKey = World.key(pcx, pcz);
    if (this.meshWorker && !this.world.chunks.get(floorKey)?.built && retryReady(floorKey)) {
      this.meshWorker.cancel();
      if (work.take()) {
        this.world.dirty.delete(floorKey);
        this.buildChunk(pcx, pcz);
      }
    }
    for (const key of this.world.dirty) {
      const c = this.world.chunks.get(key);
      if (!c || !c.built) { this.world.dirty.delete(key); continue; }
      if (Math.max(Math.abs(c.cx-pcx),Math.abs(c.cz-pcz)) <= buildLimit && retryReady(key)) dirty.push(c);
    }
    dirty.sort((a,b) => (a.cx-pcx)**2+(a.cz-pcz)**2 - ((b.cx-pcx)**2+(b.cz-pcz)**2));
    for (const c of dirty) {
      if (this.meshWorker?.busy || !work.take()) break;
      this.world.dirty.delete(World.key(c.cx,c.cz));
      this.requestChunk(c.cx,c.cz);
    }
    let total = 0, done = 0;
    const order = this.chunkOrder.length ? this.chunkOrder : this.offsets;
    // 2.32: nie budujemy siatek chunków, których automat jakości i tak nie
    // rysuje. Na „ziemniaku” to 169 → 81 chunków, czyli o połowę mniej
    // generowania i meshingu przy każdym kroku gracza. Po powrocie do
    // wyższej jakości brakujące siatki powstaną same.
    for (const [dx, dz] of order) {
      total++;
      const c = this.world.chunks.get(World.key(pcx + dx, pcz + dz));
      if (c && c.built) { done++; continue; }
      if (Math.max(Math.abs(dx), Math.abs(dz)) > buildLimit) { done++; continue; }
      // 2.0: budżet zależny od jakości (na słabych telefonach mniejszy).
      if (!this.meshWorker?.busy && retryReady(World.key(pcx+dx,pcz+dz)) && work.take() && this.requestChunk(pcx + dx, pcz + dz)) done++;
    }
    this.loadingProgress = done / Math.max(1, total);
    this.chunkWork = { attempts: work.attempts, ms: work.elapsedMs, budgetMs: limits.maxMs };
    this.unloadTimer -= dt;
    if (this.unloadTimer <= 0) {
      this.unloadTimer = 2;
      const lim = this.renderDistance + this.gfx.unloadMargin;
      for (const [k, c] of this.world.chunks) {
        if (Math.abs(c.cx - pcx) > lim || Math.abs(c.cz - pcz) > lim) {
          for (const m of c.meshes) { this.scene.remove(m); m.geometry.dispose(); }
          // 2.8: releaseChunk czyści też jednowpisowy cache świata.
          this.world.releaseChunk(c.cx, c.cz);
          this.meshRetry?.delete(k);
          this.world.dirty.delete(k);
        }
      }
    }
  }

  // ---------- Helpers ----------
  lookDir() {
    return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  eyePos() {
    return new THREE.Vector3(this.body.pos.x, this.body.pos.y + this.eyeHeight, this.body.pos.z);
  }

  selectedStack(): Stack | null {
    return this.usingOffhand ? this.inventory.offhand : this.inventory.slots[this.selected];
  }

  /** Biome under the player, cached per chunk so noise runs once per chunk, not per frame. */
  private biomeAt(): Biome {
    const cx = Math.floor(this.body.pos.x / CS), cz = Math.floor(this.body.pos.z / CS);
    const key = World.key(cx, cz);
    let b = this.biomeCache.get(key);
    if (b === undefined) {
      b = this.world.surface(this.body.pos.x, this.body.pos.z).biome;
      if (this.biomeCache.size > 64) this.biomeCache.clear();
      this.biomeCache.set(key, b);
    }
    return b;
  }

  daylight(): number {
    const s = Math.sin(this.time * Math.PI * 2);
    return Math.max(0.16, Math.min(1, 0.55 + s * 1.6));
  }

  /** 2.8: wspólna pula cząstek – jeden InstancedMesh na kolor. */
  private particlePool(key: string, make: () => THREE.MeshBasicMaterial, cap: number): ParticlePool | null {
    let pool = this.particlePools.get(key);
    if (pool) return pool;
    if (this.particlePools.size >= 40) return null;
    const mat = make();
    const mesh = new THREE.InstancedMesh(this.particleGeo, mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    this.scene.add(mesh);
    pool = { mesh, mat, list: [], cap };
    this.particlePools.set(key, pool);
    return pool;
  }

  spawnParticles(x: number, y: number, z: number, id: number, n = 12, spread = 0.5) {
    // 2.0: budżet cząsteczek zależy od jakości (na „Niskich” leci ~35%).
    const scale = this.gfx.particleScale;
    if (scale <= 0.01) return;
    n = Math.max(1, Math.round(n * scale));
    const cap = Math.floor(420 * Math.max(0.35, scale));
    const pool = this.particlePool('b' + id, () => {
      const c = AVG_COLOR[id] || [128, 128, 128];
      return new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace) });
    }, cap);
    if (!pool) return;
    for (let i = 0; i < n; i++) {
      if (pool.list.length >= pool.cap) break;
      pool.list.push({
        p: new THREE.Vector3(x + (Math.random() - 0.5) * spread * 2, y + (Math.random() - 0.5) * spread * 2, z + (Math.random() - 0.5) * spread * 2),
        v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4 + 1, (Math.random() - 0.5) * 4),
        size: 0.06 + Math.random() * 0.08,
        life: 0,
        max: 0.5 + Math.random() * 0.5,
        gravity: 16,
        grow: 0,
      });
    }
  }

  spawnSmoke(x: number, y: number, z: number, n: number, spread: number) {
    const scale = this.gfx.particleScale;
    if (scale <= 0.01) return;
    n = Math.max(1, Math.round(n * scale));
    const cap = Math.floor(240 * Math.max(0.35, scale));
    const pool = this.particlePool('smoke', () => new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.8 }), cap);
    if (!pool) return;
    for (let i = 0; i < n; i++) {
      if (pool.list.length >= pool.cap) break;
      pool.list.push({
        p: new THREE.Vector3(x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread, z + (Math.random() - 0.5) * spread),
        v: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3),
        size: 0.3 + Math.random() * 0.4,
        life: 0,
        max: 0.8 + Math.random() * 0.8,
        gravity: -1,
        grow: 1.2,
      });
    }
  }

  /** Usuwa wszystkie cząstki (zmiana wymiaru, wyłączanie gry). */
  private clearParticles() {
    this.blobShadows?.clear();
    // 2.8: obiekty odtwarzane w testach (Object.create) mogą nie mieć pul.
    if (!this.particlePools) return;
    for (const pool of this.particlePools.values()) {
      pool.list.length = 0;
      pool.mesh.count = 0;
      pool.mesh.visible = false;
    }
  }

  /** 2.8: aktualizacja i rysowanie cząstek – jedno przejście po pulach. */
  private updateParticles(dt: number) {
    if (!this.particlePools?.size) return;
    const dummy = this.particleDummy;
    for (const pool of this.particlePools.values()) {
      const list = pool.list;
      if (!list.length) {
        if (pool.mesh.count !== 0) { pool.mesh.count = 0; pool.mesh.visible = false; }
        continue;
      }
      const world = this.world;
      let w = 0;
      for (let i = 0; i < list.length; i++) {
        const pt = list[i];
        pt.life += dt;
        if (pt.life >= pt.max) continue;
        pt.v.y -= pt.gravity * dt;
        pt.p.x += pt.v.x * dt;
        pt.p.y += pt.v.y * dt;
        pt.p.z += pt.v.z * dt;
        if (pt.grow) pt.size *= 1 + dt * pt.grow;
        if (pt.gravity > 0) {
          const bx = Math.floor(pt.p.x), by = Math.floor(pt.p.y), bz = Math.floor(pt.p.z);
          if (world.isSolid(bx, by, bz)) {
            pt.p.y = by + 1.02;
            pt.v.set(pt.v.x * 0.5, 0, pt.v.z * 0.5);
          }
        }
        list[w++] = pt;
        dummy.position.copy(pt.p);
        dummy.rotation.set(pt.life * 2.4, pt.life * 1.7, 0);
        dummy.scale.setScalar(pt.size);
        dummy.updateMatrix();
        pool.mesh.setMatrixAt(w - 1, dummy.matrix);
      }
      list.length = w;
      pool.mesh.count = w;
      pool.mesh.visible = w > 0;
      if (w > 0) pool.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ---------- Hand ----------
  updateHand() {
    const main = this.inventory.slots[this.selected];
    for (const off of [false, true]) {
      const stack = off ? this.inventory.offhand : main;
      const id = stack?.id ?? -1;
      if (id === (off ? this.offHandId : this.handId)) continue;
      const group = off ? this.offHand : this.hand;
      const previous = off ? this.offHandMesh : this.handMesh;
      if (previous) {
        group.remove(previous);
        previous.geometry.dispose();
        if (previous.material !== this.handMat && !Array.isArray(previous.material)) previous.material.dispose();
      }
      if (off) { this.offHandId = id; this.offHandMesh = null; }
      else { this.handId = id; this.handMesh = null; }
      if (off && id < 0) continue;
      const side = off ? -1 : 1;
      let mesh: THREE.Mesh;
      if (isItem(id)) {
        mesh = new THREE.Mesh(spriteItemGeometry(id,this.icons?.[id]),
          new THREE.MeshBasicMaterial({ map: this.itemTexture(id), transparent: true, depthTest: true, depthWrite: true, alphaTest: 0.12, side: THREE.DoubleSide }));
        mesh.scale.setScalar(.3);
        mesh.position.set(side * 0.42, -0.3, -0.62);
        mesh.rotation.set(0.15, side * -0.55, side * 0.2);
      } else if (id < 0) {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.58), new THREE.MeshBasicMaterial({ color: 0xc89a78, depthTest: true, depthWrite: true }));
        mesh.position.set(0.46, -0.36, -0.55);
        mesh.rotation.set(0.2, 0.15, 0);
      } else {
        mesh = new THREE.Mesh(blockGeometry(id), isBed(id)?createBedItemMaterial():this.handMat);
        const cross = RENDER[id] === 1;
        mesh.scale.setScalar(cross ? 0.3 : 0.2);
        mesh.position.set(side * 0.42, -0.32, -0.62);
        mesh.rotation.set(0.1, side * (cross ? -0.3 : Math.PI / 4 + 0.12), 0);
      }
      if (hasReferenceItemDisplay(id)) {
        mesh.scale.setScalar(1);
        applyReferenceItemDisplay(mesh, id, 'firstperson', off);
      }
      mesh.renderOrder = 1000;
      if (off) this.offHandMesh = mesh;
      else this.handMesh = mesh;
      group.add(mesh);
    }
  }
  // ---------- Interaction ----------
  private findMobTarget(maxDist: number) {
    const o = this.eyePos();
    // 2.5: na dotyku mobów szukamy wzdłuż kierunku PALCA (touchAim), nie
    // środka ekranu – wcześniej tapnięcie w moba obok celownika atakowało
    // w próżnię albo trafiało w coś zupełnie innego.
    const d = this.aimDir ?? this.lookDir();
    let best: Mob | null = null;
    let bd = maxDist;
    for (const m of this.mobs) {
      if (m.dead||m.isTnt) continue;
      const t = m.rayHit(o, d, maxDist);
      if (t !== null && t < bd && this.clearShot(o.x, o.y, o.z, d.x, d.y, d.z, t)) { bd = t; best = m; }
    }
    return { mob: best, dist: bd };
  }

  private findPlayerTarget(reach: number) {
    if (!this.net?.sendCombat || this.ui === 'dead') return null;
    const eye = this.eyePos(), dir = this.aimDir ?? this.lookDir();
    let best: { id: string; dist: number } | null = null;
    for (const [id, p] of this.combatPlayers) {
      if (id === this.net.id || p.d !== (this.isInNether ? 'n' : 'o') || p.mode === 'creative' || p.alive === false || performance.now() - p.seen > 2500) continue;
      const avatar = this.remotes?.get(id);
      const pos = avatar?.group.visible ? avatar.group.position.toArray() : [p.x, p.y, p.z];
      const t = playerRay(eye.toArray(), dir.toArray(), pos, reach);
      if (t !== null && (!best || t < best.dist) && this.clearShot(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, t)) best = { id, dist: t };
    }
    return best;
  }
  private combatPosition(): NetPos {
    return { d: this.isInNether ? 'n' : 'o', x: this.body.pos.x, y: this.body.pos.y, z: this.body.pos.z,
      yaw: this.yaw, pitch: this.pitch, held: this.inventory.slots[this.selected]?.id ?? 0, offhand: this.inventory.offhand?.id ?? 0,
      armor: this.armor.map(s => s?.id ?? 0),
      name: this.netName, hue: this.netHue, mode: this.mode, alive: this.ui !== 'dead' && this.health > 0 };
  }
  private combatEvent(kind: 'melee' | 'arrow', origin: THREE.Vector3, direction: THREE.Vector3): CombatEvent {
    const stack = this.selectedStack();
    // 4.52.14: stempel czasem serwera (z offsetu z poll) – własny zegar gracza
    // nie może już unieważniać trafień („Nieaktualne trafienie.” przy >2,5 s).
    return { uid: `${this.net!.id}:${crypto.randomUUID()}`, d: this.isInNether ? 'n' : 'o', kind, at: this.net?.serverTime?.() ?? Date.now(),
      origin: origin.toArray(), direction: direction.toArray(), weapon: stack?.id ?? 0,
      sharpness: Math.min(5, enchLevel(stack, 'sharpness')), knockback: Math.min(2, enchLevel(stack, 'knockback')),
      strength: this.hasEffect('strength'), sprint: this.sprinting };
  }
  private attackPlayer(id: string) {
    if (!this.net?.sendCombat || this.attackCooldown > 0 || this.ui === 'dead') return;
    const hit = this.combatEvent('melee', this.eyePos(), this.aimDir ?? this.lookDir());
    this.attackCooldown = attackCooldown(hit.weapon);
    this.net.sendPos(this.combatPosition());
    this.net.sendCombat(hit, id);
    this.wearTool(); this.swingT = 0;
    this.addExhaustion(0.1);
    Sfx.playHurt();
  }
  private receiveCombat(from: string, hit: CombatEvent, to?: string) {
    const net = this.net;
    // 4.52.14: świeżość trafienia oceniana w tym samym zegarze co stempel
    // nadawcy (czas serwera), nie w zegarze odbiorcy.
    if (!net || from === net.id || (to && to !== '*' && to !== net.id) || !validCombat(hit, net.serverTime?.() ?? Date.now()) ||
        hit.d !== (this.isInNether ? 'n' : 'o') || this.ui === 'dead' || this.mode === 'creative' || performance.now() < this.pvpProtectedUntil) return;
    const p = this.combatPlayers.get(from);
    if (!p || p.d !== hit.d || p.alive === false || performance.now() - p.seen > 2500 ||
        Math.hypot(hit.origin[0] - p.x, hit.origin[1] - p.y - 1.62, hit.origin[2] - p.z) > 1.75) return;
    for (const [key, at] of this.combatSeen) if (performance.now() - at > 5000) this.combatSeen.delete(key);
    if (this.combatSeen.has(hit.uid)) return;
    const cooldownKey = `${from}:${hit.kind}`;
    const cooldown = hit.kind === 'arrow' ? 150 : attackCooldown(hit.weapon) * 800;
    if (performance.now() - (this.combatCooldowns.get(cooldownKey) ?? -Infinity) < cooldown) return;
    const o = new THREE.Vector3(...hit.origin), dir = new THREE.Vector3(...hit.direction);
    if (hit.kind === 'melee') {
      // Rendering intentionally lags network poses by 120–320 ms. Accept a
      // recent local body position too, but never an old teleport location.
      // 4.52.14: świeżość historii oceniamy czasem LOKALNYM odbiorcy (retention
      // poniżej też jest lokalna) – porównywanie z `at` nadawcy (dwa zegary)
      // odrzucało poprawne trafienia przy już 500 ms różnicy zegarów graczy.
      const positions = [this.body.pos.toArray(), ...(this.playerHistory ?? []).filter(sample =>
        Date.now() - sample.at <= 500 && this.body.pos.distanceTo(new THREE.Vector3(...sample.pos)) < 3).map(sample => sample.pos)];
      const visible = positions.some(pos => {
        const dist = playerRay(hit.origin, hit.direction, pos, 4.25, this.body.h);
        return dist !== null && this.clearShot(o.x, o.y, o.z, dir.x, dir.y, dir.z, dist);
      });
      if (!visible) return;
    } else if (hit.weapon !== I.BOW) return;
    this.combatSeen.set(hit.uid, performance.now());
    this.combatCooldowns.set(cooldownKey, performance.now());
    if (hit.kind === 'arrow') { this.spawnArrow(o, dir, hit.speed!, null, hit.power!, from); return; }
    const shielded = this.holdingShield();
    let amount = attackDamage(hit.weapon, hit.sprint, sharpnessDamage(hit.sharpness)) + (hit.strength ? STRENGTH_DAMAGE : 0);
    // 4.52.10: Smash attack buzdygana działa tylko przy lokalnym trafieniu
    // (attackMob) – wiadomość sieciowa nie niesie dystansu upadku.
    if (shielded) { amount = Math.ceil(amount / 2); this.wearShield(8); Sfx.playShield(); }
    this.damage(amount);
    if (this.health > 0) {
      const kb = (shielded ? 2 : 5) * knockbackFactor(hit.knockback);
      this.body.vel.x += dir.x * kb; this.body.vel.z += dir.z * kb; this.body.vel.y = shielded ? 2 : 4;
    }
    // Health changes ride the regular autosave; a save per hit is pure waste.
  }

  private raycastTarget(fluids: boolean | 'sources' = false) {
    const eye = this.eyePos(), dir = this.aimDir ?? this.lookDir();
    return this.world.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z,
      this.mode === 'creative' ? 7 : 5, { fluids });
  }

  /** Opens the Java 4-line oak sign editor for a placed sign block. */
  openSignEditor(x: number, y: number, z: number) {
    const d: 'o' | 'n' | 'e' = this.isInEnd ? 'e' : this.isInNether ? 'n' : 'o';
    const lines = this.customSigns?.get(d, x, y, z) ?? ['', '', '', ''];
    this.editingSign = { x: Math.floor(x), y: Math.floor(y), z: Math.floor(z), d, lines };
    this.setUI('sign');
  }

  /** Saves custom 4-line sign text, refreshes 3D text plaque, and broadcasts to multiplayer. */
  saveSignText(lines: SignLines) {
    const ed = this.editingSign;
    this.editingSign = null;
    if (ed) {
      const rec = this.customSigns?.set(ed.d, ed.x, ed.y, ed.z, lines);
      if (rec) this.net?.sendSign?.(rec.x, rec.y, rec.z, rec.d, rec.lines);
    }
    this.setUI('playing');
  }

  /** Mounts a tamed horse so WASD steers at gallop speed and Space charges jumps. */
  private mountHorse(mob: Mob) {
    if (this.ridingMob) this.dismountHorse();
    this.ridingMob = mob;
    mob.ridden = true;
    this.horseJumpCharge = 0;
    this.horseSpaceWasDown = false;
    this.flying = false;
    this.message('Dosiadłeś wierzchowca! WASD = jazda, przytrzymaj Spację = wysoki skok, Shift = zsiądź.');
    this.emitHud();
  }

  dismountHorse() {
    if (!this.ridingMob) return;
    this.ridingMob.ridden = false;
    this.ridingMob = null;
    this.horseJumpCharge = 0;
    this.horseSpaceWasDown = false;
    this.emitHud();
  }

  // ---------- 4.51.0: Transport, Automation, Combat 2.0, Music & P2P Trading ----------

  private spawnMinecart(x: number, y: number, z: number) {
    const cart = createMinecart(x + 0.5, y + 0.06, z + 0.5);
    this.scene.add(cart.mesh);
    this.minecarts.push(cart);
    this.message('Postawiono wagonik! Kliknij PPM, aby wsiąść (WASD = jedź, Shift = wysiądź).');
  }

  private mountMinecart(cart: MinecartEntity) {
    if (this.ridingMob) this.dismountHorse();
    this.ridingCart = cart;
    cart.ridden = true;
    this.flying = false;
    this.gliding = false;
    this.message('Wsiadłeś do wagonika! WASD = napęd, Tory zasilane = turbo, Shift = wysiądź.');
    this.emitHud();
  }

  dismountMinecart() {
    if (!this.ridingCart) return;
    this.ridingCart.ridden = false;
    const cx = this.ridingCart.x, cy = this.ridingCart.y, cz = this.ridingCart.z;
    this.ridingCart = null;
    this.body.pos.set(cx, cy + 0.65, cz);
    this.body.vel.set(0, 2, 0);
    this.fallStart = this.body.pos.y;
    this.emitHud();
  }

  /** 4.51.1: najbliższy wagonik na celowniku (PPM wsiada, LPM rozbija). */
  private findMinecartTarget(maxDist: number): { index: number; dist: number } | null {
    if (this.ridingCart || !this.minecarts?.length) return null;
    const eye = this.eyePos();
    const d = this.aimDir ?? this.lookDir();
    let best: { index: number; dist: number } | null = null;
    for (let i = 0; i < this.minecarts.length; i++) {
      const cart = this.minecarts[i];
      const tx = cart.x - eye.x, ty = cart.y + 0.45 - eye.y, tz = cart.z - eye.z;
      const dist = Math.hypot(tx, ty, tz);
      if (dist > maxDist || dist < 0.001) continue;
      if ((tx * d.x + ty * d.y + tz * d.z) / dist <= 0.88) continue;
      if (!best || dist < best.dist) best = { index: i, dist };
    }
    return best;
  }

  /** 4.51.1: LPM rozbija wagonik — zostaje przedmiot I.MINECART. */
  private breakMinecart(index: number) {
    const cart = this.minecarts[index];
    if (!cart) return;
    if (this.ridingCart === cart) this.dismountMinecart();
    this.minecarts.splice(index, 1);
    this.scene.remove(cart.mesh);
    disposeMinecartMesh(cart.mesh);
    this.spawnDrop(I.MINECART, 1, cart.x, cart.y + 0.4, cart.z);
    Sfx.playBreak('metal', cart.x + 0.5, cart.y + 0.5, cart.z + 0.5);
    this.swingT = 0;
  }

  // ---------------------------------------------------------------- boats (4.52.1)
  private spawnBoat(x: number, y: number, z: number) {
    const boat = createBoat(x + 0.5, y + 0.2, z + 0.5);
    this.scene.add(boat.mesh);
    this.boats.push(boat);
    this.message('Postawiono łódkę! Kliknij PPM, aby wsiąść (W = wiosła, A/D = skręt, Shift = wysiądź).');
  }

  private mountBoat(boat: BoatEntity) {
    if (this.ridingMob) this.dismountHorse();
    if (this.ridingCart) this.dismountMinecart();
    this.ridingBoat = boat;
    boat.ridden = true;
    this.flying = false;
    this.gliding = false;
    this.message('Wsiadłeś do łódki! W = wiosła, A/D = skręt, Shift = wysiądź.');
    this.emitHud();
  }

  dismountBoat() {
    if (!this.ridingBoat) return;
    this.ridingBoat.ridden = false;
    const bx = this.ridingBoat.x, by = this.ridingBoat.y, bz = this.ridingBoat.z;
    this.ridingBoat = null;
    this.body.pos.set(bx, by + 0.65, bz);
    this.body.vel.set(0, 2, 0);
    this.fallStart = this.body.pos.y;
    this.emitHud();
  }

  /** 4.52.1: najbliższa łódka na celowniku (PPM wsiada, LPM rozbija). */
  private findBoatTarget(maxDist: number): { index: number; dist: number } | null {
    if (this.ridingBoat || !this.boats?.length) return null;
    const eye = this.eyePos();
    const d = this.aimDir ?? this.lookDir();
    let best: { index: number; dist: number } | null = null;
    for (let i = 0; i < this.boats.length; i++) {
      const boat = this.boats[i];
      const tx = boat.x - eye.x, ty = boat.y + 0.45 - eye.y, tz = boat.z - eye.z;
      const dist = Math.hypot(tx, ty, tz);
      if (dist > maxDist || dist < 0.001) continue;
      if ((tx * d.x + ty * d.y + tz * d.z) / dist <= 0.88) continue;
      if (!best || dist < best.dist) best = { index: i, dist };
    }
    return best;
  }

  /** 4.52.1: LPM rozbija łódkę — zostaje przedmiot I.BOAT. */
  private breakBoat(index: number) {
    const boat = this.boats[index];
    if (!boat) return;
    if (this.ridingBoat === boat) this.dismountBoat();
    this.boats.splice(index, 1);
    this.scene.remove(boat.mesh);
    disposeBoatMesh(boat.mesh);
    this.spawnDrop(I.BOAT, 1, boat.x, boat.y + 0.4, boat.z);
    Sfx.playBreak('wood', boat.x + 0.5, boat.y + 0.5, boat.z + 0.5);
    this.swingT = 0;
  }

  // ---------------------------------------------------------------- raids (4.52.2)
  /** Co klatkę: trwa oblężenie, odliczany patrol albo Zły Omen wchodzący do wioski. */
  private updateRaids(dt: number) {
    if (this.ui === 'dead') {
      if (this.raid) this.endRaid('Oblężenie przerwane – padłeś w obronie wioski.');
      return;
    }
    if (this.raid) {
      this.tickRaid(dt);
      return;
    }
    this.patrolTimer -= dt;
    if (this.patrolTimer <= 0) {
      this.patrolTimer = 90 + Math.random() * 90;
      this.trySpawnPatrol();
    }
    // Zły Omen: wejście do wioski zużywa efekt i uruchamia oblężenie.
    if (this.effects.has('bad_omen') && !this.isInNether && !this.isInEnd) {
      const v = this.world.villageAt(Math.floor(this.body.pos.x), Math.floor(this.body.pos.z));
      if (v) this.startRaid(v);
    }
  }

  /** Poziom Złego Omenu (I–V) wyznacza liczbę fal oblężenia (3–5). */
  private startRaid(v: Village) {
    const amplifier = this.effectLevels.get('bad_omen') ?? 0;
    this.effects.delete('bad_omen');
    this.effectLevels.delete('bad_omen');
    this.effectHidden.delete('bad_omen');
    const total = raidWaves(amplifier);
    this.raid = { key: v.key, x: v.x, z: v.z, radius: v.radius, wave: 0, total, alive: [], timer: 0 };
    this.spawnRaidWave();
    this.emitHud();
  }

  /** Jedna fala: najeźdźcy z kuszą, od drugiej fali też ravager, kapitan na końcu. */
  private spawnRaidWave() {
    const raid = this.raid;
    if (!raid) return;
    raid.wave++;
    const comp = raidWaveComp(raid.wave, raid.total);
    const points = wavePoints(raid.x, raid.z, comp.pillagers + comp.ravagers, raid.radius + 8);
    let captainPlaced = false;
    let spawned = 0;
    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      if (!this.world.hasChunk(Math.floor(pt.x / CS), Math.floor(pt.z / CS))) continue;
      const info = this.world.surface(Math.floor(pt.x), Math.floor(pt.z));
      if (info.h < SEA) continue; // wyłącznie suchy ląd (h < SEA = pod wodą)
      const isRavager = i >= comp.pillagers;
      const m = this.spawnMob(isRavager ? 'ravager' : 'pillager', pt.x + 0.5, info.h + 1, pt.z + 0.5);
      if (!m) continue;
      if (!isRavager && comp.captain && !captainPlaced) {
        m.installCaptainBanner();
        captainPlaced = true;
      }
      raid.alive.push(m);
      spawned++;
    }
    if (!spawned) {
      // Chunki wioski jeszcze się ładują – powtórz tę samą falę za chwilę.
      raid.wave--;
      raid.timer = 3;
      return;
    }
    this.message(`Najeźdźcy atakują wioskę! Fala ${raid.wave}/${raid.total}.`);
  }

  private tickRaid(dt: number) {
    const raid = this.raid;
    if (!raid) return;
    raid.alive = raid.alive.filter((m) => !m.dead && this.mobs.includes(m));
    if (raid.alive.length > 0) {
      raid.timer = 7;
      return;
    }
    if (raid.wave >= raid.total) {
      // Jak w Java: zwycięstwo daje Bohatera Wioski na 5 minut.
      this.applyEffect('hero', 300, 0);
      this.endRaid('Obrona wioski! Bohater Wioski – mieszkańcy cię pamiętają.');
      return;
    }
    raid.timer -= dt;
    if (raid.timer <= 0) {
      raid.timer = 7;
      this.spawnRaidWave();
    }
  }

  private endRaid(msg: string) {
    this.raid = null;
    this.message(msg);
  }

  /** Patrol: grupa najeźdźców z kapitanem przy najbliższej wiosce (bez zapowiedzi). */
  private trySpawnPatrol() {
    if (this.raid || this.isInNether || this.isInEnd || this.net?.city) return;
    this.patrol = this.patrol.filter((m) => !m.dead && this.mobs.includes(m));
    if (this.patrol.length > 0) return;
    const near = this.world.nearestVillage(this.body.pos.x, this.body.pos.z, 2);
    if (!near || near.dist > 260) return;
    const pt = ringPoint(near.village.x, near.village.z, 45, 70);
    if (!this.world.hasChunk(Math.floor(pt.x / CS), Math.floor(pt.z / CS))) return;
    const info = this.world.surface(Math.floor(pt.x), Math.floor(pt.z));
    if (info.h < SEA) return; // wyłącznie suchy ląd
    const extra = 3 + Math.floor(Math.random() * 2);
    let captain = false;
    for (let i = 0; i <= extra; i++) {
      const m = this.spawnMob('pillager', pt.x + (Math.random() - 0.5) * 5, info.h + 1, pt.z + (Math.random() - 0.5) * 5);
      if (!m) continue;
      this.patrol.push(m);
      if (!captain) {
        m.installCaptainBanner();
        captain = true;
      }
    }
  }

  /**
   * 4.52.3: wędrujący kupiec (1.14) – rzadki gość przy graczu. Spawn co
   * 10–20 min real (jak udokumentowane przybliżenie „70 dni gry"), znika
   * po dwóch dniach gry. Poza netherem/endem i sieciowym miastem.
   */
  private updateTrader(dt: number) {
    if (this.isInNether || this.isInEnd || this.net?.city) return;
    for (const m of this.mobs) {
      if (m.type === 'wandering_trader' && !m.dead && this.day >= m.despawnDay) {
        m.dead = true;
        m.looted = true; // bez łupów i bez komunikatu – po prostu odchodzi
      }
    }
    this.traderTimer -= dt;
    if (this.traderTimer > 0) return;
    this.traderTimer = 600 + Math.random() * 600; // jedna próba co10–20 min real
    if (this.mobs.some((m) => m.type === 'wandering_trader' && !m.dead)) return;
    const pt = ringPoint(this.body.pos.x, this.body.pos.z, 32, 48);
    if (!this.world.hasChunk(Math.floor(pt.x / CS), Math.floor(pt.z / CS))) return;
    const info = this.world.surface(Math.floor(pt.x), Math.floor(pt.z));
    if (info.h < SEA) return; // wyłącznie ląd
    // Zawód (a więc szata i handel) losowany jak dla mieszkańca – kupiec
    // wypada na indeks swojego wpisu w PROFESSIONS.
    const idx = PROFESSIONS.findIndex((p) => p.id === 'kupiec');
    const m = this.spawnMob('wandering_trader', pt.x + 0.5, info.h + 1, pt.z + 0.5, (idx + 0.5) / PROFESSIONS.length);
    if (m) m.despawnDay = this.day + 2;
  }

  private useFireworkRocket() {
    if (this.mode === 'survival') this.consumeSelected();
    Sfx.playIgnite(this.body.pos.x, this.body.pos.y + 1, this.body.pos.z);
    if (this.gliding) {
      const look = this.lookDir();
      this.body.vel.x = look.x * 26;
      this.body.vel.y = Math.max(4, look.y * 20 + 3);
      this.body.vel.z = look.z * 26;
      this.spawnParticles(this.body.pos.x, this.body.pos.y + 0.5, this.body.pos.z, B.GLOWSTONE, 16, 0.8);
      this.swingT = 0;
      return;
    }
    const eye = this.eyePos();
    const d = this.aimDir ?? this.lookDir();
    const mesh = createProjectileMesh('firework');
    mesh.position.copy(eye);
    this.scene.add(mesh);
    this.thrownProjectiles.push({
      kind: 'firework',
      mesh,
      x: eye.x, y: eye.y, z: eye.z,
      vx: d.x * 6, vy: 15, vz: d.z * 6,
      age: 0,
      maxAge: 1.1,
    });
    this.swingT = 0;
  }

  private throwCustomProjectile(kind: ProjectileKind) {
    if (this.mode === 'survival') this.consumeSelected();
    const eye = this.eyePos();
    const d = this.aimDir ?? this.lookDir();
    const mesh = createProjectileMesh(kind);
    mesh.position.copy(eye);
    this.scene.add(mesh);
    this.thrownProjectiles.push({
      kind,
      mesh,
      x: eye.x, y: eye.y, z: eye.z,
      vx: d.x * 22, vy: d.y * 22, vz: d.z * 22,
      age: 0,
      maxAge: 4.5,
    });
    Sfx.playBow();
    this.swingT = 0;
  }

  private useCrossbow(s: Stack) {
    if (!s.charged) {
      // 4.52.11: kusza ładuje też Strzały zatrucia (zwykłe idą pierwsze).
      const plainArrows = this.inventory.countOf(I.ARROW);
      const poisonArrows = this.inventory.countOf(I.POISON_ARROW);
      if (this.mode === 'survival' && plainArrows + poisonArrows <= 0) {
        this.message('Kusza wymaga strzał do załadowania.');
        return;
      }
      const tip: 'poison' | undefined = plainArrows <= 0 && poisonArrows > 0 ? 'poison' : undefined;
      if (this.mode === 'survival') this.inventory.remove(tip ? I.POISON_ARROW : I.ARROW, 1);
      s.charged = true;
      s.chargedTip = tip;
      Sfx.playPop();
      this.message('Kusza załadowana! Kliknij PPM, aby błyskawicznie wystrzelić.');
      this.emitHud();
      this.swingT = 0;
      return;
    }
    const tip = s.chargedTip;
    s.charged = false;
    s.chargedTip = undefined;
    const eye = this.eyePos();
    const d = this.aimDir ?? this.lookDir();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.55),
      new THREE.MeshBasicMaterial({ color: tip === 'poison' ? 0x7fb05a : 0xd8c89c }),
    );
    mesh.position.copy(eye);
    this.scene.add(mesh);
    this.arrows.push({ mesh, pos: eye.clone(), vel: d.clone().multiplyScalar(36), life: 0, power: 10, from: null, tip });
    this.wearTool();
    Sfx.playBow();
    this.emitHud();
    this.swingT = 0;
  }

  private throwTrident(_s: Stack) {
    const eye = this.eyePos();
    const d = this.aimDir ?? this.lookDir();
    const mesh = createProjectileMesh('trident');
    mesh.position.copy(eye);
    mesh.lookAt(eye.clone().add(d));
    this.scene.add(mesh);
    // 4.52.1: Lojalność – trójząb wraca po trafieniu. W survivalu rzut wyjmuje
    // przedmiot z ekwipunku (z już naliczonym zużyciem): lojalny wraca do
    // plecaka, ten bez Lojalności zostaje w świecie jako drop do podniesienia.
    const loyal = enchLevel(_s, 'loyalty') > 0;
    let carried: Stack | null = null;
    if (this.mode === 'survival') {
      this.wearTool();
      const held = this.selectedStack();
      if (held) carried = { ...held };
      this.consumeSelected();
    }
    this.thrownProjectiles.push({
      kind: 'trident',
      mesh,
      x: eye.x, y: eye.y, z: eye.z,
      vx: d.x * 28, vy: d.y * 28, vz: d.z * 28,
      age: 0,
      maxAge: 4.5,
      returning: loyal,
      carried: carried ?? undefined,
    });
    Sfx.playBow();
    this.swingT = 0;
  }

  private inspectBeacon(x: number, y: number, z: number) {
    const tier = beaconPyramidTier(this.world, x, y, z);
    if (tier <= 0) {
      this.message('Magiczna latarnia wymaga piramidy z bloków żelaza, złota, diamentu lub szmaragdu pod spodem (min. 3×3) oraz dostępu do nieba!');
      return;
    }
    const buffs = tier === 1 ? 'Szybkość' : tier === 2 ? 'Szybkość + Regeneracja' : 'Szybkość + Regeneracja + Siła';
    this.message(`Magiczna latarnia aktywna! Poziom piramidy: ${tier}/4 · Efekty: ${buffs}.`);
    Sfx.playBell();
  }

  private useJukebox(x: number, y: number, z: number) {
    const key = `${x},${y},${z}`;
    const existing = this.jukeboxRecords.get(key);
    if (existing) {
      this.jukeboxRecords.delete(key);
      if (this.activeJukeboxKey === key) {
        this.activeJukeboxKey = null;
        Sfx.stopJukebox();
      }
      this.spawnDrop(existing, 1, x + 0.5, y + 1.05, z + 0.5);
      Sfx.playPop();
      this.message(`Wysunięto płytę: ${displayName(existing)}.`);
      return;
    }
    const held = this.selectedStack();
    if (!held || !isMusicDisc(held.id)) {
      this.message('Szafa grająca: trzymaj płytę muzyczną (Cat, Blocks lub Pigstep) i kliknij PPM.');
      return;
    }
    const discId = held.id;
    const trackIdx = discId === I.MUSIC_DISC_CAT ? 0 : discId === I.MUSIC_DISC_STAL ? 1 : 2;
    this.jukeboxRecords.set(key, discId);
    this.activeJukeboxKey = key;
    if (this.mode === 'survival') this.consumeSelected();
    Sfx.playJukeboxTrack(trackIdx);
    this.spawnParticles(x + 0.5, y + 1.1, z + 0.5, B.NOTE_BLOCK, 10, 0.45);
    this.message(`♪ Teraz odtwarzane: ${displayName(discId)}`);
    this.swingT = 0;
  }

  private containerFillRatio(cx: number, cy: number, cz: number): number {
    const bid = this.world.peekBlock(cx, cy, cz);
    if (isStorageBlock(bid)) {
      const ch = this.chests.get(this.cKey(cx, cy, cz));
      if (!ch) return 0;
      let filled = 0;
      for (const s of ch.slots) if (s && s.count > 0) filled++;
      return filled / Math.max(1, ch.slots.length);
    }
    if (isFurnaceBlock(bid)) {
      const f = this.furnaces.get(this.fKey(cx, cy, cz));
      if (!f) return 0;
      return ((f.input ? 1 : 0) + (f.fuel ? 1 : 0) + (f.output ? 1 : 0)) / 3;
    }
    return 0;
  }

  private updateMobilityAndAutomation(dt: number) {
    // 1. Update unmounted minecarts + detector rail triggering.
    // 4.51.1: klucze wciskane przez wagoniki żyją w cartDetectorRails —
    // updateRedstone czyści tylko klucze gracza, więc źródło nie mruga co klatkę,
    // a zjazd wagonika z detektora wyłącza je natychmiast (onBlockChanged).
    this.cartDetectorRails ??= new Set();
    this.activeDetectorRails ??= new Set();
    this.activeRedstoneSources ??= new Set();
    const cartDet = new Set<string>();
    for (let i = (this.minecarts?.length ?? 0) - 1; i >= 0; i--) {
      const cart = this.minecarts[i];
      let detKey: string | null = null;
      if (!cart.ridden) {
        detKey = stepMinecart(cart, this.world, dt, 0, this.yaw, this.activeRedstoneSources);
      } else {
        const rx = Math.floor(cart.x), ry = Math.floor(cart.y + 0.1), rz = Math.floor(cart.z);
        const rail = this.world.peekBlock(rx, ry, rz);
        if (rail === B.DETECTOR_RAIL || rail === B.DETECTOR_RAIL_EW) detKey = `${rx},${ry},${rz}`;
      }
      if (detKey) cartDet.add(detKey);
    }
    for (const dk of cartDet) {
      if (!this.activeDetectorRails.has(dk)) {
        const [rx, ry, rz] = dk.split(',').map(Number);
        this.activeDetectorRails.add(dk);
        this.activeRedstoneSources.add(dk);
        this.onBlockChanged(rx, ry, rz);
      }
    }
    // Gracz może nadal stać na tym samym detektorze — wtedy źródło zostaje.
    const pdx = Math.floor(this.body.pos.x), pdy = Math.floor(this.body.pos.y + 0.05), pdz = Math.floor(this.body.pos.z);
    const pdId = this.world.peekBlock(pdx, pdy, pdz);
    const playerDetKey = pdId === B.DETECTOR_RAIL || pdId === B.DETECTOR_RAIL_EW ? `${pdx},${pdy},${pdz}` : null;
    for (const dk of [...this.cartDetectorRails]) {
      if (cartDet.has(dk) || dk === playerDetKey) continue;
      this.cartDetectorRails.delete(dk);
      this.activeDetectorRails.delete(dk);
      this.activeRedstoneSources.delete(dk);
      const [x, y, z] = dk.split(',').map(Number);
      this.onBlockChanged(x, y, z);
    }
    for (const dk of cartDet) this.cartDetectorRails.add(dk);

    // 2. Update thrown projectiles (Snowball, Egg, Firework, Trident)
    for (let i = this.thrownProjectiles.length - 1; i >= 0; i--) {
      const p = this.thrownProjectiles[i];
      p.age += dt;
      // 4.52.1 (Lojalność): faza lotu powrotnego trójzębu – leci prosto do
      // gracza, ignorując grawitację, bloki i moby; na doleceniu wraca do
      // ekwipunku (albo wypada jako drop, gdy plecak jest pełny).
      if (p.back) {
        const eye = this.eyePos();
        const dx = eye.x - p.x, dy = eye.y - p.y, dz = eye.z - p.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 1.4 || p.age > 8) {
          const st = p.carried;
          if (st) {
            const ok = this.inventory.add(st.id, st.count, st.dur, st.ench, st.name);
            if (!ok) this.spawnDrop(st.id, st.count, p.x, p.y, p.z, st.dur, undefined, undefined, undefined, st.ench, st.name);
            Sfx.playPop();
          }
          this.scene.remove(p.mesh);
          this.thrownProjectiles.splice(i, 1);
          continue;
        }
        const step = 30 * dt;
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
        p.z += (dz / dist) * step;
        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.lookAt(eye);
        continue;
      }
      if (p.kind === 'firework') {
        p.vy += 6 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.mesh.position.set(p.x, p.y, p.z);
        if (p.age >= p.maxAge) {
          this.spawnParticles(p.x, p.y, p.z, B.GLOWSTONE, 24, 1.4);
          this.spawnParticles(p.x, p.y, p.z, B.REDSTONE_BLOCK, 18, 1.2);
          Sfx.playExplosion();
          this.scene.remove(p.mesh);
          this.thrownProjectiles.splice(i, 1);
        }
        continue;
      }
      p.vy -= 24 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.kind === 'trident') {
        p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      }
      let hit = p.age > p.maxAge;
      // Mob collision
      for (const m of this.mobs) {
        if (m.dead) continue;
        const dx = p.x - m.body.pos.x, dz = p.z - m.body.pos.z;
        const dy = p.y - (m.body.pos.y + m.body.h * 0.5);
        if (Math.hypot(dx, dz) < m.body.w * 0.75 + 0.25 && Math.abs(dy) < m.body.h * 0.65) {
          const dmg = p.kind === 'trident' ? 9 : (p.kind === 'snowball' && m.type === 'blaze' ? 3 : 0.5);
          m.damage(dmg, p.x - p.vx, p.z - p.vz, 'player');
          Sfx.playMob(m.type, m.dead ? 'death' : 'hurt', m.body.pos.x, m.body.pos.y, m.body.pos.z);
          if (p.kind === 'trident' && this.weather === 'thunder') {
            this.lightningBolts?.strike(m.body.pos.x, m.body.pos.y, m.body.pos.z);
            m.damage(5, p.x, p.z, 'player');
            Sfx.playThunder();
          }
          if (m.dead) this.mobLoot(m);
          hit = true;
          break;
        }
      }
      // Block collision
      if (!hit && IS_SOLID[this.world.peekBlock(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))]) {
        hit = true;
      }
      if (hit) {
        if (p.kind === 'snowball') {
          this.spawnParticles(p.x, p.y, p.z, B.SNOW, 8, 0.35);
          Sfx.playStep('sand');
        } else if (p.kind === 'egg') {
          this.spawnParticles(p.x, p.y, p.z, B.SAND, 8, 0.35);
          Sfx.playPop();
          if (Math.random() < 0.125) {
            this.spawnMob('chicken', p.x, p.y + 0.3, p.z);
          }
        } else if (p.kind === 'trident') {
          if (p.returning) {
            // Lojalność: zamiast utknąć, trójząb rusza z powrotem do gracza.
            p.back = true;
            p.age = 0;
            continue;
          }
          Sfx.playStep('metal');
          if (this.weather === 'thunder') {
            this.lightningBolts?.strike(p.x, p.y, p.z);
            Sfx.playThunder();
          }
          this.spawnParticles(p.x, p.y, p.z, B.DIAMOND_BLOCK, 10, 0.5);
          // Bez Lojalności trójząb zostaje w świecie – z tym samym zużyciem,
          // z jakim został rzucony (w survivalu).
          const st = p.carried;
          if (st) this.spawnDrop(st.id, st.count, p.x, p.y, p.z, st.dur, undefined, undefined, undefined, st.ench, st.name);
        }
        this.scene.remove(p.mesh);
        this.thrownProjectiles.splice(i, 1);
      }
    }

    // 3. Hopper automation (0.4s interval): pull drops & items from container above, push below
    this.hopperTickAcc += dt;
    if (this.hopperTickAcc >= 0.4) {
      this.hopperTickAcc = 0;
      const px = Math.floor(this.body.pos.x), py = Math.floor(this.body.pos.y), pz = Math.floor(this.body.pos.z);
      for (const ch of this.chests.values()) {
        if ((ch.dim ?? 0) !== (this.isInNether ? 1 : 0)) continue;
        if (Math.abs(ch.x - px) > 24 || Math.abs(ch.z - pz) > 24) continue;
        if (this.world.peekBlock(ch.x, ch.y, ch.z) !== B.HOPPER) continue;
        this.stepHopper(ch);
      }
      // Also auto-register any hopper block right near the player
      for (let dx = -6; dx <= 6; dx++) for (let dy = -3; dy <= 3; dy++) for (let dz = -6; dz <= 6; dz++) {
        const hx = px + dx, hy = py + dy, hz = pz + dz;
        if (hy < 1 || hy >= CH - 1) continue;
        if (this.world.peekBlock(hx, hy, hz) === B.HOPPER) {
          const hk = this.cKey(hx, hy, hz);
          if (!this.chests.has(hk)) {
            const hc = emptyChest(hx, hy, hz);
            hc.dim = this.isInNether ? 1 : 0;
            this.chests.set(hk, hc);
          }
        }
      }
    }

    // 4. Beacon beam visual + passive pyramid buffs (1.0s interval)
    this.beaconTickAcc += dt;
    if (this.beaconTickAcc >= 1.0 && this.beaconBeams) {
      const elapsed = this.beaconTickAcc;
      this.beaconTickAcc = 0;
      const bestTier = this.beaconBeams.sync(this.world, this.body.pos.x, this.body.pos.y, this.body.pos.z, elapsed);
      if (bestTier >= 1) {
        this.applyEffect('speed', 5, 0);
        if (bestTier >= 2) this.applyEffect('regen', 5, 0);
        if (bestTier >= 3) this.applyEffect('strength', 5, 0);
      }
    }

    // 5. Expire timed-out outgoing P2P trade offers safely
    if (this.pendingTradeOut && performance.now() > this.pendingTradeOut.expires) {
      this.refundPendingTradeOut('Oferta handlu wygasła — zwrócono przedmiot.');
    }
  }

  private stepHopper(hopper: ChestState) {
    const { x, y, z } = hopper;
    const insertOne = (slots: (Stack | null)[], st: Stack): boolean => {
      const lim = stackLimit(st.id);
      for (let i = 0; i < slots.length; i++) {
        const cur = slots[i];
        if (cur && mergeable(cur, st) && cur.count < lim) { cur.count++; return true; }
      }
      for (let i = 0; i < slots.length; i++) {
        if (!slots[i]) { slots[i] = { ...copyStack(st)!, count: 1 }; return true; }
      }
      return false;
    };
    // Pull world drops resting directly above hopper
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      if (d.shared) continue;
      if (Math.abs(d.pos.x - (x + 0.5)) < 0.75 && Math.abs(d.pos.z - (z + 0.5)) < 0.75 && d.pos.y >= y + 0.7 && d.pos.y <= y + 1.8) {
        if (insertOne(hopper.slots, { id: d.id, count: 1, dur: d.dur, ench: d.ench, name: d.name, shulker: d.shulker })) {
          d.count--;
          if (d.count <= 0) {
            this.scene.remove(d.mesh);
            this.drops.splice(i, 1);
          }
          break;
        }
      }
    }
    // Pull from container/furnace above
    const aboveId = this.world.peekBlock(x, y + 1, z);
    if (isStorageBlock(aboveId)) {
      const src = this.chests.get(this.cKey(x, y + 1, z));
      if (src) {
        for (let i = 0; i < src.slots.length; i++) {
          const st = src.slots[i];
          if (st && st.count > 0 && insertOne(hopper.slots, st)) {
            st.count--;
            if (st.count <= 0) src.slots[i] = null;
            break;
          }
        }
      }
    } else if (isFurnaceBlock(aboveId)) {
      const srcF = this.furnaces.get(this.fKey(x, y + 1, z));
      if (srcF?.output && srcF.output.count > 0 && insertOne(hopper.slots, srcF.output)) {
        srcF.output.count--;
        if (srcF.output.count <= 0) srcF.output = null;
      }
    }
    // Push into container/furnace below
    const belowId = this.world.peekBlock(x, y - 1, z);
    if (isStorageBlock(belowId)) {
      const dstKey = this.cKey(x, y - 1, z);
      let dst = this.chests.get(dstKey);
      if (!dst) {
        dst = emptyChest(x, y - 1, z);
        dst.dim = this.isInNether ? 1 : 0;
        this.chests.set(dstKey, dst);
      }
      for (let i = 0; i < hopper.slots.length; i++) {
        const st = hopper.slots[i];
        if (st && st.count > 0 && insertOne(dst.slots, st)) {
          st.count--;
          if (st.count <= 0) hopper.slots[i] = null;
          break;
        }
      }
    } else if (isFurnaceBlock(belowId)) {
      const dstKey = this.fKey(x, y - 1, z);
      let dstF = this.furnaces.get(dstKey);
      if (!dstF) {
        const kind: FurnaceKind = belowId === B.BLAST_FURNACE ? 'blast' : belowId === B.SMOKER ? 'smoker' : 'furnace';
        dstF = emptyFurnace(x, y - 1, z, kind);
        dstF.dim = this.isInNether ? 1 : 0;
        this.furnaces.set(dstKey, dstF);
      }
      for (let i = 0; i < hopper.slots.length; i++) {
        const st = hopper.slots[i];
        if (!st || st.count <= 0) continue;
        if (!dstF.input) {
          dstF.input = { ...copyStack(st)!, count: 1 };
          st.count--;
          if (st.count <= 0) hopper.slots[i] = null;
          break;
        } else if (mergeable(dstF.input, st) && dstF.input.count < stackLimit(dstF.input.id)) {
          dstF.input.count++;
          st.count--;
          if (st.count <= 0) hopper.slots[i] = null;
          break;
        }
      }
    }
  }

  private refundPendingTradeOut(reason: string) {
    if (!this.pendingTradeOut) return;
    const item = this.pendingTradeOut.offer;
    this.pendingTradeOut = null;
    if (!this.inventory.add(item.id, item.count, item.dur, item.ench, item.name)) {
      this.spawnDrop(item.id, item.count, this.body.pos.x, this.body.pos.y + 1, this.body.pos.z, item.dur, undefined, undefined, undefined, item.ench, item.name);
    }
    this.message(reason);
    this.emitHud();
  }

  private handlePlayerTradeCommand(args: string[]) {
    if (!this.net?.sendTrade) {
      this.message('Komenda /handel jest dostępna tylko w trybie wieloosobowym.');
      return;
    }
    const sub = (args[0] || '').toLowerCase();
    if (!sub) {
      this.message('Użycie: /handel <nick> (trzymaj przedmiot), /handel akceptuj, /handel odrzuc, /handel anuluj');
      return;
    }
    if (sub === 'anuluj' || sub === 'cancel') {
      if (!this.pendingTradeOut) { this.message('Nie masz aktywnej wysłanej oferty handlu.'); return; }
      this.net.sendTrade(this.pendingTradeOut.toId, 'cancel');
      this.refundPendingTradeOut('Anulowano ofertę handlu — przedmiot wrócił do ekwipunku.');
      return;
    }
    if (sub === 'odrzuc' || sub === 'odrzuć' || sub === 'deny' || sub === 'no') {
      if (!this.pendingTradeIn) { this.message('Nie masz żadnej przychodzącej oferty handlu.'); return; }
      this.net.sendTrade(this.pendingTradeIn.fromId, 'reject');
      this.message(`Odrzucono ofertę handlu od ${this.pendingTradeIn.fromName}.`);
      this.pendingTradeIn = null;
      return;
    }
    if (sub === 'akceptuj' || sub === 'accept' || sub === 'tak' || sub === 'yes') {
      const inc = this.pendingTradeIn;
      if (!inc || performance.now() > inc.expires) {
        this.pendingTradeIn = null;
        this.message('Nie masz aktywnej oferty handlu do zaakceptowania.');
        return;
      }
      const myHeld = this.selectedStack();
      const myOffer = myHeld ? { id: myHeld.id, count: myHeld.count, dur: myHeld.dur, ench: myHeld.ench ? { ...myHeld.ench } : undefined, name: myHeld.name } : null;
      if (myHeld) this.setSelectedStack(null);
      if (!this.inventory.add(inc.offer.id, inc.offer.count, inc.offer.dur, inc.offer.ench, inc.offer.name)) {
        this.spawnDrop(inc.offer.id, inc.offer.count, this.body.pos.x, this.body.pos.y + 1, this.body.pos.z, inc.offer.dur, undefined, undefined, undefined, inc.offer.ench, inc.offer.name);
      }
      this.net.sendTrade(inc.fromId, 'accept', myOffer);
      this.pendingTradeIn = null;
      Sfx.playLevelUp();
      this.message(`Wymiana z ${inc.fromName} zakończona pomyślnie! Otrzymano ${inc.offer.count}× ${displayName(inc.offer.id)}.`);
      this.emitHud();
      return;
    }
    if (this.pendingTradeOut) {
      this.message('Masz już aktywną ofertę handlu. Najpierw wpisz /handel anuluj.');
      return;
    }
    const target = this.netPlayers.find((p) => !p.self && p.name.toLowerCase() === sub);
    if (!target) {
      this.message(`Nie znaleziono gracza online: ${args[0]}.`);
      return;
    }
    const held = this.selectedStack();
    if (!held) {
      this.message('Trzymaj w ręce przedmiot, który chcesz zaoferować do wymiany!');
      return;
    }
    const escrow = copyStack(held)!;
    this.setSelectedStack(null);
    this.pendingTradeOut = { toId: target.id, toName: target.name, offer: escrow, expires: performance.now() + 60_000 };
    this.net.sendTrade(target.id, 'offer', {
      id: escrow.id,
      count: escrow.count,
      dur: escrow.dur,
      ench: escrow.ench ? { ...escrow.ench } : undefined,
      name: escrow.name,
    });
    this.message(`Wysłano ofertę handlu do ${target.name}: ${escrow.count}× ${displayName(escrow.id)} (ważna 60 s, /handel anuluj aby cofnąć).`);
    this.emitHud();
  }

  private onTradeMessage(m: Extract<NetMessage, { t: 'trade' }>) {
    if (m.kind === 'offer' && m.offer && Number.isFinite(m.offer.id) && m.offer.count > 0) {
      this.pendingTradeIn = {
        fromId: m.from,
        fromName: m.name || 'Gracz',
        offer: m.offer,
        expires: performance.now() + 60_000,
      };
      Sfx.playBell();
      this.message(`[Handel] ${m.name} oferuje ${m.offer.count}× ${displayName(m.offer.id)}. Trzymaj przedmiot na wymianę i wpisz /handel akceptuj (lub /handel odrzuc).`);
    } else if (m.kind === 'accept' && this.pendingTradeOut && this.pendingTradeOut.toId === m.from) {
      const partner = this.pendingTradeOut.toName;
      this.pendingTradeOut = null;
      if (m.offer && Number.isFinite(m.offer.id) && m.offer.count > 0) {
        if (!this.inventory.add(m.offer.id, m.offer.count, m.offer.dur, m.offer.ench, m.offer.name)) {
          this.spawnDrop(m.offer.id, m.offer.count, this.body.pos.x, this.body.pos.y + 1, this.body.pos.z, m.offer.dur, undefined, undefined, undefined, m.offer.ench, m.offer.name);
        }
        this.message(`[Handel] ${partner} zaakceptował wymianę! Otrzymano ${m.offer.count}× ${displayName(m.offer.id)}.`);
      } else {
        this.message(`[Handel] ${partner} odebrał Twój przedmiot.`);
      }
      Sfx.playLevelUp();
      this.emitHud();
    } else if (m.kind === 'reject' && this.pendingTradeOut && this.pendingTradeOut.toId === m.from) {
      this.refundPendingTradeOut(`[Handel] ${this.pendingTradeOut.toName} odrzucił ofertę — zwrócono przedmiot.`);
    } else if (m.kind === 'cancel' && this.pendingTradeIn && this.pendingTradeIn.fromId === m.from) {
      this.message(`[Handel] ${this.pendingTradeIn.fromName} anulował ofertę.`);
      this.pendingTradeIn = null;
    }
  }

  /** Ensures the Stronghold End Portal room exists at the deterministic world location. */
  private ensureStronghold() {
    if (this.strongholdBuilt) return;
    this.strongholdBuilt = true;
    const loc = strongholdLocation(this.homeWorld.seed);
    // Load chunks overlapping the Stronghold room before carving
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        this.homeWorld.getChunk(Math.floor(loc.x / CS) + dx, Math.floor(loc.z / CS) + dz);
      }
    }
    buildStrongholdPortalRoom(this.homeWorld, loc.x, loc.y, loc.z);
  }

  /** Throws a floating glowing Eye of Ender pointing toward the Stronghold End Portal. */
  private launchEyeOfEnder() {
    const loc = strongholdLocation(this.homeWorld.seed);
    const dx = loc.x - this.body.pos.x;
    const dz = loc.z - this.body.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 64) this.ensureStronghold();
    const len = dist || 1;
    const dir = new THREE.Vector3(dx / len, 0.32, dz / len).normalize();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.28, 0.28),
      new THREE.MeshBasicMaterial({ color: 0x4ef0a8 }),
    );
    const pos = this.eyePos().addScaledVector(dir, 0.8);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.eyeProjectiles.push({ mesh, pos, vel: dir.multiplyScalar(9.5), life: 2.2 });
    Sfx.playBow();
    const compass = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'wschód (+X)' : 'zachód (-X)') : (dz > 0 ? 'południe (+Z)' : 'północ (-Z)');
    this.message(dist < 18
      ? `Oko Kresu opada prosto w dół! Twierdza jest pod tobą (ok. Y=${loc.y}).`
      : `Oko Kresu leci na ${compass} (~${Math.round(dist)} bloków do Twierdzy).`);
    if (this.mode === 'survival' && Math.random() < 0.8) this.consumeSelected();
  }

  /** Enters The End dimension, generates the End Stone island + pillars, and starts the Ender Dragon fight. */
  enterEnd() {
    if (this.isInEnd) return;
    if (!this.endWorld) {
      // Flat void world with no overworld terrain; we sculpt the central End island + obsidian pillars.
      const ew = new World(this.homeWorld.seed ^ 0x454e44, true, false);
      // Clear default flat ground around the island and build authentic End Stone floating island
      for (let cx = -3; cx <= 3; cx++) {
        for (let cz = -3; cz <= 3; cz++) {
          const ch = ew.getChunk(cx, cz);
          ch.data.fill(B.AIR);
          ew.dirty.add(World.key(cx, cz));
        }
      }
      buildEndIsland(ew);
      this.endWorld = ew;
    }
    this.switchDimension(this.endWorld);
    this.body.pos.set(END_SPAWN[0], END_SPAWN[1], END_SPAWN[2]);
    this.body.vel.set(0, 0, 0);
    this.fallStart = this.body.pos.y;
    this.portalCooldown = 3;
    if (!this.dragonFight) {
      this.dragonFight = new EnderDragonFight();
      this.scene.add(this.dragonFight.group);
    }
    this.dragonFight.group.visible = true;
    // Populate a handful of patrolling Endermen on the island
    if (this.mobs.length < 4) {
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + 0.5;
        this.spawnMob('enderman', Math.cos(ang) * 16, END_SPAWN[1] + 2, Math.sin(ang) * 16);
      }
    }
    Sfx.playThunder();
    this.message('Wkroczyłeś do Kresu! Zniszcz Kryształy Kresu na obsydianowych filarach i pokonaj Smoka Kresu!');
    this.emitHud();
  }

  /** Returns from The End back to the Overworld spawn point. */
  exitEnd() {
    if (!this.isInEnd) return;
    this.switchDimension(this.homeWorld);
    this.body.pos.copy(this.spawnPoint);
    this.body.vel.set(0, 0, 0);
    this.fallStart = this.body.pos.y;
    this.portalCooldown = 3;
    this.message('Powróciłeś z Kresu do Nadświata!');
    this.emitHud();
  }

  private damageDragonOrCrystal(dmg: number, hitOrigin: THREE.Vector3, dir: THREE.Vector3, reach: number): boolean {
    if (!this.isInEnd || !this.dragonFight) return false;
    // Step along ray to check End Crystals first, then Ender Dragon
    for (let d = 1; d <= reach; d += 1.1) {
      const px = hitOrigin.x + dir.x * d;
      const py = hitOrigin.y + dir.y * d;
      const pz = hitOrigin.z + dir.z * d;
      const crystal = this.dragonFight.tryHitCrystal(px, py, pz, 2.3);
      if (crystal) {
        this.explode(crystal.x, crystal.y, crystal.z, 3.2);
        this.message('Zniszczono Kryształ Kresu! Smok nie może się już z niego leczyć.');
        return true;
      }
      if (this.dragonFight.hitsDragon(px, py, pz, 4.8)) {
        const killed = this.dragonFight.damage(dmg);
        Sfx.playHurt();
        if (killed) {
          activateEndExitPortal(this.world);
          this.xp.add(12000);
          Sfx.playLevelUp();
          Sfx.playThunder();
          this.message('🏆 Smok Kresu został pokonany! Na środku wyspy otworzył się portal powrotny i pojawiło się Jajo Smoka (+12 000 XP)!');
          this.net?.say('🏆 Smok Kresu został pokonany!');
          this.emitHud();
        }
        return true;
      }
    }
    return false;
  }

  private updateEndAndEyes(dt: number) {
    // Update flying Eye of Ender projectiles
    for (let i = this.eyeProjectiles.length - 1; i >= 0; i--) {
      const ep = this.eyeProjectiles[i];
      ep.life -= dt;
      ep.pos.addScaledVector(ep.vel, dt);
      ep.mesh.position.copy(ep.pos);
      ep.mesh.rotation.y += dt * 6;
      if (ep.life <= 0) {
        this.scene.remove(ep.mesh);
        ep.mesh.geometry.dispose();
        (ep.mesh.material as THREE.Material).dispose();
        this.eyeProjectiles.splice(i, 1);
      }
    }
    // Tick Ender Dragon fight when in The End
    if (this.isInEnd && this.dragonFight) {
      this.dragonFight.update(dt, this.body.pos, (dmg, kbX, kbZ) => {
        this.damage(dmg, false, false, 'normal', { kind: 'mob', name: 'Smok Kresu' });
        this.body.vel.x += kbX;
        this.body.vel.z += kbZ;
        this.body.vel.y = Math.max(this.body.vel.y, 5.5);
      });
    }
    // Sync nearby custom signs
    this.customSigns?.syncWithWorld(this.world, this.body.pos.x, this.body.pos.z);
  }

  tryAttack() {
    if(this.sharedBusy&&!this.sharedExecuting&&!this.mobActionBusy)return;
    // Mouse movement can arrive between frames: never destroy a cached floor
    // voxel after the player has already turned towards another block.
    this.target = this.raycastTarget();
    this.swingT = 0;
    const blockDist = this.target ? this.target.dist : 99;
    const { mob, dist } = this.findMobTarget(3.5);
    const player = this.findPlayerTarget(3.5);
    if (this.isInEnd && this.dragonFight && this.attackCooldown <= 0) {
      const heldId = this.selectedStack()?.id ?? 0;
      const d = this.aimDir ?? this.lookDir();
      if (this.damageDragonOrCrystal(attackDamage(heldId, this.sprinting), this.eyePos(), d, 8.5)) {
        this.attackCooldown = attackCooldown(heldId);
        return;
      }
    }
    if (player && (!mob || player.dist < dist)) {
      if (this.attackCooldown <= 0) this.attackPlayer(player.id);
      return; // a player in the crosshair must never turn into floor mining
    }
    if (mob && dist < blockDist && this.attackCooldown <= 0) {
      this.attackMob(mob);
      // 2.5: NIE zwalniamy LPM – trzymany przycisk bije dalej z cooldownem
      // (updateInteraction). Wcześniej każde trafienie „zjadało” wciśnięcie,
      // więc walka wymagała ręcznego klikania, a kopanie zamierało, gdy mob
      // wejdzie w celownik.
      return;
    }
    // 4.51.1: wagonik na celowniku — LPM rozbija go i upuszcza I.MINECART.
    const cartT = this.findMinecartTarget(4.2);
    if (cartT && cartT.dist < blockDist) {
      if (this.attackCooldown <= 0) {
        this.breakMinecart(cartT.index);
        this.attackCooldown = 0.25;
      }
      return;
    }
    // 4.52.1: łódka na celowniku — LPM rozbija ją i upuszcza I.BOAT.
    const boatT = this.findBoatTarget(4.2);
    if (boatT && boatT.dist < blockDist) {
      if (this.attackCooldown <= 0) {
        this.breakBoat(boatT.index);
        this.attackCooldown = 0.25;
      }
      return;
    }
    if (this.mode === 'creative' && this.target && ITEMS[this.selectedStack()?.id ?? 0]?.tool !== 'sword') {
      this.breakBlock(this.target.x, this.target.y, this.target.z);
      this.breakCooldown = 0.25;
    }
  }

  /**
   * 2.14: jeden cios w moba – wspólny dla ręcznego ataku i auto-bicia.
   * Wydzielone z tryAttack, żeby oba warianty zadawały dokładnie takie same
   * obrażenia, zużywały narzędzie i respektowały cooldown.
   */
  private attackMob(mob: Mob) {
    if(this.sharedMobAction(mob,()=>{const current=this.mobs.find(m=>m.netId===mob.netId);if(current&&!current.dead)this.attackMob(current);}))return;
    this.swingT = 0;
    const toolId = this.selectedStack()?.id ?? 0;
    if (ITEMS[toolId]?.tool === 'shears' && mob.type === 'sheep') {
      this.attackCooldown = 0.35;
      if (mob.shear()) {
        // 2.21.1: wanilia daje 1–3 wełny w kolorze runa tej owcy.
        const n = 1 + Math.floor(Math.random() * 3);
        const wool = mob.woolBlock;
        this.spawnDrop(wool, n, mob.body.pos.x, mob.body.pos.y + 0.6, mob.body.pos.z, undefined, (Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2);
        this.wearTool();
        this.unlock('shear');
        this.gainXp(1);
        Sfx.playPlace('cloth');
        this.message(n > 1 ? `Ostrzyżono owcę. ${n} wełny.` : 'Ostrzyżono owcę.');
        return;
      }
      // 2.5: już ostrzyżona owca dostaje zwykły cios – wcześniej
      // przytrzymany LPM spamował komunikatem „już ostrzyżona”.
    }
    this.attackCooldown = attackCooldown(toolId);
    const held = this.selectedStack();
    // 4.52.10 (1.21): Buzdygan – Smash attack. Premia równa liczbie bloków
    // upadku (powyżej 1,5 bloku), a trafienie kasuje nabiegły upadek, więc
    // po nim nie ma obrażeń od lądowania (jak w Java). Dokładny wzór premii
    // jest poza korpusem danych – to założenie projektu, nie zgodność 26.4.
    let smash = 0;
    if (ITEMS[toolId]?.tool === 'mace') {
      const fall = this.fallStart - this.body.pos.y;
      if (fall > 1.5) smash = Math.floor(fall);
    }
    let dmg = attackDamage(toolId, this.sprinting, sharpnessDamage(enchLevel(held, 'sharpness'))) + smash;
    // 4.52: Kara i Klątwa stawonogów dokładają płaski bonus względem rodziny celu.
    if (isUndeadMob(mob.type)) dmg += familyDamage(enchLevel(held, 'smite'));
    else if (isArthropodMob(mob.type)) dmg += familyDamage(enchLevel(held, 'bane'));
    // 2.4: napój siły dorzuca obrażenia do każdego trafienia
    if (this.hasEffect('strength')) dmg += STRENGTH_DAMAGE;
    const kb = knockbackFactor(enchLevel(held, 'knockback'));
    // 2.26: przekazujemy, kto bije – golem wie, że to gracz, i odpowiada.
    if (mob.damage(dmg, this.body.pos.x, this.body.pos.z, 'player')) {
      // 4.52.15: dopiero przy PRZYJĘTYM trafieniu kasujemy nabiegły upadek –
      // odrzucony cios (nietykalność martwego/otrząśniętego moba) nie może
      // dawać darmowego zniesienia obrażeń od lądowania (uwaga z recenzji).
      if (smash > 0) this.fallStart = this.body.pos.y;
      // 4.52: Ogień podpala trafionego moba (Blaze odporny – ignite to wie).
      const burn = fireAspectSeconds(enchLevel(held, 'fireaspect'));
      if (burn > 0) mob.ignite(burn);
      if (kb > 1) {
        mob.body.vel.x *= kb;
        mob.body.vel.z *= kb;
        mob.body.vel.y = Math.max(mob.body.vel.y, 6 * kb);
      }
      Sfx.playHurt();
      // 2.31: głos moba niesie się w przestrzeni (ciszej z oddali, z panoramą).
      Sfx.playMob(mob.type, 'hurt', mob.body.pos.x, mob.body.pos.y + mob.body.h * 0.8, mob.body.pos.z);
      this.wearTool();
      this.addExhaustion(0.1);
      // Grabież: remember the level so mobLoot() can roll extras once
      mob.bonusLoot = Math.max(mob.bonusLoot, enchLevel(held, 'looting'));
      // 1.6: krzywda mieszkańca budzi okoliczne golemy
      if (mob.type === 'villager') {
        const n = this.provokeGolems(mob.body.pos.x, mob.body.pos.z, 26, 20);
        if (n > 0) this.message(n === 1 ? 'Golem w okolicy to zauważył!' : 'Golemy w okolicy to zauważyły!');
      }
    }
  }

  /**
   * 2.14: najbliższy wrogi mob w zasięgu ręki, którego nie zasłania blok.
   * Bierzemy pełną odległość do środka ciała (mob ma szerokość), a wzrok
   * sprawdzamy promieniem od oczu – dzięki temu nie bijemy przez ścianę.
   */
  findAutoAttackTarget(maxDist: number): Mob | null {
    const p = this.body.pos;
    const eye = this.eyePos();
    const max = maxDist + 0.6;
    let best: Mob | null = null;
    let bd = max;
    for (const m of this.mobs) {
      if (m.dead || !isHostileMob(m.type)) continue;
      const tx = m.body.pos.x - eye.x;
      const ty = m.body.pos.y + m.body.h * 0.5 - eye.y;
      const tz = m.body.pos.z - eye.z;
      const len = Math.hypot(tx, ty, tz);
      if (len > max || len < 0.001) continue;
      // Inna kondygnacja (mob na dachu albo pod podłogą) – nie bijemy.
      if (Math.abs(m.body.pos.y - p.y) > 2.6) continue;
      // Fizyczna przeszkoda zatrzymuje cios, także szkło i liście.
      if (!this.clearShot(eye.x, eye.y, eye.z, tx / len, ty / len, tz / len, Math.max(0.4, len - 0.45))) continue;
      const d = Math.hypot(m.body.pos.x - p.x, m.body.pos.z - p.z);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }

  /**
   * Shared physical line of attack. DDA visits every crossed voxel and tests
   * its collision boxes, independent of opacity and frame sampling.
   */
  private clearShot(ex: number, ey: number, ez: number, dx: number, dy: number, dz: number, len: number): boolean {
    return World.prototype.raycast.call(this.world, ex, ey, ez, dx, dy, dz, len, { solidOnly: true }) === null;
  }

  /** 2.14: delikatne obracanie na dotyku w stronę celu auto-bicia. */
  private faceMobAuto(mob: Mob, dt: number) {
    const dx = mob.body.pos.x - this.body.pos.x;
    const dz = mob.body.pos.z - this.body.pos.z;
    if (Math.hypot(dx, dz) < 0.001) return;
    const want = Math.atan2(-dx, -dz);
    let diff = want - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * Math.min(1, dt * 5);
  }

  /**
   * 2.14: auto-bicie wrogich mobów. Działa w tle podczas gry: wybiera
   * najbliższego potwora w zasięgu ręki i uderza go z normalnym cooldownem
   * (te same obrażenia, zużycie narzędzia i dźwięki co ręczny atak).
   */
  autoAttackTick(dt: number) {
    if (!this.autoAttack || this.ui !== 'playing') return;
    const target = this.findAutoAttackTarget(AUTO_ATTACK_RANGE);
    if (!target) return;
    if (this.touchInput) this.faceMobAuto(target, dt);
    if (this.attackCooldown > 0) return;
    this.attackMob(target);
  }

  /** Fires an arrow when the player lets go of RMB while holding a bow. */
  private releaseBow() {
    const charge = Math.max(0.12, Math.min(1, this.bowDraw));
    this.bowDraw = -1;
    const bow = this.selectedStack();
    const power = powerFactor(enchLevel(bow, 'power'));
    const infinite = enchLevel(bow, 'infinity') > 0;
    // 4.52.11: Strzała zatrucia jest amunicją łuku; zwykłe strzały idą
    // pierwsze. Nieskończoność (jak w Java) nie dotyczy strzał efektowych.
    const plainArrows = this.inventory.countOf(I.ARROW);
    const poisonArrows = this.inventory.countOf(I.POISON_ARROW);
    if (this.mode === 'survival' && plainArrows + poisonArrows <= 0) {
      this.message('Brak strzał. Wytwórz je z krzemienia, patyka i pióra.');
      return;
    }
    const tip: 'poison' | undefined = plainArrows <= 0 && poisonArrows > 0 ? 'poison' : undefined;
    // Nieskończoność: jedna strzała w ekwipunku wystarczy na wiele wystrzałów
    if (this.mode === 'survival' && !(infinite && !tip)) this.inventory.remove(tip ? I.POISON_ARROW : I.ARROW, 1);
    const eye = this.eyePos();
    // 2.5: na dotyku strzała leci tam, gdzie celuje palec (touchAim),
    // a nie w środek ekranu – wcześniej naciąganie łuku celowało „obok”.
    const d = this.aimDir ?? this.lookDir();
    this.spawnArrow(eye.addScaledVector(d, 0.5), d, 22 + charge * 26, null, (4 + charge * 5) * power, undefined, {
      fire: enchLevel(bow, 'flame') > 0,
      punch: enchLevel(bow, 'punch'),
      tip,
    });
    Sfx.playBow();
    this.swingT = 0;
    this.wearTool();
    this.unlock('archer');
  }

  /** PPM z perłą Endu: rzut; gracz teleportuje się tam, gdzie perła spadnie (1.9). */
  private throwPearl() {
    if (this.pearlCd > 0 || this.ui === 'dead') return;
    this.pearlCd = 0.9;
    if (this.mode === 'survival') this.consumeSelected();
    if (!this.pearlGeo) this.pearlGeo = new THREE.SphereGeometry(0.1, 8, 6);
    if (!this.pearlMat) this.pearlMat = new THREE.MeshBasicMaterial({ color: 0x49d8c0 });
    const mesh = new THREE.Mesh(this.pearlGeo, this.pearlMat);
    const eye = this.eyePos();
    const d = this.aimDir ?? this.lookDir(); // 2.5: cel dotyku, nie środek ekranu
    mesh.position.copy(eye);
    this.scene.add(mesh);
    this.arrows.push({ mesh, pos: eye.clone(), vel: d.clone().multiplyScalar(24), life: 0, power: 0, from: null, pearl: true });
    Sfx.playBow();
    this.swingT = 0;
  }

  // ---------- 2.3: wędkarstwo ----------

  /** PPM z wędką: rzuca przynętę albo zwina haczyk. */
  useRod() {
    if (this.bobber) {
      this.reelRod();
      return;
    }
    if (this.ui !== 'playing') return;
    if (!this.bobberGeo) this.bobberGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    if (!this.bobberMat) this.bobberMat = new THREE.MeshBasicMaterial({ color: 0xd83a3a });
    const mesh = new THREE.Mesh(this.bobberGeo, this.bobberMat);
    const eye = this.eyePos();
    const d = this.aimDir ?? this.lookDir(); // 2.5: spławik leci pod palcem
    mesh.position.copy(eye);
    this.scene.add(mesh);
    this.bobber = {
      mesh,
      pos: eye.clone(),
      vel: d.clone().multiplyScalar(16 + (this.sprinting ? 6 : 0)),
      state: 'flying',
      wait: 0,
      biteAt: 0,
      window: 0,
    };
    Sfx.playPop();
    this.swingT = 0;
    this.wearTool();
    this.emitHud();
  }

  /** Druga wędkarstwo: branie, wyciągnięcie albo strata przynęty. */
  private reelRod() {
    const b = this.bobber;
    if (!b) return;
    if (b.state === 'bite') {
      this.landFish();
    } else if (b.state === 'water') {
      this.message('Nic nie brało. Zostaw przynętę dłużej w wodzie.');
    } else if (b.state === 'reeling') {
      return;
    } else {
      this.message('Wciągasz wędkę.');
    }
    this.pullBobberBack();
  }

  /** Wynik zakończonego haczenia. */
  private landFish() {
    const haul = rollCatch();
    if (this.mode === 'survival') this.giveOrDrop({ ...haul });
    Sfx.playPop();
    this.spawnParticles(this.body.pos.x, this.body.pos.y + 1.2, this.body.pos.z, isFishStack(haul) ? I.RAW_FISH : I.STRING, 8, 0.4);
    const howmany = haul.count > 1 ? ` ×${haul.count}` : '';
    this.message(`Złowiono: ${displayName(haul.id)}${howmany}.`);
    if (isFishStack(haul)) {
      this.fishCaught++;
      this.gainXp(3);
      this.unlock('fisher');
      if (this.fishCaught >= 5) this.unlock('angler');
    } else {
      this.gainXp(1);
    }
    this.wearTool();
  }

  /** Spławik wraca do gracza i znika w ręce. */
  private pullBobberBack() {
    const b = this.bobber;
    if (!b) return;
    b.state = 'reeling';
    this.wearTool();
  }

  private removeBobber() {
    const b = this.bobber;
    if (!b) return;
    this.scene.remove(b.mesh);
    this.bobber = null;
    this.emitHud();
  }

  /** Stan wędkarstwa na HUD. */
  fishingState(): 'idle' | 'cast' | 'waiting' | 'bite' {
    const b = this.bobber;
    if (!b) return 'idle';
    if (b.state === 'bite') return 'bite';
    if (b.state === 'water' || b.state === 'rest') return 'waiting';
    return 'cast';
  }

  /** 2.3: lot, tonięcie, branie i zmywanie przynęty. */
  private updateFishing(dt: number) {
    const b = this.bobber;
    if (!b || this.ui !== 'playing') return;
    const eye = this.eyePos();
    if (b.state === 'reeling') {
      b.vel.subVectors(eye, b.pos).normalize().multiplyScalar(26);
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);
      if (b.pos.distanceTo(eye) < 0.7) this.removeBobber();
      return;
    }
    if (b.state === 'flying' || b.state === 'rest') {
      b.vel.y -= 20 * dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);
      if (b.pos.y < 0) { this.removeBobber(); return; }
      const x = Math.floor(b.pos.x), y = Math.floor(b.pos.y), z = Math.floor(b.pos.z);
      const block = this.world.peekBlock(x, y, z);
      if (block === B.LAVA) {
        this.message('Przynęta spaliła się w lawie.');
        this.removeBobber();
        return;
      }
      if (isWater(block)) {
        b.state = 'water';
        b.pos.y = y + Math.min(0.9, waterHeight(block)) + 0.01;
        b.vel.set(0, 0, 0);
        b.wait = 0;
        b.biteAt = biteDelay();
        this.message('Przynęta w wodzie. Czekaj na brań…');
        return;
      }
      if (b.state === 'flying' && this.world.isSolid(x, y, z)) {
        b.state = 'rest';
        b.pos.y = y + 1.05;
        b.vel.set(0, 0, 0);
      }
    }
    // spławik leży w wodzie, na ziemi albo właśnie bierze
    const x = Math.floor(b.pos.x), y = Math.floor(b.pos.y), z = Math.floor(b.pos.z);
    const inWater = isWater(this.world.peekBlock(x, y, z));
    if ((b.state === 'water' || b.state === 'bite') && !inWater) {
      b.state = 'flying'; b.wait = 0; b.vel.set(0, 0, 0);
      return; // Receding water cannot leave a fishing spot hanging in midair.
    }
    b.wait += dt;
    if (b.state === 'bite') {
      b.window -= dt;
      b.mesh.position.set(b.pos.x, b.pos.y + Math.abs(Math.sin(b.window * 9)) * -0.35 + 0.1, b.pos.z);
      if (b.window <= 0) {
        this.message('Ryba uciekła z przynęty.');
        this.removeBobber();
      }
      return;
    }
    if (b.state === 'rest' && inWater) {
      b.state = 'water';
      b.pos.y = y + Math.min(0.9, waterHeight(this.world.peekBlock(x, y, z))) + 0.01;
      b.wait = 0;
      b.biteAt = biteDelay();
      this.message('Przynęta w wodzie. Czekaj na brań…');
      return;
    }
    if (b.state === 'rest') {
      b.mesh.position.set(b.pos.x, b.pos.y, b.pos.z);
      if (b.wait > PATIENCE) {
        this.message('Przynęta zgniła – wyrzuć wędkę dalej od brzegu.');
        this.removeBobber();
      }
      return;
    }
    // water
    b.pos.y = y + Math.min(0.9, waterHeight(this.world.peekBlock(x, y, z))) + 0.01 - Math.sin(b.wait * 2.2) * 0.06;
    b.mesh.position.set(b.pos.x, b.pos.y, b.pos.z);
    if (this.bobberMat) this.bobberMat.color.setHex(0xd83a3a);
    if (b.wait >= b.biteAt) {
      b.state = 'bite';
      b.window = BITE_WINDOW;
      if (this.bobberMat) this.bobberMat.color.setHex(0xf2f2f2);
      Sfx.playPop();
      this.spawnParticles(b.pos.x, b.pos.y, b.pos.z, B.WATER, 6, 0.3);
      this.message('Brań! PPM, aby zaciągnąć.');
    } else if (b.wait > PATIENCE) {
      this.message('Woda zmyła przynętę.');
      this.removeBobber();
    }
  }

  /** Perła wylądowała: gracz pojawia się w ostatnim wolnym punkcie lotu. */
  private pearlTeleport(to: THREE.Vector3) {
    if (this.ui === 'dead') return;
    const b = this.body;
    b.pos.set(to.x, to.y, to.z);
    b.vel.set(0, 0, 0);
    // podnieś pozycję, aż stopy i głowa będą w wolnych blokach
    let guard = 0;
    while (guard++ < CH && (this.world.isSolid(Math.floor(b.pos.x), Math.floor(b.pos.y), Math.floor(b.pos.z)) ||
      this.world.isSolid(Math.floor(b.pos.x), Math.floor(b.pos.y + b.h - 0.1), Math.floor(b.pos.z)))) {
      b.pos.y += 1;
    }
    this.damage(2);
    Sfx.playPortal();
    this.unlock('pearl');
    this.swingT = 1;
  }

  /** Spawns a flying arrow. `from` is the mob that shot it (null = player). */
  spawnArrow(origin: THREE.Vector3, dir: THREE.Vector3, speed: number, from: Mob | null, power: number, pvpOwner?: string, opts?: { fire?: boolean; punch?: number; tip?: 'poison' }) {
    if (this.arrows.length > 48) return;
    // 4.52.11: zatruta główka dostaje własny materiał (zielony) – geometria
    // pozostaje wspólna dla wszystkich strzał.
    let mat: THREE.Material = this.arrowMat;
    if (opts?.tip === 'poison') {
      mat = this.arrowMat.clone();
      (mat as THREE.MeshBasicMaterial).color.set(0x7fb05a);
    }
    const mesh = new THREE.Mesh(this.arrowGeo, mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.arrows.push({ mesh, pos: origin.clone(), vel: dir.clone().multiplyScalar(speed), life: 0, power, from, pvpOwner, fire: opts?.fire, punch: opts?.punch, tip: opts?.tip });
    if (!from && !pvpOwner && this.net?.sendCombat) {
      const hit = this.combatEvent('arrow', origin, dir); hit.speed = speed; hit.power = Math.min(22.5, power);
      this.net.sendPos(this.combatPosition()); this.net.sendCombat(hit);
    }
  }

  /** 4.52: płomienna kula blazego – leci prosto, rani 4 i podpala cel. */
  private spawnFireball(origin: THREE.Vector3, dir: THREE.Vector3, from: Mob | null) {
    if (this.arrows.length > 48) return;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicMaterial({ color: 0xffa030 }));
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.arrows.push({ mesh, pos: origin.clone(), vel: dir.clone().multiplyScalar(16), life: 0, power: 4, from, fire: true, fireball: true });
  }

  /** Kula ma własną geometrię i materiał – usuwamy je razem z nią. */
  private disposeShot(a: ArrowEntity) {
    if (a.fireball) {
      a.mesh.geometry.dispose();
      (a.mesh.material as THREE.Material).dispose();
      return;
    }
    // 4.52.11: strzała zatrucia – geometria wspólna, materiał klonowany.
    if (a.tip) (a.mesh.material as THREE.Material).dispose();
  }

  private updateArrows(dt: number) {
    const keep: ArrowEntity[] = [];
    for (const a of this.arrows) {
      a.life += dt;
      if (a.life > 20) { this.scene.remove(a.mesh); this.disposeShot(a); continue; }
      // 4.52: płomienna kula leci prosto – bez grawitacji.
      if (!a.fireball) a.vel.y -= 18 * dt;
      const dir = a.vel.clone().normalize();
      let travel = a.vel.length() * dt;
      let spent = false;
      let prev: THREE.Vector3 | null = null;
      while (travel > 0 && !spent) {
        const stepLen = Math.min(0.3, travel);
        travel -= stepLen;
        prev = a.pos.clone();
        a.pos.addScaledVector(dir, stepLen);
        const bx = Math.floor(a.pos.x), by = Math.floor(a.pos.y), bz = Math.floor(a.pos.z);
        const block = this.world.peekBlock(bx, by, bz);
        if (block !== B.AIR && RENDER[block] !== 2 && IS_SOLID[block]) {
          if (block === B.TARGET) this.triggerTargetBlock(bx, by, bz);
          if (a.fireball) { this.spawnParticles(a.pos.x, a.pos.y, a.pos.z, B.FIRE, 8, 0.4); Sfx.playExplosion(); }
          spent = true; break;
        }
        if (a.from || a.pvpOwner) {
          // 2.30: strzała szkieletu leci dalej, aż w coś trafi – tak jak
          // w wanilii rani też inne moby (wcześniej przelatywała przez golema
          // i mieszkańca, więc nikt nie miał za co oddać).
          let mobHit = false;
          for (const m of this.mobs) {
            if (m === a.from || m.dead) continue;
            const mb = m.body;
            const r = mb.w / 2 + 0.12;
            if (
              a.pos.x > mb.pos.x - r && a.pos.x < mb.pos.x + r &&
              a.pos.y > mb.pos.y - 0.1 && a.pos.y < mb.pos.y + mb.h + 0.1 &&
              a.pos.z > mb.pos.z - r && a.pos.z < mb.pos.z + r
            ) {
              if (a.fire) m.ignite(5);
              if (a.pvpOwner) { mobHit = spent = true; break; }
              if(this.sharedMobs) { if(!a.pvpOwner)this.sharedMobAction(m,()=>{const current=this.mobs.find(o=>o.netId===m.netId);current?.damage(a.power,a.pos.x-dir.x*2,a.pos.z-dir.z*2,a.from);});mobHit=spent=true;break; }
              if (m.damage(a.power, a.pos.x - dir.x * 2, a.pos.z - dir.z * 2, a.from)) {
                const punch = punchFactor(a.punch ?? 0);
                mb.vel.x += dir.x * 4 * punch;
                mb.vel.z += dir.z * 4 * punch;
                Sfx.playHurt();
              }
              mobHit = true;
              spent = true;
              break;
            }
          }
          if (mobHit) break;
          // Each viewer must stop the shot at an intervening player too;
          // otherwise one broadcast arrow could hurt everyone along its line.
          if (a.pvpOwner) {
            const ownDistance = playerRay(prev.toArray(), dir.toArray(), this.body.pos.toArray(), stepLen, this.body.h);
            let blocked = false;
            for (const [id, other] of this.combatPlayers) {
              if (id === a.pvpOwner || id === this.net?.id || other.d !== (this.isInNether ? 'n' : 'o') || other.alive === false || other.mode === 'creative' || performance.now() - other.seen > 2500) continue;
              const dist = playerRay(prev.toArray(), dir.toArray(), [other.x, other.y, other.z], stepLen);
              if (dist !== null && (ownDistance === null || dist < ownDistance)) { blocked = true; break; }
            }
            if (blocked) { spent = true; break; }
          }
          // hostile arrow vs player – a shield in hand parries it
          const p = this.body.pos;
          if (
            a.pos.x > p.x - 0.45 && a.pos.x < p.x + 0.45 &&
            a.pos.y > p.y - 0.1 && a.pos.y < p.y + this.body.h + 0.1 &&
            a.pos.z > p.z - 0.45 && a.pos.z < p.z + 0.45
          ) {
            if (a.pvpOwner && (this.ui === 'dead' || this.mode === 'creative' || performance.now() < this.pvpProtectedUntil)) { spent = true; break; }
            if (this.holdingShield()) {
              Sfx.playShield();
              this.wearShield(12);
              this.unlock('guardian');
            } else {
              this.damage(a.power, false, false, 'normal', a.pvpOwner ? { kind: 'pvp', attacker: this.netPlayers?.find((pl) => pl.id === a.pvpOwner)?.name ?? 'gracz' } : { kind: 'arrow', source: a.from ? mobDisplayName(a.from.type) : 'Szkielet' });
              // 4.52.9 (1.21): strzały Bagniaka zatruwają (4 s, Zatrucie I);
              // tarcza zablokowała już trafienie wyżej, więc efekt nie wchodzi.
              // 4.52.11: Strzała zatrucia (5 s) truje niezależnie od strzelca,
              // także w PvP – jak nakładka mikstury w Java.
              if (a.tip === 'poison') this.applyEffect('poison', 5, 0);
              else if (!a.pvpOwner && a.from?.type === 'bogged') this.applyEffect('poison', 4, 0);
              this.body.vel.x += dir.x * 2.5;
              this.body.vel.z += dir.z * 2.5;
            }
            spent = true;
            break;
          }
        } else {
          if (!a.pearl && this.net) for (const p of this.combatPlayers.values()) {
            if (p.d !== (this.isInNether ? 'n' : 'o') || p.alive === false || p.mode === 'creative' || performance.now() - p.seen > 2500) continue;
            if (playerRay(prev.toArray(), dir.toArray(), [p.x, p.y, p.z], stepLen) !== null) { spent = true; break; }
          }
          if (spent) break;
          // Player arrows in The End can shoot End Crystals & Ender Dragon!
          if (!a.pearl && this.isInEnd && this.dragonFight) {
            const crystal = this.dragonFight.tryHitCrystal(a.pos.x, a.pos.y, a.pos.z, 2.2);
            if (crystal) {
              this.explode(crystal.x, crystal.y, crystal.z, 3.2);
              this.message('Strzała zniszczyła Kryształ Kresu!');
              spent = true;
              break;
            }
            if (this.dragonFight.hitsDragon(a.pos.x, a.pos.y, a.pos.z, 4.8)) {
              const killed = this.dragonFight.damage(a.power);
              Sfx.playHurt();
              if (killed) {
                activateEndExitPortal(this.world);
                this.xp.add(12000);
                Sfx.playLevelUp();
                Sfx.playThunder();
                this.message('🏆 Smok Kresu został pokonany! Na środku wyspy otworzył się portal powrotny i pojawiło się Jajo Smoka (+12 000 XP)!');
                this.net?.say('🏆 Smok Kresu został pokonany!');
                this.emitHud();
              }
              spent = true;
              break;
            }
          }
          // player arrow vs mobs
          for (const m of this.mobs) {
            if (m.dead) continue;
            const mb = m.body;
            const r = mb.w / 2 + 0.12;
            if (
              a.pos.x > mb.pos.x - r && a.pos.x < mb.pos.x + r &&
              a.pos.y > mb.pos.y - 0.1 && a.pos.y < mb.pos.y + mb.h + 0.1 &&
              a.pos.z > mb.pos.z - r && a.pos.z < mb.pos.z + r
            ) {
              if (a.pearl) { spent = true; break; }
              if (a.fire) m.ignite(5);
              // 2.30: strzała gracza ma napastnika – golem wie, kto go drasnął.
              if(this.sharedMobs) {this.sharedMobAction(m,()=>{const current=this.mobs.find(o=>o.netId===m.netId);current?.damage(a.power,a.pos.x-dir.x*2,a.pos.z-dir.z*2,'player');});spent=true;break;}
              if (m.damage(a.power, a.pos.x - dir.x * 2, a.pos.z - dir.z * 2, 'player')) {
                const punch = punchFactor(a.punch ?? 0);
                mb.vel.x += dir.x * 4 * punch;
                mb.vel.z += dir.z * 4 * punch;
                mb.vel.y = Math.max(mb.vel.y, 2.5);
                Sfx.playHurt();
                Sfx.playMob(m.type, 'hurt', m.body.pos.x, m.body.pos.y + m.body.h * 0.8, m.body.pos.z);
                this.wearTool();
              }
              spent = true;
              break;
            }
          }
        }
      }
      if (spent) {
        this.scene.remove(a.mesh);
        this.disposeShot(a);
        if (a.pearl) this.pearlTeleport(prev ?? a.pos);
        else Sfx.playArrowHit();
        continue;
      }
      a.mesh.position.copy(a.pos);
      if (!a.pearl) a.mesh.lookAt(a.pos.clone().add(a.vel));
      keep.push(a);
    }
    this.arrows = keep;
  }

  tryUse() {
    if(this.mobContainerBackup)return;
    if(this.sharedBusy&&!this.sharedExecuting&&!this.mobActionBusy)return;
    const main = this.inventory.slots[this.selected];
    const off = this.inventory.offhand;
    const usable = (id: number) => !isItem(id) || ITEMS[id]?.tool === 'shovel' || id === I.SHIELD || isFood(id) || isPotion(id) || isHoe(id) ||
      USE_ITEMS.has(id);
    this.usingOffhand = !!off && (!main || !usable(main.id)) &&
      !MAIN_HAND_USE_ITEMS.has(off.id);
    try { this.tryUseHeld(); }
    finally { this.usingOffhand = false; }
  }

  private canModify(x: number, z: number): boolean {
    return !this.net?.public || !this.net.canEdit || this.net.canEdit(x, z, this.isInNether ? 'n' : 'o');
  }

  private canPlaceBuilding(
    id: number,
    x: number,
    y: number,
    z: number
  ): boolean {
    const preview = {
      peekBlock: (bx:number,by:number,bz:number) => bx===x&&by===y&&bz===z?id:this.world.peekBlock(bx,by,bz),
      hasChunk: (cx:number,cz:number) => this.world.hasChunk(cx,cz),
    };
    const bodies=[this.body,...this.mobs.filter(m=>!m.dead).map(m=>m.body)];
    const candidates=[[x,y,z],[x-1,y,z],[x+1,y,z],[x,y,z-1],[x,y,z+1]];
    for(const [bx,by,bz] of candidates) {
      const placed=bx===x&&bz===z;
      if(!placed && (!this.world.hasChunk(Math.floor(bx/CS),Math.floor(bz/CS)) || !isFence(this.world.peekBlock(bx,by,bz))))continue;
      const boxes=collisionBoxesAt(preview,bx,by,bz);
      if(!boxes || (!placed && boxes===collisionBoxesAt(this.world,bx,by,bz)))continue;
      if(bodies.some(body=> {
        for(let i=0;i<boxes.length;i+=6)if(
          body.pos.x+body.w/2>bx+boxes[i]+1e-6 && body.pos.x-body.w/2<bx+boxes[i+3]-1e-6 &&
          body.pos.y+body.h>by+boxes[i+1]+1e-6 && body.pos.y<by+boxes[i+4]-1e-6 &&
          body.pos.z+body.w/2>bz+boxes[i+2]+1e-6 && body.pos.z-body.w/2<bz+boxes[i+5]-1e-6)return true;
        return false;
      }))return false;
    }
    return true;
  }

  /** Keep outline and breaking overlay on the same exposed shape as the mesh. */
  private updateBuildingTarget(id: number, x: number, y: number, z: number) {
    const shaped = isStairs(id) || isSlab(id) || isFence(id) || isDoor(id) || isTrap(id),
      boxes = shaped ? selectionBoxesAt(this.world, x, y, z) : null;
    const key = boxes ? Array.from(boxes).join(',') : 'cube';
    if ((this.selection.userData.buildingShape ?? 'cube') === key) return;
    const geometry = shaped
      ? buildingBlockGeometry(id, boxes!, false)
      : new THREE.BoxGeometry(1, 1, 1);
    const edges = new THREE.EdgesGeometry(geometry);
    edges.scale(1.004, 1.004, 1.004);
    geometry.scale(1.006, 1.006, 1.006);
    this.selection.geometry.dispose();
    this.selection.geometry = edges;
    this.crackMesh.geometry.dispose();
    this.crackMesh.geometry = geometry;
    this.selection.userData.buildingShape = key;
  }

  /** Use the same eye/aim ray as targeting, including touch aim. */
  private placementHitY(t: { y: number; dist?: number }): number {
    const eye = this.eyePos(),
      dir = this.aimDir ?? this.lookDir();
    return Math.max(0, Math.min(1, eye.y + dir.y * (t.dist ?? 0) - t.y));
  }

  private tryUseHeld() {
    const held = this.selectedStack();
    // Only container use targets fluids; ordinary mining/placing ignores them.
    const t = this.raycastTarget(held?.id === I.BUCKET ? 'sources' : held?.id === I.BOTTLE);
    this.placeCooldown = 0.22;
    const inPlace = t && ((isFire(t.id) && (held?.id === I.WATER_BUCKET || held?.id === I.LAVA_BUCKET)) || (held?.id === I.FLINT_STEEL && (t.id === B.TNT || t.id === B.CAMPFIRE || t.id === B.CAMPFIRE_OFF)) || (ITEMS[held?.id ?? 0]?.tool === 'shovel' && t.id === B.CAMPFIRE));
    if (t && (!this.canModify(t.x, t.z) || (!inPlace && !this.canModify(t.x + t.nx, t.z + t.nz)))) { this.message('Ten teren jest chroniony działką.'); return; }
    const sneaking = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    // Mieszkaniec albo wędrujący kupiec – PPM otwiera okno handlu.
    const vt = this.findMobTarget(4.5);
    if (vt.mob && (vt.mob.type === 'villager' || vt.mob.type === 'wandering_trader') && !vt.mob.dead) {
      this.openTrade(vt.mob);
      return;
    }
    if (t && !sneaking) {
      // 4.52.7: archeologia (1.20) – szczotka odsłania podejrzany blok.
      if ((t.id === B.SUSPICIOUS_SAND || t.id === B.SUSPICIOUS_GRAVEL) && this.selectedStack()?.id === I.BRUSH) {
        this.brushSuspect(t.x, t.y, t.z, t.id);
        return;
      }
      if (t.id === B.BELL) { this.ringBell(t.x, t.y, t.z); return; }
      if (isDoor(t.id)) {
        this.toggleDoor(t.x, t.y, t.z);
        // A held touch/use button must not toggle the door shut again
        // while the player walks through. A fresh press can toggle it again.
        this.mouseRight = false;
        return;
      }
      if (isTrap(t.id)) { this.toggleTrap(t.x, t.y, t.z, t.nx, t.nz); this.mouseRight = false; return; }
      if (t.id === B.ENDER_CHEST) { this.openEnderChest(t.x, t.y, t.z); return; }
      if (isStorageBlock(t.id)) { this.openChest(t.x, t.y, t.z); return; }
      if (t.id === B.DRAGON_EGG) { this.teleportDragonEgg(t.x, t.y, t.z); return; }
      if (t.id === B.CRAFTING) { this.openInventory(true); return; }
      if (isFurnaceBlock(t.id)) { this.openFurnace(t.x, t.y, t.z); return; }
      if (t.id === B.STONECUTTER) { this.setUI('stonecutter'); return; }
      if (t.id === B.SMITHING_TABLE) { this.setUI('smithing'); return; }
      if (t.id === B.BEACON) { this.inspectBeacon(t.x, t.y, t.z); return; }
      if (t.id === B.JUKEBOX) { this.useJukebox(t.x, t.y, t.z); return; }
      if (t.id === B.ENCHANT) { this.openEnchant(t.x, t.y, t.z); return; }
      if (isBed(t.id)) { this.trySleep(t.x, t.y, t.z); return; }
      if (t.id === B.LEVER || t.id === B.LEVER_ON) { this.toggleLever(t.x, t.y, t.z); return; }
      if (t.id === B.BUTTON || t.id === B.BUTTON_ON) { this.pressButton(t.x, t.y, t.z); return; }
      if (t.id === B.NOTE_BLOCK) { this.playNoteBlock(t.x, t.y, t.z); return; }
      if (t.id === B.NETHER_PORTAL) { this.enterPortal(); return; }
      if (t.id === B.OAK_SIGN) {
        if (this.canModify(t.x, t.z)) this.openSignEditor(t.x, t.y, t.z);
        return;
      }
      // 2.3: kowadło wreszcie działa – naprawa, scalanie i nazwy przedmiotów.
      if (t.id === B.ANVIL) { this.openAnvil(t.x, t.y, t.z); return; }
      // 2.4: statyw alchemiczny – PPM otwiera kocioł, a woda leci do fiolki.
      if (t.id === B.BREWING) { this.openBrewing(t.x, t.y, t.z); return; }
    }
    // 4.52.8: torba (1.20.5) – trzymanie torby i PPM otwiera jej zawartość
    // (po interakcjach z blokami, przed mobami i przedmiotami).
    if (this.selectedStack()?.id === I.BUNDLE) {
      this.openBundle();
      return;
    }
    // Mounts & pets interaction (Horse saddle/tame/mount, Cat fish taming)
    {
      const mt = this.findMobTarget(4.5);
      const held = this.selectedStack();
      if (mt.mob && !mt.mob.dead) {
        if (mt.mob.type === 'horse' || mt.mob.type === 'camel') {
          if (held?.id === I.SADDLE && !mt.mob.saddled) {
            if (mt.mob.equipSaddle()) {
              if (this.mode === 'survival') this.consumeSelected();
              Sfx.playPop();
              this.message('Osiodłano konia! Kliknij PPM, aby go dosiąść.');
              this.swingT = 0;
              return;
            }
          }
          if (!mt.mob.tamed) {
            if (held && (held.id === I.APPLE || held.id === I.WHEAT) && this.mode === 'survival') this.consumeSelected();
            mt.mob.tame();
            Sfx.playLevelUp();
            this.message('Oswoiłeś wierzchowca! Kliknij PPM, aby na nim pojeździć (lub załóż siodło).');
            this.swingT = 0;
            return;
          }
          this.mountHorse(mt.mob);
          this.swingT = 0;
          return;
        }
        if (mt.mob.type === 'cat' && !mt.mob.tamed && (held?.id === I.RAW_FISH || held?.id === I.RAW_SALMON)) {
          if (this.mode === 'survival') this.consumeSelected();
          mt.mob.tame();
          Sfx.playEat();
          Sfx.playPop();
          this.message('Kot został oswojony! Od teraz odstrasza pobliskie Creepery.');
          this.swingT = 0;
          return;
        }
        // Right-click Shears on Sheep (Java parity: shears without hurting!)
        if (mt.mob.type === 'sheep' && held && ITEMS[held.id]?.tool === 'shears' && !mt.mob.sheared) {
          if (this.sharedMobAction(mt.mob, () => this.tryUse())) return;
          if (mt.mob.shear()) {
            const n = 1 + Math.floor(Math.random() * 3);
            this.spawnDrop(mt.mob.woolBlock, n, mt.mob.body.pos.x, mt.mob.body.pos.y + 0.6, mt.mob.body.pos.z, undefined, (Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2);
            this.wearTool();
            this.unlock('shear');
            this.gainXp(1);
            Sfx.playPlace('cloth');
            this.message(n > 1 ? `Ostrzyżono owcę. ${n} wełny.` : 'Ostrzyżono owcę.');
            this.swingT = 0;
            return;
          }
        }
        // Right-click empty Bucket on Cow -> Milk Bucket
        if (mt.mob.type === 'cow' && held?.id === I.BUCKET) {
          if (this.mode === 'survival' && !this.exchangeContainer(I.MILK_BUCKET)) {
            this.message('Brak miejsca na wiadro mleka.'); return;
          }
          if (this.mode === 'creative') this.setSelectedStack({ id: I.MILK_BUCKET, count: 1 });
          Sfx.playSplash();
          this.message('Wydojono krowę — otrzymano wiadro mleka.');
          this.updateHand();
          this.emitHud();
          this.swingT = 0;
          return;
        }
        // Right-click breed food on Cow / Sheep / Pig / Chicken
        if (held && this.tryBreedAnimal(mt.mob, held)) return;
      }
    }
    // Right-click a nearby Minecart to mount it
    if (!this.ridingCart && this.minecarts?.length) {
      const eye = this.eyePos();
      const d = this.aimDir ?? this.lookDir();
      for (const cart of this.minecarts) {
        const toCart = new THREE.Vector3(cart.x - eye.x, cart.y + 0.45 - eye.y, cart.z - eye.z);
        const dist = toCart.length();
        if (dist < 4.2 && toCart.normalize().dot(d) > 0.88) {
          this.mountMinecart(cart);
          this.swingT = 0;
          return;
        }
      }
    }
    // 4.52.1: PPM w łódkę – wsiadasz (nawet z łódką w ręce).
    if (!this.ridingBoat && this.boats?.length) {
      const eye = this.eyePos();
      const d = this.aimDir ?? this.lookDir();
      for (const boat of this.boats) {
        const toBoat = new THREE.Vector3(boat.x - eye.x, boat.y + 0.45 - eye.y, boat.z - eye.z);
        const dist = toBoat.length();
        if (dist < 4.2 && toBoat.normalize().dot(d) > 0.88) {
          this.mountBoat(boat);
          this.swingT = 0;
          return;
        }
      }
    }
    const s = this.selectedStack();
    if (!s) return;
    if (s.id === I.MINECART && t && isRail(t.id)) {
      this.spawnMinecart(t.x, t.y, t.z);
      if (this.mode === 'survival') this.consumeSelected();
      Sfx.playPlace('metal', t.x + 0.5, t.y + 0.5, t.z + 0.5);
      this.swingT = 0;
      return;
    }
    // 4.52.1: łódka kładzie się na wodzie albo na lądzie – sama wypłynie na lustro.
    if (s.id === I.BOAT && t && (isWater(t.id) || IS_SOLID[t.id])) {
      this.spawnBoat(t.x, t.y, t.z);
      if (this.mode === 'survival') this.consumeSelected();
      Sfx.playPlace('wood', t.x + 0.5, t.y + 0.5, t.z + 0.5);
      this.swingT = 0;
      return;
    }
    if (s.id === I.FIREWORK_ROCKET) { this.useFireworkRocket(); return; }
    if (s.id === I.SNOWBALL) { this.throwCustomProjectile('snowball'); return; }
    if (s.id === I.EGG) { this.throwCustomProjectile('egg'); return; }
    if (s.id === I.CROSSBOW) { this.useCrossbow(s); return; }
    if (s.id === I.TRIDENT) { this.throwTrident(s); return; }
    if (s.id === I.MILK_BUCKET) { this.drinkMilk(s); return; }
    // 2.4: fiolka nad wodą staje się fiolką z wodą (źródło wody zostaje).
    if (s.id === I.BOTTLE && t && isWater(t.id)) {
      if (this.mode === 'survival' && !this.exchangeContainer(I.WATER_BOTTLE)) {
        this.message('Brak miejsca na fiolkę z wodą.'); return;
      }
      if (this.mode === 'creative') this.setSelectedStack({ id: I.WATER_BOTTLE, count: 1 });
      Sfx.playSplash();
      this.message('Napełniono fiolkę wodą.');
      this.updateHand();
      this.emitHud();
      this.swingT = 0;
      return;
    }
    if (t && s.id === I.FLINT_STEEL) {
      if(t.id===B.TNT&&this.sharedMobs&&!this.sharedExecuting){void this.performSharedMobAction(mobRegionKey(this.isInNether?'n':'o',Math.floor(t.x/128),Math.floor(t.z/128)),()=>this.tryUse());return;}
      let used = false;
      if (t.id === B.TNT) {
        if (this.net?.city || this.world.city) { this.message('TNT jest wyłączone w Mieście, aby chronić budowle.'); return; }
        used = this.igniteTNT(t.x, t.y, t.z, 4, 'player');
        if (used) this.unlock('boom');
      } else if (t.id === B.CAMPFIRE_OFF) {
        this.world.setBlock(t.x,t.y,t.z,B.CAMPFIRE);
        used = this.world.peekBlock(t.x,t.y,t.z) === B.CAMPFIRE;
      } else if (t.id !== B.CAMPFIRE && !isFire(t.id)) {
        const x=t.x+t.nx,y=t.y+t.ny,z=t.z+t.nz;
        if (tryLightPortalAt(this.world,x,y,z,(px,pz)=>this.canModify(px,pz))) {
          used = true;
          this.message('Portal do Netheru został aktywowany!'); this.unlock('portal');
        } else used = lightFire(this.world,x,y,z);
      }
      if (used) { Sfx.playIgnite(t.x+.5,t.y+.5,t.z+.5); this.wearTool(); this.swingT=0; }
      return;
    }
    if (t?.id === B.CAMPFIRE && ITEMS[s.id]?.tool === 'shovel') {
      this.world.setBlock(t.x,t.y,t.z,B.CAMPFIRE_OFF);
      if (this.world.peekBlock(t.x,t.y,t.z) === B.CAMPFIRE_OFF) {
        Sfx.playExtinguish(t.x+.5,t.y+.5,t.z+.5); this.wearTool(); this.swingT=0;
      }
      return;
    }
    if (t && t.id === B.CAMPFIRE && this.cookOnCampfire(s)) return;
    // Taming uses bones, not food. Target selection also enforces reach/occlusion.
    if (s.id === I.BONE) {
      const wt = this.findMobTarget(4.5);
      if (wt.mob && wt.mob.type === 'wolf' && !wt.mob.tamed && !wt.mob.dead) {
        if(this.sharedMobAction(wt.mob,()=>this.tryUse()))return;
        if (this.mode === 'survival') this.consumeSelected();
        wt.mob.tame();
        Sfx.playEat();
        Sfx.playPop();
        this.message('Wilk przyjął kość i od tej pory jest posłuszny.');
        this.unlock('wolf');
        this.swingT = 0;
        return;
      }
    }
    if (s.id === I.BOW) {
      // holding RMB keeps drawing; only a fresh press starts a new draw
      if (this.bowDraw < 0) this.bowDraw = 0.0001;
      this.swingT = 0;
      return;
    }
    // 2.3: wędka rzuca lub zwina przynętę, lorneta przybliża (trzymana w PPM).
    if (s.id === I.FISHING_ROD) { this.useRod(); return; }
    // 2.3: bez przytrzymania (telefon) lorneta działa jak przełącznik.
    if (s.id === I.SPYGLASS) { this.zooming = this.touchInput ? !this.zooming : true; return; }
    if (s.id === I.ENDER_PEARL) {
      this.throwPearl();
      return;
    }
    if (s.id === I.EYE_OF_ENDER) {
      if (t && t.id === B.END_PORTAL_FRAME) {
        if (!this.canModify(t.x, t.z)) return;
        this.world.setBlock(t.x, t.y, t.z, B.END_PORTAL_FRAME_EYE);
        this.onBlockChanged(t.x, t.y, t.z);
        if (this.mode === 'survival') this.consumeSelected();
        Sfx.playLevelUp();
        this.swingT = 0;
        if (tryActivateEndPortal(this.world, t.x, t.y, t.z)) {
          Sfx.playThunder();
          this.message('Portal Kresu został otwarty! Wskocz do środka, aby zmierzyć się ze Smokiem Kresu!');
        } else {
          this.message('Włożono Oko Kresu do ramy portalu.');
        }
        return;
      }
      this.launchEyeOfEnder();
      this.swingT = 0;
      return;
    }
    if (s.id === I.REDSTONE && t) {
      const rx = t.x + t.nx, ry = t.y + t.ny, rz = t.z + t.nz;
      if (ry > 0 && ry < CH && this.world.getBlock(rx, ry, rz) === B.AIR && IS_SOLID[this.world.getBlock(rx, ry - 1, rz)] && this.canModify(rx, rz)) {
        this.world.setBlock(rx, ry, rz, B.REDSTONE_WIRE);
        this.onBlockChanged(rx, ry, rz);
        Sfx.playPlace('stone', rx + 0.5, ry + 0.1, rz + 0.5);
        this.swingT = 0;
        if (this.mode === 'survival') this.consumeSelected();
      }
      return;
    }
    if (isFood(s.id)) { this.tryEat(s); return; }
    // 2.4: fiolki pije się dokładnie tak jak jedzenie – PPM w powietrzu.
    if (isPotion(s.id) || s.id === I.WATER_BOTTLE) { this.drinkPotion(s); return; }
    if (!t) return;
    if (isHoe(s.id) && this.tryTill(t)) return;
    if (this.tryMakePath(t)) return;
    if (s.id === I.SEEDS && this.tryPlant(t, s)) return;
    if (s.id === I.BUCKET || s.id === I.WATER_BUCKET || s.id === I.LAVA_BUCKET) {
      this.tryBucket(t, s);
      return;
    }
    if (isItem(s.id) || !BLOCKS[s.id]) return;
    // 2.3: schody i płyty potrafią zmienić to, co faktycznie zostanie postawione.
    let placeId: number | undefined;
    let px = t.x + t.nx, py = t.y + t.ny, pz = t.z + t.nz;
    if (RENDER[t.id] === 1) { px = t.x; py = t.y; pz = t.z; }
    const mergeTarget=isSlab(s.id)&&isSlab(t.id)&&!isSlabDouble(t.id)&&slabBase(s.id)===slabBase(t.id)&&
      (isSlabTop(t.id)?t.ny<0||(t.ny===0&&this.placementHitY(t)<=.5):t.ny>0||(t.ny===0&&this.placementHitY(t)>.5));
    if(mergeTarget){px=t.x;py=t.y;pz=t.z;}
    if (py < 0 || py >= CH) return;
    const cur = this.world.getBlock(px, py, pz);
    const mergeSlab=isSlab(s.id)&&isSlab(cur)&&!isSlabDouble(cur)&&slabBase(s.id)===slabBase(cur)&&
      (mergeTarget||(isSlabTop(cur)?t.ny>0||(t.ny===0&&this.placementHitY(t)<=.5):t.ny<0||(t.ny===0&&this.placementHitY(t)>.5)));
    if (cur !== B.AIR && RENDER[cur] !== 2 && RENDER[cur] !== 1 && !mergeSlab) return;
    const id = s.id;
    if (IS_SOLID[id] && !isStairs(id) && !isSlab(id) && !isFence(id) && !isTrap(id)) {
      const b = this.body;
      if (aabbIntersectsBlock(b.pos.x, b.pos.y, b.pos.z, b.w, b.h, px, py, pz)) return;
      for (const m of this.mobs) if (!m.dead && aabbIntersectsBlock(m.body.pos.x, m.body.pos.y, m.body.pos.z, m.body.w, m.body.h, px, py, pz)) return;
    }
    if (id === B.WATER || id === B.LAVA) {
      const below = this.world.getBlock(px, py - 1, pz);
      const around = [this.world.getBlock(px + 1, py, pz), this.world.getBlock(px - 1, py, pz), this.world.getBlock(px, py, pz + 1), this.world.getBlock(px, py, pz - 1)];
      if (!IS_SOLID[below] && !around.some((n) => IS_SOLID[n])) return;
    }
    const below = this.world.getBlock(px, py - 1, pz);
    if (id === B.SAPLING || id === B.BIRCH_SAPLING || id === B.CHERRY_SAPLING) {
      if (below !== B.GRASS && below !== B.DIRT && !isFarmland(below)) return;
    } else if (id === B.CROP0 || id === B.CROP1 || id === B.CROP2 || id === B.CROP3) {
      if (!isFarmland(below)) return;
    } else if (id === B.TORCH || id === B.REDSTONE_TORCH) {
      const attached = this.world.getBlock(px - t.nx, py - t.ny, pz - t.nz);
      if (!IS_SOLID[attached] && !IS_SOLID[below]) return;
    } else if (id === B.LEVER || id === B.BUTTON || id === B.REDSTONE_TORCH || id === B.REDSTONE_TORCH_OFF) {
      const attached = this.world.getBlock(px - t.nx, py - t.ny, pz - t.nz);
      if (!IS_SOLID[attached]) { this.message('Dźwignia/przycisk musi być na solidnej ścianie.'); return; }
    } else if (RENDER[id] === 6) {
      if (!IS_SOLID[below]) { this.message('Tory kładzie się na solidnym podłożu.'); return; }
      const direction = this.lookDir();
      placeId = railPlacement(id, direction.x, direction.z);
    } else if (isStairs(id)) {
      // The high half rises in the viewing direction, as in Java.
      const dir = this.lookDir();
      const placed = stairsId(id,facingFromNormal(dir.x, dir.z),upperHalf(t.ny,this.placementHitY(t)));
      if (!BLOCKS[placed]) return;
      placeId = placed;
    } else if (isSlab(id)) {
      // Clicking an underside places an upper half; side hits use ray height.
      // Matching halves form a double slab, preserving its two-item loot.
      const base = slabBase(id);
      const isTop = upperHalf(t.ny,this.placementHitY(t));
      const existing = this.world.getBlock(px, py, pz);
      if (existing === base || existing === base + 1) placeId = slabDouble(base);
      else placeId = isTop ? base + 1 : base;
    } else if (isPiston(id)) {
      // piston facing toward player (place facing opposite to look)
      // for simplicity store facing in block id? We use same id but remember direction via placement normal
      // future: directional pistons – for now just place
    } else if (id === B.CACTUS) {
      // 2.21: waniliowy kaktus rośnie tylko na piasku i nie lubi sąsiadów.
      if (below !== B.SAND && below !== B.CACTUS) {
        this.message('Kaktus rośnie tylko na piasku.');
        return;
      }
      if (below === B.SAND) {
        const around = [this.world.getBlock(px + 1, py, pz), this.world.getBlock(px - 1, py, pz), this.world.getBlock(px, py, pz + 1), this.world.getBlock(px, py, pz - 1)];
        if (around.some((n) => IS_SOLID[n] || RENDER[n] === 1)) {
          this.message('Kaktus nie może stać tuż przy innym bloku.');
          return;
        }
      }
    } else if (id === B.SUGARCANE) {
      if (below !== B.GRASS && below !== B.DIRT && below !== B.SAND && below !== B.SUGARCANE) {
        this.message('Trzcina rośnie na trawie, ziemi lub piasku.');
        return;
      }
      // only the base of a stack needs water, like in the classic game
      if (below !== B.SUGARCANE && !this.waterNear(px, py, pz)) {
        this.message('Trzcyna chce wody w pobliżu.');
        return;
      }
    } else if (id === B.BAMBOO) {
      // 4.52.3: bambus (1.14) – rośnie na trawie, ziemi, piasku i mchu
      // BEZ wymogu wody (inaczej niż trzcina).
      if (below !== B.GRASS && below !== B.DIRT && below !== B.SAND && below !== B.MOSS_BLOCK && below !== B.BAMBOO) {
        this.message('Bambus rośnie na trawie, ziemi, piasku lub mchu.');
        return;
      }
    } else if (id === B.LILY_PAD) {
      // 2.21: lilia rośnie tylko na tafli wody, jak w wanilii.
      if (!isWater(below) && below !== B.ICE) { this.message('Lilię kładzie się na wodzie.'); return; }
    } else if (isBed(id)) {
      if (!this.placeBed(px, py, pz)) return;
      Sfx.playPlace('cloth');
      this.swingT = 0;
      this.consumeSelected();
      this.unlock('home');
      return;
    } else if (isDoor(id)) {
      if (!this.placeDoor(px, py, pz, t.nx, t.ny, t.nz)) return;
      Sfx.playPlace('wood');
      this.swingT = 0;
      this.consumeSelected();
      this.unlock('home');
      return;
    } else if (isLadder(id)) {
      if (t.ny !== 0) { this.message('Drabina musi wisieć na ścianie.'); return; }
      const face = facingFromNormal(-t.nx, -t.nz);
      this.world.setBlock(px, py, pz, B.LADDER_N + face);
      Sfx.playPlace('wood');
      this.swingT = 0;
      this.consumeSelected();
      return;
    } else if (isTrap(id)) {
      const dir = this.lookDir();
      const face = t.ny === 0 ? facingFromNormal(-t.nx, -t.nz) : facingFromNormal(dir.x, dir.z);
      const placed = trapIdFor(face, t.ny < 0 || (t.ny === 0 && this.placementHitY(t) > 0.5));
      if (!this.canPlaceBuilding(placed, px, py, pz)) return;
      this.world.setBlock(px, py, pz, placed);
      this.onBlockChanged(px, py, pz);
      Sfx.playPlace('wood');
      this.swingT = 0;
      this.consumeSelected();
      return;
    } else if (isFurnace(id)) {
      placeId = furnaceIdFor(furnaceFacingForYaw(this.yaw));
    } else if (id === B.CHEST) {
      // 2.32: przód skrzyni patrzy w stronę gracza (jak `getStateForPlacement`).
      this.unlock('stash');
      this.world.setBlock(px, py, pz, chestIdFor(
        chestFacingTowards(this.body.pos.x - (px + 0.5), this.body.pos.z - (pz + 0.5)), false));
      this.swingT = 0;
      this.consumeSelected();
      Sfx.playPlace('wood', px + 0.5, py + 0.5, pz + 0.5);
      this.fallGravity(px, py, pz);
      this.onBlockChanged(px, py, pz);
      return;
    } else if (RENDER[id] === 1) {
      if (below !== B.GRASS && below !== B.DIRT && below !== B.SNOW && !isFarmland(below)) return;
    }
    const finalId = placeId ?? id;
    if (!this.canPlaceBuilding(finalId,px,py,pz)) return;
    const heldBeforePlace = this.selectedStack();
    const shulkerContents = finalId === B.SHULKER_BOX && heldBeforePlace?.shulker ? heldBeforePlace.shulker.map((st) => (st ? copyStack(st) : null)) : null;
    this.world.setBlock(px, py, pz, finalId);
    if (finalId === B.SHULKER_BOX && shulkerContents) {
      const ck = this.cKey(px, py, pz);
      const ch = emptyChest(px, py, pz);
      ch.dim = this.isInNether ? 1 : 0;
      for (let si = 0; si < Math.min(27, shulkerContents.length); si++) ch.slots[si] = shulkerContents[si];
      this.chests.set(ck, ch);
    }
    if (finalId === B.PISTON || finalId === B.STICKY_PISTON || finalId === B.DISPENSER || finalId === B.OBSERVER) {
      // Directional redstone blocks face toward the player (vertical up/down when looking steeply, else horizontal)
      const dir = this.lookDir();
      let pDir: [number, number, number];
      if (Math.abs(dir.y) > 0.65) pDir = [0, dir.y < 0 ? 1 : -1, 0];
      else if (Math.abs(dir.x) > Math.abs(dir.z)) pDir = [dir.x > 0 ? -1 : 1, 0, 0];
      else pDir = [0, 0, dir.z > 0 ? -1 : 1];
      if (finalId === B.PISTON || finalId === B.STICKY_PISTON) this.pistonDirs.set(`${px},${py},${pz}`, pDir);
      else if (finalId === B.DISPENSER) this.dispenserDirs.set(`${px},${py},${pz}`, pDir);
      else if (finalId === B.OBSERVER) this.observerDirs.set(`${px},${py},${pz}`, pDir);
    }
    // 2.25: sypki blok postawiony w powietrzu od razu zaczyna spadać.
    this.fallGravity(px, py, pz);
    // redstone update
    this.onBlockChanged(px, py, pz);
    if (finalId === B.SAPLING || finalId === B.BIRCH_SAPLING || finalId === B.CHERRY_SAPLING || finalId === B.SUGARCANE || finalId === B.BAMBOO || (finalId >= B.CROP0 && finalId <= B.CROP2)) this.growables.set(`${px},${py},${pz}`, performance.now());
    if (finalId === B.TORCH || finalId === B.REDSTONE_TORCH) this.unlock('torch');
    if (finalId === B.NETHER_BRICKS || finalId === B.QUARTZ_BLOCK) this.unlock('nether');
    Sfx.playPlace(BLOCKS[finalId].sound, px + 0.5, py + 0.5, pz + 0.5);
    this.swingT = 0;
    this.consumeSelected();
    if (finalId === B.OAK_SIGN) this.openSignEditor(px, py, pz);
  }

  pickBlock() {
    if (!this.target || isFire(this.target.id)) return;
    const id = buildingItem(railBase(this.target.id));
    const hot = this.inventory.slots.findIndex((s, i) => i < 9 && s && s.id === id);
    if (hot >= 0) { this.selected = hot; this.emitHud(); return; }
    // 2.3: ŚPM działa też dla przedmiotu leżącego poza paskiem – przenosimy
    // go w wybrany slot, zamiast cicho nic nie robić.
    const any = this.inventory.slots.findIndex((s) => s && s.id === id);
    if (any >= 0) {
      const held = this.inventory.slots[this.selected];
      this.inventory.slots[this.selected] = this.inventory.slots[any];
      this.inventory.slots[any] = held;
      this.updateHand();
      this.emitHud();
      return;
    }
    if (this.mode === 'creative') {
      this.inventory.slots[this.selected] = { id, count: 64 };
      this.updateHand();
      this.emitHud();
    }
  }

  /** All explicit discards travel forward, including drops from inventory UI. */
  private discardStack(s: Stack, count: number) {
    const e = this.eyePos(), d = this.lookDir();
    this.spawnDrop(s.id, count, e.x + d.x * 0.6, e.y + d.y * 0.4, e.z + d.z * 0.6,
      s.dur, d.x * 4, 2, d.z * 4, s.ench, s.name, undefined, 2);
  }

  /** 2.5: `whole` = wyrzuca cały stos (Ctrl+Q), domyślnie jeden przedmiot. */
  dropItem(whole = false) {
    if (this.sharedContainerAction(() => { this.dropItem(whole); })) return;
    const s = this.selectedStack();
    if (!s) return;
    const n = whole ? s.count : 1;
    if (this.mode === 'survival') {
      this.discardStack(s, n);
      s.count -= n;
      if (s.count <= 0) this.setSelectedStack(null);
    } else {
      this.discardStack(s, n);
      this.inventory.slots[this.selected] = null;
    }
    this.emitHud();
  }

  // Make sand/gravel fall
  /**
   * 2.25: natychmiastowe osiadanie kolumny. Używane dla bloków daleko od
   * gracza (nikt tego nie widzi) i przez stare wywołania `settle`.
   * Zwraca liczbę przesuniętych bloków.
   */
  settle(x: number, y: number, z: number): number {
    return this.fallColumn(x, y, z, false);
  }

  /**
   * 2.25: opada cała kolumna sypkiego materiału naraz – piasek na piasku
   * spada razem, a nie po jednym bloku na klatkę. `animate` włącza widoczne
   * klocki (blisko gracza); bez niego bloki przeskakują od razu.
   */
  private fallColumn(x: number, y: number, z: number, animate: boolean): number {
    const ids: number[] = [];
    let top = y;
    while (ids.length < 384 && isFallingBlock(this.world.getBlock(x, top, z))) {
      ids.push(this.world.getBlock(x, top, z));
      top++;
    }
    if (!ids.length) return 0;
    const path = fallPath(this.world, x, y, z);
    const shatter = isFallBreaker(this.world.getBlock(x, path.to - 1, z));
    if (path.to === y && !shatter) return 0; // ma podparcie
    for (const [cx, cy, cz] of path.crush) this.crushBlock(cx, cy, cz);
    for (let i = 0; i < ids.length; i++) this.world.setBlock(x, y + i, z, B.AIR);
    for (let i = 0; i < ids.length; i++) {
      const target = path.to + (shatter ? 0 : i);
      if (animate && this.falling.length < 64) this.spawnFalling(x, y + i, z, ids[i], target);
      else if (shatter) this.spawnDrop(ids[i], 1, x + 0.5, target + 0.1, z + 0.5);
      else this.world.setBlock(x, target, z, ids[i]);
    }
    return ids.length;
  }

  /** Drobiazg zmiażdżony przez spadający blok – znika i wypada jako przedmiot. */
  private crushBlock(x: number, y: number, z: number) {
    const id = this.world.getBlock(x, y, z);
    if (id === B.AIR) return;
    this.world.setBlock(x, y, z, B.AIR);
    this.spawnParticles(x + 0.5, y + 0.4, z + 0.5, id, 4, 0.2);
    if (this.mode !== 'survival') return;
    for (const d of blockDrops(id, this.selectedStack()?.id ?? 0, {})) {
      this.spawnDrop(d.id, d.count, x + 0.5, y + 0.3, z + 0.5);
    }
  }

  /** Widoczny spadający klocek (blisko gracza). */
  private spawnFalling(x: number, y: number, z: number, id: number, landY: number) {
    let geo = this.dropGeos.get(id);
    if (!geo) { geo = blockGeometry(id); this.dropGeos.set(id, geo); }
    const mesh = new THREE.Mesh(geo, this.dropMat);
    // `pos` to DOLNA krawędź klocka, a siatka jest wyśrodkowana – bez +0,5
    // klocek leciałby pół bloku pod docelowym miejscem.
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.scene.add(mesh);
    this.falling.push({ mesh, pos: new THREE.Vector3(x + 0.5, y, z + 0.5), vel: 0, id, x, z, landY });
  }

  /**
   * Sand and gravel fall. Close to the player the column becomes visible
   * tumbling blocks; further away it is resolved instantly (nobody can see it).
   */
  fallGravity(x: number, y: number, z: number) {
    const fid = this.world.getBlock(x, y, z);
    // 4.52.3: rusztowanie bez podparcia spada całą połączoną siecią (1.14).
    if (fid === B.SCAFFOLDING) {
      if (!scaffoldingSupported(this.world, x, y, z)) this.fallScaffolding(x, y, z);
      return;
    }
    if (!isFallingBlock(fid)) return;
    const dx = x + 0.5 - this.body.pos.x, dz = z + 0.5 - this.body.pos.z;
    const near = Math.hypot(dx, dz) < 40 && Math.abs(y - this.body.pos.y) < 22;
    this.fallColumn(x, y, z, near);
  }

  /**
   * 4.52.3: cała niepodparta sieć rusztowania osiada jak sypki blok (1.14).
   * Komórki spadają kolumnami od dołu, żeby wieża nie układała się w powietrzu.
   */
  private fallScaffolding(x: number, y: number, z: number) {
    // Zbiór połączonej sieci (BFS po6 kierunkach od punktu wyjścia).
    const cells: [number, number, number][] = [];
    const seen = new Set<string>([`${x},${y},${z}`]);
    const stack: [number, number, number][] = [[x, y, z]];
    while (stack.length) {
      const [cx, cy, cz] = stack.pop()!;
      cells.push([cx, cy, cz]);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        const nz = cz + dz;
        const k = `${nx},${ny},${nz}`;
        if (this.world.getBlock(nx, ny, nz) === B.SCAFFOLDING && !seen.has(k)) {
          seen.add(k);
          stack.push([nx, ny, nz]);
        }
      }
    }
    const bad = cells.filter(([cx, cy, cz]) => !scaffoldingSupported(this.world, cx, cy, cz));
    if (!bad.length) return;
    const near = Math.hypot(x + 0.5 - this.body.pos.x, z + 0.5 - this.body.pos.z) < 40
      && Math.abs(y - this.body.pos.y) < 22;
    // Kolumnami (x,z), od najniższej komórki – jak filar piasku.
    const cols = new Map<string, [number, number, number][]>();
    for (const c of bad) {
      const k = `${c[0]},${c[2]}`;
      const list = cols.get(k) ?? [];
      list.push(c);
      cols.set(k, list);
    }
    for (const list of cols.values()) {
      list.sort((a, b) => a[1] - b[1]);
      const [bx, , bz] = list[0];
      const path = fallPath(this.world, bx, list[0][1], bz);
      for (let i = 0; i < list.length; i++) {
        const [cx, cy, cz] = list[i];
        this.world.setBlock(cx, cy, cz, B.AIR);
        let target = path.to + i;
        // Nie wsadzamy rusztowania w twardy blok nad miejscem lądowania.
        while (target < 319 && !isPassableForFall(this.world.getBlock(cx, target, cz))) target++;
        if (near && this.falling.length < 64) this.spawnFalling(cx, cy, cz, B.SCAFFOLDING, target);
        else this.world.setBlock(cx, target, cz, B.SCAFFOLDING);
      }
    }
  }

  private updateFalling(dt: number) {
    if (!this.falling.length) return;
    const keep: FallingBlock[] = [];
    for (const f of this.falling) {
      f.vel = Math.min(30, f.vel + 26 * dt);
      const ny = f.pos.y - f.vel * dt;
      // Recheck the swept path: a torch can be placed AFTER the column began
      // falling. Its destination cannot be frozen at the instant of mining.
      let shattered = false;
      for (let y = Math.floor(f.pos.y); y >= Math.max(0, Math.floor(ny) - 1); y--) {
        if (isFallBreaker(this.world.getBlock(f.x, y, f.z)) && ny <= y + 1) {
          this.scene.remove(f.mesh);
          this.spawnDrop(f.id, 1, f.x + 0.5, y + 1.1, f.z + 0.5);
          shattered = true; break;
        }
        const block = this.world.getBlock(f.x, y, f.z);
        if (ny <= y + 1 && !isPassableForFall(block)) {
          if (isCrushable(block)) this.crushBlock(f.x, y, f.z);
          else { f.landY = y + 1; break; }
        }
      }
      if (shattered) continue;
      if (ny <= f.landY) {
        // The original support (including a torch) may have been removed.
        // Recompute only near landing, rather than scanning to the ground
        // for every airborne entity on every frame.
        f.landY = fallPath(this.world, f.x, Math.max(0, Math.ceil(f.pos.y)), f.z).to;
        if (ny <= f.landY) {
          this.scene.remove(f.mesh);
          this.landFalling(f);
          continue;
        }
      }
      f.pos.y = ny;
      f.mesh.position.set(f.pos.x, f.pos.y + 0.5, f.pos.z);
      keep.push(f);
    }
    this.falling = keep;
  }

  /** Osiadanie klocka: postawienie bloku, kurz, obrażenia i kaskada wyżej. */
  private landFalling(f: FallingBlock) {
    const { x, z, id } = f;
    // Kratka docelowa mogła zostać zajęta, gdy blok leciał (np. gracz coś
    // postawił) – wtedy blok osypuje się na pierwszą wolną kratkę wyżej.
    let target = f.landY;
    if (isFallBreaker(this.world.getBlock(x, target - 1, z))) {
      this.spawnDrop(id, 1, x + 0.5, target + 0.1, z + 0.5);
      return;
    }
    while (target < CH - 1 && !isPassableForFall(this.world.getBlock(x, target, z))) target++;
    this.world.setBlock(x, target, z, id);
    Sfx.playPlace(BLOCKS[id].sound);
    this.spawnParticles(x + 0.5, target + 0.1, z + 0.5, id, 8, 0.25);
    // blok spadający na głowę boli (jak w wanilii)
    if (this.mode === 'survival' && this.ui !== 'dead') {
      const p = this.body.pos;
      const overlap = Math.abs(x + 0.5 - p.x) < 0.9 && Math.abs(z + 0.5 - p.z) < 0.9 &&
        p.y < target + 1 && p.y + this.body.h > target;
      if (overlap) this.damage(2);
    }
    // to, co leżało na spadającym bloku, też mogło stracić podparcie
    this.fallGravity(x, target + 1, z);
  }

  /**
   * Minecraft-style leaf decay: after a log is gone, every leaf farther than
   * four blocks from the nearest remaining log falls apart.
   */
  private decayLeaves(x: number, y: number, z: number) {
    const seen = new Set<string>([`${x},${y},${z}`]);
    let frontier: [number, number, number][] = [[x, y, z]];
    for (let dist = 0; dist < 4 && frontier.length; dist++) {
      const next: [number, number, number][] = [];
      for (const [cx, cy, cz] of frontier) {
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          if (dx === 0 && dy === 0 && dz === 0) continue;
          const nx = cx + dx, ny = cy + dy, nz = cz + dz;
          const k = `${nx},${ny},${nz}`;
          if (seen.has(k)) continue;
          seen.add(k);
          const id = this.world.peekBlock(nx, ny, nz);
          if (id === B.LOG || id === B.BIRCH_LOG || id === B.ACACIA_LOG) next.push([nx, ny, nz]);
          else if (id === B.LEAVES || id === B.BIRCH_LEAVES || id === B.ACACIA_LEAVES || id === B.JUNGLE_LEAVES) {
            next.push([nx, ny, nz]);
            this.leafDecay.push({ x: nx, y: ny, z: nz, t: 0.25 + Math.random() * 0.9 });
          }
        }
      }
      frontier = next;
    }
  }

  private updateLeafDecay(dt: number) {
    if (!this.leafDecay.length) return;
    const keep: typeof this.leafDecay = [];
    for (const l of this.leafDecay) {
      l.t -= dt;
      if (l.t > 0) { keep.push(l); continue; }
      const id = this.world.peekBlock(l.x, l.y, l.z);
      if (id !== B.LEAVES && id !== B.BIRCH_LEAVES && id !== B.ACACIA_LEAVES && id !== B.JUNGLE_LEAVES) continue;
      this.world.setBlock(l.x, l.y, l.z, B.AIR);
      this.spawnParticles(l.x + 0.5, l.y + 0.5, l.z + 0.5, id, 6, 0.2);
      if (this.mode === 'survival') {
        for (const drop of blockDrops(id, 0)) this.spawnDrop(drop.id, drop.count, l.x + 0.5, l.y + 0.4, l.z + 0.5);
      }
    }
    this.leafDecay = keep;
  }

  breakBlock(x: number, y: number, z: number, silent = false) {
    if(this.mobContainerBackup&&!this.mobSimulating)return false;
    if (y < 0 || y >= CH || !this.canModify(x, z)) return false;
    const id = this.world.getBlock(x, y, z);
    if (id === B.AIR || !BLOCKS[id] || (BLOCKS[id].hardness < 0 && this.mode !== 'creative') || (this.world.city && y === 0)) return false;
    if (isFire(id)) {
      this.world.setBlock(x,y,z,B.AIR);
      if (this.world.peekBlock(x,y,z) !== B.AIR) return false;
      if (!silent) Sfx.playExtinguish(x+.5,y+.5,z+.5);
      return true;
    }
    if (this.net?.sharedContainers && isChestBlock(id)) {
      if (!this.sharedBusy) void (async () => {
        const c = await this.loadSharedChest({ x,y,z,d:this.isInNether?'n':'o' }, false);
        if (c) await this.performSharedChestAction(c, () => {
          const stacks=this.chests.get(this.cKey(x,y,z))!.slots;
          for (const stack of stacks) if (stack) this.spawnDrop(stack.id,stack.count,x+.5,y+.5,z+.5,stack.dur,0,2,0,stack.ench,stack.name);
          this.chests.get(this.cKey(x,y,z))!.slots=Array(27).fill(null);
          if(!silent&&this.mode==='survival')this.spawnDrop(B.CHEST,1,x+.5,y+.5,z+.5,undefined,0,2,0);
        }, true,!silent&&this.mode==='survival');
      })();
      return false;
    }
    const def = BLOCKS[id];
    const pairedBed = isBed(id) ? this.bedOther(x,y,z) : null;
    if(pairedBed&&!this.canModify(pairedBed[0],pairedBed[2]))return false;
    // Derived flow, not a newly-created source, fills an opened cavity.
    let fill = B.AIR as number;
    // Lava behavior is unchanged by the water simulation.
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) {
      if (this.world.getBlock(x + dx, y + dy, z + dz) === B.LAVA) fill = B.LAVA;
    }
    if (isFurnaceBlock(id)) this.spillFurnace(x, y, z);
    let brokenShulkerSlots: (Stack | null)[] | null = null;
    if (id === B.SHULKER_BOX) {
      const ck = this.cKey(x, y, z);
      const ch = this.chests.get(ck);
      if (ch) {
        brokenShulkerSlots = ch.slots.slice(0, 27).map((st) => (st ? copyStack(st) : null));
        this.chests.delete(ck);
      }
      if (this.chestPos && this.chestPos.x === x && this.chestPos.y === y && this.chestPos.z === z) this.closeInventory();
    } else if (isStorageBlock(id)) {
      this.spillChest(x, y, z);
    }
    if (id === B.JUKEBOX) {
      const jk = `${x},${y},${z}`;
      const disc = this.jukeboxRecords.get(jk);
      if (disc) {
        this.jukeboxRecords.delete(jk);
        this.spawnDrop(disc, 1, x + 0.5, y + 0.8, z + 0.5);
        if (this.activeJukeboxKey === jk) {
          this.activeJukeboxKey = null;
          Sfx.stopJukebox();
        }
      }
    }
    if (id === B.ANVIL) this.spillAnvil(x, y, z);
    if (id === B.BREWING) this.spillBrewing(x, y, z);
    if (id === B.OAK_SIGN) {
      const sd: 'o' | 'n' | 'e' = this.isInEnd ? 'e' : this.isInNether ? 'n' : 'o';
      this.customSigns?.remove(sd, x, y, z);
      this.net?.deleteSign?.(x, y, z, sd);
    }
    const bKey = `${x},${y},${z}`;
    if (isPiston(id)) this.pistonDirs.delete(bKey);
    if (id === B.DISPENSER) this.dispenserDirs.delete(bKey);
    if (id === B.OBSERVER || id === B.OBSERVER_ON) { this.observerDirs.delete(bKey); this.observerPulseTimers.delete(bKey); }
    if (id === B.NOTE_BLOCK) this.notePitches.delete(bKey);
    if (id === B.TARGET) { this.targetPulseTimers.delete(bKey); this.activeRedstoneSources.delete(bKey); }
    this.world.setBlock(x, y, z, fill);
    if (isDoor(id)) {
      const face = doorFacing(id);
      const oy = isDoorTop(id) ? y - 1 : y + 1;
      const other = this.world.getBlock(x, oy, z);
      if (isDoor(other) && doorFacing(other) === face && doorHinge(other) === doorHinge(id)) this.world.setBlock(x, oy, z, B.AIR);
    }
    this.growables.delete(`${x},${y},${z}`);
    if (
      id === B.LOG || id === B.BIRCH_LOG || id === B.ACACIA_LOG ||
      id === B.SPRUCE_LOG || id === B.DARK_OAK_LOG || id === B.CHERRY_LOG
    ) this.decayLeaves(x, y, z);
    if (isBed(id)) {
      // Jedno łóżko = jeden przedmiot, niezależnie od tego, którą połowę
      // gracz rozwalił – druga znika razem z nią, jak w wanilii.
      const other = pairedBed;
      if (other) {
        this.world.setBlock(other[0], other[1], other[2], fill);
        this.growables.delete(`${other[0]},${other[1]},${other[2]}`);
      }
    }
    if (!silent) {
      this.spawnParticles(x + 0.5, y + 0.5, z + 0.5, id, 14, 0.35);
      Sfx.playBreak(def.sound, x + 0.5, y + 0.5, z + 0.5);
    }
    if (this.mode === 'survival' && !silent) {
      const toolId = this.selectedStack()?.id ?? 0;
      if (isOre(id) && ITEMS[toolId]?.tool !== 'pick' && !this.toldPick) {
        this.toldPick = true;
        this.message('Ruda wymaga kilofa – inaczej nic nie wypadnie.');
      }
      const drops = blockDrops(id, toolId, {
        fortune: enchLevel(this.selectedStack(), 'fortune'),
        silk: enchLevel(this.selectedStack(), 'silktouch') > 0,
      });
      for (const drop of drops) {
        this.spawnDrop(drop.id, drop.count, x + 0.5, y + 0.45, z + 0.5);
        if (drop.id === B.SHULKER_BOX && brokenShulkerSlots && this.drops.length > 0) {
          this.drops[this.drops.length - 1].shulker = brokenShulkerSlots;
        }
      }
      if (isDoorTop(id)) this.spawnDrop(B.DOOR_N, 1, x + 0.5, y + 0.2, z + 0.5);
      // ores that actually yielded something also drop XP
      const xp = oreXp(id);
      if (!enchLevel(this.selectedStack(), 'silktouch') && drops.some(drop => drop.id !== id) && xp > 0) this.spawnOrb(x + 0.5, y + 0.4, z + 0.5, xp);
    }
    // 4.47: Cascade support physics to all 6 neighbors (ladders, torches, rails,
    // carpets, levers, buttons, lanterns, plants, cacti, sugar cane, doors, beds).
    for (const [nx, ny, nz] of findUnsupportedNeighbors(x, y, z, (bx, by, bz) => this.world.getBlock(bx, by, bz))) {
      this.breakBlock(nx, ny, nz, silent);
    }
    this.fallGravity(x, y + 1, z);
    // 4.52.3: rusztowanie trzyma się też ścian z boku – po zbiciu bloku
    // sprawdzamy4 sąsiadów poziomo (spadanie piaska dalej działa po staremu).
    for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) this.fallGravity(nx, y, nz);
    return true;
  }

  private setupSharedTnt(mob:Mob) {
    mob.isTnt=true;mob.body.w=.98;mob.body.h=.98;mob.group.clear();
    const mesh=new THREE.Mesh(this.tntGeo,new THREE.MeshBasicMaterial({map:this.atlasTex,vertexColors:true}));mesh.position.y=.49;mob.group.add(mesh);
  }
  igniteTNT(x: number, y: number, z: number, fuse: number, owner: Mob | 'player' | null = null) {
    if (this.net?.city || this.world.city || !this.canModify(x, z) || this.world.peekBlock(x,y,z) !== B.TNT) return false;
    if(this.sharedMobs) {
      if(!this.mobSimulating&&!this.sharedExecuting){void this.performSharedMobAction(mobRegionKey(this.isInNether?'n':'o',Math.floor(x/128),Math.floor(z/128)),()=>this.igniteTNT(x,y,z,fuse,owner));return true;}
      this.world.setBlock(x,y,z,B.AIR);
      const mob=new Mob('creeper',x+.5,y,z+.5);this.setupSharedTnt(mob);mob.primeFuse=fuse;mob.netId=crypto.randomUUID();
      mob.netRegion=this.mobSimulating?this.mobCaptureRegion:mobRegionKey(this.isInNether?'n':'o',Math.floor(x/128),Math.floor(z/128));
      this.mobs.push(mob);this.scene.add(mob.group);return true;
    }
    this.world.setBlock(x, y, z, B.AIR);
    if (this.world.peekBlock(x,y,z) !== B.AIR) return false;
    const mesh = new THREE.Mesh(this.tntGeo, new THREE.MeshBasicMaterial({ map: this.atlasTex, vertexColors: true }));
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.scene.add(mesh);
    this.tnts.push({
      mesh,
      body: { pos: new THREE.Vector3(x + 0.5, y, z + 0.5), vel: new THREE.Vector3((Math.random() - 0.5) * 1, 3, (Math.random() - 0.5) * 1), w: 0.98, h: 0.98, onGround: false, hitWall: false },
      fuse,
      owner,
    });
    Sfx.playFuse();
    return true;
  }

  /**
   * 2.30: `source` mówi, kto spowodował wybuch. Dzięki temu golem trafiony
   * TNT podpalonym przez gracza (albo creeperem) bierze napastnika na cel,
   * zamiast stać spokojnie w dymie.
   */
  explode(cx: number, cy: number, cz: number, power: number, source: Mob | 'player' | null = null) {
    if (this.net?.city || this.world.city) return; // City buildings and infrastructure never take explosion damage.
    if (![cx, cy, cz, power].every(Number.isFinite) || power <= 0) return;
    // Cache body exposure against the intact world. Calculating it after the
    // destruction loop would remove the very wall that should shield a victim.
    const cover = new Map<string, number>();
    const coverKey = (pos: THREE.Vector3, h: number, w: number) => `${pos.x},${pos.y},${pos.z},${h},${w}`;
    const remember = (pos: THREE.Vector3, h: number, w = .6) => {
      if (Math.hypot(pos.x - cx, pos.y + h / 2 - cy, pos.z - cz) >= power * 2) return;
      const key = coverKey(pos, h, w);
      if (!cover.has(key)) cover.set(key, blastExposure(this.world, cx, cy, cz, pos.x, pos.y, pos.z, w, h));
    };
    remember(this.body.pos, this.body.h, this.body.w);
    for (const mob of this.mobs) remember(mob.body.pos, mob.body.h, mob.body.w);
    if (this.mobSimulating) for (const p of this.combatPlayers.values())
      if (p.d === (this.isInNether?'n':'o') && p.alive !== false) remember(new THREE.Vector3(p.x, p.y, p.z), 1.8);
    Sfx.playExplosion();
    this.shake = 0.6;
    const disturbed = new Set<string>();
    const r = Math.ceil(power);
    for (let dx = -r; dx <= r; dx++)
      for (let dy = -r; dy <= r; dy++)
        for (let dz = -r; dz <= r; dz++) {
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d > power * (0.7 + Math.random() * 0.35)) continue;
          const x = Math.floor(cx + dx), y = Math.floor(cy + dy), z = Math.floor(cz + dz);
          if (this.net?.public && !this.isInNether && this.net.plotAt?.(x, z)) continue;
          const id = this.world.getBlock(x, y, z);
          if (id === B.AIR || id === B.BEDROCK || id === B.OBSIDIAN || isWater(id) || id === B.LAVA) continue;
          if (id === B.TNT) { this.igniteTNT(x, y, z, 0.3 + Math.random() * 0.6, source); continue; }
          if (isFurnaceBlock(id)) this.spillFurnace(x, y, z);
          if (isChestBlock(id) && this.net?.sharedContainers) {
            if(this.mobSimulating)this.mobCaptures.get(this.mobCaptureRegion)?.edits.push({x,y,z,id:0,d:this.isInNether?'n':'o',chestSeed:isLootChest(id)?this.generatedChest(x,y,z).slots:[]} as NetEdit);
            else this.queueSharedChestBreak(x,y,z);
            continue;
          }
          if (isChestBlock(id)) this.spillChest(x, y, z);
          if (id === B.ANVIL) this.spillAnvil(x, y, z);
          if (id === B.BREWING) this.spillBrewing(x, y, z);
          this.world.setBlock(x, y, z, B.AIR);
          disturbed.add(`${x},${y + 1},${z}`);
          if (Math.random() < 0.05) this.spawnParticles(x + 0.5, y + 0.5, z + 0.5, id, 3, 0.4);
        }
    // 2.25: po wybuchu sypkie bloki nad wyrwą spadają (wcześniej wisiały).
    for (const key of disturbed) {
      const [dx2, dy2, dz2] = key.split(',').map(Number);
      if (!this.mobSimulating) {
        const belowY = dy2 - 1;
        for (const [nx, ny, nz] of findUnsupportedNeighbors(dx2, belowY, dz2, (bx, by, bz) => this.world.getBlock(bx, by, bz))) {
          if (this.canModify(nx, nz)) this.breakBlock(nx, ny, nz, true);
        }
      }
      this.fallGravity(dx2, dy2, dz2);
    }
    this.spawnSmoke(cx, cy, cz, 40, power * 1.5);
    const affect = (pos: THREE.Vector3, h: number, hit: (dmg: number, kb: THREE.Vector3) => void, w = .6) => {
      const dx = pos.x - cx, dy = pos.y + h / 2 - cy, dz = pos.z - cz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < power * 2) {
        const f = (1 - d / (power * 2)) * (cover.get(coverKey(pos,h,w)) ?? 0);
        if (f <= 0) return;
        const kb = new THREE.Vector3(dx, dy + 0.5, dz).normalize().multiplyScalar(f * 18);
        hit(Math.floor(f * 22), kb);
      }
    };
    if(this.mobSimulating) {
      for(const [id,p] of this.combatPlayers)if(p.d===(this.isInNether?'n':'o')&&p.alive!==false)affect(new THREE.Vector3(p.x,p.y,p.z),1.8,(damage)=>{this.mobCaptures.get(this.mobCaptureRegion)?.hits.push({uid:crypto.randomUUID(),target:id,mob:source instanceof Mob?source.netId:'',damage,explosion:true});});
    }
    affect(this.body.pos, this.body.h, (dmg, kb) => {
      if(this.mobSimulating){this.mobCaptures.get(this.mobCaptureRegion)?.hits.push({uid:crypto.randomUUID(),target:this.net!.id,mob:source instanceof Mob?source.netId:'',damage:dmg,explosion:true});return;}
      this.body.vel.add(kb);
      this.fallStart = this.body.pos.y;
      this.damage(dmg, false, false, 'normal', { kind: 'explosion', source: source instanceof Mob ? mobDisplayName(source.type) : undefined });
    }, this.body.w);
    if(this.sharedMobs&&!this.mobSimulating) {
      const affected=new Map<string,{id:string;damage:number;kb:THREE.Vector3}[]>();
      for(const mob of this.mobs)affect(mob.body.pos,mob.body.h,(damage,kb)=>{const list=affected.get(mob.netRegion)??[];list.push({id:mob.netId,damage,kb});affected.set(mob.netRegion,list);}, mob.body.w);
      void (async()=>{for(const [key,list] of affected)await this.performSharedMobAction(key,()=>{for(const hit of list){const mob=this.mobs.find(m=>m.netId===hit.id);if(mob&&!mob.dead){mob.hurtTime=0;mob.damage(hit.damage,cx,cz,source===mob?null:source);mob.body.vel.add(hit.kb);}}});})();
    } else for (const m of this.mobs) affect(m.body.pos, m.body.h, (dmg, kb) => {
      m.hurtTime = 0;m.damage(dmg,cx,cz,source===m?null:source);m.body.vel.add(kb);
    }, m.body.w);
  }

  private fireContactAcc = 0;
  private updateFireContact(dt: number, immune: boolean) {
    if (immune || this.mode !== 'survival') { this.fireContactAcc=0; return; }
    const b=this.body, hw=b.w/2-.001;let amount=0;
    for(let y=Math.floor(b.pos.y+.001);y<=Math.floor(b.pos.y+b.h-.001);y++)
      for(let x=Math.floor(b.pos.x-hw);x<=Math.floor(b.pos.x+hw);x++)
        for(let z=Math.floor(b.pos.z-hw);z<=Math.floor(b.pos.z+hw);z++){
          const id=this.world.peekBlock(x,y,z);
          if(isFire(id))amount=Math.max(amount,id===B.SOUL_FIRE?2:1);
        }
    if(!amount){this.fireContactAcc=0;return;}
    this.fireContactAcc=(this.fireContactAcc??0)+dt;
    if(this.fireContactAcc>=.5){this.fireContactAcc%=.5;this.damage(amount, false, false, 'normal', { kind: 'fire' });}
  }

  damage(amount: number, force = false, bypassArmor = false, kind: DamageKind = 'normal', cause?: DeathCause) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (this.mode === 'creative' && !force) return;
    if (this.ui === 'dead') return;
    if (cause) this.lastDeathCause = cause;
    else if (kind === 'fall') this.lastDeathCause = { kind: 'fall' };
    else if (kind === 'drown') this.lastDeathCause = { kind: 'drown' };
    // Keep health fractional. Environmental bypass is not the same as /kill/starvation.
    // Snapshot armor attributes before wear; only surviving gear supplies enchantments.
    const armored = force || bypassArmor ? amount : damageAfterArmor(amount, this.armor, kind);
    if (!force && !bypassArmor && usesArmor(kind)) this.wearArmor(amount);
    const dealt = force || bypassArmor ? armored : damageAfterEnchantments(armored, this.armor, kind);
    if (dealt > 0) {
      if (!force && !bypassArmor && usesArmor(kind) && dealt > (this.absorption ?? 0)) this.addExhaustion(0.1);
      const absorbed = force ? 0 : Math.min(Math.max(0, this.absorption ?? 0), dealt);
      this.absorption = Math.max(0, (this.absorption ?? 0) - absorbed);
      this.health -= dealt - absorbed;
      this.hurtCount++;
      this.lastHurt = performance.now();
      this.shake = Math.max(this.shake, 0.25);
      Sfx.playHurt();
      this.buzz(35);
    }
    // A held totem can rescue each lethal ordinary hit; no invented cooldown.
    if (this.health <= 0 && !force && this.tryTotem()) {
      this.emitHud();
      return;
    }
    if (this.health <= 0) {
      this.clearEffects();
      this.health = 0;
      const voidDeath = this.body.pos.y < 1;
      const deathPos = voidDeath ? this.spawnPoint : this.body.pos;
      this.addWaypoint('Ostatnia śmierć', 'death', deathPos);
      const cause = voidDeath ? { kind: 'void' as const } : (this.lastDeathCause ?? { kind: 'generic' as const });
      const deathText = formatDeathMessage(this.netName || 'Gracz', cause);
      this.message(`${deathText} Punkt ostatniej śmierci zaznaczono na mapie.`);
      this.net?.say?.(`☠ ${deathText}`);
      this.lastDeathCause = null;
      if (this.mode === 'survival') {
        const y = deathPos.y + 0.4;
        const x = deathPos.x;
        const z = deathPos.z;
        for (const s of [...this.inventory.slots, ...this.inventory.grid, this.inventory.cursor, this.enchantItem, this.inventory.offhand]) {
          if (s) this.spawnDrop(s.id, s.count, x + (Math.random() - 0.5), y, z + (Math.random() - 0.5), s.dur, (Math.random() - 0.5) * 3, 3, (Math.random() - 0.5) * 3, s.ench, s.name);
        }
        for (const s of this.armor) {
          if (s) this.spawnDrop(s.id, 1, x + (Math.random() - 0.5), y, z + (Math.random() - 0.5), s.dur, (Math.random() - 0.5) * 3, 3, (Math.random() - 0.5) * 3, s.ench, s.name);
        }
        this.armor.fill(null);
      }
      this.inventory.slots.fill(null);
      this.inventory.offhand = null;
      this.inventory.cursor = null;
      this.inventory.grid.fill(null);
      this.enchantItem = null;
      this.setUI('dead');
    }
    this.emitHud();
  }

  /** MAIN_HAND then OFF_HAND only: a totem in the backpack is not held. */
  private tryTotem(): boolean {
    if (this.mode !== 'survival') return false;
    const main = this.inventory.slots[this.selected];
    const hand = main?.id === I.TOTEM ? main : this.inventory.offhand;
    if (!hand || hand.id !== I.TOTEM || !Number.isFinite(hand.count) || hand.count < 1) return false;
    if (--hand.count <= 0) {
      if (hand === main) this.inventory.slots[this.selected] = null;
      else this.inventory.offhand = null;
    }
    this.health = 1;
    this.clearEffects();
    this.applyEffect('regen', 45, 1);
    this.applyEffect('absorption', 5, 1);
    this.applyEffect('fire', 40);
    this.updateHand();
    Sfx.playTotem();
    this.spawnParticles(this.body.pos.x, this.body.pos.y + 1.2, this.body.pos.z, B.GLOWSTONE, 26, 0.9);
    this.message('Totem nieśmiertelności ocalił cię!');
    this.unlock('undying');
    return true;
  }

  respawn() {
    this.clearEffects();
    this.pvpProtectedUntil = performance.now() + 3000;
    this.playerHistory = [];
    // Śmierć w Netherze odsyła do nadświatu (punkt odrodzenia jest zawsze tam).
    if (this.isInNether) this.switchDimension(this.homeWorld);
    this.health = 20;
    this.hunger = 20;
    this.saturation = 5; this.exhaustion = 0; this.foodRegenAcc = 0; this.starveAcc = 0;
    this.air = this.maxAir;
    this.body.pos.copy(this.spawnPoint);
    this.body.vel.set(0, 0, 0);
    this.fallStart = this.body.pos.y;
    if (this.mode === 'creative') this.giveStarterItems();
    this.setUI('playing');
    this.emitHud();
  }

  spawnMob(type: MobType, x: number, y: number, z: number, profession = 0) {
    // 2.23: jak w 26.2 – krowa/świnia/kura dostaje wariant biomu, w którym
    // się rodzi (ciepły, umiarkowany albo zimny).
    const biome = this.world.surface(Math.floor(x), Math.floor(z)).biome;
    const m = new Mob(type, x, y, z, profession, mobVariantForBiome(type, biome));
    // Natural pack offsets and summons must fit the entire species, not just the
    // center voxel. A rejected spawn never enters the world or shared snapshot.
    if (!mobFits(this.world, m.body)) { m.dispose(); return null; }
    m.group.position.copy(m.body.pos);
    if(this.sharedMobs) {
      const d=this.isInNether?'n':'o',rx=Math.floor(x/128),rz=Math.floor(z/128),key=mobRegionKey(d,rx,rz);
      m.netId=crypto.randomUUID();m.netRegion=key;
      if(this.mobSimulating) {if(this.mobRegions.get(key)?.owner!==this.net?.id||this.mobs.filter(o=>o.netRegion===key).length>=48){m.dispose();return null;}}
      else if(!this.sharedExecuting) {void this.performSharedMobAction(key,()=>{this.mobs.push(m);this.scene.add(m.group);});return m;}
    }
    this.mobs.push(m);
    this.scene.add(m.group);
    return m;
  }

  /** Czy prostokąt r×r wokół punktu i `hgt` bloków w górę to samo powietrze? */
  private openAir(x: number, y: number, z: number, r: number, hgt: number): boolean {
    const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dy = 0; dy < hgt; dy++) {
          if (this.world.peekBlock(bx + dx, by + dy, bz + dz) !== B.AIR) return false;
        }
      }
    }
    return true;
  }

  // ---------- Update ----------
  private loop(now: number) {
    this.raf = requestAnimationFrame(this.loop);
    // 2.0: limit klatek – klatka jest po prostu pomijana, liczniki czasu
    // ruszają dopiero przy realnym renderze (ruch zostaje prawidłowy).
    if (this.fpsCap > 0 && now - this.lastTime < 1000 / this.fpsCap - 0.6) return;
    if (this.sharedBusy && !this.mobActionBusy) {
      this.lastTime = now;
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const frameMs = now - this.lastTime;
    this.frameTimes.record(frameMs);
    let dt = frameMs / 1000;
    this.lastTime = now;
    if (dt > 0.1) dt = 0.1;
    // 2.15: awaryjna kontrola rozmiaru (2 odczyty layoutu na ~0,5 s) – gdyby
    // przeglądarka zgubiła zdarzenie resize, obraz i tak wróci do proporcji.
    this.viewCheck = (this.viewCheck + 1) % 30;
    if (this.viewCheck === 0) this.syncViewport();
    this.fpsFrames++;
    this.fpsTime += frameMs / 1000;
    if (this.fpsTime >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTime);
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }

    // 2.0: dynamiczna rozdzielczość – trzyma płynność na słabszych GPU.
    // 4.51.2: progi idą za celem 60 FPS (58/59 zamiast 26/56) i za
    // limitem klatek gracza; podłoga skali to40% (55% zostawiało za mało
    // zapasu na starych GPU, żeby dobić do60).
    if (this.drEnabled && this.ui === 'playing') {
      this.drCooldown -= dt;
      if (this.drCooldown <= 0 && this.fps > 0) {
        if (this.fps < drDropFps(this.fpsCap) && this.resScale > 0.4) {
          this.resScale = Math.max(0.4, this.resScale - 0.15);
          this.applyResScale();
          this.drCooldown = 1.4;
        } else if (this.fps > drRaiseFps(this.fpsCap) && this.resScale < 1) {
          this.resScale = Math.min(1, this.resScale + 0.1);
          this.applyResScale();
          this.drCooldown = 2.4;
        } else {
          this.drCooldown = 0.4;
        }
      }
    }

    // 2.28 (ImmediatelyFast + Nvidium): jeden pomiar na klatkę, automat
    // jakości decyduje o budżecie budowy i zasięgu LOD. Koszt: dwie liczby.
    this.frameNo++;
    if (this.autoQuality) {
      this.perfLabel = this.governor.update(dt * 1000, dt).label;
    } else if (this.governor.profile.label !== 'pełny') {
      this.governor.reset();
      this.perfLabel = 'pełny';
    }
    if (this.governor.tier !== this.appliedTier) this.applyPerfProfile(this.governor.profile);

    const active = worldSimulationActive(this.orientationBlocked ? 'paused' : this.ui, !!this.net);
    if (active) {
      const sub = dt > 0.05 ? 2 : 1;
      for (let i = 0; i < sub; i++) this.updatePlayer(dt / sub);
      this.updateFood(foodClockDelta(frameMs, document.hidden));
      this.updateChestLids(dt);
      this.updateInteraction(dt);
      this.updateMobs(dt);
      // 2.14: po ruchu mobów – auto-bicie zawsze celuje w aktualną pozycję.
      this.autoAttackTick(dt);
      this.updateEntities(dt);
      this.updateFalling(dt);
      this.world.water.tick(dt);
      this.world.fire.tick(dt);
      this.updateLeafDecay(dt);
      this.updateArrows(dt);
      this.updateDrops(dt);
      this.updateOrbs(dt);
      this.updateGrowth(dt);
      this.updateFurnaces(dt);
      this.updateAnvils(dt);
      this.updateBrewings(dt);
      this.updateEffects(dt);
      this.updateRaids(dt);
      this.updateTrader(dt);
      this.updateFishing(dt);
      this.updateRedstone(dt);
      this.updateEndAndEyes(dt);
      this.updateMobilityAndAutomation(dt);
      this.updateWeather(dt);
      this.checkUnderground();
      this.villageCheck -= dt;
      if (this.villageCheck <= 0) {
        this.villageCheck = 1.5;
        this.checkVillage();
      }
      this.time = (this.time + dt / 600) % 1;
      if (this.time < dt / 600) {
        this.day++;
        if (this.day >= 2) this.unlock('night');
      }
      this.saveTimer += dt;
      if (this.saveTimer > 30) { this.saveTimer = 0; this.save(); }
    }
    this.checkHardwareIdle();
    this.updateChunks(dt);
    this.updateChunkVisibility();
    this.updateLod(dt);
    this.uTime.value += dt;
    this.updateCamera(dt);
    this.updateSky();
    this.updateHeldLight();
    this.tickNet(dt);
    this.updateEntityLighting();

    // 2.32: HUD odświeża się 10 × na sekundę, ale na słabym sprzęcie
    // 4 × – każde odświeżenie to re-render Reacta z pełnym stanem ekwipunku.
    this.hudTimer += dt;
    if (this.hudTimer > (this.governor.tier === 'eco' || this.governor.tier === 'minimal' ? 0.25 : 0.1)) {
      this.hudTimer = 0;
      this.emitHud();
    }

    this.firstPerson.showHands = this.cameraMode === 0 && !this.hideHud;
    this.firstPerson.render(this.renderer, this.scene, this.camera);
  }

  private blockAt(p: THREE.Vector3, yoff: number) {
    const id = this.world.peekBlock(Math.floor(p.x), Math.floor(p.y + yoff), Math.floor(p.z));
    return isWater(id) && !submerged(this.world, p.x, p.y + yoff, p.z) ? B.AIR : id;
  }

  /**
   * 2.31: auto-skok tylko przy prawdziwej przeszkodzie.
   *
   * Stara wersja patrzyła na `floor(p.y + 0.05)`. Odkąd fizyka stawia stopy
   * dokładnie na 15/16 ścieżki, ten `floor` trafiał w blok ścieżki POD
   * nogami, więc gracz „widział” przeszkodę w każdej klatce i podskakiwał
   * bez przerwy. Nowa sonda (`autoJumpAhead`) sprawdza tylko powierzchnie
   * WYŻSZE od stóp i pomija wszystko, co mieści się w kroku 0,6 – płyty,
   * ścieżki i schody obsługuje step-up.
   */
  private canAutoStep(p: THREE.Vector3, dx: number, dz: number): boolean {
    void p;
    return autoJumpAhead(this.world, this.body, dx, dz);
  }

  private updatePlayer(dt: number) {
    const b = this.body;
    const k = this.keys;
    const playing = this.ui === 'playing';
    // Mounted horse riding: WASD steers at gallop speed, Space charges jump bar, Shift dismounts.
    if (this.ridingMob) {
      const horse = this.ridingMob;
      if (horse.dead || !this.mobs.includes(horse)) {
        this.dismountHorse();
      } else {
        if (playing && (k.has('ShiftLeft') || k.has('ShiftRight'))) {
          this.dismountHorse();
        } else {
          let hfx = 0, hfz = 0;
          if (playing) {
            if (k.has('KeyW')) hfz -= 1;
            if (k.has('KeyS')) hfz += 1;
            if (k.has('KeyA')) hfx -= 1;
            if (k.has('KeyD')) hfx += 1;
          }
          const hLen = Math.hypot(hfx, hfz) || 1;
          const hSin = Math.sin(this.yaw), hCos = Math.cos(this.yaw);
          const gallop = horse.saddled ? 9.6 : 7.2;
          const htx = ((hfx / hLen) * hCos + (hfz / hLen) * hSin) * gallop;
          const htz = (-(hfx / hLen) * hSin + (hfz / hLen) * hCos) * gallop;
          const hasDir = hfx !== 0 || hfz !== 0;
          const ha = Math.min(1, 10 * dt);
          horse.body.vel.x += ((hasDir ? htx : 0) - horse.body.vel.x) * ha;
          horse.body.vel.z += ((hasDir ? htz : 0) - horse.body.vel.z) * ha;
          if (hasDir) horse.yaw = Math.atan2(horse.body.vel.x, horse.body.vel.z);
          else horse.yaw = this.yaw + Math.PI;
          // Space jump charge bar
          const spaceDown = playing && k.has('Space');
          if (spaceDown && horse.body.onGround) {
            this.horseJumpCharge = Math.min(1, this.horseJumpCharge + dt * 1.15);
          } else if (!spaceDown && this.horseSpaceWasDown && horse.body.onGround && this.horseJumpCharge > 0.05) {
            horse.body.vel.y = 6.8 + this.horseJumpCharge * 7.2;
            horse.body.onGround = false;
            Sfx.playStep('grass');
            this.horseJumpCharge = 0;
          } else if (!spaceDown) {
            this.horseJumpCharge = 0;
          }
          this.horseSpaceWasDown = spaceDown;
          horse.body.vel.y -= 26 * dt;
          if (horse.body.vel.y < -35) horse.body.vel.y = -35;
          // Step up 1-block ledges smoothly while riding
          if (hasDir && horse.body.onGround && horse.body.hitWall) horse.body.vel.y = 6.5;
          stepBody(this.world, horse.body, dt, false);
          b.pos.set(horse.body.pos.x, horse.body.pos.y + 1.05, horse.body.pos.z);
          b.vel.copy(horse.body.vel);
          b.onGround = horse.body.onGround;
          this.fallStart = b.pos.y;
          return;
        }
      }
    }
    // Minecart riding physics: WASD accelerates along rails, Shift dismounts!
    if (this.ridingCart) {
      if (playing && (k.has('ShiftLeft') || k.has('ShiftRight'))) {
        this.dismountMinecart();
      } else {
        const drive = playing ? (k.has('KeyW') ? 1 : k.has('KeyS') ? -1 : 0) : 0;
        stepMinecart(this.ridingCart, this.world, dt, drive, this.yaw, this.activeRedstoneSources);
        b.pos.set(this.ridingCart.x, this.ridingCart.y + 0.35, this.ridingCart.z);
        b.vel.set(this.ridingCart.vx, 0, this.ridingCart.vz);
        b.onGround = true;
        this.fallStart = b.pos.y;
        return;
      }
    }
    // 4.52.1: Boat riding physics: W/S wiosłują, A/D skręcają, Shift wysiada.
    if (this.ridingBoat) {
      if (playing && (k.has('ShiftLeft') || k.has('ShiftRight'))) {
        this.dismountBoat();
      } else {
        const drive = playing ? (k.has('KeyW') ? 1 : k.has('KeyS') ? -1 : 0) : 0;
        const turn = playing ? (k.has('KeyA') ? 1 : k.has('KeyD') ? -1 : 0) : 0;
        stepBoat(this.ridingBoat, this.world, dt, drive, turn);
        b.pos.set(this.ridingBoat.x, this.ridingBoat.y + 0.35, this.ridingBoat.z);
        b.vel.set(this.ridingBoat.vx, 0, this.ridingBoat.vz);
        b.onGround = true;
        this.fallStart = b.pos.y;
        return;
      }
    }
    if (this.autoJumpCd > 0) this.autoJumpCd -= dt;
    const feet = this.blockAt(b.pos, 0.1);
    const mid = this.blockAt(b.pos, 0.8);
    const inWater = isWater(feet) || isWater(mid);
    const inLava = feet === B.LAVA || mid === B.LAVA;
    const climbableTrap = (yOff: number) => {
      const bid = this.blockAt(b.pos, yOff);
      return isTrap(bid) && isTrapOpen(bid) && isLadder(this.blockAt(b.pos, yOff - 1));
    };
    const onLadder = isLadder(feet) || isLadder(mid) || isLadder(this.blockAt(b.pos, 1.4)) || climbableTrap(0.1) || climbableTrap(0.8);
    const eyeBlock = this.blockAt(b.pos, this.eyeHeight);
    const eyeInWater = isWater(eyeBlock);

    let fx = 0, fz = 0;
    if (playing) {
      if (k.has('KeyW')) fz -= 1;
      if (k.has('KeyS')) fz += 1;
      if (k.has('KeyA')) fx -= 1;
      if (k.has('KeyD')) fx += 1;
    }
    const forward = fz < 0;
    // 2.5: sprint działa też na prawym Ctrl, skradanie na prawym Shifcie
    // (wcześniej tylko lewe modyfikatory – niewygodne na niektórych klawiaturach).
    if (playing && (k.has('KeyR') || k.has('ControlLeft') || k.has('ControlRight')) && forward) this.sprinting = true;
    if (!forward || (b.hitWall && !this.flying)) this.sprinting = false;
    const sneakHeld = k.has('ShiftLeft') || k.has('ShiftRight');
    const sneaking = playing && sneakHeld && !this.flying;
    if (sneaking) this.sprinting = false;

    if (this.mode === 'survival' && this.hunger <= 6) this.sprinting = false;
    let speed = this.flying ? (this.sprinting ? 22 : 11) : sneaking ? 1.3 : this.sprinting ? 5.6 : 4.3;
    if (inWater && !this.flying) speed *= 0.55;
    if (inLava && !this.flying) speed *= 0.35;
    // 2.4: napój szybkości przyspiesza bieg (nie wpływa na latanie w trybie kreatywnym)
    if (!this.flying && this.hasEffect('speed')) speed *= SPEED_FACTOR;

    const len = Math.hypot(fx, fz) || 1;
    fx /= len; fz /= len;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = fx * cos + fz * sin;
    const wz = -fx * sin + fz * cos;
    const tx = wx * speed, tz = wz * speed;
    const hasInput = fx !== 0 || fz !== 0;
    const feetBelow = this.world.peekBlock(Math.floor(b.pos.x), Math.floor(b.pos.y - 0.1), Math.floor(b.pos.z));
    const onIce = feetBelow === B.ICE;
    let accel = this.flying ? 8 : b.onGround ? 14 : inWater ? 6 : 2.5;
    if (onIce && !this.flying) accel = hasInput ? 1.4 : 0.45;
    const a = Math.min(1, accel * dt * (hasInput || b.onGround || this.flying ? 1 : 0.3));
    b.vel.x += (tx - b.vel.x) * a;
    b.vel.z += (tz - b.vel.z) * a;
    // Powered rails boost movement speed smoothly along the active track!
    if (!this.flying && (feet === B.POWERED_RAIL || feet === B.POWERED_RAIL_EW)) {
      const rx = Math.floor(b.pos.x), ry = Math.floor(b.pos.y + 0.1), rz = Math.floor(b.pos.z);
      if (isPoweredRailActive(this.world, rx, ry, rz)) {
        const boost = 11.5;
        if (feet === B.POWERED_RAIL_EW) {
          const sign = (Math.abs(b.vel.x) > 0.2 ? Math.sign(b.vel.x) : Math.sign(-Math.sin(this.yaw))) || 1;
          b.vel.x = sign * boost;
        } else {
          const sign = (Math.abs(b.vel.z) > 0.2 ? Math.sign(b.vel.z) : Math.sign(-Math.cos(this.yaw))) || 1;
          b.vel.z = sign * boost;
        }
      }
    }

    const jump = playing && k.has('Space');
    const hasElytra = this.armor[1]?.id === I.ELYTRA && (this.armor[1]?.dur ?? 1) > 1;
    if (this.flying || b.onGround || inWater || inLava || !hasElytra) {
      this.gliding = false;
    } else if (jump && !this.glideSpaceWasDown && !b.onGround && b.vel.y < -0.5) {
      this.gliding = true;
    }
    this.glideSpaceWasDown = jump;

    if (this.flying) {
      const ty = jump ? 9 : playing && sneakHeld ? -9 : 0;
      b.vel.y += (ty - b.vel.y) * smoothAlpha(dt, 10);
    } else if (this.gliding) {
      // Smooth aerodynamic Elytra glide along look direction!
      const look = this.lookDir();
      const horizSpeed = Math.hypot(b.vel.x, b.vel.z);
      const diveBoost = Math.max(0, -look.y) * 18 * dt;
      const climbDrag = Math.max(0, look.y) * 10 * dt;
      const targetSpeed = Math.max(7, Math.min(28, horizSpeed + diveBoost - climbDrag));
      const flatLen = Math.hypot(look.x, look.z) || 1;
      b.vel.x += ((look.x / flatLen) * targetSpeed - b.vel.x) * Math.min(1, 5 * dt);
      b.vel.z += ((look.z / flatLen) * targetSpeed - b.vel.z) * Math.min(1, 5 * dt);
      const targetVy = look.y * targetSpeed * 0.55 - 1.6;
      b.vel.y += (Math.max(-9, Math.min(12, targetVy)) - b.vel.y) * Math.min(1, 6 * dt);
      this.fallStart = b.pos.y;
    } else if (onLadder && !this.flying) {
      const climb = jump || (playing && k.has('KeyW'));
      const descend = sneaking || (playing && k.has('KeyS'));
      b.vel.y = climb ? 3.4 : descend ? -3.2 : 0;
      this.fallStart = b.pos.y;
      if (climb) this.unlock('climb');
    } else if (inWater || inLava) {
      b.vel.y -= 12 * dt;
      if (b.vel.y < -3.5) b.vel.y = -3.5;
      if (jump) b.vel.y = Math.min(b.vel.y + 40 * dt, 3.8);
      // jump out of water at edges
      if (jump && b.hitWall) b.vel.y = 6;
      // 2.14: auto-skok z wody – na telefonie wyjście na brzeg było loterią.
      if (this.autoJump && playing && hasInput && inWater && !inLava && b.hitWall && this.autoJumpCd <= 0) {
        b.vel.y = 6;
        this.autoJumpCd = 0.6;
      }
    } else {
      b.vel.y -= 32 * dt;
      if (b.vel.y < -78) b.vel.y = -78;
      if (jump && b.onGround) {
        this.addExhaustion(this.sprinting ? 0.2 : 0.05);
        b.vel.y = 9.1;
        if (this.sprinting) { b.vel.x += -sin * 2; b.vel.z += -cos * 2; }
      }
    }

    if (inWater && !this.flying) {
      const flow = waterCurrent(this.world, b.pos.x, b.pos.y + 0.1, b.pos.z);
      b.vel.x += flow[0] * dt * 3; b.vel.y += flow[1] * dt * 3; b.vel.z += flow[2] * dt * 3;
    }
    const wasGround = b.onGround;
    const previousPosition = b.pos.clone();
    const impactVelocity = b.vel.y;
    stepBody(this.world, b, dt, sneaking);
    if (playing && !this.flying) {
      const dx = b.pos.x - previousPosition.x, dz = b.pos.z - previousPosition.z;
      const distance = inWater ? Math.hypot(dx, b.pos.y - previousPosition.y, dz) : Math.hypot(dx, dz);
      if (inWater) this.addExhaustion(distance * 0.01);
      else if (wasGround && this.sprinting && !onLadder) this.addExhaustion(distance * 0.1);
    }
    if (this.flying && b.onGround && this.mode === 'creative' && b.vel.y <= 0 && !jump) {
      this.flying = false;
    }

    // 2.0/2.14: automatyczne wskakiwanie na 1-blokowe schodki. Kierunek bierzemy
    // z wciśniętych klawiszy, a nie z prędkości – stepBody zeruje prędkość
    // dokładnie przy zderzeniu, przez co stara wersja (hitWall + znak prędkości)
    // praktycznie nigdy nie skakała. Teraz postać sprawdza klocek PRZED sobą
    // i wskakuje jeszcze przed dotknięciem przeszkody. Działa też na dotyku.
    if (this.autoJump && playing && hasInput && b.onGround && !this.flying && !inWater && !inLava && !onLadder && !sneaking) {
      const mvx = Math.sign(wx), mvz = Math.sign(wz);
      if (this.autoJumpCd <= 0 && this.canAutoStep(b.pos, mvx, mvz)) {
        this.addExhaustion(this.sprinting ? 0.2 : 0.05);
        b.vel.y = 8.6;
        this.autoJumpCd = 0.35;
      }
    }

    // Fall damage bypasses armor points, but not Protection and Feather Falling.
    const landingBlock = this.world.peekBlock(Math.floor(b.pos.x), Math.floor(b.pos.y - .05), Math.floor(b.pos.z)) ?? B.AIR;
    const landedInWater = isWater(this.blockAt(b.pos, .1));
    if (this.flying || inWater || landedInWater || b.vel.y > 0) this.fallStart = b.pos.y;
    else if (!b.onGround) this.fallStart = Math.max(this.fallStart, b.pos.y);
    if (b.onGround && !wasGround) {
      const fall = this.fallStart - b.pos.y;
      if (this.mode === 'survival' && !inWater && !landedInWater) {
        this.damage(landingDamage(fall, landingBlock, sneaking), false, false, 'fall');
      }
      if (fall > 1 && BLOCKS[landingBlock]) Sfx.playStep(BLOCKS[landingBlock].sound);
      this.fallStart = b.pos.y;
    }
    if (b.onGround) this.fallStart = b.pos.y;

    // void
    if (b.pos.y < -30) {
      if (this.mode === 'creative') { b.pos.y = CH; b.vel.y = 0; this.fallStart = b.pos.y; }
      else this.damage(1000, true, false, 'normal', { kind: 'void' });
    }

    // Keep Java's signed air reserve: 300 ticks = 15 s; -20 ticks deals two HP.
    // A brief breath replenishes four air ticks per tick, even while air is negative.
    if (eyeInWater && this.mode === 'survival') {
      this.air -= dt;
      if (this.air <= -1 + 1e-9) {
        this.air += 1;
        this.damage(2, false, false, 'drown');
      }
    } else this.air = Math.min(this.maxAir, this.air + dt * 4);
    const under = this.world.peekBlock(Math.floor(b.pos.x), Math.floor(b.pos.y - 0.05), Math.floor(b.pos.z));
    // 1.7 special blocks effects
    // 2.3: 2.0 pisało `wasGround === false`, co nigdy nie zachodzi – blok szlamu
    // nie odbijał przy lądowaniu. Reguła żyje teraz w physics.slimeBounce().
    const bounce = sneaking ? null : slimeBounce(wasGround, b.onGround, impactVelocity);
    if (under === B.SLIME_BLOCK && bounce !== null) {
      b.vel.y = bounce;
      this.fallStart = b.pos.y;
      Sfx.playSlime();
    }
    if (under === B.HONEY_BLOCK) {
      b.vel.x *= 0.4;
      b.vel.z *= 0.4;
      if (b.vel.y < 0) b.vel.y *= 0.4;
    }
    if (under === B.SOUL_SAND || under === B.SOUL_SOIL) {
      b.vel.x *= 0.6;
      b.vel.z *= 0.6;
    }
    // 2.4: ognioodporność – żar, lawa i ogniska nie ruszają odpornego gracza
    const fireImmune = this.hasEffect('fire');
    this.updateFireContact(dt, fireImmune);
    if (!fireImmune && under === B.MAGMA && b.onGround && this.mode === 'survival' && !this.flying) {
      this.campfireHurt += dt;
      if (this.campfireHurt > 0.6) { this.campfireHurt = 0; this.damage(1); this.message('Blok magmy parzy!'); }
    }
    if (!fireImmune && under === B.CAMPFIRE && b.onGround && this.mode === 'survival' && !this.flying) {
      this.campfireHurt += dt;
      if (this.campfireHurt > 0.45) { this.campfireHurt = 0; this.damage(1); }
    }
    // lava
    if (fireImmune && inLava && this.mode === 'survival') {
      // 2.4: osiągnięcie wymaga wejścia do lawy PODCZAS ognioodporności
      this.unlock('fireproof');
    } else if (inLava && this.mode === 'survival') {
      this.lavaAcc += dt;
      if (this.lavaAcc > 0.5) { this.lavaAcc = 0; this.damage(4, false, false, 'normal', { kind: 'lava' }); }
    }
    // cactus
    if (this.mode === 'survival') {
      const nearCactus = [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([ox, oz]) =>
        this.world.peekBlock(Math.floor(b.pos.x + ox), Math.floor(b.pos.y + 0.5), Math.floor(b.pos.z + oz)) === B.CACTUS);
      if (nearCactus) {
        this.lavaAcc += dt;
        if (this.lavaAcc > 0.5) { this.lavaAcc = 0; this.damage(1, false, false, 'normal', { kind: 'cactus' }); }
      }
    }
    if (inWater && !this.wasInWater) Sfx.playSplash();
    this.wasInWater = inWater;

    if (b.pos.y < 36) this.unlock('cave');

    // steps
    const hs = Math.hypot(b.vel.x, b.vel.z);
    const walkingBob = b.onGround && hs > 0.5;
    this.bobAmp += ((walkingBob ? Math.min(1, hs / 4.3) : 0) - this.bobAmp) * smoothAlpha(dt, 10);
    if (walkingBob) {
      this.stepDist += hs * dt;
      this.bobPhase += hs * dt * 1.9;
      if (this.stepDist > (this.sprinting ? 2.4 : 1.9)) {
        this.stepDist = 0;
        const below = this.world.peekBlock(Math.floor(b.pos.x), Math.floor(b.pos.y - 0.1), Math.floor(b.pos.z));
        if (below && !sneaking) Sfx.playStep(BLOCKS[below].sound);
      }
    } else {
      // Keep the walked phase: rewinding it here made the view wobble
      // backwards on stopping, at a different speed for each frame rate.
    }
    const targetEye = sneaking ? 1.42 : 1.62;
    this.eyeHeight += (targetEye - this.eyeHeight) * smoothAlpha(dt, 15);
  }

  /** Animate only the container currently in use; closing the UI closes its lid. */
  private updateChestLids(dt: number) {
    // Only the explicitly opened inventory owns a lid animation. Proximity
    // must not open containers (or unrelated chests in front/behind a pair).
    const selected = new Set<string>();
    const pos = this.ui === 'chest' ? this.chestPos : null;
    if (pos) {
      const { x, y, z } = pos;
      const id = this.world.peekBlock(x, y, z);
      if (isChestBlock(id)) {
        selected.add(this.wKey(x, y, z));
        const [dx, dz] = chestLeftDir(chestFacing(id));
        const region = this.world.chestRegionAt(x, y, z);
        if (region !== 'chest') {
          const sign = region === 'chest_left' ? 1 : -1;
          selected.add(this.wKey(x + dx * sign, y, z + dz * sign));
        }
        for (const key of selected) {
          if (!this.chestLids.has(key)) {
            const [lx, ly, lz] = key.split(',').map(Number);
            this.chestLids.set(key, this.spawnChestLid(lx, ly, lz));
          }
        }
      }
    }
    for (const [key, lid] of this.chestLids) {
      lid.target = selected.has(key) ? 1 : 0;
      const speed = 2; // Java: 0.1 openness per 20 Hz tick, cubic angular easing
      lid.open += Math.sign(lid.target - lid.open) * Math.min(Math.abs(lid.target - lid.open), speed * dt);
      lid.group.rotation.x = chestLidAngle(lid.open);
      const light=this.world.chestLightAt(lid.x,lid.y,lid.z);
      const mesh=lid.group.children[0] as THREE.Mesh | undefined;
      if(mesh?.isMesh && (light.sky!==lid.sky || light.blk!==lid.blk)) {
        mesh.geometry.dispose();
        mesh.geometry=chestLidGeometry(this.world.chestRegionAt(lid.x,lid.y,lid.z),light.sky,light.blk);
        lid.sky=light.sky;lid.blk=light.blk;
      }
      if (lid.target === 0 && lid.open <= 0.001) {
        this.removeChestLid(key, lid);
      }
    }
  }

  /** Restore the static lid in the owning world and release animated geometry. */
  private removeChestLid(key: string, lid: { group: THREE.Group; x: number; y: number; z: number }) {
    this.scene.remove(lid.group);
    lid.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry.dispose();
    });
    this.chestLids.delete(key);
    this.world.hiddenChestLids.delete(key);
    this.markChestDirty(lid.x, lid.y, lid.z);
  }

  private clearChestLids() {
    for (const [key, lid] of this.chestLids) this.removeChestLid(key, lid);
  }

  private wKey(x: number, y: number, z: number) {
    return `${x},${y},${z}`;
  }

  /** Nowy model wieka dla skrzyni – chowa je w siatce chunka. */
  private spawnChestLid(x: number, y: number, z: number) {
    const id = this.world.peekBlock(x, y, z);
    const key = this.wKey(x, y, z);
    this.world.hiddenChestLids.add(key);
    this.markChestDirty(x, y, z);
    const group = new THREE.Group();
    // 2.32: zawias leży 7/16 przed środkiem kratki, po stronie TYŁU skrzyni
    // (w modelu z = 1 px). Dla każdego kierunku trzeba go więc przesunąć
    // odwrotnie do przodu, inaczej wieko obracałoby się w złym miejscu.
    const yaw = chestFacing(id);
    const backX = [-0, -1, 0, 1][yaw];
    const backZ = [-1, 0, 1, 0][yaw];
    group.position.set(x + 0.5 + (backX * 7) / 16, y + 9 / 16, z + 0.5 + (backZ * 7) / 16);
    // Yaw around the world Y axis, then opening around the local hinge X.
    group.rotation.order = 'YXZ';
    group.rotation.y = (yaw * Math.PI) / 2;
    // 2.32: połowa podwójnej skrzyni ma własną teksturę i szersze wieko,
    // a światło bierzemy z tej samej kratki co korpus – inaczej klapa
    // w jaskini świeciłaby pełnym niebem.
    const light = this.world.chestLightAt(x, y, z);
    const mesh = new THREE.Mesh(
      chestLidGeometry(this.world.chestRegionAt(x, y, z), light.sky, light.blk),
      this.materials[0]
    );
    mesh.frustumCulled = true;
    group.add(mesh);
    this.scene.add(group);
    return { group, open: 0, target: 1, x, y, z, sky:light.sky, blk:light.blk };
  }

  private markChestDirty(x: number, y: number, z: number) {
    // 2.32: tylko ten chunk (plus sąsiad, gdy skrzynia stoi na krawędzi),
    // a nie pięć chunków naraz.
    this.world.markBlockDirty(x, y, z);
  }

  private updateInteraction(dt: number) {
    const miningDelayed = this.breakCooldown > 1e-9;
    this.breakCooldown -= dt;
    this.placeCooldown -= dt;
    this.attackCooldown -= dt;
    this.pearlCd = Math.max(0, this.pearlCd - dt);
    this.eatCooldown = Math.max(0, this.eatCooldown - dt);
    if (this.swingT < 1) this.swingT = Math.min(1, this.swingT + dt * 4);

    const e = this.eyePos();
    // 2.0: na dotyku celownik podąża za palcem (touchAim w NDC).
    if (this.touchAim && this.ui === 'playing') {
      const v = new THREE.Vector3(this.touchAim.x, this.touchAim.y, 0.5).unproject(this.camera);
      const dir = v.sub(e).normalize();
      this.aimDir = dir;
    } else {
      this.aimDir = null;
    }
    const d = this.aimDir ?? this.lookDir();
    const reach = this.mode === 'creative' ? 7 : 5;
    this.target = this.ui === 'playing' || this.ui === 'dead' ? this.world.raycast(e.x, e.y, e.z, d.x, d.y, d.z, reach) : null;
    const t = this.target;
    if (t) {
      this.selection.visible = true;
      const id = t.id;
      this.updateBuildingTarget(id,t.x,t.y,t.z);
      if (id === B.GLASS_PANE) {
        const boxes = collisionBoxesAt(this.world, t.x, t.y, t.z)!;
        let x0 = 1, z0 = 1, x1 = 0, z1 = 0;
        for (let i = 0; i < boxes.length; i += 6) {
          x0 = Math.min(x0, boxes[i]); z0 = Math.min(z0, boxes[i + 2]);
          x1 = Math.max(x1, boxes[i + 3]); z1 = Math.max(z1, boxes[i + 5]);
        }
        this.selection.scale.set(x1 - x0, 1, z1 - z0);
        this.selection.position.set(t.x + (x0 + x1) / 2, t.y + 0.5, t.z + (z0 + z1) / 2);
      } else if (RENDER[id] === 1) {
        this.selection.scale.set(0.7, 0.95, 0.7);
        this.selection.position.set(t.x + 0.5, t.y + 0.475, t.z + 0.5);
      } else {
        this.selection.scale.set(1, 1, 1);
        this.selection.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);
      }
    } else this.selection.visible = false;

    if (this.ui !== 'playing') { this.breakProgress = 0; this.breakKey = ''; this.breakTickRemainder = 0; this.crackMesh.visible = false; return; }

    if (this.mouseLeft) {
      // 2.5: trzymany LPM (albo palec w trybie kopania) najpierw sprawdza moba
      // na celowniku i bije go z cooldownem. Wcześniej tryAttack zerował
      // mouseLeft po każdym trafieniu, więc walka wymagała furkoczącego
      // klikania, a mob wchodzący w celownik przerywał kopanie bloku.
      const { mob, dist } = this.findMobTarget(3.5);
      const blockDist = t ? t.dist : Infinity;
      const player = this.findPlayerTarget(3.5);
      // 4.51.1: wagonik na celowniku — trzymany LPM rozbija go z cooldownem,
      // zamiast kopać blok leżący pod/za wagonikiem.
      const cartC = this.findMinecartTarget(4.2);
      const boatC = this.findBoatTarget(4.2);
      if (player && (!mob || player.dist < dist)) {
        this.breakProgress = 0; this.breakKey = ''; this.breakTickRemainder = 0;
        if (this.attackCooldown <= 0) this.attackPlayer(player.id);
      } else if (mob && dist < blockDist) {
        this.breakProgress = 0;
        this.breakKey = ''; this.breakTickRemainder = 0;
        if (this.attackCooldown <= 0) this.tryAttack();
      } else if (cartC && cartC.dist < blockDist) {
        this.breakProgress = 0;
        this.breakKey = ''; this.breakTickRemainder = 0;
        if (this.attackCooldown <= 0) {
          this.breakMinecart(cartC.index);
          this.attackCooldown = 0.25;
        }
      } else if (boatC && boatC.dist < blockDist) {
        this.breakProgress = 0;
        this.breakKey = ''; this.breakTickRemainder = 0;
        if (this.attackCooldown <= 0) {
          this.breakBoat(boatC.index);
          this.attackCooldown = 0.25;
        }
      } else if (t) {
        const held = this.selectedStack();
        const key = miningIdentity(t.x,t.y,t.z,t.id,held);
        if (!this.canModify(t.x,t.z)) { this.breakProgress = 0; this.breakKey = ''; this.breakTickRemainder = 0; this.crackMesh.visible = false; return; }
        if (this.mode === 'creative') {
          if (this.breakCooldown <= 0 && ITEMS[held?.id ?? 0]?.tool !== 'sword') { this.breakBlock(t.x, t.y, t.z); this.breakCooldown = 0.25; this.swingT = 0; }
        } else if (!miningDelayed) {
          if (key !== this.breakKey) {
            this.breakKey = key;
            this.breakProgress = 0; this.breakTickRemainder = 0;
            const hint = pickHint(t.id, this.selectedStack()?.id ?? 0);
            if (hint && !canHarvest(t.id, this.selectedStack()?.id ?? 0)) this.message(hint);
          }
          const def = BLOCKS[t.id];
          const damage = miningDamage(t.id, held?.id ?? 0, enchLevel(held, 'efficiency'), {
            underwater: isWater(this.blockAt(this.body.pos, this.eyeHeight)),
            onGround: this.body.onGround,
            aquaAffinity: enchLevel(this.armor[0], 'aquaaffinity') > 0,
          });
          if (damage > 0) {
            const next = advanceMining(this.breakProgress, this.breakTickRemainder ?? 0, dt, damage);
            this.breakProgress = next.progress; this.breakTickRemainder = next.remainder;
            this.digSoundTimer -= dt;
            if (this.swingT >= 1) this.swingT = 0;
            if (this.digSoundTimer <= 0) {
              this.digSoundTimer = 0.22;
              Sfx.playDig(def.sound, t.x + 0.5, t.y + 0.5, t.z + 0.5);
              this.spawnParticles(t.x + 0.5 + t.nx * 0.52, t.y + 0.5 + t.ny * 0.52, t.z + 0.5 + t.nz * 0.52, t.id, 2, 0.3);
            }
            if (this.breakProgress >= 1) {
              const broken = t.id;
              if (this.breakBlock(t.x, t.y, t.z)) {
                const wear = miningDurabilityCost(broken, held?.id ?? 0);
                if (wear) this.wearTool(wear);
                this.addExhaustion(0.005);
                if (damage < 1) this.breakCooldown = .25;
              }
              this.breakProgress = 0;
              this.breakKey = ''; this.breakTickRemainder = 0;
            }
          }
        }
      } else {
        this.breakProgress = 0;
        this.breakKey = ''; this.breakTickRemainder = 0;
      }
    } else {
      this.breakProgress = 0;
      this.breakKey = ''; this.breakTickRemainder = 0;
    }
    if (this.breakProgress > 0 && t) {
      this.crackMesh.visible = true;
      this.crackMesh.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);
      const stage = Math.min(9, Math.floor(this.breakProgress * 10));
      const mat = this.crackMesh.material as THREE.MeshBasicMaterial;
      if (mat.map !== this.crackTex[stage]) { mat.map = this.crackTex[stage]; mat.needsUpdate = true; }
    } else this.crackMesh.visible = false;

    if (this.mouseRight && this.placeCooldown <= 0) {
      // 2.3: wędka i lorneta reagują wyłącznie na naciśnięcie (mousedown sam
      // woła tryUse). Bez tego przytrzymane PPM wciągało świeżo zarzuconą
      // przynętę, a lorneta stale restartowała przybliżenie.
      const held = this.selectedStack();
      if (!held || (held.id !== I.FISHING_ROD && held.id !== I.SPYGLASS)) this.tryUse();
    }
    // 2.3: lorneta działa, dopóki prawy przycisk jest wciśnięty.
    if (!this.mouseRight && !this.touchInput) this.zooming = false;
    if (this.bowDraw >= 0) {
      if (this.selectedStack()?.id === I.BOW && this.ui === 'playing') {
        if (this.mouseRight) {
          this.bowDraw = Math.min(1, this.bowDraw + dt);
          if (this.swingT >= 1) this.swingT = 0.55;
        } else {
          this.releaseBow();
          // 2.5: cel dotyku czyścimy PO wystrzale – strzała leci pod palcem,
          // a nie w środek ekranu.
          this.touchAim = null;
        }
      } else {
        this.bowDraw = -1;
        this.touchAim = null;
      }
    }
    this.updateHand();
  }

  /**
   * 2.8: te trzy callbacki były tworzone od nowa dla KAŻDEGO moba w KAŻDEJ
   * klatce (kilkadziesiąt alokacji na sekundę). Teraz są stałymi metodami.
   */
  /** Callback dla mobów (strzałka binduje `this`); logika jest w metodzie prototypu. */
  private mobAttackPlayer = (dmg: number, mob: Mob) => this.mobMeleeHit(dmg, mob);

  private mobMeleeHit(dmg: number, mob: Mob) {
    if(this.mobSimulating){this.mobCaptures.get(this.mobCaptureRegion)?.hits.push({uid:crypto.randomUUID(),target:this.mobTargetId,mob:mob.netId,damage:dmg});return;}
    if (this.ui === 'dead') return;
    const from = mob.body.pos.clone().add(new THREE.Vector3(0, mob.body.h * 0.75, 0));
    const to = this.body.pos.clone().add(new THREE.Vector3(0, this.body.h * 0.5, 0)).sub(from);
    const distance = to.length();
    if (distance > 0) {
      to.divideScalar(distance);
      if (!this.clearShot(from.x, from.y, from.z, to.x, to.y, to.z, distance)) return;
    }
    // A raised shield halves the hit and absorbs most of the knockback.
    const shielded = this.holdingShield();
    if (shielded) {
      Sfx.playShield();
      this.wearShield(8);
      this.unlock('guardian');
    }
    this.damage(shielded ? Math.ceil(dmg / 2) : dmg, false, false, 'normal', { kind: 'mob', name: mobDisplayName(mob.type) });
    // 4.52: cios witherowego szkieleta niesie Zarazę (8 s, poziom II).
    if (mob.type === 'wither_skeleton') this.applyEffect('wither', 8, 1);
    if (this.mode === 'survival') {
      const p = this.body.pos;
      const dx = p.x - mob.body.pos.x, dz = p.z - mob.body.pos.z;
      const l = Math.hypot(dx, dz) || 1;
      this.body.vel.x += (dx / l) * (shielded ? 4 : 8);
      this.body.vel.z += (dz / l) * (shielded ? 4 : 8);
      this.body.vel.y = shielded ? 2 : 5;
    }
  }

  /** Callback dla mobów (strzałka binduje `this`); logika jest w metodzie prototypu. */
  private mobShootPlayer = (mob: Mob) => this.shootPlayer(mob);

  private shootPlayer(mob: Mob) {
    if(this.mobSimulating){this.mobCaptures.get(this.mobCaptureRegion)?.hits.push({uid:crypto.randomUUID(),target:this.mobTargetId,mob:mob.netId,damage:4,shoot:true});return;}
    const p = this.body.pos;
    // skeleton shot: aim slightly above the player's chest
    const from = new THREE.Vector3(mob.body.pos.x, mob.body.pos.y + mob.body.h * 0.85, mob.body.pos.z);
    const to = new THREE.Vector3(p.x, p.y + 1.0, p.z);
    const dir = to.sub(from).normalize();
    // 4.52: Blaze strzela płomienną kulą zamiast strzały.
    if (mob.type === 'blaze') this.spawnFireball(from.addScaledVector(dir, 0.6), dir, mob);
    else this.spawnArrow(from.addScaledVector(dir, 0.6), dir, 24, mob, 4);
  }

  private wolfBite = (target: Mob, wolf: Mob) => {
    target.damage(4, wolf.body.pos.x, wolf.body.pos.z, wolf);
    Sfx.playHurt();
  };

  private chestBreakQueue: {x:number;y:number;z:number}[]=[];
  private chestBreakTask: Promise<void>|null=null;
  private queueSharedChestBreak(x:number,y:number,z:number) {
    if(!this.chestBreakQueue.some(p=>p.x===x&&p.y===y&&p.z===z))this.chestBreakQueue.push({x,y,z});
    if(this.chestBreakTask)return;
    this.chestBreakTask=(async()=>{while(this.chestBreakQueue.length&&!this.sharedDisposed){
      if(this.sharedBusy){await new Promise(r=>setTimeout(r,100));continue;}
      const p=this.chestBreakQueue.shift()!,c=await this.loadSharedChest({...p,d:this.isInNether?'n':'o'},false);
      if(c&&!c.destroyed)await this.performSharedChestAction(c,()=>{for(const stack of this.chests.get(this.cKey(p.x,p.y,p.z))!.slots)if(stack)this.spawnDrop(stack.id,stack.count,p.x+.5,p.y+.5,p.z+.5,stack.dur,0,2,0,stack.ench,stack.name);this.chests.get(this.cKey(p.x,p.y,p.z))!.slots=Array(27).fill(null);},true);
    }})().finally(()=>{this.chestBreakTask=null;});
  }
  private requestedMobRegions() {
    const x=Math.floor(this.body.pos.x/MOB_REGION_SIZE),z=Math.floor(this.body.pos.z/MOB_REGION_SIZE),d=this.isInNether?'n' as const:'o' as const;
    return Array.from({length:9},(_,i)=>({d,x:x+i%3-1,z:z+Math.floor(i/3)-1}));
  }
  private applyMobExchange(result: MobExchange) {
    if(this.sharedDisposed)return;
    const old=new Map(this.mobs.map(m=>[m.netId,m]));
    const next:Mob[]=[]; this.mobRegions=new Map();
    for(const region of result.regions) {
      const key=mobRegionKey(region.d,region.x,region.z); this.mobRegions.set(key,region);
      for(const data of region.mobs) {
        let mob=old.get(data.id);const previousPosition=mob?.group.position.clone(), previousYaw=mob?.group.rotation.y;
        if(!mob) { mob=new Mob(data.type,...data.pos as [number,number,number],((data.state.profession as number??0)+.5)/PROFESSIONS.length,data.variant,data.state.woolColor as number);if(data.state.isTnt)this.setupSharedTnt(mob);this.scene.add(mob.group); }
        mob.restoreSnapshot(data);if(previousPosition){mob.group.position.copy(previousPosition);mob.group.rotation.y=previousYaw!;}mob.netRegion=key;next.push(mob);old.delete(data.id);
      }
    }
    for(const mob of this.mobs)if(!next.includes(mob)){this.scene.remove(mob.group);mob.dispose();}
    this.mobs=next;
    this.netApplying=true;try{for(const edit of result.edits??[])if((edit.d==='n')===this.isInNether)this.world.setBlock(edit.x,edit.y,edit.z,edit.id);}finally{this.netApplying=false;}
    for(const hit of result.hits??[]) {
      const uid='mob:'+hit.uid;if(this.pickupReceipts.has(uid)||hit.at!==undefined&&Date.now()-hit.at>2500)continue;
      if(this.sharedBusy) { this.deferredMobHits.push(hit);continue; }
      this.notePickupReceipt(uid);
      const mob=this.mobs.find(m=>m.netId===hit.mob);
      if(mob) { if(hit.shoot)this.mobShootPlayer(mob);else if(hit.explosion)this.damage(hit.damage);else if(mob.body.pos.distanceTo(this.body.pos)<5)this.mobAttackPlayer(hit.damage,mob); }
    }
  }
  private deferredMobHits: MobHit[]=[];
  private async flushSharedMobs() {
    const net=this.net;if(!net?.exchangeSharedMobs)return;
    const pending=this.mobUpdates,requested=this.requestedMobRegions();
    const result=await net.exchangeSharedMobs(requested,pending,{x:this.body.pos.x,y:this.body.pos.y,z:this.body.pos.z,d:this.isInNether?'n':'o'});
    if(this.sharedDisposed)return;
    if(this.mobContainerBackup){
      Object.assign(this,this.mobContainerBackup);this.mobContainerBackup=null;
      for(const edit of result.edits??[]){
        const key=(edit.d==='n'?'n:':'')+furnaceKey(edit.x,edit.y,edit.z);
        if(!isFurnaceBlock(edit.id))this.furnaces.delete(key);
        if(edit.id!==B.ANVIL)this.anvils.delete(key);
        if(edit.id!==B.BREWING)this.brewings.delete(key);
      }
    }
    this.mobUpdates=[];if(requested[0].d===(this.isInNether?'n':'o'))this.applyMobExchange(result);
  }
  private pollSharedMobs() {
    if(this.sharedBusy||this.mobTask||this.sharedDisposed||performance.now()-this.mobPollAt<350)return;
    this.mobPollAt=performance.now();
    this.mobTask=(async()=>{
      await this.flushSharedMobs();
      if(this.sharedBusy||this.sharedDisposed)return;
      const now=performance.now(),dt=Math.min(.4,Math.max(.05,(now-(this.mobStepAt||now-200))/1000));this.mobStepAt=now;
      const all=this.mobs,owned=all.filter(m=>this.mobRegions.get(m.netRegion)?.owner===this.net?.id);
      const ownedRegions=[...this.mobRegions.values()].filter(r=>r.owner===this.net?.id);
      if(!ownedRegions.length)return;
      this.mobCaptures=new Map(ownedRegions.map(r=>[mobRegionKey(r.d,r.x,r.z),{drops:[],hits:[],edits:[]}]));
      const world=this.world,proxy=Object.create(world) as World,edits=new Map<string,number>();
      proxy.getBlock=(x,y,z)=>edits.get(`${x},${y},${z}`)??world.getBlock(x,y,z);
      proxy.peekBlock=(x,y,z)=>edits.get(`${x},${y},${z}`)??world.peekBlock(x,y,z);
      proxy.setBlock=(x,y,z,id)=>{if(!this.canModify(x,z))return;edits.set(`${x},${y},${z}`,id);this.mobCaptures.get(this.mobCaptureRegion)?.edits.push({x,y,z,id,d:this.isInNether?'n':'o'});};
      const containers={furnaces:structuredClone(this.furnaces),anvils:structuredClone(this.anvils),brewings:structuredClone(this.brewings)};
      const containersBefore=JSON.stringify([...containers.furnaces,...containers.anvils,...containers.brewings]);
      this.world=proxy;this.mobs=owned;this.mobSimulating=true;
      // Simulation may update its model internally, but a network tick must not
      // bypass frame-by-frame presentation (the old 350ms visible teleport).
      const visuals = owned.map(m => ({m, position:m.group.position.clone(), rotation:m.group.rotation.clone()}));
      try { this.updateMobs(dt); }
      catch(error){Object.assign(this,containers);this.mobs=all;throw error;}
      finally {
        this.world=world;this.mobSimulating=false;
        for(const v of visuals){v.m.group.position.copy(v.position);v.m.group.rotation.copy(v.rotation);}
      }
      if(containersBefore!==JSON.stringify([...this.furnaces,...this.anvils,...this.brewings]))this.mobContainerBackup=containers;
      const simulated=this.mobs;
      // A home region is stable across cell boundaries; keep its entities in
      // the subscribed halo rather than creating/deleting them on each viewer.
      for(const mob of simulated) {
        const region=this.mobRegions.get(mob.netRegion)!;
        mob.body.pos.x=THREE.MathUtils.clamp(mob.body.pos.x,region.x*128-32,(region.x+1)*128+32);
        mob.body.pos.z=THREE.MathUtils.clamp(mob.body.pos.z,region.z*128-32,(region.z+1)*128+32);
      }
      this.mobUpdates=ownedRegions.map(r=>({...r,mobs:simulated.filter(m=>m.netRegion===mobRegionKey(r.d,r.x,r.z)).map(m=>m.snapshot()),...this.mobCaptures.get(mobRegionKey(r.d,r.x,r.z))!}));
      this.mobs=[...all.filter(m=>!owned.includes(m)),...simulated];
    })().catch(()=>{/* Preserve the exact pending snapshot/drop IDs until CAS resolves it. */}).finally(()=>{this.mobTask=null;});
  }
  private sharedMobAction(mob: Mob,action:()=>void): boolean {
    if(!this.sharedMobs||this.sharedExecuting||this.mobSimulating)return false;
    if(this.sharedDisposed)return true;
    this.runSharedMobAction(mob.netRegion,action);return true;
  }
  /** Optimistic damage with per-tick coalescing. The action runs now (input
   * stays live); its effect decides the commit: damage-only region states are
   * pushed without a preflight round-trip, loot/edit effects escalate to the
   * fenced atomic transfer. One commit per region per tick, one per death. */
  private runSharedMobAction(key: string, action: () => void) {
    let bucket = this.mobBuckets.get(key);
    if (!bucket) {
      const region = this.mobRegions.get(key);
      if (!region) { void this.performSharedMobAction(key, action); return; }
      bucket = { before: this.buildProfile(), original: this.mobs.filter(m => m.netRegion === key).map(m => m.snapshot()), drops: [], edits: [], effectful: false };
      this.mobBuckets.set(key, bucket);
    }
    const world = this.world, changes = new Map<string, number>(), proxy = Object.create(world) as World;
    proxy.getBlock = (x, y, z) => changes.get(`${x},${y},${z}`) ?? world.getBlock(x, y, z);
    proxy.peekBlock = (x, y, z) => changes.get(`${x},${y},${z}`) ?? world.peekBlock(x, y, z);
    proxy.setBlock = (x, y, z, id) => { if (!this.canModify(x, z)) return; changes.set(`${x},${y},${z}`, id); bucket.edits.push({ x, y, z, id, d: this.isInNether ? 'n' : 'o' }); };
    const previousDrops = this.sharedDrops;
    this.world = proxy; this.sharedDrops = bucket.drops; this.sharedExecuting = true;
    try {
      action();
      for (const mob of this.mobs.filter(m => m.netRegion === key && m.dead && !m.looted)) { mob.looted = true; if (!mob.exploded) this.mobLoot(mob); }
    } catch (error) {
      // The fenced rollback semantics of performSharedMobAction also apply to
      // queued effects: never commit a half-applied local action.
      this.mobBuckets.delete(key);
      this.applySharedProfile(bucket.before);
      const region = this.mobRegions.get(key);
      if (region && bucket.original.length) this.applyMobExchange({ regions: [...this.mobRegions.values()].map(r => r === region ? { ...r, mobs: bucket.original } : r), hits: [], edits: [] });
      this.message(error instanceof Error ? error.message : 'Nie potwierdzono operacji moba.');
      return;
    } finally {
      this.sharedExecuting = false; this.world = world; this.sharedDrops = previousDrops;
    }
    if (bucket.drops.length || bucket.edits.length) bucket.effectful = true;
    if (!this.mobFlushTask) this.mobFlushTask = this.flushMobBuckets().finally(() => { this.mobFlushTask = null; if (this.mobBuckets.size && !this.sharedDisposed) this.mobFlushTask = this.flushMobBuckets().finally(() => { this.mobFlushTask = null; }); });
  }
  private async flushMobBuckets() {
    // Same-tick hits merge into one bucket before the first commit starts.
    await Promise.resolve();
    while (this.mobBuckets.size && !this.sharedDisposed) {
      if (this.sharedBusy && !this.mobActionBusy) { await new Promise(r => setTimeout(r, 50)); continue; }
      const entry = this.mobBuckets.entries().next().value as [string, typeof this.mobBuckets extends Map<string, infer V> ? V : never] | undefined;
      if (!entry) break;
      const [key, bucket] = entry;
      this.mobBuckets.delete(key);
      this.sharedBusy = true; this.mobActionBusy = true;
      try {
        if (bucket.effectful) await this.commitMobBucket(key, bucket);
        else await this.commitMobDamageBucket(key);
      } finally {
        this.sharedBusy = false; this.mobActionBusy = false;
        if (this.sharedDisposed) { this.mobBuckets.clear(); return; }
        this.updateHand(); this.emitHud();
        for (const packet of this.sharedMessages.splice(0)) this.onNetMessage(packet);
        if (this.deferredMobHits.length) this.applyMobExchange({ regions: [...this.mobRegions.values()], hits: this.deferredMobHits.splice(0), edits: [] });
      }
    }
  }
  /** Damage-only: one `mconline_mob_action` commit without the preflight/WAL.
   * A rejected/lost commit self-heals through the next region snapshot. */
  private async commitMobDamageBucket(key: string) {
    const net = this.net;
    const region = this.mobRegions.get(key);
    if (!net?.commitMobDamage || !region) return;
    try {
      const result = await net.commitMobDamage(this.buildProfile(), { ...region, mobs: this.mobs.filter(m => m.netRegion === key).map(m => m.snapshot()) });
      if (this.sharedDisposed) return;
      const regions = [...this.mobRegions.values()].map(r => mobRegionKey(r.d, r.x, r.z) === key ? result.region : r);
      this.applyMobExchange({ regions, hits: [], edits: result.edits ?? [] });
    } catch { /* optimistic damage self-heals from the next snapshot */ }
  }
  /** Loot/edit effects keep the fenced transfer: preflight first, then the
   * already-applied optimistic result is committed (or rolled back) whole. */
  private async commitMobBucket(key: string, bucket: { before: PlayerProfile; original: ReturnType<Mob['snapshot']>[]; drops: SharedDrop[]; edits: NetEdit[]; effectful: boolean }) {
    const net = this.net;
    if (!net?.commitSharedMobs || !net.prepareSharedAction) return;
    try {
      await net.prepareSharedAction(bucket.before);
      if (this.sharedDisposed) { net.abortPreparedSharedAction?.(); return; }
      const region = this.mobRegions.get(key);
      if (!region) throw Error('Mob opuścił aktywny region.');
      const result = await net.commitSharedMobs(this.buildProfile(), { ...region, mobs: this.mobs.filter(m => m.netRegion === key).map(m => m.snapshot()) }, bucket.drops, bucket.edits);
      if (this.sharedDisposed) return;
      const profile = sanitizeProfile(result.profile); if (!profile) throw Error('Nieprawidłowe potwierdzenie ekwipunku.');
      this.applySharedProfile(profile);
      const regions = [...this.mobRegions.values()].map(r => mobRegionKey(r.d, r.x, r.z) === key ? result.region : r);
      this.applyMobExchange({ regions, hits: [], edits: result.edits ?? [] });
      if (!result.committed) this.message('Stan moba zmienił się. Operacja nie zabrała przedmiotów; spróbuj ponownie.');
    } catch (error) {
      net.abortPreparedSharedAction?.();
      this.applySharedProfile(bucket.before);
      const region = this.mobRegions.get(key);
      if (region && bucket.original.length) this.applyMobExchange({ regions: [...this.mobRegions.values()].map(r => r === region ? { ...r, mobs: bucket.original } : r), hits: [], edits: [] });
      this.message(error instanceof Error ? error.message : 'Nie potwierdzono operacji moba.');
    }
  }
  private async performSharedMobAction(key:string,action:()=>void) {
    const net=this.net;if(!net?.commitSharedMobs||!net.prepareSharedAction||this.sharedBusy||this.sharedDisposed)return;
    this.sharedBusy=true;this.mobActionBusy=true;const before=this.buildProfile();let original:ReturnType<Mob['snapshot']>[]=[];
    try {
      await this.mobTask;await this.flushSharedMobs();
      if(this.sharedDisposed)return;
      const region=this.mobRegions.get(key);if(!region)throw Error('Mob opuścił aktywny region.');
      original=this.mobs.filter(m=>m.netRegion===key).map(m=>m.snapshot());
      await net.prepareSharedAction(before);
      if(this.sharedDisposed){net.abortPreparedSharedAction?.();return;}
      this.sharedDrops=[];this.sharedExecuting=true;
      const world=this.world,edits:NetEdit[]=[],changes=new Map<string,number>(),proxy=Object.create(world) as World;
      proxy.getBlock=(x,y,z)=>changes.get(`${x},${y},${z}`)??world.getBlock(x,y,z);
      proxy.peekBlock=(x,y,z)=>changes.get(`${x},${y},${z}`)??world.peekBlock(x,y,z);
      proxy.setBlock=(x,y,z,id)=>{if(!this.canModify(x,z))return;changes.set(`${x},${y},${z}`,id);edits.push({x,y,z,id,d:this.isInNether?'n':'o'});};
      this.world=proxy;
      try {action();for(const mob of this.mobs.filter(m=>m.netRegion===key&&m.dead&&!m.looted)){mob.looted=true;if(!mob.exploded)this.mobLoot(mob);}}
      finally {this.sharedExecuting=false;this.world=world;}
      const result=await net.commitSharedMobs(this.buildProfile(),{...region,mobs:this.mobs.filter(m=>m.netRegion===key).map(m=>m.snapshot())},this.sharedDrops,edits);
      if(this.sharedDisposed)return;
      const profile=sanitizeProfile(result.profile);if(!profile)throw Error('Nieprawidłowe potwierdzenie ekwipunku.');
      this.applySharedProfile(profile);
      const regions=[...this.mobRegions.values()].map(r=>mobRegionKey(r.d,r.x,r.z)===key?result.region:r);
      this.applyMobExchange({regions,hits:[],edits:result.edits??[]});
      if(!result.committed)this.message('Stan moba zmienił się. Operacja nie zabrała przedmiotów; spróbuj ponownie.');
    } catch(error) {
      net.abortPreparedSharedAction?.();
      this.applySharedProfile(before);
      const region=this.mobRegions.get(key);
      if(region&&original.length)this.applyMobExchange({regions:[...this.mobRegions.values()].map(r=>r===region?{...r,mobs:original}:r),hits:[],edits:[]});
      this.message(error instanceof Error?error.message:'Nie potwierdzono operacji moba.');
    } finally {
      this.sharedBusy=false;this.mobActionBusy=false;this.sharedExecuting=false;this.sharedDrops=[];if(this.sharedDisposed)return;this.updateHand();this.emitHud();
      for(const packet of this.sharedMessages.splice(0))this.onNetMessage(packet);
      if(this.deferredMobHits.length)this.applyMobExchange({regions:[...this.mobRegions.values()],hits:this.deferredMobHits.splice(0),edits:[]});
    }
  }

  private presentMob(mob: Mob, dt: number, interval = .35) {
    mob.group.visible = mob.body.pos.distanceToSquared(this.body.pos) <= (96 * this.entityDistance) ** 2;
    if (!mob.group.visible) return;
    if (!this.mobMotion) this.mobMotion = new WeakMap();
    let motion = this.mobMotion.get(mob);
    if (!motion) { motion = new MobMotion(); this.mobMotion.set(mob, motion); }
    const swing = motion.present(this.world, mob.body, mob.group, mob.yaw, dt, interval);
    if (!mob.dead) mob.animateLimbs(swing);
    mob.group.rotation.z = mob.dead ? Math.min(Math.PI / 2, mob.deathTime * 6) : 0;
  }

  private updateMobs(dt: number) {
    if(this.sharedMobs&&!this.mobSimulating) {
      this.pollSharedMobs();
      for(const mob of this.mobs) this.presentMob(mob, dt);
      return;
    }
    const neighbours = mobNeighbours(this.mobs);
    const p = this.body.pos;
    const dl = this.daylight();
    const peaceful = this.mode === 'creative';
    // 4.52.6: mechaniki skulku (1.19) – krzykacz, czujniki, ciemność.
    this.sculkTick(dt);
    for (let mi = 0; mi < this.mobs.length; mi++) {
      const m = this.mobs[mi];
      if(this.mobSimulating)this.mobCaptureRegion=m.netRegion;
      // Also gate post-AI daylight/audio work: heightAt would otherwise create
      // the missing chunk even when Mob.update correctly refused to simulate.
      if (!mobAreaLoaded(this.world, m.body)) { m.group.visible = false; continue; }
      // Distant AI runs every 2–6 frames. Accumulate the real elapsed time
      // (frames can differ in duration); presentation still runs on skipped frames.
      const dist = m.body.pos.distanceTo(p);
      m.group.visible = dist <= 96 * this.entityDistance;
      let mdt = dt;
      let skip = false;
      let interval = 1;
      if (!this.mobElapsed) this.mobElapsed = new WeakMap();
      const elapsed = (this.mobElapsed.get(m) ?? 0) + dt;
      if (this.entityCulling && !m.dead && dist > 48) {
        const iv = Math.max(1, Math.round(entityTickInterval(dist) * this.governor.profile.entityScale));
        interval = iv;
        skip = (this.frameNo + mi) % iv !== 0;
        mdt = Math.min(.4, elapsed);
      }
      if (skip && !this.mobSimulating) { this.mobElapsed.set(m, elapsed); this.presentMob(m, dt, Math.min(.4, dt * interval)); continue; }
      this.mobElapsed.set(m, 0);
      let target=p;
      this.mobTargetId=this.net?.id??'';
      if(this.mobSimulating)for(const [id,other] of this.combatPlayers)if(other.d===(this.isInNether?'n':'o')&&other.alive!==false&&other.mode!=='creative'&&performance.now()-other.seen<2500) {
        const candidate=new THREE.Vector3(other.x,other.y,other.z);if(candidate.distanceTo(m.body.pos)<target.distanceTo(m.body.pos)){target=candidate;this.mobTargetId=id;}
      }
      const visualPosition = interval > 1 && !this.mobSimulating ? m.group.position.clone() : null;
      const visualYaw = m.group.rotation.y;
      m.update(this.mobSimulating?dt:mdt, this.world, target, this.mobAttackPlayer, this.mobShootPlayer, peaceful, this.mobs, this.wolfBite, neighbours(m));
      // 4.52.6: warden (1.19) – soniczny cios PRZEZ ściany (bez testu LOS)
      // zadaje8 i odrzuca; obecność w14 blokach nakłada Ciemność.
      if (m.type === 'warden' && !m.dead) {
        const wdist = m.body.pos.distanceTo(p);
        if (!peaceful && wdist < 16 && Math.abs(this.body.pos.y - m.body.pos.y) < 6 && m.attackCooldown <= 0) {
          m.attackCooldown = 3 + Math.random();
          Sfx.playSonicBoom(m.body.pos.x, m.body.pos.y + 1.6, m.body.pos.z);
          this.spawnParticles(m.body.pos.x, m.body.pos.y + 1.6, m.body.pos.z, B.SCULK, 10, 0.7);
          if (this.mobSimulating) {
            this.mobCaptures.get(this.mobCaptureRegion)?.hits.push({ uid: crypto.randomUUID(), target: this.mobTargetId, mob: m.netId, damage: 8 });
          } else if (this.ui !== 'dead') {
            this.damage(8, false, false, 'normal', { kind: 'mob', name: mobDisplayName('warden') });
            const kx = this.body.pos.x - m.body.pos.x, kz = this.body.pos.z - m.body.pos.z;
            const kl = Math.hypot(kx, kz) || 1;
            this.body.vel.x += (kx / kl) * 7;
            this.body.vel.z += (kz / kl) * 7;
            this.body.vel.y = Math.max(this.body.vel.y, 5);
          }
        }
        if (wdist < 14) this.applyEffect('darkness', 5);
      }
      if (visualPosition) { m.group.position.copy(visualPosition); m.group.rotation.y = visualYaw; this.presentMob(m, dt, mdt); }
      // 4.52: płonący mob rzuca iskrami ognia.
      if (!m.dead && m.fireTime > 0 && Math.random() < dt * 8) {
        this.spawnParticles(m.body.pos.x + (Math.random() - 0.5) * 0.5, m.body.pos.y + m.body.h * 0.5, m.body.pos.z + (Math.random() - 0.5) * 0.5, B.FIRE, 1, 0.2);
      }
      // 2.31: kroki mobów – wanilia gra `step` co ok. 0,35 s chodu, więc
      // liczymy przebytą drogę, a nie czas (stojący mob nie stuka).
      if (!m.dead && m.body.onGround) {
        const moved = Math.hypot(m.body.vel.x, m.body.vel.z) * mdt;
        m.stepDist += moved;
        if (m.stepDist > (m.type === 'chicken' ? 0.85 : 1.45) && m.body.pos.distanceTo(p) < 16) {
          m.stepDist = 0;
          const ground = this.world.peekBlock(Math.floor(m.body.pos.x), Math.floor(m.body.pos.y - .05), Math.floor(m.body.pos.z));
          Sfx.playMobStep(m.type, m.body.pos.x, m.body.pos.y, m.body.pos.z, BLOCKS[ground]?.sound ?? 'stone');
        }
      }
      if (m.soundTimer <= 0) {
        m.soundTimer = 6 + Math.random() * 12;
        // Głos słychać z 24 bloków (waniliowe `attenuation_distance` 16–32).
        if (m.body.pos.distanceTo(p) < 24) Sfx.playMob(m.type, 'idle', m.body.pos.x, m.body.pos.y + m.body.h * 0.8, m.body.pos.z);
      }
      // mob burn in daylight (but never under the Nether roof)
      if (m.type === 'zombie' && dl > 0.7 && !m.dead && !this.isInNether) {
        const exposed = m.body.pos.y >= this.world.heightAt(Math.floor(m.body.pos.x), Math.floor(m.body.pos.z));
        if (exposed) {
          m.health -= dt * 2;
          if (Math.random() < dt * 8) this.spawnSmoke(m.body.pos.x, m.body.pos.y + 1.5, m.body.pos.z, 1, 0.5);
          if (m.health <= 0) { m.dead = true; m.deathTime = 0; }
        }
      }
    }
    // remove dead / far
    for (const m of this.mobs) {
      // 4.52.4: piglin w Overworldie zombifikuje się po5 min (1.16), a na
      // bieżąco wie, czy gracz ma złoty pancerz (neutralność i barter).
      if (m.type === 'piglin' && !m.dead) {
        m.goldSafe = this.wearsGoldArmor();
        if (this.isInNether) m.overworldTime = 0;
        else if ((m.overworldTime += dt) >= 300) m.zombify();
      }
      // 2.31: własny dźwięk śmierci, grany raz przy zejściu zdrowia do zera.
      if(this.mobSimulating)this.mobCaptureRegion=m.netRegion;
      if (m.dead && !m.deathCried) {
        m.deathCried = true;
        Sfx.playMob(m.type, 'death', m.body.pos.x, m.body.pos.y + m.body.h * 0.8, m.body.pos.z);
      }
      if (m.exploded && !m.looted) {
        m.looted = true;
        if(m.isTnt)this.explode(m.body.pos.x,m.body.pos.y+.6,m.body.pos.z,4,m);
        else this.explode(m.body.pos.x, m.body.pos.y + 0.6, m.body.pos.z, 3.2, m);
      } else if (m.dead && !m.looted) {
        m.looted = true;
        this.mobLoot(m);
      }
    }
    this.mobs = this.mobs.filter((m) => {
      // Mieszkańcy i golemy trzymają się osady – nie znikają tuż za jej granicą.
      const far = !this.mobSimulating && m.body.pos.distanceTo(p) > (isVillageMob(m.type) ? 240 : 90);
      const gone = (m.dead && m.deathTime > 0.9) || far || m.body.pos.y < -10;
      if (gone) {
        if (m.dead && !far) this.spawnSmoke(m.body.pos.x, m.body.pos.y + 0.5, m.body.pos.z, 10, 1);
        this.scene.remove(m.group);
        m.dispose();
      }
      return !gone;
    });

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && !this.net?.city) {
      this.spawnTimer = 1.5;
      const alive = this.mobs.filter((m) => !m.dead);
      const hostile = alive.filter((m) => HOSTILE_MOBS.has(m.type)).length;
      const passive = alive.length - hostile;
      const tryPos = (minD: number, maxD: number) => {
        const ang = Math.random() * Math.PI * 2;
        const dist = minD + Math.random() * (maxD - minD);
        const x = Math.floor(p.x + Math.cos(ang) * dist), z = Math.floor(p.z + Math.sin(ang) * dist);
        if (!this.world.hasChunk(Math.floor(x / CS), Math.floor(z / CS))) return null;
        const h = this.world.heightAt(x, z);
        if (h < 12) return null; // studnia lawy albo dziura – nigdy nie spawnuj na dnie świata
        const top = this.world.getBlock(x, h, z);
        if (IS_SOLID[this.world.getBlock(x, h + 1, z)] || IS_SOLID[this.world.getBlock(x, h + 2, z)]) return null;
        return { x: x + 0.5, y: h + 1, z: z + 0.5, top };
      };
      if (!this.isInNether && !this.isInEnd && passive < 14 && dl > 0.5) {
        const pos = tryPos(20, 48);
        const desert = !!pos && pos.top === B.SAND && this.world.surface(pos.x, pos.z).biome === 'Pustynia';
        if (pos && (pos.top === B.GRASS || desert)) {
          const roll = Math.random();
          // 4.52.5: koza (1.17) wchodzi do tabeli lądowej (5%).
          // 4.52.7: wielbłąd (1.20) rodzi się na piasku pustyni.
          const type: MobType = desert && roll < 0.45 ? 'camel'
            : roll < 0.05 ? 'goat' : roll < 0.13 ? 'wolf' : roll < 0.23 ? 'horse' : roll < 0.29 ? 'cat' : roll < 0.53 ? 'cow' : roll < 0.73 ? 'chicken' : roll < 0.91 ? 'pig' : 'sheep';
          const n = type === 'horse' || type === 'cat' || type === 'camel' ? 1 : type === 'chicken' ? 1 + Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n; i++) this.spawnMob(type, pos.x + (Math.random() - 0.5) * 2, pos.y + 0.1, pos.z + (Math.random() - 0.5) * 2);
        } else if (pos && isWater(pos.top)) {
          // 4.52.1: w oceanie rodzą się delfiny, w innych wodach – kałamarnice.
          const watery = this.world.surface(pos.x, pos.z);
          const dolphins = this.mobs.filter((m) => m.type === 'dolphin' && !m.dead).length;
          if (watery.biome === 'Ocean' && dolphins < 3 && Math.random() < 0.5) {
            this.spawnMob('dolphin', pos.x, pos.y - 0.8, pos.z);
          } else if (this.mobs.filter((m) => (m.type === 'squid' || m.type === 'glow_squid') && !m.dead).length < 4) {
            // 4.52.5: w wodach rzadko ambystoma (15%), a kałamarnica z25%
            // szansą jest świecąca (1.17).
            const wateryRoll = Math.random();
            if (wateryRoll < 0.15) this.spawnMob('axolotl', pos.x, pos.y - 0.6, pos.z);
            else this.spawnMob(wateryRoll < 0.4 ? 'glow_squid' : 'squid', pos.x, pos.y - 1.2, pos.z);
          }
        }
      }
      if (this.isInNether) {
        // Nether: piwniczne bestie zawsze, a Ghasty tylko w otwartej przestrzeni.
        if (hostile < 8) {
          const pos = tryPos(16, 40);
          if (pos && IS_SOLID[pos.top] && pos.top !== B.LEAVES && pos.top !== B.LAVA) {
            const roll = Math.random();
            if (pos.top === B.NETHER_BRICKS) {
              // Nether Fortress: Blazes and Wither Skeletons patrol the fortress corridors!
              const type: MobType = roll < 0.5 ? 'blaze' : 'wither_skeleton';
              this.spawnMob(type, pos.x, pos.y + (type === 'blaze' ? 1.2 : 0.1), pos.z);
            } else if (roll < 0.25 && this.openAir(pos.x, pos.y + 1, pos.z, 1, 5)) {
              this.spawnMob('ghast', pos.x, pos.y + 3, pos.z);
            } else {
              const type: MobType = roll < 0.22 ? 'piglin' : roll < 0.40 ? 'zombified_piglin' : roll < 0.50 ? 'hoglin' : roll < 0.66 ? 'blaze' : roll < 0.78 ? 'wither_skeleton' : roll < 0.89 ? 'zombie' : 'skeleton';
              this.spawnMob(type, pos.x, pos.y + 0.1, pos.z);
            }
          }
        }
      } else if (hostile < 8 && dl < 0.4) {
        const pos = tryPos(18, 40);
        if (pos && IS_SOLID[pos.top] && pos.top !== B.LEAVES) {
          const roll = Math.random();
          // 4.52.9 (1.21): Bagniak pojawia się w Bagnie zamiast szkieletu
          // (jak w Java – torfowiska to jego teren łowiecki).
          const swamp = this.world.surface(pos.x, pos.z).biome === 'Bagno';
          const type: MobType = roll < 0.25 ? 'creeper' : roll < 0.6 ? 'zombie' : swamp ? 'bogged' : 'skeleton';
          this.spawnMob(type, pos.x, pos.y + 0.1, pos.z);
        }
      }
      this.spawnVillageFolk();
      if (hostile < 6) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 14 + Math.random() * 22;
        const x = Math.floor(p.x + Math.cos(ang) * dist);
        const z = Math.floor(p.z + Math.sin(ang) * dist);
        if (this.world.hasChunk(Math.floor(x / CS), Math.floor(z / CS))) {
          const ceiling = this.world.heightAt(x, z) - 2; // hoisted out of the scan loop
          for (let y = Math.floor(p.y) + 2; y > 8 && y > p.y - 18; y--) {
            const here = this.world.peekBlock(x, y, z);
            const below = this.world.peekBlock(x, y - 1, z);
            if (here === B.AIR && this.world.peekBlock(x, y + 1, z) === B.AIR && IS_SOLID[below] && below !== B.LEAVES && y < ceiling) {
              const roll = Math.random();
              const type: MobType = roll < 0.3 ? 'creeper' : roll < 0.65 ? 'zombie' : 'spider';
              this.spawnMob(type, x + 0.5, y, z + 0.5);
              break;
            }
          }
        }
      }
    }
  }

  private updateEntities(dt: number) {
    this.updateParticles(dt);
    // TNT
    const done: TNTEntity[] = [];
    for (const t of this.tnts) {
      t.fuse -= dt;
      t.body.vel.y -= 25 * dt;
      t.body.vel.x *= 0.95;
      t.body.vel.z *= 0.95;
      stepBody(this.world, t.body, dt);
      t.mesh.position.set(t.body.pos.x, t.body.pos.y + 0.49, t.body.pos.z);
      const flash = Math.floor(t.fuse * 5) % 2 === 0;
      (t.mesh.material as THREE.MeshBasicMaterial).color.setScalar(flash ? 2.5 : 1);
      const sc = t.fuse < 0.3 ? 1 + (0.3 - t.fuse) * 0.6 : 1;
      t.mesh.scale.setScalar(sc);
      if (t.fuse <= 0) done.push(t);
    }
    for (const t of done) {
      this.tnts.splice(this.tnts.indexOf(t), 1);
      this.scene.remove(t.mesh);
      (t.mesh.material as THREE.Material).dispose();
      this.explode(t.body.pos.x, t.body.pos.y + 0.5, t.body.pos.z, 4, t.owner);
    }
  }

  /** F2 screenshot capture: renders a clean frame and downloads a timestamped PNG. */
  takeScreenshot() {
    try {
      this.firstPerson.showHands = this.cameraMode === 0 && !this.hideHud;
      this.firstPerson.render(this.renderer, this.scene, this.camera);
      const dataUrl = this.renderer.domElement.toDataURL('image/png');
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const filename = `minecraft-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}.${pad(now.getMinutes())}.${pad(now.getSeconds())}.png`;
      const link = document.createElement('a');
      link.download = filename;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
      this.message(`Zapisano zrzut ekranu jako ${filename}`);
    } catch {
      this.message('Nie udało się zapisać zrzutu ekranu.');
    }
  }

  private ensureSelfAvatar(): RemoteAvatar {
    if (!this.selfAvatar) {
      const av = this.makeAvatar(this.netName || 'Gracz', this.netHue, this.netSkin);
      if (av.tag) av.tag.visible = false;
      this.scene.add(av.group);
      this.selfAvatar = av;
    }
    return this.selfAvatar;
  }

  private disposeSelfAvatar() {
    const a = this.selfAvatar;
    if (!a) return;
    this.scene.remove(a.group);
    a.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      for (const one of Array.isArray(mat) ? mat : mat ? [mat] : []) {
        const map = (one as THREE.SpriteMaterial).map;
        if (map !== this.atlasTex && !one.userData.borrowedMap) map?.dispose();
        one.dispose();
      }
    });
    this.selfAvatar = null;
  }

  private updateCamera(dt: number) {
    const b = this.body;
    const cam = this.camera;
    // 2.31: uszy gracza = kamera. Od tej pozycji liczone jest tłumienie
    // i panorama każdego dźwięku w świecie (moby, bloki, skrzynie).
    // 2.30: kołysanie kamery 1:1 z grą – pionowe podbicie i boczny ruch na
    // zmianę, prostopadle do kierunku patrzenia. Amplituda rośnie z prędkością
    // i wygasa po zatrzymaniu, a przełącznik „Kołysanie kamery” jest
    // respektowany (wcześniej ustawienie nic nie robiło).
    const amp = this.viewBobbing ? this.bobAmp : 0;
    const bob = this.cameraMode === 0 ? Math.sin(this.bobPhase * Math.PI) * 0.045 * amp : 0;
    const bobX = this.cameraMode === 0 ? Math.cos(this.bobPhase * Math.PI * 0.5) * 0.03 * amp : 0;
    const eyeX = b.pos.x + Math.cos(this.yaw) * bobX;
    const eyeY = b.pos.y + this.eyeHeight + Math.abs(bob);
    const eyeZ = b.pos.z - Math.sin(this.yaw) * bobX;

    if (this.cameraMode === 0) {
      cam.position.set(eyeX, eyeY, eyeZ);
      cam.rotation.set(this.pitch, this.yaw, 0);
      if (this.selfAvatar) this.selfAvatar.group.visible = false;
    } else {
      // F5 third-person camera: mode 1 = behind player, mode 2 = front-facing selfie.
      const sign = this.cameraMode === 1 ? 1 : -1;
      const cosP = Math.cos(this.pitch);
      const dirX = Math.sin(this.yaw) * cosP * sign;
      const dirY = -Math.sin(this.pitch) * sign;
      const dirZ = Math.cos(this.yaw) * cosP * sign;
      const maxDist = 4.0;
      let dist = maxDist;
      for (let d = 0.25; d <= maxDist; d += 0.15) {
        const sx = eyeX + dirX * d;
        const sy = eyeY + dirY * d;
        const sz = eyeZ + dirZ * d;
        const hit = this.world.peekBlock(Math.floor(sx), Math.floor(sy), Math.floor(sz));
        if (IS_SOLID[hit]) {
          dist = Math.max(0.25, d - 0.28);
          break;
        }
      }
      cam.position.set(eyeX + dirX * dist, eyeY + dirY * dist, eyeZ + dirZ * dist);
      if (this.cameraMode === 1) {
        cam.rotation.set(this.pitch, this.yaw, 0);
      } else {
        cam.rotation.set(-this.pitch, this.yaw + Math.PI, 0);
      }
      // Update local third-person 3D player model (skin, armor, held items, sneak, walk, swing).
      const av = this.ensureSelfAvatar();
      av.group.visible = true;
      av.group.position.set(b.pos.x, b.pos.y, b.pos.z);
      av.group.rotation.y = this.yaw;
      av.head.rotation.x = this.pitch;
      const speed = Math.hypot(b.vel.x, b.vel.z);
      const want = Math.min(1, speed / 3.2) * 0.55;
      av.swing += (want - av.swing) * Math.min(1, dt * 10);
      av.walk += dt * Math.min(9, speed * 1.7);
      const swing = Math.sin(av.walk) * av.swing;
      const sneaking = !this.flying && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
      av.sneak = sneaking;
      av.sneakBlend += ((sneaking ? 1 : 0) - av.sneakBlend) * Math.min(1, dt * 14);
      av.figure.position.y = -0.18 * av.sneakBlend;
      av.figure.rotation.x = 0.24 * av.sneakBlend;
      const punch = this.swingT > 0 ? Math.sin(this.swingT * Math.PI) * 1.15 : 0;
      av.legL.rotation.x = swing;
      av.legR.rotation.x = -swing;
      av.armL.rotation.x = -swing * 0.8;
      av.armR.rotation.x = swing * 0.8 + punch;
      av.held = this.selectedStack()?.id ?? 0;
      av.offhand = this.inventory.offhand?.id ?? 0;
      av.alive = this.ui !== 'dead';
      av.armor.update(this.armor.map((s) => s?.id ?? 0));
      this.updateRemoteHeld(av);
    }

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      cam.rotation.z = damageRoll(this.shake, this.damageTilt);
    }
    Sfx.setListener(cam.position.x, cam.position.y, cam.position.z, this.yaw);
    let targetFov = movementFov(this.fovBase, this.sprinting, this.flying, this.fovEffects);
    // 2.3: lorneta zwęża pole widzenia do szpilkowatego „dalekiego oka”.
    if (this.zooming && this.ui === 'playing') targetFov = Math.min(targetFov, 24);
    cam.fov += (targetFov - cam.fov) * smoothAlpha(dt, 8);
    cam.updateProjectionMatrix();

    // hand
    const sw = Math.sin(this.swingT * Math.PI);
    this.hand.position.set(bobX - sw * 0.25, -Math.abs(bob) * 0.6 + sw * 0.12, -sw * 0.15);
    this.hand.rotation.set(-sw * 0.9, sw * 0.4, 0);
    this.offHand.position.set(-bobX, -Math.abs(bob) * 0.6, 0);
  }

  /** 2.8: kolory nieba trzymane raz, bez alokacji w każdej klatce. */
  private skyDay = new THREE.Color(0.47, 0.66, 1.0);
  private skyNight = new THREE.Color(0.012, 0.015, 0.05);
  private skySunset = new THREE.Color(1.0, 0.5, 0.25);
  private skyStorm = new THREE.Color(0.85, 0.88, 1);
  private skyColor = new THREE.Color();
  private skySunDir = new THREE.Vector3();

  /**
   * 2.8.1: światło trzymanego przedmiotu. Pochodnia (albo latarnia,
   * jasnogłaz, ognisko, grzyboświatło, zapalona lampa czerwonego kamienia)
   * naprawdę oświetla najbliższe bloki – także w jaskini i w Netherze.
   */
  private updateHeldLight() {
    const stack = this.selectedStack();
    const power = (stack && HELD_LIGHT_ITEMS.has(stack.id)) || (this.inventory.offhand && HELD_LIGHT_ITEMS.has(this.inventory.offhand.id)) ? HELD_POWER : 0;
    if (power > 0) {
      const t = performance.now();
      const flicker = 0.93 + Math.sin(t * 0.006) * 0.045 + Math.sin(t * 0.017) * 0.025;
      this.heldLight.strength = power * flicker;
    } else {
      this.heldLight.strength = 0;
    }
    // Pozycja: oczy gracza, lekko przed nim – blask pada na to, na co patrzy.
    const cp = this.camera.position;
    this.heldLight.pos.set(cp.x, cp.y, cp.z);
    const sources = [...this.remotes.values()]
      .filter(a => a.alive !== false && a.group.visible && performance.now() - a.seen <= 9000 &&
        (HELD_LIGHT_ITEMS.has(a.held) || HELD_LIGHT_ITEMS.has(a.offhand)))
      .sort((a, b) => a.group.position.distanceToSquared(cp) - b.group.position.distanceToSquared(cp));
    for (let i = 0; i < this.remoteLights.length; i++) {
      const a = sources[i], light = this.remoteLights[i];
      if (a) light.set(a.group.position.x, a.group.position.y + 1.45, a.group.position.z, HELD_POWER);
      else light.set(0, -1000, 0, 0);
    }
    this.heldField.update(this.world, [
      { x: cp.x, y: cp.y, z: cp.z, strength: this.heldLight.strength },
      ...this.remoteLights.map(v => ({ x: v.x, y: v.y, z: v.z, strength: v.w })),
    ]);
    const unset = this.heldLight.strength === 0;
    for (const m of this.materials) {
      const u = m.userData.uHeldStrength as { value: number } | undefined;
      if (u) u.value = unset ? 0 : this.heldLight.strength;
    }
  }

  /** Sample at each presented body's centre, not its simulation/network target. */
  private updateEntityLighting() {
    const lighting = this.entityLighting ??= new EntityLighting({ day: this.uDay, brightness: this.brightness,
      held: this.heldLight, field: this.heldField, remotes: this.remoteLights, sun: this.sunState });
    if (this.selfAvatar?.group.visible) {
      const p = this.selfAvatar.group.position;
      lighting.update(this.world, this.selfAvatar.group, p.x, p.y + 0.9, p.z);
    }
    for (const a of this.remotes.values()) if (a.group.visible) {
      const p = a.group.position;
      lighting.update(this.world, a.group, p.x, p.y + 0.9, p.z);
    }
    for (const m of this.mobs) if (m.group.visible) {
      const p = m.group.position;
      lighting.update(this.world, m.group, p.x, p.y + m.body.h * 0.5, p.z);
    }
    if (this.blobShadows) {
      const casters = this.shadowCasters;
      casters.length = 0;
      const cp = this.body.pos;
      const maxD2 = 44 * 44;
      for (const a of this.remotes.values()) {
        if (!a.group.visible) continue;
        const p = a.group.position;
        if (p.distanceToSquared(cp) > maxD2) continue;
        casters.push({ x: p.x, y: p.y, z: p.z, radius: 0.48, strength: 1 });
      }
      for (const m of this.mobs) {
        if (!m.group.visible) continue;
        const p = m.group.position;
        if (p.distanceToSquared(cp) > maxD2) continue;
        const rad = Math.max(0.28, Math.min(0.85, m.body.w * 0.68));
        casters.push({ x: p.x, y: p.y, z: p.z, radius: rad, strength: 0.95 });
      }
      for (const d of this.drops) {
        if (!d.mesh.visible) continue;
        const p = d.pos;
        if (p.distanceToSquared(cp) > 22 * 22) continue;
        casters.push({ x: p.x, y: p.y - 0.14, z: p.z, radius: 0.22, strength: 0.65 });
      }
      this.blobShadows.update(this.world, casters, this.isInNether ? 0.45 : this.daylight());
    }
  }

  private updateSky() {
    const nether = this.isInNether;
    const inEnd = this.isInEnd;
    this.biomeField.update(this.world, this.body.pos.x, this.body.pos.z, nether || inEnd);
    const ang = this.time * Math.PI * 2;
    const sunY = Math.sin(ang);
    const dl = inEnd ? 0.55 : this.daylight();
    const sky = this.skyColor.copy(this.skyNight).lerp(this.skyDay, Math.max(0, Math.min(1, (dl - 0.16) / 0.84)));
    // Golden-amber horizon glow at both sunrise and sunset (sun crossing the horizon).
    const sunset = Math.max(0, 1 - Math.abs(sunY - 0.04) * 3.8);
    sky.lerp(this.skySunset, sunset * 0.52);
    const biome = this.biomeAt();
    const raining = !nether && !inEnd && this.weather !== 'clear' && biome !== 'Pustynia';
    if (raining) sky.multiplyScalar(0.62);
    if (this.lightning > 0) sky.lerp(this.skyStorm, Math.min(1, this.lightning));

    const fog = this.scene.fog as THREE.Fog;
    const eyeBlock = this.world.peekBlock(Math.floor(this.camera.position.x), Math.floor(this.camera.position.y), Math.floor(this.camera.position.z));
    if (inEnd) {
      // The End: eerie deep obsidian-violet void sky & haze.
      fog.color.setRGB(0.06, 0.03, 0.11);
      fog.near = this.viewDistance() * 0.35;
      fog.far = this.viewDistance() * 1.1;
      this.scene.background = fog.color;
    } else if (nether) {
      // Nether: warm crimson-ash atmospheric haze.
      fog.color.setRGB(0.25, 0.06, 0.042);
      fog.near = this.viewDistance() * 0.34;
      fog.far = this.viewDistance() * 0.92;
      this.scene.background = fog.color;
    } else if (isWater(eyeBlock)) {
      const aqua = biome === 'Bagno' ? [0.06, 0.18, 0.14] : biome === 'Dżungla' || biome === 'Plaża' ? [0.04, 0.22, 0.42] : [0.05, 0.16, 0.48];
      fog.color.setRGB(aqua[0] * dl, aqua[1] * dl, aqua[2] * dl);
      fog.near = 0.2;
      fog.far = 20;
      this.scene.background = fog.color;
    } else if (eyeBlock === B.LAVA) {
      fog.color.setRGB(0.84, 0.32, 0.05);
      fog.near = 0.1;
      fog.far = 2.5;
      this.scene.background = fog.color;
    } else {
      fog.color.copy(sky);
      // Subtle atmospheric biome fog tinting during clear daylight.
      if (!raining && dl > 0.25) {
        if (biome === 'Pustynia' || biome === 'Sawanna') { fog.color.r = Math.min(1, fog.color.r * 1.06); fog.color.g = Math.min(1, fog.color.g * 1.02); fog.color.b *= 0.91; }
        else if (biome === 'Bagno') { fog.color.r *= 0.90; fog.color.g *= 0.95; fog.color.b *= 0.86; }
        else if (biome === 'Tundra' || biome === 'Góry') { fog.color.r *= 0.96; fog.color.g *= 0.99; fog.color.b = Math.min(1, fog.color.b * 1.05); }
        else if (biome === 'Dżungla') { fog.color.r *= 0.93; fog.color.g = Math.min(1, fog.color.g * 1.03); fog.color.b *= 0.95; }
      }
      // 2.8.1: w deszczu mgła ciemnieje i lekko sinieje, więc chmury i mgła
      // opowiadają tę samą pogodę.
      const fogMix = raining ? rainFogMix(dl, this.stormBlend) : 0;
      if (fogMix > 0) {
        fog.color.r *= 1 - 0.22 * fogMix;
        fog.color.g *= 1 - 0.18 * fogMix;
        fog.color.b *= 1 - 0.06 * fogMix;
      }
      // 2.28: przy włączonym LOD mgła idzie aż po jego krawędź – inaczej
      // horyzont kończyłby się na 96 blokach i teren w oddali byłby szary.
      const far = this.lodFar();
      if (far > 0) {
        fog.near = this.viewDistance() * (raining ? 0.3 : 0.5);
        fog.far = far * (raining ? 0.85 : 1);
      } else {
        fog.near = this.viewDistance() * (raining ? 0.28 : 0.45);
        fog.far = this.viewDistance() * (raining ? 0.7 : 0.95);
      }
      // 2.28: kafle LOD mają kolory w wierzchołkach, więc nie łapią
      // oświetlenia sceny – przyciemniamy je razem z dniem i deszczem,
      // inaczej nocą horyzont świeciłby jak w południe.
      if (this.lodMat) this.lodMat.color.setScalar((0.15 + dl * 0.85) * (raining ? 0.78 : 1));
      this.scene.background = sky;
    }

    // W Netherze oświetlenie jest stałe – bez dnia i nocy.
    // 2.8.1: łagodniejsza krzywa – wieczorem światło spada razem z niebem,
    // zamiast zniknąć w jednej klatce i zostawić czarne drzewa.
    const lin = nether ? 0.78 : 0.16 + 0.84 * Math.pow(dl, 2.4);
    // 2.4: nocne widzenie podnosi podłogę światła, więc jaskinie nie są już czarne.
    const night = this.hasEffect('night');
    let light = night ? Math.max(lin, 0.55) : lin;
    // 4.52.6: Ciemność (1.19) od wardena/krzykaczu zgniata jasność do0.12.
    if (this.hasEffect('darkness')) light = Math.min(light, 0.12);
    this.uDay.value = light;
    this.handMat.color.setScalar(Math.max(0.35, light));
    this.ambient.intensity = nether ? 0.55 : night ? Math.max(0.3 + dl * 1.0, 0.72) : 0.3 + dl * 1.0;
    this.dirLight.intensity = nether ? 0.12 : Math.max(0, sunY) * 1.2 + 0.1;
    this.sun.visible = !nether;
    this.moon.visible = !nether;
    this.stars.visible = !nether;
    this.clouds.visible = !nether && this.gfx.clouds;

    const cp = this.camera.position;
    // 2.8: gradientowa kopuła nieba podąża za kamerą i dostaje kolor pory dnia.
    if (this.skyDome) {
      const domeMat = this.skyDome.material as THREE.MeshBasicMaterial;
      const inLiquid = isWater(eyeBlock) || eyeBlock === B.LAVA;
      this.skyDome.visible = !nether && !inLiquid;
      this.skyDome.position.copy(cp);
      domeMat.color.copy(sky).multiplyScalar(1.06);
    }
    const sunDir = this.skySunDir.set(Math.cos(ang), Math.sin(ang), 0.25).normalize();
    // 2.8.2: ta sama godzina, ale liczona w shaderze per ściana – dzięki temu
    // światło naprawdę „chodzi” po świecie, zamiast być płaską plamą.
    this.sunState.dir.copy(sunDir);
    this.sunState.power = nether ? 0 : Math.max(0, sunY) * (0.35 + 0.65 * dl);
    this.sun.position.copy(cp).addScaledVector(sunDir, 400);
    this.sun.lookAt(cp);
    this.moon.position.copy(cp).addScaledVector(sunDir, -400);
    this.moon.lookAt(cp);
    this.dirLight.position.copy(cp).addScaledVector(sunDir, 50);
    this.dirLight.target.position.copy(cp);
    this.stars.position.copy(cp);
    this.stars.rotation.z = ang;
    (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - dl * 1.5);

    // 2.8.1: chmury zależne od pogody i pory dnia (patrz `sky.ts`).
    const look = cloudLook(this.weather, dl, this.stormBlend);
    const cloudMat = this.clouds.material as THREE.MeshBasicMaterial;
    const stormMat = this.stormClouds.material as THREE.MeshBasicMaterial;
    const cloudVisible = !nether && this.gfx.clouds;
    this.clouds.visible = cloudVisible;
    this.stormClouds.visible = cloudVisible && look.stormOpacity > 0.01;
    if (cloudVisible) {
      // 2.8.2: wiatr w jednostkach ŚWIATA, nie „klatek tekstury”. Do 2.8.1
      // licznik gnał chmury z prędkością ~31 j/s (a w burzy ~105 j/s), więc
      // niebo wyglądało jak przewijana tapeta. Teraz to spokojne 3,4 j/s,
      // a deszcz przyspiesza je tylko o kilkanaście procent.
      const drift = this.cloudMotion.advance(performance.now(),look.drift);
      // Każda warstwa ma własny rozmiar tekstury w świecie (plan / repeat).
      const baseTile = 3200 / 3;
      const stormTile = 3400 / 2.2;
      this.clouds.position.set(cp.x, look.altitude, cp.z);
      this.cloudTex.offset.set((cp.x + drift) / baseTile, (-cp.z + drift * 0.35) / baseTile);
      // Warm sunrise/sunset tint on clouds.
      const cr = Math.min(1, look.color[0] + sunset * 0.14);
      const cg = Math.min(1, look.color[1] + sunset * 0.04);
      const cb = Math.max(0, look.color[2] - sunset * 0.08);
      cloudMat.color.setRGB(cr, cg, cb);
      cloudMat.opacity = look.opacity * (this.voxelClouds ? 0.35 : 1);
      if (this.voxelClouds) {
        this.voxelClouds.mesh.visible = true;
        this.voxelClouds.update(cp.x, cp.z, look.altitude - 6, drift, [cr, cg, cb], look.opacity);
      }
      if (this.stormClouds.visible) {
        this.stormClouds.position.set(cp.x, look.stormAltitude, cp.z);
        // Warstwa burzowa płynie odrobinę wolniej – silny wiatr „pcha” ją
        // całą, ale nie zamienia w smugi.
        this.stormTex.offset.set((cp.x + drift * 0.85) / stormTile, (-cp.z + drift * 0.3) / stormTile);
        stormMat.color.setRGB(look.stormColor[0], look.stormColor[1], look.stormColor[2]);
        stormMat.opacity = look.stormOpacity;
      }
    } else if (this.voxelClouds) {
      this.voxelClouds.mesh.visible = false;
    }
  }

  private inventoryCheckpoint = '';
  private profileReady = false;
  emitHud() {
    // Persist item transfers locally immediately, not only on the 6s heartbeat.
    // Includes UI-held stacks so closing with a cursor/crafting item cannot lose it.
    if (this.net?.public && this.profileReady) {
      const contents = JSON.stringify([this.inventory.slots, this.armor, this.inventory.cursor, this.inventory.grid, this.enchantItem, this.inventory.offhand, [...this.pickupReceipts]]);
      if (contents !== this.inventoryCheckpoint) { this.inventoryCheckpoint = contents; this.saveProfileNow(false); }
    }
    const p = this.body.pos;
    const f = ((Math.round(this.yaw / (Math.PI / 2)) % 4) + 4) % 4;
    const now = performance.now();
    this.refreshMinimap();
    this.onHud({
      players: this.net ? this.netPlayers : [],
      netRole: this.net?.role ?? null,
      netPublic: this.net?.public ?? false,
      netSaving: this.net?.public ? (this.net as { pendingEdits?: number }).pendingEdits ?? 0 : 0,
      hotbar: this.inventory.slots.slice(0, 9).map((s) => (s ? { ...s } : null)),
      selected: this.selected,
      health: this.health,
      absorption: this.absorption,
      air: this.air,
      maxAir: this.maxAir,
      mode: this.mode,
      fps: this.fps,
      pos: [p.x, p.y, p.z],
      facing: FACING[f],
      biome: this.biomeAt(),
      chunks: this.world.chunks.size,
      time: this.time,
      target: this.target ? `${BLOCKS[this.target.id].name} (${this.target.x}, ${this.target.y}, ${this.target.z})` : '-',
      underwater: isWater(this.blockAt(p, this.eyeHeight)),
      inLava: this.blockAt(p, this.eyeHeight) === B.LAVA,
      flying: this.flying,
      debug: this.debug,
      attackProgress: attackRecharge(this.attackCooldown, attackCooldown(this.selectedStack()?.id ?? 0)),
      attackIndicator: this.attackIndicator,
      hurtCount: this.hurtCount,
      mobs: this.mobs.length,
      seed: this.world.seed,
      messages: this.messages.filter((m) => now - m.t < 10000 || this.ui === 'chat').slice(-10),
      loading: this.loadingProgress,
      day: this.day,
      // 2.32: tablet bez Pointer Lock gra dalej myszą – nakładka
      // „kliknij, aby kontynuować” tylko by przeszkadzała.
      locked: this.locked || this.mouseFallback,
      hunger: this.hunger,
      weather: this.weather,
      toast: this.toast && now - this.toast.at < notificationDuration(this.notificationDisplayTime) ? { title: this.toast.title, text: this.toast.text } : null,
      sprinting: this.sprinting,
      worldName: this.worldName,
      worldType: this.worldType,
      minimap: this.showMinimap,
      heldHint: this.heldHint(),
      bow: this.bowDraw,
      level: this.xp.info().level,
      xpFrac: (() => { const i = this.xp.info(); return i.need > 0 ? i.inLevel / i.need : 0; })(),
      armor: this.armor.map((s) => (s ? { ...s } : null)),
      offhand: this.inventory.offhand ? { ...this.inventory.offhand } : null,
      perf: this.perfLabel as 'minimalny' | 'oszczędny' | 'zrównoważony' | 'pełny',
      lodRange: Math.round(this.lodFar()),
      armorPoints: armorPoints(this.armor),
      mobHint: this.mobHint(),
      village: this.villageName,
      trades: this.trades,
      resScale: this.resScale,
      showFps: this.showFps,
      drawCalls: this.renderer.info.render.calls,
      mesher: this.debug ? this.meshWorker?.report() : undefined,
      frameTimes: this.debug ? this.frameTimes?.report() : undefined,
      chunkWork: this.debug ? this.chunkWork : undefined,
      zoom: this.isZooming() && this.ui === 'playing',
      // 2.5: HUD zna tryb sterowania (inna treść podpowiedzi na dotyku).
      touch: this.touchInput,
      // 2.5: świeże wyjście z blokady kursora – Chrome chwilę blokuje ponowny
      // Pointer Lock, więc podpowiedź tłumaczy, czemu klik „nic nie robi”.
      hideHud: this.hideHud,
      cameraMode: this.cameraMode,
      skyLight: this.debug ? this.world.sampleLightAt(p.x, p.y + this.eyeHeight, p.z).sky : undefined,
      blockLight: this.debug ? this.world.sampleLightAt(p.x, p.y + this.eyeHeight, p.z).block : undefined,
      targetCoords: this.target ? [this.target.x, this.target.y, this.target.z] : null,
      bossBar: this.isInEnd && this.dragonFight && !this.dragonFight.defeated
        ? { title: 'Smok Kresu', frac: this.dragonFight.health / this.dragonFight.maxHealth }
        : null,
      horseJump: this.ridingMob ? this.horseJumpCharge : null,
      riding: !!this.ridingMob,
      lockCooldown: !this.locked && !this.touchInput && this.lastLockExit > 0 && performance.now() - this.lastLockExit < 1600,
      fishing: this.fishingState(),
      // 2.4: aktywne wzmocnienia napojów (ikona + nazwa + sekundy)
      effects: [...this.effects.entries()]
        .filter(([id]) => id !== 'none')
        .map(([id, ms]) => {
          const def = EFFECT_META[id as Exclude<PotionEffectId, 'none'>];
          return { id, icon: def.icon, name: def.name + ((this.effectLevels.get(id) ?? 0) === 1 ? ' II' : ''), left: ms / 1000 };
        }),
      waypoint: (() => {
        const w = this.waypoints.find((point) => point.id === this.activeWaypointId);
        if (!w || w.dimension !== this.currentDimension()) return null;
        const dx = w.x + 0.5 - p.x, dz = w.z + 0.5 - p.z;
        const distance = Math.hypot(dx, dz);
        const worldAngle = Math.atan2(-dx, -dz);
        const bearing = Math.atan2(Math.sin(worldAngle - this.yaw), Math.cos(worldAngle - this.yaw));
        const directions = ['przed tobą', 'w prawo', 'za tobą', 'w lewo'];
        const index = ((Math.round(bearing / (Math.PI / 2)) % 4) + 4) % 4;
        return { name: w.name, distance, direction: directions[index], bearing };
      })(),
      // 2.19: prośby o teleportację tracą ważność po minucie.
      tpa: this.tpaIn && now - this.tpaIn.at < 60_000 ? { from: this.tpaIn.from, name: this.tpaIn.name } : null,
      tpaSent: this.tpaOut && now - this.tpaOut.at < 60_000 ? { name: this.tpaOut.name } : null,
      plot: (() => {
        if (!this.net?.public || this.isInNether || !this.net.plotAt) {
          this.lastHudPlotKey = '';
          return null;
        }
        const pl = this.net.plotAt(p.x, p.z);
        if (!pl) {
          this.lastHudPlotKey = '';
          return null;
        }
        const ownerHash = this.net.plotOwnerHash?.() ?? '';
        const role: 'owner' | 'trusted' | 'other' =
          ownerHash && pl.owner === ownerHash ? 'owner' : ownerHash && plotHasMember(pl, ownerHash) ? 'trusted' : 'other';
        const key = `${pl.cx},${pl.cz}:${pl.title ?? ''}:${pl.name}:${role}`;
        if (key !== this.lastHudPlotKey) {
          this.lastHudPlotKey = key;
        }
        return {
          title: plotDisplayTitle(pl),
          owner: pl.name,
          role,
          membersCount: pl.members?.length ?? 0,
        };
      })(),
    } as HUDState);
  }

  private heldHint(): string | null {
    const sel = this.selectedStack();
    const id = sel?.id;
    const ench = sel?.ench ? enchList(sel) : null;
    // 2.4: fiolki i napoje mają krótką podpowiedź pod celownikiem
    if (id === I.FLINT_STEEL) return this.target?.id === B.CAMPFIRE ? 'Ognisko już płonie — łopata je gasi' : 'Krzesiwo: PPM na wierzchu bloku lub wewnątrz ramy z obsydianu';
    if (id === I.BOTTLE) return 'Fiolka: PPM nad wodą, aby napełnić';
    if (id !== undefined && isPotion(id)) return 'Napój: PPM, aby wypić';
    if (id === I.COMPASS) {
      const dx = this.spawnPoint.x - this.body.pos.x;
      const dz = this.spawnPoint.z - this.body.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2) return 'Kompas: jesteś przy punkcie odrodzenia';
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      const ahead = dx * -sin + dz * -cos;
      const side = dx * cos + dz * -sin;
      const rel = Math.atan2(side, ahead);
      const names = ['przed tobą', 'w prawo', 'za tobą', 'w lewo'];
      const idx = ((Math.round(rel / (Math.PI / 2)) % 4) + 4) % 4;
      return `Kompas: odrodzenie ${names[idx]} · ${Math.round(dist)} m`;
    }
    if (id === I.SPYGLASS) {
      return this.zooming ? 'Lorneta: przybliżenie – puść PPM, aby wrócić' : 'Lorneta: przytrzymaj PPM, aby przyjrzeć się okolicy';
    }
    if (id === I.FISHING_ROD) {
      const f = this.fishingState();
      if (f === 'bite') return 'Wędka: brań! Kliknij, aby zaciągnąć';
      if (f === 'waiting') return 'Wędka: przynęta czeka w wodzie…';
      if (f === 'cast') return 'Wędka: przynęta leci…';
      return 'Wędka: PPM, aby zarzucić';
    }
    if (id === I.CLOCK) {
      const hour = (this.time * 24 + 6) % 24;
      const label = hour < 5 || hour >= 20 ? 'noc' : hour < 7 ? 'świt' : hour < 17 ? 'dzień' : 'zmierzch';
      const h = Math.floor(hour);
      const m = Math.floor((hour * 60) % 60);
      return `Zegar: ${label}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    if (ench && ench.length) return `Zaklęcia: ${ench.join(', ')}`;
    return null;
  }

  /** Nazwa i wskazówka dla istoty pod celownikiem (1.6). */
  private mobHint(): string | null {
    const { mob } = this.findMobTarget(4.5);
    if (!mob || mob.dead) return null;
    if (mob.type === 'villager') {
      const st = mob.trade ?? null;
      return st ? `${villagerTitle(st)} – PPM, aby handlować` : 'Mieszkaniec – PPM, aby handlować';
    }
    if (mob.type === 'golem') return mob.provoked > 0 ? 'Żelazny golem (rozgniewany!)' : 'Żelazny golem – stróż osady';
    return `${MOB_NAMES[mob.type] ?? mob.type} · ${Math.max(0, Math.round(mob.health))}/${mob.maxHealth} HP`;
  }

  /** Rozgląda się, czy gracz stoi w wiosce; pierwsze wejście to osiągnięcie. */
  private checkVillage() {
    const p = this.body.pos;
    const v = this.world.villageAt(Math.floor(p.x), Math.floor(p.z));
    if (!v) {
      this.villageName = null;
      return;
    }
    const folk = this.mobs.filter((m) => !m.dead && m.type === 'villager' && Math.hypot(m.body.pos.x - v.x, m.body.pos.z - v.z) < 60).length;
    this.villageName = `Wioska · ${v.buildings.length} budynków${folk ? ` · mieszkańcy: ${folk}` : ''}`;
    if (this.villageSeen.has(v.key)) return;
    this.villageSeen.add(v.key);
    this.message('Trafiłeś na wioskę! Mieszkańcy handlują – kliknij na nich PPM.');
    this.unlock('village');
    this.emitHud();
  }

  /** Dzwon na placu: mieszkańcy wracają na środek osady. */
  private ringBell(x: number, _y: number, z: number) {
    const villager=this.mobs.find(m=>m.type==='villager'&&!m.dead&&Math.hypot(m.body.pos.x-x,m.body.pos.z-z)<=32);
    if(villager&&this.sharedMobAction(villager,()=>this.ringBell(x,_y,z)))return;
    Sfx.playBell();
    let n = 0;
    for (const m of this.mobs) {
      if (m.type !== 'villager' || m.dead) continue;
      if (Math.hypot(m.body.pos.x - x, m.body.pos.z - z) > 32) continue;
      m.yaw = Math.atan2(x - m.body.pos.x, z - m.body.pos.z);
      m.walking = true;
      m.aiTimer = 3.5;
      n++;
    }
    this.swingT = 0;
    this.unlock('bell');
    this.message(n > 0 ? `Dzwon bije – ${n} mieszkańców wraca na plac.` : 'Dzwon bije nad pustym placem.');
  }

  /** Łopata na trawie lub ziemi robi ścieżkę (jak w klasyku). */
  private tryMakePath(t: NonNullable<ReturnType<World['raycast']>>): boolean {
    const sel = this.selectedStack();
    if (!sel || ITEMS[sel.id]?.tool !== 'shovel') return false;
    if (t.ny !== 1) return false;
    if (t.id !== B.GRASS && t.id !== B.DIRT) return false;
    const above = this.world.getBlock(t.x, t.y + 1, t.z);
    if (above !== B.AIR) return false;
    this.world.setBlock(t.x, t.y, t.z, B.PATH);
    Sfx.playDig('grass', t.x + 0.5, t.y + 0.5, t.z + 0.5);
    this.wearTool();
    this.swingT = 0;
    return true;
  }

  /** Golemy w promieniu wpadają w gniew na podany czas. Zwraca ich liczbę. */
  private provokeGolems(x: number, z: number, radius: number, seconds: number): number {
    let n = 0;
    for (const m of this.mobs) {
      if (m.type !== 'golem' || m.dead) continue;
      if (Math.hypot(m.body.pos.x - x, m.body.pos.z - z) > radius) continue;
      m.provoked = Math.max(m.provoked, seconds);
      n++;
    }
    return n;
  }

  /**
   * Mieszkańcy i golem pojawiają się na terenie wioski, gdy gracz jest blisko.
   * Bez tego osada byłaby tylko dekoracją.
   */
  private spawnVillageFolk() {
    const p = this.body.pos;
    const v = this.world.villageAt(Math.floor(p.x), Math.floor(p.z));
    if (!v) return;
    const near = this.mobs.filter((m) => !m.dead && isVillageMob(m.type) && Math.hypot(m.body.pos.x - v.x, m.body.pos.z - v.z) < 64);
    const villagers = near.filter((m) => m.type === 'villager').length;
    const golems = near.filter((m) => m.type === 'golem').length;
    const spots = villageSpawnSpots(v, this.world.villageContext());
    const free = (x: number, y: number, z: number) => {
      if (this.world.peekBlock(Math.floor(x), Math.floor(y), Math.floor(z)) !== B.AIR) return false;
      if (this.world.peekBlock(Math.floor(x), Math.floor(y) + 1, Math.floor(z)) !== B.AIR) return false;
      const below = this.world.peekBlock(Math.floor(x), Math.floor(y) - 1, Math.floor(z));
      if (!IS_SOLID[below]) return false;
      return !this.mobs.some((m) => !m.dead && Math.hypot(m.body.pos.x - x, m.body.pos.z - z) < 1.4);
    };
    if (villagers < 7) {
      for (let attempt = 0; attempt < 4; attempt++) {
        const spot = spots[Math.floor(Math.random() * spots.length)];
        const x = spot.x + 0.5;
        const z = spot.z + 0.5;
        const y = this.world.heightAt(Math.floor(x), Math.floor(z)) + 1;
        if (!free(x, y, z)) continue;
        const mob = this.spawnMob('villager', x, y, z, Math.random());
        if (!mob) continue;
        mob.trade = createVillagerState(mob.profession, this.nowSeconds());
        break;
      }
    }
    if (golems < 1 && Math.random() < 0.5) {
      const spot = spots[Math.floor(Math.random() * spots.length)];
      const x = spot.x + 0.5;
      const z = spot.z + 0.5;
      const y = this.world.heightAt(Math.floor(x), Math.floor(z)) + 1;
      if (free(x, y, z)) {
        this.spawnMob('golem', x, y, z);
        this.unlock('golem');
        this.message('Żelazny golem patroluje osadę.');
      }
    }
  }

  get recipes() {
    return RECIPES;
  }

  /** 4.52.6: stan krzykaczy skulku (1.19): liczba krzyków w oknie i czas. */
  private shriekState = new Map<string, { count: number; last: number; window: number }>();
  private sensorPulseCd = 0;
  private sculkPrevX = Number.NaN;
  private sculkPrevZ = Number.NaN;

  /**
   * 4.52.6: Deep Dark (1.19) – stojąc na krzykaczu gracz go uruchamia
   * (co8 s): krzyk, ciemność i cząstki; trzeci krzyk w oknie30 s przyzywa
   * wardena. Czujniki (8, skalibrowane12) pulsną przy RUCHU gracza – bez
   * zmiany bloku w zapisie świata.
   */
  private sculkTick(dt: number) {
    if (!this.world) return;
    const px = Math.floor(this.body.pos.x), pz = Math.floor(this.body.pos.z);
    const feetY = Math.floor(this.body.pos.y);
    const now = performance.now() / 1000;
    // peekBlock nie generuje brakujących chunków (jak świat w teście).
    const feet = this.world.peekBlock(px, feetY, pz);
    const under = this.world.peekBlock(px, feetY - 1, pz);
    const shriekY = feet === B.SCULK_SHRIEKER ? feetY : under === B.SCULK_SHRIEKER ? feetY - 1 : -1;
    if (shriekY >= 0) {
      const key = `${px},${shriekY},${pz}`;
      const st = this.shriekState.get(key) ?? { count: 0, last: -1e9, window: -1e9 };
      if (now - st.last > 8) {
        st.last = now;
        if (now - st.window > 30) { st.count = 0; st.window = now; }
        st.count++;
        this.shriekState.set(key, st);
        Sfx.playSculkShriek(px + 0.5, shriekY + 0.5, pz + 0.5);
        this.spawnParticles(px + 0.5, shriekY + 0.8, pz + 0.5, B.SCULK_SHRIEKER, 12, 0.5);
        this.applyEffect('darkness', 4);
        if (st.count >= 3) {
          st.count = 0;
          st.window = now;
          this.spawnMob('warden', px + 0.5, shriekY + 1.2, pz + 0.5);
          this.message('Coś wygrzebało się spod skulku – to Warden.');
        }
      }
    }
    // Czujnik reaguje tylko na ruch gracza (jak wibracje w Java).
    this.sensorPulseCd = Math.max(0, this.sensorPulseCd - dt);
    const moved = Number.isNaN(this.sculkPrevX) ||
      Math.hypot(this.body.pos.x - this.sculkPrevX, this.body.pos.z - this.sculkPrevZ) > 0.4;
    this.sculkPrevX = this.body.pos.x;
    this.sculkPrevZ = this.body.pos.z;
    if (!moved || this.sensorPulseCd > 0) return;
    for (let dx = -8; dx <= 8; dx++) {
      for (let dz = -8; dz <= 8; dz++) {
        const dist = Math.hypot(dx, dz);
        if (dist < 1) continue;
        for (let dy = -4; dy <= 4; dy++) {
          const id = this.world.peekBlock(px + dx, feetY + dy, pz + dz);
          const range = id === B.CALIBRATED_SCULK_SENSOR ? 12 : id === B.SCULK_SENSOR ? 8 : 0;
          if (range && dist <= range) {
            this.sensorPulseCd = 1;
            Sfx.playSculkPulse(px + dx + 0.5, feetY + dy + 0.5, pz + dz + 0.5);
            this.spawnParticles(px + dx + 0.5, feetY + dy + 0.6, pz + dz + 0.5, id, 6, 0.4);
            return;
          }
        }
      }
    }
  }

  /** 4.52.6: katalizator skulku (1.19) – śmierć moba w8 blokach rozsiewa
   *  skulk po naturalnym podłożu (do6 bloków na śmierć). */
  private sculkSpread(x: number, y: number, z: number) {
    if (!this.world) return;
    const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
    let near = false;
    for (let dx = -8; dx <= 8 && !near; dx++) {
      for (let dz = -8; dz <= 8 && !near; dz++) {
        for (let dy = -4; dy <= 4; dy++) {
          if (this.world.peekBlock(cx + dx, cy + dy, cz + dz) === B.SCULK_CATALYST) { near = true; break; }
        }
      }
    }
    if (!near) return;
    let placed = 0;
    for (let i = 0; i < 14 && placed < 6; i++) {
      const rx = cx + Math.floor(Math.random() * 9) - 4;
      const rz = cz + Math.floor(Math.random() * 9) - 4;
      const ry = cy + Math.floor(Math.random() * 5) - 2;
      const cur = this.world.peekBlock(rx, ry, rz);
      if (cur === B.GRASS || cur === B.DIRT || cur === B.STONE || cur === B.COBBLE ||
          cur === B.DEEPSLATE || cur === B.COBBLED_DEEPSLATE || cur === B.GRAVEL ||
          cur === B.SAND || cur === B.SANDSTONE) {
        this.world.setBlock(rx, ry, rz, Math.random() < 0.7 ? B.SCULK : B.SCULK_VEIN);
        placed++;
      }
    }
    if (placed > 0) this.spawnParticles(x, y + 0.5, z, B.SCULK_CATALYST, placed * 3, 0.8);
  }

  /** 4.52.7: szczotka na podejrzanym bloku (1.20) – odsłania łup i zamienia
   *  piasek/żwir w zwykły; zużywa szczotkę jak inne narzędzia. */
  private brushSuspect(x: number, y: number, z: number, id: number) {
    const st = this.selectedStack();
    if (!st || st.id !== I.BRUSH) return;
    for (const d of brushLoot(this.world.seed, x, y, z)) this.spawnDrop(d.id, d.count, x + 0.5, y + 0.5, z + 0.5);
    this.world.setBlock(x, y, z, id === B.SUSPICIOUS_SAND ? B.SAND : B.GRAVEL);
    if (this.mode === 'survival') {
      st.dur = (st.dur ?? ITEMS[I.BRUSH]?.durability ?? 64) - 1;
      if (st.dur <= 0) {
        this.inventory.slots[this.selected] = null;
        Sfx.playBreak('wood');
        this.message('Szczotka się zniszczyła.');
        this.updateHand();
      }
    }
    Sfx.playBreak('sand', x, y, z);
    this.spawnParticles(x + 0.5, y + 0.5, z + 0.5, id, 6, 0.3);
    this.swingT = 0;
    this.emitHud();
  }

  private mobLoot(m: Mob) {
    const x = m.body.pos.x, y = m.body.pos.y + 0.4, z = m.body.pos.z;
    // 4.52.6: katalizator skulku rozsiewa skulk po śmierci moba (1.19).
    this.sculkSpread(x, y, z);
    if (m.type === 'pig') this.spawnDrop(I.RAW_PORK, 1, x, y, z);
    else if (m.type === 'cow') {
      this.spawnDrop(I.RAW_BEEF, 1, x, y, z);
      const hide = Math.floor(Math.random() * 3);
      for (let i = 0; i < hide; i++) this.spawnDrop(I.LEATHER, 1, x, y, z);
    }
    else if (m.type === 'chicken') {
      this.spawnDrop(I.RAW_CHICKEN, 1, x, y, z);
      if (Math.random() < 0.4) this.spawnDrop(I.FEATHER, 1, x, y, z);
    } else if (m.type === 'sheep' && !m.sheared) this.spawnDrop(m.woolBlock, 1, x, y, z);
    else if (m.type === 'creeper') this.spawnDrop(I.GUNPOWDER, 1, x, y, z);
    else if (m.type === 'zombie') {
      // 4.52: jak w Java – 0–2 zgniłe mięso i rzadko żelazo (2,5%).
      const flesh = Math.floor(Math.random() * 3);
      if (flesh > 0) this.spawnDrop(I.ROTTEN_FLESH, flesh, x, y, z);
      if (Math.random() < 0.025) this.spawnDrop(I.IRON, 1, x, y, z);
    }
    else if (m.type === 'spider') this.spawnDrop(I.STRING, 1 + (Math.random() < 0.5 ? 1 : 0), x, y, z);
    else if (m.type === 'skeleton') {
      this.spawnDrop(I.BONE, 1 + (Math.random() < 0.5 ? 1 : 0), x, y, z);
      if (Math.random() < 0.5) this.spawnDrop(I.ARROW, 1 + Math.floor(Math.random() * 3), x, y, z);
      if (Math.random() < 0.08) this.spawnDrop(I.BOW, 1, x, y, z);
    } else if (m.type === 'bogged') {
      // 4.52.9/4.52.11: dropy według przypiętej tabeli 26.4 (strzałka 0–2,
      // kość 0–2; trzeci pool – killed_by_player: Strzała zatrucia 0–1).
      const arrows = Math.floor(Math.random() * 3);
      if (arrows > 0) this.spawnDrop(I.ARROW, arrows, x, y, z);
      const bones = Math.floor(Math.random() * 3);
      if (bones > 0) this.spawnDrop(I.BONE, bones, x, y, z);
      if (m.lastAttacker === 'player' && Math.random() < 0.5) this.spawnDrop(I.POISON_ARROW, 1, x, y, z);
    } else if (m.type === 'wolf') {
      if (Math.random() < 0.6) this.spawnDrop(I.BONE, 1, x, y, z);
    } else if (m.type === 'golem') {
      const iron = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < iron; i++) this.spawnDrop(I.IRON, 1, x, y, z);
      const poppies = 1 + Math.floor(Math.random() * 2);
      for (let i = 0; i < poppies; i++) this.spawnDrop(B.FLOWER_RED, 1, x, y, z);
    } else if (m.type === 'enderman') {
      if (Math.random() < 0.5) this.spawnDrop(I.ENDER_PEARL, 1, x, y, z);
      if (Math.random() < 0.3) this.spawnDrop(B.GRASS, 1, x, y, z);
    } else if (m.type === 'slime') {
      const balls = Math.floor(Math.random() * 3);
      for (let i = 0; i < balls; i++) this.spawnDrop(I.SLIME_BALL, 1, x, y, z);
    } else if (m.type === 'ghast') {
      if (Math.random() < 0.6) this.spawnDrop(I.GHAST_TEAR, 1, x, y, z);
      if (Math.random() < 0.8) this.spawnDrop(I.GUNPOWDER, 1, x, y, z);
      if (Math.random() < 0.3) this.spawnDrop(I.BLAZE_ROD, 1, x, y, z);
      if (Math.random() < 0.35) this.spawnDrop(I.MAGMA_CREAM, 1, x, y, z);
    } else if (m.type === 'blaze') {
      this.spawnDrop(I.BLAZE_ROD, 1 + (Math.random() < 0.5 ? 1 : 0), x, y, z);
    } else if (m.type === 'wither_skeleton') {
      this.spawnDrop(I.COAL, 1 + (Math.random() < 0.5 ? 1 : 0), x, y, z);
      if (Math.random() < 0.75) this.spawnDrop(I.BONE, 1 + (Math.random() < 0.4 ? 1 : 0), x, y, z);
      if (Math.random() < 0.12) this.spawnDrop(I.NETHERITE_SCRAP, 1, x, y, z);
      // 4.52: czaszka jak w Java – 2,5% + 1% za poziom Grabieży.
      if (Math.random() < 0.025 + 0.01 * m.bonusLoot) this.spawnDrop(I.WITHER_SKELETON_SKULL, 1, x, y, z);
    } else if (m.type === 'horse' || m.type === 'camel') {
      const hide = Math.floor(Math.random() * 3);
      for (let i = 0; i < hide; i++) this.spawnDrop(I.LEATHER, 1, x, y, z);
      if (m.saddled) this.spawnDrop(I.SADDLE, 1, x, y, z);
    } else if (m.type === 'squid' || m.type === 'glow_squid') {
      // 4.52.5: świecąca kałamarnica (1.17) zostawia świetlistą torebkę
      // atramentu zamiast czarnego barwnika.
      const ink = 1 + Math.floor(Math.random() * 3);
      const sac = m.type === 'glow_squid' ? I.GLOW_INK_SAC : I.BLACK_DYE;
      for (let i = 0; i < ink; i++) this.spawnDrop(sac, 1, x, y, z);
    } else if (m.type === 'dolphin') {
      // 4.52.1: jak w Java – 0–1 surowa ryba (75% szans na jedną).
      if (Math.random() < 0.75) this.spawnDrop(I.RAW_FISH, 1, x, y, z);
    } else if (m.type === 'pillager') {
      // 4.52.2: strzały (0–2), kusza (8,5%) i chorągiewka kapitana.
      const arrows = Math.floor(Math.random() * 3);
      for (let i = 0; i < arrows; i++) this.spawnDrop(I.ARROW, 1, x, y, z);
      if (Math.random() < 0.085) this.spawnDrop(I.CROSSBOW, 1, x, y, z);
      if (m.captain) this.spawnDrop(I.OMINOUS_BANNER, 1, x, y, z);
    } else if (m.type === 'ravager') {
      // Ravager poza XP nic nie zostawia (jak w Java).
    } else if (m.type === 'piglin') {
      // Piglin nie zostawia łupów (jak w Java).
    } else if (m.type === 'zombified_piglin') {
      // 4.52.4: 0–1 zgniłe mięso i szansa na bryłkę złota (1.16).
      if (Math.random() < 0.5) this.spawnDrop(I.ROTTEN_FLESH, 1, x, y, z);
      if (Math.random() < 0.5) this.spawnDrop(I.GOLD_NUGGET, 1, x, y, z);
    } else if (m.type === 'hoglin') {
      // 4.52.4: 0–1 surowa wieprzowina i0–1 skóra (1.16).
      if (Math.random() < 0.5) this.spawnDrop(I.RAW_PORK, 1, x, y, z);
      if (Math.random() < 0.5) this.spawnDrop(I.LEATHER, 1, x, y, z);
    } else if (m.type === 'wandering_trader') {
      this.message('Wędrujący kupiec nic nie zostawia – znika tak szybko, jak się pojawił.');
    } else if (m.type === 'villager') {
      this.message('Mieszkańcy nie zostawiają po sobie niczego. Golem zapamięta ten cios.');
    }
    // Grabież: each level reruns one drop roll from the same table
    if (m.bonusLoot > 0) {
      const reroll = () => {
        if (m.type === 'pig') this.spawnDrop(I.RAW_PORK, 1, x, y, z);
        else if (m.type === 'cow') {
          this.spawnDrop(I.RAW_BEEF, 1, x, y, z);
          if (Math.random() < 0.6) this.spawnDrop(I.LEATHER, 1, x, y, z);
        } else if (m.type === 'chicken') {
          this.spawnDrop(I.RAW_CHICKEN, 1, x, y, z);
          if (Math.random() < 0.6) this.spawnDrop(I.FEATHER, 1, x, y, z);
        } else if (m.type === 'sheep' && !m.sheared) this.spawnDrop(m.woolBlock, 1, x, y, z);
        else if (m.type === 'creeper') this.spawnDrop(I.GUNPOWDER, 1, x, y, z);
        else if (m.type === 'spider') this.spawnDrop(I.STRING, 1, x, y, z);
        else if (m.type === 'skeleton') {
          this.spawnDrop(I.BONE, 1, x, y, z);
          if (Math.random() < 0.5) this.spawnDrop(I.ARROW, 1, x, y, z);
        } else if (m.type === 'bogged') this.spawnDrop(Math.random() < 0.5 ? I.ARROW : I.BONE, 1, x, y, z);
        else if (m.type === 'wolf') this.spawnDrop(I.BONE, 1, x, y, z);
      };
      for (let i = 0; i < m.bonusLoot; i++) if (Math.random() < 0.6) reroll();
      m.bonusLoot = 0;
    }
    if (!this.mobSimulating && m.type === 'zombie') this.unlock('zombie');
    if (!this.mobSimulating && m.type === 'creeper') this.unlock('creeper');
    if (!this.mobSimulating && m.type === 'spider') this.unlock('string');
    if (!this.mobSimulating && m.type === 'skeleton') this.unlock('skeleton');
    this.mobXp(m, x, y, z);
  }

  private allDropLists(): DropEntity[][] {
    return [this.drops, ...(this.dimStash ? [this.dimStash.home.drops, this.dimStash.nether.drops, this.dimStash.end.drops] : [])];
  }
  private removeSharedDrop(uid: string) {
    for (const list of this.allDropLists()) for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].shared?.uid !== uid) continue;
      this.scene.remove(list[i].mesh); list.splice(i, 1);
    }
  }
  private receiveSharedDrops(rows: SharedDrop[], snapshot: boolean) {
    if (!Array.isArray(rows) || rows.length > 2048) return;
    const clean = rows.map(cleanDrop).filter((d): d is SharedDrop => !!d);
    if (snapshot) {
      const active = new Set(clean.filter(d => !d.claimedBy).map(d => d.uid));
      for (const list of this.allDropLists()) for (const d of [...list]) if (d.shared && !active.has(d.shared.uid)) this.removeSharedDrop(d.shared.uid);
    }
    for (const d of clean) {
      if (d.claimedBy) { this.removeSharedDrop(d.uid); continue; }
      if (d.expires <= Date.now() || this.pickupReceipts.has(d.uid) || this.allDropLists().some(list => list.some(item => item.shared?.uid === d.uid))) continue;
      if ((d.d === 'n') !== this.isInNether || Math.hypot(d.pos[0] - this.body.pos.x, d.pos[2] - this.body.pos.z) > (this.renderDistance + 2) * CS) continue;
      const st = d.stack;
      this.spawnDrop(st.id, st.count, ...d.pos, st.dur, ...d.vel, st.ench, st.name, d);
      const entity = this.drops.at(-1);
      if (!entity || entity.shared?.uid !== d.uid) continue;
      const age = Math.max(0, (Date.now() - d.created) / 1000);
      // Deterministic catch-up for late joiners. No player-specific magnets
      // affect the authoritative pickup position of a shared item.
      this.advanceSharedDrop(entity);
      entity.age = age;
    }
  }
  /** Receipts are bounded (~200) and expire well after drop lifetime: the cap
   * keeps profiles small while the TTL keeps old uniques from pinning slots. */
  private notePickupReceipt(uid: string) {
    const times = this.pickupReceiptTimes ??= new Map<string, number>();
    this.pickupReceipts.add(uid);
    times.set(uid, Date.now());
    const cutoff = Date.now() - 2 * DROP_LIFETIME;
    for (const [id, at] of times) if (at < cutoff) { times.delete(id); this.pickupReceipts.delete(id); }
    while (this.pickupReceipts.size > 200) {
      const oldest = this.pickupReceipts.values().next().value as string | undefined;
      if (oldest === undefined) break;
      this.pickupReceipts.delete(oldest); times.delete(oldest);
    }
  }
  private deliverPickups() {
    const net = this.net;
    if (!net || this.ui === 'dead' || this.sharedBusy) return;
    for (const d of this.pendingPickups.values()) {
      if (d.claimedBy !== this.net?.id) { this.pendingPickups.delete(d.uid); continue; }
      if (!this.pickupReceipts.has(d.uid)) {
        const s = d.stack;
        const experience=s.id===65535,beforeXp=experience?this.xp.total:0,beforeLvl=experience?this.xp.info().level:0;
        if (!experience&&!this.inventory.canAdd(s.id, s.count, s.dur, s.ench, s.name)) continue;
        const before = structuredClone(this.inventory.slots);
        if(experience)this.xp.add(s.count);
        else if (!this.inventory.add(s.id, s.count, s.dur, s.ench, s.name)) continue;
        this.notePickupReceipt(d.uid);
        // Save inventory + receipt together BEFORE acknowledging delivery.
        // A lost response or refresh can replay the grant, not the inventory.
        if (net.public && !net.checkpointPickup?.(this.buildProfile())) {
          this.inventory.slots = before;if(experience)this.xp.total=beforeXp;
          this.pickupReceipts.delete(d.uid);
          continue;
        }
        Sfx.playPop();
        if (experience) {
          const afterLvl = this.xp.info().level;
          if (afterLvl > beforeLvl) {
            Sfx.playLevelUp();
            this.message(`Poziom doświadczenia: ${afterLvl}!`);
            if (afterLvl >= 10) this.unlock('xp10');
          }
        } else {
          this.notePickup(s.id);
        }
        this.emitHud();
      }
      this.removeSharedDrop(d.uid);
      net.acknowledgeDrop?.(d.uid);
      this.pendingPickups.delete(d.uid);
    }
  }
  private advanceSharedDrop(d: DropEntity) {
    const target = Math.floor(Math.max(0, Date.now() - d.shared!.created) / 25);
    for (let tick = d.simulated ?? 0; tick < target; tick++) {
      // Never fall through terrain that has not been loaded yet. Keep the
      // simulation cursor so the next loaded frame can resume the catch-up.
      if (!this.world.hasChunk(Math.floor(d.pos.x / CS), Math.floor(d.pos.z / CS))) return;
      this.stepSharedDrop(d, 0.025);
      d.simulated = tick + 1;
      // Resting items need just one support check, even after a long pause.
      if (d.vel.lengthSq() < 1e-8) break;
    }
    d.simulated = target;
  }
  private stepSharedDrop(d: DropEntity, dt: number) {
    for (let left = dt; left > 0; left -= 0.025) {
      const step = Math.min(0.025, left);
      const water = submerged(this.world, d.pos.x, d.pos.y + 0.1, d.pos.z);
      d.vel.y = Math.max(water ? -2.2 : -50, d.vel.y - (water ? 4 : 22) * step);
      if (water) {
        const flow = waterCurrent(this.world, d.pos.x, d.pos.y, d.pos.z);
        d.vel.x = d.vel.x * (1 - 3.5 * step) + flow[0] * step * 1.8;
        d.vel.z = d.vel.z * (1 - 3.5 * step) + flow[2] * step * 1.8;
      }
      const distance = d.vel.length() * step;
      if (distance === 0) continue;
      const dir = d.vel.clone().normalize();
      const hit = this.world.raycast(d.pos.x, d.pos.y, d.pos.z, dir.x, dir.y, dir.z, distance, { solidOnly: true });
      if (hit) {
        d.pos.addScaledVector(dir, hit.dist).add(new THREE.Vector3(hit.nx, hit.ny, hit.nz).multiplyScalar(0.025));
        if (hit.ny) { d.vel.y = 0; d.vel.x *= 0.8; d.vel.z *= 0.8; }
        if (hit.nx) d.vel.x = 0;
        if (hit.nz) d.vel.z = 0;
      } else d.pos.addScaledVector(d.vel, step);
    }
  }

  private updateDrops(dt: number) {
    if (this.net) this.deliverPickups();
    const p = this.body.pos;
    this.drops = this.drops.filter((d) => {
      d.age += dt;
      if (d.shared ? d.shared.expires <= Date.now() : d.age > 300) {
        this.scene.remove(d.mesh);
        return false;
      }
      // 2.25: przedmioty w wodzie toną powoli i wyhamowują (wcześniej spadały
      // jak kamień, mimo że w grze unoszą się na wodzie).
      if (d.shared) this.advanceSharedDrop(d);
      else {
        const fluid = submerged(this.world, d.pos.x, d.pos.y + 0.1, d.pos.z);
        if (fluid) {
          d.vel.y -= 4 * dt;
          if (d.vel.y < -2.2) d.vel.y = -2.2;
          const drag = Math.max(0, 1 - dt * 3.5);
          d.vel.x *= drag;
          d.vel.z *= drag;
          const flow = waterCurrent(this.world, d.pos.x, d.pos.y, d.pos.z);
          d.vel.x += flow[0] * dt * 1.8; d.vel.z += flow[2] * dt * 1.8;
        } else {
          d.vel.y -= 22 * dt;
        }
        d.pos.addScaledVector(d.vel, dt);
        const bx = Math.floor(d.pos.x), by = Math.floor(d.pos.y), bz = Math.floor(d.pos.z);
        if (this.world.isSolid(bx, by, bz)) {
          d.pos.y = by + 1.02;
          d.vel.y = Math.max(0, -d.vel.y * 0.25);
          d.vel.x *= 0.82;
          d.vel.z *= 0.82;
        }
      }
      const dist = Math.hypot(d.pos.x - p.x, d.pos.z - p.z, d.pos.y - (p.y + 0.9));
      const ownerReady = d.shared
        ? d.shared.owner !== this.net?.id || Date.now() >= (d.shared.pickupAfter ?? 0)
        : d.age >= (d.pickupDelay ?? 0);
      const reachable = ownerReady && d.age > 0.4 && dist < 2 && this.ui !== 'dead' &&
        this.clearShot(p.x, p.y + 0.9, p.z, (d.pos.x - p.x) / (dist || 1),
          (d.pos.y - p.y - 0.9) / (dist || 1), (d.pos.z - p.z) / (dist || 1), dist);
      if (!d.shared && reachable && d.age > 0.55 && dist > 0.2) {
        d.vel.x += ((p.x - d.pos.x) / dist) * dt * 14;
        d.vel.z += ((p.z - d.pos.z) / dist) * dt * 14;
        d.vel.y += ((p.y + 0.6 - d.pos.y) / dist) * dt * 10;
      }
      if (d.shared && reachable && dist < 1.5 &&
          (d.id === 65535 || this.inventory.canAdd(d.id, d.count, d.dur, d.ench, d.name)) &&
          Date.now() - (d.claimAt ?? 0) > 1500) {
        d.claimAt = Date.now();
        const net = this.net, uid = d.shared.uid, dimension = this.isInNether ? 'n' : 'o';
        // A room host grants synchronously; do not mutate this filter's source
        // array while it is traversing the drops.
        queueMicrotask(() => { if (this.net === net) net?.claimDrop?.(uid, dimension); });
      }
      if (!d.shared && reachable && dist < 1.5) {
        let picked = false;
        if (d.shulker) {
          const emptyIdx = this.inventory.slots.findIndex((sl) => sl === null);
          if (emptyIdx >= 0) {
            this.inventory.slots[emptyIdx] = { id: d.id, count: 1, name: d.name, shulker: d.shulker };
            picked = true;
          }
        } else {
          picked = this.inventory.add(d.id, d.count, d.dur, d.ench, d.name);
        }
        if (picked) {
          Sfx.playPop();
          this.notePickup(d.id);
          this.scene.remove(d.mesh);
          return false;
        }
      }
      d.mesh.position.set(d.pos.x, d.pos.y + 0.12 + Math.sin(d.age * 3) * 0.06 + referenceGroundOffset(d.id), d.pos.z);
      d.mesh.rotation.y += dt * 2.2;
      return true;
    });
  }

  private updateGrowth(dt: number) {
    // W Netherze nic nie rośnie – nasiona, sadzonki i trzcina potrzebują
    // nadświatowego podłoża, a wskaźniki czasu należą do tamtego świata.
    if (this.isInNether) return;
    this.growAcc += dt;
    if (this.growAcc < 0.45) return;
    this.growAcc = 0;
    const loaded = [...this.world.chunks.values()];
    if (!loaded.length) return;
    const c = loaded[this.growCursor % loaded.length];
    this.growCursor++;
    const pcx = Math.floor(this.body.pos.x / CS);
    const pcz = Math.floor(this.body.pos.z / CS);
    if (Math.abs(c.cx - pcx) > 4 || Math.abs(c.cz - pcz) > 4) return;
    const ox = c.cx * CS, oz = c.cz * CS;
    for (let i = 0; i < c.data.length; i++) {
      const id = c.data[i];
      // 2.26: przy okazji skanu chunka grządka dostaje wariant suchy/mokry.
      if (id === B.FARMLAND || id === B.FARMLAND_WET) {
        const ly = (i / (CS * CS)) | 0;
        const lrem = i % (CS * CS);
        const lz = (lrem / CS) | 0;
        const lx = lrem % CS;
        updateFarmland(this.world, ox + lx, ly, oz + lz);
        continue;
      }
      if (id !== B.SAPLING && id !== B.BIRCH_SAPLING && id !== B.CHERRY_SAPLING && id !== B.SUGARCANE && id !== B.CACTUS && id !== B.BAMBOO && (id < B.CROP0 || id > B.CROP2)) continue;
      const y = (i / (CS * CS)) | 0;
      const rem = i % (CS * CS);
      const z = (rem / CS) | 0;
      const x = rem % CS;
      const key = `${ox + x},${y},${oz + z}`;
      if (!this.growables.has(key)) this.growables.set(key, performance.now());
      const elapsed = (performance.now() - (this.growables.get(key) ?? 0)) / 1000;
      if (id === B.SAPLING || id === B.BIRCH_SAPLING || id === B.CHERRY_SAPLING) {
        if (elapsed < 28 + ((x * 5 + z) % 12)) continue;
        const px = this.body.pos.x, pz = this.body.pos.z, py = this.body.pos.y;
        if (Math.abs(px - (ox + x)) < 1.4 && Math.abs(pz - (oz + z)) < 1.4 && py > y - 1 && py < y + 6) continue;
        if (plantTree(this.world, ox + x, y, oz + z, id === B.BIRCH_SAPLING ? 'birch' : id === B.CHERRY_SAPLING ? 'cherry' : 'oak')) {
          this.growables.delete(key);
          this.unlock('tree');
          Sfx.playPlace('grass');
        } else this.growables.set(key, performance.now());
      } else if (id === B.CACTUS) {
        // 2.21: kaktus rośnie w górę do trzech bloków, jak w wanilii.
        if (elapsed < 20 + ((x * 3 + z) % 10)) continue;
        this.growables.delete(key);
        if (this.world.getBlock(ox + x, y + 1, oz + z) !== B.AIR) continue;
        let base = y;
        for (let k = 1; k <= 4 && this.world.getBlock(ox + x, base - 1, oz + z) === B.CACTUS; k++) base--;
        const ground = this.world.getBlock(ox + x, base - 1, oz + z);
        if (ground !== B.SAND) continue;
        let height = 0;
        for (let k = 0; k <= 4 && this.world.getBlock(ox + x, base + k, oz + z) === B.CACTUS; k++) height++;
        if (height >= 3) continue;
        this.world.setBlock(ox + x, y + 1, oz + z, B.CACTUS);
        this.growables.set(`${ox + x},${y + 1},${oz + z}`, performance.now());
      } else if (id === B.SUGARCANE) {
        // Trzcina: rośnie w górę, dopóki jest woda przy PODSTAWIE i miejsce nad nią.
        if (elapsed < 16 + ((x * 7 + z) % 9)) continue;
        this.growables.delete(key);
        if (this.world.getBlock(ox + x, y + 1, oz + z) !== B.AIR) continue;
        // find the ground-level base of this stalk
        let base = y;
        for (let k = 1; k <= 8 && this.world.getBlock(ox + x, base - 1, oz + z) === B.SUGARCANE; k++) base--;
        const ground = this.world.getBlock(ox + x, base - 1, oz + z);
        if (ground !== B.GRASS && ground !== B.DIRT && ground !== B.SAND) continue;
        if (!this.waterNear(ox + x, base, oz + z)) continue;
        // max 3 segments per stalk
        let height = 0;
        for (let k = 0; k <= 6 && this.world.getBlock(ox + x, base + k, oz + z) === B.SUGARCANE; k++) height++;
        if (height >= 3) continue;
        this.world.setBlock(ox + x, y + 1, oz + z, B.SUGARCANE);
        this.growables.set(`${ox + x},${y + 1},${oz + z}`, performance.now());
        Sfx.playPlace('grass');
      } else if (id === B.BAMBOO) {
        // 4.52.3: bambus rośnie szybko i wysoko – do16 segmentów, bez wody.
        if (elapsed < 5 + ((x * 7 + z) % 6)) continue;
        this.growables.delete(key);
        if (this.world.getBlock(ox + x, y + 1, oz + z) !== B.AIR) continue;
        let base = y;
        for (let k = 1; k <= 16 && this.world.getBlock(ox + x, base - 1, oz + z) === B.BAMBOO; k++) base--;
        const ground = this.world.getBlock(ox + x, base - 1, oz + z);
        if (ground !== B.GRASS && ground !== B.DIRT && ground !== B.SAND && ground !== B.MOSS_BLOCK) continue;
        let height = 0;
        for (let k = 0; k <= 16 && this.world.getBlock(ox + x, base + k, oz + z) === B.BAMBOO; k++) height++;
        if (height >= 16) continue;
        this.world.setBlock(ox + x, y + 1, oz + z, B.BAMBOO);
        this.growables.set(`${ox + x},${y + 1},${oz + z}`, performance.now());
        Sfx.playPlace('grass');
      } else if (elapsed > (this.cropWatered(ox + x, y, oz + z) ? 9 : 18)) {
        this.world.setBlock(ox + x, y, oz + z, id + 1);
        if (id + 1 >= B.CROP3) this.growables.delete(key);
        else this.growables.set(key, performance.now());
      }
    }
    if (this.growables.size > 800) {
      for (const k of this.growables.keys()) {
        const [x, , z] = k.split(',').map(Number);
        if (!this.world.hasChunk(Math.floor(x / CS), Math.floor(z / CS))) this.growables.delete(k);
      }
    }
  }

  /** Water within one block horizontally (used by sugar cane). */
  private waterNear(x: number, y: number, z: number): boolean {
    return (
      isWater(this.world.peekBlock(x + 1, y, z)) ||
      isWater(this.world.peekBlock(x - 1, y, z)) ||
      isWater(this.world.peekBlock(x, y, z + 1)) ||
      isWater(this.world.peekBlock(x, y, z - 1)) ||
      isWater(this.world.peekBlock(x + 1, y - 1, z)) ||
      isWater(this.world.peekBlock(x - 1, y - 1, z)) ||
      isWater(this.world.peekBlock(x, y - 1, z + 1)) ||
      isWater(this.world.peekBlock(x, y - 1, z - 1))
    );
  }

  private cropWatered(x: number, y: number, z: number): boolean {
    // 2.26: ta sama reguła co przy teksturze grządki (`farmland.ts`),
    // więc nawodniona grządka i szybszy wzrost zawsze idą w parze.
    return isHydrated(this.world, x, y - 1, z);
  }

  private updateFurnaces(dt: number) {
    const dim = this.isInNether ? 1 : 0;
    for (const [key, f] of this.furnaces) {
      if ((f.dim ?? 0) !== dim) continue; // piec z drugiego wymiaru – nie ruszamy
      // Najpierw chunk: peekBlock bez chunka zwracał kamień i kasował piec
      // wraz z zawartością, gdy gracz oddalił się o kilkanaście bloków.
      if (!this.world.hasChunk(Math.floor(f.x / CS), Math.floor(f.z / CS))) continue;
      const id = this.world.peekBlock(f.x, f.y, f.z);
      if (!isFurnaceBlock(id)) {
        this.furnaces.delete(key);
        continue;
      }
      const before = f.output?.count ?? 0;
      const lit = tickFurnace(f, dt);
      if ((f.output?.count ?? 0) > before && f.output?.id === I.IRON) this.unlock('iron');
      if ((f.output?.count ?? 0) > before && (f.output?.id === I.COOKED_FISH || f.output?.id === I.COOKED_SALMON)) this.unlock('chef');
      if (before === 0 && f.output) this.gainXp(1); // a finished smelt pays 1 XP
      if (isFurnace(id)) {
        const want = furnaceIdFor(furnaceFacing(id), lit);
        if (id !== want) this.world.setBlock(f.x, f.y, f.z, want);
      }
    }
  }

  /**
   * 2.3: kowadło trzyma zawartość tak długo, jak stoi blok. Zniknięte
   * kowadło wypada na ziemię razem z przedmiotami (jak skrzynia i piec).
   */
  private updateAnvils(dt: number) {
    for (const a of this.anvils.values()) {
      if ((a.dim ?? 0) !== (this.isInNether ? 1 : 0)) continue;
      if (a.burn > 0) a.burn = Math.max(0, a.burn - dt);
      if (!this.world.hasChunk(Math.floor(a.x / CS), Math.floor(a.z / CS))) continue;
      if (this.world.peekBlock(a.x, a.y, a.z) !== B.ANVIL) {
        if (this.anvilPos && this.anvilPos.x === a.x && this.anvilPos.y === a.y && this.anvilPos.z === a.z) this.closeInventory();
        this.spillAnvil(a.x, a.y, a.z);
      }
    }
  }

  private updateRedstone(dt: number) {
    if (this.portalCooldown > 0) this.portalCooldown -= dt;
    // button timers
    for (const [key, t] of this.buttonTimers) {
      const nt = t - dt;
      if (nt <= 0) {
        const [x, y, z] = key.split(',').map(Number);
        const id = this.world.getBlock(x, y, z);
        if (id === B.BUTTON_ON) {
          this.world.setBlock(x, y, z, B.BUTTON);
          this.onBlockChanged(x, y, z);
        }
        this.buttonTimers.delete(key);
      } else {
        this.buttonTimers.set(key, nt);
      }
    }
    // Pressure plate detection (player + live mobs stepping on oak/stone plates)
    const occupiedPlates = new Set<string>();
    const checkPlateAt = (x: number, y: number, z: number) => {
      const ix = Math.floor(x), iy = Math.floor(y + 0.05), iz = Math.floor(z);
      const pid = this.world.peekBlock(ix, iy, iz);
      if (isPressurePlate(pid)) occupiedPlates.add(`${ix},${iy},${iz}`);
    };
    checkPlateAt(this.body.pos.x, this.body.pos.y, this.body.pos.z);
    for (const m of this.mobs) {
      if (!m.dead) checkPlateAt(m.body.pos.x, m.body.pos.y, m.body.pos.z);
    }
    for (const key of occupiedPlates) {
      if (!this.activePlates.has(key)) {
        const [x, y, z] = key.split(',').map(Number);
        const id = this.world.peekBlock(x, y, z);
        if (id === B.OAK_PRESSURE_PLATE || id === B.STONE_PRESSURE_PLATE) {
          this.world.setBlock(x, y, z, id === B.OAK_PRESSURE_PLATE ? B.OAK_PRESSURE_PLATE_ON : B.STONE_PRESSURE_PLATE_ON);
          this.onBlockChanged(x, y, z);
          Sfx.playStep(id === B.OAK_PRESSURE_PLATE ? 'wood' : 'stone');
        }
        this.activePlates.add(key);
      }
    }
    for (const key of [...this.activePlates]) {
      if (!occupiedPlates.has(key)) {
        const [x, y, z] = key.split(',').map(Number);
        const id = this.world.peekBlock(x, y, z);
        if (isPressurePlateOn(id)) {
          this.world.setBlock(x, y, z, id === B.OAK_PRESSURE_PLATE_ON ? B.OAK_PRESSURE_PLATE : B.STONE_PRESSURE_PLATE);
          this.onBlockChanged(x, y, z);
        }
        this.activePlates.delete(key);
      }
    }
    // Observer pulse timers (0.16s pulse then reset B.OBSERVER_ON -> B.OBSERVER)
    for (const [k, rem] of [...this.observerPulseTimers]) {
      const next = rem - dt;
      if (next <= 0) {
        this.observerPulseTimers.delete(k);
        const [ox, oy, oz] = k.split(',').map(Number);
        if (this.world.peekBlock(ox, oy, oz) === B.OBSERVER_ON) {
          this.world.setBlock(ox, oy, oz, B.OBSERVER);
          this.redstoneDirty.add(k);
          for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as [number, number, number][]) {
            this.redstoneDirty.add(`${ox + dx},${oy + dy},${oz + dz}`);
          }
        }
      } else {
        this.observerPulseTimers.set(k, next);
      }
    }
    // Target Block arrow-hit pulse timers
    for (const [k, rem] of [...this.targetPulseTimers]) {
      const next = rem - dt;
      if (next <= 0) {
        this.targetPulseTimers.delete(k);
        this.activeRedstoneSources.delete(k);
        const [tx, ty, tz] = k.split(',').map(Number);
        this.onBlockChanged(tx, ty, tz);
      } else {
        this.targetPulseTimers.set(k, next);
      }
    }
    // Detector Rails: standing on a detector rail powers adjacent redstone.
    // 4.51.1: klucze trzymane przez wagoniki (cartDetectorRails) nie są tutaj
    // usuwane — za ich czyszczenie odpowiada updateMobilityAndAutomation.
    const curDetRails = new Set<string>();
    const drx = Math.floor(this.body.pos.x), dry = Math.floor(this.body.pos.y + 0.05), drz = Math.floor(this.body.pos.z);
    const drId = this.world.peekBlock(drx, dry, drz);
    if (drId === B.DETECTOR_RAIL || drId === B.DETECTOR_RAIL_EW) {
      const dk = `${drx},${dry},${drz}`;
      curDetRails.add(dk);
      if (!this.activeDetectorRails.has(dk)) {
        this.activeDetectorRails.add(dk);
        this.activeRedstoneSources.add(dk);
        this.onBlockChanged(drx, dry, drz);
      }
    }
    for (const dk of [...this.activeDetectorRails]) {
      if (!curDetRails.has(dk) && !this.cartDetectorRails?.has(dk)) {
        this.activeDetectorRails.delete(dk);
        this.activeRedstoneSources.delete(dk);
        const [x, y, z] = dk.split(',').map(Number);
        this.onBlockChanged(x, y, z);
      }
    }
    if (this.redstoneDirty.size > 0) {
      tickRedstone(this.world, this.redstoneDirty, {
        pistonDirs: this.pistonDirs,
        activeSources: this.activeRedstoneSources,
        getContainerFill: (cx, cy, cz) => this.containerFillRatio(cx, cy, cz),
        onIgniteTnt: (tx, ty, tz) => {
          if (!this.net?.city && !this.world.city) this.igniteTNT(tx, ty, tz, 4, 'player');
        },
        onTriggerDispenser: (dx, dy, dz) => this.triggerDispenser(dx, dy, dz),
        onTriggerNoteBlock: (nx, ny, nz) => this.playNoteBlock(nx, ny, nz, false),
      });
      this.redstoneDirty.clear();
    }
    // check player standing on Nether or End portal
    const px = Math.floor(this.body.pos.x), py = Math.floor(this.body.pos.y), pz = Math.floor(this.body.pos.z);
    const b = this.world.getBlock(px, py, pz);
    const b2 = this.world.getBlock(px, py + 1, pz);
    if ((b === B.NETHER_PORTAL || b2 === B.NETHER_PORTAL) && this.portalCooldown <= 0) {
      this.enterPortal();
    } else if ((b === B.END_PORTAL || b2 === B.END_PORTAL) && this.portalCooldown <= 0) {
      if (this.isInEnd) this.exitEnd();
      else this.enterEnd();
    }
  }

  private setWeather(w: 'clear' | 'rain' | 'thunder') {
    this.weather = w;
    // 2.10: gospodarz rozsyła pogodę od razu, a nie dopiero za 4 s.
    if (this.net?.role === 'host') this.net.sendState?.({ time: this.time, day: this.day, weather: w });
    this.weatherTimer = w !== 'clear' ? 45 + Math.random() * 45 : 90 + Math.random() * 80;
    if (w === 'thunder') this.nextBolt = 1.2 + Math.random() * 2.5;
    Sfx.setRain(w !== 'clear');
    this.message(w === 'thunder' ? 'Nadciąga gwałtowna burza z piorunami!' : w === 'rain' ? 'Zaczyna padać.' : 'Niebo się przejaśnia.');
  }

  private updateWeather(dt: number) {
    this.lightningBolts?.update(dt);
    // 2.8.1: pogoda przechodzi płynnie – chmury gęstnieją, zamiast „przeskoczyć”.
    const isStorm = this.weather === 'thunder';
    const target = this.weather !== 'clear' && !this.isInNether ? (isStorm ? 1.35 : 1) : 0;
    this.stormBlend += (target - this.stormBlend) * Math.min(1, dt * 0.6);
    if (this.stormBlend < 0.001) this.stormBlend = 0;
    // Underwater rising bubble particles when submerged.
    if (isWater(this.blockAt(this.body.pos, this.eyeHeight)) && this.gfx.particleScale > 0.2) {
      this.bubbleTimer -= dt;
      if (this.bubbleTimer <= 0) {
        this.bubbleTimer = 0.14;
        const pool = this.particlePool('underwater_bubble', () => new THREE.MeshBasicMaterial({ color: 0xc8ebff, transparent: true, opacity: 0.65 }), 64);
        if (pool && pool.list.length < pool.cap) {
          pool.list.push({
            p: new THREE.Vector3(this.body.pos.x + (Math.random() - 0.5) * 4.5, this.body.pos.y + Math.random() * 1.4, this.body.pos.z + (Math.random() - 0.5) * 4.5),
            v: new THREE.Vector3((Math.random() - 0.5) * 0.25, 0.9 + Math.random() * 0.7, (Math.random() - 0.5) * 0.25),
            size: 0.08 + Math.random() * 0.06,
            life: 0,
            max: 1.4,
            gravity: -0.6,
            grow: 0,
          });
        }
      }
    }
    // Sparse ambient music – never during combat-ish menus, never on the title screen.
    if (this.ui === 'playing' || this.ui === 'chat') {
      this.musicTimer -= dt;
      if (this.musicTimer <= 0) {
        this.musicTimer = 110 + Math.random() * 190;
        Sfx.playMusic();
      }
    }
    // Ambient campfire smoke, torch embers, and Nether ash particles (reads pre-indexed chunk emitters).
    this.updateAmbientParticles(dt);

    // W Netherze nie pada, nie grzmi i nie ma cyklu pogody – tylko pusty szum.
    if (this.isInNether) {
      this.rain.visible = false;
      Sfx.setRain(false);
      this.lightning = 0;
      this.weatherTimer = Math.max(this.weatherTimer, 40);
      this.ambientTimer -= dt;
      if (this.ambientTimer <= 0) {
        this.ambientTimer = 16 + Math.random() * 26;
        Sfx.playCave();
      }
      return;
    }
    // Ambient sound: wind and birds on the surface, drones in a cave.
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = this.underground ? 18 + Math.random() * 26 : 16 + Math.random() * 30;
      const roll = Math.random();
      if (this.underground) Sfx.playCave();
      else if (this.weather !== 'clear') { if (roll < 0.6) Sfx.playWind(); }
      else if (this.daylight() > 0.55) { if (roll < 0.45) Sfx.playBird(); else if (roll < 0.8) Sfx.playWind(); }
      else if (roll < 0.5) Sfx.playWind();
    }
    this.weatherTimer -= dt;
    // 2.10: w sesji pogodę ustala gospodarz – gość nie zmienia jej po swojemu.
    if (this.weatherTimer <= 0 && (!this.net || this.net.role === 'host')) this.setWeather(this.weather === 'clear' ? 'rain' : 'clear');
    this.lightning = Math.max(0, this.lightning - dt * 1.6);
    const biome = this.biomeAt();
    const raining = this.weather !== 'clear' && biome !== 'Pustynia';
    this.rain.visible = raining;
    if (raining) {
      const attr = this.rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const snow = biome === 'Tundra' || biome === 'Góry';
      // 2.20: kropla z tekstury (`rain.png`) ma własny kształt paska – nie
      // wolno jej rozdmuchiwać do 2 bloków, bo w kadrze robiły się białe plamy.
      const rainMat = this.rain.material as THREE.PointsMaterial;
      const textured = !!rainMat.map;
      rainMat.color.setHex(snow ? 0xf4f7ff : textured ? 0xffffff : 0xb7d4ff);
      rainMat.size = textured ? (snow ? 1.5 : 1.1) : snow ? 2.6 : 2.1;
      const speed = snow ? 3.8 : 16;
      const nowSec = performance.now() * 0.001;
      const cam = this.camera.position;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= speed * dt;
        if (snow) {
          arr[i] += Math.sin(nowSec * 1.4 + i) * 1.2 * dt;
          arr[i + 2] += Math.cos(nowSec * 1.1 + i * 0.7) * 0.9 * dt;
        }
        if (arr[i + 1] < -2) {
          arr[i] = (Math.random() - 0.5) * 36;
          arr[i + 1] = 12 + Math.random() * 10;
          arr[i + 2] = (Math.random() - 0.5) * 36;
        }
      }
      attr.needsUpdate = true;
      this.rain.position.set(cam.x, cam.y - 4, cam.z);
      // Rain ground-splash droplets on nearby exposed solid blocks.
      if (!snow && this.gfx.particleScale > 0.2) {
        this.rainSplashTimer -= dt;
        if (this.rainSplashTimer <= 0) {
          this.rainSplashTimer = 0.08 / Math.max(0.35, this.gfx.particleScale);
          const sx = Math.floor(cam.x + (Math.random() - 0.5) * 20);
          const sz = Math.floor(cam.z + (Math.random() - 0.5) * 20);
          const ch = this.world.chunks.get(World.key(Math.floor(sx / CS), Math.floor(sz / CS)));
          if (ch) {
            const lx = ((sx % CS) + CS) % CS, lz = ((sz % CS) + CS) % CS;
            const sy = ch.heightMap[lz * CS + lx];
            if (sy > 0 && Math.abs(sy - cam.y) < 16) {
              const pool = this.particlePool('rain_splash', () => new THREE.MeshBasicMaterial({ color: 0xaad4ff, transparent: true, opacity: 0.7 }), 96);
              if (pool && pool.list.length < pool.cap) {
                pool.list.push({
                  p: new THREE.Vector3(sx + Math.random(), sy + 1.03, sz + Math.random()),
                  v: new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.4 + Math.random() * 0.9, (Math.random() - 0.5) * 1.4),
                  size: 0.055,
                  life: 0,
                  max: 0.24,
                  gravity: 14,
                  grow: 0,
                });
              }
            }
          }
        }
      }
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        const isThunder = this.weather === 'thunder';
        this.nextBolt = isThunder ? (3.5 + Math.random() * 6.5) : (11 + Math.random() * 18);
        this.lightning = 1;
        // Strike a dramatic 3D lightning bolt at a nearby exposed surface point.
        const angle = Math.random() * Math.PI * 2;
        const dist = 16 + Math.random() * 38;
        const bx = cam.x + Math.cos(angle) * dist;
        const bz = cam.z + Math.sin(angle) * dist;
        const ch = this.world.chunks.get(World.key(Math.floor(bx / CS), Math.floor(bz / CS)));
        const lx = ((Math.floor(bx) % CS) + CS) % CS;
        const lz = ((Math.floor(bz) % CS) + CS) % CS;
        const gy = ch ? ch.heightMap[lz * CS + lx] + 1 : Math.floor(this.body.pos.y);
        // 4.52.5: piorunochwyt (1.17) przyciąga wyładowanie z burzy –
        // skan okolicy ±12 bloków i trafienie w górę pręta.
        let tx = bx, tz = bz, ty = gy;
        let rodX: number | null = null, rodZ: number | null = null, rodY = 0;
        for (let dx = -12; dx <= 12 && rodX === null; dx++) {
          for (let dz = -12; dz <= 12 && rodX === null; dz++) {
            const rx = Math.floor(bx) + dx, rz = Math.floor(bz) + dz;
            for (let dy = -3; dy <= 6; dy++) {
              if (this.world.getBlock(rx, Math.floor(gy) + dy, rz) === B.LIGHTNING_ROD) {
                rodX = rx; rodZ = rz; rodY = Math.floor(gy) + dy;
                break;
              }
            }
          }
        }
        if (rodX !== null && rodZ !== null) { tx = rodX + 0.5; tz = rodZ + 0.5; ty = rodY + 1; }
        this.lightningBolts?.strike(tx, ty, tz, ty + 72);
        Sfx.playThunder();
      }
      Sfx.setRain(!snow);
    } else {
      Sfx.setRain(false);
    }
  }

  /** Emits gentle campfire smoke, torch embers, lava sparks, and Nether ash from nearby chunk emitters. */
  private updateAmbientParticles(dt: number) {
    const scale = this.gfx.particleScale;
    if (scale <= 0.1 || !this.particlePools) return;
    this.ambientParticleTimer -= dt;
    if (this.ambientParticleTimer > 0) return;
    this.ambientParticleTimer = 0.18;
    const p = this.body.pos;
    if (this.isInNether && Math.random() < 0.75 * scale) {
      const ash = this.particlePool('nether_ash', () => new THREE.MeshBasicMaterial({ color: 0xd8a89a, transparent: true, opacity: 0.55 }), 80);
      if (ash && ash.list.length < ash.cap) {
        ash.list.push({
          p: new THREE.Vector3(p.x + (Math.random() - 0.5) * 24, p.y + (Math.random() - 0.3) * 12, p.z + (Math.random() - 0.5) * 24),
          v: new THREE.Vector3((Math.random() - 0.5) * 0.6, -0.35 - Math.random() * 0.35, (Math.random() - 0.5) * 0.6),
          size: 0.05 + Math.random() * 0.04,
          life: 0,
          max: 2.2 + Math.random() * 1.5,
          gravity: 0,
          grow: 0,
        });
      }
    }
    const pcx = Math.floor(p.x / CS), pcz = Math.floor(p.z / CS);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ch = this.world.chunks.get(World.key(pcx + dx, pcz + dz));
        if (!ch || !ch.emitters.length) continue;
        const ox = ch.cx * CS, oz = ch.cz * CS;
        // Sample up to 24 emitters per chunk so dense torch grids stay O(1).
        const step = Math.max(1, Math.ceil(ch.emitters.length / 24));
        for (let ei = 0; ei < ch.emitters.length; ei += step) {
          const i = ch.emitters[ei];
          const id = ch.data[i];
          const lx = i & 15, lz = (i >> 4) & 15, y = i >> 8;
          const wx = ox + lx + 0.5, wz = oz + lz + 0.5;
          const d2 = (wx - p.x) ** 2 + (y - p.y) ** 2 + (wz - p.z) ** 2;
          if (d2 > 18 * 18) continue;
          if (id === B.CAMPFIRE) {
            if (Math.random() < 0.72 * scale) {
              const smoke = this.particlePool('camp_smoke', () => new THREE.MeshBasicMaterial({ color: 0xbcbcbc, transparent: true, opacity: 0.55 }), 120);
              if (smoke && smoke.list.length < smoke.cap) {
                smoke.list.push({
                  p: new THREE.Vector3(wx + (Math.random() - 0.5) * 0.24, y + 0.65, wz + (Math.random() - 0.5) * 0.24),
                  v: new THREE.Vector3((Math.random() - 0.5) * 0.18, 1.35 + Math.random() * 0.55, (Math.random() - 0.5) * 0.18),
                  size: 0.16 + Math.random() * 0.08,
                  life: 0,
                  max: 2.2 + Math.random() * 1.4,
                  gravity: -0.15,
                  grow: 0.42,
                });
              }
            }
          } else if (id === B.TORCH || id === B.LANTERN || id === B.SOUL_LANTERN || id === B.FIRE || id === B.SOUL_FIRE) {
            if (Math.random() < 0.22 * scale) {
              const soul = id === B.SOUL_LANTERN || id === B.SOUL_FIRE;
              const pool = this.particlePool(
                soul ? 'soul_ember' : 'ember',
                () => new THREE.MeshBasicMaterial({ color: soul ? 0x52e5f5 : 0xff9d3b }),
                80,
              );
              if (pool && pool.list.length < pool.cap) {
                pool.list.push({
                  p: new THREE.Vector3(wx + (Math.random() - 0.5) * 0.14, y + (id === B.TORCH ? 0.72 : 0.45), wz + (Math.random() - 0.5) * 0.14),
                  v: new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.75 + Math.random() * 0.4, (Math.random() - 0.5) * 0.2),
                  size: 0.055,
                  life: 0,
                  max: 0.55 + Math.random() * 0.35,
                  gravity: -0.2,
                  grow: 0,
                });
              }
            }
          }
        }
      }
    }
  }

  /** Refreshes 3D plot signs, minimap borders, and HUD banner after plot changes or movement. */
  refreshPlotVisuals(force = false) {
    if (this.plotSigns && this.net?.public && this.net.allPlots) {
      this.plotSigns.update(
        this.homeWorld,
        this.net.allPlots(),
        this.net.plotOwnerHash?.() ?? '',
        !!this.net.city,
        this.body.pos.x,
        this.body.pos.z,
        this.isInNether,
        force,
      );
    }
    if (force) {
      this.miniSig = '';
      this.emitHud();
    }
  }

  /** Called from the HUD tick so the map stays cheap. */
  refreshMinimap() {
    this.refreshPlotVisuals(false);
    if (this.showMinimap) this.drawMinimap();
  }

  private drawMinimap() {
    const ctx = this.minimapCtx;
    if (!ctx) return;
    const S = 96;
    const scale = 1; // 1 pixel = 1 block
    if (!this.minimapImg || this.minimapImg.width !== S) this.minimapImg = ctx.createImageData(S, S);
    const img = this.minimapImg;
    const px = this.body.pos.x, pz = this.body.pos.z;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const fx = -sin, fz = -cos;
    const rx = cos, rz = -sin;
    // 2.8: indeks numeryczny zamiast 9 216 razy `World.key()` na każdą klatkę.
    const index = this.miniChunks;
    index.clear();
    let rev = 0;
    for (const c of this.world.chunks.values()) {
      index.set((c.cx + 8192) * 16384 + (c.cz + 8192), c);
      rev = (rev + c.revision * 31 + c.cx * 7 + c.cz * 13) | 0;
    }
    const plotCount = this.net?.public && !this.isInNether ? (this.net.allPlots?.().length ?? 0) : 0;
    const sig = `${Math.floor(px * 2)},${Math.floor(pz * 2)},${Math.round(this.yaw * 80)},${rev},${this.currentDimension()},${this.waypoints.length},${this.activeWaypointId ?? '-'},${plotCount}`;
    if (sig === this.miniSig) return; // nic się nie zmieniło – zostaw stary obraz
    this.miniSig = sig;
    const showPlots = !!(this.net?.public && !this.isInNether && this.net.plotAt);
    const ownerHash = showPlots ? (this.net?.plotOwnerHash?.() ?? '') : '';
    const isCity = !!this.net?.city;
    for (let sy = 0; sy < S; sy++) {
      for (let sx = 0; sx < S; sx++) {
        const ox = (sx - S / 2) * scale;
        const oy = (sy - S / 2) * scale;
        const wx = Math.floor(px + rx * ox + fx * -oy);
        const wz = Math.floor(pz + rz * ox + fz * -oy);
        const cx = Math.floor(wx / CS), cz = Math.floor(wz / CS);
        const chunk = index.get((cx + 8192) * 16384 + (cz + 8192));
        let r = 14, g = 14, b = 18;
        if (chunk) {
          const lx = wx - cx * CS, lz = wz - cz * CS;
          const h = chunk.heightMap[lz * CS + lx];
          const id = chunk.data[(h * CS + lz) * CS + lx];
          const c = AVG_COLOR[id] ?? GREY;
          const shade = 0.62 + (h / CH) * 0.55;
          r = c[0] * shade; g = c[1] * shade; b = c[2] * shade;
        }
        if (showPlots) {
          const pl = this.net!.plotAt!(wx, wz);
          if (pl) {
            const pStartX = isCity ? cityPlotStart(pl.cx) : pl.cx * PLOT_SIZE;
            const pStartZ = isCity ? cityPlotStart(pl.cz) : pl.cz * PLOT_SIZE;
            const pSize = isCity ? 32 : PLOT_SIZE;
            const onBorder =
              wx === pStartX || wx === pStartX + pSize - 1 || wz === pStartZ || wz === pStartZ + pSize - 1;
            const tint =
              ownerHash && pl.owner === ownerHash
                ? [70, 235, 95]
                : ownerHash && plotHasMember(pl, ownerHash)
                  ? [75, 225, 245]
                  : [245, 180, 55];
            const mix = onBorder ? 0.62 : 0.14;
            r = r * (1 - mix) + tint[0] * mix;
            g = g * (1 - mix) + tint[1] * mix;
            b = b * (1 - mix) + tint[2] * mix;
          }
        }
        const i = (sy * S + sx) * 4;
        img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // 1.6: zielone znaczniki wiosek (obrócone razem z mapą)
    const villages = this.world.villagesIn(px - S / 2 - 40, pz - S / 2 - 40, px + S / 2 + 40, pz + S / 2 + 40);
    if (villages.length) {
      ctx.fillStyle = '#2ed06a';
      ctx.strokeStyle = '#0c3a1c';
      for (const v of villages) {
        const dx = v.x - px, dz = v.z - pz;
        const ox = cos * dx - sin * dz;
        const oy = sin * dx + cos * dz;
        const sx = Math.round(ox + S / 2);
        const sy = Math.round(oy + S / 2);
        if (sx < 1 || sy < 1 || sx > S - 2 || sy > S - 2) continue;
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
        ctx.strokeRect(sx - 1.5, sy - 1.5, 4, 4);
      }
    }
    // 2.2: własne punkty; aktywny jest większy, punkt śmierci czerwony.
    for (const w of this.waypoints) {
      if (w.dimension !== this.currentDimension()) continue;
      const dx = w.x - px, dz = w.z - pz;
      const sx = Math.round(cos * dx - sin * dz + S / 2);
      const sy = Math.round(sin * dx + cos * dz + S / 2);
      if (sx < 2 || sy < 2 || sx > S - 3 || sy > S - 3) continue;
      const active = w.id === this.activeWaypointId;
      ctx.fillStyle = w.kind === 'death' ? '#ff4545' : active ? '#ffe45c' : '#ff9d35';
      ctx.fillRect(sx - (active ? 2 : 1), sy - (active ? 2 : 1), active ? 5 : 3, active ? 5 : 3);
      ctx.strokeStyle = '#281400';
      ctx.strokeRect(sx - 2.5, sy - 2.5, 5, 5);
    }
    ctx.fillStyle = '#fff';
    ctx.fillRect(S / 2 - 1, S / 2 - 1, 3, 3);
    ctx.fillStyle = '#ff5555';
    ctx.fillRect(S / 2, S / 2 - 5, 1, 4);
  }

  dispose(closeNet = true) {
    if (this.disposed) return;
    this.disposed = true;
    this.sharedDisposed=true;
    this.bedItemMat?.dispose();
    this.meshWorker?.dispose();
    this.clearChestLids();
    cancelAnimationFrame(this.raf);
    this.viewRO?.disconnect();
    this.viewRO = null;
    for (const t of this.viewTimers) clearTimeout(t);
    this.viewTimers = [];
    Sfx.stopJukebox();
    Sfx.stopWorldAudio();
    // 4.51.1: pełny transport — wagoniki, pociski, stan detektorów i beacony.
    if (this.ridingCart) { this.ridingCart.ridden = false; this.ridingCart = null; }
    for (const c of this.minecarts ?? []) { this.scene.remove(c.mesh); disposeMinecartMesh(c.mesh); }
    this.minecarts = [];
    if (this.ridingBoat) { this.ridingBoat.ridden = false; this.ridingBoat = null; }
    for (const b of this.boats ?? []) { this.scene.remove(b.mesh); disposeBoatMesh(b.mesh); }
    this.boats = [];
    for (const p of this.thrownProjectiles ?? []) { this.scene.remove(p.mesh); disposeMinecartMesh(p.mesh); }
    this.thrownProjectiles = [];
    this.activeDetectorRails?.clear();
    this.cartDetectorRails?.clear();
    this.activeRedstoneSources?.clear();
    if (this.beaconBeams) {
      this.scene.remove(this.beaconBeams.group);
      this.beaconBeams.clear();
      this.beaconBeams = null;
    }
    for (const [t, type, fn, opts] of this.listeners) t.removeEventListener(type, fn, opts);
    if (document.pointerLockElement) document.exitPointerLock();
    // Wszystkie wymiary – chunki netheru i kresu też trzymają geometrię.
    for (const w of [this.homeWorld, this.netherWorld, this.endWorld]) {
      if (!w) continue;
      for (const c of w.chunks.values()) for (const m of c.meshes) m.geometry.dispose();
    }
    for (const id of [...this.remotes.keys()]) this.dropRemote(id);
    for (const m of this.mobs) m.dispose();
    for (const t of this.tnts) (t.mesh.material as THREE.Material).dispose();
    this.tnts = [];
    // 2.19: ostatni zapis postępu, zanim zamkniemy kanał.
    if (closeNet) {
      this.saveProfileNow();
      this.net?.close('Koniec gry');
    }
    this.net = null;
    for (const a of this.arrows) this.scene.remove(a.mesh);
    this.arrows = [];
    for (const o of this.orbs) this.scene.remove(o.mesh);
    this.orbs = [];
    for (const mesh of [this.handMesh, this.offHandMesh]) {
      if (!mesh) continue;
      mesh.geometry.dispose();
      if (mesh.material !== this.handMat && !Array.isArray(mesh.material)) mesh.material.dispose();
    }
    this.orbGeo.dispose();
    this.orbMat.dispose();
    for (const f of this.falling) this.scene.remove(f.mesh);
    this.falling = [];
    this.leafDecay = [];
    this.growables.clear();
    for (const d of this.drops) this.scene.remove(d.mesh);
    this.drops = [];
    for (const g of this.dropGeos.values()) g.dispose();
    this.dropGeos.clear();
    // obiekty odłożone w drugim wymiarze
    for (const st of [this.dimStash.home, this.dimStash.nether, this.dimStash.end]) {
      for (const m of st.mobs) m.dispose();
      for (const t of st.tnts) (t.mesh.material as THREE.Material).dispose();
      for (const a of st.arrows) this.scene.remove(a.mesh);
      for (const o of st.orbs) this.scene.remove(o.mesh);
      for (const f of st.falling) this.scene.remove(f.mesh);
      for (const d of st.drops) this.scene.remove(d.mesh);
      st.mobs = [];
      st.drops = [];
      st.arrows = [];
      st.tnts = [];
      st.orbs = [];
      st.falling = [];
    }
    for (const pool of this.particlePools.values()) {
      this.scene.remove(pool.mesh);
      pool.mesh.dispose();
      pool.mat.dispose();
    }
    this.particlePools.clear();
    this.dropIconGeo.dispose();
    for (const mat of this.dropIconMats.values()) mat.dispose();
    this.dropIconMats.clear();
    if (this.stormClouds) {
      this.scene.remove(this.stormClouds);
      this.stormClouds.geometry.dispose();
      (this.stormClouds.material as THREE.Material).dispose();
    }
    if (this.voxelClouds) {
      this.scene.remove(this.voxelClouds.mesh);
      this.voxelClouds.dispose();
      this.voxelClouds = null;
    }
    if (this.blobShadows) {
      this.scene.remove(this.blobShadows.mesh);
      this.blobShadows.dispose();
      this.blobShadows = null;
    }
    if (this.plotSigns) {
      this.scene.remove(this.plotSigns.group);
      this.plotSigns.dispose();
      this.plotSigns = null;
    }
    const disposeSky = (obj: THREE.Mesh | THREE.Points | undefined) => {
      if (!obj) return;
      this.scene.remove(obj);
      obj.geometry.dispose();
      const mat = obj.material as THREE.Material & { map?: THREE.Texture | null };
      if (mat.map instanceof THREE.CanvasTexture) mat.map.dispose();
      mat.dispose();
    };
    disposeSky(this.sun);
    disposeSky(this.moon);
    disposeSky(this.stars);
    disposeSky(this.clouds);
    disposeSky(this.rain);
    this.stormTex?.dispose();
    this.cloudTex?.dispose();
    this.cloudFadeTex?.dispose();
    this.skyDomeTex?.dispose();
    this.skyDome?.geometry.dispose();
    if (this.skyDome) (this.skyDome.material as THREE.Material).dispose();
    this.heldField.dispose();
    this.biomeField.dispose();
    for (const mat of this.materials) mat.dispose();
    this.materials = [];
    this.atlasTex?.dispose();
    // 2.28: pasmo LOD ma własny materiał (bez tekstur) – zwalniamy je razem
    // ze sceną, inaczej każde wejście do świata zostawiałoby siatki w GPU.
    this.clearLod();
    this.lodMat?.dispose();
    this.handMat.dispose();
    this.dropMat.dispose();
    this.arrowMat.dispose();
    this.arrowGeo.dispose();
    this.tntGeo.dispose();
    this.selection.geometry.dispose();
    (this.selection.material as THREE.Material).dispose();
    this.crackMesh.geometry.dispose();
    (this.crackMesh.material as THREE.Material).dispose();
    for (const t of this.crackTex) t.dispose();
    for (const t of this.itemTex.values()) t.dispose();
    this.itemTex.clear();
    this.removeBobber();
    this.bobberGeo?.dispose();
    this.bobberMat?.dispose();
    this.disposeSelfAvatar();
    this.lightningBolts?.dispose();
    this.customSigns?.dispose();
    this.dragonFight?.dispose();
    for (const ep of this.eyeProjectiles) {
      this.scene.remove(ep.mesh);
      ep.mesh.geometry.dispose();
      (ep.mesh.material as THREE.Material).dispose();
    }
    this.eyeProjectiles = [];
    this.renderer.dispose();
    // Browsers cap the number of live WebGL contexts – release this one for good.
    try { this.renderer.forceContextLoss(); } catch { /* not supported everywhere */ }
    this.renderer.domElement.remove();
  }
}