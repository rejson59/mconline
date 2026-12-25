/** Real PostgreSQL WASM/PLpgSQL semantics. Identity/plot writer stubs here are
 * NOT proof of live authorization; deployed tests exercise real membership. */
import assert from 'node:assert/strict';
import { fixtureDB } from './fixtures/shared-state-db.mjs';
const db = await fixtureDB();
const alice = crypto.randomUUID(),
  bob = crypto.randomUUID(),
  session = crypto.randomUUID();
const ref = { d: 'o', x: 4, y: 65, z: 4 },
  empty = () => Array(27).fill(null);
const profile = (inv = []) => ({
  inv: JSON.stringify([...inv, ...Array(48 - inv.length).fill(null)]),
  armor: '[]',
  x: 4,
  y: 65,
  z: 4,
  health: 20,
  hunger: 20,
});
const sql = async (q, p = []) => (await db.query(q, p)).rows[0];
const save = async (a, p) =>
  (
    await sql('select mconline_profile($1,$2,$3,$4,$5,false,null,null,false)->0 as p', [
      a,
      'Fixture',
      session,
      'public',
      p,
    ])
  ).p;
const call = async (a, args) =>
  (await sql('select mconline_chest($1,$2,$3,$4,$5) as r', [a, 'Fixture', session, 'public', args])).r;
