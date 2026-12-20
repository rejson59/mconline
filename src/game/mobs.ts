import { clearSegment } from './blast';
import { mobAreaLoaded, mobFits, recoverMob } from './mobMotion';
import type { MobSnapshot } from './sharedMobs';
import { smoothAlpha } from './cameraEffects';
import { isWater } from './blocks';
import { submerged } from './water';
import { findShore, type Shore } from './mobSwimming';
import * as THREE from 'three';
import type { World } from './world';
import { stepBody, type Body } from './physics';
import { IS_SOLID, B, isDoor } from './blocks';
import { PROFESSIONS, createVillagerState, professionFor, type VillagerState } from './trading';
import { kindForColor, mobMaterial, setMobPalette, snapToPalette, type MobTexKind } from './mobTextures';
import { MOB_MODELS, buildMobModel, type BuiltMob } from './mobModels';
import { MOB_SKINS } from './art/vanillaArt.generated';

/** 2.18: 16 kolorów wełny, dokładnie jak paleta barwników w grze. */
export const SHEEP_WOOL_COLORS = [
  0xf9fffe, 0xf9801d, 0xc74eb5, 0x3ab3da, 0xfed83d, 0x80c71f, 0xf38baa, 0x474f52,
  0x9d9d97, 0x169c9c, 0x8932b8, 0x3c44aa, 0x835432, 0x5e7c16, 0xb02e26, 0x1d1d21,
] as const;

/**
 * 2.21.1: każdy z 16 kolorów runa ma własny blok wełny – owca strzyżona
 * i zabita oddaje wełnę dokładnie w swoim kolorze, jak w Minecrafcie.
 * Kolejność jest zgodna z `SHEEP_WOOL_COLORS` (barwniki z gry).
 */
export const SHEEP_WOOL_BLOCKS = [
  B.WOOL_WHITE, B.WOOL_ORANGE, B.WOOL_MAGENTA, B.WOOL_LIGHT_BLUE,
  B.WOOL_YELLOW, B.WOOL_LIME, B.WOOL_PINK, B.WOOL_GRAY,
  B.WOOL_LIGHT_GRAY, B.WOOL_CYAN, B.WOOL_PURPLE, B.WOOL_BLUE,
  B.WOOL_BROWN, B.WOOL_GREEN, B.WOOL_RED, B.WOOL_BLACK,
] as const;

/** Blok wełny odpowiadający kolorowi runa owcy (0xRRGGBB). */
export function woolBlockFor(color: number): number {
  const i = (SHEEP_WOOL_COLORS as readonly number[]).indexOf(color);
  return SHEEP_WOOL_BLOCKS[i < 0 ? 0 : i];
}

export type MobType = 'pig' | 'zombie' | 'sheep' | 'cow' | 'chicken' | 'creeper' | 'spider' | 'skeleton' | 'wolf' | 'villager' | 'golem' | 'enderman' | 'slime' | 'ghast' | 'horse' | 'cat' | 'squid' | 'dolphin' | 'blaze' | 'wither_skeleton' | 'pillager' | 'ravager' | 'wandering_trader' | 'piglin' | 'hoglin' | 'zombified_piglin' | 'glow_squid' | 'axolotl' | 'goat' | 'warden' | 'camel' | 'bogged';

export function isHostileMob(type: MobType): boolean {
  return type === 'zombie' || type === 'creeper' || type === 'spider' || type === 'skeleton' || type === 'bogged' || type === 'enderman' || type === 'slime' || type === 'ghast' || type === 'blaze' || type === 'wither_skeleton' || type === 'pillager' || type === 'ravager' || type === 'piglin' || type === 'hoglin' || type === 'zombified_piglin';
}

/** 4.52: Blaze nie czuje ognia – ani podpalenia, ani płomiennej kuli. 4.52.4: zombifikowany piglin też. */
export const FIRE_IMMUNE: ReadonlySet<MobType> = new Set<MobType>(['blaze', 'zombified_piglin']);

/** Nieumarli – cel Zaklęcia Kara (4.52). */
export function isUndeadMob(type: MobType): boolean {
  return type === 'zombie' || type === 'skeleton' || type === 'bogged' || type === 'wither_skeleton' || type === 'zombified_piglin';
}

/** Stawonogi – cel Klątwy stawonogów (4.52). */
export function isArthropodMob(type: MobType): boolean {
  return type === 'spider';
}

/** Mieszkańcy i golemy nie znikają tak szybko, gdy gracz odejdzie od osady. */
export function isVillageMob(type: MobType): boolean {
  return type === 'villager' || type === 'golem';
}

/**
 * 2.16: części ciała dostają pikselowe tekstury (sierść, runo, pancerz,
 * ubranie). Drobne dodatki – oczy, dziób, nity – zostają płaskie, bo
 * 2-pikselowa tekstura na 2-centymetrowym klocku tylko szumi.
 */
function box(w: number, h: number, d: number, color: number, mats: Map<string, THREE.Material>, kind?: MobTexKind) {
  const textured = Math.max(w, h, d) >= 0.14 && Math.min(w, h, d) >= 0.095;
  // 2.17: wzór dobieramy z oryginalnego koloru części (żeby np. slime dalej
  // miał bąbelki), a sam odcień przesuwamy na paletę tekstury moba z paczki.
  const base = snapToPalette(color);
  const texKind = kind ?? kindForColor(color);
  const key = textured ? `t:${texKind}:${base}` : `c:${base}`;
  let m = mats.get(key);
  if (!m) {
    m = textured ? mobMaterial(texKind, base) : new THREE.MeshLambertMaterial({ color: base });
    mats.set(key, m);
  }
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.userData.mobColor = color; // kolor logiczny części (do rozpoznania w grze)
  mesh.userData.mobTint = base; // odcień z palety paczki (użyty w materiale)
  mesh.userData.mobKind = texKind;
  return mesh;
}

const sharedMats = new Map<string, THREE.Material>();

/**
 * 2.23: warianty biomowe zwierząt gospodarskich z 1.21.5+ (nadal w 26.2).
 * Krowa, świnia i kura mają po trzy tekstury: umiarkowaną, ciepłą i zimną.
 */
export type MobVariant = 'temperate' | 'warm' | 'cold';

const WARM_BIOMES = new Set(['Pustynia', 'Sawanna', 'Dżungla']);
const COLD_BIOMES = new Set(['Tundra', 'Góry']);

/** Wariant, który w Minecrafcie wynika z biomu w chwili narodzin moba. */
export function mobVariantForBiome(type: MobType, biome: string): MobVariant {
  if (type !== 'cow' && type !== 'pig' && type !== 'chicken') return 'temperate';
  if (COLD_BIOMES.has(biome)) return 'cold';
  if (WARM_BIOMES.has(biome)) return 'warm';
  return 'temperate';
}

export class Mob {
  isTnt = false;
  primeFuse = 4;
  netId = '';
  netRegion = '';
  type: MobType;
  /** 2.23: wariant biomowy (tekstura + model, np. `cow_cold`). */
  readonly variant: MobVariant;
  group = new THREE.Group();
  body: Body;
  yaw = Math.random() * Math.PI * 2;
  health: number;
  maxHealth: number;
  hurtTime = 0;
  dead = false;
  deathTime = 0;
  /** 4.52.3: dzień gry, w którym wędrujący kupiec znika (jak w Java). */
  despawnDay = Infinity;
  /** 4.52.4: sekundy spędzone w Overworldie – po300 piglin się zombifikuje (1.16). */
  overworldTime = 0;
  /** 4.52.4: sekundy gniewu stadnego zombifikowanego piglina (1.16). */
  anger = 0;
  /** 4.52.4: czy już obudził sąsiadów w tym gniewie. */
  angerAlerted = false;
  /** 4.52.4: gracz ma złoty pancerz – piglin neutralny i chętny do barteru. */
  goldSafe = false;
  aiTimer = 0;
  walking = false;
  walkPhase = 0;
  attackCooldown = 0;
  soundTimer = 3 + Math.random() * 10;
  /** Creeper fuse. -1 = idle, otherwise seconds left. */
  fuse = -1;
  /** 2.31: przebytа droga od ostatniego kroku (dźwięk stąpania w silniku). */
  stepDist = 0;
  /** 2.31: dźwięk śmierci gra tylko raz. */
  deathCried = false;
  exploded = false;
  looted = false;
  sheared = false;
  /** 2.21.1: licznik do wypasu – owca od czasu do czasu opuszcza głowę. */
  grazeTimer = 6 + Math.random() * 10;
  /** 0 = głowa do góry, 1 = pasie się (opuszczona). */
  grazing = 0;
  /** Wysokość zawiasu głowy w chwili zbudowania modelu (do animacji wypasu). */
  private headBaseY = 0;
  /** Tamed wolves, cats, and horses belong to the player. */
  tamed = false;
  /** True when a tamed horse wears a saddle (steerable with WASD + Space jump charge). */
  saddled = false;
  /** True while the local player is riding this horse (skips wandering AI). */
  ridden = false;
  /** True when born via animal breeding; grows into an adult after `babyTimer` reaches 0. */
  isBaby = false;
  babyTimer = 0;
  /** Remaining seconds in love mode after being fed favorite food. */
  loveTimer = 0;
  /** Cooldown seconds before this animal can breed again. */
  breedCooldown = 0;
  private saddleMesh: THREE.Object3D | null = null;
  bowDraw = 0;
  private bowRecoil = 0;
  private bowPitch = 0;
  private bowRig: THREE.Group | null = null;
  private bowString: THREE.Mesh[] = [];
  private nockedArrow: THREE.Mesh | null = null;
  /** Grabież (Looting): extra drops rolled when this mob's loot is collected. */
  bonusLoot = 0;
  /** 4.52.11: kto zadał ostatni cios ('player' = gracz) – warunki łupów
   *  w tabelach 26.4 (np. pool killed_by_player Bagniaka). */
  lastAttacker: Mob | 'player' | null = null;
  /** 4.52: ile sekund mob jeszcze płonie (Ogień, Płomień, płomienna kula). */
  fireTime = 0;
  private fireTickAcc = 0;
  /** True while a spider crawls up a wall (drives the leg animation). */
  climbing = false;
  /** 1.6: zawód mieszkańca (indeks w PROFESSIONS) i jego stan handlu. */
  profession = 0;
  trade: VillagerState | null = null;
  /** 1.6: dom mieszkańca / posterunek golema – wracają w jego okolice. */
  home = new THREE.Vector3();
  /** 1.6: golem pamięta, że gracz skrzywdził mieszkańca (sekundy gniewu). */
  provoked = 0;
  /** 1.6: mieszkaniec ucieka przez kilka sekund po otrzymaniu ciosu. */
  panic = 0;
  private woolMesh: THREE.Mesh | null = null;
  /** 2.18: części wełny owcy (chowamy je po strzyżeniu). */
  private woolParts: THREE.Object3D[] = [];
  /** 2.18: czerwona obroża oswojonego wilka. */
  private collar: THREE.Object3D | null = null;
  /** 2.18: czy model ma osobną głowę (można nią obracać w stronę gracza). */
  private headCanTurn = false;
  /**
   * 2.25: obrót każdej części w chwili zbudowania modelu. Animacja dokłada
   * się do tej pozy zamiast ją nadpisywać – wcześniej zombie „odwracał ręce
   * do tyłu”, bo wpis `-PI/2` z animacji kasował waniliową pozę `+PI/2`
   * zapisaną w modelu (ręce wyciągnięte do przodu).
   */
  private baseRot = new Map<THREE.Object3D, THREE.Euler>();
  /** 2.25: wygładzony obrót głowy względem tułowia (bez bazy z modelu). */
  private headYaw = 0;
  /** 2.30: wygładzone pochylenie głowy (góra/dół) – wcześniej zawsze 0. */
  private headPitch = 0;
  /** 2.30: cel spojrzenia „bezczynnego” moba (rozglądanie się). */
  private lookYaw = 0;
  private lookPitch = 0;
  private lookTimer = 1 + Math.random() * 3;
  /**
   * 2.26: czas odrzutu po trafieniu. Przez ten czas mob nie steruje ruchem –
   * leci tam, gdzie go odepchnięto. Wcześniej `moveAndAnimate` natychmiast
   * wracało do pościgu (16% prędkości na klatkę), więc cios ledwo go ruszał.
   */
  kbTime = 0;
  /** 2.26: opór na odrzut – waniliowy golem w ogóle go nie odczuwa. */
  readonly kbResistance: number;
  /** 2.26: golem pamięta moba, który go uderzył, i oddaje mu. */
  retaliate: Mob | null = null;
  /**
   * 2.30: omijanie przeszkody w pościgu.
   *
   * Pościg co klatkę ustawia `yaw` prosto na cel, więc obrót o 90°, który
   * `moveAndAnimate` wykonuje po zderzeniu ze ścianą, był natychmiast
   * kasowany – golem wbijał się w drzewo albo płot i nigdy nie dochodził do
   * gracza („golem nie atakuje spowrotem”). Teraz po zderzeniu przez pół
   * sekundy idzie lekko w bok, a potem znowu prosto na cel.
   */
  private detour = 0;
  private detourSign = 1;
  private detourCd = 0;
  /**
   * 2.27: stabilność chodu mieszkańców.
   *
   * `jumpCooldown` blokuje dokładanie kolejnego skoku w każdej klatce (mob
   * pod ścianą podskakiwał kilka razy na sekundę), a `turnCooldown` pozwala
   * zawrócić tylko raz na chwilę – wcześniej `yaw += π/2` oraz losowy obrót
   * przy wodzie wykonywały się co klatkę i model dosłownie się trząsł.
   */
  jumpCooldown = 0;
  turnCooldown = 0;
  /** 4.52.2: chorągiewka kapitana patrolu/oblężenia – drop przy śmierci. */
  captain = false;
  private shoreTimer = 0;
  private shore: Shore | null = null;
  /** 2.27: kierunek ucieczki mieszkańca (stały, wygładzany sinusem). */
  private fleeYaw = 0;
  private wiggle = 0;
  /** 2.18: kolor runa owcy – z pozycji, więc każda owca ma swój (jak w grze). */
  readonly woolColor: number;
  legs: THREE.Object3D[] = [];
  arms: THREE.Object3D[] = [];
  head!: THREE.Object3D;
  meshes: THREE.Mesh[] = [];

