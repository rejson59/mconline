import { effectIconOpacity, compareEffectIcons } from '../game/statusEffects';
import { DEFAULT_SETTINGS, type Settings } from '../utils/settings';
import { useJavaScale } from '../utils/guiScale';
import { useEffect, useRef, useState } from 'react';
import type { HUDState } from '../game/engine';
import { I, displayName, durabilityMax } from '../game/items';
import { GAME_RELEASE_NAME, GAME_VERSION } from '../utils/version';
import { SkinHead } from './SkinPicker';
import { iconForStack } from '../game/itemIcons';
import { airSprite, armorSprite, foodSprite, guiSprite, heartSprite } from '../game/art/uiSprites';

const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
const BUBBLE = ['.XXX.', 'X..XX', 'X.XXX', 'XXXXX', '.XXX.'];

const outline = 'drop-shadow(1px 0 0 #000) drop-shadow(-1px 0 0 #000) drop-shadow(0 1px 0 #000) drop-shadow(0 -1px 0 #000)';

/**
 * 2.18: serca, głód i powietrze rysujemy grafiką z paczki (`gui/sprites/hud`).
 * Gdyby jej zabrakło (starszy build), zostaje pikselowy rysunek SVG.
 */
function PackIcon({ src, size, alt = '' }: { src: string | null; size: number; alt?: string }) {
  if (!src) return null;
  return <img src={src} width={size} height={size} className="pixelated" alt={alt} draggable={false} />;
}

function Heart({ fill, golden = false }: { fill: 0 | 1 | 2; golden?: boolean }) {
  const src = golden ? guiSprite(fill === 2 ? 'heart_absorbing_full' : 'heart_absorbing_half') : heartSprite(fill);
  if (src) {
    return (
      <span style={{ filter: outline, display: 'inline-flex', backgroundImage: `url(${heartSprite(0)})`, backgroundSize: '100% 100%' }}>
        <PackIcon src={src} size={18} />
      </span>
    );
  }
  return (
    <svg width={18} height={16} viewBox="0 0 7 6" style={{ filter: outline }} shapeRendering="crispEdges">
      {HEART.flatMap((row, y) =>
        row.split('').map((c, x) => {
          if (c !== 'X') return null;
          let color = '#3b0a0a';
          if (fill === 2 || (fill === 1 && x < 4)) color = y === 1 && x === 1 ? '#ffb0b0' : '#d91616';
          return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={color} />;
        })
      )}
    </svg>
  );
}

function Bubble({ pop }: { pop: boolean }) {
  const src = airSprite(pop);
  if (src) return <PackIcon src={src} size={16} />;
  return (
    <svg width={16} height={16} viewBox="0 0 5 5" style={{ filter: outline, opacity: pop ? 0.25 : 1 }} shapeRendering="crispEdges">
      {BUBBLE.flatMap((row, y) =>
        row.split('').map((c, x) =>
          c === 'X' ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#3a8ee6" /> : null
        )
      )}
      <rect x={1} y={1} width={1} height={1} fill="#fff" />
    </svg>
  );
}

function Drumstick({ fill }: { fill: 0 | 1 | 2 }) {
  const src = foodSprite(fill);
  if (src) {
    return (
      <span style={{ filter: outline, display: 'inline-flex' }}>
        <PackIcon src={src} size={18} />
      </span>
    );
  }
  const meat = fill === 0 ? '#4a2a12' : '#c47a32';
  const bone = fill === 0 ? '#3a3a3a' : '#f2efe6';
  return (
    <svg width={18} height={16} viewBox="0 0 8 7" style={{ filter: outline }} shapeRendering="crispEdges">
      <rect x={1} y={1} width={4} height={3} fill={meat} />
      <rect x={1} y={1} width={1} height={1} fill={fill ? '#f0c090' : meat} />
      <rect x={4} y={3} width={3} height={1} fill={bone} />
      <rect x={5} y={4} width={2} height={2} fill={bone} />
      {fill === 1 && <rect x={3} y={1} width={2} height={3} fill="#4a2a12" />}
    </svg>
  );
}

