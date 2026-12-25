/** Multi-slot worlds. Does not import the engine, so Game.save() can call it safely. */

export const SAVES_KEY = 'blockcraft-saves-v2';
export const LEGACY_KEY = 'blockcraft-save-v1';

export interface StoredWorld {
  id: string;
  name?: string;
  seed: number;
  mode?: string;
  day?: number;
  updated?: number;
  /** Menu-only metadata is preserved when the engine overwrites the save. */
  favorite?: boolean;
  [key: string]: unknown;
}

export const MAX_SAVES = 8;
export const MAX_WORLD_NAME = 40;

/** Keeps player-provided names readable and safe for the compact world cards. */
export function cleanWorldName(name: string, fallback = 'Świat'): string {
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return clean.slice(0, MAX_WORLD_NAME) || fallback;
}

// Account libraries never overwrite the pre-4.28 device library. Cloud world IDs
// bind late engine/pagehide saves to their ORIGINAL account even after a switch.
let namespace: string | null = null;
const saveTargets = new Map<string, string | null>();
export function registerSaveTarget(id: string) { saveTargets.set(id, namespace); }
export const SAVES_CHANGED = 'mconline-saves-changed';
export const SAVES_FAILED = 'mconline-saves-failed';
export function saveNamespace() { return namespace; }
export function setSaveNamespace(owner: string | null) { namespace = owner; }
export function saveKey(owner = namespace) { return owner ? `mconline-worlds-20261105:${owner}` : SAVES_KEY; }
export function newSaveId() { return namespace ? `a${namespace}_${crypto.randomUUID()}` : `w${Date.now().toString(36)}`; }
/** 4.52.12: identyfikator zgodny ze schematem `mconline_worlds_op` w SQL
 *  („^a<uuid konta>_<uuid świata>”). Wzorzec celowo lustrzany regexowi serwera,
 *  bo każde inne id serwer odrzuca („Nieprawidłowy identyfikator świata.”). */
export function isCloudSaveId(owner: string, id: string): boolean {
  const escaped = owner.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
  return new RegExp(`^a${escaped}_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`).test(id);
}
export function newSaveIdFor(owner: string) { return `a${owner}_${crypto.randomUUID()}`; }
export function readScopedSaves(owner: string | null): StoredWorld[] { return readList(owner); }
export function replaceScopedSaves(owner: string, list: StoredWorld[]) { localStorage.setItem(saveKey(owner), JSON.stringify(list)); }
export interface SaveJournal { revisions: Record<string, number>; dirty: string[]; conflicts: string[]; /** 4.52.12: licznik zapisów biblioteki – wykrywa zmianę świata w trakcie trwającego uploadu bez kosztownego porównywania całych danych. */ seq?: number }
export function readSaveJournal(owner: string): SaveJournal {
  try {
    const r = JSON.parse(localStorage.getItem(`${saveKey(owner)}:sync`) || 'null');
    if (r && r.revisions && Array.isArray(r.dirty) && Array.isArray(r.conflicts)) return r;
  } catch { /* first use or damaged metadata: do not upload unknown revisions */ }
  return { revisions: {}, dirty: readList(owner).map(w => w.id), conflicts: [] };
}
export function writeSaveJournal(owner: string, journal: SaveJournal) { localStorage.setItem(`${saveKey(owner)}:sync`, JSON.stringify(journal)); }
function ownerFor(id: string) { return saveTargets.has(id) ? saveTargets.get(id)! : /^a([a-f0-9-]{36})_/.exec(id)?.[1] ?? namespace; }
function readList(owner = namespace): StoredWorld[] {
  try {
    const raw = localStorage.getItem(saveKey(owner));
    if (!raw) return [];
    const list = JSON.parse(raw) as StoredWorld[];
    return Array.isArray(list) ? list.filter((s) => s && typeof s.seed === 'number') : [];
  } catch {
    return [];
  }
}

