import { useEffect, useMemo, useRef, useState } from 'react';
import { Game, type GameMode, type HUDState, type SaveData, type UIState } from '../game/engine';
import { setVolume, setSoundLevels } from '../game/audio';
import HUD from './HUD';
import type { NetLike } from '../game/net';
import InventoryScreen from './InventoryScreen';
import FurnaceScreen from './FurnaceScreen';
import ChestScreen from './ChestScreen';
import EnchantScreen from './EnchantScreen';
import TradeScreen from './TradeScreen';
import AnvilScreen from './AnvilScreen';
import BrewingScreen from './BrewingScreen';
import JournalScreen from './JournalScreen';
import WaypointsScreen from './WaypointsScreen';
import PlotScreen from './PlotScreen';
import { SignScreen } from './SignScreen';
import { StonecutterScreen } from './StonecutterScreen';
import { SmithingScreen } from './SmithingScreen';
import BundleScreen from './BundleScreen';
import { worldShareUrl, type WorldType } from './Menus';
import { JavaPauseMenu as PauseMenu, JavaDeathScreen as DeathScreen, JavaPage, JavaButton } from './JavaMenus';
import { ChatInput } from './ChatScreen';
import TouchControls from './TouchControls';
import OrientationGuard from './OrientationGuard';
import { useLandscapeRequired } from '../utils/useLandscapeRequired';
import { portraitGameplayBlocked, enterLandscapeMode } from '../utils/screen';
import {
  effectiveSettings,
  loadSettings,
  saveSettings,
  type Settings,
} from '../utils/settings';
import { resolveControlMode } from '../utils/input';
import { detectDeviceProfile, recommendPreset, PRESETS, type DeviceProfile } from '../utils/performance';

export type { Settings };

type WakeLockSentinelLike = { release: () => Promise<void>; released?: boolean };
type WakeLockNav = Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } };

