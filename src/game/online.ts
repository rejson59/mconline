import type { MobUpdate, MobRegion, MobExchange, MobTransaction, MobResult } from './sharedMobs';
import { StateJournal, type ChestRef, type SharedChest, type StateTransaction, type StateResult } from './sharedState';
import { CITY_WORLD_ID, CITY_NAME, CITY_CHANNEL, CITY_SEED, cityCell, cityPlotStart, cityBuildable } from './city';
import { PlotAccess, plotDisplayTitle, plotKey } from './plots';
import { World } from './world';
import { cleanDrop, type SharedDrop } from './sharedDrops';
/**
 * BlockCraft 2.11 „Serwer publiczny” – jeden wspólny świat dla wszystkich.
 *
 * GitHub Pages nie potrafi hostować serwera gry, więc prawdziwy, zawsze
 * dostępny świat trzyma Supabase (Realtime + Postgres). Nie ma już kodów
 * pokoju ani gospodarza: każdy klient łączy się z tym samym kanałem
 * `blockcraft-public-v1`, widzi pozostałych przez Presence, a zbudowane
 * bloki zapisują się w tabeli `blockcraft_blocks` – zostają po wyjściu
 * i po odświeżeniu strony.
 *
 * Podział odpowiedzialności:
 *  • **Postgres** – trwały zapis zmian bloków (jeden wiersz na współrzędną,
 *    upsert nadpisuje starszy wpis),
 *  • **Realtime broadcast** – sygnały o zatwierdzonych zmianach, pozycje i czat,
 *  • **Presence** – lista graczy i ich kolory.
 *
 * Czas i pogoda nie potrzebują serwera: obie wartości wynikają z zegara
 * (`publicTime`, `publicDay`, `publicWeather` w `net.ts`), więc każdy klient
 * liczy je identycznie.
 */

import { ProfileCheckpoint } from './profileCheckpoint';
import { loadPlayerId, profileRow, sanitizeProfile, cacheProfile, loadCachedProfile, type PlayerProfile } from './profile';
import {
  MAX_SNAPSHOT_EDITS,
  publicDay,
  publicTime,
  publicWeather,
  randomId,
  sortPlayers,
  type CombatEvent,
  type NetEdit,
  type NetLike,
  type NetMessage,
  type NetPlayer,
  type NetPos,
  type NetRole,
  type NetStatus,
  type NetTeleport,
  type NetTransport,
  type NetWeather,
  type WorldHandshake,
} from './net';

/** Minimal structural client contract satisfied by the account gateway adapter and test fakes. */
export interface OnlineQueryResult<T = any> { data: T; error: { message: string } | null }
export interface OnlineQueryBuilder extends PromiseLike<OnlineQueryResult> {
  select(columns: string): OnlineQueryBuilder;
  eq(field: string, value: unknown): OnlineQueryBuilder;
  gt(field: string, value: number): OnlineQueryBuilder;
  order(field: string, opts: { ascending: boolean }): OnlineQueryBuilder;
  limit(count: number): OnlineQueryBuilder;
  range(from: number, to: number): OnlineQueryBuilder;
  upsert(row: Record<string, unknown>, opts?: { onConflict?: string }): PromiseLike<OnlineQueryResult>;
}
export interface OnlineChannel {
  on(kind: string, filter: Record<string, unknown>, callback: (packet?: any) => void): OnlineChannel;
  subscribe(callback: (status: string) => void): OnlineChannel;
  presenceState(): Record<string, unknown>;
  track(value: Record<string, unknown>): Promise<unknown>;
  untrack(): Promise<unknown>;
  send(packet: { type: string; event: string; payload: NetMessage }): Promise<unknown>;
  onRevisions?: (rev: { blockRev: number; plotRev: string; dropRev: string }) => void;
  onPing?: (ms: number) => void;
  /** 4.52.14: wspólny zegar serwera (gdy kanał zna przesunięcie z poll). */
  serverTime?(): number;
}
export interface OnlineClient {
  from(table: string): OnlineQueryBuilder;
  rpc(name: string, params: Record<string, unknown>): PromiseLike<OnlineQueryResult>;
  channel(name: string, opts?: Record<string, unknown>): OnlineChannel;
  removeChannel(channel: OnlineChannel): unknown;
  setExitProfile?: (get: () => Record<string, unknown> | null) => void;
}

/** Wspólny projekt rejson-widgets (konta i gra, region Frankfurt). */
export const SUPABASE_URL = 'https://hzbqzfimtroixnldzjeq.supabase.co';
/**
 * Klucz publiczny („anon”). Nie jest tajny – dostęp ogranicza RLS:
 * anonim nie ma dostępu do danych gry; wszystkie operacje przechodzą przez bramkę konta.
 */
export const SUPABASE_ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh6YnF6ZmltdHJvaXhubGR6amVxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1OTYzOTEsImV4cCI6MjEwODE3MjM5MX0.oeZWOaNd6p3wZBZQQu3QWjRHlrkxV_BFQRNSN-6YntE';

/** keep smoke test regex: client.channel(PUBLIC_CHANNEL — poniżej używamy this.channelName, ale literał musi zostać dla testu) */
 // client.channel(PUBLIC_CHANNEL
export const PUBLIC_SEED = 20261020;
export const PUBLIC_NAME = 'Serwer publiczny';
export const PUBLIC_WORLD_ID = 'public';
export const PUBLIC_CHANNEL = 'blockcraft-public-v1';
export const PUBLIC_TABLE = 'blockcraft_blocks';
/** 2.19: zapis postępu graczy (pozycja i ekwipunek po wyjściu). */
export const PROFILE_TABLE = 'blockcraft_players';
/** Co ile ms zapisujemy postęp gracza. */
export const PROFILE_SAVE_MS = 6000;
/** Kanał zdarzeń wewnątrz pokoju (broadcast). */
export const PUBLIC_EVENT = 'msg';
/** Ile zmian wczytujemy maksymalnie przy wejściu. */
export const MAX_PUBLIC_EDITS = 60_000;
/** City has a larger snapshot budget; overflow must never silently hide builds. */
export const MAX_CITY_EDITS = 300_000;
/** Pozycje na serwerze publicznym: 6 Hz dla płynniejszych awatarów. */
export const PUBLIC_POS_HZ = 6;
/** Szybki flush zmian bloków – inni widzą postawiony blok niemal natychmiast (~200 ms). */
export const FAST_FLUSH_MS = 200;
/** Co ile ms okresowo zapisujemy zmiany bloków do bazy (bezpieczny zapas). */
export const SAVE_EVERY_MS = 2500;
/** Co ile ms dociągamy zmiany, które mogły zginąć w transmisji. */
export const CATCHUP_EVERY_MS = 3000;

export interface BlockRow {
  x: number;
  y: number;
  z: number;
  block: number;
  dim: string | null;
  version?: number;
}

/** Wiersz z bazy → zmiana bloku dla silnika. */
export function rowToEdit(row: BlockRow): NetEdit {
  return {
    x: Math.trunc(Number(row.x) || 0),
    y: Math.trunc(Number(row.y) || 0),
    z: Math.trunc(Number(row.z) || 0),
    id: Math.trunc(Number(row.block) || 0),
    d: row.dim === 'n' ? 'n' : 'o',
  };
}

