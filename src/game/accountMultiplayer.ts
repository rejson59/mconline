/** Supabase-shaped adapter for the existing game protocol. No public Realtime
 * channel: inbox, roster, blocks, inventory, drops and plots all require a
 * server-verified account on EVERY HTTP call. No capability leaves the gateway. */
import type { OnlineClient } from './online';
import { currentAccountTransport, type MultiplayerDelivery } from './accountWorlds';
import { acquireTabLease, type TabLease } from './multiplayerLease';
type RecordData = Record<string, unknown>;
export interface ConnectionOptions { replace?: boolean; signal?: AbortSignal }
type Authority = ReturnType<typeof currentAccountTransport>;
export interface ConnectionEnvironment {
  acquire(owner: string): Promise<TabLease>;
  lifecycle?: Pick<Window, 'addEventListener' | 'removeEventListener' | 'dispatchEvent'>;
}
const opening = new Map<string, Promise<void>>();
const closing = new Map<string, Promise<void>>();
export function openAccountServer(world: 'public' | 'city', options: ConnectionOptions = {}) {
  return connectAccountServer(currentAccountTransport(), world, options, { acquire: acquireTabLease, lifecycle: window });
}
/** Exported for deterministic tests; production authority is obtained above. */
/** 4.52.15: próbka przesunięcia zegara serwera z korektą o połowę zmierzonego
 *  RTT (próbkowana PO odebraniu odpowiedzi, więc bez korekty byłaby spóźniona
 *  o pełne RTT). Czysta funkcja – pin w smoke. */
export function clockOffsetSample(nowMs: number, receivedAtMs: number, rttMs: number): number {
  return nowMs - (receivedAtMs - (Number.isFinite(rttMs) && rttMs > 0 ? rttMs : 0) / 2);
}
export async function connectAccountServer(authority: Authority, world: 'public' | 'city', options: ConnectionOptions, environment: ConnectionEnvironment) {
  while (opening.has(authority.owner)) await opening.get(authority.owner);
  let done!: () => void;
  const latch = new Promise<void>(resolve => { done = resolve; }); opening.set(authority.owner, latch);
  try { return await establishAccountServer(authority, world, options, environment); }
  finally { done(); if (opening.get(authority.owner) === latch) opening.delete(authority.owner); }
}
async function establishAccountServer(authority: Authority, world: 'public' | 'city', options: ConnectionOptions, environment: ConnectionEnvironment) {
  await closing.get(authority.owner);
  options.signal?.throwIfAborted();
  const guard = await environment.acquire(authority.owner);
  const session = crypto.randomUUID(); // Fresh generation fences old leave/touch after reload.
  const pending = new Set<Promise<unknown>>();
  const raw = (op: string, args?: unknown, delivery?: MultiplayerDelivery) => authority.request(op, world, session, args, delivery);
  const request = (op: string, args?: unknown) => {
    const task = raw(op, args); pending.add(task);
    void task.finally(() => pending.delete(task)).catch(() => {}); return task;
  };
  let closed = false, releasing: Promise<void> | null = null;
  const channels = new Set<AccountChannel>();
  let exitProfile: (() => RecordData | null) | undefined;
  const release = (settled: Promise<unknown> = Promise.resolve(), immediate = false): Promise<void> => {
    if (releasing) return releasing;
    for (const channel of channels) channel.close();
    environment.lifecycle?.removeEventListener('pagehide', pagehide);
    options.signal?.removeEventListener('abort', cancelled);
    releasing = (async () => {
      if (!immediate) { await Promise.allSettled([settled]); await Promise.allSettled([...pending]); }
      closed = true;
      try {
        const profile = immediate ? exitProfile?.() : null;
        const checkpoint = profile && new TextEncoder().encode(JSON.stringify(profile)).length <= 48000 ? { profile } : undefined;
        await raw('leave', checkpoint, { keepalive: immediate, timeout: 5000 });
      }
      catch { /* An ambiguous leave is recovered by resume/fencing, never by resetting other users. */ }
      finally { try { await guard.unlock(); } catch { /* Lost document/lock is already released. */ } }
    })();
    closing.set(authority.owner, releasing);
    void releasing.finally(() => { if (closing.get(authority.owner) === releasing) closing.delete(authority.owner); });
    return releasing;
  };
  const cancelled = () => { void release(); };
  const pagehide = () => {
    // pagehide also covers reload/navigation; process kills still use safe resume.
    const restored = (event: Event) => {
      if ((event as PageTransitionEvent).persisted) environment.lifecycle?.dispatchEvent(new Event('mconline-server-disconnected'));
    };
    environment.lifecycle?.addEventListener('pageshow', restored, { once: true });
    void release(Promise.resolve(), true);
  };
  try {
    options.signal?.throwIfAborted();
    const joined = await request(options.replace ? 'replace' : 'join', { resume: guard.resume }) as { pid: string; username: string; cursor: number };
    options.signal?.throwIfAborted();
    const call = async (op: string, args?: unknown) => {
      if (closed) return { data: null, error: { message: 'Sesja zamknięta.' } };
      try { return { data: await request(op, args), error: null }; }
      catch (error) { return { data: null, error: { message: error instanceof Error ? error.message : 'Błąd połączenia.' } }; }
    };
    const client = {
      setExitProfile: (get: () => RecordData | null) => { exitProfile = get; },
      from: (table: string) => new AccountQuery(table, call),
      rpc: (name: string, params: RecordData) => call('rpc', { name, params }),
      channel: () => { const channel = new AccountChannel(request, joined.cursor ?? 0); channels.add(channel); return channel; },
      removeChannel: (channel: AccountChannel) => { channel.close(); channels.delete(channel); },
    };
    environment.lifecycle?.addEventListener('pagehide', pagehide);
    options.signal?.addEventListener('abort', cancelled, { once: true });
    return { pid: joined.pid, name: joined.username, client: client as unknown as OnlineClient, release };
  } catch (error) {
    // A timeout may hide a committed join. Clean up the SAME generation even
    // when there was no response; a delayed cleanup cannot remove a newer join.
    await release(); throw error;
  }
}