export default function GameView({
  seed,
  mode,
  save,
  worldId,
  worldName,
  worldType,
  onQuit,
  net,
}: {
  seed: number;
  mode: GameMode;
  save?: SaveData;
  worldId: string;
  worldName: string;
  worldType: WorldType;
  /** 2.10: sesja multiplayer przekazana z poczekalni. */
  net?: NetLike;
  onQuit: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const closeNetTimerRef = useRef<number | null>(null);
  const portraitBlocked = useLandscapeRequired();
  const [hud, setHud] = useState<HUDState | null>(null);
  const [ui, setUi] = useState<UIState>('paused');
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [, force] = useState(0);
  const [started, setStarted] = useState(false);
  // 2.9: czat otwierany z pauzy pokazuje od razu listę komend.
  const [chatList, setChatList] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  // 2.5: wersja PC i dotykowa są wyraźnie rozdzielone – decyduje tryb
  // sterowania (auto wg głównego wskaźnika urządzenia albo wymuszony).
  const [touch, setTouch] = useState(() => resolveControlMode(loadSettings()) === 'touch');
  // 2.32: krótki komunikat, gdy gra sama przełączy sterowanie na komputerowe
  // (tablet z klawiaturą/myszką Bluetooth) – gracz musi wiedzieć, co się stało.
  const [controlNotice, setControlNotice] = useState(false);
  useEffect(() => {
    if (!controlNotice) return;
    const t = window.setTimeout(() => setControlNotice(false), 6000);
    return () => window.clearTimeout(t);
  }, [controlNotice]);

  // Profil urządzenia liczony raz – steruje trybem „Auto”.
  const profile: DeviceProfile = useMemo(() => detectDeviceProfile(), []);
  // Ustawienia efektywne (Auto = dobierane do urządzenia).
  const effective = useMemo(() => effectiveSettings(settings, profile), [settings, profile]);
  // 2.8: budżet budowania chunków zależy od presetu – silnik dostaje go wprost.
  const gfxPreset = PRESETS[effective.quality === 'auto' ? recommendPreset(profile) : effective.quality];

  useEffect(() => {
    if (closeNetTimerRef.current !== null) {
      window.clearTimeout(closeNetTimerRef.current);
      closeNetTimerRef.current = null;
    }
    const s = effectiveSettings(loadSettings(), profile);
    setSettings(loadSettings());
    let game: Game | null = null;
    try {
      game = new Game(
        containerRef.current!,
        { seed, mode, save, renderDistance: s.renderDistance, worldId, worldName, worldType, net },
        {
          onHud: setHud,
          onUI: setUi,
          // 2.32: tablet z klawiaturą/myszką Bluetooth przełącza się na
          // sterowanie komputerowe w locie – chowamy drążek i gesty.
          onControl: (kind) => {
            setTouch(kind === 'touch');
            if (kind === 'desktop') setControlNotice(true);
          },
        }
      );
    } catch (e) {
      console.error('Nie udało się uruchomić silnika gry', e);
      // Każdy błąd konstruktora był pokazywany jako brak WebGL. Uszkodzone dane
      // zapisu to inna przyczyna i inna rada dla gracza.
      const message = e instanceof Error ? e.message : String(e);
      const webgl = /webgl|context|shader|gpu/i.test(message);
      setFatal(webgl
        ? 'Nie udało się uruchomić grafiki 3D (WebGL). Sprawdź, czy sprzętowa akceleracja w przeglądarce jest włączona i spróbuj ponownie.'
        : `Nie udało się wczytać świata (${message.slice(0, 160) || 'nieznany błąd'}). Wróć do menu i otwórz inny świat — kopie lokalne nie zostały zmienione.`);
      return;
    }
    // Ustaw przed pierwszym wznowieniem: telefon nie może próbować przejąć
    // wskaźnika myszy, bo Android/iOS potrafią wtedy zgubić wszystkie gesty.
    game.touchInput = touch;
    game.autoControl = s.controlMode === 'auto';
    game.sensitivity = s.sensitivity;
    game.fovBase = s.fov;
    game.invertMouse = s.invertMouse;
    game.scrollSensitivity = s.scrollSensitivity;
    game.discreteScroll = s.discreteScroll;
    game.attackIndicator = s.attackIndicator;
    game.notificationDisplayTime = s.notificationDisplayTime;
    game.brightness.value = s.brightness;
    game.fovEffects = s.fovEffects;
    game.damageTilt = s.damageTilt;
    game.entityDistance = s.entityDistance;
    game.showMinimap = s.minimap;
    game.viewBobbing = s.viewBobbing;
    game.showFps = s.showFps;
    setVolume(s.volume);
    setSoundLevels(s.soundVolumes);
    game.setOrientationBlocked(portraitGameplayBlocked());
    gameRef.current = game;
    // New console name; retain the legacy alias for existing diagnostic tools.
    const debug = window as unknown as { minecraft?: { game: Game }; blockcraft?: { game: Game } };
    debug.minecraft = debug.blockcraft = { game };
    return () => {
      game?.save();
      // React StrictMode unmounts and immediately remounts in dev; defer net.close
      // by one macrotask so a remount cancels it, while a real unmount closes net.
      game?.dispose(false);
      if (net) {
        closeNetTimerRef.current = window.setTimeout(() => {
          closeNetTimerRef.current = null;
          net.close('Koniec gry');
        }, 0);
      }
      if (debug.minecraft?.game === game) delete debug.minecraft;
      if (debug.blockcraft?.game === game) delete debug.blockcraft;
      gameRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    gameRef.current?.setOrientationBlocked(portraitBlocked);
  }, [portraitBlocked]);

  // 2.0: każda zmiana ustawień trafia do silnika na żywo (bez restartu świata).
  useEffect(() => {
    const g = gameRef.current;
    // 2.5: tryb sterowania może się zmienić w trakcie gry (opcje w pauzie) –
    // przełączamy wersję PC/dotyk bez restartu świata.
    const touchNow = resolveControlMode(effective) === 'touch';
    setTouch(touchNow);
    if (!g) return;
    g.touchInput = touchNow;
    g.autoControl = effective.controlMode === 'auto';
    // Przejście na wersję dotykową w trakcie gry nie może zostawić
    // zablokowanego kursora (blokada uniemożliwiałaby gesty).
    if (touchNow && document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        /* ignore */
      }
    }
    g.setRenderDistance(effective.renderDistance);
    g.applyGfx({
      renderDistance: effective.renderDistance,
      pixelRatio: effective.pixelRatio,
      particles: effective.particles,
      clouds: effective.clouds,
      dynamicResolution: effective.dynamicResolution,
      fpsCap: effective.fpsCap,
      lod: effective.lod,
      autoQuality: effective.autoQuality,
      chunkBudgetMs: gfxPreset.chunkBudgetMs,
      chunksPerFrame: gfxPreset.chunksPerFrame,
      unloadMargin: gfxPreset.unloadMargin,
      autoJump: effective.autoJump,
      autoAttack: effective.autoAttack,
      haptics: effective.haptics,
      viewBobbing: effective.viewBobbing,
      showFps: effective.showFps,
      entityDistance: effective.entityDistance,
    });
    g.sensitivity = effective.sensitivity;
    g.fovBase = effective.fov;
    g.invertMouse = effective.invertMouse;
    g.scrollSensitivity = effective.scrollSensitivity;
    g.discreteScroll = effective.discreteScroll;
    g.attackIndicator = effective.attackIndicator;
    g.notificationDisplayTime = effective.notificationDisplayTime;
    g.brightness.value = effective.brightness;
    g.fovEffects = effective.fovEffects;
    g.damageTilt = effective.damageTilt;
    g.showMinimap = effective.minimap;
    setVolume(effective.volume);
    setSoundLevels(effective.soundVolumes);
    saveSettings(settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effective]);

  useEffect(() => {
    const save = () => gameRef.current?.save();
    window.addEventListener('beforeunload', save);
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('beforeunload', save);
      window.removeEventListener('pagehide', save);
    };
  }, []);

  // 2.0: Wake Lock – ekran telefonu nie gaśnie podczas gry.
  useEffect(() => {
    if (!touch) return;
    const nav = navigator as WakeLockNav;
    if (!nav.wakeLock) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let released = true;
    let cancelled = false;
    const acquire = async () => {
      if (!sentinel || released) {
        try {
          const acquired = await nav.wakeLock!.request('screen');
          if (cancelled) {
            void acquired.release().catch(() => {});
            return;
          }
          sentinel = acquired;
          released = false;
        } catch {
          /* brak zgody albo nieobsługiwane – gra działa dalej */
        }
      }
    };
    const release = () => {
      try {
        void sentinel?.release();
      } catch {
        /* ignore */
      }
      sentinel = null;
      released = true;
    };
    if (ui === 'playing') void acquire();
    else release();
    const onVis = () => {
      if (document.hidden) release();
      else if (ui === 'playing') void acquire();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      release();
    };
  }, [ui, touch]);

  const quitGame = () => {
    if (closeNetTimerRef.current !== null) {
      window.clearTimeout(closeNetTimerRef.current);
      closeNetTimerRef.current = null;
    }
    gameRef.current?.save();
    gameRef.current?.dispose(true);
    onQuit();
  };

  if (fatal) return <JavaPage title="Błąd" footer={<JavaButton onClick={quitGame}>Powrót do menu</JavaButton>}><p style={{ textAlign:'center', marginTop:25 }}>{fatal}</p></JavaPage>;

  const game = gameRef.current;
  const icons = game?.icons ?? {};

  const resume = () => {
    if (portraitGameplayBlocked()) { void enterLandscapeMode(); return; }
    setStarted(true);
    gameRef.current?.setUI('playing');
    // 2.13: tapnięcie „Dotknij, aby grać” to gest użytkownika, więc właśnie
    // tu możemy poprosić o pełny ekran i zablokować poziom na telefonie.
    if (touch) void enterLandscapeMode();
  };

  return (
    <div className="absolute inset-0">
      <div className="absolute inset-0" inert={portraitBlocked} aria-hidden={portraitBlocked || undefined} data-game-surface>
        <div ref={containerRef} className="absolute inset-0" />
        {hud && game && ui !== 'dead' && (
          <HUD
            hud={hud}
            chatSettings={settings}
            chatOpen={ui === 'chat'}
            icons={icons}
            minimap={game.minimapCanvas}
            touchControls={touch}
            onSwapHands={() => game.swapHands()}
            onSelectSlot={touch ? (i) => { if(game.sharedInputBlocked)return; game.selected = i; game.emitHud(); } : undefined}
            onTpaAccept={() => { game.acceptTeleport(); }}
            onTpaDeny={() => { game.denyTeleport(); }}
          />
        )}
        {hud && ui === 'playing' && !hud.locked && !touch && (
          <div className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 bg-black/50 px-4 py-2 text-xl mc-text">
            {hud.lockCooldown ? 'Chwila… kliknij ponownie, aby przechwycić mysz' : 'Kliknij, aby kontynuować'}
          </div>
        )}
        {game && ui === 'playing' && touch && !portraitBlocked && (
          <TouchControls
            game={game}
            settings={effective}
            onInventory={() => game.openInventory(false)}
            onPause={() => game.setUI('paused')}
            onChat={() => {
              setChatList(false);
              game.chatInitialText = '';
              game.setUI('chat');
            }}
            onWaypoints={() => game.setUI('waypoints')}
          />
        )}
        {/* 2.32: tablet z klawiaturą/myszką Bluetooth – gra sama przeszła na
            sterowanie komputerowe. Komunikat znika sam po 6 s. */}
        {controlNotice && ui === 'playing' && (
          <div
            className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 rounded bg-black/65 px-4 py-2 text-center text-sm text-white mc-text"
            style={{ animation: 'fadeOut 6s forwards' }}
          >
            Wykryto klawiaturę i mysz – sterowanie komputerowe. Dotknij ekranu 3 razy, aby wrócić do dotyku.
          </div>
        )}
        {game && ui === 'inventory' && <InventoryScreen game={game} icons={icons} onChange={() => { game.saveProfileNow(false); game.emitHud(); force((n) => n + 1); }} />}
        {game && ui === 'furnace' && <FurnaceScreen game={game} icons={icons} onChange={() => { game.saveProfileNow(false); game.emitHud(); force((n) => n + 1); }} />}
        {game && ui === 'chest' && <ChestScreen game={game} icons={icons} onChange={() => { game.saveProfileNow(false); game.emitHud(); force((n) => n + 1); }} />}
        {game && ui === 'enchant' && <EnchantScreen game={game} icons={icons} onChange={() => { game.saveProfileNow(false); game.emitHud(); force((n) => n + 1); }} />}
        {game && ui === 'anvil' && <AnvilScreen game={game} icons={icons} onChange={() => { game.saveProfileNow(false); game.emitHud(); force((n) => n + 1); }} />}
        {game && ui === 'brewing' && <BrewingScreen game={game} icons={icons} onChange={() => { game.saveProfileNow(false); game.emitHud(); force((n) => n + 1); }} />}
        {game && ui === 'stonecutter' && <StonecutterScreen game={game} icons={icons} onChange={() => { game.saveProfileNow(false); game.emitHud(); force((n) => n + 1); }} />}
        {game && ui === 'smithing' && <SmithingScreen game={game} icons={icons} onChange={() => { game.saveProfileNow(false); game.emitHud(); force((n) => n + 1); }} />}
        {game && ui === 'bundle' && <BundleScreen game={game} icons={icons} onChange={() => { game.saveProfileNow(false); game.emitHud(); force((n) => n + 1); }} />}
        {game && ui === 'trade' && <TradeScreen game={game} icons={icons} onChange={() => { game.saveProfileNow(false); game.emitHud(); force((n) => n + 1); }} />}
        {game && hud && ui === 'journal' && <JournalScreen hud={hud} unlocked={game.achievementIds()} onClose={() => game.setUI('playing')} />}
        {game && ui === 'waypoints' && <WaypointsScreen game={game} onClose={() => game.setUI('playing')} />}
        {game && ui === 'plots' && <PlotScreen game={game} onClose={() => game.setUI('playing')} />}
        {game && ui === 'chat' && (
          <ChatInput
            onSubmit={(t) => game.command(t)}
            onClose={() => {
              game.chatInitialText = '';
              game.setUI('playing');
            }}
            showListInitially={chatList}
            initialText={game.chatInitialText}
            playerNames={(hud?.players ?? []).filter((p) => !p.self).map((p) => p.name)}
            onOpenPlots={
              game.net?.public
                ? () => {
                    game.chatInitialText = '';
                    game.setUI('plots');
                  }
                : undefined
            }
          />
        )}
        {game && ui === 'sign' && game.editingSign && (
          <SignScreen
            initialLines={game.editingSign.lines}
            onSave={(lines) => game.saveSignText(lines)}
            onCancel={() => {
              game.editingSign = null;
              game.setUI('playing');
            }}
          />
        )}
        {game && ui === 'dead' && (
          <DeathScreen
            onRespawn={() => game.respawn()}
            onQuit={() => {
              game.respawn();
              quitGame();
            }}
          />
        )}
        {game && ui === 'paused' && !started && (
          <JavaPage title="Dołączanie do świata" overlay>
            <div className="java-centered" style={{ paddingTop: 45 }}><JavaButton onClick={resume}>{touch ? 'Dotknij, aby grać' : 'Dołącz do świata'}</JavaButton><p className="java-muted">{touch ? 'Sterowanie dotykowe' : 'Kliknięcie jest wymagane przez przeglądarkę do przechwycenia myszy.'}</p></div>
          </JavaPage>
        )}
        {game && ui === 'paused' && started && (
          <PauseMenu
            settings={settings}
            shareUrl={worldShareUrl(game.world.seed, game.mode)}
            worldName={game.worldName}
            unlocked={game.achievementIds()}
            onSettings={setSettings}
            onResume={resume}
            onJournal={() => game.setUI('journal')}
            onWaypoints={() => game.setUI('waypoints')}
            onPlots={game.net?.public ? () => game.setUI('plots') : undefined}
            onCommands={() => {
              setChatList(true);
              game.chatInitialText = '';
              game.setUI('chat');
            }}
            onSave={() => game.save()}
            onSkin={(id) => gameRef.current?.setSkin(id)}
            session={hud?.players?.length ? { role: hud.netRole ?? 'host', players: hud.players } : null}
            onQuit={quitGame}
          />
        )}
      </div>
      <OrientationGuard onQuit={quitGame} />
    </div>
  );
}
