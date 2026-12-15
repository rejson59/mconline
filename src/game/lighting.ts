import { heldFieldGLSL } from './heldLightField';
import type { BiomeFieldUniforms } from './biomeMap';
import { T } from './blocks';
import * as THREE from 'three';

/**
 * BlockCraft 2.8.2 „Zdrowe drzewa” – model oświetlenia.
 *
 * Do 2.8 shader dzielił kolor wierzchołka przez „niebo”, więc **każde**
 * zacienienie (AO, ściany, korony drzew) było skracane do 1. Efekt: płaski,
 * „wyklejony” świat, a wieczorem drzewa i inne ciemne powierzchnie zlewały
 * się w czarne plamy.
 *
 * Teraz:
 *  - kolor wierzchołka to *zacienienie* (AO × kierunek ściany × ekspozycja
 *    na niebo), a nie „jasność do podzielenia”,
 *  - słońce świeci kierunkowo: każda ściana ma swój numer (`aFace`), a shader
 *    liczy `dot(ściana, kierunek słońca)`, więc światło naprawdę wędruje po
 *    świecie razem z porą dnia (ściany od słońca jaśnieją, przeciwne gasną),
 *  - światło bloku (pochodnie, lawa) dodaje ciepły, pomarańczowy blask,
 *  - trzymana pochodnia/latarnia oświetla okolicę (uniformy `uHeld*`),
 *  - noc ma podłogę jasności, więc da się grać bez pochodni, ale jaskinie
 *    i lasy nadal są wyraźnie ciemniejsze niż otwarte pole.
 *
 * Wartości liczbowe są zdublowane w GLSL-u poniżej; `lightFactor()` to ten sam
 * wzór w JavaScripcie, używany przez testy (żeby „czarne drzewa” nie wróciły).
 */

/** Zasięg światła trzymanego przedmiotu w blokach (uniform `uHeldRange`). */
export const HELD_RANGE = 14;
/** Maksymalny blask trzymanego źródła światła. */
export const HELD_POWER = 0.72;
/** Podłoga światła otoczenia – dzięki niej noc nie jest czarna. */
export const AMBIENT = 0.04;
/**
 * 2.8.2: „księżycówka”. Nocą otwarte niebo dostaje odrobinę światła więcej,
 * ale jaskinie (mała ekspozycja na niebo) zostają ciemne. Bez tego nocne
 * korony drzew zlewały się w czarne plamy.
 */
export const MOON_SKY = 0.10;
/** Jak mocno słońce rozjaśnia ścianę ustawioną prostopadle do niego. */
export const SUN_GAIN = 0.45;
/** Bazowy poziom światła nieba, zanim dojdzie słońce (1.0 = bez zmian). */
export const SKY_BASE = 0.75;

/**
 * Wzór z fragment shadera w wersji JS (testy + dokumentacja).
 *
 * @param skyAttr   atrybut `color.r` (zacienienie do kwadratu, 0–1)
 * @param blockAttr atrybut `aBlock` (światło bloku do kwadratu, 0–1)
 * @param uDay      jasność nieba (1 = południe, ~0.16 = noc)
 * @param held      światło trzymanego przedmiotu (0–HELD_POWER), po spadku
 * @param sun       udział słońca na tej ścianie (0–1), już po `dot()`
 */
export function lightFactor(skyAttr: number, blockAttr: number, uDay: number, held = 0, sun = 0): number {
  const shade = Math.sqrt(Math.max(skyAttr, 0));
  const sky = shade * Math.max(uDay, 0);
  const block = Math.sqrt(Math.max(blockAttr, 0));
  // Słońce działa tylko tam, gdzie blok widzi niebo (jaskinia go nie łapie)
  // i tylko na ścianach odwróconych w jego stronę.
  const sunFactor = Math.max(0, Math.min(1, sun)) * Math.min(1, sky * 4);
  // Słońce moduluje tylko światło NIEBA – blask pochodni świeci pełnią siły,
  // niezależnie od tego, czy blok widzi niebo.
  const lit = Math.max(sky * (SKY_BASE + SUN_GAIN * sunFactor), block) + Math.max(held, 0);
  const moon = shade * MOON_SKY * Math.max(0, 1 - Math.max(uDay, 0));
  return Math.min(2.4, lit + AMBIENT + moon);
}