  constructor(type: MobType, x: number, y: number, z: number, profession = 0, variant: MobVariant = 'temperate', woolColor?: number) {
    this.type = type;
    this.variant = variant;
    // Waniliowe `knockbackResistance`: golem 1.0 (nie da się go odepchnąć),
    // slime 0.0 – resztę mobów odrzuca pełna siła.
    this.kbResistance = type === 'golem' ? 1 : 0;
    this.home.set(x, y, z);
    // 2.21.1: dokładny rozkład z `SheepEntity`: 83,6% białych, 5% czarnych,
    // 5% szarych, 5% jasnoszarych, 3% brązowych i 2% różowych.
    const wc = Math.abs(Math.round(x * 7 + z * 13)) % 100;
    this.woolColor = woolColor ?? (wc < 5 ? 0x1d1d21
      : wc < 10 ? 0x474f52
        : wc < 15 ? 0x9d9d97
          : wc < 18 ? 0x835432
            : wc < 20 ? 0xf38baa
              : 0xf9fffe);
    // 2.21.1: pudełka kolizji dokładnie z waniliowych `EntityDimensions`
    // (`PigEntity`, `CowEntity`, `SheepEntity`, `ChickenEntity`, `WolfEntity`,
    // `VillagerEntity`, `ZombieEntity`, `SkeletonEntity`, `CreeperEntity`,
    // `SpiderEntity`, `EndermanEntity`, `IronGolemEntity`, `GhastEntity`).
    // Wcześniej szkielet miał 0,9 × 0,9 bloku (nie dało się w niego trafić
    // w głowę), krowa była szersza niż w grze, a golem o pół bloku za niski.
    const dims: Record<string, [number, number]> = {
      pig: [0.9, 0.9], cow: [0.9, 1.4], sheep: [0.9, 1.3], chicken: [0.4, 0.7],
      wolf: [0.6, 0.85], villager: [0.6, 1.95], zombie: [0.6, 1.95],
      skeleton: [0.6, 1.99], bogged: [0.6, 1.99], creeper: [0.6, 1.7], spider: [1.4, 0.9],
      pillager: [0.6, 1.95], ravager: [1.9, 1.9], wandering_trader: [0.6, 1.95],
      enderman: [0.6, 2.9], golem: [1.4, 2.7], slime: [0.9, 0.9], ghast: [4.0, 4.0],
      horse: [1.35, 1.6], cat: [0.6, 0.7], squid: [0.8, 0.8], dolphin: [0.9, 0.6],
      glow_squid: [0.8, 0.8], axolotl: [0.7, 0.5], goat: [0.9, 1.3], warden: [1.1, 2.7], camel: [0.9, 1.8],
      blaze: [0.6, 1.8], wither_skeleton: [0.7, 2.4],
      piglin: [0.6, 1.95], zombified_piglin: [0.6, 1.95], hoglin: [1.4, 1.4],
    };
    const [w, h] = dims[type] ?? [0.9, 0.9];
    this.body = { pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), w, h, onGround: false, hitWall: false };
    this.maxHealth = this.health =
      type === 'zombie' ? 20
        : type === 'creeper' ? 20
          : type === 'cow' ? 10
            : type === 'chicken' ? 4
              : type === 'sheep' ? 8
                : type === 'skeleton' ? 20
                  : type === 'bogged' ? 16
                    : type === 'spider' ? 16
                    : type === 'golem' ? 100
                      : type === 'villager' ? 20
                        : type === 'wolf' ? 8
                          : type === 'enderman' ? 40
                            : type === 'slime' ? 12
                              : type === 'ghast' ? 10
                                : type === 'horse' ? 26
                                  : type === 'camel' ? 52
                                    : type === 'cat' ? 10
                                    : type === 'blaze' || type === 'wither_skeleton' ? 20
                                      : type === 'pillager' ? 24
                                        : type === 'ravager' ? 100
                                          : type === 'wandering_trader' ? 20
                                            : type === 'piglin' ? 20
                                              : type === 'zombified_piglin' ? 20
                                                : type === 'hoglin' ? 40 : type === 'squid' || type === 'glow_squid' ? 10 : type === 'axolotl' ? 14 : type === 'goat' ? 10 : type === 'warden' ? 500 : 10;
    // 4.52.3: wędrujący kupiec dziedziczy handel mieszkańca (zawód = jego własny).
    const isTrader = type === 'wandering_trader';
    this.profession = type === 'villager' || isTrader ? professionFor(profession) : 0;
    if (type === 'villager' || isTrader) this.trade = createVillagerState(this.profession, 0);
    this.build();
    if (type === 'skeleton' || type === 'bogged') this.installBow();
    if (type === 'pillager') this.installCrossbow();
  }

  /** Marks a wild wolf, horse, camel, or cat as tamed. */
  tame(): boolean {
    if ((this.type !== 'wolf' && this.type !== 'horse' && this.type !== 'camel' && this.type !== 'cat') || this.tamed || this.dead) return false;
    this.tamed = true;
    this.health = this.maxHealth;
    if (this.type === 'horse' || this.type === 'camel' || this.type === 'cat') return true;
    // 2.18: wilk ma prawdziwą teksturę, więc oswojenie zaznacza czerwona
    // obroża – tak jak w Minecrafcie (wcześniej przemalowywaliśmy sierść).
    if (this.hasVanillaModel()) {
      this.addCollar();
      return true;
    }
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const base = mesh.userData.mobColor as number | undefined;
      // 2.16: materiał ma teksturę i białą bazę, więc kolor czytamy z
      // `userData`, a nie z `material.color`.
      if (base !== 0x7a8089 && base !== 0x5d626b) return;
      const next = base === 0x7a8089 ? 0xa05a48 : 0x7a4238; // coat turns rust-red
      const old = mesh.material as THREE.MeshLambertMaterial;
      const mat = mobMaterial('wolf-fur', next).clone();
      mat.emissive.copy(old.emissive);
      mesh.material = mat;
      mesh.userData.mobColor = next;
      mesh.userData.mobTint = next;
    });
    return true;
  }

  /** Held equipment is shared by the textured and fallback skeleton models. */
  private installBow() {
    if (!this.arms[0]) return;
    const rig = this.bowRig = new THREE.Group(); rig.name = 'skeleton-bow';
    rig.position.set(0, -0.55, 0);
    this.arms[0].add(rig);
    const mesh = (w: number, h: number, d: number, color: number) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
    for (const sign of [-1, 1]) {
      const limb = mesh(0.05, 0.34, 0.05, 0x7a5230);
      limb.position.set(0.07, sign * 0.15, 0); limb.rotation.z = sign * 0.35; rig.add(limb);
      const string = mesh(0.012, 0.3, 0.012, 0xdedad2);
      string.position.y = sign * 0.15; rig.add(string); this.bowString.push(string);
    }
    const arrow = this.nockedArrow = mesh(0.025, 0.025, 0.65, 0xc6ac75);
    arrow.name = 'nocked-arrow'; arrow.visible = false; rig.add(arrow);
  }

  /** 4.52.2: chorągiewka kapitana na plecach (dokładana po spawnie, gdy `captain = true`). */
  installCaptainBanner() {
    if (this.captain || this.type !== 'pillager' || this.dead) return;
    this.captain = true;
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), new THREE.MeshLambertMaterial({ color: 0x4c3620 }));
    pole.position.set(0, 1.5, -0.24);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.05), mat);
    cloth.position.set(0.2, 1.7, -0.24);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.06), new THREE.MeshLambertMaterial({ color: 0x534a42 }));
    mark.position.set(0.2, 1.7, -0.24);
    this.group.add(pole, cloth, mark);
    this.meshes.push(pole, cloth, mark);
  }

  /** 4.52.2: kusza najeźdźcy – sztywny korpus z ramionami, bez napiętej cięciwy. */
  private installCrossbow() {
    if (!this.arms[0]) return;
    const rig = this.bowRig = new THREE.Group(); rig.name = 'pillager-crossbow';
    rig.position.set(0, -0.55, 0);
    this.arms[0].add(rig);
    const mesh = (w: number, h: number, d: number, color: number) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
    const stock = mesh(0.06, 0.07, 0.5, 0x6b4a2f);
    stock.position.z = 0.1; rig.add(stock);
    for (const sign of [-1, 1]) {
      const limb = mesh(0.05, 0.3, 0.05, 0x4c3620);
      limb.position.set(0, sign * 0.14, 0.3); limb.rotation.x = sign * 0.5; rig.add(limb);
    }
    const arrow = this.nockedArrow = mesh(0.025, 0.025, 0.5, 0xc6ac75);
    arrow.name = 'nocked-arrow'; arrow.visible = false; arrow.position.z = 0.12; rig.add(arrow);
  }

  /** Czy mob dostał model 1:1 z paczki (a nie stary, kolorowy). */
  hasVanillaModel(): boolean {
    return this.meshes.some((m) => m.userData.mobKind === this.type && m.material instanceof THREE.MeshLambertMaterial && !!m.material.map);
  }

  /** Czerwona obroża oswojonego wilka (cieńsze pudełko wokół szyi). */
  /** Equips a leather saddle onto a tamed horse or camel. */
  equipSaddle(): boolean {
    if ((this.type !== 'horse' && this.type !== 'camel') || this.saddled || this.dead) return false;
    this.tamed = true;
    this.saddled = true;
    if (this.saddleMesh) this.saddleMesh.visible = true;
    return true;
  }

  private addCollar() {
    if (this.collar) return;
    const geom = new THREE.BoxGeometry(0.42, 0.09, 0.42);
    const mat = new THREE.MeshLambertMaterial({ color: 0xc02020 });
    const collar = new THREE.Mesh(geom, mat);
    // Model wilka ma pivot głowy w (-1, 13.5, -7), więc obroża leży tuż pod
    // nią – na dolnej krawędzi pudełka głowy.
    collar.position.set(0.06, -0.19, 0.06);
    this.head.add(collar);
    this.collar = collar;
    this.meshes.push(collar);
  }

  private addLeg(x: number, y: number, z: number, w: number, h: number, d: number, color: number, arr: THREE.Object3D[], kind?: MobTexKind) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const m = box(w, h, d, color, sharedMats, kind);
    m.position.y = -h / 2;
    pivot.add(m);
    this.meshes.push(m);
    this.group.add(pivot);
    arr.push(pivot);
    return pivot;
  }

  private build() {
    // 2.17: paleta kolorów z prawdziwej tekstury tego moba w paczce.
    setMobPalette(this.type);
    // 2.18: najpierw próbujemy prawdziwego modelu z paczki. Gdyby tekstury
    // brakowało, zostaje stary, kolorowy model – gra nigdy nie zostaje bez moba.
    // 2.23: wariant biomowy ma własny model (krowa zimowa/ciepła) albo tylko
    // teksturę (świnia i kura ciepła) – wtedy zostaje model podstawowy.
    const variantKey = `${this.type}_${this.variant}`;
    const model = MOB_MODELS[variantKey] ?? MOB_MODELS[this.type];
    if (model) {
      const skin = this.type === 'villager'
        ? `villager${this.profession % 5}`
        : MOB_SKINS[variantKey] ? variantKey : model.skin;
      const built = buildMobModel(model, skin);
      if (built) {
        this.mountBuiltModel(built);
        return;
      }
    }
    this.buildLegacy();
  }

  /**
   * 2.18: podłącza model 1:1 (prawdziwe pudełka i UV z Minecrafta) i zachowuje
   * te same „uchwyty” animacji, których używa reszta klasy: `legs`, `arms`,
   * `head` oraz lista siatek do podświetlenia po trafieniu.
   */
  private mountBuiltModel(built: BuiltMob) {
    const g = this.group;
    g.add(built.root);
    this.meshes = built.meshes;
    const P = built.parts;
    const legs = this.type === 'spider'
      ? ['rightHindLeg', 'rightMiddleHindLeg', 'rightMiddleFrontLeg', 'rightFrontLeg',
         'leftHindLeg', 'leftMiddleHindLeg', 'leftMiddleFrontLeg', 'leftFrontLeg']
      : ['rightHindLeg', 'leftHindLeg', 'rightFrontLeg', 'leftFrontLeg'];
    let picked = legs.map((n) => P[n]).filter(Boolean);
    if (picked.length === 0) picked = ['rightLeg', 'leftLeg'].map((n) => P[n]).filter(Boolean);
    this.legs = picked;
    const arms = this.type === 'chicken' ? ['rightWing', 'leftWing'] : ['rightArm', 'leftArm'];
    this.arms = arms.map((n) => P[n]).filter(Boolean);
    if (P.head) {
      this.head = P.head;
      this.headBaseY = P.head.position.y;
      this.headCanTurn = this.type !== 'ghast';
    }
    for (const mesh of built.meshes) {
      mesh.userData.mobTint = 0xffffff;
      mesh.userData.mobKind = this.type;
    }
    // 2.25: zapamiętujemy pozę modelu (zombie: ręce do przodu, mieszkaniec:
    // złożone ręce, pająk: rozstaw nóg), żeby animacja ją szanowała.
    this.baseRot.clear();
    for (const grp of Object.values(P)) this.baseRot.set(grp, grp.rotation.clone());
    // Owca: wełna to osobny, „spuchnięty” model – po strzyżeniu po prostu go chowamy.
    if (this.type === 'sheep') {
      const wool = buildMobModel(MOB_MODELS.sheep_wool, 'sheep_wool');
      if (wool) {
        // 2.31: `buildMobModel` obraca już korzeń o π (wanilia patrzy w −Z,
        // nasze moby w +Z). Wełna jest doklejana POD ten korzeń, więc jej
        // własny obrót trzeba skasować – inaczej obracała się dwa razy
        // (2π) i stała tyłem: czarna „puchata” bryła zasłaniała pysk,
        // a wełniane nogi wychodziły z tyłu głowy.
        wool.root.rotation.y = 0;
        built.root.add(wool.root);
        this.woolParts = [wool.root];
        this.meshes.push(...wool.meshes);
        for (const mesh of wool.meshes) {
          mesh.userData.mobKind = 'sheep_wool';
          mesh.userData.mobTint = this.woolColor;
          const mat = mesh.material as THREE.MeshLambertMaterial;
          if (mat.map) mat.color.setHex(this.woolColor);
        }
        if (this.sheared && wool.root) wool.root.visible = false;
      }
    }
  }

  private buildLegacy() {
    const g = this.group;
    if (this.type === 'pig' || this.type === 'sheep' || this.type === 'cow') {
      const isSheep = this.type === 'sheep';
      const isCow = this.type === 'cow';
      const bodyColor = isCow ? 0x6b4423 : isSheep ? 0xeeeeee : 0xf0a0a0;
      const skin = isCow ? 0x8a5a32 : isSheep ? 0xd8c8b0 : 0xf0a0a0;
      const legH = isCow ? 0.62 : isSheep ? 0.5 : 0.35;
      const body = box(isCow ? 0.9 : isSheep ? 0.75 : 0.62, isCow ? 0.75 : isSheep ? 0.62 : 0.55, isCow ? 1.35 : 1.0, bodyColor, sharedMats);
      body.position.set(0, legH + (isCow ? 0.36 : 0.28), 0);
      g.add(body);
      this.meshes.push(body);
      if (isSheep) this.woolMesh = body;
      if (isCow) {
        const spot = box(0.28, 0.22, 0.32, 0xf2f2f2, sharedMats);
        spot.position.set(0.22, legH + 0.55, -0.15);
        g.add(spot);
        this.meshes.push(spot);
      }
      const head = new THREE.Group();
      head.position.set(0, legH + (isCow ? 0.7 : 0.45), isCow ? 0.72 : 0.55);
      const hm = box(isCow ? 0.55 : 0.5, isCow ? 0.55 : 0.5, isCow ? 0.5 : 0.45, skin, sharedMats);
      head.add(hm);
      this.meshes.push(hm);
      if (!isSheep) {
        const snout = box(isCow ? 0.32 : 0.28, isCow ? 0.2 : 0.18, 0.1, isCow ? 0xd9a0a0 : 0xe07f86, sharedMats);
        snout.position.set(0, isCow ? -0.12 : -0.08, 0.28);
        head.add(snout);
        this.meshes.push(snout);
      }
      if (isCow) {
        const hornL = box(0.08, 0.16, 0.08, 0xeee8dc, sharedMats);
        hornL.position.set(-0.18, 0.32, 0.05);
        const hornR = hornL.clone();
        hornR.position.x = 0.18;
        head.add(hornL, hornR);
        this.meshes.push(hornL, hornR);
      }
      const eyeL = box(0.08, 0.08, 0.02, 0x111111, sharedMats);
      eyeL.position.set(-0.14, 0.08, 0.23);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.14;
      head.add(eyeL, eyeR);
      g.add(head);
      this.head = head;
      const lc = isCow ? 0x6b4423 : isSheep ? 0xd8c8b0 : 0xf0a0a0;
      const lw = isCow ? 0.26 : 0.22;
      const fz = isCow ? 0.46 : 0.32;
      const bz = isCow ? -0.46 : -0.32;
      const lx = isCow ? 0.24 : 0.18;
      this.addLeg(-lx, legH, fz, lw, legH, lw, lc, this.legs);
      this.addLeg(lx, legH, fz, lw, legH, lw, lc, this.legs);
      this.addLeg(-lx, legH, bz, lw, legH, lw, lc, this.legs);
      this.addLeg(lx, legH, bz, lw, legH, lw, lc, this.legs);
    } else if (this.type === 'chicken') {
      const body = box(0.36, 0.32, 0.48, 0xf4f4f4, sharedMats);
      body.position.set(0, 0.42, 0);
      g.add(body);
      this.meshes.push(body);
      const head = new THREE.Group();
      head.position.set(0, 0.62, 0.28);
      const hm = box(0.22, 0.22, 0.22, 0xf4f4f4, sharedMats);
      head.add(hm);
      this.meshes.push(hm);
      const beak = box(0.1, 0.08, 0.1, 0xf0b429, sharedMats);
      beak.position.set(0, -0.02, 0.14);
      const comb = box(0.06, 0.1, 0.08, 0xd02020, sharedMats);
      comb.position.set(0, 0.14, 0);
      const eyeL = box(0.05, 0.05, 0.02, 0x111111, sharedMats);
      eyeL.position.set(-0.07, 0.02, 0.11);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.07;
      head.add(beak, comb, eyeL, eyeR);
      this.meshes.push(beak, comb, eyeL, eyeR);
      g.add(head);
      this.head = head;
      this.addLeg(-0.08, 0.28, 0.02, 0.06, 0.28, 0.06, 0xf0b429, this.legs);
      this.addLeg(0.08, 0.28, 0.02, 0.06, 0.28, 0.06, 0xf0b429, this.legs);
      const wingL = this.addLeg(-0.2, 0.48, 0, 0.06, 0.22, 0.28, 0xe8e8e8, this.arms);
      const wingR = this.addLeg(0.2, 0.48, 0, 0.06, 0.22, 0.28, 0xe8e8e8, this.arms);
      wingL.rotation.z = 0.35;
      wingR.rotation.z = -0.35;
    } else if (this.type === 'creeper') {
      this.addLeg(-0.16, 0.4, 0.12, 0.18, 0.4, 0.18, 0x1d6b1d, this.legs);
      this.addLeg(0.16, 0.4, 0.12, 0.18, 0.4, 0.18, 0x1d6b1d, this.legs);
      this.addLeg(-0.16, 0.4, -0.12, 0.18, 0.4, 0.18, 0x165816, this.legs);
      this.addLeg(0.16, 0.4, -0.12, 0.18, 0.4, 0.18, 0x165816, this.legs);
      const torso = box(0.5, 0.85, 0.32, 0x3aaa32, sharedMats);
      torso.position.y = 0.85;
      g.add(torso);
      this.meshes.push(torso);
      const head = new THREE.Group();
      head.position.y = 1.5;
      const hm = box(0.5, 0.5, 0.5, 0x46c23c, sharedMats);
      head.add(hm);
      this.meshes.push(hm);
      const eyeL = box(0.1, 0.08, 0.02, 0x111111, sharedMats);
      eyeL.position.set(-0.1, 0.06, 0.26);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.1;
      const mouth = box(0.16, 0.08, 0.02, 0x111111, sharedMats);
      mouth.position.set(0, -0.1, 0.26);
      head.add(eyeL, eyeR, mouth);
      this.meshes.push(eyeL, eyeR, mouth);
      g.add(head);
      this.head = head;
    } else if (this.type === 'zombie') {
      this.addLeg(-0.13, 0.75, 0, 0.25, 0.75, 0.25, 0x3b3f8f, this.legs);
      this.addLeg(0.13, 0.75, 0, 0.25, 0.75, 0.25, 0x3b3f8f, this.legs);
      const torso = box(0.52, 0.72, 0.28, 0x2aa3a3, sharedMats);
      torso.position.y = 1.11;
      g.add(torso);
      this.meshes.push(torso);
      const head = new THREE.Group();
      head.position.y = 1.47 + 0.25;
      const hm = box(0.5, 0.5, 0.5, 0x5d8a44, sharedMats);
      head.add(hm);
      this.meshes.push(hm);
      const eyeL = box(0.1, 0.06, 0.02, 0x111111, sharedMats);
      eyeL.position.set(-0.12, 0.02, 0.26);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.12;
      head.add(eyeL, eyeR);
      g.add(head);
      this.head = head;
      const a1 = this.addLeg(-0.38, 1.42, 0, 0.24, 0.72, 0.24, 0x5d8a44, this.arms);
      const a2 = this.addLeg(0.38, 1.42, 0, 0.24, 0.72, 0.24, 0x5d8a44, this.arms);
      a1.rotation.x = -Math.PI / 2;
      a2.rotation.x = -Math.PI / 2;
    } else if (this.type === 'spider') {
      const shell = 0x2e1f16;
      const dark = 0x3d2a1e;
      const body = box(0.72, 0.42, 0.92, shell, sharedMats);
      body.position.set(0, 0.52, -0.05);
      g.add(body);
      this.meshes.push(body);
      const rear = box(0.5, 0.36, 0.34, dark, sharedMats);
      rear.position.set(0, 0.5, -0.58);
      g.add(rear);
      this.meshes.push(rear);
      const head = new THREE.Group();
      head.position.set(0, 0.52, 0.5);
      const hm = box(0.44, 0.34, 0.34, dark, sharedMats);
      head.add(hm);
      this.meshes.push(hm);
      for (const sx of [-0.12, 0.12]) {
        for (const sy of [0.1, -0.06]) {
          const eye = box(0.07, 0.06, 0.03, 0xd02020, sharedMats);
          eye.position.set(sx, sy, 0.18);
          head.add(eye);
          this.meshes.push(eye);
        }
      }
      g.add(head);
      this.head = head;
      // eight legs, two per corner, splayed outwards
      const legSpots: [number, number, number][] = [
        [-0.34, 0.22, 0.16], [-0.34, 0.22, -0.16], [-0.34, 0.22, -0.44], [-0.34, 0.22, -0.68],
        [0.34, 0.22, 0.16], [0.34, 0.22, -0.16], [0.34, 0.22, -0.44], [0.34, 0.22, -0.68],
      ];
      for (const [lx, ly, lz] of legSpots) {
        const pivot = new THREE.Group();
        pivot.position.set(lx, ly, lz);
        const m = box(0.07, 0.46, 0.07, 0x241a12, sharedMats);
        m.position.set(lx > 0 ? 0.04 : -0.04, -0.23, 0);
        m.rotation.z = lx > 0 ? 0.5 : -0.5;
        pivot.add(m);
        this.meshes.push(m);
        g.add(pivot);
        this.legs.push(pivot);
      }
    } else if (this.type === 'skeleton' || this.type === 'bogged') {
      // 4.52.9: Bagniak (1.21) korzysta z modelu szkieletu – jak w Java –
      // z bagiennym odcieniem kości zamiast przenoszenia tekstury 26.4.
      const bone = this.type === 'bogged' ? 0xd4dcbc : 0xe6e2d4;
      const boneDark = this.type === 'bogged' ? 0xb3bf95 : 0xc9c4b2;
      this.addLeg(-0.12, 0.72, 0, 0.2, 0.72, 0.2, boneDark, this.legs);
      this.addLeg(0.12, 0.72, 0, 0.2, 0.72, 0.2, boneDark, this.legs);
      const torso = box(0.44, 0.7, 0.24, bone, sharedMats);
      torso.position.y = 1.07;
      g.add(torso);
      this.meshes.push(torso);
      // ribs
      for (const ry of [0.86, 0.98, 1.1, 1.22]) {
        const rib = box(0.46, 0.04, 0.26, boneDark, sharedMats);
        rib.position.y = ry;
        g.add(rib);
        this.meshes.push(rib);
      }
      const head = new THREE.Group();
      head.position.y = 1.58;
      const hm = box(0.42, 0.42, 0.42, bone, sharedMats);
      head.add(hm);
      this.meshes.push(hm);
      const jaw = box(0.34, 0.08, 0.36, boneDark, sharedMats);
      jaw.position.y = -0.18;
      head.add(jaw);
      this.meshes.push(jaw);
      for (const sx of [-0.1, 0.1]) {
        const eye = box(0.09, 0.07, 0.03, 0x101010, sharedMats);
        eye.position.set(sx, 0.04, 0.22);
        head.add(eye);
        this.meshes.push(eye);
      }
      g.add(head);
      this.head = head;
      const a1 = this.addLeg(-0.3, 1.36, 0.1, 0.16, 0.68, 0.16, bone, this.arms);
      const a2 = this.addLeg(0.3, 1.36, 0.1, 0.16, 0.68, 0.16, bone, this.arms);
      a1.rotation.x = -1.15;
      a2.rotation.x = -1.15;
    } else if (this.type === 'wolf') {
      const fur = 0x7a8089;
      const furDk = 0x5d626b;
      const light = 0xd8dade;
      const legH = 0.42;
      const body = box(0.55, 0.48, 1.05, fur, sharedMats);
      body.position.set(0, legH + 0.24, 0);
      g.add(body);
      this.meshes.push(body);
      const chest = box(0.5, 0.34, 0.4, light, sharedMats);
      chest.position.set(0, legH + 0.2, 0.42);
      g.add(chest);
      this.meshes.push(chest);
      const tail = box(0.14, 0.14, 0.42, furDk, sharedMats);
      tail.position.set(0, legH + 0.34, -0.62);
      tail.rotation.x = 0.5;
      g.add(tail);
      this.meshes.push(tail);
      const head = new THREE.Group();
      head.position.set(0, legH + 0.52, 0.66);
      const hm = box(0.4, 0.38, 0.4, fur, sharedMats);
      head.add(hm);
      this.meshes.push(hm);
      const muzzle = box(0.2, 0.18, 0.22, light, sharedMats);
      muzzle.position.set(0, -0.06, 0.28);
      head.add(muzzle);
      this.meshes.push(muzzle);
      const nose = box(0.1, 0.1, 0.06, 0x1a1a1a, sharedMats);
      nose.position.set(0, -0.04, 0.4);
      head.add(nose);
      this.meshes.push(nose);
      const earL = box(0.12, 0.16, 0.08, furDk, sharedMats);
      earL.position.set(-0.12, 0.24, -0.05);
      const earR = earL.clone();
      earR.position.x = 0.12;
      head.add(earL, earR);
      this.meshes.push(earL, earR);
      const eyeL = box(0.07, 0.07, 0.02, 0x111111, sharedMats);
      eyeL.position.set(-0.11, 0.06, 0.21);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.11;
      head.add(eyeL, eyeR);
      this.meshes.push(eyeL, eyeR);
      g.add(head);
      this.head = head;
      this.addLeg(-0.16, legH, 0.32, 0.16, legH, 0.16, furDk, this.legs);
      this.addLeg(0.16, legH, 0.32, 0.16, legH, 0.16, furDk, this.legs);
      this.addLeg(-0.16, legH, -0.32, 0.16, legH, 0.16, fur, this.legs);
      this.addLeg(0.16, legH, -0.32, 0.16, legH, 0.16, fur, this.legs);
    } else if (this.type === 'villager' || this.type === 'wandering_trader' || this.type === 'piglin' || this.type === 'zombified_piglin') {
      // Mieszkaniec, kupiec albo piglin (1.16): humanoid z dużym nosem;
      // piglin ma świński ryj i kłapy, zombifikowany – wyblakłą różową skórę.
      const pig = this.type === 'piglin';
      const zomb = this.type === 'zombified_piglin';
      const robe = pig ? 0x9a6a4a : zomb ? 0x8a5a62 : parseInt(PROFESSIONS[this.profession]?.color.slice(1) ?? '4f8a3a', 16);
      const skin = pig ? 0xd8a288 : zomb ? 0xc08894 : 0xa8785a;
      const skinDk = pig ? 0xa8705a : zomb ? 0x8a5f6a : 0x8a5f45;
      const legH = 0.45;
      const body = box(0.62, 0.92, 0.36, robe, sharedMats, 'robe');
      body.position.set(0, legH + 0.46, 0);
      g.add(body);
      this.meshes.push(body);
      const apron = box(0.3, 0.62, 0.04, pig || zomb ? robe : 0xf0e6d2, sharedMats);
      apron.position.set(0, legH + 0.42, 0.19);
      g.add(apron);
      this.meshes.push(apron);
      const head = new THREE.Group();
      head.position.set(0, legH + 1.2, 0);
      const hm = box(0.5, 0.52, 0.5, skin, sharedMats);
      head.add(hm);
      this.meshes.push(hm);
      const nose = box(0.13, 0.2, 0.16, skinDk, sharedMats);
      nose.position.set(0, -0.06, 0.3);
      head.add(nose);
      this.meshes.push(nose);
      if (pig || zomb) {
        // Kłapy piglina (1.16) – duże, płate uszy z boku głowy.
        const earL = box(0.1, 0.2, 0.05, skinDk, sharedMats);
        earL.position.set(-0.3, 0.1, 0);
        const earR = earL.clone();
        earR.position.x = 0.3;
        head.add(earL, earR);
        this.meshes.push(earL, earR);
      }
      const brow = box(0.52, 0.12, 0.52, 0x3a2a1a, sharedMats);
      brow.position.set(0, 0.24, 0);
      head.add(brow);
      this.meshes.push(brow);
      const eyeL = box(0.1, 0.08, 0.02, 0xffffff, sharedMats);
      eyeL.position.set(-0.13, 0.04, 0.26);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.13;
      head.add(eyeL, eyeR);
      this.meshes.push(eyeL, eyeR);
      g.add(head);
      this.head = head;
      // ręce złożone z przodu, jak na bazarze
      const armL = box(0.14, 0.16, 0.44, robe, sharedMats, 'robe');
      armL.position.set(-0.34, legH + 0.86, 0.18);
      const armR = armL.clone();
      armR.position.x = 0.34;
      const handL = box(0.14, 0.14, 0.14, skin, sharedMats);
      handL.position.set(-0.2, legH + 0.86, 0.34);
      const handR = handL.clone();
      handR.position.x = 0.2;
      g.add(armL, armR, handL, handR);
      this.meshes.push(armL, armR, handL, handR);
      this.arms.push(armL, armR);
      this.addLeg(-0.16, legH + 0.05, 0, 0.2, legH + 0.1, 0.22, 0x3d3d46, this.legs);
      this.addLeg(0.16, legH + 0.05, 0, 0.2, legH + 0.1, 0.22, 0x3d3d46, this.legs);
    } else if (this.type === 'golem') {
      // Żelazny golem: masywny tors, długie ręce, mosiężne oczy i pnącza.
      const iron = 0xc9c9cd;
      const ironDk = 0x9d9da3;
      const legH = 0.9;
      const torso = box(0.95, 0.9, 0.62, iron, sharedMats);
      torso.position.set(0, legH + 0.45, 0);
      g.add(torso);
      this.meshes.push(torso);
      const vine = box(0.98, 0.24, 0.66, 0x4a7a3a, sharedMats);
      vine.position.set(0, legH + 0.62, 0);
      g.add(vine);
      this.meshes.push(vine);
      const head = new THREE.Group();
      head.position.set(0, legH + 1.12, 0);
      const hm = box(0.6, 0.55, 0.6, iron, sharedMats);
      head.add(hm);
      this.meshes.push(hm);
      const jaw = box(0.32, 0.16, 0.18, ironDk, sharedMats);
      jaw.position.set(0, -0.18, 0.3);
      head.add(jaw);
      this.meshes.push(jaw);
      const eyeL = box(0.12, 0.08, 0.03, 0x7a3a20, sharedMats);
      eyeL.position.set(-0.15, 0.04, 0.3);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.15;
      head.add(eyeL, eyeR);
      this.meshes.push(eyeL, eyeR);
      g.add(head);
      this.head = head;
      this.addLeg(-0.26, legH, 0, 0.3, legH, 0.34, ironDk, this.legs);
      this.addLeg(0.26, legH, 0, 0.3, legH, 0.34, ironDk, this.legs);
      // opuszczone, długie ramiona
      const armL = new THREE.Group();
      armL.position.set(-0.62, legH + 0.82, 0);
      const am = box(0.28, 1.1, 0.3, iron, sharedMats);
      am.position.y = -0.55;
      armL.add(am);
      this.meshes.push(am);
      const armR = armL.clone();
      armR.position.x = 0.62;
      g.add(armL, armR);
      this.arms.push(armL, armR);
    } else if (this.type === 'enderman') {
      const black = 0x111111;
      const eye = 0xaa00ff;
      this.addLeg(-0.14, 1.4, 0, 0.18, 1.4, 0.18, black, this.legs);
      this.addLeg(0.14, 1.4, 0, 0.18, 1.4, 0.18, black, this.legs);
      const torso = box(0.5, 0.9, 0.28, black, sharedMats);
      torso.position.y = 1.85;
      g.add(torso);
      this.meshes.push(torso);
      const head = new THREE.Group();
      head.position.y = 2.5;
      const hm = box(0.5, 0.5, 0.5, black, sharedMats);
      head.add(hm);
      this.meshes.push(hm);
      const eL = box(0.1, 0.08, 0.02, eye, sharedMats);
      eL.position.set(-0.12, 0.04, 0.26);
      const eR = eL.clone();
      eR.position.x = 0.12;
      head.add(eL, eR);
      this.meshes.push(eL, eR);
      g.add(head);
      this.head = head;
      const a1 = this.addLeg(-0.38, 2.2, 0, 0.14, 1.1, 0.14, black, this.arms);
      const a2 = this.addLeg(0.38, 2.2, 0, 0.14, 1.1, 0.14, black, this.arms);
      a1.rotation.x = -0.2;
      a2.rotation.x = -0.2;
    } else if (this.type === 'slime') {
      const green = 0x5ad65a;
      const body = box(0.9, 0.9, 0.9, green, sharedMats);
      body.position.y = 0.5;
      // transparent look via opacity handled in material clone later
      g.add(body);
      this.meshes.push(body);
      this.head = body as any;
      // eyes
      const eyeL = box(0.12, 0.12, 0.02, 0x111111, sharedMats);
      eyeL.position.set(-0.18, 0.6, 0.46);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.18;
      g.add(eyeL, eyeR);
      this.meshes.push(eyeL, eyeR);
    } else if (this.type === 'ghast') {
      const white = 0xf0f0f0;
      const body = box(2.0, 2.0, 2.0, white, sharedMats);
      body.position.y = 3;
      g.add(body);
      this.meshes.push(body);
      this.head = body as any;
      // tentacles
      for (let i = 0; i < 6; i++) {
        const tx = (i - 2.5) * 0.35;
        const tent = box(0.2, 0.9, 0.2, white, sharedMats);
        tent.position.set(tx, 1.8, 0);
        g.add(tent);
        this.meshes.push(tent);
        this.legs.push(tent as any);
      }
      const eyeL = box(0.2, 0.2, 0.05, 0x111111, sharedMats);
      eyeL.position.set(-0.4, 3.2, 1.02);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.4;
      g.add(eyeL, eyeR);
      this.meshes.push(eyeL, eyeR);
    } else if (this.type === 'horse') {
      const coats = [0x8b4c24, 0xc99c62, 0xeae5dc, 0x4b2f1c, 0x2a2623];
      const coat = coats[Math.floor(Math.random() * coats.length)];
      const mane = coat === 0xeae5dc ? 0xc8c0b4 : 0x231710;
      const legH = 0.85;
      const torso = box(0.72, 0.68, 1.48, coat, sharedMats);
      torso.position.set(0, legH + 0.34, 0);
      g.add(torso);
      this.meshes.push(torso);
      const saddle = new THREE.Group();
      const seat = box(0.78, 0.12, 0.68, 0x6e3616, sharedMats);
      seat.position.set(0, legH + 0.72, -0.05);
      const strapL = box(0.06, 0.45, 0.16, 0x4c240d, sharedMats);
      strapL.position.set(-0.38, legH + 0.48, -0.05);
      const strapR = strapL.clone();
      strapR.position.x = 0.38;
      saddle.add(seat, strapL, strapR);
      saddle.visible = this.saddled;
      g.add(saddle);
      this.saddleMesh = saddle;
      const head = new THREE.Group();
      head.position.set(0, legH + 0.64, 0.72);
      const neck = box(0.32, 0.68, 0.36, coat, sharedMats);
      neck.position.set(0, 0.24, 0.06);
      neck.rotation.x = 0.35;
      const maneBar = box(0.12, 0.66, 0.12, mane, sharedMats);
      maneBar.position.set(0, 0.28, -0.1);
      maneBar.rotation.x = 0.35;
      const skull = box(0.36, 0.32, 0.56, coat, sharedMats);
      skull.position.set(0, 0.58, 0.28);
      skull.rotation.x = 0.25;
      const muzzle = box(0.28, 0.24, 0.32, coat, sharedMats);
      muzzle.position.set(0, 0.48, 0.6);
      muzzle.rotation.x = 0.25;
      const earL = box(0.08, 0.22, 0.08, coat, sharedMats);
      earL.position.set(-0.12, 0.82, 0.14);
      const earR = earL.clone();
      earR.position.x = 0.12;
      const eyeL = box(0.06, 0.06, 0.02, 0x111111, sharedMats);
      eyeL.position.set(-0.19, 0.62, 0.38);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.19;
      head.add(neck, maneBar, skull, muzzle, earL, earR, eyeL, eyeR);
      g.add(head);
      this.head = head;
      this.meshes.push(neck, maneBar, skull, muzzle, earL, earR);
      const tail = box(0.16, 0.7, 0.16, mane, sharedMats);
      tail.position.set(0, legH + 0.32, -0.82);
      tail.rotation.x = -0.35;
      g.add(tail);
      this.meshes.push(tail);
      this.addLeg(-0.24, legH, 0.54, 0.2, legH, 0.2, coat, this.legs);
      this.addLeg(0.24, legH, 0.54, 0.2, legH, 0.2, coat, this.legs);
      this.addLeg(-0.24, legH, -0.54, 0.2, legH, 0.2, coat, this.legs);
      this.addLeg(0.24, legH, -0.54, 0.2, legH, 0.2, coat, this.legs);
    } else if (this.type === 'camel') {
      // 4.52.7: wielbłąd (1.20) – piaskowy grzbiet z garbem i długa szyja.
      const coats = [0xd9b16b, 0xc9a05c, 0xe6c684];
      const coat = coats[Math.floor(Math.random() * coats.length)];
      const legH = 0.78;
      const torso = box(0.58, 0.52, 1.06, coat, sharedMats);
      torso.position.set(0, legH + 0.26, 0);
      g.add(torso);
      this.meshes.push(torso);
      const hump = box(0.34, 0.28, 0.46, coat, sharedMats);
      hump.position.set(0, legH + 0.62, -0.06);
      g.add(hump);
      this.meshes.push(hump);
      const neck = box(0.22, 0.62, 0.24, coat, sharedMats);
      neck.position.set(0, legH + 0.66, 0.5);
      neck.rotation.x = -0.35;
      g.add(neck);
      this.meshes.push(neck);
      const head = box(0.26, 0.24, 0.34, coat, sharedMats);
      head.position.set(0, legH + 1.0, 0.66);
      g.add(head);
      this.meshes.push(head);
      this.head = head as any;
      const muzzle = box(0.18, 0.12, 0.1, 0xb98d50, sharedMats);
      muzzle.position.set(0, legH + 0.95, 0.84);
      g.add(muzzle);
      this.meshes.push(muzzle);
      for (const sx of [-0.07, 0.07]) {
        const ear = box(0.06, 0.1, 0.06, 0xb98d50, sharedMats);
        ear.position.set(sx, legH + 1.16, 0.62);
        g.add(ear);
        this.meshes.push(ear);
      }
      const tail = box(0.08, 0.22, 0.08, 0xb98d50, sharedMats);
      tail.position.set(0, legH + 0.4, -0.56);
      g.add(tail);
      this.meshes.push(tail);
      for (const [sx, sz] of [[-0.2, 0.4], [0.2, 0.4], [-0.2, -0.4], [0.2, -0.4]] as const) {
        this.addLeg(sx, legH, sz, 0.17, legH, 0.17, coat, this.legs);
      }
    } else if (this.type === 'cat') {
      const furs = [0xd8883c, 0x26262a, 0xdad5cd, 0x8b6e52];
      const fur = furs[Math.floor(Math.random() * furs.length)];
      const eyeCol = fur === 0x26262a ? 0x6ce858 : 0x48c878;
      const legH = 0.28;
      const torso = box(0.26, 0.28, 0.68, fur, sharedMats);
      torso.position.set(0, legH + 0.14, 0);
      g.add(torso);
      this.meshes.push(torso);
      const tail = box(0.08, 0.08, 0.48, fur, sharedMats);
      tail.position.set(0, legH + 0.26, -0.52);
      tail.rotation.x = 0.65;
      g.add(tail);
      this.meshes.push(tail);
      const head = new THREE.Group();
      head.position.set(0, legH + 0.28, 0.42);
      const hm = box(0.28, 0.24, 0.28, fur, sharedMats);
      const nose = box(0.14, 0.1, 0.08, 0xf2b5b5, sharedMats);
      nose.position.set(0, -0.04, 0.16);
      const earL = box(0.08, 0.12, 0.06, fur, sharedMats);
      earL.position.set(-0.09, 0.16, 0);
      const earR = earL.clone();
      earR.position.x = 0.09;
      const eyeL = box(0.06, 0.05, 0.02, eyeCol, sharedMats);
      eyeL.position.set(-0.08, 0.02, 0.15);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.08;
      head.add(hm, nose, earL, earR, eyeL, eyeR);
      g.add(head);
      this.head = head;
      this.meshes.push(hm, nose, earL, earR);
      this.addLeg(-0.09, legH, 0.24, 0.09, legH, 0.09, fur, this.legs);
      this.addLeg(0.09, legH, 0.24, 0.09, legH, 0.09, fur, this.legs);
      this.addLeg(-0.09, legH, -0.24, 0.09, legH, 0.09, fur, this.legs);
      this.addLeg(0.09, legH, -0.24, 0.09, legH, 0.09, fur, this.legs);
    } else if (this.type === 'squid' || this.type === 'glow_squid') {
      // 4.52.5: świecąca kałamarnica (1.17) – cyjanowy korpus zamiast granatu.
      const blue = this.type === 'glow_squid' ? 0x1a8fb0 : 0x1e3c6e;
      const body = box(0.56, 0.72, 0.56, blue, sharedMats);
      body.position.set(0, 0.75, 0);
      g.add(body);
      this.meshes.push(body);
      this.head = body as any;
      const eyeL = box(0.12, 0.12, 0.03, 0xf2f2f2, sharedMats);
      eyeL.position.set(-0.16, 0.62, 0.29);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.16;
      g.add(eyeL, eyeR);
      this.meshes.push(eyeL, eyeR);
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        this.addLeg(Math.cos(ang) * 0.2, 0.42, Math.sin(ang) * 0.2, 0.1, 0.46, 0.1, 0x162c54, this.legs);
      }
    } else if (this.type === 'dolphin') {
      // 4.52.1: szaroniebieski delfin z pyskiem, płetwą grzbietową i ogonem.
      const skin = 0x5f86ad;
      const body = box(0.6, 0.5, 1.3, skin, sharedMats);
      body.position.set(0, 0.62, 0);
      g.add(body);
      this.meshes.push(body);
      this.head = body as any;
      const snout = box(0.3, 0.22, 0.34, skin, sharedMats);
      snout.position.set(0, 0.56, 0.72);
      const bellyBox = box(0.5, 0.2, 1.0, 0xd7e3ee, sharedMats);
      bellyBox.position.set(0, 0.4, 0.05);
      const fin = box(0.08, 0.3, 0.36, skin, sharedMats);
      fin.position.set(0, 0.98, -0.15);
      fin.rotation.x = -0.3;
      const tail = box(0.5, 0.1, 0.3, skin, sharedMats);
      tail.position.set(0, 0.6, -0.78);
      g.add(snout, bellyBox, fin, tail);
      this.meshes.push(snout, bellyBox, fin, tail);
      const eyeL = box(0.07, 0.07, 0.03, 0x101418, sharedMats);
      eyeL.position.set(-0.16, 0.68, 0.66);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.16;
      g.add(eyeL, eyeR);
      this.meshes.push(eyeL, eyeR);
      // Płetwy boczne w `legs` – animowane w pętli AI.
      this.addLeg(-0.3, 0.5, 0.15, 0.06, 0.1, 0.26, skin, this.legs);
      this.addLeg(0.3, 0.5, 0.15, 0.06, 0.1, 0.26, skin, this.legs);
    } else if (this.type === 'goat') {
      // 4.52.5: koza (1.17) – biały korpus, szare rogi, długie nogi.
      for (const [sx, sz] of [[-0.22, 0.3], [0.22, 0.3], [-0.22, -0.3], [0.22, -0.3]] as const) {
        this.addLeg(sx, 0.62, sz, 0.16, 0.62, 0.16, 0xcfcfca, this.legs);
      }
      const body = box(0.72, 0.55, 1.0, 0xdcdcd6, sharedMats);
      body.position.set(0, 0.9, 0);
      g.add(body);
      this.meshes.push(body);
      const head = box(0.42, 0.4, 0.46, 0xdcdcd6, sharedMats);
      head.position.set(0, 1.12, 0.6);
      g.add(head);
      this.meshes.push(head);
      this.head = head as any;
      for (const side of [-1, 1] as const) {
        const horn = box(0.08, 0.24, 0.08, 0x8a7f6a, sharedMats);
        horn.position.set(side * 0.14, 1.38, 0.54);
        g.add(horn);
        this.meshes.push(horn);
        const eye = box(0.07, 0.07, 0.03, 0x1d1d21, sharedMats);
        eye.position.set(side * 0.14, 1.18, 0.83);
        g.add(eye);
        this.meshes.push(eye);
      }
    } else if (this.type === 'axolotl') {
      // 4.52.5: ambystoma (1.17) – różowy korpus, skrzela i płetwa ogonowa.
      for (const [sx, sz] of [[-0.18, 0.24], [0.18, 0.24], [-0.18, -0.2], [0.18, -0.2]] as const) {
        this.addLeg(sx, 0.18, sz, 0.1, 0.18, 0.1, 0xf3a6c2, this.legs);
      }
      const body = box(0.5, 0.3, 0.86, 0xf3a6c2, sharedMats);
      body.position.set(0, 0.34, 0);
      g.add(body);
      this.meshes.push(body);
      const head = box(0.46, 0.32, 0.34, 0xf3a6c2, sharedMats);
      head.position.set(0, 0.36, 0.56);
      g.add(head);
      this.meshes.push(head);
      this.head = head as any;
      for (const side of [-1, 1] as const) {
        const frill = box(0.1, 0.18, 0.3, 0xe78bb0, sharedMats);
        frill.position.set(side * 0.28, 0.4, 0.4);
        g.add(frill);
        this.meshes.push(frill);
        const eye = box(0.06, 0.06, 0.03, 0x1d1d21, sharedMats);
        eye.position.set(side * 0.15, 0.44, 0.72);
        g.add(eye);
        this.meshes.push(eye);
      }
      const tail = box(0.14, 0.24, 0.3, 0xe78bb0, sharedMats);
      tail.position.set(0, 0.36, -0.56);
      g.add(tail);
      this.meshes.push(tail);
    } else if (this.type === 'warden') {
      // 4.52.6: warden (1.19) – ciemny olbrzym z cyjanowym „sercem" skulku
      // na piersi, zamkniętą paszczą i rogami.
      for (const sx of [-0.3, 0.3]) {
        this.addLeg(sx, 0.9, 0, 0.26, 0.9, 0.26, 0x141a2c, this.legs);
      }
      const body = box(0.9, 1.1, 0.55, 0x1a2238, sharedMats);
      body.position.set(0, 1.45, 0);
      g.add(body);
      this.meshes.push(body);
      const heart = box(0.5, 0.5, 0.06, 0x2fa8c8, sharedMats);
      heart.position.set(0, 1.5, 0.3);
      g.add(heart);
      this.meshes.push(heart);
      const head = box(0.7, 0.6, 0.6, 0x141a2c, sharedMats);
      head.position.set(0, 2.35, 0.05);
      g.add(head);
      this.meshes.push(head);
      this.head = head as any;
      const muzzle = box(0.5, 0.16, 0.08, 0x0a0e18, sharedMats);
      muzzle.position.set(0, 2.28, 0.36);
      g.add(muzzle);
      this.meshes.push(muzzle);
      for (const side of [-1, 1] as const) {
        const horn = box(0.12, 0.3, 0.12, 0x0e1220, sharedMats);
        horn.position.set(side * 0.3, 2.7, 0);
        g.add(horn);
        this.meshes.push(horn);
        const arm = box(0.2, 0.9, 0.2, 0x1a2238, sharedMats);
        arm.position.set(side * 0.56, 1.5, 0);
        g.add(arm);
        this.meshes.push(arm);
      }
    } else if (this.type === 'pillager') {
      // 4.52.2: najeźdźca – szarobury kaftan, nos illagera i kusza w ręce.
      const skin = 0x9d9d9d;
      const robe = 0x534a42;
      const robeDk = 0x3f3833;
      this.addLeg(-0.13, 0.36, 0, 0.2, 0.72, 0.2, robeDk, this.legs);
      this.addLeg(0.13, 0.36, 0, 0.2, 0.72, 0.2, robeDk, this.legs);
      const torso = box(0.56, 0.7, 0.34, robe, sharedMats);
      torso.position.set(0, 1.08, 0);
      g.add(torso);
      this.meshes.push(torso);
      const belt = box(0.58, 0.1, 0.36, 0x2e2a26, sharedMats);
      belt.position.set(0, 0.8, 0);
      g.add(belt);
      this.meshes.push(belt);
      const head = new THREE.Group();
      head.position.set(0, 1.7, 0);
      const hm = box(0.5, 0.5, 0.5, skin, sharedMats);
      const nose = box(0.16, 0.22, 0.14, skin, sharedMats);
      nose.position.set(0, -0.06, 0.3);
      const brow = box(0.5, 0.1, 0.06, 0x3a3a3a, sharedMats);
      brow.position.set(0, 0.14, 0.24);
      head.add(hm, nose, brow);
      this.meshes.push(hm, nose, brow);
      for (const sx of [-0.13, 0.13]) {
        const eye = box(0.1, 0.08, 0.04, 0xf2f2f2, sharedMats);
        eye.position.set(sx, 0.04, 0.26);
        head.add(eye);
        this.meshes.push(eye);
      }
      g.add(head);
      this.head = head;
      const a1 = this.addLeg(-0.34, 1.34, 0.06, 0.16, 0.64, 0.16, robe, this.arms);
      const a2 = this.addLeg(0.34, 1.34, 0.06, 0.16, 0.64, 0.16, robe, this.arms);
      a1.rotation.x = -1.15;
      a2.rotation.x = -1.15;
    } else if (this.type === 'ravager') {
      // 4.52.2: ravager – masywny byk najeźdźców z rogami i grzbietowym kłem.
      const hide = 0x7a6752;
      const hideDk = 0x5b4c3d;
      const horn = 0xd8d2c0;
      this.addLeg(-0.6, 0.42, 0.7, 0.34, 0.84, 0.34, hideDk, this.legs);
      this.addLeg(0.6, 0.42, 0.7, 0.34, 0.84, 0.34, hideDk, this.legs);
      this.addLeg(-0.6, 0.42, -0.7, 0.34, 0.84, 0.34, hideDk, this.legs);
      this.addLeg(0.6, 0.42, -0.7, 0.34, 0.84, 0.34, hideDk, this.legs);
      const body = box(1.5, 1.0, 2.0, hide, sharedMats);
      body.position.set(0, 1.2, 0);
      g.add(body);
      this.meshes.push(body);
      const hump = box(1.1, 0.4, 0.9, hideDk, sharedMats);
      hump.position.set(0, 1.8, -0.3);
      g.add(hump);
      this.meshes.push(hump);
      const head = new THREE.Group();
      head.position.set(0, 1.5, 1.15);
      const hm = box(0.9, 0.8, 0.7, hide, sharedMats);
      const snout = box(0.6, 0.4, 0.3, hideDk, sharedMats);
      snout.position.set(0, -0.18, 0.45);
      head.add(hm, snout);
      this.meshes.push(hm, snout);
      for (const sx of [-1, 1]) {
        const tusk = box(0.12, 0.3, 0.12, horn, sharedMats);
        tusk.position.set(sx * 0.4, -0.1, 0.3);
        tusk.rotation.z = sx * 0.5;
        const hornSide = box(0.14, 0.34, 0.14, horn, sharedMats);
        hornSide.position.set(sx * 0.5, 0.3, -0.1);
        hornSide.rotation.z = sx * -0.7;
        const eye = box(0.1, 0.1, 0.05, 0x14100c, sharedMats);
        eye.position.set(sx * 0.24, 0.12, 0.36);
        head.add(tusk, hornSide, eye);
        this.meshes.push(tusk, hornSide, eye);
      }
      g.add(head);
      this.head = head;
      // Kłowy na grzbiecie – syłka „ravager charge” w sylwetce.
      for (const sz of [-0.6, -0.1, 0.4]) {
        const spine = box(0.1, 0.24, 0.14, horn, sharedMats);
        spine.position.set(0, 1.78, sz);
        g.add(spine);
        this.meshes.push(spine);
      }
    } else if (this.type === 'blaze') {
      // Glowing golden Blaze head + spinning fiery Blaze Rods + dark smoke core
      const head = new THREE.Group();
      head.position.set(0, 1.45, 0);
      const hm = box(0.5, 0.5, 0.5, 0xf2a61e, sharedMats);
      const eyeL = box(0.12, 0.08, 0.03, 0xfff8a0, sharedMats); eyeL.position.set(-0.12, 0.04, 0.26);
      const eyeR = box(0.12, 0.08, 0.03, 0xfff8a0, sharedMats); eyeR.position.set(0.12, 0.04, 0.26);
      const brow = box(0.46, 0.08, 0.03, 0x8a3a0e, sharedMats); brow.position.set(0, 0.12, 0.26);
      head.add(hm, eyeL, eyeR, brow);
      g.add(head);
      this.head = head;
      this.meshes.push(hm, eyeL, eyeR, brow);
      // 8 orbiting fiery rods stored in legs array for continuous spin animation
      for (let i = 0; i < 8; i++) {
        const tier = i < 4 ? 0 : 1;
        const ang = ((i % 4) / 4) * Math.PI * 2;
        const rad = tier === 0 ? 0.5 : 0.34;
        const rodY = tier === 0 ? 1.15 : 0.65;
        this.addLeg(Math.cos(ang) * rad, rodY, Math.sin(ang) * rad, 0.1, 0.48, 0.1, tier === 0 ? 0xffcc28 : 0xff8c18, this.legs);
      }
    } else if (this.type === 'wither_skeleton') {
      // Tall 2.4-block charcoal Wither Skeleton wielding a dark stone broadsword
      const bone = 0x26262a, dark = 0x16161a, eye = 0x9e9ea8;
      const head = new THREE.Group();
      head.position.set(0, 2.02, 0);
      const hm = box(0.56, 0.56, 0.56, bone, sharedMats);
      const eL = box(0.12, 0.09, 0.03, eye, sharedMats); eL.position.set(-0.14, 0.02, 0.29);
      const eR = box(0.12, 0.09, 0.03, eye, sharedMats); eR.position.set(0.14, 0.02, 0.29);
      const jaw = box(0.28, 0.08, 0.03, dark, sharedMats); jaw.position.set(0, -0.14, 0.29);
      head.add(hm, eL, eR, jaw);
      g.add(head);
      this.head = head;
      this.meshes.push(hm, eL, eR, jaw);
      const torso = box(0.52, 0.84, 0.26, bone, sharedMats);
      torso.position.set(0, 1.32, 0);
      g.add(torso);
      this.meshes.push(torso);
      this.addLeg(-0.15, 0.9, 0, 0.14, 0.9, 0.14, bone, this.legs);
      this.addLeg(0.15, 0.9, 0, 0.14, 0.9, 0.14, bone, this.legs);
      this.addLeg(-0.36, 1.72, 0, 0.13, 0.84, 0.13, bone, this.arms);
      this.addLeg(0.36, 1.72, 0, 0.13, 0.84, 0.13, bone, this.arms);
      // Stone broadsword held in right arm
      const sword = box(0.08, 0.92, 0.14, 0x76767e, sharedMats);
      sword.position.set(0, -0.78, 0.34);
      sword.rotation.x = Math.PI * 0.36;
      this.arms[1]?.add(sword);
      this.meshes.push(sword);
    } else if (this.type === 'hoglin') {
      // 4.52.4: Hoglin (1.16) – krępy czworobok z kłami i płaskim ryjem.
      const fur = 0xa8684a;
      const furDk = 0x7a4a34;
      const light = 0xd8b48c;
      const legH = 0.5;
      const body = box(0.72, 0.6, 1.1, fur, sharedMats);
      body.position.set(0, legH + 0.3, 0);
      g.add(body);
      this.meshes.push(body);
      const head = new THREE.Group();
      head.position.set(0, legH + 0.66, 0.68);
      const hm = box(0.5, 0.46, 0.44, fur, sharedMats);
      head.add(hm);
      this.meshes.push(hm);
      const snout = box(0.26, 0.2, 0.18, light, sharedMats);
      snout.position.set(0, -0.1, 0.3);
      head.add(snout);
      this.meshes.push(snout);
      const tuskL = box(0.07, 0.16, 0.07, 0xe8e4d8, sharedMats);
      tuskL.position.set(-0.16, -0.2, 0.32);
      const tuskR = tuskL.clone();
      tuskR.position.x = 0.16;
      head.add(tuskL, tuskR);
      this.meshes.push(tuskL, tuskR);
      const eyeL = box(0.07, 0.07, 0.02, 0x1a1210, sharedMats);
      eyeL.position.set(-0.14, 0.08, 0.23);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.14;
      head.add(eyeL, eyeR);
      this.meshes.push(eyeL, eyeR);
      g.add(head);
      this.head = head;
      this.addLeg(-0.24, legH, 0.36, 0.2, legH, 0.2, furDk, this.legs);
      this.addLeg(0.24, legH, 0.36, 0.2, legH, 0.2, furDk, this.legs);
      this.addLeg(-0.24, legH, -0.36, 0.2, legH, 0.2, fur, this.legs);
      this.addLeg(0.24, legH, -0.36, 0.2, legH, 0.2, fur, this.legs);
    }
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        // clone material per mob so we can tint on hurt
        const mesh = o as THREE.Mesh;
        const mat = (mesh.material as THREE.MeshLambertMaterial).clone();
        // 2.16: slime jest półprzezroczysty jak w Minecrafcie (oczy zostają ostre).
        if (this.type === 'slime' && mesh.userData.mobKind === 'slime') {
          mat.transparent = true;
          mat.opacity = 0.82;
          mat.depthWrite = false;
        }
        mesh.material = mat;
      }
    });
  }

  setTint(red: boolean) {
    if(this.isTnt)return;
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) (mesh.material as THREE.MeshLambertMaterial).emissive.setHex(red ? 0x770000 : 0x000000);
    });
  }

  setFlash(on: boolean) {
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) (mesh.material as THREE.MeshLambertMaterial).emissive.setHex(on ? 0xaaaaaa : 0x000000);
    });
  }

  /**
   * Obrażenia od gracza, moba albo efektu (strzała, wybuch).
   *
   * 2.30: `attacker` jest teraz przekazywany przez WSZYSTKIE źródła –
   * strzały gracza i wybuchy (TNT, creeper) też mówią, kto je spowodował.
   * Wcześniej trafienie strzałą nie miało napastnika, więc żelazny golem
   * (i każdy inny mob) po prostu to ignorował.
   */
  /** 4.52: podpala moba na `seconds`; Blaze jest odporny na ogień. */
  ignite(seconds: number) {
    if (FIRE_IMMUNE.has(this.type)) return;
    this.fireTime = Math.max(this.fireTime, Math.max(0, seconds));
  }

  /** 4.52: płonący mob traci 1 HP co pół sekundy – jak waniliowy ogień. */
  stepFire(dt: number) {
    if (this.fireTime <= 0 || this.dead) return;
    this.fireTime -= dt;
    this.fireTickAcc += dt;
    while (this.fireTickAcc >= 0.5) {
      this.fireTickAcc -= 0.5;
      this.damage(1, this.body.pos.x, this.body.pos.z, null);
      if (this.dead) break;
    }
    if (this.fireTime <= 0) { this.fireTime = 0; this.fireTickAcc = 0; }
  }

  damage(amount: number, fromX: number, fromZ: number, attacker: Mob | 'player' | null = null) {
    if(this.isTnt)return false;
    if (amount <= 0) return false;
    if (this.dead || this.hurtTime > 0) return false;
    this.lastAttacker = attacker;
    this.health -= amount;
    this.hurtTime = 0.5;
    const dx = this.body.pos.x - fromX, dz = this.body.pos.z - fromZ;
    const l = Math.hypot(dx, dz) || 1;
    // 2.26: pełny odrzut tylko dla mobów, które go odczuwają (golem ma 1.0).
    const kb = 1 - this.kbResistance;
    this.body.vel.x = (dx / l) * 7 * kb;
    this.body.vel.z = (dz / l) * 7 * kb;
    this.body.vel.y = Math.max(this.body.vel.y, 6 * kb);
    if (kb > 0) this.kbTime = 0.45;
    this.setTint(true);
    if (this.health <= 0) {
      this.dead = true;
      this.deathTime = 0;
      this.fuse = -1;
    }
    if (this.type === 'golem') {
      // 2.26: golem nie ucieka – odwraca się do napastnika. Gracz budzi go
      // na 20 s (jak w wanilii), a mob trafia do listy „oddaj mu”.
      // 2.30: działa też po strzale z łuku i po wybuchu – źródło jest już
      // znane, więc nie ma „obrażonego” golema, który stoi bezczynnie.
      if (attacker === 'player') this.provoked = 20;
      else if (attacker && attacker !== this) this.retaliate = attacker;
      this.walking = true;
      return true;
    }
    if (this.type === 'zombified_piglin') {
      // 4.52.4: stadny gniew (1.16) – trafiony piglin wzywa całą okolicę
      // (alert rozchodzi się przez update sąsiadów), zamiast uciekać.
      this.anger = 8;
      this.angerAlerted = false;
      return true;
    }
    if (this.type !== 'zombie' && !this.tamed) {
      // panic
      this.aiTimer = 3;
      this.walking = true;
      this.yaw = Math.atan2(dx, dz);
      if (this.type === 'villager' || this.type === 'wandering_trader') {
        this.panic = 4;
        // 2.27: mieszkaniec ucieka w jednym kierunku (z dala od napastnika),
        // a nie losowo co klatkę – to właśnie trzęsło modelem.
        this.fleeYaw = this.yaw;
        this.wiggle = 0;
      }
    }
    return true;
  }

  /** 4.52.4: piglin w Overworldie zmienia się w zombifikowanego piglina (1.16). */
  zombify() {
    if (this.type !== 'piglin' || this.dead) return;
    this.type = 'zombified_piglin';
    this.anger = 0;
    this.goldSafe = false;
    this.build();
  }

  /**
   * Tamed wolf AI: follow the player, stand by when close, and attack the
   * nearest hostile mob on the player's behalf.
   */
  /** Najbliższy wrogi mob w zasięgu (wspólne dla mieszkańców i golemów). */
  private nearestHostile(allies: Mob[], maxDist: number, from: THREE.Vector3 = this.body.pos): Mob | null {
    let best: Mob | null = null;
    let bestD = maxDist;
    for (const o of allies) {
      if (o === this || o.dead || !isHostileMob(o.type)) continue;
      const d = o.body.pos.distanceTo(from);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  /**
   * Mieszkaniec: krąży wokół domu, a gdy w pobliżu pojawi się potwór – ucieka
   * i woła (dźwięk odtwarza silnik przez soundTimer).
   */
  private updateVillager(dt: number, world: World, player: THREE.Vector3, allies: Mob[]): void {
    const b = this.body;
    // Świeżo uderzony mieszkaniec po prostu zwiewa. 2.27: kierunek jest
    // stały (zapisany w `damage()`), a tylko lekko faluje – wcześniej losowy
    // obrót dokładał się w każdej klatce i mieszkaniec trząsł się w miejscu.
    if (this.panic > 0) {
      this.panic -= dt;
      this.wiggle += dt * 3.2;
      this.yaw = this.fleeYaw + Math.sin(this.wiggle) * 0.35;
      this.walking = true;
      this.moveAndAnimate(dt, world, player, 3.2);
      return;
    }
    const threat = this.nearestHostile(allies, 9);
    if (threat) {
      const dx = b.pos.x - threat.body.pos.x;
      const dz = b.pos.z - threat.body.pos.z;
      this.yaw = Math.atan2(dx, dz);
      this.walking = true;
      this.soundTimer = Math.min(this.soundTimer, 0.2);
      this.moveAndAnimate(dt, world, player, 3.2);
      return;
    }
    this.aiTimer -= dt;
    const dx = this.home.x - b.pos.x;
    const dz = this.home.z - b.pos.z;
    const dist = Math.hypot(dx, dz);
    if (this.aiTimer <= 0) {
      this.aiTimer = 1.6 + Math.random() * 4;
      if (dist > 14 || Math.random() < 0.3) this.yaw = Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.9;
      else this.yaw = Math.random() * Math.PI * 2;
      this.walking = Math.random() < 0.7;
    }
    this.moveAndAnimate(dt, world, player, this.walking ? 1.35 : 0);
    if (this.hurtTime <= 0 && this.health < this.maxHealth) this.health = Math.min(this.maxHealth, this.health + dt * 0.35);
  }

  /** Kierunek pościgu z chwilowym odchyleniem, gdy coś stoi na drodze. */
  private chaseYaw(tx: number, tz: number): number {
    const straight = Math.atan2(tx - this.body.pos.x, tz - this.body.pos.z);
    if (this.body.hitWall && this.detourCd <= 0) {
      this.detour = 0.55;
      this.detourCd = 1.1;
      this.detourSign = Math.random() < 0.5 ? -1 : 1;
    }
    return this.detour > 0 ? straight + this.detourSign * 0.95 : straight;
  }

  /**
   * Żelazny golem: patroluje okolicę i atakuje potwory. Gdy gracz skrzywdzi
   * mieszkańca (albo samego golema strzałą lub wybuchem), golem bierze go
   * na cel (`provoked > 0`).
   */
  private updateGolem(dt: number, world: World, player: THREE.Vector3, allies: Mob[], onAttack: (dmg: number, mob: Mob) => void): void {
    const b = this.body;
    if (this.provoked > 0) this.provoked = Math.max(0, this.provoked - dt);
    if (this.detour > 0) this.detour = Math.max(0, this.detour - dt);
    if (this.detourCd > 0) this.detourCd = Math.max(0, this.detourCd - dt);

    const playerDist = Math.hypot(player.x - b.pos.x, player.z - b.pos.z);
    // 2.30: zasięg gniewu to 32 bloki (jak zasięg wzroku golema w grze),
    // więc golem ruszy także wtedy, gdy gracz strzela z dystansu.
    if (this.provoked > 0 && playerDist < 32) {
      this.yaw = this.chaseYaw(player.x, player.z);
      this.walking = playerDist > 1.9;
      if (playerDist < 2.4 && this.attackCooldown <= 0) {
        this.attackCooldown = 1.5;
        onAttack(6, this);
      }
      this.moveAndAnimate(dt, world, player, this.walking ? 3.3 : 0);
      return;
    }

    // 2.26: golem najpierw oddaje temu, kto go uderzył, a potem szuka
    // najgroźniejszego potwora – także takiego, który atakuje mieszkańca
    // dalej od golema (wcześniej „nie reagował”, bo liczył tylko odległość
    // od siebie i gubił wrogów zajętych wioską).
    let target: Mob | null = this.retaliate && !this.retaliate.dead ? this.retaliate : null;
    if (target && target.body.pos.distanceTo(b.pos) > 40) target = null;
    if (!target) {
      let bestScore = Infinity;
      for (const o of allies) {
        if (o === this || o.dead || !isHostileMob(o.type)) continue;
        const d = o.body.pos.distanceTo(b.pos);
        if (d > 32) continue;
        let defends = false;
        for (const v of allies) {
          if (v.type !== 'villager' || v.dead) continue;
          if (v.body.pos.distanceTo(o.body.pos) < 9) { defends = true; break; }
        }
        const score = d - (defends ? 18 : 0);
        if (score < bestScore) { bestScore = score; target = o; }
      }
    }
    if (target) {
      const dx = target.body.pos.x - b.pos.x;
      const dz = target.body.pos.z - b.pos.z;
      const d = Math.hypot(dx, dz);
      this.yaw = this.chaseYaw(target.body.pos.x, target.body.pos.z);
      const stop = target.body.w / 2 + 0.9;
      this.walking = d > stop;
      if (d <= stop + 0.7 && this.attackCooldown <= 0) {
        this.attackCooldown = 1.35;
        if (target.damage(7, b.pos.x, b.pos.z, this)) {
          // ciężki cios odrzuca cel (o ile nie ma pełnego oporu)
          if (target.kbResistance < 1) {
            target.body.vel.x *= 1.7;
            target.body.vel.z *= 1.7;
            target.body.vel.y = Math.max(target.body.vel.y, 6);
            target.kbTime = Math.max(target.kbTime, 0.5);
          }
          // raz trafiony – koniec zemsty, wracamy do patrolu
          this.retaliate = null;
        }
      }
      this.moveAndAnimate(dt, world, player, this.walking ? 3.3 : 0);
      return;
    }

    this.aiTimer -= dt;
    const hx = this.home.x - b.pos.x;
    const hz = this.home.z - b.pos.z;
    if (this.aiTimer <= 0) {
      this.aiTimer = 2 + Math.random() * 5;
      if (Math.hypot(hx, hz) > 18 || Math.random() < 0.4) this.yaw = Math.atan2(hx, hz) + (Math.random() - 0.5) * 1.2;
      else this.yaw = Math.random() * Math.PI * 2;
      this.walking = Math.random() < 0.55;
    }
    this.moveAndAnimate(dt, world, player, this.walking ? 1.6 : 0);
    if (this.hurtTime <= 0 && this.health < this.maxHealth) this.health = Math.min(this.maxHealth, this.health + dt * 0.2);
  }

  private updateTamed(dt: number, world: World, player: THREE.Vector3, allies: Mob[], onBite: (mob: Mob, wolf: Mob) => void): void {
    const b = this.body;
    // pick a target: hostile, within 16 of the wolf, within 24 of the player
    let target: Mob | null = null;
    let best = 16;
    for (const o of allies) {
      if (o === this || o.dead || !isHostileMob(o.type)) continue;
      if (o.body.pos.distanceTo(player) > 24) continue;
      const d = o.body.pos.distanceTo(b.pos);
      if (d < best) { best = d; target = o; }
    }
    if (target) {
      const dx = target.body.pos.x - b.pos.x, dz = target.body.pos.z - b.pos.z;
      this.yaw = Math.atan2(dx, dz);
      const stop = target.body.w / 2 + 0.7;
      if (best <= stop) {
        this.walking = false;
        if (this.attackCooldown <= 0) {
          this.attackCooldown = 1.1;
          onBite(target, this);
        }
      } else {
        this.walking = true;
      }
    } else {
      // Loyal pet: stay at the player's feet; only a short, occasional stroll
      // when right next to them.
      const dx = player.x - b.pos.x, dz = player.z - b.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.6) {
        this.yaw = Math.atan2(dx, dz);
        this.walking = true;
      } else {
        this.walking = false; // sit at the player's feet
        this.aiTimer -= dt;
        if (this.aiTimer <= 0) {
          this.aiTimer = 2 + Math.random() * 4;
          this.walking = Math.random() < 0.3;
          this.yaw = Math.random() * Math.PI * 2;
        }
      }
      if (this.hurtTime <= 0) this.health = Math.min(this.maxHealth, this.health + dt * 0.5);
    }
    this.moveAndAnimate(dt, world, player, this.walking ? 4.6 : 0);
  }

  /** Blok wełny w kolorze tego runa (owca zawsze ma swój kolor). */
  get woolBlock(): number {
    return woolBlockFor(this.woolColor);
  }

  /** Removes a sheep's wool once. Returns false if it was already sheared or isn't a sheep. */
  shear(): boolean {
    if (this.type !== 'sheep' || this.dead || this.sheared) return false;
    this.sheared = true;
    // 2.18: wełna to osobny model – wystarczy go schować.
    for (const part of this.woolParts) part.visible = false;
    if (this.woolMesh) {
      const skin = snapToPalette(0xd8c8b0);
      this.woolMesh.material = mobMaterial('sheep-face', skin).clone();
    }
    return true;
  }

  /**
   * 2.21.1: owca po zjedzeniu trawy odrasta – w wanilii dzieje się to po
   * wypasie (klocek trawy zamienia się w ziemię, runo wraca).
   */
  regrowWool(): boolean {
    if (this.type !== 'sheep' || !this.sheared) return false;
    this.sheared = false;
    for (const part of this.woolParts) part.visible = true;
    return true;
  }

  /** Marks this animal as a baby (scaled down) or adult. */
  setBaby(baby: boolean, growSeconds = 120): void {
    this.isBaby = baby;
    this.babyTimer = baby ? growSeconds : 0;
    this.group.scale.setScalar(baby ? 0.55 : 1);
  }

  /** Puts a breedable farm animal into love mode if adult and off cooldown. */
  enterLove(): boolean {
    if (this.dead || this.isBaby || this.breedCooldown > 0) return false;
    if (this.type !== 'cow' && this.type !== 'sheep' && this.type !== 'pig' && this.type !== 'chicken') return false;
    this.loveTimer = 30;
    return true;
  }

  /**
   * 2.27: lekkie rozsuwanie mobów, jak waniliowe `pushEntities`.
   *
   * Mieszkańcy kręcą się wokół tej samej studni i potrafili wejść sobie
   * w model – dwa nachodzące na siebie modele wyglądają jak drżenie.
   * Zamiast przesuwać pozycję (co mogło wepchnąć moba w ścianę) dokładamy
   * delikatny impuls prędkości, który `stepBody` normalnie rozwiązuje
   * z kolizjami. Odrzut (`kbTime`) ma pierwszeństwo – wtedy nie ruszamy.
   */
  pushAway(allies: Mob[], dt: number): void {
    if (this.dead || this.kbTime > 0) return;
    const b = this.body;
    let px = 0, pz = 0;
    for (const o of allies) {
      if (o === this || o.dead) continue;
      // Tylko moby na podobnej wysokości – pająk pod nogami nie popycha.
      if (o.body.pos.y + o.body.h < b.pos.y + 0.2 || o.body.pos.y > b.pos.y + b.h - 0.2) continue;
      const dx = b.pos.x - o.body.pos.x;
      const dz = b.pos.z - o.body.pos.z;
      const min = (b.w + o.body.w) * 0.45;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 0.001;
      // Im głębiej wchodzą w siebie, tym mocniejszy impuls – ale ograniczony.
      const k = Math.min(1, (min - d) / Math.max(0.2, min));
      px += (dx / d) * k;
      pz += (dz / d) * k;
    }
    const len = Math.hypot(px, pz);
    if (len < 1e-4) return;
    const cap = Math.min(1, len);
    // Przyspieszenie do ~5 bloku/s² – wystarczy, żeby się rozeszli, ale nie
    // szarpie modelem (wcześniej próba pozycyjna wpychała moby w ściany).
    b.vel.x += (px / len) * cap * 5 * dt;
    b.vel.z += (pz / len) * cap * 5 * dt;
    // Rozsuwanie nie może rozkręcić moba na boki – prędkość zostaje mała.
    const sp = Math.hypot(b.vel.x, b.vel.z);
    if (sp > 2.2) {
      b.vel.x = (b.vel.x / sp) * 2.2;
      b.vel.z = (b.vel.z / sp) * 2.2;
    }
  }

  snapshot(): MobSnapshot {
    const state: Record<string, number | boolean | string> = {};
    for (const [key,value] of Object.entries(this)) {
      if (key !== 'netId' && key !== 'netRegion' && (typeof value==='number' && Number.isFinite(value) || typeof value==='boolean' || typeof value==='string')) state[key]=value;
    }
    return {id:this.netId,type:this.type,variant:this.variant,pos:this.body.pos.toArray(),vel:this.body.vel.toArray(),home:this.home.toArray(),state,trade:this.trade?structuredClone(this.trade):null};
  }
  restoreSnapshot(s: MobSnapshot) {
    // Only restore scalar fields already present on a real Mob. Never hydrate
    // arbitrary object/prototype fields from a network packet.
    const wasTamed=this.tamed;
    if (s.state.tamed && !wasTamed) this.tame();
    for (const [key,value] of Object.entries(s.state)) if (Object.prototype.hasOwnProperty.call(this,key) && ['number','boolean','string'].includes(typeof (this as any)[key]) && typeof value===typeof (this as any)[key]) (this as any)[key]=value;
    this.netId=s.id; this.body.pos.fromArray(s.pos); this.body.vel.fromArray(s.vel); this.home.fromArray(s.home);
    this.trade=s.trade?structuredClone(s.trade):null;
    for (const part of this.woolParts) part.visible=!this.sheared;
    this.group.position.copy(this.body.pos); this.group.rotation.y=this.yaw;
    this.group.rotation.z=this.dead?Math.min(Math.PI/2,this.deathTime*6):0;
    this.setTint(this.hurtTime>0);
  }

  update(
    dt: number,
    world: World,
    player: THREE.Vector3,
    onAttack: (dmg: number, mob: Mob) => void,
    onShoot: (mob: Mob) => void,
    peaceful: boolean,
    allies: Mob[] = [],
    onBite: (mob: Mob, wolf: Mob) => void = () => {},
    neighbours: Mob[] = allies
  ) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (!recoverMob(world, this.body)) { this.group.visible = false; return; }
    // Network exchanges and culled frames are not single giant physics ticks.
    // Bound work after a suspended tab; never replay seconds of AI/attacks.
    const count = Math.max(1, Math.ceil(Math.min(dt, .4) / (1 / 30)));
    const step = Math.min(dt, .4) / count;
    const previous = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      previous.copy(this.body.pos);
      this.updateStep(step, world, player, onAttack, onShoot, peaceful, allies, onBite, neighbours);
      if (!mobAreaLoaded(world, this.body)) {
        this.body.pos.copy(previous); this.body.vel.set(0, 0, 0);
        this.group.position.copy(previous); break;
      }
    }
  }

  private updateStep(
    dt: number, world: World, player: THREE.Vector3,
    onAttack: (dmg: number, mob: Mob) => void, onShoot: (mob: Mob) => void,
    peaceful: boolean, allies: Mob[], onBite: (mob: Mob, wolf: Mob) => void, neighbours: Mob[]
  ) {
    const b = this.body;
    this.pushAway(neighbours, dt);
    if (this.hurtTime > 0) {
      this.hurtTime -= dt;
      if (this.hurtTime <= 0 && !this.dead) this.setTint(false);
    }
    if (this.dead) {
      this.deathTime += dt;
      this.group.rotation.z = Math.min(Math.PI / 2, this.deathTime * 6);
      return;
    }
    if(this.isTnt) {
      this.primeFuse-=dt;b.vel.y-=25*dt;b.vel.x*=Math.pow(.95,dt*60);b.vel.z*=Math.pow(.95,dt*60);stepBody(world,b,dt);
      this.group.position.copy(b.pos);
      if(this.primeFuse<=0){this.dead=true;this.exploded=true;this.deathTime=0;}
      return;
    }
    // 4.52: ogień – też dla oswojonych (nieumarli i Blaze są odporni).
    this.stepFire(dt);
    this.bowRecoil = Math.max(0, this.bowRecoil - dt);
    let drawing = false;
    this.attackCooldown -= dt;
    this.soundTimer -= dt;

    if (this.tamed) {
      this.updateTamed(dt, world, player, allies, onBite);
      return;
    }
    if (this.type === 'villager' || this.type === 'wandering_trader') {
      this.updateVillager(dt, world, player, allies);
      return;
    }
    if (this.type === 'golem') {
      this.updateGolem(dt, world, player, allies, onAttack);
      return;
    }
    if ((this.type === 'horse' || this.type === 'camel') && this.ridden) {
      // Driven directly by the rider in Game.updatePlayer; only sync limb animation & pose.
      const spd = Math.hypot(b.vel.x, b.vel.z);
      this.walkPhase += dt * Math.min(14, spd * 1.9);
      const sw = spd > 0.25 ? Math.sin(this.walkPhase) * Math.min(0.85, spd * 0.12) : 0;
      for (let i = 0; i < this.legs.length; i++) {
        const sign = i % 2 === 0 ? 1 : -1;
        this.legs[i].rotation.x = sw * sign;
      }
      this.group.position.copy(b.pos);
      this.group.rotation.y = this.yaw;
      return;
    }
    if (this.type === 'squid' || this.type === 'glow_squid') {
      // Graceful aquatic bobbing & drifting inside water
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        this.aiTimer = 2 + Math.random() * 3.5;
        this.yaw += (Math.random() - 0.5) * 2.2;
      }
      const curBlock = world.peekBlock(Math.floor(b.pos.x), Math.floor(b.pos.y + 0.3), Math.floor(b.pos.z));
      if (isWater(curBlock)) {
        b.vel.x = Math.sin(this.yaw) * 1.1;
        b.vel.z = Math.cos(this.yaw) * 1.1;
        const aboveWater = isWater(world.peekBlock(Math.floor(b.pos.x), Math.floor(b.pos.y + 1.1), Math.floor(b.pos.z)));
        b.vel.y = aboveWater ? Math.sin(performance.now() * 0.002 + b.pos.x) * 0.45 : -0.5;
      } else {
        b.vel.y -= 18 * dt;
      }
      stepBody(world, b, dt, false);
      this.walkPhase += dt * 4;
      for (let i = 0; i < this.legs.length; i++) {
        this.legs[i].rotation.x = 0.25 + Math.sin(this.walkPhase + i * 0.6) * 0.3;
      }
      this.group.position.copy(b.pos);
      this.group.rotation.y = this.yaw;
      return;
    }
    if (this.type === 'dolphin') {
      // 4.52.1: delfiny pływają szybko i co jakiś czas wyskakują nad taflę.
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        this.aiTimer = 1.5 + Math.random() * 3;
        this.yaw += (Math.random() - 0.5) * 1.6;
      }
      const curBlock = world.peekBlock(Math.floor(b.pos.x), Math.floor(b.pos.y + 0.3), Math.floor(b.pos.z));
      if (isWater(curBlock)) {
        b.vel.x = Math.sin(this.yaw) * 2.2;
        b.vel.z = Math.cos(this.yaw) * 2.2;
        const aboveWater = isWater(world.peekBlock(Math.floor(b.pos.x), Math.floor(b.pos.y + 1.1), Math.floor(b.pos.z)));
        if (aboveWater) {
          // Przy powierzchni losowy skok – jak w Java, gdy delfin płynie w górę.
          b.vel.y = Math.random() < dt * 0.6 ? 3.4 : Math.sin(performance.now() * 0.003 + b.pos.x) * 0.4;
        } else {
          b.vel.y = -0.6;
        }
      } else {
        b.vel.y -= 18 * dt;
      }
      stepBody(world, b, dt, false);
      this.walkPhase += dt * 6;
      for (let i = 0; i < this.legs.length; i++) {
        this.legs[i].rotation.x = Math.sin(this.walkPhase + i * 1.3) * 0.45;
      }
      this.group.position.copy(b.pos);
      this.group.rotation.y = this.yaw;
      return;
    }

    // Creepers flee from nearby cats (classic Minecraft Java behavior!)
    if (this.type === 'creeper') {
      const cat = allies.find((m) => !m.dead && m.type === 'cat' && m.body.pos.distanceTo(b.pos) < 8);
      if (cat) {
        this.fuse = -1;
        this.yaw = Math.atan2(b.pos.x - cat.body.pos.x, b.pos.z - cat.body.pos.z);
        this.walking = true;
        this.moveAndAnimate(dt, world, player, 3.1);
        return;
      }
    }

    let speed = this.type === 'zombie' ? 2.15 : this.type === 'creeper' ? 2.05 : this.type === 'spider' ? 2.7 : this.type === 'skeleton' || this.type === 'bogged' ? 2.0 : this.type === 'chicken' ? 1.35 : this.type === 'wolf' ? 1.6 : this.type === 'enderman' ? 3.2 : this.type === 'slime' ? 2.0 : this.type === 'ghast' ? 1.5 : this.type === 'blaze' ? 1.9 : this.type === 'wither_skeleton' ? 2.5 : this.type === 'pillager' ? 1.9 : this.type === 'ravager' ? 2.4 : this.type === 'piglin' ? 2.4 : this.type === 'hoglin' ? 2.4 : this.type === 'zombified_piglin' ? 2.15 : this.type === 'warden' ? 1.6 : 1.2;
    const dx = player.x - b.pos.x, dz = player.z - b.pos.z;
    const dist = Math.hypot(dx, dz);
    const hostile = this.type === 'zombie' || this.type === 'creeper' || this.type === 'spider' || this.type === 'skeleton' || this.type === 'bogged' || this.type === 'enderman' || this.type === 'slime' || this.type === 'ghast' || this.type === 'blaze' || this.type === 'wither_skeleton' || this.type === 'pillager' || this.type === 'ravager' || this.type === 'piglin' || this.type === 'hoglin' || this.type === 'warden' || (this.type === 'zombified_piglin' && this.anger > 0);
    if (this.type === 'zombified_piglin') {
      // 4.52.4: stadny gniew (1.16) – rozchodzi się falą na10 bloków.
      if (this.anger > 0) {
        this.anger -= dt;
        if (!this.angerAlerted) {
          this.angerAlerted = true;
          for (const o of allies) {
            if (o === this || o.dead || o.type !== 'zombified_piglin') continue;
            if (o.body.pos.distanceTo(b.pos) < 10) o.anger = Math.max(o.anger, 8);
          }
        }
      } else this.angerAlerted = false;
    }

    if (this.fuse > 0) {
      // Keep sensing during the fuse. A solid wall or a retreat must allow
      // an ordinary creeper to cool down; TNT uses its separate fuse branch.
      const seesTarget = !peaceful && dist < 7 && this.hasLineOfSight(world, player.x, player.y + .9, player.z);
      this.fuse = seesTarget ? this.fuse - dt : Math.min(1.35, this.fuse + dt);
      this.walking = false;
      this.setFlash(Math.floor(this.fuse * 8) % 2 === 0);
      this.group.scale.setScalar(1 + Math.sin(this.fuse * 18) * 0.05);
      if (!seesTarget && this.fuse >= 1.35) {
        this.fuse = -1; this.setFlash(false); this.group.scale.setScalar(1);
      } else if (this.fuse <= 0 && !this.dead) {
        this.exploded = true;
        this.dead = true;
        this.deathTime = 0;
        this.group.scale.setScalar(1);
      }
    } else if (hostile && !(this.type === 'piglin' && this.goldSafe) && dist < (this.type === 'creeper' ? 14 : this.type === 'skeleton' || this.type === 'bogged' || this.type === 'pillager' || this.type === 'blaze' ? 20 : this.type === 'ghast' ? 32 : 24) && Math.abs(player.y - b.pos.y) < (this.type === 'ghast' || this.type === 'blaze' ? 24 : 8) && !peaceful) {
      this.yaw = Math.atan2(dx, dz);
      if (this.type === 'skeleton' || this.type === 'bogged' || this.type === 'pillager' || this.type === 'ghast' || this.type === 'blaze') {
        // ranged: keep its distance and shoot when it has a clear line
        const tooClose = dist < (this.type === 'ghast' ? 10 : this.type === 'blaze' ? 6 : 5.5);
        this.walking = dist > (this.type === 'ghast' ? 18 : 12) || tooClose;
        if (tooClose) this.yaw = Math.atan2(-dx, -dz);
        if (dist < (this.type === 'ghast' ? 28 : 18) && this.attackCooldown <= 0 && this.hasLineOfSight(world, player.x, player.y + 0.9, player.z)) {
          if (this.type === 'skeleton' || this.type === 'bogged' || this.type === 'pillager') {
            drawing = true;
            this.walking = false;
            this.yaw = Math.atan2(dx, dz);
            this.bowPitch = Math.atan2(player.y + 0.9 - (b.pos.y + 1.45), Math.max(0.1, dist));
            this.bowDraw = Math.min(1, this.bowDraw + dt / 0.8);
            if (this.bowDraw >= 1) {
              this.bowDraw = 0; this.bowRecoil = 0.22;
              this.attackCooldown = this.type === 'pillager' ? 2.5 + Math.random() * 1.5 : 2 + Math.random() * 1.2;
              onShoot(this);
            }
          } else {
            this.attackCooldown = this.type === 'blaze' ? 2.2 + Math.random() : 3 + Math.random() * 1.5;
            onShoot(this);
          }
        }
      } else {
        this.walking = this.type === 'creeper' ? dist > 2.1 : dist > 0.9;
        if (this.type === 'spider' && dist < 1.5 && Math.abs(player.y - b.pos.y) < 1.4 && this.attackCooldown <= 0) {
          this.attackCooldown = 1;
          onAttack(3, this);
        }
        if ((this.type === 'zombie' || this.type === 'enderman' || this.type === 'slime' || this.type === 'wither_skeleton' || this.type === 'ravager' || this.type === 'piglin' || this.type === 'hoglin' || this.type === 'zombified_piglin' || this.type === 'warden') && dist < (this.type === 'ravager' ? 2.6 : this.type === 'warden' ? 2.4 : 1.8) && Math.abs(player.y - b.pos.y) < 2.4 && this.attackCooldown <= 0) {
          this.attackCooldown = this.type === 'ravager' ? 1.6 : this.type === 'enderman' ? 0.8 : this.type === 'warden' ? 1.5 : 1;
          onAttack(this.type === 'ravager' ? 12 : this.type === 'warden' ? 15 : this.type === 'enderman' ? 6 : this.type === 'wither_skeleton' ? 5 : this.type === 'slime' ? 2 : this.type === 'hoglin' ? 4 : 3, this);
          if (this.type === 'enderman' && Math.random() < 0.3) {
            // Reject an obstructed/unloaded destination, not the collision world.
            const before = b.pos.clone();
            b.pos.x += (Math.random() - 0.5) * 8;
            b.pos.z += (Math.random() - 0.5) * 8;
            if (!mobFits(world, b)) b.pos.copy(before);
          }
          if (this.type === 'slime') {
            this.body.vel.y = 6;
          }
        }
        if (this.type === 'creeper' && dist < 2.15 && Math.abs(player.y - b.pos.y) < 2 && this.hasLineOfSight(world, player.x, player.y + .9, player.z)) {
          this.fuse = 1.35;
          this.walking = false;
        }
      }
    } else {
      if (this.type === 'creeper') this.group.scale.setScalar(1);
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        this.aiTimer = 2 + Math.random() * 5;
        this.walking = Math.random() < 0.6;
        this.yaw = Math.random() * Math.PI * 2;
      }
      if (this.hurtTime > 0 || (this.aiTimer > 0 && this.health < this.maxHealth && !hostile)) speed *= 1.8;
      // slime hopping
      if (this.type === 'slime' && this.body.onGround && this.walking) {
        this.body.vel.y = 5 + Math.random() * 2;
      }
      // ghast & blaze floating
      if (this.type === 'ghast' || this.type === 'blaze') {
        this.body.vel.y += (Math.sin(performance.now() * 0.001 + this.home.x) * 0.5 - this.body.vel.y) * dt * 2;
      }
    }
    if (this.type === 'blaze') {
      // Continuously spin the 8 fiery Blaze Rods around the mob
      const t = performance.now() * 0.004;
      for (let i = 0; i < this.legs.length; i++) {
        const tier = i < 4 ? 0 : 1;
        const ang = ((i % 4) / 4) * Math.PI * 2 + (tier === 0 ? t : -t * 1.4);
        const rad = tier === 0 ? 0.5 : 0.34;
        this.legs[i].position.x = Math.cos(ang) * rad;
        this.legs[i].position.z = Math.sin(ang) * rad;
      }
      if (!this.body.onGround) this.body.vel.y = Math.max(-0.8, this.body.vel.y);
    }
    // 2.21.1: owca co kilkanaście sekund opuszcza głowę i skubie trawę.
    // Ostrzyżona owca po wypasie odrasta – klocek trawy zamienia się w ziemię,
    // dokładnie jak w `SheepEntity.eatGrass`.
    if (this.type === 'sheep' && !this.dead) {
      if (this.grazing <= 0) {
        this.grazeTimer -= dt;
        if (this.grazeTimer <= 0 && b.onGround) {
          this.grazeTimer = 10 + Math.random() * 14;
          this.grazing = 1;
          this.walking = false;
          if (this.sheared) {
            const gx = Math.floor(b.pos.x), gz = Math.floor(b.pos.z), gy = Math.floor(b.pos.y) - 1;
            if (world.peekBlock(gx, gy, gz) === B.GRASS) {
              world.setBlock(gx, gy, gz, B.DIRT);
              this.regrowWool();
            }
          }
        }
      } else {
        this.grazing = Math.max(0, this.grazing - dt / 2.2);
        this.walking = false;
      }
    }

    if (this.loveTimer > 0) this.loveTimer = Math.max(0, this.loveTimer - dt);
    if (this.breedCooldown > 0) this.breedCooldown = Math.max(0, this.breedCooldown - dt);
    if (this.isBaby && this.babyTimer > 0) {
      this.babyTimer -= dt;
      if (this.babyTimer <= 0) this.setBaby(false, 0);
    }

    if (!drawing) this.bowDraw = 0;
    this.moveAndAnimate(dt, world, player, this.walking && this.hurtTime < 0.3 ? speed : 0);
  }

  /** 2.25: obrót części = poza z modelu + to, co dokłada animacja. */
  private pose(o: THREE.Object3D, x: number, y: number, z: number): void {
    const b = this.baseRot.get(o);
    if (b) o.rotation.set(b.x + x, b.y + y, b.z + z);
    else o.rotation.set(x, y, z);
  }

  /**
   * 2.25: animacja kończyn. Publiczna, bo testy sprawdzają nią, czy każdy mob
   * zachowuje pozę z modelu (zombie nie chowa rąk za plecami, pająk nie
   * prostuje nóg, mieszkaniec nie opuszcza złożonych dłoni).
   */
  animateLimbs(swing: number): void {
    if (this.legs.length === 4) {
      this.pose(this.legs[0], swing, 0, 0);
      this.pose(this.legs[3], swing, 0, 0);
      this.pose(this.legs[1], -swing, 0, 0);
      this.pose(this.legs[2], -swing, 0, 0);
    } else if (this.legs.length === 8) {
      for (let i = 0; i < 8; i++) {
        this.pose(this.legs[i], Math.sin(this.walkPhase + (i % 2 ? Math.PI : 0) + Math.floor(i / 4) * 0.6) * swing, 0, 0);
      }
    } else if (this.legs.length === 2) {
      this.pose(this.legs[0], swing, 0, 0);
      this.pose(this.legs[1], -swing, 0, 0);
      if (this.type === 'chicken' && this.arms.length) {
        const flap = Math.sin(this.walkPhase * 2) * 0.45;
        this.pose(this.arms[0], 0, 0, 0.4 + flap);
        this.pose(this.arms[1], 0, 0, -0.4 - flap);
      } else if (this.arms.length) {
        // 2.20: tylko zombie trzyma ręce wyciągnięte do przodu.
        // 2.25: pozycja „do przodu” siedzi w modelu (baza), a animacja dokłada
        // tylko lekkie kołysanie – wcześniej nadpisywała bazę i ręce zombie
        // wychodziły do tyłu.
        if (this.type === 'zombie') {
          this.pose(this.arms[0], Math.sin(this.walkPhase * 0.5) * 0.08, 0, 0);
          this.pose(this.arms[1], -Math.sin(this.walkPhase * 0.5) * 0.08, 0, 0);
        } else if ((this.type === 'skeleton' || this.type === 'bogged') && this.bowRig) {
          const sign = this.hasVanillaModel() ? -1 : 1;
          const aim = this.bowDraw > 0 || this.bowRecoil > 0 ? 1 : 0;
          const recoil = this.bowRecoil / 0.22;
          this.pose(this.arms[0], -sign * (1.4 + this.bowPitch) * aim + sign * recoil * 0.18, 0, -0.12 * aim);
          this.pose(this.arms[1], -sign * (1.35 + this.bowPitch) * aim, this.bowDraw * 0.45, 0.18 * aim);
          this.bowRig.rotation.x = sign * 1.4 * aim;
          const pull = this.bowDraw * 0.18;
          for (let i = 0; i < this.bowString.length; i++) {
            const string = this.bowString[i];
            string.position.z = -sign * pull / 2;
            string.rotation.x = (i ? -1 : 1) * sign * Math.atan2(pull, 0.3);
            string.scale.y = Math.hypot(0.3, pull) / 0.3;
          }
          if (this.nockedArrow) { this.nockedArrow.visible = this.bowDraw > 0; this.nockedArrow.position.z = sign * (0.2 - pull); }
        } else {
          const armSwing = swing * 0.55;
          this.pose(this.arms[0], -armSwing, 0, 0);
          this.pose(this.arms[1], armSwing, 0, 0);
        }
      }
    }
  }

  /**
   * Shared movement + physics (gravity, water, collisions, wall hops) and
   * walking animation. `speed` > 0 steers the body toward `this.yaw` at that
   * rate; 0 applies ground friction instead.
   */
  private moveAndAnimate(dt: number, world: World, player: THREE.Vector3, speed = 0): void {
    const b = this.body;
    const inWater = submerged(world, b.pos.x, b.pos.y + 0.1, b.pos.z);
    const inLava = world.peekBlock(Math.floor(b.pos.x), Math.floor(b.pos.y + 0.4), Math.floor(b.pos.z)) === B.LAVA;
    // Keep the search budget across brief surface/air transitions.
    this.shoreTimer = Math.max(0, this.shoreTimer - dt);
    if (inWater && this.type !== 'ghast' && this.kbTime <= 0) {
      if (this.shoreTimer <= 0) { this.shore = findShore(world, b); this.shoreTimer = 0.5; }
      if (this.shore) this.yaw = Math.atan2(this.shore.x - b.pos.x, this.shore.z - b.pos.z);
      speed = Math.max(speed, 1.6);
      this.walking = true;
    } else if (!inWater && b.onGround) { this.shore = null; }
    // 2.26: odrzut. Przez ~0,45 s mob leci i NIE steruje ruchem – inaczej
    // pościg natychmiast zjadał prędkość ciosu i „odepchnięcie” było
    // ledwo widoczne (zombie wracał na gracza w kilku klatkach).
    if (this.kbTime > 0) {
      this.kbTime = Math.max(0, this.kbTime - dt);
      const drag = Math.max(0, 1 - dt * (b.onGround ? 4.5 : 3.5));
      b.vel.x *= drag;
      b.vel.z *= drag;
    } else if (speed > 0) {
      const tx = Math.sin(this.yaw) * speed, tz = Math.cos(this.yaw) * speed;
      b.vel.x += (tx - b.vel.x) * Math.min(1, dt * 10);
      b.vel.z += (tz - b.vel.z) * Math.min(1, dt * 10);
    } else if (b.onGround) {
      b.vel.x *= Math.max(0, 1 - dt * 10);
      b.vel.z *= Math.max(0, 1 - dt * 10);
    }
    if (inWater || inLava) {
      // Do not erase a shore jump (or knockback) with the buoyancy speed cap.
      b.vel.y = inWater && b.vel.y > 2.5 ? b.vel.y - 12 * dt : Math.min(b.vel.y + 20 * dt, 2.5);
    } else {
      b.vel.y -= 28 * dt;
      if (b.vel.y < -40) b.vel.y = -40;
    }
    const wasWall = b.hitWall;
    stepBody(world, b, dt);
    if (this.type === 'spider' && !inWater && !inLava && (b.hitWall || wasWall) && this.walking) {
      // Spiders climb: a low ledge is a hop, a real wall is crawled up while the
      // player is above it (the body stays flush against the face, so rising is
      // free) – `climbing` keeps the crawl going between frames.
      // 2.22: sonda sięga od krawędzi pudełka, a nie od środka – pająk ma
      // 1,4 bloku szerokości i przy ścianie stał tuż przed nią, więc
      // 0,7-blokowa sonda trafiała w powietrze i nie zaczynał się wspinać.
      const reach = b.w / 2 + 0.35;
      const fx = Math.floor(b.pos.x + Math.sin(this.yaw) * reach), fz = Math.floor(b.pos.z + Math.cos(this.yaw) * reach);
      const hy = Math.floor(b.pos.y);
      const at = (dy: number) => IS_SOLID[world.peekBlock(fx, hy + dy, fz)];
      const wallFace = at(0); // the wall keeps going as long as its face is solid
      if (wallFace && player.y > b.pos.y + 1.2 && (b.onGround || this.climbing)) {
        b.vel.y = 3.6;
        this.climbing = true;
      } else if (b.onGround && at(1) && !at(2)) {
        b.vel.y = 6.5; // a single ledge is just a hop
        this.climbing = false;
      } else if (!wallFace) {
        this.climbing = false;
      }
    }
    // 2.27: stabilny chód przy przeszkodzie.
    //
    // Sonda sięga teraz od KRAWĘDZI ciała, a nie od środka. Przy szerokim
    // mieszkańcu (0,6 bloku) stary promień 0,8 bloku od środka przeskakiwał
    // płot, o który się opierał, więc kod „widział” powietrze i wykonywał
    // skok w miejscu. Skok i obrót mają też własny czas odnowienia: wcześniej
    // `vel.y = 8.2` oraz obrót o π/2 dokładały się w KAŻDEJ klatce, przez co
    // mieszkaniec podskakiwał i trząsł się przy ścianie.
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    this.turnCooldown = Math.max(0, this.turnCooldown - dt);
    if (inWater && this.shore && this.kbTime <= 0 && (b.hitWall || wasWall) && this.jumpCooldown <= 0 &&
        this.shore.y > b.pos.y && this.shore.y <= b.pos.y + 1.3 &&
        Math.hypot(this.shore.x - b.pos.x, this.shore.z - b.pos.z) < b.w / 2 + 1.1) {
      b.vel.y = 8.2;
      this.jumpCooldown = 0.65;
    }
    const reach = b.w / 2 + 0.3;
    const fx = Math.floor(b.pos.x + Math.sin(this.yaw) * reach);
    const fz = Math.floor(b.pos.z + Math.cos(this.yaw) * reach);
    const hy = Math.floor(b.pos.y);
    const front = world.peekBlock(fx, hy, fz);
    // Wanilia: mieszkaniec i żelazny golem nie skaczą – omijają przeszkodę.
    const canHop = this.type !== 'villager' && this.type !== 'wandering_trader' && this.type !== 'golem';
    // A climbing spider keeps its heading: it must not turn away mid-wall.
    if (!inWater && (b.hitWall || wasWall) && b.onGround && this.walking && !(this.type === 'spider' && this.climbing)) {
      if (!canHop) {
        // Mieszkaniec i golem nie skaczą – po prostu zawracają, i to łagodnie
        // (ok. 90–110°), żeby obrót nie wyglądał jak szarpnięcie.
        if (this.turnCooldown <= 0) {
          this.yaw += (Math.random() < 0.5 ? -1 : 1) * (Math.PI / 2 + Math.random() * 0.35);
          this.turnCooldown = 0.7;
        }
      } else if (front === B.FENCE || isDoor(front)) {
        if (this.turnCooldown <= 0) {
          this.yaw += Math.PI * (0.45 + Math.random() * 0.3);
          this.turnCooldown = 0.7;
        }
      } else if (IS_SOLID[front] && !IS_SOLID[world.peekBlock(fx, hy + 1, fz)] && !IS_SOLID[world.peekBlock(fx, hy + 2, fz)] && this.jumpCooldown <= 0) {
        // Tylko niski stopień (jeden blok) – i najwyżej raz na pół sekundy.
        b.vel.y = 8.2;
        this.jumpCooldown = 0.55;
      } else if (this.type !== 'zombie' && this.turnCooldown <= 0) {
        this.yaw += Math.PI / 2;
        this.turnCooldown = 0.7;
      }
    }
    // avoid walking into water / cliffs (passive mobs) – najwyżej raz na 0,8 s,
    // inaczej losowy obrót co klatkę wyglądał jak drżenie modelu.
    if (!inWater && this.type !== 'zombie' && this.type !== 'creeper' && this.type !== 'skeleton' && this.type !== 'bogged' && this.walking && b.onGround && this.turnCooldown <= 0) {
      const cfx = Math.floor(b.pos.x + Math.sin(this.yaw) * (b.w / 2 + 0.4));
      const cfz = Math.floor(b.pos.z + Math.cos(this.yaw) * (b.w / 2 + 0.4));
      const cfy = Math.floor(b.pos.y);
      const below = world.peekBlock(cfx, cfy - 1, cfz);
      const below2 = world.peekBlock(cfx, cfy - 2, cfz);
      if (isWater(below) || below === B.LAVA || (!IS_SOLID[below] && !IS_SOLID[below2])) {
        this.yaw += (Math.random() < 0.5 ? -1 : 1) * (Math.PI / 2 + Math.random() * 0.5);
        this.turnCooldown = 0.8;
      }
    }

    // animation (spiders scuttle faster, and fastest while climbing)
    const hs = Math.hypot(b.vel.x, b.vel.z);
    const gait = this.type === 'spider' ? (this.climbing ? 6.5 : 4.4) : 3.2;
    this.walkPhase += hs * dt * gait;
    const swing = Math.sin(this.walkPhase) * Math.min(1, hs / 1.5) * 0.7;
    this.animateLimbs(swing);
    this.group.position.copy(b.pos);
    // smooth rotation
    let diff = this.yaw - this.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.group.rotation.y += diff * smoothAlpha(dt, 8);

    // 2.18: głowa odwraca się w stronę gracza, gdy ten jest blisko – tak jak
    // w grze. Kąt jest ograniczony, żeby mob nie skręcał karku na plecy.
    //
    // 2.30: głowa patrzy też GÓRĄ/DÓŁ (waniliowy `LookControl` liczy `xRot`),
    // więc mob stojący pod graczem zadziera łeb, a nie patrzy w horyzont.
    // Do tego bezczynny mob rozgląda się co kilka sekund, zupełnie jak
    // zwierzę w grze – wcześniej głowa stała idealnie nieruchomo.
    let dip = 0;
    const dist = Math.hypot(player.x - b.pos.x, player.z - b.pos.z);
    if (this.headCanTurn && !this.dead && this.head) {
      const toPlayer = Math.atan2(player.x - b.pos.x, player.z - b.pos.z);
      let rel = toPlayer - this.group.rotation.y;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      // Przód modelu to lokalne −Z, a korzeń jest obrócony o π, więc kąt
      // głowy dodaje się do kąta ciała: głowa patrzy tam, gdzie `g + h`.
      // Wcześniej stało tu `-rel`, przez co golem (i każdy mob) odwracał
      // głowę dokładnie w drugą stronę.
      // Wanilia: głowa odchyla się od tułowia najwyżej o 75° (1,31 rad).
      const WATCH = 1.3;
      let wantYaw: number;
      let wantPitch: number;
      if (dist < 12) {
        wantYaw = Math.max(-WATCH, Math.min(WATCH, rel));
        // `player` to stopy gracza – patrzymy na jego oczy (1,62 bloku).
        const eyeY = player.y + 1.62;
        const headY = b.pos.y + this.body.h * 0.92;
        wantPitch = Math.max(-0.9, Math.min(0.9, Math.atan2(eyeY - headY, Math.max(0.35, dist))));
      } else {
        // Bezczynne rozglądanie się: nowy kierunek co 1,5–4 s, bez nerwowych
        // drgań (poprzedni cel obowiązuje do końca odliczania).
        this.lookTimer -= dt;
        if (this.lookTimer <= 0) {
          this.lookTimer = 1.5 + Math.random() * 3.5;
          this.lookYaw = (Math.random() - 0.5) * 0.9;
          this.lookPitch = (Math.random() - 0.5) * 0.26;
        }
        wantYaw = this.lookYaw;
        wantPitch = this.lookPitch;
      }
      // Szybsze, ale ciągle płynne obracanie (wanilia robi to co tick).
      const k = smoothAlpha(dt, 9);
      this.headYaw += (wantYaw - this.headYaw) * k;
      this.headPitch += (wantPitch - this.headPitch) * smoothAlpha(dt, 7);
    } else {
      const k = smoothAlpha(dt, 6);
      this.headYaw += (0 - this.headYaw) * k;
      this.headPitch += (0 - this.headPitch) * k;
    }

    // 2.21.1: wypas – głowa zjeżdża w dół i przechyla się do trawy
    // (waniliowe `getNeckAngle`/`getHeadAngle`), a potem wraca do góry.
    if (this.type === 'sheep' && this.head) {
      dip = this.grazing > 0 ? Math.sin(Math.PI * (1 - this.grazing)) : 0;
      this.head.position.y = this.headBaseY - dip * (9 / 16);
    }
    // 2.25: obrót głowy to baza z modelu + (wygładzony obrót w stronę gracza,
    // przechył przy wypasie) – żadna z tych wartości nie kasuje drugiej.
    // 2.30: pochylenie ma znak ujemny przy wypasie – dodatnie `rotation.x`
    // zadziera łeb do góry, więc owca „patrzyła w niebo”, skubiąc trawę.
    if (this.head) this.pose(this.head, this.headPitch - dip * 0.62, this.headYaw, 0);
  }

  /** Physical visibility shared by creeper sensing and ranged attacks. */
  hasLineOfSight(world: World, tx: number, ty: number, tz: number): boolean {
    const sx = this.body.pos.x, sy = this.body.pos.y + this.body.h * 0.85, sz = this.body.pos.z;
    return clearSegment(world, sx, sy, sz, tx, ty, tz);
  }

  // Ray-AABB intersection distance
  rayHit(o: THREE.Vector3, d: THREE.Vector3, maxDist: number): number | null {
    const b = this.body;
    const hw = b.w / 2 + 0.1;
    const min = [b.pos.x - hw, b.pos.y, b.pos.z - hw];
    const max = [b.pos.x + hw, b.pos.y + b.h, b.pos.z + hw];
    const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
    let tmin = 0, tmax = maxDist;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(dd[i]) < 1e-8) {
        if (oo[i] < min[i] || oo[i] > max[i]) return null;
      } else {
        let t1 = (min[i] - oo[i]) / dd[i], t2 = (max[i] - oo[i]) / dd[i];
        if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return null;
      }
    }
    return tmin;
  }

  dispose() {
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
    });
  }
}
