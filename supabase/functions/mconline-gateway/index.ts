// Opaque general-site sessions are NOT Supabase JWTs. Verify every request
// against the account database before using the world project's service role.
// No tokens, capabilities or raw upstream errors are logged or returned.
const ACCOUNT = 'https://hzbqzfimtroixnldzjeq.supabase.co';
const ACCOUNT_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh6YnF6ZmltdHJvaXhubGR6amVxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1OTYzOTEsImV4cCI6MjEwODE3MjM5MX0.oeZWOaNd6p3wZBZQQu3QWjRHlrkxV_BFQRNSN-6YntE';
const ORIGIN = 'https://rejson59.github.io';
const MAX_BODY = 524288;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Obj = Record<string, any>;

const isPlainObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

async function boundedText(req: Request, max = MAX_BODY): Promise<string> {
  if (!req.body) return '';
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let text = '', bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > max) throw new RangeError('BODY_TOO_LARGE');
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function gateway(worldURL: string, serviceKey: string, request: typeof fetch = fetch) {
  return async (req: Request): Promise<Response> => {
    const headers = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'content-type, apikey, authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store', 'Content-Type': 'application/json', Vary: 'Origin' };
    const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers });
    // CORS isn't authentication; the token check below also protects non-browser callers.
    if (req.headers.get('origin') && req.headers.get('origin') !== ORIGIN) return response({ error: 'Niedozwolony origin.' }, 403);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (req.method !== 'POST') return response({ error: 'Wymagane POST.' }, 405);
    if (Number(req.headers.get('content-length')) > MAX_BODY) return response({ error: 'Zbyt duże żądanie.' }, 413);
    let b: Obj;
    try {
      const raw = await boundedText(req, MAX_BODY);
      const parsed: unknown = JSON.parse(raw);
      if (!isPlainObject(parsed)) return response({ error: 'Nieprawidłowy JSON.' }, 400);
      b = parsed;
    } catch (error) {
      if (error instanceof RangeError && error.message === 'BODY_TOO_LARGE') return response({ error: 'Zbyt duże żądanie.' }, 413);
      return response({ error: 'Nieprawidłowy JSON.' }, 400);
    }
    try {
      if (typeof b.token !== 'string' || b.token.length < 16 || b.token.length > 512) return response({ error: 'Zaloguj się, aby grać online.' }, 401);
      const identityResponse = await request(`${ACCOUNT}/rest/v1/rpc/mconline_identity`, { method: 'POST', headers: { apikey: ACCOUNT_KEY, Authorization: `Bearer ${ACCOUNT_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: b.token }), signal: AbortSignal.timeout(12000) });
      if (!identityResponse.ok) {
        await identityResponse.body?.cancel().catch(() => {});
        return response({ error: 'Nie można potwierdzić sesji konta. Zaloguj się ponownie.' }, identityResponse.status >= 500 ? 503 : 401);
      }
      const identity: unknown = await identityResponse.json();
      if (!isPlainObject(identity) || typeof identity.id !== 'string' || !UUID_RE.test(identity.id) || typeof identity.username !== 'string') return response({ error: 'Nieprawidłowa odpowiedź konta.' }, 503);
      if (!['public', 'city'].includes(b.world) || typeof b.session !== 'string' || !UUID_RE.test(b.session)) return response({ error: 'Nieprawidłowa sesja gry.' }, 400);
      const db = async (path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') => {
        const r = await request(`${worldURL}/rest/v1/${path}`, { method, headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000) });
        const result = await r.json();
        if (!r.ok) {
          // SQL messages are hand-written and do not contain RPC arguments.
          const message = isPlainObject(result) && typeof result.message === 'string' && !/token|capability|key|uuid|syntax|constraint|column|relation/i.test(result.message) ? result.message : 'Serwer odrzucił żądanie.';
          const error = new Error(message) as Error & { code?: string }; error.code = isPlainObject(result) ? result.code : undefined; throw error;
        }
        return result;
      };
      const rpc = (name: string, args: Obj) => db(`rpc/${name}`, args);
      const args = (isPlainObject(b.args) ? b.args : {}) as Obj;
      if (!['join','replace','leave','poll','read','profile','rpc'].includes(b.op)) return response({ error: 'Nieznana operacja.' }, 400);
      const saveProfile = async (profile: Obj, leave = false) => {
        const row: Obj = {};
        for (const field of ['x','y','z','yaw','pitch','health','hunger','inv','armor','xp','skin','dim','saturation','exhaustion','cursor','grid','enchantItem','offhand','status','unlocked','pickupReceipts']) if (Object.prototype.hasOwnProperty.call(profile,field)) row[field] = profile[field];
        return rpc('mconline_profile', { p_account: identity.id, p_username: identity.username, p_session: b.session, p_world: b.world, p_profile: row, p_guard: profile.mconline_guard === true, p_expected: profile.mconline_base ?? null, p_save: profile.mconline_save ?? null, p_leave: leave });
      };
      // A final checkpoint and leave MUST share one fenced SQL transaction.
      if (b.op === 'leave' && isPlainObject(args.profile)) return response({ data: await saveProfile(args.profile, true) });
      if (b.op === 'profile') return response({ data: await saveProfile(args) });
      // Self-fencing RPCs (poll, shared chests & shared mobs) verify and renew the lease inside SQL directly,
      // avoiding a redundant touch round-trip and double global advisory lock.
      if (b.op === 'poll') {
        const data = await rpc('mconline_poll', { p_account: identity.id, p_session: b.session, p_world: b.world, p_presence: isPlainObject(args.presence) ? args.presence : {}, p_messages: Array.isArray(args.messages) ? args.messages : [], p_since: Math.max(0, Math.trunc(Number(args.since) || 0)) });
        return response({ data });
      }
      if (b.op === 'rpc' && ['mconline_chest', 'mconline_mobs', 'mconline_mob_action', 'mconline_pvp'].includes(args.name)) {
        const a = isPlainObject(args.params) ? args.params : {};
        const data = await rpc(args.name, { p_account: identity.id, p_username: identity.username, p_session: b.session, p_world: b.world, p_args: a });
        return response({ data });
      }
      const member = await rpc('mconline_member_v2', { p_account: identity.id, p_username: identity.username, p_session: b.session, p_world: b.world, p_op: ['join','replace','leave'].includes(b.op) ? b.op : 'touch', p_resume: ['join','replace'].includes(b.op) ? args.resume ?? null : null });
      if (b.op === 'join' || b.op === 'replace') return response({ data: { pid: member.pid, username: member.username, cursor: member.cursor } });
      if (b.op === 'leave') return response({ data: null });
      let data: unknown;
      if (b.op === 'read') {
        const q = new URLSearchParams({ world: `eq.${b.world}` });
        if (args.table === 'blockcraft_players') { q.set('pid', `eq.${member.pid}`); q.set('select', '*'); q.set('limit', '1'); }
        else if (args.table === 'blockcraft_blocks') {
          const selects = ['version', 'x,y,z,block,dim', 'x,y,z,block,dim,version'];
          if (!selects.includes(args.select)) throw new Error('Nieprawidłowy odczyt bloków.');
          q.set('select', args.select);
          if (args.after !== undefined) q.set('version', `gt.${Math.max(0, Math.trunc(Number(args.after) || 0))}`);
          const order = ['id', 'version'].includes(args.order) ? args.order : 'id';
          q.set('order', `${order}.${args.ascending === false ? 'desc' : 'asc'}`);
          q.set('offset', String(Math.max(0, Math.min(400000, Math.trunc(Number(args.offset) || 0)))));
          q.set('limit', String(Math.max(1, Math.min(5000, Math.trunc(Number(args.limit) || 1000)))));
        } else if (args.table === 'blockcraft_signs') {
          q.set('select', 'dim,x,y,z,lines');
          q.set('limit', '2000');
        } else throw new Error('Niedozwolona tabela.');
        data = await db(`${args.table}?${q}`);
      } else if (b.op === 'rpc') {
        const city = b.world === 'city';
        const plot = city ? 'blockcraft_city_plot' : 'blockcraft_plot';
        const write = city ? 'blockcraft_city_write_blocks' : 'blockcraft_write_blocks';
        const a = isPlainObject(args.params) ? args.params : {};
        if (args.name === plot) {
          const payload: Record<string, unknown> = { p_world: b.world, p_key: member.capability, p_op: a.p_op, p_cx: a.p_cx ?? 0, p_cz: a.p_cz ?? 0, p_name: member.username };
          if (typeof a.p_arg === 'string' && a.p_arg.length > 0) payload.p_arg = a.p_arg.slice(0, 64);
          else if (a.p_arg === '') payload.p_arg = '';
          data = await rpc(plot, payload);
        }
        else if (args.name === write) data = await rpc(write, { p_world: b.world, p_key: member.capability, p_edits: a.p_edits });
        else if (args.name === 'blockcraft_drop_op') {
          const drop = a.p_drop == null ? null : isPlainObject(a.p_drop) ? { ...a.p_drop, owner: member.pid } : undefined;
          if (drop === undefined) return response({ error: 'Nieprawidłowy obiekt dropu.' }, 400);
          data = await rpc('blockcraft_drop_op', { p_world: b.world, p_actor: member.pid, p_op: a.p_op, p_drop: drop, p_uid: a.p_uid ?? null, p_dim: a.p_dim ?? null });
        } else if (args.name === 'mconline_sign_set') {
          const dim = a.p_dim === 'n' || a.p_dim === 'e' ? a.p_dim : 'o';
          const lines = a.p_lines === null ? null : Array.isArray(a.p_lines) ? a.p_lines.slice(0, 4).map((l: unknown) => String(l ?? '').slice(0, 20)) : null;
          data = await rpc('mconline_sign_set', { p_world: b.world, p_dim: dim, p_x: Math.trunc(Number(a.p_x) || 0), p_y: Math.trunc(Number(a.p_y) || 0), p_z: Math.trunc(Number(a.p_z) || 0), p_lines: lines });
        } else if (args.name === 'mconline_ender_chest') {
          const op = a.p_op === 'set' ? 'set' : 'get';
          const slots = op === 'set' && Array.isArray(a.p_slots) ? a.p_slots.slice(0, 27) : null;
          data = await rpc('mconline_ender_chest', { p_account: identity.id, p_op: op, p_slots: slots });
        } else throw new Error('Niedozwolona operacja serwera.');
      } else throw new Error('Nieznana operacja.');
      return response({ data });
    } catch (error) {
      if ((error as { code?: string })?.code === 'P0410') return response({ error: 'Zapis ekwipunku zmienił się. Kopia lokalna zachowana; nie nadpisano serwera.', code: 'PROFILE_CONFLICT' }, 409);
      if ((error as { code?: string })?.code === 'P0409') return response({ error: 'Serwer pamięta wcześniejsze połączenie konta. Może to być poprzednia karta lub inne urządzenie. Poczekaj do minuty albo świadomie odzyskaj połączenie.', code: 'ACCOUNT_IN_USE' }, 409);
      if (error instanceof SyntaxError) return response({ error: 'Nieprawidłowa odpowiedź serwera. Spróbuj ponownie.' }, 503);
      if (error instanceof Error && !/fetch|network|abort|timeout|json|token|apikey|bearer/i.test(error.message)) return response({ error: error.message.slice(0,240) }, 409);
      return response({ error: 'Brak połączenia z serwerem. Spróbuj ponownie.' }, 503);
    }
  };
}
// Deno environment secrets are supplied by Supabase, never copied to the client.
declare const Deno: { env: { get(key: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };
if (typeof Deno !== 'undefined') Deno.serve(gateway(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!));