/**
 * Spadek światła trzymanego przedmiotu z odległością (identyczny w GLSL-u).
 * Zwraca 0 poza zasięgiem, ~1 tuż przy graczu.
 */
export function heldFalloff(distance: number, strength: number, range = HELD_RANGE): number {
  if (strength <= 0 || range <= 0) return 0;
  const t = Math.max(0, Math.min(1, 1 - distance / range));
  return strength * Math.pow(t, 1.6);
}

/** Java-style light-map gamma: lift shadows without washing out full daylight. */
export function brightnessFactor(light: number, brightness: number): number {
  const low = Math.max(0, Math.min(1, light));
  return light + ((1 - Math.pow(1 - low, 4)) - low) * Math.max(0, Math.min(1, brightness));
}

export interface HeldLightState {
  /** Pozycja światła (zwykle oczy gracza) – współdzielona z uniformem. */
  pos: THREE.Vector3;
  /** 0 = brak źródła, 1 = pochodnia/latarnia; lekko migocze. */
  strength: number;
}

export interface SunState {
  /** Kierunek NA słońce (znormalizowany) – wspólny ze sceną. */
  dir: THREE.Vector3;
  /** 0 w nocy, 1 w południe. */
  power: number;
}

/**
 * Podpina model światła do materiału chunków.
 *
 * `opts.held` i `opts.sun` są opcjonalne (testy i narzędzia mogą tworzyć
 * materiał bez gracza). Woda dostaje dodatkowo falę (`aWave` + `uTime`).
 */