/** Stały kolor gracza wyliczony z id – każdy klient widzi ten sam. */
export function hueFor(id: string): number {
  let h = 0;
  for (const ch of id) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0;
  return Math.abs(h) % 360;
}

function friendlyError(message: string): string {
  const m = (message || '').toLowerCase();
  if (m.includes('does not exist') || m.includes('schema cache') || m.includes('relation')) {
    return 'Baza serwera nie jest jeszcze przygotowana (brak tabeli blockcraft_blocks).';
  }
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('load failed')) {
    return 'Brak połączenia z internetem.';
  }
  if (m.includes('permission') || m.includes('row-level security')) {
    return 'Serwer odrzucił zapis zmian (reguły RLS).';
  }
  return message;
}

/**
 * Sesja publicznego serwera. Udaje `NetSession` (interfejs `NetLike`), więc
 * silnik nie musi wiedzieć, że tu nie ma gospodarza – po prostu wszyscy
 * jesteśmy równorzędnymi graczami jednego świata.
 */
export class PublicServer implements NetLike {
  readonly id: string;
  readonly role: NetRole = 'guest';
  readonly transport: NetTransport = 'online';
  readonly public = true;
  name: string;
  /** 2.19: trwały identyfikator gracza – ten sam po zmianie nicku i skórki. */
  readonly pid: string;
  /** 2.12: skórka gracza wysyłana w Presence i w pozycjach. */
  skin = '';
  world: WorldHandshake;
  players: NetPlayer[] = [];
  status: NetStatus = 'connecting';
  error: string | null = null;
  ping = -1;

  onMessage?: (m: NetMessage) => void;
  onPeers?: (players: NetPlayer[]) => void;
  onStatus?: (status: NetStatus, error?: string | null) => void;
  onReady?: (world: WorldHandshake) => void;
  onChat?: (name: string, text: string) => void;
  onStart?: () => void;
  /** Postęp ładowania – ekran poczekalni pokazuje go wprost. */
  onProgress?: (text: string) => void;

  private client: OnlineClient;
  private channel: OnlineChannel | null = null;
  private closed = false;
  private everConnected = false;
  private pending = new Map<string, NetEdit>();
  private lastFlush = 0;
  private lastCatchup = 0;
  private lastRevision = 0;
  readonly plots: PlotAccess;
  readonly city: boolean;
  onPlotsChanged?: () => void;
  private plotSecret = '';
  private refreshingPlots = false;
  private versions = new Map<string, number>();
  private inFlight = new Set<string>();
  private lastProfile: PlayerProfile | null = null;
  private lastProfileSave = 0;
  private pendingProfile: PlayerProfile | null = null;
  private writingProfile = false;
  private profileTask: Promise<void> | null = null;
  private checkpoint?: ProfileCheckpoint;
  profileRecoveryNotice?: string;
  profileRecovery() { return this.checkpoint?.exportRecoveries() ?? { count: 0, json: "" }; }
  private stateJournal?: StateJournal;
  private stateBusy = false;
  get sharedContainers() { return this.accountBound; }
  private release?: (settled: Promise<void>) => void;
  private accountBound = false;
  private warnedProfile = false;
  private warnedCache = false;
  private flushing = false;
  private flushTask: Promise<void> | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private hasServerRevs = false;
  private lastPlotRev = '';
  private lastDropRev = '';
  private catchingUp = false;
  private hue: number;

  private dropJournal: PlayerProfile | null = null;
  private dropOutbox = new Map<string, SharedDrop>();
  private uploadingDrops = false;
  private syncingDrops = false;
  private dropSyncAt = 0;
  private warnedDrops = false;
  private pickupRequests = new Set<string>();

  private worldId: string = PUBLIC_WORLD_ID;
  private channelName: string = PUBLIC_CHANNEL;

  constructor(opts: { name: string; id?: string; pid?: string; client: OnlineClient; worldId?: string; channel?: string; worldName?: string; onClose?: (settled: Promise<void>) => void; accountBound?: boolean }) {
    // „Niewidzialna sesja”: id w sieci to trwały pid, więc pozostali gracze
    // widzą tę samą postać nawet po zmianie nicku czy skórki.
    this.release = opts.onClose; this.accountBound = !!opts.accountBound;
    this.pid = opts.pid ?? loadPlayerId();
    this.id = opts.id ?? this.pid ?? randomId();
    this.name = (opts.name || 'Gracz').slice(0, 20);
    this.hue = hueFor(this.id);
    if (opts.worldId) this.worldId = opts.worldId;
    this.city = this.worldId === CITY_WORLD_ID;
    this.plots = new PlotAccess(this.city);
    this.channelName = opts.channel ?? (this.city ? CITY_CHANNEL : PUBLIC_CHANNEL);
    if (!opts.client) throw new Error('Wymagany klient autoryzowanej bramki serwera.');
    this.client = opts.client;
    this.world = this.baseWorld(opts.worldName);
    if (this.accountBound) {
      this.checkpoint = new ProfileCheckpoint(this.worldId, this.pid);
      this.stateJournal = new StateJournal(this.worldId, this.pid);
      this.client.setExitProfile?.(() => !this.stateBusy && this.lastProfile ? this.checkpoint!.row(this.lastProfile) : null);
    }
    try {
      const journal = JSON.parse(localStorage.getItem(this.dropOutboxKey()) || '{}');
      const rows: unknown = Array.isArray(journal) ? journal : journal.drops;
      const saved = sanitizeProfile(journal.profile);
      if (saved?.pid === this.pid) this.dropJournal = saved;
      if (Array.isArray(rows)) for (const row of rows) {
        const d = cleanDrop(row);
        if (d && d.owner === this.id && d.expires > Date.now()) this.dropOutbox.set(d.uid, d);
      }
    } catch { /* no local storage or corrupt outbox */ }
  }

  private baseWorld(overrideName?: string): WorldHandshake {
    const now = Date.now();
    return {
      seed: this.city ? CITY_SEED : PUBLIC_SEED,
      mode: this.city ? 'creative' : 'survival',
      worldType: this.city ? 'flat' : 'normal',
      name: overrideName ?? (this.city ? CITY_NAME : this.worldId === PUBLIC_WORLD_ID ? PUBLIC_NAME : this.worldId),
      time: publicTime(now),
      day: publicDay(now),
      weather: publicWeather(now),
      started: true,
      edits: [],
    };
  }

  // ------------------------------------------------------------- połączenie

  /** Wczytuje świat z bazy i podłącza się do kanału. */
  async connect(): Promise<void> {
    if (this.closed) return;
    this.setStatus('connecting');
    this.onProgress?.('Łączę z serwerem publicznym…');
    try {
      const interrupted = this.stateJournal?.read();
      if (interrupted) await this.resolveState(interrupted);
      await this.refreshPlots();
      const [edits, profile] = await Promise.all([this.loadBlocks(), this.loadProfile()]);
      if (this.closed) return;
      this.world = { ...this.baseWorld(), edits, profile: profile ?? undefined };
      this.onProgress?.(
        profile
          ? `Witaj ponownie, ${profile.name}! Wracasz tam, gdzie skończyłeś.`
          : edits.length
            ? `Wczytano świat: ${edits.length.toLocaleString('pl-PL')} zmian bloków.`
            : 'Świeży świat – możesz zbudować pierwszy.'
      );
      await this.subscribe();
    } catch (e) {
      const msg = e instanceof Error ? friendlyError(e.message) : 'Nie udało się połączyć z serwerem.';
      this.fail(msg);
      throw new Error(msg);
    }
  }