let checks = 0;
const check = (label, condition) => {
  assert.ok(condition, label);
  checks++;
};
try {
  let pa = await save(alice, profile([{ id: 1, count: 7, name: 'metadata' }]));
  let pb = await save(bob, profile());
  let ca = await call(alice, { op: 'open', ref, seed: empty() });
  let cb = await call(bob, { op: 'open', ref, seed: empty() });
  check('both accounts read the same chest', JSON.stringify(ca.slots) === JSON.stringify(cb.slots));
  const tx = {
    op: 'commit',
    id: crypto.randomUUID(),
    ref,
    revision: ca.revision,
    slots: empty(),
    drops: [],
    profile: { ...profile(), mconline_base: pa.updated_at },
  };
  tx.slots[0] = { id: 1, count: 7, name: 'metadata' };
  const deposited = await call(alice, tx);
  check(
    'deposit commits atomically',
    deposited.committed &&
      JSON.parse(deposited.profile.inv)[0] === null &&
      deposited.chest.slots[0].count === 7,
  );
  const retry = await call(alice, tx);
  check(
    'lost ACK replay cannot deposit twice',
    retry.committed && retry.chest.revision === deposited.chest.revision,
  );
  cb = await call(bob, { op: 'open', ref, seed: empty() });
  check('depositor is not the only reader', cb.slots[0].name === 'metadata');
  const take = (a) => ({
    op: 'commit',
    id: crypto.randomUUID(),
    ref,
    revision: cb.revision,
    slots: empty(),
    drops: [],
    profile: { ...profile([{ id: 1, count: 7, name: 'metadata' }]), mconline_base: a.updated_at },
  });
  const [ra, rb] = await Promise.all([call(alice, take(deposited.profile)), call(bob, take(pb))]);
  check('two withdrawals have exactly one winner', Number(ra.committed) + Number(rb.committed) === 1);
  check('loser inventory is not credited', JSON.parse((ra.committed ? rb : ra).profile.inv)[0] === null);
  const denied = {
    op: 'commit',
    id: crypto.randomUUID(),
    ref,
    revision: ra.chest.revision,
    slots: empty(),
    drops: [],
    profile: { ...profile([{ id: 2, count: 64 }]), mconline_base: ra.profile.updated_at },
  };
  await assert.rejects(() => call(alice, denied), /bilans/);
  checks++;
  const cancelled = await call(alice, { ...denied, op: 'cancel' });
  check('explicit cancel resolves a rejected operation', !cancelled.committed);
  const delayed = await call(alice, denied);
  check('cancel tombstone fences a delayed original request', !delayed.committed);
  const p2 = await save(alice, profile()),
    r2 = { ...ref, x: 8 };
  const legacy = [{ id: 102, count: 3, dur: undefined, name: 'legacy' }, ...Array(26).fill(null)];
  const imported = await call(alice, { op: 'open', ref: r2, seed: empty(), legacy });
  const importedAgain = await call(alice, { op: 'open', ref: r2, seed: empty(), legacy });
  check(
    'legacy contents are durably imported once',
    imported.slots.filter(Boolean).length === 1 && importedAgain.slots.filter(Boolean).length === 1,
  );
  const otherImport = await call(bob, {
    op: 'open',
    ref: r2,
    seed: empty(),
    legacy: [{ id: 103, count: 4 }, ...Array(26).fill(null)],
  });
  check('different prior private contents are preserved', otherImport.slots.filter(Boolean).length === 2);
  const fullRef = { ...ref, x: 12 },
    full = Array.from({ length: 27 }, () => ({ id: 1, count: 64 }));
  const pending = await call(alice, { op: 'open', ref: fullRef, seed: full, legacy });
  check(
    'full container archives rather than destroys old contents',
    pending.legacyPending && pending.slots.every((s) => s.id === 1),
  );
  const archives = await sql('select count(*)::int n from mconline_chest_imports where not done');
  check('pending import remains stored', archives.n === 1);
  const before = await call(alice, { op: 'open', ref: r2, seed: empty() });
  const destroy = {
    op: 'commit',
    id: crypto.randomUUID(),
    ref: r2,
    revision: before.revision,
    destroy: true,
    profile: { ...profile(), mconline_base: p2.updated_at },
    slots: empty(),
    drops: before.slots
      .filter(Boolean)
      .map((stack, i) => ({ uid: 'fixture-' + i, stack, pos: [8.5, 65.5, 4.5], vel: [0, 2, 0] })),
  };
  const destroyed = await call(alice, destroy);
  check(
    'destroy debits contents and writes the block in one transaction',
    destroyed.committed && destroyed.chest.destroyed,
  );
  const dropCount = (await sql('select count(*)::int n from blockcraft_drops')).n;
  await call(alice, destroy);
  check(
    'destroy retry cannot duplicate drops',
    (await sql('select count(*)::int n from blockcraft_drops')).n === dropCount,
  );
  check('destroy wrote air', (await sql('select block from blockcraft_blocks where x=8')).block === 0);
  await db.exec(`update blockcraft_blocks set block=54 where x=8`);
  const replaced = await call(alice, { op: 'open', ref: r2, seed: legacy });
  check(
    'new chest at the same position starts empty',
    !replaced.destroyed && replaced.slots.every((s) => s === null),
  );
  // Security & data-integrity hardening checks (202612150001)
  const negDup = {
    op: 'commit',
    id: crypto.randomUUID(),
    ref: r2,
    revision: replaced.revision,
    slots: empty(),
    drops: [],
    profile: {
      ...profile([
        { id: 264, count: 64 },
        { id: 264, count: -64 },
      ]),
      mconline_base: destroyed.profile.updated_at,
    },
  };
  await assert.rejects(() => call(alice, negDup), /Nieprawidłowa liczba przedmiotów/);
  checks++;
  await assert.rejects(
    () => save(alice, profile([{ id: 264, count: -5 }])),
    /Nieprawidłowa liczba przedmiotów/,
  );
  checks++;
  await assert.rejects(
    () => call(alice, { op: 'open', ref: { ...ref, x: 20 }, seed: [{ id: 1, count: 99 }] }),
    /Nieprawidłowa liczba przedmiotów/,
  );
  checks++;
  // Non-chest block in blockcraft_blocks cannot be opened as a chest
  await db.exec(`insert into blockcraft_blocks(world,dim,x,y,z,block) values('public','o',24,65,4,1)`);
  await assert.rejects(
    () => call(alice, { op: 'open', ref: { ...ref, x: 24 }, seed: empty() }),
    /nie ma skrzyni/i,
  );
  checks++;
  // Malformed non-numeric 'created' in blockcraft_drop_op fails with controlled validation error (not 22P02)
  await assert.rejects(
    () =>
      sql(
        `select * from blockcraft_drop_op('public',$1,'put',$2,null,null)`,
        [
          'p' + alice.replaceAll('-', '').slice(0, 19),
          {
            uid: 'bad-created',
            owner: 'p' + alice.replaceAll('-', '').slice(0, 19),
            d: 'o',
            created: 'not-a-number',
            expires: Date.now() + 60000,
            pickupAfter: Date.now() + 1000,
            stack: { id: 1, count: 1 },
            pos: [0, 65, 0],
            vel: [0, 1, 0],
          },
        ],
      ),
    /Invalid drop/,
  );
  checks++;
  // Operations table has created_at and indexes exist
  const hasCreatedAt = await sql(
    `select count(*)::int n from information_schema.columns where table_name='mconline_chest_operations' and column_name='created_at'`,
  );
  check('mconline_chest_operations tracks created_at for pruning', hasCreatedAt.n === 1);
  const idxCount = await sql(
    `select count(*)::int n from pg_indexes where indexname in ('mconline_chest_operations_world_created','mconline_mob_hits_world_target','mconline_mob_hits_created','mconline_mob_regions_lease')`,
  );
  check('growth & lookup indexes installed', idxCount.n === 4);

  // Verify 202612150002 mconline_poll piggybacked revision cursors (block_rev, plot_rev, drop_rev)
  await db.exec(`
    create table if not exists public.mconline_members (
      account uuid primary key, pid text not null, username text not null,
      session text, world text, lease_until timestamptz, presence jsonb not null default '{}'::jsonb
    );
    create table if not exists public.mconline_messages (
      id bigserial primary key, world text not null, sender text not null,
      message_id text not null, payload jsonb not null, created_at timestamptz not null default now(),
      unique(world, sender, message_id)
    );
  `);
  await db.exec(
    await (await import('node:fs/promises')).readFile(
      new URL('../supabase/migrations/202612150002_multiplayer_responsiveness.sql', import.meta.url),
      'utf8',
    ),
  );
  const pollSess = crypto.randomUUID();
  await db.query(
    `insert into public.mconline_members(account, pid, username, session, world, lease_until, presence)
     values($1, 'palice00000000000000', 'Alice', $2, 'public', now() + interval '60 seconds', '{}'::jsonb)`,
    [alice, pollSess],
  );
  await db.exec(`insert into blockcraft_blocks(world,dim,x,y,z,block,version) values('public','o',99,65,99,1,777)`);
  const polled = (
    await db.query(`select public.mconline_poll($1,$2,'public','{"hue":10,"skin":"classic"}'::jsonb,'[]'::jsonb,0) r`, [
      alice,
      pollSess,
    ])
  ).rows[0].r;
  check('mconline_poll returns piggybacked block_rev >= 777', Number(polled.block_rev) >= 777);
  check('mconline_poll returns plot_rev and drop_rev strings', typeof polled.plot_rev === 'string' && typeof polled.drop_rev === 'string');

  // Verify 202612150004 plot custom titles, trusted members, block/chest authorization & live plot_rev
  const fsMod = await import('node:fs/promises');
  await db.exec(`alter table public.mconline_members add column if not exists capability text not null default '';`);
  const bobAcc = '22222222-2222-4222-8222-222222222222';
  const charlieAcc = '33333333-3333-4333-8333-333333333333';
  const aliceCap = 'a'.repeat(64);
  const bobCap = 'b'.repeat(64);
  const charlieCap = 'c'.repeat(64);
  await db.query(`update public.mconline_members set capability=$2 where account=$1`, [alice, aliceCap]);
  await db.query(
    `insert into public.mconline_members(account, pid, username, capability, session, world, lease_until, presence)
     values($1,'pbob0000000000000000','Bob',$2,'s-bob','public',now()+interval '60 seconds','{}'::jsonb),
           ($3,'pcharlie000000000000','Charlie',$4,'s-charlie','public',now()+interval '60 seconds','{}'::jsonb)
     on conflict(account) do update set capability=excluded.capability, username=excluded.username`,
    [bobAcc, bobCap, charlieAcc, charlieCap],
  );
  const plotMigration = await fsMod.readFile(
    new URL('../supabase/migrations/202612150004_plot_names_and_members.sql', import.meta.url),
    'utf8',
  );
  await db.exec(plotMigration);
  // Idempotent re-run
  await db.exec(plotMigration);
  checks++;

  // Survival: claim with initial custom title
  const claimed = (
    await db.query(`select public.blockcraft_plot('public',$1,'claim',4,5,'Alice','Twierdza Alicji') r`, [aliceCap])
  ).rows[0].r;
  const alicePlot = claimed.plots.find((p) => p.cx === 4 && p.cz === 5);
  check('claim stores custom plot title alongside owner username', alicePlot?.name === 'Alice' && alicePlot?.title === 'Twierdza Alicji');

  // Rename updates title and bumps mconline_poll.plot_rev
  const revBefore = (
    await db.query(`select public.mconline_poll($1,$2,'public','{"hue":10,"skin":"classic"}'::jsonb,'[]'::jsonb,0) r`, [alice, pollSess])
  ).rows[0].r.plot_rev;
  await new Promise((res) => setTimeout(res, 15));
  const renamed = (
    await db.query(`select public.blockcraft_plot('public',$1,'rename',4,5,'Alice','Zamek Północy') r`, [aliceCap])
  ).rows[0].r;
  const revAfter = (
    await db.query(`select public.mconline_poll($1,$2,'public','{"hue":10,"skin":"classic"}'::jsonb,'[]'::jsonb,0) r`, [alice, pollSess])
  ).rows[0].r.plot_rev;
  check('rename updates plot title', renamed.plots.find((p) => p.cx === 4 && p.cz === 5)?.title === 'Zamek Północy');
  check('rename advances mconline_poll.plot_rev for instant client refresh', revAfter !== revBefore);

  // Non-owner cannot rename or trust
  await assert.rejects(
    db.query(`select public.blockcraft_plot('public',$1,'rename',4,5,'Bob','Hacked')`, [bobCap]),
    /Tylko właściciel/,
  );
  await assert.rejects(
    db.query(`select public.blockcraft_plot('public',$1,'trust',4,5,'Alice','Alice')`, [aliceCap]),
    /właścicielem/,
  );
  await assert.rejects(
    db.query(`select public.blockcraft_plot('public',$1,'trust',4,5,'Alice','NieznanyGracz')`, [aliceCap]),
    /Nie znaleziono gracza/,
  );
  checks += 3;

  // Owner trusts Bob (case-insensitive lookup on server, private capability never leaves Postgres)
  const trusted = (
    await db.query(`select public.blockcraft_plot('public',$1,'trust',4,5,'Alice','bob') r`, [aliceCap])
  ).rows[0].r;
  const plotWithBob = trusted.plots.find((p) => p.cx === 4 && p.cz === 5);
  check('trust resolves canonical username and stores only 64-hex hash', plotWithBob?.members?.length === 1 && plotWithBob.members[0].name === 'Bob' && /^[a-f0-9]{64}$/.test(plotWithBob.members[0].hash) && plotWithBob.members[0].hash !== bobCap);

  // Trusted Bob can write blocks (including Etap C block 573) on Alice's plot; Charlie is rejected
  const bobWrite = (
    await db.query(`select public.blockcraft_write_blocks('public',$1,$2) r`, [bobCap, JSON.stringify([{ x: 65, y: 65, z: 81, id: 573, d: 'o' }])])
  ).rows[0].r;
  check('trusted plot member can build (including block 573) on owner plot', bobWrite.accepted.length === 1 && bobWrite.rejected.length === 0);
  const charlieWrite = (
    await db.query(`select public.blockcraft_write_blocks('public',$1,$2) r`, [charlieCap, JSON.stringify([{ x: 66, y: 65, z: 81, id: 1, d: 'o' }])])
  ).rows[0].r;
  check('untrusted player is still rejected on owner plot', charlieWrite.accepted.length === 0 && charlieWrite.rejected.length === 1);

  // Trusted Bob can access shared chests on Alice's plot; Charlie is rejected
  await db.query(`select public.mconline_container_access('public',$1,$2)`, [
    JSON.stringify({ capability: bobCap }),
    JSON.stringify({ x: 65, y: 65, z: 81, d: 'o' }),
  ]);
  checks++;
  await assert.rejects(
    db.query(`select public.mconline_container_access('public',$1,$2)`, [
      JSON.stringify({ capability: charlieCap }),
      JSON.stringify({ x: 65, y: 65, z: 81, d: 'o' }),
    ]),
    /To nie twoja działka/,
  );
  checks++;

  // Untrust Bob revokes both block writes and chest access immediately
  const untrusted = (
    await db.query(`select public.blockcraft_plot('public',$1,'untrust',4,5,'Alice','Bob') r`, [aliceCap])
  ).rows[0].r;
  check('untrust removes member from plot', untrusted.plots.find((p) => p.cx === 4 && p.cz === 5)?.members?.length === 0);
  const bobAfterUntrust = (
    await db.query(`select public.blockcraft_write_blocks('public',$1,$2) r`, [bobCap, JSON.stringify([{ x: 65, y: 66, z: 81, id: 1, d: 'o' }])])
  ).rows[0].r;
  check('revoked player can no longer build on plot', bobAfterUntrust.accepted.length === 0 && bobAfterUntrust.rejected.length === 1);

  // Builder City: claim with title, trust Bob, Bob edits parcel (18,18), road (2,2) stays protected
  const cityClaimed = (
    await db.query(`select public.blockcraft_city_plot('city',$1,'claim',0,0,'Alice','Ratusz') r`, [aliceCap])
  ).rows[0].r;
  check('city plot supports custom title', cityClaimed.plots.find((p) => p.cx === 0 && p.cz === 0)?.title === 'Ratusz');
  await db.query(`select public.blockcraft_city_plot('city',$1,'trust',0,0,'Alice','Bob')`, [aliceCap]);
  const bobCityWrite = (
    await db.query(`select public.blockcraft_city_write_blocks('city',$1,$2) r`, [
      bobCap,
      JSON.stringify([
        { x: 18, y: 65, z: 18, id: 573, d: 'o' },
        { x: 2, y: 65, z: 2, id: 1, d: 'o' },
      ]),
    ])
  ).rows[0].r;
  check('trusted member builds on city parcel while road remains protected', bobCityWrite.accepted.length === 1 && bobCityWrite.rejected.length === 1);

  // ---- 202612180001: poll allowlist, receipts cap, server-clamped PvP ----
  await db.exec(
    await fsMod.readFile(new URL('../supabase/migrations/202612180001_pvp_and_mob_polish.sql', import.meta.url), 'utf8'),
  );
  checks++; // migration applies cleanly with the multiplayer tables present
  // ---- 202612180003 (4.52.14): wspólny zegar serwera na szczycie poll ----
  await db.exec(
    await fsMod.readFile(new URL('../supabase/migrations/202612180003_poll_server_time.sql', import.meta.url), 'utf8'),
  );
  const timed = (
    await sql(`select public.mconline_poll($1,$2,'public','{"hue":10,"skin":"classic"}'::jsonb,'[]'::jsonb,0) r`, [alice, pollSess])
  ).r;
  check('mconline_poll returns the shared server clock as now_ms', Number.isFinite(Number(timed.now_ms)) && Math.abs(Number(timed.now_ms) - Date.now()) < 15000);

  const tradeSign = (
    await sql(`select public.mconline_poll($1,$2,'public','{"hue":1,"skin":"classic"}'::jsonb,$3,0) r`, [
      alice,
      pollSess,
      JSON.stringify([
        { t: 'trade', _mid: crypto.randomUUID(), to: 'pbob0000000000000000', kind: 'offer', offer: { id: 1, count: 1 } },
        { t: 'sign', _mid: crypto.randomUUID(), x: 1, y: 2, z: 3, d: 'o', lines: ['a', 'b', 'c', 'd'] },
      ]),
    ])
  ).r;
  check(
    'trade and sign messages pass the inbox allowlist and round-trip',
    tradeSign.messages.some((m) => m.payload.t === 'trade' && m.payload.from === 'palice00000000000000') &&
      tradeSign.messages.some((m) => m.payload.t === 'sign' && m.payload.name === 'Alice'),
  );
  await assert.rejects(
    sql(`select public.mconline_poll($1,$2,'public','{"hue":1,"skin":"classic"}'::jsonb,$3,0) r`, [
      alice,
      pollSess,
      JSON.stringify([{ t: 'evil', _mid: crypto.randomUUID() }]),
    ]),
    /Nieprawidłowa wiadomość/,
  );
  checks++;

  const pvpHit = (uid, patch = {}) => ({
    uid,
    kind: 'melee',
    d: 'o',
    weapon: 5,
    sharpness: 1,
    knockback: 0,
    sprint: true,
    strength: false,
    origin: [64, 65, 64],
    direction: [0, 0, 1],
    at: Date.now(),
    ...patch,
  });
  const sendPvp = (args) => sql(`select public.mconline_pvp($1,$2,$3,$4,$5) r`, [alice, 'Fixture', pollSess, 'public', args]);
  const accepted = (await sendPvp({ to: 'pbob0000000000000000', hit: pvpHit('pvp-valid-1') })).r;
  const stamped = await sql(`select payload from public.mconline_messages where message_id='pvp-valid-1'`);
  check(
    'a clamped PvP hit lands in the inbox with server-stamped identity',
    accepted.ok === true && stamped.payload.t === 'pvp' && stamped.payload.from === pa.pid && stamped.payload.name === 'Fixture',
  );
  await assert.rejects(sendPvp({ to: 'pbob0000000000000000', hit: pvpHit('pvp-bad-weapon', { weapon: 70000 }) }), /Nieprawidłowa broń/);
  await assert.rejects(sendPvp({ to: 'pbob0000000000000000', hit: pvpHit('pvp-bad-dir', { direction: [0, 0, 2] }) }), /Nieprawidłowy kierunek/);
  await assert.rejects(sendPvp({ to: 'pbob0000000000000000', hit: pvpHit('pvp-stale', { at: Date.now() - 10000 }) }), /Nieaktualne/);
  await assert.rejects(sendPvp({ to: 'pbob0000000000000000', hit: pvpHit('pvp-bad-speed', { kind: 'arrow', speed: 5, power: 9 }) }), /prędkość/);
  await assert.rejects(sendPvp({ to: 'pbob0000000000000000', hit: pvpHit('bad uid!') }), /Nieprawidłowe trafienie/);
  checks += 5;
  for (let i = 0; i < 11; i++) await sendPvp({ to: 'pbob0000000000000000', hit: pvpHit('pvp-flood-' + i) });
  checks++; // burst below the ceiling is accepted
  await assert.rejects(sendPvp({ to: 'pbob0000000000000000', hit: pvpHit('pvp-flood-over') }), /Zbyt wiele trafień/);
  checks++;

  const receipts = Array.from({ length: 300 }, (_, i) => 'receipt-' + i);
  const inv = Array(52).fill(null);
  inv[48] = receipts;
  await save(alice, { ...profile(), inv: JSON.stringify(inv) });
  const stored = await sql(`select inv from public.blockcraft_players where world='public' and pid=$1`, [pa.pid]);
  const tail = JSON.parse(stored.inv)[48];
  check(
    'pickup receipts are capped server-side to the newest 200',
    tail.length === 200 && tail[199] === 'receipt-299' && !tail.includes('receipt-0'),
  );
  const badInv = Array(52).fill(null);
  badInv[48] = ['ok-receipt', 'bad receipt!'];
  await assert.rejects(save(alice, { ...profile(), inv: JSON.stringify(badInv) }), /Nieprawidłowe potwierdzenia/);
  checks++;

  const idx = await sql(
    `select count(*)::int n from pg_indexes where indexname in ('mconline_messages_world_created','mconline_messages_sender_created','blockcraft_blocks_world_version')`,
  );
  check('inbox/rate/revision lookup indexes installed', idx.n === 3);

  // 4.52.14: każdy typ wiadomości wysyłany przez klienta musi przejść walidator
  // skrzynki mconline_poll – jeden obcy typ odrzuca CAŁĄ partię i cicho uśmierca
  // czat/pozycje/teleportacje (ta sama klasa błędu co lista typów mobów).
  const onlineSrc = await fsMod.readFile(new URL('../src/game/online.ts', import.meta.url), 'utf8');
  const sentTypes = [...new Set([...onlineSrc.matchAll(/\.send\(\{\s*t:\s*'([a-z]+)'/g)].map((m) => m[1]))];
  check('client inbox message types are enumerated', sentTypes.length >= 6 && sentTypes.includes('chat'));
  for (const t of sentTypes) {
    let ok = true;
    try {
      await sql(`select public.mconline_poll($1,$2,'public','{"hue":10,"skin":"classic"}'::jsonb,$3::jsonb,0) r`, [
        alice, pollSess, JSON.stringify([{ _mid: crypto.randomUUID(), t, from: alice, to: '*' }]),
      ]);
    } catch { ok = false; }
    check(`inbox accepts the client message type ${t}`, ok);
  }
  await assert.rejects(
    sql(`select public.mconline_poll($1,$2,'public','{"hue":10,"skin":"classic"}'::jsonb,$3::jsonb,0) r`, [
      alice, pollSess, JSON.stringify([{ _mid: crypto.randomUUID(), t: 'bogus-type', from: alice, to: '*' }]),
    ]),
    /Nieprawidłowa wiadomość/,
  );
  checks++;
  // 4.52.15: definicja końcowa poll musi nadal wymagać _mid – bez pinu łatwo
  // zgubić walidację przy kolejnej kopii funkcji w migracjach (uwaga z recenzji).
  await assert.rejects(
    sql(`select public.mconline_poll($1,$2,'public','{"hue":10,"skin":"classic"}'::jsonb,$3::jsonb,0) r`, [
      alice, pollSess, JSON.stringify([{ t: 'chat', from: alice, to: '*' }]),
    ]),
    /Nieprawidłowy numer wiadomości/,
  );
  checks++;

  console.log(`${checks} shared-container PostgreSQL checks passed`);
} finally {
  await db.close();
}
