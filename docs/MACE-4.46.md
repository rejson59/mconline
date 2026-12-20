# Buzdygan (mace) — druga partia 1.21 (4.52.10 / 4.46.1)

Stan na **2026-12-18**. Odcinek w kolejce aktualizacji historycznych: **1.21 „Tricky Trials”** ([ROADMAP-MC.md](ROADMAP-MC.md), wiersz 8). Cel parności: **Java 26.4** ([JAVA-26.4-MIGRATION.md](JAVA-26.4-MIGRATION.md)).

## Co rzeczywiście wykonano

1. **Buzdygan (`mace`, ID 709)** – nowy przedmiot: tryb kreatywny i `/give mace|buzdygan`, kategoria **Walka**, ikona pikselowa (głowa + trzon).
2. **Statystyki zweryfikowane z korpusu 26.4** (misode/mcmeta `item_components/data.json` @ `88c34457…`, przypięty lockiem):
   - obrażenia **6** (komponent `attack_damage +5.0` + baza 1),
   - tempo **0,6 ataku/s** (`attack_speed −3.4` → cooldown 1,67 s; w modelu silnika przeskalowane do 1,1 s – jak miecz 0,42 s vs wanilia 0,625 s),
   - wytrzymałość **500**, stack 1, `rarity: epic`, repairable `breeze_rod` (poza grą).
3. **Smash attack**: przy trafieniu buzdyganem premia obrażeń = liczba bloków upadku powyżej 1,5 bloku, a trafienie zeruje nabiegły upadek (po nim nie ma obrażeń od lądowania – jak w Java).
4. **Reguły czarów z tagów 26.4** (`item-tags.json`): buzdygan jest w `enchantable/weapon` (Kara, Klątwa), `enchantable/fire_aspect` (Ogień) i `enchantable/durability` (Twardość); **nie** jest w `enchantable/sharp_weapon` (bez Ostrości) ani w `melee_weapon`/`swords` (bez Odpychania i Grabieży). Odwzorowane w `enchant.ts`.
5. **Receptura 26.4** (`recipe/mace.json`, przypięta): `heavy_core` + `breeze_rod` – oba składniki są spoza gry, więc **buzdygan nie ma craftingu** (creative-only).

## Dowody i regresje

- Piny w `.harness/smoke.ts` (sekcja 4.52.10): nazwa/wytrzymałość/stack, obrażenia 6 (8 z sprintem), cooldown 1,1 s, pełna macierz czarów (5× tak / 3× nie), obecność w kategorii Walka, wpis changeloga.
- `npm run typecheck`, `npm run lint`, pełny `npm test` i `npm run build` – PASS.
- Statystyki i tagi: odczyt z przypiętego korpusu 26.4 (SHA w lockach), nie z uruchomionego klienta.

## Świadomie bez — granice

- **Receptura**: `heavy_core` i `breeze_rod` wymagają wichrzyka i komór próbnych (poza zakresem) – przedmiot tylko z ekwipunku kreatywnego.
- **Czary 1.21 dla buzdygana** (Gęstość, Przełom, Poryw wiatru) nie istnieją w grze; ich docelowy tag `enchantable/mace` jest w korpusie, ale to osobny wycinek.
- **Wzór premii Smash** (próg 1,5 bloku, premia = bloki upadku) to **założenie projektu** – dokładny wzór Java jest poza korpusem danych (kod, nie dane); nie zweryfikowano go z uruchomionym klientem.
- **Dźwięki Smash** (`mace_smash_ground/air`) nie są przeniesione; brak też animacji `attack_animation` i koloru nazwy `epic`.
- **Smash w multiplayerze**: wiadomości sieciowe nie niosą dystansu upadku, więc premia działa tylko przy lokalnym trafieniu (buzdygan zadaje tam zwykłe 6).
- Nie deklarujemy pełnej zgodności 1:1 z 26.4 ani identycznych obrazów z oryginalnym klientem.