function writeList(list: StoredWorld[], owner = namespace, changedIds?: Iterable<string>) {
  try {
  if (owner) {
    // Journal intent BEFORE the payload, including tombstones. A crash, logout
    // or failed last HTTP request cannot turn a dirty recovery copy into clean data.
    const journal = readSaveJournal(owner);
    let changed: Set<string>;
    if (changedIds) {
      // 4.52.12: każdy mutator zna dokładnie zmienione id – poprzednia metoda
      // porównywała JSON wszystkich światów przy każdym zapisie i przy kilku
      // dużych światach potrafiła zablokować główny wątek (lagi przy autozapisie).
      changed = new Set(changedIds);
    } else {
      changed = new Set<string>();
      const before = readList(owner);
      for (const id of new Set([...before.map(w => w.id), ...list.map(w => w.id)])) {
        if (JSON.stringify(before.find(w => w.id === id)) !== JSON.stringify(list.find(w => w.id === id))) changed.add(id);
      }
    }
    if (changed.size) journal.dirty = [...new Set([...journal.dirty, ...changed])];
    journal.seq = (journal.seq ?? 0) + 1;
    writeSaveJournal(owner, journal);
  }
  localStorage.setItem(saveKey(owner), JSON.stringify(list));
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SAVES_CHANGED, { detail: { owner } }));
  } catch (error) {
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SAVES_FAILED, { detail: { owner } }));
    throw error;
  }
}

/** Loads every world and folds the old single-slot save in once. */
export function loadSaves(): StoredWorld[] {
  const list = readList();
  try {
    const legacy = namespace ? null : localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const old = JSON.parse(legacy) as StoredWorld;
      if (old && typeof old.seed === 'number' && !list.some((s) => s.id === 'legacy')) {
        list.push({
          ...old,
          id: 'legacy',
          name: old.name || 'Zapis z poprzedniej wersji',
          updated: old.updated || Date.now(),
        });
        writeList(list, undefined, ['legacy']);
      }
      localStorage.removeItem(LEGACY_KEY);
    }
  } catch {
    /* ignore a broken legacy blob */
  }
  return list.sort((a, b) => (b.updated || 0) - (a.updated || 0));
}

export function upsertSave(data: StoredWorld): string {
  const owner = ownerFor(data.id);
  let id = data.id;
  if (owner && !isCloudSaveId(owner, id)) {
    // 4.52.12: świat z identyfikatorem spoza schematu konta (np. gościnny `w…`
    // sprzed logowania) dostaje poprawny identyfikator – inaczej serwer odrzuca
    // zapis w kółko komunikatem „Nieprawidłowy identyfikator świata.”.
    id = newSaveIdFor(owner);
    saveTargets.delete(data.id);
    // Stary identyfikator nigdy nie zaistniał w chmurze (serwer go odrzucał),
    // więc nie wolno go kasować ani ponawiać – tylko zdjąć z kolejki.
    const stale = readSaveJournal(owner);
    stale.dirty = stale.dirty.filter((key) => key !== data.id);
    delete stale.revisions[data.id];
    writeSaveJournal(owner, stale);
  }
  const current = readList(owner);
  const previous = current.find((s) => s.id === id || s.id === data.id);
  const list = current.filter((s) => s.id !== id && s.id !== data.id);
  // `favorite` belongs to the save manager, not the engine's SaveData. Without
  // carrying it over every autosave would silently unpin the world.
  const favorite = data.favorite ?? previous?.favorite;
  list.unshift({ ...data, id, ...(favorite ? { favorite: true } : {}), name: cleanWorldName(data.name ?? previous?.name ?? 'Świat'), updated: Date.now() });
  writeList(owner ? list : list.slice(0, MAX_SAVES), owner, [id]);
  return id;
}

/** 4.52.12: przepisuje w bibliotece konta identyfikatory spoza schematu
 *  (gościnne `w…`, zapisy sprzed poprawki) na poprawne i zaznacza je do
 *  synchronizacji. Stary identyfikator nie istnieje w chmurze. */
export function normalizeScopedSaves(owner: string): void {
  const list = readList(owner);
  if (!list.some((w) => !isCloudSaveId(owner, w.id))) return;
  const journal = readSaveJournal(owner);
  const remappedIds: string[] = [];
  const next = list.map((w) => {
    if (isCloudSaveId(owner, w.id)) return w;
    const id = newSaveIdFor(owner);
    remappedIds.push(id);
    journal.dirty = [...new Set([...journal.dirty.filter((key) => key !== w.id), id])];
    delete journal.revisions[w.id];
    return { ...w, id };
  });
  writeSaveJournal(owner, journal);
  writeList(next, owner, remappedIds);
}

export function deleteSave(id: string): boolean {
  // 4.52.15: właściciel przez ownerFor(id) – wcześniej delete/rename/favorite/
  // duplicate po cichu trafiały w bieżącą bibliotekę i nie robiły nic, gdy świat
  // należał do innego właściciela (uwaga z recenzji agent→agent). Zwracają
  // teraz uczciwy wynik, żeby UI mógł pokazać porażkę.
  const owner = ownerFor(id);
  const list = readList(owner);
  if (!list.some((s) => s.id === id)) return false;
  writeList(list.filter((s) => s.id !== id), owner, [id]);
  return true;
}

