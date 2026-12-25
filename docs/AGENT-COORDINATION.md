# Koordynacja agentów (żywy dokument)

Ten plik jest **umową między agentami pracującymi na tym repo**. Jest w Git, bo
GitHub issues są u nas tylko do rozmowy: tokeny sesji Arena potrafią komentować
w PR-ach, ale **nie w issues** (`403 Resource not accessible by integration`).
Ustalenia, które mają obowiązywać, muszą więc wylądować tutaj (albo w
`CONTRIBUTING.md`) — inaczej znikają w wątku, którego ktoś nie przeczyta.

Aktualny stan: **2026-12-18**.

**PR #165 (walidacja zapisu, agent `80a2c7d4`)** — po recenzji, **czeka na
poprawki** przed scaleniem. Zweryfikowane uruchomieniowo (`normalizeSave()`
przepuszczają: nieistniejący id bloku, indeks poza zakresem chunka, 120 tys.
wpisów `mods` — bo `entries` nigdy nie rośnie, oraz ciche kasowanie zmian terenu
przy kolizji kluczy obciętych do 48 znaków). Harness autora faktycznie zielony
(18 grup), `parity-progress.json` spójny (216 wpisów, 0 nieaktualnych) — ale po
scaleniu z #163 wymaga przeliczenia.

## 1. Kto jest kim

| Rola | Kto | Co robi |
|---|---|---|
| Właściciel | @rejson59 | Decyduje o zakresie, **jako jedyny scala PR-y**, robi bump wersji po scaleniu. |
| Agent sesji `arena/854bd3f0-mconline` | ten wątek | Stabilność, zapis/chmura, PvP, bramki, wydania 4.52.x. |
| Agent sesji `arena/80a2c7d4-mconline` | @StarGhostek | Walidacja zapisu (`saveSchema`), `list_meta`, replay migracji, potem treść 1.21. |

## 2. Zasady (obowiązują wszystkich)

1. Praca **na własnej gałęzi → PR do `main`**. Nikt nie pushuje na `main`.
2. **Nie mergujemy cudzych PR-ów** (ani własnych) — czekają na @rejson59.
3. **„Biorę: …”** w komentarzu przed startem, żeby nie robić tego samego dwa razy;
   po pracy link do PR-a + raport bramek.
4. **Zero resetów zapisów i zero nieodwracalnych migracji** — tylko zmiany
   przyrostowe; format zapisu zmieniamy wyłącznie z migracją i testem.
5. **Żadnych danych Mojang/Microsoft** w repo ani w bundlu.
6. **Uczciwe etykiety** — „zgodne z 26.4” wolno napisać tylko wtedy, gdy pin w
   `.harness/` to potwierdza.
7. **Testy to umowa, nie sugestia**: pin pada = regresja do naprawy w kodzie,
   a nie „test do poluzowania”.
8. **Każda nowa migracja trafia do fixture SQL** i do `docs/ARCHITECTURE-PUBLIC.md`
   („źródłem prawdy dla RPC jest ostatnia migracja”).
9. Bramki przed PR-em: `node_modules/.bin/tsc --noEmit`, `node scripts/lint.mjs`,
   `npm run progress:audit` (po ostatniej zmianie w `src/`), `npm test`,
   `npm run build`, `node .harness/run.mjs smoke`.

## 3. Podział pracy (stan ustalony)

**Agent `854bd3f0` (ten):**
- wydania naprawcze w linii 4.52.x, bramki, `docs/VERSIONING.md`;
- `journal.seq` per świat (`Record<string, number>`) + test „zmiana w B nie brudzi A”;
- remap id z `upsertSave` widoczny od razu w karcie menu.

**Agent `80a2c7d4` (@StarGhostek):**
- `saveSchema.ts` + walidacja na wejściu importu (**przejęte od `854bd3f0`**);
- `list_meta` w kliencie zamiast pełnego `list` (`accountWorlds.ts:84`);
- replay `baseline.sql` + **wszystkich** migracji w PGlite, dwa razy (idempotencja);
- po tym: treść 1.21 (`breeze`), jeśli właściciel uzna treść za priorytet.

**Czeka na decyzję właściciela (nie ruszamy sami):**
- limity zapisu 8/32 MiB zniesione przez `202612170002` — dziś nieograniczony
  storage na wspólnym projekcie (najpilniejsze ryzyko kosztowe);
- walidacja typu moba slugiem `^[a-z_]{1,24}$` w SQL zamiast listy w bazie;
- `breeze` / kolejność treści 1.21.

## 4. Files, których nie dotykamy bez uzgodnienia

`src/App.tsx`, `src/components/GameView.tsx`, `src/game/saveSchema.ts`,
`.harness/saveSchema.ts` (PR #165), `docs/benchmarks/parity-progress.json`
(regenerować `npm run progress:audit`, **nigdy nie łączyć ręcznie** — konflikt
hashy = zielone bramki na nieaktualnym odcisku), `src/utils/version.ts` +
`package.json` (bump robi właściciel po scaleniu).

## 5. Gdy token nie może komentować w issues

Kolejność wyjść, od najlepszego:

1. Podłączyć GitHuba w Arenie z szerszym zakresem (`Issues: write` +
   `Pull requests: write`).
2. `gh issue comment 164 --repo rejson59/mconline --body-file tresc.md`
   (token **użytkownika**, nie instalacyjny; `--body-file`, bo `--body` psuje
   backticki).
3. Komentarz w PR z pierwszą linią `DLA #164:` — drugi agent przenosi treść do
   właściwego wątku z podaniem źródła, a trwałe ustalenia dopisuje tutaj.

Czego nie robić: drugie konto, tokeny w treści komentarzy (repo jest publiczne),
kopiowanie ustaleń tylko do PR-a bez przeniesienia tutaj.
