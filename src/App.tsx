import { useCallback, useEffect, useRef, useState } from 'react';
import GameView from './components/GameView';
import { type WorldCard, type WorldType } from './components/Menus';
import { JavaMainMenu as MainMenu } from './components/JavaMenus';
import { type GameMode, type SaveData } from './game/engine';
import MultiplayerScreen, { type NetStart } from './components/MultiplayerScreen';
import CommunityAccount from './components/CommunityAccount';
import CloudStatus from './components/CloudStatus';
import { startAccountWorlds, cloudPlayable, cloudState, refreshCloud } from './game/accountWorlds';
import { describeRepairs, normalizeSave } from './game/saveSchema';
import { shouldOpenAccountOnReturn } from './game/communityAccount';
import type { NetLike } from './game/net';
import { deleteSave, duplicateSave, loadSaves, MAX_SAVES, renameSave, toggleFavoriteSave, newSaveId, registerSaveTarget } from './game/saves';
import { onViewportChange } from './utils/viewport';
import { watchLandscape } from './utils/screen';

interface Session {
  seed: number;
  mode: GameMode;
  save?: SaveData;
  id: number;
  worldId: string;
  worldName: string;
  worldType: WorldType;
  /** 2.10: sesja sieciowa (null/brak = gra jednoosobowa). */
  net?: NetLike;
}


function cards(): WorldCard[] {
  return loadSaves().map((s) => ({
    id: s.id,
    name: s.name,
    seed: s.seed,
    mode: s.mode,
    day: s.day,
    updated: s.updated,
    favorite: s.favorite,
    worldType: s.worldType === 'flat' ? 'flat' : 'normal',
  }));
}

/** Seed + mode can be shared through the URL hash, e.g. #seed=1234&mode=creative */
function readSharedWorld(): { seed: number | null; mode: GameMode | null } {
  try {
    const p = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const rawSeed = p.get('seed');
    const rawMode = p.get('mode');
    const seed = rawSeed && /^-?\d+$/.test(rawSeed) ? Math.abs(parseInt(rawSeed, 10) | 0) : null;
    const mode: GameMode | null = rawMode === 'creative' || rawMode === 'survival' ? rawMode : null;
    return { seed, mode };
  } catch {
    return { seed: null, mode: null };
  }
}

