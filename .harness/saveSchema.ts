/**
 * Zapis świata: walidacja i naprawa danych z zewnątrz (import pliku, stara
 * wersja, ręcznie edytowany JSON). Wcześniej `importSaves` przyjmował rekord
 * z samym `{id, seed}`, a silnik czytał `pos`/`inv` bez sprawdzania — wejście
 * do takiego świata kończyło się wyjątkiem pokazywanym jako brak WebGL.
 */
import assert from "node:assert/strict";
import {
  cleanMods,
  cleanStack,
  cleanStackList,
  describeRepairs,
  normalizeSave,
} from "../src/game/saveSchema";
import { importSaves, loadSaves, upsertSave } from "../src/game/saves";

let passed = 0,
  failed = 0;
async function test(name: string, run: () => void | Promise<void>) {
  try {
    await run();
    passed++;
    console.log("PASS", name);
  } catch (error) {
    failed++;
    console.error("FAIL", name, error);
  }
}

/** Minimalny magazyn localStorage — ten sam kontrakt, co w przeglądarce. */
function memoryStorage() {
  const map = new Map<string, string>();
  const store = {
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => void map.set(key, String(value)),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() { return map.size; },
  };
  globalThis.localStorage = store as unknown as Storage;
  return store;
}

await test("kompletny zapis przechodzi bez napraw", () => {
  const result = normalizeSave({
    seed: 1234,
    mode: "creative",
    mods: { "0,0": [3, 17, 5, 4] },
    pos: [1.5, 70, -2.5],
    yaw: 1.2,
    pitch: -0.3,
    inv: [{ id: 5, count: 64 }],
    time: 0.4,
    health: 18,
    day: 7,
    name: "Baza",
    id: "wtest",
    worldType: "flat",
    xp: 42,
  });
  assert.ok(result);
  assert.deepEqual(result.repairs, []);
  assert.equal(result.save.seed, 1234);
  assert.equal(result.save.mode, "creative");
  assert.equal(result.save.pos[0], 1.5);
  assert.equal(result.save.posUnknown, undefined);
  assert.equal(result.save.inv[0]?.count, 64);
  assert.equal(result.save.name, "Baza");
  assert.equal(result.save.day, 7);
});

await test("zapis z samym {id, seed} dostaje domyślne pola i nie wybucha", () => {
  const result = normalizeSave({ id: "x", seed: 1, name: "X" });
  assert.ok(result, "minimalny rekord musi dać się wczytać");
  const { save, repairs } = result;
  assert.equal(save.seed, 1);
  assert.equal(save.mode, "survival");
  assert.equal(save.inv.length, 36);
  assert.ok(save.inv.every((slot) => slot === null));
  assert.deepEqual(save.mods, {});
  assert.equal(save.health, 20);
  assert.equal(save.day, 1);
  assert.equal(save.posUnknown, true, "brak pozycji = bezpieczny spawn, nie współrzędne z sufitu");
  assert.ok(repairs.includes("pos"));
  // Brak ekwipunku to pusty ekwipunek, nie „naprawa” — baner nie może krzyczeć
  // o czymś, czego w pliku nigdy nie było.
  assert.ok(!repairs.includes("inv"));
});

await test("brak poprawnego ziarna = null (nic nie zgadujemy)", () => {
  assert.equal(normalizeSave(null), null);
  assert.equal(normalizeSave("nope"), null);
  assert.equal(normalizeSave([1, 2, 3]), null);
  assert.equal(normalizeSave({ seed: "abc" }), null);
  assert.equal(normalizeSave({ seed: Number.NaN }), null);
  assert.equal(normalizeSave({ seed: Infinity }), null);
  assert.equal(normalizeSave({}), null);
});

await test("liczby tekstowe i niecałkowite są naprawiane, nie odrzucane", () => {
  const result = normalizeSave({
    seed: "77",
    pos: ["1.5", 70, "-2"],
    yaw: "0.25",
    pitch: null,
    day: 3.9,
    health: 0,
  });
  assert.ok(result);
  assert.equal(result.save.seed, 77);
  assert.deepEqual(result.save.pos, [1.5, 70, -2]);
  assert.equal(result.save.yaw, 0.25);
  assert.equal(result.save.pitch, 0);
  assert.equal(result.save.day, 3);
  assert.equal(result.save.health, 20);
  assert.ok(result.repairs.includes("health"));
  assert.ok(result.repairs.includes("rot"));
});