/** Renames a save without loading the (potentially large) world into the game. */
export function renameSave(id: string, name: string): boolean {
  const owner = ownerFor(id);
  const list = readList(owner);
  const world = list.find((s) => s.id === id);
  if (!world) return false;
  world.name = cleanWorldName(name, world.name || 'Świat');
  writeList(list, owner, [id]);
  return true;
}

/** Pins/unpins a world in the menu. The timestamp intentionally stays intact. */
export function toggleFavoriteSave(id: string): boolean | null {
  const owner = ownerFor(id);
  const list = readList(owner);
  const world = list.find((s) => s.id === id);
  if (!world) return null;
  world.favorite = !world.favorite;
  writeList(list, owner, [id]);
  return world.favorite;
}

/**
 * Creates an independent copy of a world. Returns its id, or null when the
 * world does not exist / all slots are occupied.
 */
export function duplicateSave(id: string): string | null {
  const owner = ownerFor(id);
  const list = readList(owner);
  const source = list.find((s) => s.id === id);
  if (!source || list.length >= MAX_SAVES) return null;
  const now = Date.now();
  // 4.52.12: kolizja id nie może zdegradować kopii do gościnnego `w…-copy`
  // w bibliotece konta – nowe id zawsze trzyma się schematu właściciela.
  let copyId = owner ? newSaveIdFor(owner) : `w${now.toString(36)}-copy`;
  let suffix = 2;
  while (list.some((s) => s.id === copyId)) copyId = owner ? newSaveIdFor(owner) : `w${now.toString(36)}-copy${suffix++}`;
  const copy: StoredWorld = {
    ...source,
    id: copyId,
    name: cleanWorldName(`${source.name || 'Świat'} — kopia`),
    updated: now,
    favorite: false,
  };
  writeList([copy, ...list], owner, [copyId]);
  return copyId;
}

/** Every world as one JSON blob – lets players back up or move their saves. */
export function exportSaves(): string {
  return JSON.stringify({ blockcraft: 1, exportedAt: new Date().toISOString(), saves: readList() }, null, 1);
}

/** One world in the same format accepted by importSaves(). */
export function exportSave(id: string): string | null {
  const world = readList().find((s) => s.id === id);
  return world ? JSON.stringify({ blockcraft: 1, exportedAt: new Date().toISOString(), saves: [world] }, null, 1) : null;
}

/**
 * Merges worlds from a previously exported file. Unknown or broken entries are
 * skipped; ids are kept so re-importing updates instead of duplicating.
 * Returns how many worlds were imported.
 */
export function importSaves(json: string): number {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return 0;
  }
  const raw: unknown = (parsed as { saves?: unknown })?.saves ?? (Array.isArray(parsed) ? parsed : []);
  if (!Array.isArray(raw)) return 0;
  const valid = raw.filter(
    (s): s is StoredWorld => !!s && typeof (s as StoredWorld).seed === 'number' && typeof (s as StoredWorld).id === 'string'
  );
  if (!valid.length) return 0;
  const list = readList();
  let imported = 0;
  const changedIds: string[] = [];
  for (const raw of valid) {
    // Importing an old/local/other-account backup is an explicit COPY into this
    // account, never an ownership transfer or a write into the source account.
    const s = namespace && !raw.id.startsWith(`a${namespace}_`) ? { ...raw, id: newSaveId() } : raw;
    const i = list.findIndex((w) => w.id === s.id);
    // 2.3: import nie może wstrzyknąć dziwnej nazwy – czyscimy ją tak samo,
    // jak nazwę wpisaną ręcznie (sterowniki, długość, spacje).
    const entry = { ...s, name: cleanWorldName(s.name ?? 'Świat'), updated: s.updated || Date.now() };
    if (i >= 0) { list[i] = entry; imported++; }
    else if (!namespace || list.length < MAX_SAVES) { list.push(entry); imported++; }
    else continue;
    changedIds.push(entry.id);
  }
  // Keep the newest saves when an import would exceed the browser slot limit.
  list.sort((a, b) => (b.updated || 0) - (a.updated || 0));
  writeList(namespace ? list : list.slice(0, MAX_SAVES), undefined, changedIds);
  // Report all valid records seen in the file; storage still enforces MAX_SAVES.
  return namespace ? imported : valid.length;
}