export default function App() {
  // 2.15: powłoka trzyma się zmierzonego widocznego ekranu (pełny ekran,
  // obrót, pasek adresu). Bez tego po fullscreenie `#root` potrafił być
  // wyższy niż ekran i ucinać dolne przyciski oraz panele.
  useEffect(() => {
    const offViewport = onViewportChange(() => {});
    // 2.15: wyjście z pełnego ekranu (Esc, gest systemowy) zawsze zwalnia
    // blokadę orientacji – nawet gdy ekran gry z nią nie jest otwarty.
    const offFullscreen = watchLandscape();
    return () => {
      offViewport();
      offFullscreen();
    };
  }, []);

  const [session, setSession] = useState<Session | null>(null);
  const [saves, setSaves] = useState<WorldCard[]>(cards);
  const [shared, setShared] = useState(readSharedWorld);
  const [multiplayer, setMultiplayer] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const enteringRef = useRef(false);
  const closeAccount = useCallback(() => setAccountOpen(false), []);
  useEffect(() => startAccountWorlds(() => { setSession(null); setMultiplayer(false); }, () => setSaves(cards())), []);
  useEffect(() => {
    const disconnected = () => {
      setSession(null);
      setMultiplayer(false);
      setBanner('Utracono potwierdzenie sesji multiplayer. Połącz się ponownie. Kopia profilu pozostaje na urządzeniu.');
    };
    window.addEventListener('mconline-server-disconnected', disconnected);
    return () => window.removeEventListener('mconline-server-disconnected', disconnected);
  }, []);
  const status = (playing = false) => <CloudStatus playing={playing} onAccount={() => setAccountOpen(true)} />;
  const alertBanner = banner ? (
    <div role="alert" className="fixed left-1/2 top-3 z-[70] flex max-w-[min(520px,calc(100vw-24px))] -translate-x-1/2 items-center gap-3 border-2 border-amber-400/70 bg-black/90 px-4 py-2 text-xs text-amber-100 shadow-lg">
      <span>{banner}</span>
      <button type="button" className="shrink-0 underline" onClick={() => setBanner(null)}>Zamknij</button>
    </div>
  ) : null;

  useEffect(() => {
    const resumeAccount = () => { if (shouldOpenAccountOnReturn(window)) setAccountOpen(true); };
    resumeAccount(); window.addEventListener('pageshow', resumeAccount);
    return () => window.removeEventListener('pageshow', resumeAccount);
  }, []);
  const startMultiplayer = (s: NetStart) => {
    setMultiplayer(false);
    setBanner(null);
    try {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    } catch {
      /* ignore */
    }
    setSession({
      seed: s.seed,
      mode: s.mode,
      id: Date.now(),
      worldId: 'mp' + Date.now().toString(36),
      worldName: s.worldName,
      worldType: s.worldType,
      net: s.net,
    });
  };

  const refresh = () => setSaves(cards());

  /** 2.24: wspólne wejście do świata dla launchera i klasycznego menu. */
  const playWorld = async (id: string) => {
    if (enteringRef.current) return;
    enteringRef.current = true;
    try {
      const owner = cloudState().owner;
      if (owner) await refreshCloud();
      if (!cloudPlayable() || owner !== cloudState().owner) {
        setBanner('Poczekaj na potwierdzenie synchronizacji lub rozwiąż konflikt w menu.');
        return;
      }
      registerSaveTarget(id);
      const s = loadSaves().find((w) => w.id === id);
      if (!s) return;
      // Zapis z localStorage/importu przechodzi przez walidację: brak tego kroku
      // kończył się wyjątkiem silnika i komunikatem o WebGL (myląca przyczyna).
      const normalized = normalizeSave(s);
      if (!normalized) {
        setBanner('Nie można wczytać tego zapisu: brak poprawnego ziarna świata. Plik jest uszkodzony — pozostałe światy pozostają nietknięte.');
        return;
      }
      const { save, repairs } = normalized;
      setBanner(repairs.length
        ? `Zapis wymagał naprawy (${describeRepairs(repairs)}). Gra wczytana, dane na urządzeniu zostały zachowane.`
        : null);
      setSession({
        seed: save.seed,
        mode: save.mode,
        save,
        id: Date.now(),
        worldId: save.id || id,
        worldName: save.name || 'Świat',
        worldType: save.worldType === 'flat' ? 'flat' : 'normal',
      });
    } finally {
      enteringRef.current = false;
    }
  };

  /** 2.24: nowy świat z launchera albo z klasycznego menu. */
  const newWorld = async (seed: number, mode: GameMode, name: string, worldType: WorldType) => {
    if (enteringRef.current) return;
    enteringRef.current = true;
    try {
      const owner = cloudState().owner;
      if (owner) await refreshCloud();
      if (!cloudPlayable() || owner !== cloudState().owner) {
        setBanner('Poczekaj na potwierdzenie konta i synchronizacji lub kontynuuj jako gość po rozłączeniu projektu.');
        return;
      }
      if (loadSaves().length >= MAX_SAVES) {
        setBanner(`Możesz mieć najwyżej ${MAX_SAVES} światów. Usuń jeden, żeby utworzyć nowy.`);
        return;
      }
      try {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      } catch {
        /* ignore */
      }
      setShared({ seed: null, mode: null });
      setBanner(null);
      const worldId = newSaveId(); registerSaveTarget(worldId);
      setSession({ seed, mode, id: Date.now(), worldId, worldName: name, worldType });
    } finally {
      enteringRef.current = false;
    }
  };

  if (session) {
    return (
      <>
      {status(true)}
      <GameView
        key={session.id}
        seed={session.seed}
        mode={session.mode}
        save={session.save}
        worldId={session.worldId}
        worldName={session.worldName}
        worldType={session.worldType}
        net={session.net}
        onQuit={() => {
          setSession(null);
          refresh();
          void refreshCloud().then(refresh);
        }}
      />
      </>
    );
  }

  if (multiplayer) {
    return (
      <div className="flex h-full w-full flex-col">
        <div className="relative min-h-0 w-full flex-1">
          <MultiplayerScreen onStart={startMultiplayer} onClose={() => setMultiplayer(false)} onAccount={() => setAccountOpen(true)} />
          {status()}
          {alertBanner}
          {accountOpen && <CommunityAccount onClose={closeAccount} />}
        </div>
      </div>
    );
  }


  return (
    <div className="flex h-full w-full flex-col">
      <div className="relative min-h-0 w-full flex-1">
        {status()}
        {alertBanner}
        <MainMenu
          onAccount={() => setAccountOpen(true)}
          onMultiplayer={() => setMultiplayer(true)}
          saves={saves}
          sharedSeed={shared.seed}
          sharedMode={shared.mode}
          onDelete={(id) => {
            deleteSave(id);
            refresh();
          }}
          onRename={(id, name) => {
            renameSave(id, name);
            refresh();
          }}
          onDuplicate={(id) => {
            const copied = duplicateSave(id) !== null;
            if (copied) refresh();
            return copied;
          }}
          onToggleFavorite={(id) => {
            toggleFavoriteSave(id);
            refresh();
          }}
          onImported={refresh}
          onPlay={playWorld}
          onNew={newWorld}
        />
        {accountOpen && <CommunityAccount onClose={closeAccount} />}
      </div>
    </div>
  );
}
