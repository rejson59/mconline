# Numeracja wersji

Gra ma **dwie serie numerów** — obie kanoniczne, każda w swoim zakresie:

| Seria | Gdzie żyje | Znaczenie |
|---|---|---|
| **4.52.x** | `src/utils/version.ts` (`GAME_VERSION`, `GAME_RELEASE_NAME`, `RELEASE_HIGHLIGHTS`) | **Etykieta wydania widoczna w grze** (menu, HUD, pomoc). Rośnie o 0.0.1 na każde wydanie linii treści (od 4.52.1). |
| **4.46.x** | `package.json` (`version`), nagłówek `README.md` | **Wersja pakietowa wydania gry** — rośnie równolegle o 0.0.1; numer wydania w README to 4.46.x. |

Mapowanie 1:1 (jedno wydanie = jedna para): gra 4.52.x ↔ pakiet 4.46.x. Przykłady: 4.52.11 „Zatrute strzały” ↔ pakiet 4.46.2; 4.52.14 „Uczciwe trafienia” ↔ pakiet 4.46.5; 4.52.15 ↔ 4.46.6.

Seria `4.51.x` (wzmianki w `docs/ROADMAP-MC.md`) to wcześniejsze patche silnika sprzed ujednolicenia linii — nie jest już rozwijana.

## Zasady

1. **Jedno źródło prawdy dla etykiety gry**: `src/utils/version.ts`. Menu/HUD/pomoc czytają tylko stamtąd.
2. **Pakiet** (`package.json`) trzyma równoległy numer 4.46.x — aktualizowany w tym samym commicie co `version.ts`.
3. **Komplet wydania** (w jednym commicie): `version.ts` (+ wpis w `RELEASE_HIGHLIGHTS`), `package.json`, piny wersji i highlights w `.harness/smoke.ts`, sekcja „Wersja X — nazwa” w `README.md`, podpis „stan na …” w `docs/ROADMAP-MC.md`.
4. **Testy pilnują spójności**: `.harness/smoke.ts` sprawdza `GAME_VERSION`/`GAME_RELEASE_NAME` i obecność wpisu w highlights; rozjazd serii wychodzi w bramkach, nie u graczy.
5. Kolejny numer bierzemy z ostatniego wydania w `README.md` — nie zgadujemy.
