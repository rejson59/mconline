import { useEffect, useMemo, useState } from 'react';
import type { Game } from '../game/engine';
import { cityBuildable, cityCell, cityPlotStart } from '../game/city';
import { PLOT_LIMIT, PLOT_SIZE, plotDisplayTitle, plotHasMember, type Plot } from '../game/plots';
import { JavaButton, JavaPage } from './JavaMenus';
import { SkinHead } from './SkinPicker';

type Tab = 'current' | 'permissions' | 'list';

function plotCoords(p: { cx: number; cz: number }, city: boolean) {
  const sx = city ? cityPlotStart(p.cx) : p.cx * PLOT_SIZE;
  const sz = city ? cityPlotStart(p.cz) : p.cz * PLOT_SIZE;
  const size = city ? 32 : PLOT_SIZE;
  return { sx, sz, ex: sx + size - 1, ez: sz + size - 1, midX: sx + Math.floor(size / 2), midZ: sz + Math.floor(size / 2), size };
}

/**
 * Authentic Minecraft Java-style Plot Management GUI.
 * Lets players claim, name/rename, grant/revoke permissions, browse all signed
 * plots, and navigate/teleport without typing any slash commands.
 */
export default function PlotScreen({
  game,
  onClose,
}: {
  game: Game;
  onClose: () => void;
}) {
  const net = game.net;
  const isPublic = !!net?.public;
  const isCity = !!net?.city;
  const [tab, setTab] = useState<Tab>('current');
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [query, setQuery] = useState('');
  const [nickInput, setNickInput] = useState('');

  // Re-render whenever remote plot updates arrive while the GUI is open.
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 1200);
    return () => window.clearInterval(id);
  }, []);

  const px = game.body.pos.x;
  const pz = game.body.pos.z;
  const curCx = isCity ? cityCell(px) : Math.floor(px / PLOT_SIZE);
  const curCz = isCity ? cityCell(pz) : Math.floor(pz / PLOT_SIZE);
  const onRoad = isCity && !cityBuildable(px, pz);
  const ownerHash = net?.plotOwnerHash?.() ?? '';

  const allPlots = useMemo<Plot[]>(() => {
    void tick;
    return net?.allPlots?.() ?? [];
  }, [net, tick]);

  const currentPlot = useMemo(
    () => (onRoad ? undefined : allPlots.find((p) => p.cx === curCx && p.cz === curCz) ?? net?.plotAt?.(px, pz)),
    [allPlots, curCx, curCz, net, onRoad, px, pz],
  );

  const ownPlots = useMemo(() => allPlots.filter((p) => ownerHash && p.owner === ownerHash), [allPlots, ownerHash]);
  const trustedPlots = useMemo(
    () => allPlots.filter((p) => ownerHash && p.owner !== ownerHash && plotHasMember(p, ownerHash)),
    [allPlots, ownerHash],
  );

  const isCurrentMine = !!currentPlot && !!ownerHash && currentPlot.owner === ownerHash;
  const isCurrentTrusted = !!currentPlot && !!ownerHash && currentPlot.owner !== ownerHash && plotHasMember(currentPlot, ownerHash);

  // Managed plot for the "Uprawnienia" tab (defaults to current plot if owned, else first owned plot).
  const [managedKey, setManagedKey] = useState<string>(() =>
    isCurrentMine && currentPlot ? `${currentPlot.cx},${currentPlot.cz}` : ownPlots[0] ? `${ownPlots[0].cx},${ownPlots[0].cz}` : '',
  );

  useEffect(() => {
    if (managedKey && ownPlots.some((p) => `${p.cx},${p.cz}` === managedKey)) return;
    if (isCurrentMine && currentPlot) setManagedKey(`${currentPlot.cx},${currentPlot.cz}`);
    else if (ownPlots[0]) setManagedKey(`${ownPlots[0].cx},${ownPlots[0].cz}`);
    else setManagedKey('');
  }, [ownPlots, isCurrentMine, currentPlot, managedKey]);

  const managedPlot = ownPlots.find((p) => `${p.cx},${p.cz}` === managedKey) ?? null;

  // Name input synced to current plot title when switching plots.
  const [titleInput, setTitleInput] = useState<string>(currentPlot?.title ?? '');
  useEffect(() => {
    setTitleInput(currentPlot?.title ?? '');
    setConfirmRelease(false);
  }, [currentPlot?.cx, currentPlot?.cz, currentPlot?.title]);

  const onlinePeers = useMemo(() => {
    const list = net?.players ?? [];
    const me = net?.name?.toLowerCase() ?? '';
    return list.filter((p) => p.name && p.name.toLowerCase() !== me);
  }, [net, tick]);

  const filteredPlots = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allPlots;
    return allPlots.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.title ?? '').toLowerCase().includes(q) ||
        (p.members ?? []).some((m) => m.name.toLowerCase().includes(q)),
    );
  }, [allPlots, query]);

  const runAction = async (
    op: 'list' | 'claim' | 'release' | 'rename' | 'trust' | 'untrust',
    cx: number,
    cz: number,
    arg?: string,
  ) => {
    if (!net?.plotAction || busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await net.plotAction(op, cx, cz, arg);
      setStatus({ ok: res.ok, text: res.message });
      if (res.ok) {
        if (op === 'trust') setNickInput('');
        if (op === 'release') setConfirmRelease(false);
        game.refreshPlotVisuals();
      }
      setTick((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const navigateToPlot = (p: Plot) => {
    const c = plotCoords(p, isCity);
    const label = `${plotDisplayTitle(p)} (${p.name})`.slice(0, 28);
    const y = Math.max(64, game.world.heightAt(c.midX, c.midZ) + 1);
    const wp = game.addWaypoint(label, 'custom', { x: c.midX, y, z: c.midZ });
    setStatus({
      ok: !!wp,
      text: wp
        ? `Ustawiono nawigację do: ${plotDisplayTitle(p)} [${c.midX}, ${c.midZ}]`
        : 'Osiągnięto limit 12 punktów podróży — usuń stary punkt (K), aby dodać nowy.',
    });
  };

  const teleportToPlot = (p: Plot) => {
    const c = plotCoords(p, isCity);
    const y = isCity ? 65 : Math.max(2, game.world.heightAt(c.midX, c.midZ) + 1);
    game.body.pos.set(c.midX + 0.5, y, c.midZ + 0.5);
    game.body.vel.set(0, 0, 0);
    game.emitHud();
    onClose();
  };

  const curBox = plotCoords({ cx: curCx, cz: curCz }, isCity);

  if (!isPublic) {
    return (
      <JavaPage title="Działki" overlay footer={<JavaButton onClick={onClose}>Powrót do gry</JavaButton>}>
        <div className="java-centered" style={{ paddingTop: 18 }}>
          <p className="java-muted">Działki z ochroną, nazwami i uprawnieniami są dostępne na serwerze publicznym (Survival oraz Miasto budowniczych).</p>
          <p className="java-muted">W trybie jednoosobowym cały świat należy do Ciebie.</p>
        </div>
      </JavaPage>
    );
  }

  return (
    <JavaPage
      title={`Działki · ${isCity ? 'Miasto budowniczych (32×32)' : 'Survival (16×16)'}`}
      overlay
      footer={
        <div className="java-button-row">
          <JavaButton width={148} disabled={busy} onClick={() => void runAction('list', curCx, curCz)}>
            Odśwież
          </JavaButton>
          <JavaButton width={148} onClick={onClose}>
            Gotowe
          </JavaButton>
        </div>
      }
    >
      {/* Tabs */}
      <div className="java-button-row" style={{ marginBottom: 6 }}>
        <JavaButton width={100} disabled={tab === 'current'} onClick={() => setTab('current')}>
          Ta działka
        </JavaButton>
        <JavaButton width={100} disabled={tab === 'permissions'} onClick={() => setTab('permissions')}>
          Uprawnienia
        </JavaButton>
        <JavaButton width={100} disabled={tab === 'list'} onClick={() => setTab('list')}>
          Lista ({allPlots.length})
        </JavaButton>
      </div>

      {status && (
        <div
          role="status"
          style={{
            marginBottom: 6,
            padding: '3px 5px',
            border: `1px solid ${status.ok ? '#55ff55' : '#ff5555'}`,
            background: status.ok ? 'rgba(20, 60, 20, 0.72)' : 'rgba(70, 18, 18, 0.78)',
            color: status.ok ? '#a8ffa8' : '#ffb0b0',
            fontSize: 8,
            lineHeight: '10px',
          }}
        >
          {status.text}
        </div>
      )}

      {/* TAB 1: CURRENT PLOT */}
      {tab === 'current' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ background: '#0008', border: '1px solid #555', padding: 6, fontSize: 8, lineHeight: '11px' }}>
            {game.isInNether ? (
              <p style={{ margin: 0, color: '#ffaa55' }}>Działki obowiązują w nadświecie (Overworld). W Netherze teren jest otwarty.</p>
            ) : onRoad ? (
              <>
                <strong style={{ color: '#ffaa00', display: 'block', marginBottom: 2 }}>Chroniona ulica / poza działką</strong>
                <span style={{ color: '#ccc' }}>Wejdź na trawiasty kwadrat 32×32, aby zająć lub zarządzać działką.</span>
              </>
            ) : currentPlot ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                  <strong style={{ color: '#ffe866', fontSize: 9 }}>{plotDisplayTitle(currentPlot)}</strong>
                  <span
                    style={{
                      padding: '1px 4px',
                      background: isCurrentMine ? '#1d4d1d' : isCurrentTrusted ? '#164652' : '#4f3512',
                      color: isCurrentMine ? '#80ff80' : isCurrentTrusted ? '#80ffff' : '#ffd27d',
                    }}
                  >
                    {isCurrentMine ? 'Twoja' : isCurrentTrusted ? 'Masz dostęp' : 'Chroniona'}
                  </span>
                </div>
                <div style={{ color: '#fff', marginTop: 2 }}>Właściciel: {currentPlot.name}</div>
                <div style={{ color: '#aaa' }}>
                  X {curBox.sx}…{curBox.ex} · Z {curBox.sz}…{curBox.ez} ({curBox.size}×{curBox.size})
                </div>
                <div style={{ color: '#a8d8ff', marginTop: 2 }}>
                  Uprawnieni ({currentPlot.members?.length ?? 0}/16):{' '}
                  {currentPlot.members?.length ? currentPlot.members.map((m) => m.name).join(', ') : 'tylko właściciel'}
                </div>
              </>
            ) : (
              <>
                <strong style={{ color: '#80ff80', display: 'block', marginBottom: 2 }}>Wolna działka</strong>
                <div style={{ color: '#ccc' }}>
                  X {curBox.sx}…{curBox.ex} · Z {curBox.sz}…{curBox.ez} ({curBox.size}×{curBox.size})
                </div>
                <div style={{ color: '#aaa', marginTop: 2 }}>
                  Twoje działki: {ownPlots.length}/{PLOT_LIMIT}
                </div>
              </>
            )}
          </div>

          {/* Actions for free plot */}
          {!game.isInNether && !onRoad && !currentPlot && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <label className="java-field">
                Nazwa działki (opcjonalnie, do 32 znaków)
                <input
                  className="java-input"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  maxLength={32}
                  placeholder="np. Zamek Jana, Baza, Sklep..."
                />
              </label>
              <div className="java-centered">
                <JavaButton
                  width={220}
                  disabled={busy || ownPlots.length >= PLOT_LIMIT}
                  onClick={() => void runAction('claim', curCx, curCz, titleInput.trim())}
                >
                  {ownPlots.length >= PLOT_LIMIT ? `Limit działek (${PLOT_LIMIT}/${PLOT_LIMIT})` : 'Zajmij tę działkę'}
                </JavaButton>
              </div>
            </div>
          )}

          {/* Actions for own plot */}
          {!game.isInNether && isCurrentMine && currentPlot && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label className="java-field">
                Nazwa działki (widoczna na tabliczce i w HUD)
                <div style={{ display: 'flex', gap: 4, marginTop: 2 }}>
                  <input
                    className="java-input"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    maxLength={32}
                    placeholder={`Działka ${currentPlot.name}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void runAction('rename', currentPlot.cx, currentPlot.cz, titleInput.trim());
                      }
                    }}
                  />
                  <JavaButton
                    width={92}
                    disabled={busy}
                    onClick={() => void runAction('rename', currentPlot.cx, currentPlot.cz, titleInput.trim())}
                  >
                    Zapisz nazwę
                  </JavaButton>
                </div>
              </label>

              <div className="java-button-row">
                <JavaButton
                  width={150}
                  onClick={() => {
                    setManagedKey(`${currentPlot.cx},${currentPlot.cz}`);
                    setTab('permissions');
                  }}
                >
                  Uprawnienia ({currentPlot.members?.length ?? 0})
                </JavaButton>
                {!confirmRelease ? (
                  <JavaButton width={150} disabled={busy} onClick={() => setConfirmRelease(true)}>
                    Zwolnij działkę...
                  </JavaButton>
                ) : (
                  <JavaButton
                    width={150}
                    disabled={busy}
                    onClick={() => void runAction('release', currentPlot.cx, currentPlot.cz)}
                  >
                    Potwierdź zwolnienie!
                  </JavaButton>
                )}
              </div>
              {confirmRelease && (
                <div className="java-centered">
                  <p style={{ margin: '0 0 3px', fontSize: 8, color: '#ffaaaa' }}>
                    Na pewno zwolnić „{plotDisplayTitle(currentPlot)}”? Budowle pozostaną na mapie.
                  </p>
                  <JavaButton width={120} onClick={() => setConfirmRelease(false)}>
                    Anuluj
                  </JavaButton>
                </div>
              )}
            </div>
          )}

          {/* Quick summary of own & trusted counts */}
          <p className="java-muted" style={{ marginTop: 2 }}>
            Posiadasz: {ownPlots.length}/{PLOT_LIMIT} · Udostępnione Ci: {trustedPlots.length} · Skrót: klawisz P
          </p>
        </div>
      )}

      {/* TAB 2: PERMISSIONS */}
      {tab === 'permissions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {!ownPlots.length ? (
            <div className="java-centered" style={{ paddingTop: 14 }}>
              <p className="java-muted">Nie masz jeszcze żadnej własnej działki. Wejdź na wolny teren i kliknij „Zajmij tę działkę” w zakładce „Ta działka”.</p>
            </div>
          ) : (
            <>
              {/* Plot selector when owning multiple plots */}
              {ownPlots.length > 1 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                  {ownPlots.map((p) => {
                    const key = `${p.cx},${p.cz}`;
                    const active = key === managedKey;
                    return (
                      <JavaButton
                        key={key}
                        width={148}
                        disabled={active}
                        onClick={() => setManagedKey(key)}
                      >
                        {plotDisplayTitle(p).slice(0, 18)}
                      </JavaButton>
                    );
                  })}
                </div>
              )}

              {managedPlot && (
                <>
                  <div style={{ background: '#0008', border: '1px solid #555', padding: '4px 6px', fontSize: 8 }}>
                    <strong style={{ color: '#ffe866' }}>{plotDisplayTitle(managedPlot)}</strong>
                    <span style={{ color: '#aaa', marginLeft: 6 }}>
                      [{plotCoords(managedPlot, isCity).sx}, {plotCoords(managedPlot, isCity).sz}] · uprawnieni: {managedPlot.members?.length ?? 0}/16
                    </span>
                  </div>

                  {/* Manual add by nickname */}
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <input
                      className="java-input"
                      aria-label="Nick gracza do dodania"
                      placeholder="Wpisz nick gracza..."
                      value={nickInput}
                      maxLength={20}
                      onChange={(e) => setNickInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && nickInput.trim()) {
                          e.preventDefault();
                          void runAction('trust', managedPlot.cx, managedPlot.cz, nickInput.trim());
                        }
                      }}
                    />
                    <JavaButton
                      width={96}
                      disabled={busy || !nickInput.trim()}
                      onClick={() => void runAction('trust', managedPlot.cx, managedPlot.cz, nickInput.trim())}
                    >
                      + Dodaj
                    </JavaButton>
                  </div>

                  {/* Online players one-click grant */}
                  {onlinePeers.length > 0 && (
                    <div>
                      <div style={{ fontSize: 8, color: '#a8ffa8', marginBottom: 2 }}>Gracze online (kliknij, aby dodać):</div>
                      <div className="java-world-list" style={{ marginTop: 0, maxHeight: 62, overflowY: 'auto' }}>
                        {onlinePeers.map((peer) => {
                          const already = (managedPlot.members ?? []).some(
                            (m) => m.name.toLowerCase() === peer.name.toLowerCase(),
                          );
                          return (
                            <div
                              key={peer.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '2px 4px',
                                fontSize: 8,
                              }}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <SkinHead skin={peer.skin || 'steve'} size={10} />
                                <span>{peer.name}</span>
                              </span>
                              <JavaButton
                                width={72}
                                disabled={busy || already}
                                onClick={() => void runAction('trust', managedPlot.cx, managedPlot.cz, peer.name)}
                              >
                                {already ? 'Dodany ✓' : '+ Dodaj'}
                              </JavaButton>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Trusted members list */}
                  <div>
                    <div style={{ fontSize: 8, color: '#ccc', marginBottom: 2 }}>
                      Uprawnieni na tej działce (mogą budować i otwierać skrzynie):
                    </div>
                    <div className="java-world-list" style={{ marginTop: 0, maxHeight: 82, overflowY: 'auto' }}>
                      {(managedPlot.members ?? []).length === 0 ? (
                        <p className="java-muted" style={{ margin: '4px 6px' }}>
                          Brak dodatkowych graczy — tylko Ty możesz tu budować.
                        </p>
                      ) : (
                        (managedPlot.members ?? []).map((m) => (
                          <div
                            key={m.hash}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '2px 4px',
                              fontSize: 8,
                            }}
                          >
                            <span style={{ color: '#80ffff' }}>★ {m.name}</span>
                            <JavaButton
                              width={68}
                              disabled={busy}
                              onClick={() => void runAction('untrust', managedPlot.cx, managedPlot.cz, m.name)}
                            >
                              Usuń
                            </JavaButton>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: ALL SIGNED PLOTS ON SERVER */}
      {tab === 'list' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <input
            className="java-input"
            aria-label="Szukaj działek"
            placeholder="Szukaj po nazwie działki lub właścicielu..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="java-world-list" role="list" aria-label="Lista działek" style={{ maxHeight: 158, overflowY: 'auto' }}>
            {filteredPlots.length === 0 ? (
              <p className="java-muted" style={{ margin: 6 }}>
                {allPlots.length ? 'Brak działek pasujących do wyszukiwania.' : 'Nikt jeszcze nie zajął działki na tym serwerze.'}
              </p>
            ) : (
              filteredPlots.map((p) => {
                const c = plotCoords(p, isCity);
                const mine = !!ownerHash && p.owner === ownerHash;
                const trusted = !!ownerHash && !mine && plotHasMember(p, ownerHash);
                return (
                  <div
                    key={`${p.cx},${p.cz}`}
                    role="listitem"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 4,
                      padding: '3px 4px',
                      borderBottom: '1px solid #ffffff14',
                      fontSize: 8,
                      lineHeight: '10px',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <strong style={{ color: '#ffe866', fontWeight: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {plotDisplayTitle(p)}
                        </strong>
                        <span
                          style={{
                            flexShrink: 0,
                            padding: '0 3px',
                            background: mine ? '#1d4d1d' : trusted ? '#164652' : '#3a3a3a',
                            color: mine ? '#80ff80' : trusted ? '#80ffff' : '#ddd',
                          }}
                        >
                          {mine ? 'Twoja' : trusted ? 'Dostęp' : 'Gracz'}
                        </span>
                      </div>
                      <div style={{ color: '#ccc' }}>
                        Właściciel: {p.name} · [{c.sx}, {c.sz}]
                        {(p.members?.length ?? 0) > 0 ? ` · +${p.members!.length} upr.` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
                      <JavaButton width={52} onClick={() => navigateToPlot(p)}>
                        Cel
                      </JavaButton>
                      {isCity && (mine || trusted) && (
                        <JavaButton width={52} onClick={() => teleportToPlot(p)}>
                          TP
                        </JavaButton>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </JavaPage>
  );
}