export function Hotbar({ hud, icons, onSelect, onSwapHands }: { hud: HUDState; icons: Record<number, string>; onSelect?: (i: number) => void; onSwapHands?: () => void }) {
  return <div className="java-hotbar" style={{ position: 'relative', width: 182, height: 22, backgroundImage: `url(${guiSprite('hotbar')})`, backgroundSize: '100% 100%', imageRendering: 'pixelated' }}>
    <img alt="" src={guiSprite('hotbar_selection')!} style={{ position: 'absolute', left: hud.selected * 20 - 1, top: -1, width: 24, height: 23, imageRendering: 'pixelated' }} />
    {hud.attackIndicator === 'hotbar' && <AttackIndicator location="hotbar" progress={hud.attackProgress} />}
    {hud.offhand && <button type="button" aria-label="Druga ręka — zamień ręce (F)" onClick={onSwapHands} onPointerDown={e => e.stopPropagation()} style={{ position: 'absolute', left: -29, top: -1, width: 29, height: 24, border: 0, background: `url(${guiSprite('hotbar_offhand')}) center/100% 100%`, pointerEvents: 'auto' }}><img src={iconForStack(icons, hud.offhand)} alt="" width={16} height={16} className="pixelated" />{hud.offhand.count > 1 && <span className="java-count">{hud.offhand.count}</span>}</button>}
    {hud.hotbar.map((s, i) => <div key={i} aria-current={i === hud.selected ? 'true' : undefined} className="java-hotbar-slot" onPointerDown={onSelect ? e => { e.stopPropagation(); onSelect(i); } : undefined} style={{ position: 'absolute', left: 3 + i * 20, top: 3, width: 16, height: 16, pointerEvents: onSelect ? 'auto' : undefined }}>
      {s && <img src={iconForStack(icons, s)} alt="" width={16} height={16} className="pixelated" />}{s && s.count > 1 && <span className="java-count">{s.count}</span>}
      {s?.ench && <span className="ench-glint" />}
      {s?.dur !== undefined && s.dur < durabilityMax(s.id) && <span className="dur-bar" style={{ height: 2, left: 1, right: 2, bottom: 1 }}><i style={{ width: `${s.dur / durabilityMax(s.id) * 100}%`, background: '#3dba3d' }} /></span>}
    </div>)}
  </div>;
}

/** Original Java HUD sprites, cropped rather than stretched to show charge. */
export function AttackIndicator({ progress = 1, location }: { progress?: number; location: 'crosshair'|'hotbar' }) {
  const value = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 1;
  if (value >= 1) return null;
  const hotbar = location === 'hotbar', w = hotbar ? 18 : 16, h = hotbar ? 18 : 4;
  const fill = Math.floor(value * (hotbar ? 19 : 17));
  return <div data-java-attack={location} role="img" aria-label={`Siła ataku: ${Math.round(value*100)}%`} style={{position:'absolute',width:w,height:h,left:hotbar ? 188 : -8,top:hotbar ? 2 : 9,backgroundImage:`url(${guiSprite(`${location}_attack_indicator_background`)})`,backgroundSize:`${w}px ${h}px`,imageRendering:'pixelated'}}>
    <div data-java-attack-fill={fill} style={{position:'absolute',left:0,bottom:0,width:hotbar?w:fill,height:hotbar?fill:h,backgroundImage:`url(${guiSprite(`${location}_attack_indicator_progress`)})`,backgroundSize:`${w}px ${h}px`,backgroundPosition:hotbar?'left bottom':'left top'}} />
  </div>;
}