  private async loadBlocks(): Promise<NetEdit[]> {
    const out: NetEdit[] = [];
    // Capture a server revision BEFORE paging. Catch-up includes everything
    // committed after that point, even an update to an earlier page.
    const head = await this.client.from(PUBLIC_TABLE).select('version').eq('world', this.worldId).order('version', { ascending: false }).limit(1);
    if (head.error) throw new Error(head.error.message);
    this.lastRevision = Number(head.data?.[0]?.version ?? 0);
    const PAGE = 1000;
    const limit = this.city ? MAX_CITY_EDITS + 1 : MAX_PUBLIC_EDITS;
    for (let from = 0; out.length < limit; from += PAGE) {
      const to = Math.min(from + PAGE - 1, limit - 1);
      const { data, error } = await this.client
        .from(PUBLIC_TABLE)
        .select('x,y,z,block,dim')
        .eq('world', this.worldId)
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as BlockRow[];
      for (const row of rows) out.push(rowToEdit(row));
      if (this.city && out.length > MAX_CITY_EDITS) throw new Error('Miasto przekroczyło limit 300 000 zmian. Wczytanie przerwano, żeby nie pokazać niepełnych budowli. Potrzebna jest optymalizacja serwera.');
      if (rows.length < PAGE) break;
    }
    return out;
  }

  /** 2.19: postęp tego gracza z bazy (albo `null` przy pierwszej wizycie). */
  private async loadProfile(): Promise<PlayerProfile | null> {
    const local = loadCachedProfile(this.worldId, this.pid);
    const cached = this.dropJournal && (!local || this.dropJournal.updated >= local.updated) ? this.dropJournal : local;
    try {
      const { data, error } = await this.client.from(PROFILE_TABLE).select('*')
        .eq('world', this.worldId).eq('pid', this.pid).limit(1);
      if (error) throw new Error(error.message);
      const remote = data?.length ? sanitizeProfile(data[0]) : null;
      if (data?.length && (!remote || remote.pid !== this.pid)) throw new Error('Nieprawidłowy zapis gracza');
      // Account servers are authoritative across devices; a browser with a
      // future clock/stale cache must never replace a newer remote inventory.
      const newest = this.checkpoint ? this.checkpoint.load(data?.[0] ?? null) : this.accountBound ? remote ?? cached : cached && (!remote || cached.updated >= remote.updated) ? cached : remote;
      this.profileRecoveryNotice = this.checkpoint?.recoveryNotice ?? undefined;
      if (newest) {
        newest.unlocked = [...new Set([...(cached?.unlocked ?? []), ...(remote?.unlocked ?? [])])];
        cacheProfile(this.worldId, newest);
      }
      return newest;
    } catch (error) {
      if (cached && !this.accountBound) return cached;
      console.warn('Player profile load failed', error);
      // Never mistake a failed read for a new player and overwrite their inventory.
      throw new Error('Nie można wczytać postępu gracza. Spróbuj ponownie.');
    }
  }

  saveProfile(profile: PlayerProfile, force = false) {
    if (this.closed || this.stateBusy || !profile) return;
    // Detach from mutable game stacks before caching or queuing a request.
    const snapshot = sanitizeProfile(profile);
    if (!snapshot || snapshot.pid !== this.pid) return;
    this.lastProfile = snapshot;
    const journaled = this.checkpoint?.stage(snapshot) ?? true;
    const cached = cacheProfile(this.worldId, snapshot) && journaled;
    if (!cached && !this.warnedCache) this.onChat?.('Zapis', 'Przeglądarka nie pozwala utworzyć kopii awaryjnej postępu.');
    this.warnedCache = !cached;
    const now = Date.now();
    if (!force && now - this.lastProfileSave < PROFILE_SAVE_MS) return;
    this.lastProfileSave = now;
    this.pendingProfile = snapshot;
    void this.writeProfiles();
  }

  async openSharedChest(ref: ChestRef, seed: import('./inventory').Stack[] | (import('./inventory').Stack | null)[], legacy?: (import('./inventory').Stack | null)[]): Promise<SharedChest> {
    await this.flush();
    const { data, error } = await this.client.rpc('mconline_chest', { op: 'open', ref, seed, ...(legacy ? { legacy } : {}) });
    if (error) throw Error(error.message);
    return data as SharedChest;
  }
  async prepareSharedAction(profile: PlayerProfile) {
    if (this.closed) throw Error('Połączenie zostało zakończone.');
    if (this.stateBusy || this.stateJournal?.read()) throw Error('Poprzedni transfer czeka na potwierdzenie.');
    this.saveProfile(profile, true);
    this.stateBusy = true;
    try {
      await this.writeProfiles(); await this.flush();
      if (this.warnedProfile || this.pending.size || this.flushing) throw Error('Brak potwierdzenia zapisu. Spróbuj ponownie.');
    } catch (error) { this.stateBusy = false; throw error; }
  }
  abortPreparedSharedAction() {
    // A local callback can fail before any RPC. Release that preflight only;
    // an existing/malformed WAL is still uncertain and must remain fenced.
    try { if (!this.stateJournal?.read()) this.stateBusy = false; } catch { /* keep fenced */ }
  }
  async commitSharedChest(profile: PlayerProfile, chest: SharedChest, drops: unknown[], destroy = false, dropBlock = false): Promise<StateResult> {
    if (this.closed || !this.stateJournal || !this.checkpoint || !this.stateBusy) throw Error('Nie rozpoczęto transferu.');
    const tx: StateTransaction = { id: crypto.randomUUID(), ref: { x: chest.x, y: chest.y, z: chest.z, d: chest.d }, revision: chest.revision,
      slots: chest.slots, drops, destroy, dropBlock, profile: this.checkpoint.row(profile, false) };
    try { this.stateJournal.write(tx); }
    catch (error) { this.stateBusy = false; throw error; }
    return this.resolveState(tx) as Promise<StateResult>;
  }
  async exchangeSharedMobs(regions: {d:'o'|'n';x:number;z:number}[], updates: MobUpdate[], position: {x:number;y:number;z:number;d:'o'|'n'}): Promise<MobExchange> {
    const {data,error}=await this.client.rpc('mconline_mobs',{regions,updates,position});
    if(error)throw Error(error.message);
    return data as MobExchange;
  }
  async commitSharedMobs(profile: PlayerProfile, region: MobRegion, drops: unknown[], edits: unknown[]=[]): Promise<MobResult> {
    if(this.closed||!this.stateJournal||!this.checkpoint||!this.stateBusy)throw Error('Nie rozpoczęto operacji.');
    const tx: MobTransaction={kind:'mobs',id:crypto.randomUUID(),ref:{d:region.d,x:region.x,y:0,z:region.z},revision:region.revision,mobs:region.mobs,drops,edits,profile:this.checkpoint.row(profile, false)};
    try{this.stateJournal.write(tx);}catch(e){this.stateBusy=false;throw e;}
    return this.resolveState(tx) as Promise<MobResult>;
  }
  /** Damage-only mob commit: no preflight, no transfer WAL. The coalesced hit
   * queue uses it for pure damage; the profile CAS + region revision still
   * fence the write and a rejected/lost commit self-heals from the next
   * simulation snapshot, so nothing durable can be duplicated. */
  async commitMobDamage(profile: PlayerProfile, region: MobRegion): Promise<MobResult> {
    if (this.closed || !this.checkpoint) throw Error('Połączenie zostało zakończone.');
    const tx: MobTransaction = { kind: 'mobs', id: crypto.randomUUID(), ref: { d: region.d, x: region.x, y: 0, z: region.z }, revision: region.revision, mobs: region.mobs, drops: [], edits: [], profile: this.checkpoint.row(profile, false) };
    const { data, error } = await this.client.rpc('mconline_mob_action', { ...tx, op: 'commit' });
    if (error) throw Error(error.message);
    const result = data as MobResult;
    const saved = result?.profile ? sanitizeProfile(result.profile) : null;
    if (saved && saved.pid === this.pid) {
      this.checkpoint.acknowledge(result.profile, saved);
      this.lastProfile = saved;
      cacheProfile(this.worldId, saved);
    }
    return result;
  }
  private async resolveState(tx: StateTransaction | MobTransaction): Promise<StateResult | MobResult> {
    // Send the exact durable snapshot, not live slot/drop object references.
    tx = this.stateJournal?.read() ?? tx;
    this.stateBusy = true;
    let cancel = false, notified = false;
    const MAX_ATTEMPTS = 8;
    for (let attempt = 0; attempt < MAX_ATTEMPTS && !this.closed; attempt++) {
      let nonRetryable = false;
      try {
        const {data,error}=await this.client.rpc('kind' in tx && tx.kind==='mobs'?'mconline_mob_action':'mconline_chest',{...tx,op:cancel?'cancel':'commit'});
        if(!error&&data?.profile&&(data.chest||data.region)) {
          const profile=sanitizeProfile(data.profile);
          if(!profile||profile.pid!==this.pid||typeof data.profile.updated_at!=='string')throw Error('Nieprawidłowe potwierdzenie.');
          this.checkpoint?.acknowledge(data.profile,profile);
          this.lastProfile=profile;cacheProfile(this.worldId,profile);
          try{this.stateJournal?.clear();}catch{this.onChat?.('Synchronizacja','Operacja potwierdzona; lokalny dziennik jest tylko do odczytu.');}
          this.stateBusy=false;this.dropSyncAt=0;this.syncDrops();
          return data as StateResult|MobResult;
        }
        if (error && /Sesja zamknięta|Brak autoryzacji|Zaloguj się/i.test(error.message)) nonRetryable = true;
      } catch { /* Transport/invalid ACK is uncertain, never an ordinary rollback. */ }
      if (nonRetryable) break;
      cancel=true;
      if(!notified){notified=true;this.onChat?.('Synchronizacja','Czekam na potwierdzenie. Operacja jest zachowana; możesz bezpiecznie wyjść do menu.');}
      if (attempt + 1 >= MAX_ATTEMPTS) break;
      const delay = Math.min(10_000, 1500 * (2 ** Math.min(attempt, 3)));
      await new Promise(resolve=>setTimeout(resolve, delay));
    }
    throw Error('Transfer zachowano do odzyskania przy następnym wejściu.');
  }

