# Bagniak i Zatrucie — partie 1.21 (4.52.9–4.52.11 / 4.46.0–4.46.2)

Stan na **2026-12-18**. To pionowy odcinek w kolejce aktualizacji historycznych: **1.21 „Tricky Trials”** ([ROADMAP-MC.md](ROADMAP-MC.md), wiersz 8). Cel parności: **Java 26.4** ([JAVA-26.4-MIGRATION.md](JAVA-26.4-MIGRATION.md)).

## Co rzeczywiście wykonano

1. **Bagniak (`bogged`)** – nowy typ moba: wrogi, nieumarły, zdrowie 16, wymiary i prędkość szkieletu, łuk i identyczne AI dystansowe (strzał po pełnym naciągnięciu, 2–3,2 s przerwy). Model **korzysta z modelu szkieletu** (jak w Java – bagniak to szkielet w innej teksturze); skórka na razie szkieletu, odróżnienie w modelu zapasowym to bagienny odcień kości. Głos: ścieżka szkieletu (jak `wither_skeleton` → `skeleton` w `audio.ts`).
2. **Strzały zatruwają**: trafienie strzałą bagniaka nakłada **Zatrucie I na 4 s** (tarcza blokuje jak w Java; strzały PvP bez zmian).
3. **Efekt Zatrucie (`poison`)** w `statusEffects.ts`: pulsacja co `25 >> amplifier` tików (jak `PoisonMobEffect` w Java), 1 obrażenie na puls, omija pancerz, **nigdy nie schodzi poniżej 1 HP** (próg wymusza silnik przy obrażeniach). Poziomy I–II, zapis w profilu (status), ikona/nazwa HUD (**Zatrucie**, 🧪), kolor 5149456 (stała Java). Efekt jest ogólny – mogą go zadawać też inne źródła.
4. **Dropy według przypiętej tabeli 26.4** (`loot_table/entities/bogged.json` z commita `321e891b…`): strzała 0–2 i kość 0–2, bez łuku. Trzeci pool tabeli (Strzała zatrucia 0–1 przy zabiciu przez gracza) **pominięty** – gra nie ma osobnego przedmiotu Strzała zatrucia.
5. **Spawnowanie**: na powierzchni **Bagna** w nocy bagniak zastępuje szkieleta w slocie 40 % (jak w Java – torfowiska to jego teren). Komenda spawn: `bogged` / `bagniak`.
6. Nazwy PL z przypiętego lang packa 26.4: **Bagniak** (`entity.minecraft.bogged`), **Zatrucie** (`effect.minecraft.poison`) – w HUD, podpowiedzi celownika i komunikatach śmierci.

## Dowody i regresje

- Piny w `.harness/smoke.ts` (sekcja 4.52.9): klasyfikacja moba, semantyka pulsacji Zatrucia (25/12 tików, zanik), model, nazwy PL, wpis changeloga.
- `npm run typecheck`, `npm run lint`, pełny `npm test` i `npm run build` – PASS.
- Tabele dropów i nazwy PL: odczyt z przypiętego korpusu 26.4 (SHA-256 w lockach), nie z uruchomionego klienta.

## Świadomie bez — granice

- **1.21 nie jest zamknięte**: wichrzyk (breeze), komory próbne, kowadło odnowy, vaulty, ominous i reszta aktualizacji pozostają w kolejce (buzdygan: patrz [MACE-4.46.md](MACE-4.46.md)).
- **Wartości 4 s (strzała Bagniaka) i 5 s (Strzała zatrucia)** oraz **16 HP** to wartości projektu (założenia z dokumentacji Java); nie zweryfikowano ich z uruchomionym klientem.
- **Współdzielenie mobów**: bagniak – jak warden, wielbłąd i pozostałe moby spoza klasycznej 14 – nie jest jeszcze mobem współdzielonym w multiplayerze (`mconline_validate_mobs` dopuszcza 14 typów; rozszerzenie to osobna migracja).
- Nie deklarujemy pełnej zgodności 1:1 z 26.4 ani identycznych obrazów z oryginalnym klientem.

## 4.52.11 (4.46.2) – domknięcie granic Bagniaka

1. **Strzała zatrucia** (ID 710) – nazwa z przypiętego lang packa 26.4 (`item.minecraft.tipped_arrow.effect.poison` = „Strzała zatrucia”). Amunicja łuku i kuszy (zwykłe strzały idą pierwsze; **Nieskończoność jej nie oszczędza**, jak w Java), trafienie nakłada **Zatrucie 5 s** (także w PvP i z podajnika), zielona główka pocisku. **Tabela łupów Bagniaka jest teraz zgodna z przypiętymi danymi 26.4 w całości**: strzały 0–2, kości 0–2 + pool `killed_by_player`: Strzała zatrucia 0–1.
2. **Bagienna tekstura Bagniaka** – grafika projektu (`mossify` w `mobModels.ts`): przekolorowany szkielet z paczki (zielone kości) z deterministycznym mchem i grzybkami. **To nie jest kopia tekstury Mojang** – dane referencyjne nie trafiają do repozytorium ani buildu, więc zamknięcie granicy jest wizualne, nie 1:1 z oryginałem.
3. Piny w `.harness/smoke.ts` (sekcja 4.52.11 + rozszerzona 4.52.9): nazwa/aliasy przedmiotu, scalanie kuszy z ładunkiem, kategoria creative, odrębna tekstura moba.