function JavaVitals({ hud, icons, onSelect, onSwapHands }: { hud: HUDState; icons: Record<number, string>; onSelect?: (i: number) => void; onSwapHands?: () => void }) {
  const scale = useJavaScale();
  const absorption = Math.max(0, Math.min(8, hud.absorption ?? 0));
  return <div className="java-vitals" style={{ position: 'absolute', bottom: 'env(safe-area-inset-bottom,0px)', left: '50%', width: 182, height: 60, transform: `translateX(-50%) scale(${scale})`, transformOrigin: 'bottom center', imageRendering: 'pixelated' }}>
    {hud.mode === 'survival' && <>
      <div data-java-health style={{ position: 'absolute', top: 21, left: 0, display: 'flex', width: 81 }}>{Array.from({ length: 10 }, (_, i) => <Heart key={i} fill={Math.ceil(hud.health) - i * 2 >= 2 ? 2 : Math.ceil(hud.health) - i * 2 >= 1 ? 1 : 0} />)}</div>
      {absorption > 0 && <div data-java-absorption style={{ position: 'absolute', top: 11, left: 0, display: 'flex', width: 81 }}>{Array.from({ length: Math.ceil(absorption / 2) }, (_, i) => <Heart key={i} golden fill={Math.ceil(absorption) - i * 2 >= 2 ? 2 : 1} />)}</div>}
      <div data-java-food style={{ position: 'absolute', top: 21, right: 0, display: 'flex', flexDirection: 'row-reverse', width: 81 }}>{Array.from({ length: 10 }, (_, i) => <Drumstick key={i} fill={hud.hunger - i * 2 >= 2 ? 2 : hud.hunger - i * 2 >= 1 ? 1 : 0} />)}</div>
      {hud.armorPoints > 0 && <div data-java-armor style={{ position: 'absolute', top: absorption > 0 ? 1 : 11, left: 0, display: 'flex' }}>{Array.from({ length: 10 }, (_, i) => <img key={i} alt="" src={armorSprite(hud.armorPoints - i * 2 >= 2 ? 2 : hud.armorPoints - i * 2 >= 1 ? 1 : 0)!} width={9} height={9} style={{ marginRight: -1 }} />)}</div>}
      {(hud.underwater || hud.air < hud.maxAir) && <div data-java-air style={{ position: 'absolute', right: 0, top: 11, display: 'flex', flexDirection: 'row-reverse' }}>{Array.from({ length: Math.min(10, Math.ceil(hud.air / hud.maxAir * 10)) }, (_, i) => <Bubble key={i} pop={false} />)}</div>}
      <div data-java-xp style={{ position: 'absolute', top: 31, width: 182, height: 5, backgroundImage: `url(${guiSprite('exp_background')})`, backgroundSize: '182px 5px' }}><div style={{ width: `${Math.max(0, Math.min(1, hud.xpFrac)) * 100}%`, height: 5, backgroundImage: `url(${guiSprite('exp_progress')})`, backgroundSize: '182px 5px' }} /></div>
      {hud.level > 0 && <span style={{ position: 'absolute', top: 21, left: '50%', transform: 'translateX(-50%)', color: '#80ff20', fontSize: 8, lineHeight: '9px', textShadow: '1px 0 #000,-1px 0 #000,0 1px #000,0 -1px #000' }}>{hud.level}</span>}
    </>}
    <div style={{ position: 'absolute', top: 38 }}><Hotbar hud={hud} icons={icons} onSelect={onSelect} onSwapHands={onSwapHands} /></div>
  </div>;
}