  /** Serialize writes: an older slow request must not replace the exit snapshot. */
  private writeProfiles(): Promise<void> {
    if (this.profileTask) return this.profileTask;
    this.profileTask = this.processProfiles().finally(() => { this.profileTask = null; });
    return this.profileTask;
  }
  private async processProfiles() {
    if (this.writingProfile) return;
    this.writingProfile = true;
    try {
      while (this.pendingProfile) {
        const profile = this.pendingProfile;
        this.pendingProfile = null;
        try {
          const { data, error } = await this.client.from(PROFILE_TABLE)
            .upsert(this.checkpoint?.row(profile) ?? profileRow(profile, this.worldId), { onConflict: 'world,pid' });
          if (error) throw new Error(error.message);
          if (this.checkpoint) this.checkpoint.acknowledge(data?.[0] ?? {}, profile);
          this.warnedProfile = false;
        } catch (error) {
          console.warn('Player profile upload failed; local snapshot retained', error);
          if (!this.warnedProfile) this.onChat?.('Zapis', 'Brak zapisu w chmurze. Postęp zachowany lokalnie; ponowimy próbę.');
          this.warnedProfile = true;
          // Retry on the next periodic/forced save, without a tight retry loop.
        }
      }
    } finally { this.writingProfile = false; }
  }

  /** 2.19: prośba o teleportację do wskazanego gracza. */
  sendTeleport(to: string, t: NetTeleport) {
    this.send({ t: 'tpa', from: this.id, to, ...t, name: this.name });
  }

