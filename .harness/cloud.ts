/** Synthetic devices/identities only; the SQL integration suite separately
 * exercises the deployed owner predicate/CAS/privileges with rolled-back fixtures. */
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { AccountWorlds, cloudState } from '../src/game/accountWorlds';
import { upsertSave, loadSaves, deleteSave, renameSave, setSaveNamespace, newSaveId, newSaveIdFor, replaceScopedSaves, registerSaveTarget, readSaveJournal, readScopedSaves, isCloudSaveId, SAVES_KEY, saveKey, importSaves, duplicateSave } from '../src/game/saves';
import { gateway } from '../supabase/functions/mconline-gateway/index';
const dom = new JSDOM('', { url: 'https://rejson59.github.io/mconline/' });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, Event: dom.window.Event, CustomEvent: dom.window.CustomEvent });
let checks = 0;
const check = (name: string, fn: () => void) => { fn(); checks++; console.log('✓ ' + name); };
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
let version = 0, offline = false;
const db = new Map<string, { revision: number; data: any }>();
const api = (owner: string): typeof fetch => (async (_url: unknown, options: RequestInit) => {
  if (offline) throw new Error('offline');
  const b = JSON.parse(String(options.body)), key = `${owner}:${b.p_id}`;
  if (b.p_op === 'list') return Response.json({ identity: { id: owner }, worlds: [...db].filter(([k]) => k.startsWith(owner + ':')).map(([, row]) => ({ id: row.data.id, ...row })) });
  const row = db.get(key);
  if ((row?.revision ?? 0) !== b.p_expected) return Response.json({ code: '40001' }, { status: 409 });
  if (b.p_op === 'delete') { db.delete(key); return Response.json({ revision: 0 }); }
  db.set(key, { revision: ++version, data: b.p_data }); return Response.json({ revision: version });
}) as typeof fetch;
try {
  localStorage.setItem(SAVES_KEY, JSON.stringify([{ id: 'legacy-local', seed: 7, name: 'Old local' }]));
  setSaveNamespace(A);
  const first = new AccountWorlds(A, 'Alice', 'synthetic-session-a-only', api(A));
  await first.refresh();
  check('fresh account does not import or erase device worlds', () => { assert.equal(loadSaves().length, 0); assert.match(localStorage.getItem(SAVES_KEY)!, /Old local/); });
  const id = newSaveId(); registerSaveTarget(id);
  upsertSave({ id, seed: 37, name: 'Cross-device', mods: { '1,2,3': 4 }, netherMods: { '1,2,3': 5 }, inv: [{ id: 1, count: 12 }], health: 13, pos: [1, 80, 3] });
  await first.sync();
  check('automatic queue uploads the entire snapshot and acknowledges its revision', () => { assert.equal(db.get(`${A}:${id}`)?.data.health, 13); assert.deepEqual(readSaveJournal(A).dirty, []); assert.equal(cloudState().phase, 'ready'); });
  const cache = localStorage.getItem(saveKey(A))!, journal = localStorage.getItem(`${saveKey(A)}:sync`)!;
  localStorage.removeItem(saveKey(A)); localStorage.removeItem(`${saveKey(A)}:sync`);
  const second = new AccountWorlds(A, 'Alice', 'synthetic-session-a-only', api(A));
  await second.refresh();
  check('a second device actually downloads blocks, Nether and inventory from server', () => { const world = loadSaves()[0]; assert.deepEqual(world.netherMods, { '1,2,3': 5 }); assert.deepEqual(world.inv, [{ id: 1, count: 12 }]); });
  upsertSave({ ...loadSaves()[0], health: 8 }); await second.sync();
  localStorage.setItem(saveKey(A), cache); localStorage.setItem(`${saveKey(A)}:sync`, journal);
  upsertSave({ ...loadSaves()[0], health: 19 }); await first.sync();
  check('two devices cannot silently overwrite each other', () => { assert.equal(cloudState().phase, 'conflict'); assert.equal(db.get(`${A}:${id}`)?.data.health, 8); assert.equal(loadSaves()[0].health, 19); assert.ok(readSaveJournal(A).conflicts.includes(id)); });
  setSaveNamespace(B);
  const other = new AccountWorlds(B, 'Bob', 'synthetic-session-b-only', api(B)); await other.refresh();
  check('another account sees an empty library', () => assert.equal(loadSaves().length, 0));
  upsertSave({ id, seed: 37, health: 17 }); // late cleanup of Alice's running Game
  check('late engine save remains bound to original owner', () => { assert.equal(readScopedSaves(B).length, 0); assert.equal(readScopedSaves(A)[0].health, 17); });
  const bid = newSaveId(); upsertSave({ id: bid, seed: 99, name: 'Offline progress' });
  offline = true; await other.sync();
  check('network outage keeps the dirty recovery snapshot and does not claim cloud success', () => { assert.equal(cloudState().phase, 'error'); assert.ok(readSaveJournal(B).dirty.includes(bid)); assert.equal(loadSaves()[0].seed, 99); });
  offline = false; await other.refresh();
  check('reopening/retrying uploads an unchanged-base offline recovery', () => { assert.equal(db.get(`${B}:${bid}`)?.data.seed, 99); assert.equal(readSaveJournal(B).dirty.length, 0); });
  const copy = duplicateSave(bid)!; await other.sync();
  check('duplicate world has account-bound independent identity', () => { assert.ok(copy.startsWith(`a${B}_`)); assert.ok(db.has(`${B}:${copy}`)); });
  deleteSave(copy); await other.sync();
  check('deletion is revision checked and synced', () => assert.ok(!db.has(`${B}:${copy}`)));
  importSaves(JSON.stringify({ saves: [{ id: 'legacy-local', seed: 7 }] }));
  check('explicit old-world import is a new cloud copy, not a write into guest library', () => { assert.ok(loadSaves().some(w => w.id.startsWith(`a${B}_`) && w.seed === 7)); assert.match(localStorage.getItem(SAVES_KEY)!, /Old local/); });
  const before = localStorage.getItem(saveKey(B)); other.stop(); await other.refresh();
  check('stopped account cannot apply a late cloud response', () => assert.equal(localStorage.getItem(saveKey(B)), before));
  // 4.52.12: naprawa „Nieprawidłowy identyfikator świata.” – światy z id spoza
  // schematu konta (gościnne `w…` sprzed logowania) są przepisywane, a nie
  // wysyłane do RPC w kółko.
  const C = '33333333-3333-4333-8333-333333333333';
  const sent: string[] = [];
  const apiC = (async (_url: unknown, options: RequestInit) => {
    const b = JSON.parse(String(options.body));
    if (b.p_op === 'list') return Response.json({ identity: { id: C }, worlds: [...db].filter(([k]) => k.startsWith(C + ':')).map(([, row]) => ({ id: row.data.id, ...row })) });
    sent.push(String(b.p_id));
    const key = `${C}:${b.p_id}`;
    const row = db.get(key);
    if ((row?.revision ?? 0) !== b.p_expected) return Response.json({ code: '40001' }, { status: 409 });
    if (b.p_op === 'delete') { db.delete(key); return Response.json({ revision: 0 }); }
    db.set(key, { revision: ++version, data: b.p_data }); return Response.json({ revision: version });
  }) as typeof fetch;
  setSaveNamespace(C);
  const third = new AccountWorlds(C, 'Cara', 'synthetic-session-c-only', apiC);
  await third.refresh();
  const guestId = 'w' + Date.now().toString(36);
  const remapped = upsertSave({ id: guestId, seed: 5, name: 'Gość' });
  check('guest-id world under an account is remapped to the account id scheme', () => {
    assert.notEqual(remapped, guestId);
    assert.ok(isCloudSaveId(C, remapped));
    assert.ok(readScopedSaves(C).some((w) => w.id === remapped));
    assert.ok(!readScopedSaves(C).some((w) => w.id === guestId));
  });
  await third.sync();
  check('remapped world uploads under its new id and clears the queue', () => {
    assert.ok(db.has(`${C}:${remapped}`));
    assert.ok(sent.every((id) => isCloudSaveId(C, id)));
    assert.deepEqual(readSaveJournal(C).dirty, []);
    assert.equal(cloudState().phase, 'ready');
  });
  localStorage.setItem(saveKey(C), JSON.stringify([{ id: 'wlegacy', seed: 11, name: 'Stary' }]));
  localStorage.removeItem(`${saveKey(C)}:sync`);
  await third.refresh();
  check('pre-existing foreign id is normalized on refresh, not sent to the world RPC', () => {
    const migrated = readScopedSaves(C).find((w) => w.seed === 11);
    assert.ok(migrated && isCloudSaveId(C, migrated.id));
    assert.ok(!readScopedSaves(C).some((w) => w.id === 'wlegacy'));
    assert.ok(!sent.includes('wlegacy'));
    assert.equal(db.get(`${C}:${migrated!.id}`)?.data.seed, 11);
    assert.deepEqual(readSaveJournal(C).dirty, []);
  });
  const liveId = upsertSave({ id: `a${C}_${crypto.randomUUID()}`, seed: 21, name: 'W trakcie', health: 1 });
  let midFlight: (() => void) | null = null;
  const apiD = (async (_url: unknown, options: RequestInit) => {
    const b = JSON.parse(String(options.body));
    if (b.p_op === 'list') return Response.json({ identity: { id: C }, worlds: [...db].filter(([k]) => k.startsWith(C + ':')).map(([, row]) => ({ id: row.data.id, ...row })) });
    if (b.p_op === 'put' && b.p_id === liveId && midFlight) { const f = midFlight; midFlight = null; f(); }
    const key = `${C}:${b.p_id}`;
    const row = db.get(key);
    if ((row?.revision ?? 0) !== b.p_expected) return Response.json({ code: '40001' }, { status: 409 });
    if (b.p_op === 'delete') { db.delete(key); return Response.json({ revision: 0 }); }
    db.set(key, { revision: ++version, data: b.p_data }); return Response.json({ revision: version });
  }) as typeof fetch;
  const fourth = new AccountWorlds(C, 'Cara', 'synthetic-session-c-only', apiD);
  midFlight = () => { upsertSave({ ...readScopedSaves(C).find((w) => w.id === liveId)!, health: 2 }); };
  await fourth.sync(); await fourth.sync();
  check('a save landing during an in-flight upload is re-queued and reaches the cloud', () => {
    assert.equal(db.get(`${C}:${liveId}`)?.data.health, 2);
    assert.deepEqual(readSaveJournal(C).dirty, []);
  });
  // 4.52.15: delete/rename rozwiązują właściciela z identyfikatora świata, nie
  // z bieżącej przestrzeni nazw (uwaga z recenzji agent→agent).
  const ownerA = '55555555-5555-4555-8555-555555555555';
  const ownerB = '66666666-6666-4666-8666-666666666666';
  const foreignId = newSaveIdFor(ownerA);
  replaceScopedSaves(ownerA, [{ id: foreignId, seed: 31, name: 'Obcy', updated: Date.now(), favorite: false } as never]);
  setSaveNamespace(ownerB);
  check('rename resolves the owner library from the world id, not the current namespace', () => {
    assert.equal(renameSave(foreignId, 'Po zmianie'), true);
    assert.ok(readScopedSaves(ownerA).some((w) => w.id === foreignId && w.name === 'Po zmianie'));
  });
  check('delete resolves the owner library from the world id, not the current namespace', () => {
    assert.equal(deleteSave(foreignId), true);
    assert.ok(!readScopedSaves(ownerA).some((w) => w.id === foreignId));
    assert.ok(!readScopedSaves(ownerB).some((w) => w.id === foreignId));
  });
  setSaveNamespace(C);
  const calls: { path: string; body: any }[] = [];
  let valid = true, busy = false;
  const upstream = (async (url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(String(init.body)) : null; calls.push({ path: url, body });
    if (url.includes('mconline_identity')) return valid ? Response.json({ id: A, username: 'Alice' }) : Response.json({ error: 'invalid' }, { status: 401 });
    if (url.includes('mconline_member') && busy) return Response.json({code:'P0409',message:'Serwer pamięta wcześniejsze połączenie konta.'},{status:400});
    if (url.includes('mconline_member')) return Response.json({ pid: 'p' + 'a'.repeat(19), capability: 'server-only-capability', username: 'Alice', cursor: 42 });
    return Response.json([]);
  }) as typeof fetch;
  const handle = gateway('https://world.invalid', 'server-role-test-value', upstream);
  const send = (body: unknown, origin = 'https://rejson59.github.io') => handle(new Request('https://world.invalid/functions/v1/mconline-gateway', { method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
  const base = { token: 'synthetic-session-only', world: 'public', session: crypto.randomUUID() };
  let r = await send({ ...base, token: '', op: 'read' });
  check('anonymous caller never reaches service-role database', () => { assert.equal(r.status, 401); assert.equal(calls.length, 0); });
  valid = false; r = await send({ ...base, op: 'join' });
  check('revoked or forged general session is rejected server-side', () => { assert.equal(r.status, 401); assert.equal(calls.length, 1); });
  valid = true; r = await send({ ...base, op: 'join' }); const joined = await r.json();
  check('join exposes neither service key nor plot capability', () => { assert.equal(joined.data.cursor, 42); assert.ok(!JSON.stringify(joined).includes('capability')); assert.ok(!JSON.stringify(joined).includes('server-role')); });
  await send({ ...base, op: 'profile', args: { world: 'city', pid: 'victim', name: 'Forged', x: 5, y: 80, z: 7, inv: '[]', updated_at: '2099-01-01T00:00:00.000Z', capability: 'attack' } });
  check('profile write is atomic and bound to verified account/world/name, not an arbitrary REST upsert', () => { const row = calls.at(-1)!.body; assert.equal(row.p_account, A); assert.equal(row.p_world, 'public'); assert.equal(row.p_username, 'Alice'); assert.ok(!('pid' in row.p_profile)); assert.ok(!('name' in row.p_profile)); assert.ok(!('updated_at' in row.p_profile)); assert.ok(!('capability' in row.p_profile)); assert.ok(calls.at(-1)!.path.endsWith('/rpc/mconline_profile')); });
  await send({ ...base, op: 'leave', args: { profile: { inv:'[]', armor:'[]', mconline_guard:true, mconline_base:null, mconline_save:'test-save' } } });
  check('final inventory checkpoint and leave use one fenced SQL transaction',()=>{const args=calls.at(-1)!.body;assert.equal(args.p_leave,true);assert.equal(args.p_guard,true);assert.equal(args.p_account,A);assert.equal(args.p_session,base.session);assert.equal(args.p_save,'test-save');});
  await send({ ...base, op: 'rpc', args: { name: 'blockcraft_plot', params: { p_world: 'city', p_key: 'forged', p_op: 'claim', p_name: 'Forged' } } });
  check('plot capability is chosen server-side and stable for the account', () => { const args = calls.at(-1)!.body; assert.equal(args.p_key, 'server-only-capability'); assert.equal(args.p_world, 'public'); assert.equal(args.p_name, 'Alice'); assert.ok(!('p_arg' in args)); });
  await send({ ...base, op: 'rpc', args: { name: 'blockcraft_plot', params: { p_world: 'city', p_key: 'forged', p_op: 'trust', p_cx: 2, p_cz: -1, p_name: 'Forged', p_arg: 'Bob' } } });
  check('plot rename/trust forwards optional p_arg while still binding world, key and username server-side', () => { const args = calls.at(-1)!.body; assert.equal(args.p_key, 'server-only-capability'); assert.equal(args.p_world, 'public'); assert.equal(args.p_name, 'Alice'); assert.equal(args.p_op, 'trust'); assert.equal(args.p_arg, 'Bob'); });
  await send({ ...base, op: 'read', args: { table: 'blockcraft_players', select: '*', pid: 'victim' } });
  check('profile read also binds the verified player', () => assert.match(calls.at(-1)!.path, /pid=eq.paaaaaaaaaaaaaaaaaaa/));
  r = await send({ ...base, op: 'rpc', args: { name: 'community_whoami', params: {} } });
  check('arbitrary RPC forwarding is forbidden', () => assert.equal(r.status, 409));
  for(const name of ['mconline_chest','mconline_mobs','mconline_mob_action','mconline_pvp']) {
    await send({...base,op:'rpc',args:{name,params:{p_account:B,p_world:'city',p_session:'forged',ref:{d:'o',x:1,y:65,z:1}}}});
    check(name+' uses verified account/session/world, not caller overrides',()=>{const args=calls.at(-1)!.body;assert.equal(args.p_account,A);assert.equal(args.p_session,base.session);assert.equal(args.p_world,'public');assert.equal(args.p_username,'Alice');assert.ok(calls.at(-1)!.path.endsWith('/rpc/'+name));});
  }
  const count = calls.length; r = await send({ ...base, op: 'join' }, 'https://rejson59.github.io.evil.invalid');
  check('lookalike origin is rejected before receiving account authority', () => { assert.equal(r.status, 403); assert.equal(calls.length, count); });
  busy=true; r=await send({...base,op:'join',args:{resume:'a'.repeat(64)}}); const conflict=await r.json();
  check('busy lease uses a structured recoverable conflict, not an invented device diagnosis',()=>{assert.equal(r.status,409);assert.equal(conflict.code,'ACCOUNT_IN_USE');});
  busy=false; await send({...base,op:'replace',args:{resume:'a'.repeat(64),p_account:B}});
  check('explicit recovery still binds verified account, nonce and tab proof on backend',()=>{const args=calls.at(-1)!.body;assert.equal(args.p_account,A);assert.equal(args.p_op,'replace');assert.equal(args.p_resume,'a'.repeat(64));assert.equal(args.p_session,base.session);});
  // Gateway hardening checks: malformed JSON/non-object, fake UUID, chunked oversized body, upstream HTML 502, single-RPC poll.
  const badJson = await handle(new Request('https://world.invalid/functions/v1/mconline-gateway', { method: 'POST', headers: { origin: 'https://rejson59.github.io', 'Content-Type': 'application/json' }, body: '[]' }));
  check('non-object JSON body returns 400', () => assert.equal(badJson.status, 400));
  const fakeUuid = await send({ ...base, session: '-'.repeat(36), op: 'join' });
  check('fake 36-hyphen UUID is rejected with 400', () => assert.equal(fakeUuid.status, 400));
  const bigChunked = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(600000)); c.close(); } });
  const tooLarge = await handle(new Request('https://world.invalid/functions/v1/mconline-gateway', { method: 'POST', headers: { origin: 'https://rejson59.github.io', 'Content-Type': 'application/json' }, body: bigChunked, duplex: 'half' } as RequestInit));
  check('chunked oversized body without Content-Length is rejected with 413', () => assert.equal(tooLarge.status, 413));
  const pollBefore = calls.length;
  await send({ ...base, op: 'poll', args: { since: 5, presence: {}, messages: [] } });
  check('poll executes mconline_poll directly without redundant mconline_member_v2 touch', () => {
    assert.equal(calls.length - pollBefore, 2); // 1 identity + 1 mconline_poll (not 3)
    assert.ok(calls.at(-1)!.path.endsWith('/rpc/mconline_poll'));
  });
  const badUpstream = gateway('https://world.invalid', 'server-role-test-value', (async (url: string) => {
    if (url.includes('mconline_identity')) return Response.json({ id: A, username: 'Alice' });
    return new Response('<html>502 Bad Gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } });
  }) as typeof fetch);
  const upstream502 = await badUpstream(new Request('https://world.invalid/functions/v1/mconline-gateway', { method: 'POST', headers: { origin: 'https://rejson59.github.io', 'Content-Type': 'application/json' }, body: JSON.stringify({ ...base, op: 'poll' }) }));
  check('upstream non-JSON HTML error maps to 503, not 400', () => assert.equal(upstream502.status, 503));
  first.stop(); second.stop();
  console.log(`${checks} cloud/gateway checks passed`);
} finally { setSaveNamespace(null); dom.window.close(); }