export function patchChunkMaterial(
  mat: THREE.MeshBasicMaterial,
  uDay: { value: number },
  opts: { heldField?: THREE.DataTexture; biome?: BiomeFieldUniforms; atlasRows?: number; water?: boolean; fire?: boolean; time?: { value: number }; held?: HeldLightState; remoteLights?: THREE.Vector4[]; sun?: SunState; brightness?: { value: number } } = {}
) {
  const water = !!opts.water, fire = !!opts.fire;
  const atlasRows = opts.atlasRows ?? 16;
  const uTime = opts.time ?? { value: 0 };
  const heldPos = opts.held?.pos ?? new THREE.Vector3(0, -1000, 0);
  const uHeldStrength = { value: 0 };
  if (opts.held?.strength !== undefined) uHeldStrength.value = opts.held.strength;
  const sunDir = { value: opts.sun?.dir ?? new THREE.Vector3(0.35, 1, 0.2).normalize() };
  const uSun = { value: opts.sun?.power ?? 1 };

  const uBrightness = opts.brightness ?? { value: 0 };
  mat.userData.uBrightness = uBrightness;
  mat.userData.uDay = uDay;
  mat.userData.uTime = uTime;
  mat.userData.uHeldStrength = uHeldStrength;
  mat.userData.uSun = uSun;
  mat.color.setRGB(1, 1, 1);
  mat.customProgramCacheKey = () => (opts.heldField ? 'voxel-held-1-' : '') + (water ? 'blockcraft-light-10-water' : fire ? 'blockcraft-light-9-fire' : 'blockcraft-light-8');
  mat.onBeforeCompile = (shader) => {
    if (opts.heldField) shader.uniforms.uHeldField = { value: opts.heldField };
    if (opts.biome) {
      shader.uniforms.uBiomeTex = { value: water ? opts.biome.water : opts.biome.foliage };
      shader.uniforms.uBiomeBounds = { value: opts.biome.bounds };
      shader.uniforms.uBiomeOn = opts.biome.enabled;
    }
    shader.uniforms.uBrightness = uBrightness;
    shader.uniforms.uDay = uDay;
    shader.uniforms.uRemoteLights = { value: opts.remoteLights ?? Array.from({ length: 4 }, () => new THREE.Vector4(0, -1000, 0, 0)) };
    shader.uniforms.uHeldPos = { value: heldPos };
    shader.uniforms.uHeldStrength = uHeldStrength;
    shader.uniforms.uHeldRange = { value: HELD_RANGE };
    shader.uniforms.uSunDir = sunDir;
    shader.uniforms.uSun = uSun;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aBlock;\nattribute float aFace;\n' +
          (water || fire ? 'attribute float aWave;\nuniform float uTime;\n' : '') +
          'varying float vBlock;\nvarying float vFace;\nvarying vec3 vWorldPos;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n\tvBlock = aBlock;\n\tvFace = aFace;' +
          (water
            ? '\n\tif (aWave > 0.5) {\n\t\tvec2 wp = (modelMatrix * vec4(transformed, 1.0)).xz;\n\t\ttransformed.y += sin(uTime * 1.3 + wp.x * 0.55 + wp.y * 0.38) * 0.018 + sin(uTime * 1.9 - wp.x * 0.31 + wp.y * 0.63) * 0.009;\n\t}'
            : '') +
          '\n\tvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    if (water || fire) shader.uniforms.uTime = uTime;
    if (fire) shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n#ifdef USE_MAP\nif (aWave > 1.5) {\nfloat frames = aWave > 2.5 ? 4.0 : 8.0;\nfloat rate = aWave > 3.5 ? 5.0 : (aWave > 2.5 ? 2.5 : 5.0);\nvMapUv.x += floor(mod(uTime * rate, frames)) / 16.0;\n}\n#endif');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${opts.heldField ? heldFieldGLSL : ''}
uniform float uDay;
uniform float uBrightness;
uniform vec4 uRemoteLights[4];
uniform vec3 uHeldPos;
uniform float uHeldStrength;
uniform float uHeldRange;
uniform vec3 uSunDir;
uniform float uSun;
varying float vBlock;
varying float vFace;
varying vec3 vWorldPos;
${opts.biome ? 'uniform sampler2D uBiomeTex;\nuniform vec3 uBiomeBounds;\nuniform float uBiomeOn;' : ''}

// 2.8.2: numer ściany (0..5) → jej normalna. Bez tablic, żeby działało
// na każdym sterowniku (WebGL1 i WebGL2).
vec3 faceNormal(float f) {
	if (f < 0.5) return vec3(-1.0, 0.0, 0.0);
	if (f < 1.5) return vec3(1.0, 0.0, 0.0);
	if (f < 2.5) return vec3(0.0, -1.0, 0.0);
	if (f < 3.5) return vec3(0.0, 1.0, 0.0);
	if (f < 4.5) return vec3(0.0, 0.0, -1.0);
	return vec3(0.0, 0.0, 1.0);
}`
      )
      .replace(
        // 2.8.1: świadomie *nie* wstawiamy `#include <color_fragment>`.
        // Ten fragment robi `diffuseColor *= vColor`, a vColor to już
        // zacienienie do kwadratu – po dodaniu naszego światła cień byłby
        // liczony podwójnie (shade³) i las wracałby do czerni.
        '#include <color_fragment>',
        `{
		// vColor to zacienienie do kwadratu: pierwiastek wraca do liniowej skali.
		float shade = sqrt(max(vColor.r, 0.0));
		float sky = shade * max(uDay, 0.0);
		float block = sqrt(max(vBlock, 0.0));

		// Trzymana pochodnia/latarnia – łagodny spadek z odległością.
		float held = 0.0;
		if (uHeldStrength > 0.001) {
			float d = distance(vWorldPos, uHeldPos);
			float t = clamp(1.0 - d / uHeldRange, 0.0, 1.0);
			held = uHeldStrength * ${opts.heldField ? 'min(pow(t, 1.6), heldVisibility(vWorldPos + faceNormal(vFace) * 0.02, uHeldPos, 0.0))' : 'pow(t, 1.6)'};
		}

        for (int i = 0; i < 4; i++) {
          if (uRemoteLights[i].w > 0.001) {
            float t = clamp(1.0 - distance(vWorldPos, uRemoteLights[i].xyz) / uHeldRange, 0.0, 1.0);
            held = max(held, uRemoteLights[i].w * ${opts.heldField ? 'min(pow(t, 1.6), heldVisibility(vWorldPos + faceNormal(vFace) * 0.02, uRemoteLights[i].xyz, float(i + 1)))' : 'pow(t, 1.6)'});
          }
        }
		// Słońce: ściany zwrócone do niego jaśnieją, odwrotne zostają w cieniu.
		// sky * 4 sprawia, że jaskinia (sky ≈ 0.04) nie łapie światła dziennego.
		float ndl = max(dot(faceNormal(vFace), uSunDir), 0.0);
		float sun = ndl * uSun * clamp(sky * 4.0, 0.0, 1.0);

		// Słońce moduluje tylko światło nieba – pochodnia świeci pełnią siły.
		float lit = max(sky * (${SKY_BASE.toFixed(2)} + ${SUN_GAIN.toFixed(2)} * sun), block) + held;
		// 2.8.2: księżycówka – nocą otwarte niebo jaśniejsze, jaskinie bez zmian.
		float moon = shade * ${MOON_SKY.toFixed(2)} * max(0.0, 1.0 - max(uDay, 0.0));
		// Ciepły odcień światła bloków i trzymanego przedmiotu; słońce lekko złoci.
		float warm = clamp(block + held - sky, 0.0, 1.0);
		vec3 tint = mix(vec3(1.0), vec3(1.06, 0.86, 0.62), warm * 0.85);
		tint = mix(tint, vec3(1.06, 1.0, 0.9), sun * 0.45);
		float baseLight = min(lit + ${AMBIENT.toFixed(3)} + moon, 2.4);
        float low = clamp(baseLight, 0.0, 1.0);
        float gammaLight = baseLight + ((1.0 - pow(1.0 - low, 4.0)) - low) * clamp(uBrightness, 0.0, 1.0);
        vec3 biomeTint = vec3(1.0);
        ${opts.biome ? (water ? `
        if (uBiomeOn > 0.5) {
          vec2 buv = clamp((vWorldPos.xz - uBiomeBounds.xy) * uBiomeBounds.z, vec2(0.008), vec2(0.992));
          biomeTint = texture2D(uBiomeTex, buv).rgb * 2.0;
        }` : `
        #ifdef USE_MAP
        if (uBiomeOn > 0.5) {
          float bCol = floor(clamp(vMapUv.x, 0.0, 0.9999) * 16.0);
          float bRow = floor(clamp(1.0 - vMapUv.y, 0.0, 0.9999) * ${atlasRows.toFixed(1)});
          float bTile = bRow * 16.0 + bCol;
          if (abs(bTile - ${T.grass_top.toFixed(1)}) < 0.5 || abs(bTile - ${T.leaves.toFixed(1)}) < 0.5 || abs(bTile - ${T.tallgrass.toFixed(1)}) < 0.5 || abs(bTile - ${T.birch_leaves.toFixed(1)}) < 0.5 || abs(bTile - ${T.acacia_leaves.toFixed(1)}) < 0.5 || abs(bTile - ${T.jungle_leaves.toFixed(1)}) < 0.5) {
            vec2 buv = clamp((vWorldPos.xz - uBiomeBounds.xy) * uBiomeBounds.z, vec2(0.008), vec2(0.992));
            biomeTint = texture2D(uBiomeTex, buv).rgb * 2.0;
          }
        }
        #endif`) : ''}
        vec3 lightColor = tint * gammaLight * biomeTint;
		diffuseColor.rgb *= lightColor;
	}`
      );
    if(water)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
      float facing=abs(dot(normalize(cameraPosition-vWorldPos),vec3(0.0,1.0,0.0)));
      float fresnel=pow(1.0-clamp(facing,0.0,1.0),5.0);
      vec3 reflectedSky=mix(vec3(0.025,0.04,0.075),vec3(0.42,0.65,0.85),clamp(uDay,0.0,1.0));
      outgoingLight=mix(outgoingLight,reflectedSky,fresnel*0.38);
      diffuseColor.a=clamp(diffuseColor.a+fresnel*0.18,0.0,0.94);
      #include <opaque_fragment>`);
  };
}