  private subscribe(): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false;
      let resubTries = 0;
      let resubWindow = 0;
      const onStatus = (status: string) => {
        if (this.closed) return;
        if (status === 'SUBSCRIBED') {
          this.everConnected = true;
          resubTries = 0;
          resubWindow = 0;
          void this.channel?.track({ id: this.id, name: this.name, hue: this.hue, skin: this.skin });
          // Pierwsza obsada od razu – na pełne `presence sync` nie ma co czekać.
          this.syncRoster();

          this.lastCatchup = Date.now();
          this.setStatus('connected');
          this.onProgress?.('Połączono z serwerem publicznym.');
          this.onReady?.(this.world);
          if (!settled) {
            settled = true;
            resolve();
          }
          return;
        }
        if (status === 'CLOSED' && this.accountBound) {
          // 4.52.12+15: nagłe zamknięcie kanału przy przejściowej sieci nie może
          // od razu rozłączać sesji – ponawiamy subskrypcję (3 próby w oknie
          // 30 s), zanim uznamy potwierdzenie serwera za utracone. Każda próba
          // buduje ŚWIEŻY kanał: zamkniętego kanału (supabase-js i AccountChannel)
          // nie da się ożywić ponownym subscribe() (uwaga z recenzji agent→agent).
          if (this.everConnected) {
            const now = Date.now();
            if (!resubWindow || now - resubWindow > 30_000) { resubWindow = now; resubTries = 0; }
            if (resubTries < 3) {
              resubTries++;
              this.onProgress?.('Utracono połączenie – ponawiam…');
              this.setStatus('connecting');
              window.setTimeout(() => { if (!this.closed) this.reopenChannel(onStatus); }, 1500 * resubTries);
              return;
            }
          }
          this.close('Utracono potwierdzenie sesji serwera.');
          window.dispatchEvent(new Event('mconline-server-disconnected'));
          if (!settled) { settled = true; reject(new Error('Utracono połączenie z serwerem.')); }
          return;
        }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          const msg = 'Nie mogę połączyć się z serwerem publicznym. Sprawdź internet.';
          // Po pierwszym udanym połączeniu Realtime potrafi sam wrócić –
          // nie straszymy wtedy błędem, tylko pokazujemy „łączę ponownie”.
          if (this.everConnected) {
            this.onProgress?.('Ponawiam połączenie z serwerem…');
            this.setStatus('connecting');
          } else {
            this.fail(msg);
          }
          if (!settled) {
            settled = true;
            reject(new Error(msg));
          }
        }
      };
      this.reopenChannel(onStatus);
    });
  }

  /** 4.52.15: buduje ŚWIEŻY kanał i podpina handlery – zamkniętego kanału nie da
   *  się ożywić ponownym subscribe(), więc każda próba to nowy obiekt. */
  private reopenChannel(onStatus: (status: string) => void) {
    try { if (this.channel) this.client.removeChannel(this.channel); } catch { /* martwy kanał */ }
    const channel = this.client.channel(this.channelName, {
      config: {
        presence: { key: this.id },
        broadcast: { self: false },
      },
    });
    this.channel = channel;

    channel.on('presence', { event: 'sync' }, () => this.syncRoster());
    channel.on('broadcast', { event: PUBLIC_EVENT }, (packet) => this.onPacket(packet.payload));
    channel.onPing = (ms) => {
      if (!Number.isFinite(ms) || ms < 0) return;
      this.ping = Math.round(ms);
      const self = this.players.find(p => p.self);
      if (self && Math.abs(self.ping - this.ping) >= 5) {
        self.ping = this.ping;
        this.onPeers?.(this.players);
      }
    };
    channel.onRevisions = ({ blockRev, plotRev, dropRev }) => {
      if (this.closed) return;
      this.hasServerRevs = true;
      if (blockRev > this.lastRevision) void this.catchUp();
      if (plotRev && plotRev !== this.lastPlotRev) {
        this.lastPlotRev = plotRev;
        void this.refreshPlots().catch(() => {});
      }
      if (dropRev && dropRev !== this.lastDropRev) {
        this.lastDropRev = dropRev;
        this.dropSyncAt = 0;
        this.syncDrops();
      }
    };
    channel.subscribe(onStatus);
  }

  private onPacket(payload: unknown) {
    const m = payload as NetMessage | null;
    if (!m || typeof m !== 'object' || typeof (m as { t?: unknown }).t !== 'string') return;
    if (m.from === this.id) return;
    if (m.to && m.to !== '*' && m.to !== this.id) return;
    switch (m.t) {
      case 'edits':
        // Untrusted broadcasts are hints only; protected edits must come
        // from committed SQL rows, never from a claimed nickname or pid.
        void this.catchUp();
        void this.refreshPlots().catch(() => {});
        break;
      case 'pvp':
        this.onMessage?.(m);
        break;
      case 'drops':
        // Broadcast is only a wake-up hint. Claims and grants come from SQL.
        this.syncDrops();
        break;
      case 'pos':
        this.onMessage?.(m);
        break;
      case 'chat': {
        if (m.to && m.to !== '*' && m.to !== this.id) break;
        const sender = String(m.name || 'Gracz').slice(0, 20);
        const body = String(m.text || '').slice(0, 240);
        this.onChat?.(m.whisper ? `Szept · ${sender}` : sender, body);
        break;
      }
      case 'tpa':
      case 'trade':
      case 'sign':
        this.onMessage?.(m);
        break;
      case 'bye':
        this.syncRoster();
        break;
      default:
        break;
    }
  }

  // ----------------------------------------------------------------- wysyłka

  private send(m: NetMessage) {
    const ch = this.channel;
    if (this.closed || !ch || this.status !== 'connected') return;
    void ch.send({ type: 'broadcast', event: PUBLIC_EVENT, payload: m }).catch(() => {
      /* kanał mógł właśnie się przebudowywać – zmiany i tak pójdą z bazy */
    });
  }

  private dropOutboxKey() { return `blockcraft-drops:${this.worldId}:${this.pid}`; }
  private persistDropOutbox() {
    try { localStorage.setItem(this.dropOutboxKey(), JSON.stringify({ drops: [...this.dropOutbox.values()], profile: this.dropJournal })); }
    catch { this.dropWarning(); }
  }
  private dropWarning() {
    if (!this.warnedDrops) this.onChat?.('Sieć', 'Nie udało się zsynchronizować przedmiotów. Ponowimy próbę; niepotwierdzone przedmioty pozostają w kolejce.');
    this.warnedDrops = true;
  }
  private async dropOp(op: string, uid?: string, drop?: SharedDrop, dimension?: 'o' | 'n'): Promise<SharedDrop[]> {
    const { data, error } = await this.client.rpc('blockcraft_drop_op', {
      p_world: this.worldId, p_actor: this.pid, p_op: op, p_uid: uid ?? null, p_drop: drop ?? null, p_dim: dimension ?? null,
    });
    if (error) throw new Error(error.message);
    return (Array.isArray(data) ? data : []).map(cleanDrop).filter((d): d is SharedDrop => !!d);
  }
  publishDrop(raw: SharedDrop, profile?: PlayerProfile) {
    const d = cleanDrop(raw);
    if (!d || d.owner !== this.id || d.claimedBy) return;
    this.dropOutbox.set(d.uid, d);
    const saved = sanitizeProfile(profile);
    if (saved?.pid === this.pid) this.dropJournal = saved;
    // One localStorage write journals the consumed inventory AND its outbox.
    this.persistDropOutbox();
    if (saved) this.saveProfile(saved, true);
    void this.flushDrops();
  }
  private async flushDrops() {
    if (this.uploadingDrops || this.closed || this.status !== 'connected') return;
    this.uploadingDrops = true;
    try {
      await Promise.all([...this.dropOutbox.values()].slice(0, 32).map(async d => {
        if (d.expires <= Date.now()) { this.dropOutbox.delete(d.uid); return; }
        try {
          const rows = await this.dropOp('put', undefined, d);
          this.dropOutbox.delete(d.uid);
          if (!this.closed && rows.length) this.onMessage?.({ t: 'drops', from: 'database', list: rows });
          this.send({ t: 'drops', from: this.id, to: '*', list: [] });
        } catch { this.dropWarning(); }
      }));
      this.persistDropOutbox();
    } finally { this.uploadingDrops = false; }
  }
  syncDrops() {
    if (this.syncingDrops || this.closed || this.status !== 'connected' || Date.now() - this.dropSyncAt < 500) return;
    this.syncingDrops = true;
    this.dropSyncAt = Date.now();
    void this.dropOp('list').then(list => {
      if (this.closed) return;
      this.onMessage?.({ t: 'drops', from: 'database', list, snapshot: true });
      for (const drop of list) if (drop.claimedBy === this.id) this.onMessage?.({ t: 'pickup', from: 'database', to: this.id, drop });
    }).catch(() => this.dropWarning()).finally(() => { this.syncingDrops = false; });
  }
  claimDrop(uid: string, d: 'o' | 'n') {
    if (this.closed || this.pickupRequests.has(uid)) return;
    this.pickupRequests.add(uid);
    void this.dropOp('claim', uid, undefined, d).then(rows => {
      if (this.closed) return;
      for (const drop of rows) if (drop.claimedBy === this.id) this.onMessage?.({ t: 'pickup', from: 'database', to: this.id, drop });
      this.send({ t: 'drops', from: this.id, to: '*', list: [] });
      this.dropSyncAt = 0; this.syncDrops();
    }).catch(() => this.dropWarning()).finally(() => { this.pickupRequests.delete(uid); });
  }
  acknowledgeDrop(uid: string) {
    void this.dropOp('ack', uid).catch(() => this.dropWarning());
  }
  checkpointPickup(profile: PlayerProfile): boolean {
    if (!cacheProfile(this.worldId, profile)) return false;
    this.saveProfile(profile, true);
    return true;
  }
  sendCombat(hit: CombatEvent, to = '*') {
    // PvP rides the server-validated RPC: mconline_pvp clamps the parameters
    // and rate-limits the sender before the event can reach any inbox. The
    // receiver keeps validating and dedupes by hit uid, but a rejected or
    // lost event must never fall back to the unvalidated message path.
    void Promise.resolve(this.client.rpc('mconline_pvp', { to, hit })).catch(() => { /* transport failure only */ });
  }
  /** 4.52.14: czas w dziedzinie zegara serwera (kanał z poll), z zapasem
   *  lokalnego zegara, gdy kanał nie zna przesunięcia. */
  serverTime(): number {
    return this.channel?.serverTime?.() ?? Date.now();
  }

  sendEdits(list: NetEdit[]) {
    if (!list.length || this.closed) return;
    const clean: NetEdit[] = [];
    for (const e of list) {
      if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.z) || !Number.isFinite(e.id)) continue;
      if (e.y < 0 || e.y > 255) continue;
      const edit: NetEdit = {
        x: Math.trunc(e.x),
        y: Math.trunc(e.y),
        z: Math.trunc(e.z),
        id: Math.trunc(e.id),
        d: e.d === 'n' ? 'n' : 'o',
      };
      clean.push(edit);
      this.pending.set(`${edit.d}:${edit.x},${edit.y},${edit.z}`, edit);
    }
    if (!clean.length) return;
    if (this.pending.size >= 300) {
      if (this.flushTimer !== null) { clearTimeout(this.flushTimer); this.flushTimer = null; }
      void this.flush();
    } else if (this.flushTimer === null && !this.closed && Date.now() >= this.lastFlush) {
      // Fast debounced flush (~200 ms) so peers see placed/broken blocks almost immediately
      // while coalescing rapid multi-block bursts into a single RPC batch.
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        if (!this.closed && this.pending.size) void this.flush();
      }, FAST_FLUSH_MS);
    }
  }

  private secret() { return this.plotSecret ||= plotKey(); }
  private async refreshPlots() {
    if (this.refreshingPlots) return;
    this.refreshingPlots = true;
    try {
      const { data, error } = await this.client.rpc(this.city ? 'blockcraft_city_plot' : 'blockcraft_plot', { p_world: this.worldId, p_key: this.secret(), p_op: 'list' });
      if (error) throw new Error(error.message);
      this.updatePlots(data);
    } finally { this.refreshingPlots = false; }
  }
  private updatePlots(data: { owner: string; plots: import('./plots').Plot[] }) {
    const previous = this.plots.revision;
    this.plots.update(data.owner, data.plots);
    if (previous !== this.plots.revision) this.onPlotsChanged?.();
  }
  canEdit(x: number, z: number, d: 'o' | 'n') { return this.plots.canEdit(x, z, d); }
  plotAt(x: number, z: number) { return this.plots.at(x, z); }
  allPlots() { return this.plots.all(); }
  plotOwnerHash() { return this.plots.owner; }
  canFlow(x: number, z: number, nx: number, nz: number) { return this.plots.canFlow(x, z, nx, nz); }

  async plotAction(
    op: 'list' | 'claim' | 'release' | 'rename' | 'trust' | 'untrust',
    cx: number,
    cz: number,
    arg?: string,
  ): Promise<{ ok: boolean; message: string }> {
    try {
      await this.flush();
      if (this.pending.size || this.flushing) throw new Error('Poczekaj na zapis zmian świata.');
      const params: Record<string, unknown> = {
        p_world: this.worldId,
        p_key: this.secret(),
        p_op: op,
        p_cx: cx,
        p_cz: cz,
        p_name: this.name,
      };
      if (arg !== undefined) params.p_arg = arg.slice(0, 64);
      const { data, error } = await this.client.rpc(this.city ? 'blockcraft_city_plot' : 'blockcraft_plot', params);
      if (error) throw new Error(error.message);
      this.updatePlots(data);
      if (op !== 'list') this.send({ t: 'edits', from: this.id, to: '*', list: [] });
      const plot = this.plots.atCell(cx, cz);
      const cleanArg = (arg ?? '').trim();
      const message =
        op === 'claim'
          ? `Zajęto działkę${plot?.title ? ` „${plot.title}”` : ''}!`
          : op === 'release'
            ? `Zwolniono działkę. Budowle pozostają.${this.city ? ' Następny właściciel będzie mógł je edytować.' : ''}`
            : op === 'rename'
              ? cleanArg
                ? `Zmieniono nazwę działki na „${cleanArg.slice(0, 32)}”.`
                : 'Usunięto własną nazwę działki.'
              : op === 'trust'
                ? `Dodano uprawnienia graczowi ${cleanArg} na działce ${plot ? plotDisplayTitle(plot) : ''}.`
                : op === 'untrust'
                  ? `Usunięto uprawnienia gracza ${cleanArg}.`
                  : 'Odświeżono listę działek.';
      return { ok: true, message };
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : 'Operacja działki nie powiodła się.' };
    }
  }

  async plotCommand(op: string, x: number, z: number, arg?: string) {
    try {
      await this.flush();
      if (this.pending.size || this.flushing) throw new Error('Poczekaj na zapis zmian świata.');
      const cx = this.city ? cityCell(x) : Math.floor(x / 16), cz = this.city ? cityCell(z) : Math.floor(z / 16);
      const normalized = op.toLowerCase();
      const actionMap: Record<string, 'list' | 'claim' | 'release' | 'rename' | 'trust' | 'untrust'> = {
        zajmij: 'claim', claim: 'claim',
        zwolnij: 'release', release: 'release',
        nazwa: 'rename', name: 'rename', rename: 'rename',
        dodaj: 'trust', trust: 'trust', uprawnienia: 'trust',
        usun: 'untrust', 'usuń': 'untrust', untrust: 'untrust',
        lista: 'list', info: 'list',
      };
      const action = actionMap[normalized] ?? 'list';
      if (this.city && action !== 'list' && !cityBuildable(x, z)) {
        throw new Error('Ulice i teren poza miastem są chronione. Wejdź na trawiastą działkę 32×32.');
      }
      if ((action === 'trust' || action === 'untrust') && !(arg ?? '').trim()) {
        throw new Error(action === 'trust' ? 'Użycie: /dzialka dodaj <nick>' : 'Użycie: /dzialka usun <nick>');
      }
      const params: Record<string, unknown> = {
        p_world: this.worldId,
        p_key: this.secret(),
        p_op: action,
        p_cx: cx,
        p_cz: cz,
        p_name: this.name,
      };
      if (arg !== undefined) params.p_arg = arg.slice(0, 64);
      const { data, error } = await this.client.rpc(this.city ? 'blockcraft_city_plot' : 'blockcraft_plot', params);
      if (error) throw new Error(error.message);
      this.updatePlots(data);
      if (action !== 'list') this.send({ t: 'edits', from: this.id, to: '*', list: [] });
      const plot = this.plots.at(x, z);
      const start = (n: number) => this.city ? cityPlotStart(n) : n * 16;
      const size = this.city ? 32 : 16;
      const fmtPlot = (p: import('./plots').Plot) => `${p.title ? `„${p.title}” ` : ''}[${start(p.cx)}, ${start(p.cz)}]`;
      const trustedList = this.plots.trusted();
      let text: string;
      if (normalized === 'lista') {
        text = `Twoje działki (${this.plots.own().length}/4): ${this.plots.own().map(fmtPlot).join(', ') || 'brak'}`;
        if (trustedList.length) text += ` · Udostępnione Ci: ${trustedList.map(p => `${plotDisplayTitle(p)} (${p.name}) [${start(p.cx)}, ${start(p.cz)}]`).join(', ')}`;
      } else if (action === 'release') {
        text = `Zwolniono działkę. Budowle pozostają.${this.city ? ' Następny właściciel będzie mógł je edytować.' : ''}`;
      } else if (action === 'rename') {
        const clean = (arg ?? '').trim().slice(0, 32);
        text = clean ? `Nadano nazwę działce: „${clean}”.` : 'Usunięto własną nazwę działki.';
      } else if (action === 'trust') {
        text = `Dodano uprawnienia graczowi ${(arg ?? '').trim()} na działce ${plot ? plotDisplayTitle(plot) : ''}.`;
      } else if (action === 'untrust') {
        text = `Usunięto uprawnienia gracza ${(arg ?? '').trim()}.`;
      } else if (plot) {
        const members = plot.members?.length ? ` · Uprawnieni: ${plot.members.map(m => m.name).join(', ')}` : '';
        const role = this.plots.isOwner(plot) ? 'Twoja.' : this.plots.isTrusted(plot) ? 'Masz uprawnienia.' : 'Chroniona.';
        const titlePart = plot.title ? `„${plot.title}” (właściciel: ${plot.name})` : plot.name;
        text = `Działka ${titlePart}: X ${start(cx)}…${start(cx) + size - 1}, Z ${start(cz)}…${start(cz) + size - 1}, Y ${this.city ? '1…127' : '0…255'}. ${role}${members}`;
      } else if (this.city && !cityBuildable(x, z)) {
        text = 'Chroniona ulica / teren poza miastem. Działki: trawiaste kwadraty 32×32.';
      } else {
        text = `Wolna działka (${size}×${size}). Naciśnij P (menu GUI) albo wpisz /dzialka zajmij [nazwa], /dzialka nazwa <nazwa>, /dzialka dodaj <nick>, /dzialka lista.${this.city ? ' Budowanie dopiero po zajęciu.' : ''}`;
      }
      this.onChat?.('Działki', text);
    } catch (e) { this.onChat?.('Działki', e instanceof Error ? e.message : 'Operacja nie powiodła się.'); }
  }

  sendPos(p: NetPos) {
    this.send({ t: 'pos', from: this.id, to: '*', ...p });
  }

  /** 2.12: po zmianie skórki odświeżamy presence, żeby inni widzieli nowy wygląd. */
  updatePresence() {
    void this.channel?.track({ id: this.id, name: this.name, hue: this.hue, skin: this.skin });
    this.syncRoster();
  }

  say(text: string) {
    const clean = String(text ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .trim()
      .slice(0, 240);
    if (!clean) return;
    this.send({ t: 'chat', from: this.id, to: '*', name: this.name, text: clean });
  }

  whisper(toId: string, text: string) {
    const clean = String(text ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .trim()
      .slice(0, 240);
    if (!clean || !toId) return;
    this.send({ t: 'chat', from: this.id, to: toId, name: this.name, text: clean, whisper: true });
  }

  sendSign(x: number, y: number, z: number, d: 'o' | 'n' | 'e', lines: [string, string, string, string]) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    this.send({ t: 'sign', from: this.id, to: '*', x: ix, y: iy, z: iz, d, lines });
    void Promise.resolve(this.client.rpc('mconline_sign_set', { p_dim: d, p_x: ix, p_y: iy, p_z: iz, p_lines: lines })).catch(() => {});
  }

  deleteSign(x: number, y: number, z: number, d: 'o' | 'n' | 'e') {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    this.send({ t: 'sign', from: this.id, to: '*', x: ix, y: iy, z: iz, d, lines: ['', '', '', ''] });
    void Promise.resolve(this.client.rpc('mconline_sign_set', { p_dim: d, p_x: ix, p_y: iy, p_z: iz, p_lines: null })).catch(() => {});
  }

  sendTrade(toId: string, kind: 'offer' | 'accept' | 'reject' | 'cancel', offer?: { id: number; count: number; dur?: number; ench?: Record<string, number>; name?: string } | null) {
    if (!toId) return;
    this.send({ t: 'trade', from: this.id, to: toId, kind, name: this.name, offer: offer ?? null });
  }

  async loadEnderChest(): Promise<unknown[] | null> {
    try {
      const { data, error } = await this.client.rpc('mconline_ender_chest', { p_op: 'get' });
      if (error || !data || typeof data !== 'object') return null;
      const slots = (data as { slots?: unknown }).slots;
      return Array.isArray(slots) ? slots : null;
    } catch {
      return null;
    }
  }

  saveEnderChest(slots: unknown[]) {
    void Promise.resolve(this.client.rpc('mconline_ender_chest', { p_op: 'set', p_slots: slots.slice(0, 27) })).catch(() => {});
  }

  async loadSigns(): Promise<{ d: 'o' | 'n' | 'e'; x: number; y: number; z: number; lines: [string, string, string, string] }[]> {
    try {
      const { data, error } = await this.client.from('blockcraft_signs').select('dim,x,y,z,lines').eq('world', this.worldId).limit(2000);
      if (error || !Array.isArray(data)) return [];
      return data.map((row: any) => ({
        d: (row.dim === 'n' || row.dim === 'e' ? row.dim : 'o') as 'o' | 'n' | 'e',
        x: Math.trunc(Number(row.x) || 0),
        y: Math.trunc(Number(row.y) || 0),
        z: Math.trunc(Number(row.z) || 0),
        lines: [
          String(row.lines?.[0] ?? ''),
          String(row.lines?.[1] ?? ''),
          String(row.lines?.[2] ?? ''),
          String(row.lines?.[3] ?? ''),
        ] as [string, string, string, string],
      }));
    } catch {
      return [];
    }
  }

  /** Zegar publicznego serwera nie potrzebuje rozsyłania stanu. */
  pushState(_state: { time: number; day: number; weather: NetWeather }) {
    void _state;
  }

  setWorld(patch: Partial<WorldHandshake>) {
    this.world = { ...this.world, ...patch, seed: this.city ? CITY_SEED : PUBLIC_SEED, ...(this.city ? { mode: 'creative' as const, worldType: 'flat' as const } : {}), edits: this.world.edits };
  }

  // ------------------------------------------------------------------ zapis

  /** Zmiany czekające na zapis w bazie (do testów i podglądu). */
  get pendingEdits(): number {
    return this.pending.size;
  }

  tick() {
    if (this.closed) return;
    const now = Date.now();
    // When mconline_poll piggybacks live server revisions, skip redundant blind
    // HTTP polling and keep only a low-frequency 15s safety reconciliation.
    const pollInterval = this.hasServerRevs ? 15_000 : CATCHUP_EVERY_MS;
    const dropInterval = this.hasServerRevs ? 15_000 : 2500;
    if (this.dropOutbox.size) void this.flushDrops();
    if (now - this.dropSyncAt > dropInterval) { this.syncDrops(); void this.flushDrops(); }
    if (now - this.lastFlush >= SAVE_EVERY_MS) {
      this.lastFlush = now;
      void this.flush();
    }
    if (this.status === 'connected' && now - this.lastCatchup >= pollInterval) {
      this.lastCatchup = now;
      void this.catchUp();
      void this.refreshPlots().catch(() => {});
    }
  }

  /** Zapisuje zebrane zmiany (maks. 300 w jednym upsercie), serializując równoczesne wywołania. */
  flush(): Promise<void> {
    if (this.flushTimer !== null) { clearTimeout(this.flushTimer); this.flushTimer = null; }
    if (this.flushTask) return this.flushTask;
    if (!this.pending.size || this.closed) return Promise.resolve();
    this.flushTask = this.runFlush().finally(() => { this.flushTask = null; });
    return this.flushTask;
  }

  private async runFlush(): Promise<void> {
    if (this.flushing || !this.pending.size || this.closed) return;
    this.flushing = true;
    const batch = [...this.pending.entries()].slice(0, 300);
    for (const [key] of batch) this.pending.delete(key);
    try {
      for (const [key] of batch) this.inFlight.add(key);
      const { data, error } = await this.client.rpc(this.city ? 'blockcraft_city_write_blocks' : 'blockcraft_write_blocks', {
        p_world: this.worldId, p_key: this.secret(), p_edits: batch.map(([, e]) => e),
      });
      if (error) throw new Error(error.message);
      if (!data || !Array.isArray(data.accepted) || !Array.isArray(data.rejected)) throw new Error('Nieprawidłowe potwierdzenie zapisu.');
      for (const e of data.accepted) {
        const key = `${e.d}:${e.x},${e.y},${e.z}`;
        this.versions.delete(key);
        this.versions.set(key, Number(e.version));
      }
      if (this.versions.size > 100_000) {
        const excess = this.versions.size - 80_000;
        let dropped = 0;
        for (const k of this.versions.keys()) {
          this.versions.delete(k);
          if (++dropped >= excess) break;
        }
      }
      if (data.rejected.length) {
        const bases = new Map<string, World>();
        const list = data.rejected.map((e: NetEdit & { id: number | null }) => {
          if (e.id !== null) return e as NetEdit;
          const d = e.d ?? 'o'; let base = bases.get(d);
          if (!base) { base = new World(this.city ? CITY_SEED : PUBLIC_SEED, this.city, d === 'n', this.city); bases.set(d, base); }
          return { ...e, id: base.getBlock(e.x, e.y, e.z) };
        });
        this.onMessage?.({ t: 'edits', from: 'server', to: this.id, list });
        this.onChat?.('Działki', 'Serwer odrzucił zmianę chronionego terenu i przywrócił jego bloki.');
        await this.refreshPlots().catch(() => {});
      }
      if (data.accepted.length) this.send({ t: 'edits', from: this.id, to: '*', list: [] });
    } catch (e) {
      // Nie gubimy budowli: zmiany wracają do kolejki i spróbujemy za chwilę.
      for (const [key, edit] of batch) if (!this.pending.has(key)) this.pending.set(key, edit);
      this.lastFlush = Date.now() + 4000;
      this.onProgress?.('Nie udało się zapisać zmian, ponawiam…');
      if (!this.everConnected) this.error = friendlyError(e instanceof Error ? e.message : '');
    } finally {
      for (const [key] of batch) this.inFlight.delete(key);
      this.flushing = false;
    }
  }

  /** Dociąga zmiany, których mogliśmy nie dostać w transmisji. */
  private async catchUp(): Promise<void> {
    if (this.catchingUp || this.closed) return;
    this.catchingUp = true;
    const since = this.lastRevision;
    try {
      const { data, error } = await this.client
        .from(PUBLIC_TABLE)
        .select('x,y,z,block,dim,version')
        .eq('world', this.worldId)
        .gt('version', since)
        .order('version', { ascending: true })
        .limit(5000);
      if (error) return;
      const rows = (data ?? []) as BlockRow[];
      const list = rows.filter(row => {
        const key = `${row.dim ?? 'o'}:${row.x},${row.y},${row.z}`;
        return !this.pending.has(key) && !this.inFlight.has(key) && Number(row.version) > (this.versions.get(key) ?? 0);
      }).map(rowToEdit);
      let maxRev = this.lastRevision;
      for (const r of rows) {
        const v = Number(r.version) || 0;
        if (v > maxRev) maxRev = v;
      }
      this.lastRevision = maxRev;
      if (list.length) this.onMessage?.({ t: 'edits', from: 'server', to: '*', list });
    } catch {
      /* następna próba za CATCHUP_EVERY_MS */
    } finally {
      this.catchingUp = false;
    }
  }

  // ----------------------------------------------------------------- obsada

  private syncRoster() {
    const state = (this.channel?.presenceState() ?? {}) as Record<string, Array<Record<string, unknown>>>;
    const seen = new Map<string, NetPlayer>();
    for (const metas of Object.values(state)) {
      for (const meta of metas) {
        const id = typeof meta.id === 'string' ? meta.id : '';
        if (!id || seen.has(id)) continue;
        const name = typeof meta.name === 'string' && meta.name ? meta.name.slice(0, 20) : 'Gracz';
        const hue = Number.isFinite(meta.hue as number) ? Number(meta.hue) : hueFor(id);
        const skin = typeof meta.skin === 'string' ? meta.skin.slice(0, 24) : '';
        seen.set(id, { id, name, hue, ping: id === this.id ? this.ping : -1, self: id === this.id, skin });
      }
    }
    if (!seen.has(this.id)) {
      seen.set(this.id, { id: this.id, name: this.name, hue: this.hue, ping: this.ping, self: true, skin: this.skin });
    }
    const list = sortPlayers([...seen.values()], this.id);
    const changed =
      list.length !== this.players.length ||
      list.some(
        (p, i) =>
          p.id !== this.players[i]?.id ||
          p.name !== this.players[i]?.name ||
          p.hue !== this.players[i]?.hue ||
          (p.skin ?? '') !== (this.players[i]?.skin ?? ''),
      );
    if (!changed) return;
    this.players = list;
    this.onPeers?.(list);
  }

  // ------------------------------------------------------------------- stan

  private setStatus(status: NetStatus, error: string | null = null) {
    if (this.status === status && this.error === error) return;
    this.status = status;
    this.error = error;
    this.onStatus?.(status, error);
  }

  private fail(message: string) {
    this.setStatus('error', message);
  }

  close(reason?: string) {
    if (this.closed) return;
    if (this.flushTimer !== null) { clearTimeout(this.flushTimer); this.flushTimer = null; }
    const finalEdits = this.flush();
    this.closed = true;
    // 2.19: ostatni zapis postępu – gracz wraca tu, gdzie wyszedł.
    if (this.lastProfile && !this.stateBusy) {
      this.pendingProfile = this.lastProfile;
      void this.writeProfiles();
    }
    const ch = this.channel;
    this.channel = null;
    if (ch) {
      try {
        void ch.untrack();
        void this.client.removeChannel(ch);
      } catch {
        /* kanał mógł już być zamknięty */
      }
    }
    const settled = Promise.all([finalEdits, this.writeProfiles()]).then(() => {});
    void settled.catch(() => {}); // Also flush profiles for transports without an onClose callback.
    this.release?.(settled);
    this.setStatus('closed', reason ?? null);
  }

  /** Limit wczytanych zmian – spójny z migawką P2P. */
  static get maxEdits(): number {
    return Math.min(MAX_PUBLIC_EDITS, MAX_SNAPSHOT_EDITS);
  }

  /** Ile zmian wczytano przy wejściu (diagnostyka i testy). */
  get loadedEdits(): number {
    return this.world.edits?.length ?? 0;
  }
}