await test("NaN/Infinity w pozycji nie trafiają do silnika", () => {
  const result = normalizeSave({ seed: 5, pos: [Number.NaN, 70, 0] });
  assert.ok(result);
  assert.equal(result.save.posUnknown, true);
  assert.ok(result.save.pos.every(Number.isFinite));
});

await test("niepoprawne stosy są odrzucane, poprawne zachowane", () => {
  const result = normalizeSave({
    seed: 9,
    inv: [
      { id: 5, count: 10 },
      { id: "5", count: "3" },
      { id: 5, count: 0 },
      { id: -1, count: 4 },
      { count: 4 },
      { id: 7, count: 1.9 },
      "junk",
      null,
    ],
  });
  assert.ok(result);
  const slots = result.save.inv;
  assert.equal(slots[0]?.count, 10);
  assert.equal(slots[1]?.id, 5);
  assert.equal(slots[1]?.count, 3);
  assert.equal(slots[2], null);
  assert.equal(slots[3], null);
  assert.equal(slots[4], null);
  assert.equal(slots[5]?.count, 1);
  assert.equal(slots[6], null);
  assert.equal(slots[7], null);
  assert.ok(result.repairs.includes("inv"));
});

await test("ekwipunek dłuższy niż sloty jest przycinany do 36", () => {
  const inv = Array.from({ length: 60 }, (_, i) => ({ id: 1 + (i % 5), count: 1 }));
  const result = normalizeSave({ seed: 3, inv });
  assert.ok(result);
  assert.equal(result.save.inv.length, 36);
  assert.ok(result.repairs.includes("inv"));
});

await test("metadane stosu: dur, ench, nazwa, shulker i śmieci", () => {
  const stack = cleanStack({
    id: 300,
    count: 1,
    dur: 12.7,
    ench: { sharpness: 3, broken: "x", huge: 9999, zero: 0 },
    name: "  Mój\tmiecz  ",
    charged: true,
    trim: { t: 1, m: 2 },
    shulker: [{ id: 5, count: 2 }, { id: 0, count: 1 }],
    bundle: "not-an-array",
  });
  assert.ok(stack);
  assert.equal(stack.dur, 12);
  assert.deepEqual(stack.ench, { sharpness: 3 });
  assert.equal(stack.name, "Mój miecz");
  assert.equal(stack.charged, true);
  assert.deepEqual(stack.trim, { t: 1, m: 2 });
  assert.equal(stack.shulker?.length, 2);
  assert.equal(stack.shulker?.[0]?.count, 2);
  assert.equal(stack.shulker?.[1], null);
  assert.equal(stack.bundle, undefined);
});

await test("stos bez id/count nie powstaje", () => {
  assert.equal(cleanStack(null), null);
  assert.equal(cleanStack({}), null);
  assert.equal(cleanStack({ id: 1 }), null);
  assert.equal(cleanStack({ count: 1 }), null);
  assert.equal(cleanStack({ id: 1.5, count: 2 }), null);
});

await test("lista slotów ma zawsze żądany rozmiar", () => {
  const list = cleanStackList([{ id: 1, count: 1 }], 4);
  assert.equal(list.list.length, 4);
  assert.equal(list.repaired, false);
  assert.equal(cleanStackList(undefined, 3).list.length, 3);
  assert.equal(cleanStackList({}, 3).repaired, true);
});

await test("mods: tylko pary liczb, reszta odrzucona", () => {
  const { mods, repaired } = cleanMods({
    "0,0": [0, 17, 1, 18],
    "1,0": [0, 17, 1],
    "2,0": "junk",
    "3,0": [0, Number.NaN],
  });
  assert.deepEqual(mods, { "0,0": [0, 17, 1, 18] });
  assert.equal(repaired, true);
  assert.deepEqual(cleanMods(undefined).mods, {});
});