class AccountQuery {
  private args: RecordData;
  private op = 'read';
  constructor(table: string, private call: (op: string, args: RecordData) => Promise<unknown>) { this.args = { table }; }
  select(select: string) { this.args.select = select; return this; }
  eq(_field: string, _value: unknown) { return this; } // Backend binds world/pid; client filters are NOT authority.
  gt(field: string, value: number) { if (field === 'version') this.args.after = value; return this; }
  order(order: string, options: { ascending: boolean }) { Object.assign(this.args, { order, ascending: options.ascending }); return this; }
  limit(limit: number) { this.args.limit = limit; return this; }
  range(from: number, to: number) { Object.assign(this.args, { offset: from, limit: to - from + 1 }); return this; }
  upsert(row: RecordData) { this.op = 'profile'; this.args = row; return this; }
  then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) { return this.call(this.op, this.args).then(resolve, reject); }
}
class AccountChannel {
  private listeners: { kind: string; callback: (value?: any) => void }[] = [];
  private status?: (status: string) => void;
  private roster: RecordData = {};
  private presence: RecordData = {};
  private messages: RecordData[] = [];
  private stopped = false;
  private timer?: ReturnType<typeof setTimeout>;
  private inFlight = false;
  private subscribed = false;
  private failures = 0;
  /** 4.52.14: przesunięcie zegara serwera (now_ms z poll) – trafienia PvP są
   *  stemplowane czasem serwera, więc zegar gracza nie może ich unieważnić. */
  private clockOffsetMs = 0;
  private clockSampled = false;
  onRevisions?: (rev: { blockRev: number; plotRev: string; dropRev: string }) => void;
  onPing?: (ms: number) => void;
  constructor(private request: (op: string, args?: unknown) => Promise<any>, private cursor: number) {}
  serverTime(): number { return Date.now() + this.clockOffsetMs; }
  on(kind: string, _filter: unknown, callback: (value?: any) => void) { this.listeners.push({ kind, callback }); return this; }
  subscribe(callback: (status: string) => void) {
    this.status = callback;
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisible);
    void this.poll();
    return this;
  }
  presenceState() { return this.roster; }
  async track(value: RecordData) { this.presence = value; return 'ok'; }
  async untrack() { return 'ok'; }
  async send(packet: { payload: RecordData }) {
    if (this.stopped) return 'error';
    // Only the latest position matters; reliable transient events retain their
    // id across retries so an ambiguous HTTP failure cannot duplicate PvP/chat.
    if (packet.payload.t === 'pos') this.messages = this.messages.filter(m => m.t !== 'pos');
    if (this.messages.length >= 400) throw new Error('Kolejka serwera jest pełna.');
    this.messages.push({ ...packet.payload, _mid: crypto.randomUUID() }); return 'ok';
  }
  close() {
    this.stopped = true;
    clearTimeout(this.timer);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisible);
  }
  /** A throttled background tab polls once a minute; poll immediately on wake
   * so the lease, roster and inbox never sit stale while the game is visible. */
  private onVisible = () => {
    if (this.stopped || document.visibilityState !== 'visible') return;
    clearTimeout(this.timer);
    if (!this.inFlight) void this.poll();
  };
  private async poll() {
    if (this.stopped || this.inFlight) return;
    this.inFlight = true;
    try {
      await this.pollOnce();
    } finally {
      this.inFlight = false;
    }
  }
  private async pollOnce() {
    const batch = this.messages.slice(0, 40);
    const started = performance.now();
    try {
      const data = await this.request('poll', { since: this.cursor, presence: this.presence, messages: batch });
      if (this.stopped) return;
      const elapsed = performance.now() - started;
      this.onPing?.(Math.round(elapsed));
      if (Number.isFinite(data.now_ms)) {
        // 4.52.15: próbka z korektą o połowę zmierzonego RTT (bez niej offset
        // był systematycznie spóźniony o pełne RTT) + twardy resync przy dużym
        // rozjeździe i ograniczenie do ±5 min (uwaga z recenzji agent→agent).
        const sample = clockOffsetSample(Number(data.now_ms), Date.now(), elapsed);
        if (!this.clockSampled || Math.abs(sample - this.clockOffsetMs) > 30_000) this.clockOffsetMs = sample;
        else this.clockOffsetMs = this.clockOffsetMs * 0.75 + sample * 0.25;
        this.clockOffsetMs = Math.max(-300_000, Math.min(300_000, this.clockOffsetMs));
        this.clockSampled = true;
      }
      const acknowledged = new Set(batch.map(m => m._mid));
      this.messages = this.messages.filter(m => !acknowledged.has(m._mid));
      this.cursor = data.cursor; this.roster = data.presence;
      this.failures = 0;
      if (!this.subscribed) { this.subscribed = true; this.status?.('SUBSCRIBED'); }
      for (const listener of this.listeners) if (listener.kind === 'presence') listener.callback();
      for (const message of data.messages) for (const listener of this.listeners) if (listener.kind === 'broadcast') listener.callback({ payload: message.payload });
      if (typeof data.block_rev === 'number') {
        this.onRevisions?.({
          blockRev: data.block_rev,
          plotRev: typeof data.plot_rev === 'string' ? data.plot_rev : '',
          dropRev: typeof data.drop_rev === 'string' ? data.drop_rev : '',
        });
      }
    } catch {
      if (this.stopped) return;
      this.failures++;
      // Allow brief network hiccups to recover gracefully before terminating
      // the session, while still invalidating expired/disconnected accounts.
      this.subscribed = false; this.status?.('CHANNEL_ERROR');
      if (this.failures >= 5) { this.close(); this.status?.('CLOSED'); return; }
    }
    if (!this.stopped) {
      const hidden = typeof document !== 'undefined' && document.hidden;
      const elapsed = performance.now() - started;
      // 4.52.15: rytm zależny od ruchu – z niepotwierdzonymi wiadomościami 150 ms
      // (pełna responsywność), bez nich 300 ms, w tle 3 s. O połowę mniej ruchu
      // na gracza przy bezczynności (uwaga o koszcie z recenzji agent→agent).
      const target = this.failures ? Math.min(1500, this.failures * 500) : hidden ? 3000 : this.messages.length ? 150 : 300;
      const delay = this.failures ? target : Math.max(25, target - elapsed);
      this.timer = setTimeout(() => void this.poll(), delay);
    }
  }
}