export default function HUD({ hud, chatSettings = DEFAULT_SETTINGS, chatOpen = false, icons, minimap, touchControls, onSelectSlot, onSwapHands, onTpaAccept, onTpaDeny }: {
  hud: HUDState;
  chatSettings?: Pick<Settings, 'chatVisible'|'chatOpacity'|'chatBackground'|'chatWidth'|'chatScale'|'chatLines'>;
  chatOpen?: boolean;
  icons: Record<number, string>;
  minimap?: HTMLCanvasElement | null;
  touchControls?: boolean;
  onSelectSlot?: (i: number) => void;
  onSwapHands?: () => void;
  /** 2.19: przyciski zgody na teleportację (działają też na telefonie). */
  onTpaAccept?: () => void;
  onTpaDeny?: () => void;
}) {
  const scale = useJavaScale();
  const [label, setLabel] = useState<{ text: string; key: number } | null>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const sel = hud.hotbar[hud.selected];
  const selId = sel ? sel.id : -1;

  useEffect(() => {
    if (selId < 0) { setLabel(null); return; }
    setLabel({ text: sel?.name || displayName(selId), key: Date.now() });
    const t = setTimeout(() => setLabel(null), 2600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selId, hud.selected]);

  useEffect(() => {
    const dst = mapRef.current;
    if (!dst || !minimap || !hud.minimap) return;
    const ctx = dst.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(minimap, 0, 0, dst.width, dst.height);
  }, [minimap, hud.minimap, hud.pos?.[0], hud.pos?.[2], hud.facing]);

  const [tabList, setTabList] = useState(false);
  useEffect(() => {
    if (!hud.locked) setTabList(false);
    const key = (e: KeyboardEvent) => { if (e.code !== 'Tab' || !hud.locked) return; e.preventDefault(); setTabList(e.type === 'keydown'); };
    const clear = () => setTabList(false);
    window.addEventListener('keydown', key); window.addEventListener('keyup', key); window.addEventListener('blur', clear);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); window.removeEventListener('blur', clear); };
  }, [hud.locked]);

  const hours = Math.floor(((hud.time * 24 + 6) % 24));
  const mins = Math.floor(((hud.time * 24 * 60) % 60));

  if (hud.hideHud) return null;

  const weatherLabel = hud.weather === 'thunder' ? 'burza' : hud.weather === 'rain' ? 'deszcz' : 'jasno';
  const cameraLabel = hud.cameraMode === 1 ? '3. osoba (tył)' : hud.cameraMode === 2 ? '3. osoba (przód)' : '1. osoba';

  return (
    <div className="pointer-events-none absolute inset-0 z-30 select-none">
      {(hud.effects?.length ?? 0) > 0 && <div data-java-effects style={{ position: 'absolute', right: scale, top: scale, display: 'flex', flexDirection: 'row-reverse', gap: 1, transform: `scale(${scale})`, transformOrigin: 'top right', imageRendering: 'pixelated' }}>
        {hud.effects.filter(effect => !!guiSprite(`effect_${effect.id}`)).slice().sort(compareEffectIcons).map(effect => <div key={effect.id} data-effect={effect.id} aria-label={`${effect.name}: ${Math.ceil(effect.left)} s`} style={{ width: 24, height: 24, position: 'relative', backgroundImage: `url(${guiSprite('effect_background')})`, backgroundSize: '100% 100%' }}>
          <img alt={effect.name} src={guiSprite(`effect_${effect.id}`)!} width={18} height={18} draggable={false} style={{ position: 'absolute', left: 3, top: 3, opacity: effectIconOpacity(effect.left) }} />
        </div>)}
      </div>}
      {/* overlays */}
      {hud.underwater && <div className="absolute inset-0" style={{ background: 'rgba(20,60,160,0.35)' }} />}
      {hud.inLava && <div className="absolute inset-0" style={{ background: 'rgba(230,90,10,0.6)' }} />}
      {/* 2.3: przy lornetcie celownik znika, a ramka zasłania kąty widzenia */}
      {hud.zoom && (
        <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 34%, rgba(0,0,0,0.85) 72%)' }} />
      )}

      {/* 2.19: prośba o teleportację – duże przyciski, żeby dało się zgodzić
          jednym dotknięciem także na telefonie. */}
      {hud.tpa && (
        <div className="pointer-events-auto absolute left-1/2 top-[22%] z-40 w-[min(420px,calc(100vw-24px))] -translate-x-1/2 border-2 border-black bg-[#2b2b2b]/95 p-3 text-center shadow-[0_8px_24px_rgba(0,0,0,0.55)]">
          <div className="mc-text text-sm text-yellow-200">{hud.tpa.name} prosi o teleportację do Ciebie</div>
          <div className="mt-1 text-[11px] leading-snug text-white/60">Po zgodzie pojawi się obok Ciebie tam, gdzie właśnie stoisz.</div>
          <div className="mt-2 flex justify-center gap-2">
            <button type="button" className="mc-btn mc-btn-primary !w-auto !px-4 !py-2 !text-[14px]" onClick={onTpaAccept}>
              ✔ Przyjmij
            </button>
            <button type="button" className="mc-btn !w-auto !px-4 !py-2 !text-[14px]" onClick={onTpaDeny}>
              ✖ Odmów
            </button>
          </div>
        </div>
      )}
      {hud.tpaSent && (
        <div className="absolute left-1/2 top-[16%] -translate-x-1/2 border border-white/10 bg-black/55 px-3 py-1 text-[12px] text-white/80">
          Czekam na zgodę: {hud.tpaSent.name}… <span className="opacity-60">(/tpaccept u niego)</span>
        </div>
      )}

      {/* crosshair – 2.18: obrazek z paczki, z pikselowym fallbackiem */}
      {!hud.zoom && guiSprite('crosshair') && (
        <img
          src={guiSprite('crosshair')!}
          width={15 * scale}
          height={15 * scale}
          className="pixelated absolute left-1/2 top-1/2"
          style={{ transform: 'translate(-50%,-50%)', mixBlendMode: 'difference' }}
          alt=""
          draggable={false}
          aria-hidden="true"
        />
      )}
      {!hud.zoom && !guiSprite('crosshair') && (
        <div className="absolute left-1/2 top-1/2" style={{ transform: 'translate(-50%,-50%)' }} aria-hidden="true">
          <div style={{ position: 'absolute', left: -10, top: -2.5, width: 20, height: 5, background: 'rgba(0,0,0,0.55)' }} />
          <div style={{ position: 'absolute', left: -2.5, top: -10, width: 5, height: 20, background: 'rgba(0,0,0,0.55)' }} />
          <div style={{ position: 'absolute', left: -9, top: -1.5, width: 18, height: 3, background: '#fff', boxShadow: '0 0 3px rgba(0,0,0,0.5)' }} />
          <div style={{ position: 'absolute', left: -1.5, top: -9, width: 3, height: 18, background: '#fff', boxShadow: '0 0 3px rgba(0,0,0,0.5)' }} />
          <div style={{ position: 'absolute', left: -1, top: -1, width: 2, height: 2, background: 'rgba(255,255,255,0.85)' }} />
        </div>
      )}

      {!hud.zoom && !hud.debug && (hud.attackIndicator ?? 'crosshair') === 'crosshair' && <div style={{position:'absolute',left:'50%',top:'50%',transform:`scale(${scale})`,transformOrigin:'top left'}}><AttackIndicator location="crosshair" progress={hud.attackProgress} /></div>}

      {/* 2.3: stan wędkarstwa nad celownikiem (2.5: treść wg wersji sterowania) */}
      {touchControls && hud.fishing && hud.fishing !== 'idle' && (
        <div className="absolute left-1/2 top-[58%] -translate-x-1/2 px-2 py-0.5 text-sm mc-text" style={{ background: 'rgba(0,0,0,0.45)' }}>
          {hud.fishing === 'bite' ? (touchControls ? '🎣 Brań! Dotknij, aby zaciągnąć' : '🎣 Brań! Kliknij, aby zaciągnąć') : hud.fishing === 'waiting' ? '🎣 Przynęta czeka…' : '🎣 Przynęta leci…'}
        </div>
      )}

      {/* 2.2: aktywny punkt podróży — strzałka obraca się względem kierunku patrzenia. */}
      {hud.waypoint && !hud.debug && (
        <div className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 border border-black bg-black/60 px-3 py-1 text-sm mc-text">
          <span className="inline-block text-lg text-yellow-300" style={{ transform: `rotate(${hud.waypoint.bearing}rad)` }}>↑</span>
          <span className="max-w-[45vw] truncate text-yellow-100">{hud.waypoint.name}</span>
          <span className="whitespace-nowrap text-white/80">{Math.round(hud.waypoint.distance)} m · {hud.waypoint.direction}</span>
        </div>
      )}

      {/* Tabliczka aktualnej działki (nazwa, właściciel, uprawnienia) */}
      {hud.plot && !hud.debug && !tabList && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 px-2.5 py-1 text-center text-xs mc-text ${hud.waypoint ? 'top-14' : 'top-3'}`}
          style={{
            background: 'rgba(34, 24, 14, 0.84)',
            border: `2px solid ${
              hud.plot.role === 'owner' ? '#55ff55' : hud.plot.role === 'trusted' ? '#55ffff' : '#d49a45'
            }`,
            boxShadow: 'inset 0 0 0 1px rgba(156,120,72,0.55), 0 2px 6px rgba(0,0,0,0.65)',
          }}
        >
          <div className="font-semibold leading-tight text-yellow-200">{hud.plot.title}</div>
          <div className="mt-0.5 flex items-center justify-center gap-2 text-[11px] leading-tight text-white/90">
            <span>Właściciel: {hud.plot.owner}</span>
            <span
              className="px-1"
              style={{
                background:
                  hud.plot.role === 'owner'
                    ? 'rgba(30,90,30,0.85)'
                    : hud.plot.role === 'trusted'
                      ? 'rgba(20,80,95,0.85)'
                      : 'rgba(95,60,15,0.85)',
                color:
                  hud.plot.role === 'owner' ? '#80ff80' : hud.plot.role === 'trusted' ? '#80ffff' : '#ffd27d',
              }}
            >
              {hud.plot.role === 'owner' ? 'Twoja' : hud.plot.role === 'trusted' ? 'Uprawnienia' : 'Chroniona'}
            </span>
            {hud.plot.membersCount > 0 && (
              <span className="text-sky-200/90">+{hud.plot.membersCount} upr.</span>
            )}
          </div>
        </div>
      )}

      {/* wskazówka o istocie pod celownikiem (1.6) */}
      {hud.mobHint && touchControls && !hud.debug && (
        <div className="absolute left-1/2 top-[54%] -translate-x-1/2 px-2 py-0.5 text-sm mc-text" style={{ background: 'rgba(0,0,0,0.45)' }}>
          {hud.mobHint}
        </div>
      )}

      {/* debug (Java F3 dual-column layout) */}
      {hud.debug ? (
        <>
          <div className="absolute left-2 top-2 space-y-0.5 text-[14px] leading-tight">
            {[
              `Minecraft Java 1.20.4 — przeglądarka ${GAME_VERSION} „${GAME_RELEASE_NAME}” (${hud.fps} fps, skala ${Math.round(hud.resScale * 100)}%, ${hud.drawCalls} kresleń)`,
              `XYZ: ${hud.pos[0].toFixed(2)} / ${hud.pos[1].toFixed(2)} / ${hud.pos[2].toFixed(2)}`,
              `Blok: ${Math.floor(hud.pos[0])} ${Math.floor(hud.pos[1])} ${Math.floor(hud.pos[2])}  ·  Chunk: ${Math.floor(hud.pos[0] / 16)} ${Math.floor(hud.pos[2] / 16)} (${hud.chunks} zał.)`,
              `Kierunek: ${hud.facing}  ·  Kamera (F5): ${cameraLabel}`,
              `Biom: ${hud.biome}  ·  Światło: niebo ${hud.skyLight ?? '-'} / blok ${hud.blockLight ?? '-'}`,
              `Czas: dzień ${hud.day}, ${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}  ·  Pogoda: ${weatherLabel}`,
              `Tryb: ${hud.mode === 'creative' ? 'Kreatywny' : 'Przetrwanie'}${hud.flying ? ' (lot)' : ''}${hud.sprinting ? ' sprint' : ''} · ${hud.touch ? 'dotyk' : 'PC'}`,
              `Głód: ${hud.hunger.toFixed(1)}  ·  Poziom: ${hud.level} (${Math.round(hud.xpFrac * 100)}%)  ·  Pancerz: ${hud.armorPoints} pkt`,
              `Świat: ${hud.worldName} (${hud.worldType === 'flat' ? 'płaski' : 'normalny'})  ·  Ziarno: ${hud.seed}`,
            ].map((l, i) => (
              <div key={i} className="w-fit px-1" style={{ background: 'rgba(0,0,0,0.48)' }}>
                {l}
              </div>
            ))}
          </div>
          <div className="absolute right-2 top-2 hidden flex-col items-end space-y-0.5 text-[14px] leading-tight sm:flex">
            {[
              `Jakość: ${hud.perf} · LOD: ${hud.lodRange > 0 ? `${hud.lodRange} bloków` : 'wyłączony'}`,
              ...(hud.frameTimes?.samples ? [`Klatki: p50 ${hud.frameTimes.medianMs.toFixed(1)} ms · p95 ${hud.frameTimes.p95Ms.toFixed(1)} · p99 ${hud.frameTimes.p99Ms.toFixed(1)} · max ${hud.frameTimes.maxMs.toFixed(1)} · 1% low ${Math.round(hud.frameTimes.low1Fps)} FPS`] : []),
              ...(hud.chunkWork ? [`Chunki (wątek gry): ${hud.chunkWork.attempts} prac · ${hud.chunkWork.ms.toFixed(1)} ms / budżet ${hud.chunkWork.budgetMs.toFixed(1)} ms (pojedynczy chunk jest niepodzielny)`] : []),
              ...(hud.mesher ? [`Mesher: ${hud.mesher.state === 'sync' ? 'zapasowy synchroniczny' : hud.mesher.state === 'busy' ? 'worker pracuje' : 'worker gotowy'} · gotowe ${hud.mesher.completed} · nieaktualne ${hud.mesher.discarded}`, `Ostatni mesh: worker ${hud.mesher.workerMs.toFixed(1)} ms · snapshot ${hud.mesher.snapshotMs.toFixed(1)} ms · razem ${hud.mesher.latencyMs.toFixed(1)} ms`] : []),
              `Patrzy na: ${hud.target}`,
              `Moby: ${hud.mobs}  ·  Wioska: ${hud.village ?? 'brak'} (wymiany: ${hud.trades})`,
              ...(hud.plot ? [`Działka: ${hud.plot.title} (${hud.plot.owner})`] : []),
              'F1 HUD · F2 zrzut · F3 debug · F5 kamera',
            ].map((l, i) => (
              <div key={i} className="w-fit px-1" style={{ background: 'rgba(0,0,0,0.48)' }}>
                {l}
              </div>
            ))}
          </div>
        </>
      ) : hud.showFps ? (
        <div className="absolute left-2 top-2 px-1.5 py-0.5 text-[13px] leading-tight mc-text" style={{ background: 'rgba(0,0,0,0.45)' }}>
          <div>{hud.fps} FPS{hud.resScale < 1 ? ` · skala ${Math.round(hud.resScale * 100)}%` : ''}{hud.perf !== 'pełny' ? ` · ${hud.perf}` : ''}</div>
          <div className="opacity-70">chunki: {hud.chunks} · kresl.: {hud.drawCalls}</div>
        </div>
      ) : null}

      {hud.toast && <div className="java-advancement" style={{ position:'absolute',right:0,top:0,width:160,height:32,transform:`scale(${scale})`,transformOrigin:'top right',backgroundImage:`url(${guiSprite('toast_advancement')})`,backgroundSize:'100% 100%',imageRendering:'pixelated',fontSize:8,lineHeight:'9px',textShadow:'1px 1px #3f3f3f' }} title={hud.toast.text}>
        <img src={icons[I.BOOK]} width={16} height={16} alt="" style={{position:'absolute',left:8,top:8}} />
        <span style={{position:'absolute',left:30,top:7,color:'#ffff55'}}>Postęp osiągnięty!</span><span style={{position:'absolute',left:30,top:18,maxWidth:126,whiteSpace:'nowrap',overflow:'hidden'}}>{hud.toast.title}</span>
      </div>}
      {(hud.players?.length ?? 0) > 0 && hud.locked && tabList && <div className="java-player-list" style={{position:'absolute',left:'50%',top:10*scale,transform:`translateX(-50%) scale(${scale})`,transformOrigin:'top center',background:'#0008',padding:1,fontSize:8,lineHeight:'9px',display:'grid',gridAutoFlow:'column',gridTemplateRows:`repeat(${Math.min(20,hud.players!.length)},10px)`,gap:'0 4px'}}>
        {hud.players!.map(p => <div key={p.id} style={{width:140,display:'flex',alignItems:'center',gap:2,background:'#ffffff18',padding:'0 1px',whiteSpace:'nowrap'}}>
          <SkinHead skin={p.skin || 'steve'} size={8} /><span style={{flex:1,overflow:'hidden'}}>{p.name}</span>
          <span aria-label={`Ping: ${p.ping} ms`} title={`${p.ping} ms`} style={{display:'flex',alignItems:'end',gap:1,height:7}}>{[2,3,4,5,6].map((h,i)=><i key={i} style={{width:1,height:h,background:p.ping>=0 && i<(p.ping<150?5:p.ping<300?4:p.ping<600?3:p.ping<1000?2:1)?'#00ff00':'#555'}} />)}</span>
        </div>)}
      </div>}

      {hud.minimap && (
        <div className="absolute right-3 top-3 hidden flex-col items-center gap-1 sm:flex" style={{ top: (hud.effects?.length ?? 0) > 0 ? 25 * scale + 12 : 12 }}>
          <div className="relative" style={{ filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.55))' }}>
            <canvas
              ref={mapRef}
              width={96}
              height={96}
              className="pixelated block"
              style={{ width: 116, height: 116, border: '2px solid #0b0b0b', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.18)', background: '#0c0e12' }}
            />
            <span
              className="pointer-events-none absolute left-1/2 top-0.5 -translate-x-1/2 text-[10px] font-bold"
              style={{ color: '#ffe066', textShadow: '1px 1px 0 #000' }}
            >
              N
            </span>
          </div>
          <div className="px-1.5 py-0.5 text-[10px] leading-none mc-text" style={{ background: 'rgba(0,0,0,0.5)' }}>
            {hud.biome} · dzień {hud.day}
          </div>
        </div>
      )}

      {/* chat messages */}
      <div className="hud-chat java-chat-log absolute" aria-hidden={!(chatSettings.chatVisible || chatOpen)} style={{display:(chatSettings.chatVisible || chatOpen) ? undefined : 'none',opacity:chatSettings.chatOpacity,left:2*scale,bottom:40*scale,width:320*scale*chatSettings.chatWidth,maxWidth:'calc(100vw - 4px)'}}>
        {hud.messages.slice(-chatSettings.chatLines).map((m, i) => (
          <div key={i + '-' + m.t} className="mc-text" style={{ padding: `0 ${2*scale}px`, fontSize:8*scale*chatSettings.chatScale,lineHeight:`${9*scale*chatSettings.chatScale}px`,background: `rgba(0,0,0,${chatSettings.chatBackground})` }}>
            {m.text}
          </div>
        ))}
      </div>

      {hud.bossBar && (
        <div
          data-boss-bar
          className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 flex flex-col items-center gap-1"
          style={{ width: 260 }}
        >
          <div className="mc-text text-sm font-bold tracking-wide text-[#f6d5ff] drop-shadow">
            {hud.bossBar.title}
          </div>
          <div
            className="h-2.5 w-full overflow-hidden border border-black"
            style={{ background: '#26082c', boxShadow: '0 2px 8px rgba(0,0,0,0.65)' }}
          >
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${Math.max(0, Math.min(100, hud.bossBar.frac * 100))}%`,
                background: 'linear-gradient(90deg, #a81ee8 0%, #e948ff 50%, #ff85ff 100%)',
              }}
            />
          </div>
        </div>
      )}

      {hud.riding && (
        <div
          data-horse-jump
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-1"
          style={{ bottom: 68 * scale }}
        >
          <div className="mc-text text-[11px] text-[#ffe899]" style={{ background: 'rgba(0,0,0,0.45)', padding: '1px 6px' }}>
            Jazda konna · Przytrzymaj Spację = skok · Shift = zsiądź
          </div>
          <div className="h-2 w-48 overflow-hidden border border-black bg-[#261a0c]">
            <div
              className="h-full"
              style={{
                width: `${Math.round(Math.max(0, Math.min(1, hud.horseJump ?? 0)) * 100)}%`,
                background: 'linear-gradient(90deg, #d98218, #ffcf40)',
              }}
            />
          </div>
        </div>
      )}

      {label && <div key={label.key} className="java-held-label absolute left-1/2 -translate-x-1/2 text-center mc-text" style={{ bottom: 59*scale, fontSize: 8*scale }}>{label.text}</div>}
      <JavaVitals hud={hud} icons={icons} onSelect={onSelectSlot} onSwapHands={onSwapHands} />

      {hud.loading < .5 && <div style={{ position:'absolute',left:'50%',top:'50%',width:200,textAlign:'center',fontSize:8,lineHeight:'10px',transform:`translate(-50%,-50%) scale(${scale})` }}>
        Wczytywanie terenu… {Math.round(hud.loading*100)}%
        <div style={{ marginTop:8,height:5,border:'1px solid #808080',background:'#000' }}><div style={{ height:3,width:`${hud.loading*100}%`,background:'#fff' }} /></div>
      </div>}
    </div>
  );
}