await test("kontenery: wpisy bez x/y/z odpadają, zawartość jest czyszczona", () => {
  const result = normalizeSave({
    seed: 11,
    chests: [
      { x: 1, y: 64, z: 1, slots: [{ id: 5, count: 3 }, { id: "zły" }] },
      { x: "brak", y: 64, z: 1, slots: [] },
    ],
    furnaces: [{ x: 2, y: 64, z: 2, input: { id: 15, count: 2 }, fuel: { id: 0 } }],
    anvils: [{ y: 64 }],
  });
  assert.ok(result);
  assert.equal(result.save.chests?.length, 1);
  assert.equal(result.save.chests?.[0]?.x, 1);
  assert.equal(result.save.chests?.[0]?.slots?.[0]?.count, 3);
  assert.equal(result.save.chests?.[0]?.slots?.[1], null);
  assert.equal(result.save.furnaces?.length, 1);
  assert.equal(result.save.furnaces?.[0]?.input?.id, 15);
  assert.equal(result.save.furnaces?.[0]?.fuel, null);
  assert.equal(result.save.anvils, undefined);
  assert.ok(result.repairs.includes("containers"));
});

await test("nieznane pola i typy nie przeciekają do zapisu", () => {
  const result = normalizeSave({
    seed: 12,
    mode: "hardcore",
    worldType: "amplified",
    weather: "snow",
    isInNether: "tak",
    unlocked: ["a", 2, null],
    xp: "dużo",
    id: 42,
    name: 5,
    updated: "wczoraj",
    __proto__: { hacked: true },
    constructor: "x",
  });
  assert.ok(result);
  assert.equal(result.save.mode, "survival");
  assert.equal(result.save.worldType, undefined);
  assert.equal(result.save.weather, undefined);
  assert.equal(result.save.isInNether, undefined);
  assert.deepEqual(result.save.unlocked, ["a"]);
  assert.equal(result.save.xp, undefined);
  assert.equal(result.save.id, undefined);
  assert.equal(result.save.name, undefined);
  assert.equal(result.save.updated, undefined);
  assert.ok(result.repairs.includes("mode"));
  assert.ok(result.repairs.includes("unlocked"));
  assert.ok(result.repairs.includes("xp"));
});

await test("import pliku z samym seedem da się potem wczytać", () => {
  const storage = memoryStorage();
  storage.clear();
  // Dokładnie to, co robi „Importuj” w menu — i co wcześniej kończyło się
  // błędem WebGL po kliknięciu „Graj”.
  const imported = importSaves(JSON.stringify([{ id: "x", seed: 1, name: "X" }]));
  assert.equal(imported, 1);
  const stored = loadSaves()[0];
  assert.ok(stored);
  const normalized = normalizeSave(stored);
  assert.ok(normalized, "zaimportowany świat musi dać się wczytać");
  assert.equal(normalized.save.seed, 1);
  assert.equal(normalized.save.inv.length, 36);
});

await test("zapis z biblioteki (upsertSave) też przechodzi walidację", () => {
  const storage = memoryStorage();
  storage.clear();
  upsertSave({ id: "w1", seed: 4, name: "Świat", mode: "survival", day: 2 });
  const stored = loadSaves()[0];
  const normalized = normalizeSave(stored);
  assert.ok(normalized);
  assert.equal(normalized.save.seed, 4);
});

await test("normalizacja nie mutuje wejścia", () => {
  const raw = { seed: 1, inv: [{ id: 5, count: 2 }], pos: [0, 0, 0] };
  const snapshot = JSON.stringify(raw);
  const result = normalizeSave(raw);
  assert.ok(result);
  result.save.inv[0]!.count = 99;
  assert.equal(JSON.stringify(raw), snapshot);
});

await test("opis napraw jest czytelny dla gracza", () => {
  const text = describeRepairs(["pos", "inv"]);
  assert.equal(text, "pozycja, ekwipunek");
  assert.equal(describeRepairs([]), "");
});

await test("uszkodzony JSON nie wywraca importu ani walidacji", () => {
  const storage = memoryStorage();
  storage.clear();
  assert.equal(importSaves("{{{nie json"), 0);
  assert.equal(importSaves(JSON.stringify({ saves: [{ id: "a" }] })), 0);
  assert.equal(normalizeSave({ seed: 1, inv: { nie: "lista" } })?.save.inv.length, 36);
});

console.log(`Save schema: ${passed} groups passed, ${failed} failed`);
if (failed) process.exitCode = 1;
