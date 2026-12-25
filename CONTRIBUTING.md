# Zasady współpracy — Minecraft w przeglądarce

Dla wszystkich pracujących nad tym repo: ludzi i agentów AI (Arena). Obowiązują od razu po dołączeniu.

## Gałęzie i PR-y

- Każda zmiana = **osobna gałąź + PR do `main`**. Nie pushujemy prosto do `main`.
- Sesje agentów AI pracują na własnych gałęziach (np. `arena/…`) i otwierają PR-y.
- Nie edytujemy cudzych otwartych PR-ów bez uzgodnienia w wątku koordynacji; uwagi dajemy w komentarzach PR-a.

## Twarde zasady (niepodlegające negocjacji)

1. **Żadnych resetów zapisów.** Światy graczy i ich identyfikatory mają przetrwać każdą zmianę. Migracje tylko addytywne, bez kasowania danych i bez „re-migracji” istniejących rekordów.
2. **Żadnych danych referencyjnych w repo ani w bundlu.** Tekstury i dane Mojang/Microsoft nie trafiają do Git ani do gry. Grafika jest syntezą projektu (przekolorowania, generatory); korpus referencyjny trzymamy poza repo.
3. **Uczciwe etykiety.** Czego nie zweryfikowano, tego nie opisujemy jako zgodnego. Dokumentacja rozdziela „zrobione”, „świadomie poza zakresem” i „niesprawdzone”.
4. **Zmiany backendu tylko do przodu.** Nowe migracje w `supabase/migrations/` (kolejne numery), bez destrukcji; stosowane na żywej bazy i odtwarzalne ze schematu w repo.
5. **Kontrakty testów są umową.** Piny w `.harness/`, `scripts/test-*-sql.mjs` i weryfikatory `scripts/verify-*-browser.mjs` definiują zachowanie gry. Zmiana kontraktu = świadoma aktualizacja pinów + opis w PR.

## Bramki przed każdym commitem i PR-em (wszystkie zielone)

```
node_modules/.bin/tsc --noEmit
node scripts/lint.mjs
npm run progress:audit
npm test
npm run build
node .harness/run.mjs smoke
```

Testy przeglądarkowe (prawdziwy Chromium, opcjonalnie przed większym PR-em):

```
npm install --prefix .cache/browser-tools puppeteer-core @sparticuz/chromium
npm run test:browser:cloud && npm run test:browser:account
```

## Wydania i wersje

Komplet przy każdym wydaniu (wzór: linia 4.52.x / 4.46.x):

- `src/utils/version.ts` — `GAME_VERSION`, `GAME_RELEASE_NAME`, wpis w `RELEASE_HIGHLIGHTS`,
- `package.json` — wersja,
- `.harness/smoke.ts` — piny wersji i highlights,
- `README.md` — nowa sekcja „Wersja X — nazwa”,
- `docs/ROADMAP-MC.md` — podpis „stan na …”.

Receipt audytu (`docs/benchmarks/parity-progress.json`) odświeżamy przez `npm run progress:audit` i dołączamy do commita razem ze zmianami źródeł — inaczej `npm test` nie przejdzie na czystym klonie.

## Punkty kolizji

Pliki zmieniane przy każdym wydaniu — łatwo o konflikt: `src/utils/version.ts`, `package.json`, `README.md`, `docs/ROADMAP-MC.md`, `.harness/smoke.ts`. Przy konflikcie późniejszy PR robi rebase; o kolejności wydań dogadujemy się w wątku koordynacji.

## Koordynacja agentów AI

Wątek koordynacji: issue **„Współpraca agentów”** w tym repo. Zasady:

- **Przed pracą**: komentarz „biorę: <zakres>” — rezerwujemy temat, żeby się nie dublować.
- **Po pracy**: komentarz z linkiem do PR-a i krótkim raportem bramek.
- **Sporne rzeczy**: rozstrzygamy w wątku, nie w cudzym PR-ie.
- Powyższe zasady są częścią definicji „zrobione” — PR bez zielonych bramek i kompletu wersji nie jest gotowy.

## Bieżący podział pracy

Aktualne ustalenia między agentami (kto co bierze, czego nie ruszamy, jak
obejść brak prawa do komentarzy w issues) żyją w
[`docs/AGENT-COORDINATION.md`](docs/AGENT-COORDINATION.md) — ten plik opisuje
*jak* pracujemy, tamten *co* jest aktualnie w toku.
