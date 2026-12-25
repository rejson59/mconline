/** Single release label shared by the menu, HUD, and in-game help. */
export const GAME_VERSION = '4.52.15';
export const GAME_RELEASE_NAME = 'Rzetelna recenzja';
/** Wersja Minecrafta, do której gra dopasowuje tekstury, modele i zachowanie. */
export const MINECRAFT_TARGET = 'Minecraft: Java Edition 1.20.4';

/**
 * 2.32: skrzynia jak z Minecrafta, gra na „ziemniaku” i klawiatura na tablecie.
 * Skrzynia ma teraz prawdziwy model `ChestModel` z paczki 26.2: korpus
 * 14 × 10 × 14 px, wieko 5 px na zawiasie y = 9, zamek wystający 1 px przed
 * front i teksturę `entity/chest/normal.png` wprost z atlasu – pojedyncza
 * oraz podwójna, z lewą i prawą połówką (`normal_left/right.png`) i klapą,
 * która podnosi się, gdy gracz podejdzie. Skrzynia staje przodem do gracza
 * (cztery kierunki, jak `HorizontalDirectionalBlock#FACING`). Wydajność:
 * automat jakości ma czwarty stopień („minimalny”), tnie zasięg rysowania,
 * limit rozdzielczości i cząsteczki, presety dostały „Ziemniaka” (3 chunki),
 * a mesher liczy specjalne bryły raz na typ bloku i czyta UV z gotowej
 * tabeli – mniej pracy na chunk i mniej śmieci dla GC. Sterowanie: tablet
 * z klawiaturą lub myszką Bluetooth przełącza się na tryb komputerowy
 * w locie (mysz działa nawet bez Pointer Lock), a po 15 s ciszy i trzech
 * dotknięciach ekranu wraca do drążka.
 * 2.31: owca z runem na właściwej stronie, dźwięki 1:1 i spokojna ścieżka.
 * Wełna owcy była doklejona pod korzeń modelu, który sam obraca się o 180°,
 * i miała własny obrót – razem 360°, więc runo stało tyłem i czarna bryła
 * zasłaniała pysk. Teraz wełna dziedziczy tylko obrót korzenia. Warstwa
 * dźwięku dostała prawdziwą przestrzeń: każdy dźwięk liczy odległość od
 * uszu gracza, cichnie liniowo do zera (16–24 bloki jak waniliowe
 * `attenuation_distance`), przesuwa się w panoramie zależnie od obrotu
 * kamery i ciemnieje filtrem dolnoprzepustowym. Każdy z 14 mobów ma własny
 * głos (barwa, formanty, wibrato, szum oddechu, ziarna) w trzech wariantach
 * – bezczynność, trafienie, śmierć – plus własny rodzaj stąpania, a moby
 * wreszcie stawiają słyszalne kroki. Skrzynia skrzypi przy otwarciu
 * i trzaśnie przy zamknięciu, metale dzwonią jak `block.metal`, a limiter
 * na wyjściu chroni miks przed przesterowaniem. Auto-skok patrzy teraz
 * tylko na powierzchnie WYŻSZE od stóp i pomija wszystko w zasięgu kroku
 * 0,6 – wcześniej sonda brała `floor(stopa + 0,05)`, trafiała w blok
 * ścieżki pod nogami i gracz podskakiwał bez przerwy.
 * 2.30: koniec trzęsienia na ścieżce, golem oddaje, płynni gracze.
 * Fizyka ląduje teraz na RZECZYWISTEJ powierzchni bryły (ścieżka 15/16,
 * grządka 15/16, płyta 1/2, łóżko 9/16) zamiast na górnej krawędzi całej
 * kratki – właśnie to podnosiło postać o 1/16 bloku co klatkę i trzęsło
 * kamerą oraz mobami. Krok to waniliowe 0,6 bloku, więc wchodzi się też na
 * łóżko, a wejście na płytę stawia stopy dokładnie na 0,5 (wcześniej
 * postać podskakiwała o pół bloku). Strzały i wybuchy niosą informację,
 * kto je spowodował, więc żelazny golem oddaje także po strzale z łuku
 * i po TNT, a w pościgu omija przeszkody, zamiast wbijać się w drzewo.
 * Zdalni gracze są interpolowani z bufora migawek (4 Hz na serwerze
 * publicznym), więc awatar płynie, a nie skacze i zamiera. Moby patrzą
 * na gracza także górą/dół i rozglądają się, gdy nikt nie jest blisko.
 * 2.29: drzwi i łóżko wreszcie działają jak w Minecrafcie, a dźwięki
 * brzmią jak wanilia. Drzwi mają prawdziwe modele z zawiasem (lewy i prawy),
 * skrzydło stoi po przeciwnej stronie niż patrzył gracz, otwarte obraca się
 * o 90° wokół zawiasu i nadal blokuje, a krawędzie dostają własne wycinki
 * tekstury. Łóżko to dwa bloki (stopa + wezgłowie) w czterech kierunkach,
 * z materacem 6 px na nogach 3 px, własnymi teksturami głowy i stopy oraz
 * respawnem przy stopie. Dźwięki zyskały proceduralny pogłos małego
 * pomieszczenia, barwy materiałów (rezonans + korpus) i nowe efekty:
 * drzwi, łóżko, plusk, ból, chrupanie, wybuch i cięciwa łuku.
 * 2.28: wbudowane „mody wydajności” i pozostałe okna 1:1 z Minecraftem.
 * Teren w oddali (odpowiednik Distant Horizons) rysuje tanie pasmo kafli
 * za horyzontem – widać góry i morza setki bloków dalej bez budowania
 * pełnych chunków. Chunki powstają w kolejności patrzenia (Sodium),
 * dalekie moby aktualizują się co kilka klatek (Entity Culling), a automat
 * jakości pilnuje czasu klatki i sam zmniejsza budżet, gdy gra zwalnia
 * (ImmediatelyFast/Nvidium). Kowadło, stół zaklęć, statyw alchemiczny
 * i piec mają teraz prawdziwe panele z paczki i waniliowe współrzędne.
 * 2.27: stabilni mieszkańcy i okno handlu 1:1 z Minecraftem.
 * Mieszkaniec nie podskakuje już przy płocie i ścianie (skok miał czas
 * odnowienia, a sonda sięga od krawędzi ciała), przestał też trząść się
 * w panice (kierunek ucieczki jest stały, a nie losowy co klatkę), a moby
 * delikatnie się rozsuwają, zamiast stać w sobie. Okno handlu to prawdziwy
 * `MerchantScreen`: panel 276 × 166 z paczki, lista ofert 88 × 140,
 * przewijanie `scroller`, strzałka i znaczek „brak towaru” z paczki,
 * pasek doświadczenia mieszkańca i ekwipunek 9 × 3 + pasek skrótów
 * na waniliowych współrzędnych.
 * 2.26: koniec prześwitów w wioskach, nawadniane grządki, odrzut i golem.
 * Siatka bloku culluje ścianę sąsiada tylko wtedy, gdy ten naprawdę wypełnia
 * całą kratkę (`CULLS`), więc ścieżka i grządka (15/16) nie robią już
 * 1-pikselowej szpary, przez którą było widać świat. Grządka ma dwa warianty
 * jak `moisture` w wanilii: suchy i nawodniony (woda w promieniu 4 bloków,
 * także poziom wyżej), a nawodniona rośnie szybciej i ma ciemniejszą teksturę.
 * Cios gracza naprawdę odrzuca moby (~1,5 bloku w pół sekundy), żelazny golem
 * jest na to odporny i staje w obronie mieszkańców oraz oddaje napastnikowi.
 * 2.25: ręce mobów i fizyka bloków. Animacja kończyn dokłada się teraz do
 * pozy z modelu (zombie nie chowa już rąk za plecami), a piasek i żwir
 * spadają całą kolumną: z przyspieszeniem, kurzem, wypieraniem wody,
 * niszczeniem drobiazgów po drodze i osypywaniem się po wybuchu.
 * 2.24.1: powrót do poprzedniego wyglądu – pierwszym ekranem jest znowu
 * klasyczne menu gry (tło z paczki, duże BLOCKCRAFT, przyciski jak wcześniej).
 * Launcher został w kodzie i wchodzi się do niego tylko pod adresem
 * `#launcher`; nie zmienia niczego w rozgrywce, zapisach ani grafice.
 * 2.24: launcher w przeglądarce – gra startuje z klienta w stylu Lunar Client:
 * profil gracza i skórka, instancje światów (seed, tryb, typ), publiczny
 * serwer, paczka tekstur z ustawieniami wydajności, ustawienia gry i konsola
 * zdarzeń. Launcher jest w 100% lokalny, nie pobiera plików Mojanga i nie
 * łączy się z kontem Minecrafta – uruchamia tę samą grę co wcześniej, tylko
 * z wybranym światem i profilem.
 * 2.23: zgodność z Minecraftem 26.2 – modele mobów z waniliowej geometrii tej
 * wersji (pysk i rogi krowy, lustrzane UV nóg, czapka zombie,
 * rond kapelusza mieszkańca, macki ghasta), warianty biomowe krowy, świni
 * i kury (ciepły/zimny/umiarkowany), ikona tarczy z tekstury paczki i 100/100
 * ikon przedmiotów, barwienie tylko szarych tekstur (trzcina cukrowa i inne
 * kolorowe pliki nie są już przyciemniane zielenią biomu).
 * 2.22: moby 1:1 z Minecraftem – poprawiona owca, pudełka kolizji prosto
 * z waniliowych `EntityDimensions`, pełna paleta 16 kolorów wełny, wypas
 * i odrastanie runa, modele pająka, szkieletu i kury bez błędów.
 * 2.21: bryły i zachowanie bloków oraz przedmiotów 1:1 z Minecraftem –
 * własne modele płotu, pochodni, skrzyni, kowadła, ogniska, ścieżki, lilii,
 * latarni, dzwonu i statywu alchemicznego,
 * kolizje płyty/schodów/płotu, step-up, waniliowe trwałości, obrażenia,
 * poziomy kilofów, dropy, jedzenie i stosy.
 * Lista jest kumulatywna – trzyma też wpisy z poprzednich wydań.
 */
export const RELEASE_HIGHLIGHTS: { title: string; text: string }[] = [
  {
    title: '4.52.15: Rzetelna recenzja',
    text: 'Wydanie naprawcze po recenzji drugiego agenta (11 uwag, wszystkie sprawdzone w kodzie). Światy z biblioteki konta da się znowu usuwać, zmieniać im nazwę, przypinać i kopiować – wcześniej te operacje trafiały w niewłaściwą bibliotekę i po cichu nic nie robiły. Buzdygan nie kasuje już nabiegłego upadku, gdy cios zostanie odrzucony, więc nie da się nim „zhakować” obrażeń od upadku. Połączenie z serwerem publicznym wznawia się na nowym kanale, a nie na zamkniętym (poprzednia poprawka była atrapą), zegar serwera jest liczony z korektą o połowę opóźnienia i odporny na skoki, a odpytywanie zwalnia do 300 ms bez wiadomości i 3 s w tle – mniej ruchu, mniej zużycia baterii. Lista typów mobów i definicja poll mają teraz jedno źródło prawdy pilnowane testem, a numeracja wydań jest opisana w docs/VERSIONING.md (gra 4.52.x ↔ pakiet 4.46.x).',
  },
  {
    title: '4.52.14: Uczciwe trafienia',
    text: 'PvP nie zależy już od zegara w komputerze gracza. Trafienia są stemplowane wspólnym zegarem serwera (gra co chwilę pobiera go ze świata publicznego i liczy przesunięcie), więc przesunięty zegar systemowy nie odrzuca już ciosów komunikatem „Nieaktualne trafienie.”. Odbiorca ocenia świeżość trafienia i historię ruchu (lag-kompensacja) swoim zegarem zamiast porównywać zegary dwóch graczy – wcześniej wystarczała półsekundowa różnica, żeby poprawne ciosy przechodziły przez przeciwnika. Serwer nadal waliduje każde trafienie (moc, zaklęcia, kierunek, limit 12 ciosów na 2 s) i nic nie ułatwia oszustom. Nowy pin: typy wiadomości klienta muszą przechodzić walidator skrzynki – jak lista typów mobów, tylko dla czatu/pozycji/teleportacji.',
  },
  {
    title: '4.52.13: Ożywione moby',
    text: 'Moby na świecie publicznym znowu chodzą i da się z nimi walczyć. Serwerowa baza odrzucała wymianę mobów komunikatem „Nieprawidłowa encja.”, gdy w regionie był jakikolwiek typ spoza starej listy czternastu – koń, kałamarnica, pillager, wielbłąd, warden, bagniak i inne. Wtedy wszystkie moby w regionie zamarzały w miejscu, ciosy wycofywały się z błędem przy każdym trafieniu, a gra sypała komunikatami. Walidator serwera akceptuje teraz wszystkie 32 typy mobów gry (poprawka działa od razu, bez aktualizacji gry), a test pilnuje zgodności listy z klientem, więc nowy mob nie zablokuje regionów przy następnej aktualizacji.',
  },
  {
    title: '4.52.12: Bezpieczny zapis',
    text: 'Naprawa zapisu w chmurze i stabilności: światy stworzone przed zalogowaniem (identyfikatory gościnne) nie są już odrzucane przez serwer z komunikatem „Nieprawidłowy identyfikator świata” – przy pierwszym zapisie dostają poprawny identyfikator konta, trafiają do chmury i znikają z pętli ponowień, która co chwilę pokazywała błąd. Autozapis przestał przeliczać JSON wszystkich światów przy każdym zapisie (przycinał grę przy większych światach), a nagła utrata połączenia z serwerem publicznym ponawia subskrypcję do trzech razy, zamiast od razu rozłączać sesję. Kopie lokalne pozostają nietknięte.',
  },
  {
    title: '4.52.11: Zatrute strzały',
    text: 'Domknięcie łupów Bagniaka i jego wyglądu: w grze jest Strzała zatrucia (nazwa z przypiętego lang packa 26.4) – spada z Bagniaka zabitego przez gracza, działa jako amunicja łuku i kuszy (zwykłe strzały idą pierwsze, Nieskończoność jej nie oszczędza) i po trafieniu nakłada Zatrucie na 5 sekund, także w PvP i z podajnika. Bagniak dostał własną bagienną teksturę – zielone kości z mchem i grzybkami (grafika projektu przekolorowana ze szkieletu; kopia tekstury Mojang nie trafia do gry). Tabela łupów Bagniaka jest teraz zgodna z przypiętymi danymi 26.4 w całości. Świadomie bez: pozostałych wariantów strzał efektowych, warzenia mikstur i receptury strzał z miksturą.',
  },
  {
    title: '4.52.10: Buzdygan',
    text: 'Druga partia aktualizacji 1.21 „Tricky Trials”: w trybie kreatywnym czeka Buzdygan – ciężka broń obuchowa ze statystykami wprost z korpusu 26.4 (6 obrażeń, bardzo wolne tempo 0,6 ataku na sekundę, 500 wytrzymałości, nazwa w kolorze epickim). Jego popis to Smash attack: im dłużej spadasz przed ciosem, tym większa premia obrażeń, a trafienie kasuje upadek, więc nie kończy się on obrażeniami od lądowania. Z czarów pasują Ogień, Kara, Klątwa i Twardość – Ostrość, Odpychanie i Grabież nie, dokładnie jak w tagach 26.4. Świadomie bez: receptury (w Java wymaga heavy_core i breeze_rod – to wichrzyciela nie ma w grze), czarów Gęstość/Przełom/Poryw wiatru, dźwięków Smash i premii w atakach sieciowych; buzdygan można na razie zdobyć tylko z ekwipunku kreatywnego.',
  },
  {
    title: '4.52.9: Bagniak',
    text: 'Pierwsza partia aktualizacji 1.21 „Tricky Trials”: na bagnach pojawia się Bagniak – bagienny kuzyn szkieletu (16 HP) z łukiem, którego strzały zatruwają na 4 sekundy. Zatrucie (poziom I) omija pancerz, ale nigdy nie schodzi poniżej 1 HP, więc nie zabija – dokładnie jak PoisonMobEffect w Java. Bagniak ma model szkieletu i jego głos, strzela w tym samym tempie, a po śmierci zostawia strzały i kości (po 0–2) według przypiętej tabeli łupów 26.4. Efekt Zatrucie działa też z innych źródeł i zapisuje się w profilu. Świadomie bez: buzdyganu, wichrzyka, komór próbnych, zielonej tekstury Bagniaka i Strzały zatrucia jako osobnego przedmiotu; Bagniak – jak warden i wielbłąd – nie jest jeszcze mobem współdzielonym w multiplayerze.',
  },
  {
    title: '4.52.8: Paczki odwagi',
    text: 'Aktualizacja1.20.5–1.20.6 „Bundles of Bravery": jest nowa torba – mieści8 różnych stosów do64 sztuk łącznie, zrobisz ją z sznurka i skóry, a otwierasz PPM trzymając ją w ręce. Klikasz slot torby, żeby wyciągnąć zawartość, i klikasz przedmiot w ekwipunku, żeby go włożyć; torby nie da się schować do torby, a pełna torba nie przyjmie więcej. Torby z zawartością nie scalą się z pustymi (jak i trimy zbroi – każdy trim to osobny stos). Receptury z wieloma sztukami tego samego składnika też już działają. Świadomie bez: automatycznego wypełniania torby przy podnoszeniu przedmiotów, otwierania torby z ekwipunku i pełnego systemu komponentów1.20.5.',
  },
  {
    title: '4.52.7: Ślady i opowieści',
    text: 'Aktualizacja1.20 „Trails & Tales": rusza archeologia – w posadzkach świątyń pustynnych i morskich ruin leży podejrzany piasek i żwir, a nowa szczotka (pierze + miedź + patyk) odsłania z nich skorupy naczyń (8 wzorów) i drobiazgi. Ozdobny garnek zrobisz z4 cegieł. Pojawił się też wielbłąd (1.20): rodzi się na piasku pustyni, ma50 HP, da się go osiodłać i dosiąść jak konia. Dla zbroi są trzy typy: jedenastu szablonów trimów (znajdziesz je w skrzyniach świątyń, kopalni, portali, ruin i Starożytnych miast) + pancerz + materiał (miedź, żelazo, złoto, szmaragd, diament, netheryt) na stole kowalskim – trim widać jako kolorowy pas na ikonie. Sadzonki wiśni rosną w wiśniowe drzewa z różowymi liśćmi. Świadomie bez: biomu wiśniowego, snifera, wiszących tabliczek i wzoru trimów na modelu gracza.',
  },
  {
    title: '4.52.6: Głęboki mrok',
    text: 'Aktualizacja1.19 „Deep Dark\": pod ziemią leżą Starożytne miasta – kamienny plac z filarami, skulkowym sercem, krzykaczem, czujnikami i trzema skrzyniami ze skarbem (ametyst, diamenty, mikstury). Stojąc na krzykaczu słychać krzyk i gaśnie światło; trzeci krzyk w pół minuty przyzywa Wardena – olbrzyma z500 HP, który atakuje macanicą i sonicznym ciosem PRZEZ ściany (8 obrażeń + odrzut), a jego obecność nakłada Ciemność. Czujniki skulku pulsują przy ruchu gracza w8 blokach (skalibrowany w12 – zrobisz go z czujnika i4 odłamków ametystu), a katalizator rozsiewa skulk po śmierci moba w okolicy. Skulk i żyła bez Jedwabnej Chustki nie wypadają. Świadomie bez: biomu Głęboki mrok (system biomów opisuje powierzchnię), wibracji w czerwony kamień, mangrowów, żab i echo-shardu.',
  },
  {
    title: '4.52.5: Jaskinie i klify',
    text: 'Pierwsza partia Minecrafta 1.17–1.18: ruda miedzi i osiem rud w łupku wydają surowe metale (miedź wypala się na sztabkę, blok surowej miedzi z9 odłamków), a z łupku robimy polerowany i rzeźbiony łupek. Receptury jak w grze: piorunochwyt z3 sztabek miedzi, przyciemnione szkło (4 szkła + odłamek ametystu =2 szyby), blok nacieków z4 ostrych nacieków i mechowy dywan (mchu nie trzeba szukać – powstaje z lazurytu i kamienia). W jaskiniach rosną pnącza ze świecącymi jagodami i świetlisty porost (dają światło), na powierzchni azalie: zwykła, liściasta i kwitnąca; do tego gładki bazalt i ametyst – kwitnący blok oraz skupisko kryształów z odłamkami. Trzy nowe moby: koza na lądzie, ambystoma w wodach i świecąca kałamarnica zostawiająca świetlistą torebkę atramentu; piorunochwyt przyciąga wyładowania z burzy. Świadomie bez światogenów1.18 (geodie, akwifery i nowe jaskinie na później), bez stalaktytów, utleniania miedzi i świec.',
  },
  {
    title: '4.51.3: Stabilny serwer',
    text: 'Serwer wieloosobowy przestaje się zacinać: usunęliśmy globalny zamek, przez który każdy zapis profilu (średnio 180 ms) blokował kolejkę wszystkich pollingów pozycji – odczyty, moby i profile idą teraz równolegle, a zamek należy już tylko do wiadomości. Rezerwacja sesji wydłużona do 120 sekund i natychmiastowe odpytanie po powrocie karty chronią tła przeglądarki przed fałszywym wylogowaniem, a przejęcie połączenia nie kasuje już obecności – koniec z duchowymi klonami graczy i komunikatami „dołączył/opuścił” bez zmiany. Działa znowu /tpa. Zapisy w chmurze nie mają limitów 8 światów / 8 MiB / 32 MiB, a błędy zapisu pokazują prawdziwą przyczynę zamiast ogólnego komunikatu o sieci.',
  },
  {
    title: '4.52.4: Pigliny i bastiony',
    text: 'Nether żyje: pigliny handlują sztabkami złota (za szmaragdy kupisz u kupca, u piglina barterujesz złotem – sadzonki, lazuryt, perły, brodawki), atakują bez złotego pancerza, a po pięciu minutach w Overworldie zmieniają się w zombifikowanych piglinów. Zombifikowani są nieumarli i nie czują ognia – po jednym trafieniu całe stado wpada w gniew. Hogliny atakują w Netherze i padają z wieprzowiny ze skóry. Na siatce chunków wyrastają bastiony z czernitu z pozłacanymi akcentami i dwiema skrzyniami skarbów (własny łup Netheru – złoto, bryłki, rzadko diament lub odłamek netherytu). Do tego ruda złota Netheru (bryłki zamiast sztabki) i pozłacany czernit. Receptury i łupy oparte na danych gry, tabela barteru i układ bastionu to przybliżenie.',
  },
  {
    title: '4.52.3: Bambus i kupiec',
    text: 'Reszta aktualizacji1.14: bambus rośnie na trawie, ziemi, piasku i mchu bez wody (do16 segmentów), z niego robi się rusztowanie – wspina się je jak drabina, stoi się na jego blacie, a niepodparta cała sieć spada jak sypki blok. Wykuta lada powstaje z4 półek i biblioteczki (jak w grze). Wędrujący kupiec pojawia się rzadko przy graczu (co10–20 minut), sprzedaje za szmaragdy sadzonki, kwiaty, trzcinę, kaktusy, lilię, bambus i kule szlamu, a po dwóch dniach gry znika – zabici nic nie zostawiają. Receptury sprawdzone z danych vanilli (6 bambusów + struna =6 rusztowań).',
  },
  {
    title: '4.51.2: Płynne 60 FPS',
    text: 'Aktualizacja wydajnościowa: cel to stałe 60 klatek nawet na starym komputerze. Automat jakości reaguje już przy ~57 FPS (wcześniej dopiero przy 40) i na bardzo wolnym sprzęcie schodzi przez wszystkie stopnie w ~2 sekundy zamiast ~6. Profil „minimalny" rysuje trzy chunki zamiast czterech, tnie cząsteczki i LOD, a dodatkowo wyłącza chmury. Dynamiczna rozdzielczość zaczyna działać przy 58 FPS zamiast26 i schodzi aż do40% skali (wcześniej55%). Wykrywanie słabego desktopu – w tym renderowanie programowe llvmpipe ze starych sterowników Mesa na Ubuntu – startuje z presetu „Niskie" albo „Ziemniak" zamiast „Średniego", a na komputerze presety bateriowe nie ograniczają klatek do30, bo liczy się płynność60.',
  },
  {
    title: '4.52.2: Najeźdźcy',
    text: 'Aktualizacja 1.14: najeźdźcy z kuszami polują w patrolach przy wioskach – ich kapitan niesie chorągiewkę, a jej zdobycie daje Zły Omen (poziomy I–V). Wejście z Omenem do wioski uruchamia oblężenie: od trzech do pięciu fal najeźdźców, od drugiej falii z ravagerami, na ostatniej z kapitanem. Obrona wioski nagradza Bohaterem Wioski na pięć minut. Najeźdźca zostawia strzały (0–2) i rzadko kuszę (8,5%), kapitan – Chorągiewkę Najeźdźcy; ravager poza doświadczeniem nic nie upuszcza. Mieszkańcy chowają się, a żelazny golem sam rusza do walki.',
  },
  {
    title: '4.52.1: Ocean i łódki',
    text: 'Pływająca łódka z wiosłowaniem: PPM stawia ją na wodzie lub lądzie, kolejny PPM wsiada (W = wiosła, A/D = skręt, Shift = wysiądź), LPM rozbija i zostawia przedmiot. Trójząb z Lojalnością I–III po rzucie wraca do właściciela zamiast zostać w bloku; bez zaklęcia zostaje w świecie do podniesienia, jak w Java. Delfiny rodzą się w oceanie, szybko pływają, wyskakują nad taflę i zostawiają surową rybę. Morskie ruiny leżą na dnie głębokiego oceanu: pryzmaryn, gruz, latarnie morskie i skrzynia ze skarbem (bryłki, ryby, węgiel, żelazo).',
  },
  {
    title: '4.52.0: Walka i obrona',
    text: 'Pięć nowych zaklęć bojowych: Kara i Klątwa stawonogów dokładają obrażenia właściwym rodzinom mobów (Ostrość, Kara i Klątwa wykluczają się wzajemnie), Ogień podpala trafione cele, Płomień puszcza płonące strzały, a Cios mocniej odrzuca strzały. Blaze strzela płomiennymi kulami bez grawitacji (4 obrażenia, podpalenie) i jest odporny na ogień. Cios witherowego szkieleta niesie Zarazę – nowy efekt zadający obrażenia w czasie, z ikoną na HUDzie i śmiercią „zgnił”. Zombie zostawiają zgniłe mięso (0–2, jadalne, w 80% Głód na 30 s) i rzadko żelazo, a witherowe szkielety – czaszkę (2,5% + Grabież).',
  },
  { title: '4.50.0: bloki użytkowe, redstone, żywa farma i trwałe tabliczki', text: 'Kompletna przebudowa ikon i tekstur bloków użytkowych (pochodnia, łóżko 3D, drzwi, drabina, tabliczka, kowadło, Jajo Smoka, Skrzynia Kresu, płoty, ognisko, latarnie, dzwon, statyw alchemiczny, Oko Kresu, siodło i wiadro mleka) oraz ukrycie zduplikowanych skrzyń z Creative. Naprawiono zatrzaskiwanie ręcznie otwartych drzwi i włazów (redstone działa na zboczu narastającym/opadającym). Beczka, Dozownik, Skrzynia Kresu, Blok Dźwiękowy (25 tonów), Obserwator, Tarcza, Blok Szlamu, tory detekcyjne i Jajo Smoka działają w pełni. Dodano rozmnażanie zwierząt z małymi mobami, strzyżenie owiec nożycami, dojenie krów, /dzialka tp oraz serwerowy zapis napisów na tabliczkach.' },
  { title: '4.45.2: płynna walka ze wspólnymi mobami i uczciwy PvP', text: 'Trafienia we wspólnych mobach działają optymistycznie bez blokady wejścia (obrażenia z ticka łączą się w jeden zapis, śmierć z łupem przechodzi przez transfer atomowy). Nowe RPC mconline_pvp waliduje i ogranicza zgłoszenia PvP po stronie serwera. Potwierdzenia odbioru dropów ograniczono do 200 najnowszych; współwłasność regionów mobów jest lepka, a dostarczone trafienia są zużywane. Inbox obsługuje też wiadomości trade i sign.' },
  { title: '4.45.1: wspólny backend kont i gry', text: 'Dane serwerów, skrzyń i graczy przeniesiono do rejson-widgets, gdzie działają już konta i zapisy światów. Bez resetowania lokalnych zapisów. Stary projekt został usunięty; zachowano prywatną kopię eksportu.' },
  { title: '4.45: postacie ciemnieją w zamkniętych jaskiniach', text: 'Gracze i moby korzystają z danych światła terenu, zamiast globalnego oświetlenia ignorującego ściany. Dotyczy skórek, pancerzy i wyposażenia w obu rękach; pochodnie trzymane i postawione respektują osłonę. Zmiany skórki, oswajanie wilka i strzyżenie owcy zachowują oświetlenie. Bez resetów zapisów. Pełna zgodność natywnej mapy światła i pomiary na fizycznym telefonie pozostają otwarte.' },
  { title: '4.44: światło trzymanej pochodni zatrzymuje się na ścianie', text: 'Światło na terenie rozchodzi się dostępnymi komórkami zamiast przenikać przez pełne nieprzezroczyste ściany. Dotyczy obu rąk i czterech najbliższych innych graczy. Reaguje na wykopane przejścia, zmiany bloków i rozładowanie chunków. Bez resetu zapisów. Oświetlenie modeli graczy i mobów w jaskiniach pozostaje kolejnym etapem.' },
  {
    title: 'Survival: czernit, mieszane składniki i reguły narzędzi',
    text: '47 wybranych receptur z danych 26.3: czernit na kamienne narzędzia i piec, mieszane pnie i węgiel drzewny na ognisko, właściwa siatka 2×2. Książka zużywa rzeczywiste materiały bez dopisywania zamienników. Szybkości narzędzi wynikają z natywnych komponentów/tagów; poprawiono m.in. łóżka i wełnę. 89 grup testów i 7904 porównania szybkości; pełna zgodność całej gry pozostaje w toku. Bez resetu zapisów.',
  },
  { title: '4.41: płynne moby bez przenikania', text: 'Oddzielono widoczny ruch mobów od skokowych aktualizacji sieci. Fizyka dzieli duże kroki czasu; tłum sprawdza tylko bliskich sąsiadów. Pojawianie się i teleportacja sprawdzają całą bryłę moba, a stare pozycje wewnątrz bloków mają ograniczone, bezpieczne wyjście. Brak generowania terenu przez moby i resetów zapisów.' },
  { title: '4.40: obie ręce innych graczy', text: 'Widać teraz przedmioty w obu rękach innych graczy: rzeczywiste modele bloków oraz teksturowane narzędzia i jedzenie zamiast złotej kostki. Modele poruszają się razem z ramionami; zmiana skórki zachowuje wyposażenie i pozę. Dla wcześniej sprawdzonych rodzin również lewa ręka używa referencyjnego display. Animacja marszu i pozy pozostałych przedmiotów nadal są projektowe.' },
  { title: '4.39: bezpieczny powrót na serwer', text: 'Rozbieżna kopia ekwipunku nie blokuje już wejścia: gra zachowuje obie wersje i wczytuje aktualny zapis serwera, bez łączenia przedmiotów. /kopie pobiera kopie odzyskiwania. Poprawiono potwierdzenia zapisów i zamykanie strony. Kamień, bruk, ziemia, dębowe deski i piasek mają referencyjne pozy modelu w rękach, dropie i u innych graczy.' },
  { title: '4.38: właz we właściwej pozie', text: 'Dębowy właz używa referencyjnych obrotów, przesunięć i skali modelu w prawej i lewej ręce oraz jako drop. U innych graczy złotą kostkę zastąpił właściwy, teksturowany model włazu z pozą thirdperson. Zachowano fizykę, zapisy i podnoszenie; animacje ramienia/kamery pozostają projektowe.' },
  { title: '4.37: na telefonie tylko poziomo', text: 'Usunięto granie w pionie i zapamiętaną zgodę na ten tryb. Obrót zatrzymuje sterowanie; okna i przedmioty pozostają zachowane. Obróć telefon, aby wrócić, albo zapisz i wyjdź do menu. Multiplayer nie zatrzymuje serwera.' },
  { title: '4.36: cienki właz także jako przedmiot', text: 'W obu rękach, na ziemi i w ekwipunku dębowy właz jest płytą 3/16, nie pełnym sześcianem. Używa właściwych pasków UV; ikona dziedziczy obrót i skalę modelu odniesienia. Wszystkie stany świata dają jeden model przedmiotu. Bez zmiany fizyki, zapisów i zasad podnoszenia.' },
  { title: '4.35: włazy bez rozciągniętych tekstur', text: 'Cienkie krawędzie dębowego włazu używają właściwych trzypikselowych pasków, zamiast rozciągniętej całej tekstury. Obrót otwartego skrzydła przenosi UV razem z modelem; górne/dolne powierzchnie mają właściwe odbicie. Otwory są wycinane zamiast rysowania czarnych pól. Porównano 504 narożniki z przypiętymi modelami 26.3. Bez zmiany stanów, fizyki i zapisów.' },
  { title: '4.34: włazy pamiętają kierunek i połowę', text: 'Właz można umieścić w dolnej lub górnej połowie, również pod sufitem. Otwieranie i zamykanie zachowuje kierunek oraz połowę, a usunięcie podparcia nie niszczy włazu. Stare zapisane płyty pozostają na miejscu; nowe stany działają także w multiplayerze. Bez resetu światów.' },
  { title: '4.33: włazy i drzwi bez pustych trafień', text: 'Otwarte włazy zatrzymują na cienkim skrzydle, a celownik, obrys i pękanie drzwi oraz włazów śledzą rzeczywistą płytę. Stawianie sprawdza gracza i moby bez zużycia po odmowie. Przytrzymanie użycia nie przełącza włazu z powrotem. Bez zmiany ID i resetu zapisów; pełne stany włazów pozostają otwarte.' },
  { title: '4.32: płoty bez niewidzialnej kratki', text: 'Kolizja płotu obejmuje słupek i połączone ramiona, nie pełną kratkę. Ten sam układ sąsiadów steruje szczeblami i fizyką; celownik i pękanie śledzą kształt do wysokości jednego bloku. Stawianie chroni też przed nowym ramieniem sąsiedniego płotu. Bez resetu zapisów.' },
  { title: '4.31: dokładniejsze kolizje i widoczne płoty', text: 'Drzwi, skrzynie i szyby zatrzymują na rzeczywistej powierzchni, nie na granicy całej kratki. Ruch uwzględnia górną część płotu; jego słupki i szczeble używają nieprzezroczystego materiału desek. Bez resetu zapisów. Pełna zgodność z Java 26.3 pozostaje celem, nie deklaracją tego wydania.' },
  {title:'4.30: narzędzia, łóżka i światło',text:'Złote narzędzia, poprawione receptury, jeden drop łóżka, spokojne chmury, fale wody i oświetlone skórki. Łódka 1:1 pozostaje otwarta.'},
  { title: '4.29: wspólne moby i skrzynie', text: 'Te same encje, ruch i zdrowie dla pobliskich graczy; bezpieczne przejęcie symulacji po rozłączeniu, wspólny łup i XP. Zwykłe skrzynie: atomowe przenoszenie przedmiotów z kontrolą wersji, odzyskiwanie przerwanych operacji i ochrona przed podwójnym pobraniem. Bez resetu światów i ekwipunku.' },
  { title: '4.28.3: poprawki rozgrywki', text: 'Pochodnie innych graczy oświetlają teren, żwir i piasek rozbijają się na pochodni, a miód oddaje pustą butelkę. Wyrzucone rzeczy mają 2 s ochrony przed własnym podniesieniem. Mniejsze, zróżnicowane domy i rzadsze skrzynie. Ochrona przed zaznaczaniem tekstu dotykiem.' },
  { title: '4.28.2: ekwipunek i zdrowie', text: 'Dziennik niepotwierdzonego ekwipunku, zapis z kontrolą wersji i ostatni checkpoint przy wyjściu. Regeneracja nie zwalnia już wraz z limitem fizyki na niskim FPS. Bez resetu danych.' },
  { title: '4.28.1: powrót na serwer', text: 'Odświeżenie tej samej karty może wznowić sesję multiplayer bez czekania na minutową blokadę. Sprzątanie przerwanych prób, ochrona przed spóźnionym wylogowaniem i potwierdzane odzyskanie wcześniejszego połączenia. Bez resetowania światów i ekwipunku.' },
  { title: '4.28: światy na koncie', text: 'Automatyczne zapisy jednoosobowe w chmurze, biblioteka konta na wielu urządzeniach i ochrona przed nadpisaniem postępu. Multiplayer tylko przez autoryzowaną bramkę; publiczny survival i miasto zaczynają od nowa. Lokalne światy gości pozostają na urządzeniu.' },
  { title: '4.27: ogólne konto strony', text: 'Logowanie przez rejson59.github.io zamiast osobnych formularzy hasła/PIN-u w grze. Potwierdzenie sesji po powrocie, zmiana konta i rozłączenie tylko projektu. Bez automatycznego przenoszenia światów i działek.' },
  { title: '4.26: tła naprawdę się zmieniają', text: 'Domyślnie inna sceneria przy otwarciu oraz automatyczna zmiana co 45 sekund. Widoczny przycisk Następne tło, nazwa scenerii i brak natychmiastowych powtórek. Ręcznie wybrane stałe tło zostaje zachowane.' },
  { title: '4.25: menu w ruchu', text: 'Prawdziwa obracana panorama, trzy scenerie Minecrafta i zapis wyboru. Pauza ruchu, systemowe ograniczenie animacji, usypianie ukrytej karty i uproszczone tło bez WebGL.' },
  { title: '4.24: kierunek pieca jak w Java', text: 'Piec stawia się frontem przeciwnie do poziomego kierunku patrzenia gracza, niezależnie od patrzenia w górę lub w dół. Rozpalanie i gaśnięcie zachowują kierunek, zapis i zawartość. Wydobywanie, wybieranie bloku i ochrona działek obsługują wszystkie osiem stanów.' },
  { title: '4.24: oryginalne tekstury i obrót modelu', text: 'Cztery tekstury pieca pochodzą dokładnie z Java 1.20.4, bez proceduralnego wygładzania. Położenie frontu i obrót tekstury góry/spodu porównujemy z oryginalnymi blockstates i modelami. Stare piece zachowują swój dotychczasowy kierunek.' },
  { title: '4.23: piec, surowe metale i węgiel drzewny', text: 'Piec przetapia w 10 sekund, a węgiel wystarcza na osiem przedmiotów. Żelazo i złoto wypadają jako surowce, działają Fortune i Silk Touch. Drewno daje węgiel drzewny; można nim palić, robić pochodnie i ogniska. Ognisko bez Silk Touch zostawia dwa węgle drzewne. Wiadro lawy zostaje po zużyciu paliwa.' },
  { title: '4.23: oryginalne ikony Java 1.20.4', text: 'Węgiel, węgiel drzewny, surowe żelazo i złoto oraz sztabki mają oryginalne tekstury 16×16. Piec nie spala już obsydianu, kamiennych bloków, kwiatów ani samego pieca wskutek błędnego zakresu ID wełny. Postęp i paliwo są poprawnie rozliczane także przy dłuższych klatkach.' },
  { title: '4.22: receptury sprawdzane z oryginalnymi JSON', text: 'TNT wymaga prochu, kompas i zegar redstone, a ognisko trzech pni. Poprawione kształty papieru, chleba, wiadra, strzał i nożyc; receptury przyjmują odbicie lustrzane. Usunięto biblioteczkę z wełny. To audyt wybranego zestawu, nie wszystkich receptur Java.' },
  { title: '4.22: dropy i Szczęście bliżej Java', text: 'Bloki szlamu i plastra miodu wypadają w całości. Poprawiono Szczęście dla rud, krzemienia i pyłu jasnogłazu: właściwe zakresy, mnożniki oraz limit czterech pyłów. Testy porównują zachowanie z przypiętymi oryginalnymi tabelami łupu, nie tylko z własnymi oczekiwaniami.' },
  { title: '4.21: działające krzesiwo i ogniska', text: 'PPM zapala zwykły ogień, a na piasku/glebie dusz — niebieskie płomienie. Oryginalne tekstury i odgłosy, światło, gaszenie oraz trwałość tylko za udaną akcję. Łopata gasi ognisko, krzesiwo je rozpala. Ogień nie rozprzestrzenia się i nie spala budowli.' },
  { title: '4.21: portale i bezpieczne podpalanie', text: 'Obsydianowe ramy bez narożników i większe portale do 23×23 bloków. Całe wnętrze jest sprawdzane przed aktywacją — bez zapalania cudzych działek ani ulic. TNT ma 4-sekundowy lont; w Mieście pozostaje wyłączone. Zmiany źródeł światła nie skanują już całego chunka.' },
  { title: '4.20: siatki chunków liczone w tle', text: 'Jeden Web Worker oblicza geometrię poza głównym wątkiem. Gra przyjmuje tylko aktualne wyniki; zmieniony teren, sąsiednie światło i otwarte wieka unieważniają stare obliczenia. Zapis i kolizje nigdy nie są odłączane.' },
  { title: '4.20: bezpieczny powrót i diagnostyka', text: 'Awaria, blokada lub przekroczenie czasu Workera uruchamia tryb zapasowy. Stara podłoga pozostaje do gotowego wyniku. F3 rozdziela czas kopiowania, pracy Workera i oczekiwania. Początkowy teren i generowanie nadal mogą blokować — to nie obietnica stałych FPS.' },
  { title: '4.19: mniejsze bufory i mniej alokacji', text: 'Bufory robocze terenu są ponownie używane z limitem pamięci. Flagi ścian i fal zajmują po jednym bajcie bez zmiany geometrii, UV ani oświetlenia. Mniej danych do przesłania na GPU, bez obniżania jakości.' },
  { title: '4.19: płynność zamiast pustego licznika FPS', text: 'Edytowanie i doczytywanie terenu korzystają ze wspólnego budżetu, pobliskie poprawki mają pierwszeństwo. F3 pokazuje czasy klatek i 1% low, a licznik kreśleń obejmuje świat i ręce. Benchmark CPU nie jest obietnicą 500 FPS.' },
  { title: '4.18: opcje i GUI bliżej Java', text: 'Oryginalne suwaki i uchwyty 1.20.4, układ opcji w pikselach GUI oraz osobne ustawienia myszy i ułatwienia dostępu. Czułość kółka, przewijanie dyskretne, prędkość i siła połysku oraz czas powiadomień naprawdę działają.' },
  { title: '4.18: wskaźnik ataku i trwałe wybory', text: 'Wskaźnik odnowienia ataku pod celownikiem, przy hotbarze albo wyłączony. Ręczne ustawienie zasięgu/chmur/cząsteczek nie jest już nadpisywane przez profil Auto. Zachowane zapisane ustawienia i światy.' },
  { title: '4.17: warzenie bliżej Java', text: 'Statyw odlicza 400 ticków, używa płomiennego proszku na 20 partii i zużywa jeden składnik na maksymalnie trzy butelki. Poprawione receptury podstawowych mikstur i anulowanie warzenia. Bez restartu po dotknięciu paliwa.' },
  { title: '4.17: prawdziwe parametry i grafika mikstur', text: 'Leczenie I daje 4 HP, Szybkość +20%, Siła +3; standardowe efekty trwają 3 minuty, Regeneracja I 45 sekund. Oryginalne kolory, butelki, składniki i dźwięk statywu Java 1.20.4. Picie oddaje pustą butelkę.' },
  { title: '4.16: Minecraft — wersja przeglądarkowa', text: 'Minecraft w przeglądarce: nowa nazwa w menu, launcherze, HUD i karcie. Nadal nieoficjalny własny silnik, nie klient Mojang. Dotychczasowe światy, profile, ustawienia i serwery pozostają dostępne.' },
  { title: '4.16: nakładające się efekty bliżej Java', text: 'Krótsza Regeneracja II nie kasuje dłuższej Regeneracji I. Słabszy efekt odlicza czas w tle i wraca po mocniejszym; cały stan zachowuje się w zapisie. Poprawione odświeżanie i wyczerpanie absorpcji oraz kolejność ikon przy takim samym czasie.' },
  { title: '4.15: totem jak w survivalu Java', text: 'Totem musi być w jednej z rąk. Po uratowaniu: 1 HP, Regeneracja II przez 45 s, Absorpcja II przez 5 s i Ognioodporność przez 40 s. Bez sztucznego cooldownu i leczenia z plecaka.' },
  { title: '4.15: oryginalne złote serca i efekty', text: 'Cztery złote serca pochłaniają obrażenia; oryginalne ikony efektów, tło i dźwięk aktywacji Java 1.20.4. Efekty i zużyta osłona zapisują się. Usunięto sztuczne czerwone obwódki niskiego zdrowia.' },
  { title: '4.14: zbroja i survival bliżej Java', text: 'Silne ciosy przebijają zbroję, a diament ma twardość. Ochrona działa po pancerzu, bez zaokrąglania małych obrażeń do zera. Poprawione zużycie zbroi i Niezniszczalność; także małe ułamki zdrowia zachowują się po ponownym wejściu.' },
  { title: '4.14: bezpieczne lądowania i oddech', text: 'Upadek i topienie omijają zwykłą zbroję. Lekki krok współdziała z Ochroną, siano, miód i łóżka amortyzują upadek, a szlam odbija według prędkości — kucanie wyłącza odbicie. Pod wodą jest 15 sekund powietrza; HUD nie gubi ostatniej połówki serca.' },
  { title: '4.13: kopanie bliżej Java', text: 'Postęp 20 razy na sekundę, właściwe narzędzia i dodawana premia Wydajności. Zmiana narzędzia lub celu rozpoczyna kopanie od nowa. Zanurzenie i brak podparcia spowalniają pracę po pięć razy; Wydajność pod wodą na hełmie usuwa karę za zanurzenie.' },
  { title: '4.13: TNT i Creative', text: 'LPM wydobywa TNT zamiast je podpalać. Miecz w Creative nie niszczy bloków; bedrock można usunąć poza fundamentem miasta. Poprawione wymagania kilofów i zużycie narzędzi bez kosztów za odmowę dostępu do działki.' },
  { title: '4.12: Miasto budowniczych', text: 'Osobny publiczny świat Creative, działki 32×32 i chronione ulice. Wpisz /dzialka zajmij na trawiastym kwadracie. Survival i jego ekwipunek pozostają osobno.' },
  { title: '4.12: więcej prawdziwych opcji', text: 'Osobny ekran czatu: widoczność powiadomień, tekst, tło, skala, szerokość i wiersze. Zasięg istot i limity FPS do 240 — także z ręcznym wyborem w trybie Auto.' },
  { title: '4.11: narożniki i odwrócone schody', text: 'Siedem materiałów schodów, oba położenia i automatyczne narożniki wewnętrzne oraz zewnętrzne. Wygląd, chodzenie, celowanie i obrys korzystają z tego samego kształtu.' },
  { title: '4.11: płyty stawiane precyzyjnie', text: 'Kliknięcie dolnej lub górnej części boku wybiera połowę płyty. Połówki tego samego materiału łączą się w podwójną płytę, która oddaje dwa przedmioty. Bez łączenia przez gracza ani tracenia stosu.' },
  { title: '4.11: prawdziwe modele schodów i płyt', text: 'Te same bryły w świecie, dłoni, dropie i ikonach. Wycięte, nierozciągnięte tekstury i usunięte wewnętrzne powierzchnie. Celownik i pęknięcia podążają za kształtem bloku.' },
  { title: '4.10: tory w obu kierunkach', text: 'Stawianie według spojrzenia, zakręty zwykłych torów i podjazdy. Oryginalne tekstury Java 1.20.4, płaskie modele przedmiotów, zachowanie osi po zapisaniu świata.' },
  { title: '4.10: skrzynie i modele przedmiotów', text: 'Oryginalne tekstury skrzyń Java 1.20.4 i poprawiony przód/tył. Model korpusu, wieka i zamka także w dłoni, dropie i ikonie. Wygładzona animacja reaguje na zmianę oświetlenia.' },
  { title: '4.10: światło przez wejścia i pod okapami', text: 'Światło rozchodzi się bokiem i słabnie w głębi pomieszczeń. Płynniejsze narożniki bloków, ciemniejsze zamknięte pokoje, poprawne doświetlenie sąsiednich chunków po zmianie źródła lub przesłony.' },
  { title:'Interfejs Java 1.20.4',text:'Oryginalne grafiki GUI i bitmapowa czcionka, panorama z sześciu ścian, natywne menu, opcje, pauza i ekran śmierci. Własny silnik przeglądarkowy, nie oficjalny klient Minecrafta.' },
  { title:'Ekwipunek i książka receptur',text:'Stały układ slotów, podgląd postaci 3D, osobne zakładki creative i ekwipunek przetrwania. Książka układa składniki; wynik odbierasz ze slotu. Przeciąganie dzieli stosy, PPM rozkłada po jednej sztuce, klik poza oknem wyrzuca trzymany przedmiot.' },
  { title:'Skala GUI i klasyczny HUD',text:'Wspólna całkowita skala interfejsu, serca, głód, pancerz, powietrze, doświadczenie i hotbar. Lista graczy tylko pod Tab; minimapa i automatyczny atak są opcjonalnymi rozszerzeniami.' },
  { title: 'Cienkie, łączące się szyby', text: 'Szyby grubości 2/16 łączą się z sąsiadami, także przez granice chunków. Sześć bloków szkła w dwóch rzędach na stole daje 16 szyb. Dostępne też w creative; Jedwabny Dotyk pozwala je odzyskać.' },
  { title: 'Moby wychodzą na brzeg', text: 'Naziemne moby płyną do pobliskiego suchego brzegu i pokonują niski stopień. Sprawdzają miejsce na całe ciało — bez wspinania na płoty, wysokie ściany i pod za niskie sufity.' },
  { title: 'Wygodniejsze zbieranie i budowanie', text: 'Przedmioty podnosisz z 2,5 bloku, bez zbierania przez ściany. Siekiera przyspiesza wszystkie kierunki drewnianych schodów i obie połówki płyty. Łóżka działają daleko od początku mapy i przez granice chunków, z ochroną obu połówek na działkach.' },
  { title: 'Działki na serwerze publicznym', text: '/dzialka zajmij chroni teren 16×16 na pełną wysokość. Maksymalnie cztery działki na klucz przeglądarki. /dzialka info, lista i zwolnij. Nie można przejąć cudzej budowli; klucz właściciela pozostaje prywatny.' },
  { title: 'Osiągnięcia zostają po powrocie', text: 'Publiczny profil i lokalna kopia zapisują odblokowane osiągnięcia. Nowe osiągnięcie zapisuje się od razu, a zapis z innej karty nie kasuje wcześniejszych odznak.' },
  { title: 'Kości dla wilków, łuki dla szkieletów', text: 'PPM z kością oswaja dzikiego wilka; mięso nie zastępuje kości. Szkielet trzyma łuk, napina cięciwę, pokazuje strzałę i zwalnia ją po przygotowaniu. Zasłonięcie celu przerywa strzał.' },
  { title: 'Sprint bez Ctrl+W', text: 'Używaj R albo dwa razy W. Zdarzenia ruchu przekazane grze anulują skróty przeglądarki, także przy przytrzymaniu. Skrótów zarezerwowanych przez system nie da się zawsze przechwycić.' },
  { title: 'Woda spływa i rozlewa się', text: 'Źródło zasila strumień do siedmiu bloków po ziemi. Woda najpierw spada, rozlewa się po dotarciu do podłoża i cofa po zabraniu źródła. Pływanie, prąd, łowienie i podlewanie działają też w strumieniu; puste wiadro zbiera tylko źródła.' },
  { title: 'Chmury i woda nie zasłaniają dłoni', text: 'Obie ręce i trzymane przedmioty są renderowane po całym świecie, również po przezroczystej wodzie i chmurach. Reset głębokości przed dłońmi zachowuje kształt brył i przezroczystość ikon.' },
  { title: 'Założona zbroja jest widoczna', text: 'Hełm, napierśnik, nogawice i buty pojawiają się na awatarze multiplayer i w podglądzie plecaka. Skóra, żelazo, złoto i diament mają różne kolory; elementy poruszają się razem z ciałem i znikają po zdjęciu.' },
  { title: 'Głód z zapasem nasycenia', text: 'Zwykły marsz nie zabiera jedzenia. Sprint, pływanie, skoki, kopanie i walka naliczają wyczerpanie, które najpierw zużywa nasycenie z posiłków. Regeneracja korzysta z tego samego zapasu; stan zapisuje się również po wyjściu z gry.' },
  { title: 'Rudy bez odnawialnego XP', text: 'Odzyskanie tego samego bloku rudy nie daje doświadczenia. Dotyczy to żelaza, złota i Jedwabnego dotyku; legalne stawianie rud nadal działa. Jedwabny dotyk zachowuje też rudy kwarcu i czerwonego kamienia.' },
  { title: 'Wspólne wyrzucane przedmioty', text: 'Inni gracze widzą rzeczy wyrzucone przez Q, z ekwipunku i po śmierci; mogą je też zebrać. Nazwy, zaklęcia i zużycie zostają zachowane. Jeden przedmiot trafia do jednego plecaka, również przy jednoczesnym zbieraniu i ponowieniu połączenia.' },
  { title: 'PvP: miecze, pięści i łuki', text: 'LPM lub dotykowy przycisk ataku pozwala walczyć z graczami. Szkło i ściany zatrzymują ciosy i strzały; działają pancerz, tarcza, totem i odrzut. Creative nie otrzymuje obrażeń, a po odrodzeniu chronią cię 3 sekundy. Multiplayer nie zatrzymuje się w menu.' },
  { title: 'Woda i lawa trafiają do wiadra', text: 'PPM na płynie napełnia puste wiadro lub fiolkę. Pojedyncze wiadro zamienia się w pełne we własnym slocie, nawet gdy plecak jest pełny; nieudana wymiana nie usuwa płynu ani przedmiotu.' },
  { title: 'Druga ręka: F', text: 'Nowy slot w plecaku i na HUD. F zamienia ręce, także nad slotem ekwipunku. Pochodnia świeci obok kilofa, tarcza chroni, a totem ratuje. Zapis zachowuje przedmiot, nazwę, zaklęcia i wytrzymałość.' },
  { title: 'Szkło zatrzymuje ciosy', text: 'Ataki sprawdzają fizyczną bryłę przeszkody zamiast jej przezroczystości. Automatyczne bicie nie przechodzi przez szyby; trawa i wolne części otwartych przejść nie stają się niewidzialną ścianą.' },
  { title: 'Bez przypadkowego kopania pod nogami', text: 'Kliknięcie odświeża cel po obrocie kamery. Utrata fokusu lub anulowanie wskaźnika przerywa kopanie. Nieudana przebudowa chunka zachowuje poprzednią siatkę i ponawia próbę.' },
  { title: 'Większe osady i nowe profesje', text: 'Boczne ulice łączą więcej domów z kuźnią, biblioteką, piekarnią, domem alchemika i wieżą strażniczą. Każda parcela nadal ma lokalny fundament, bez płaskiej platformy pod całą osadą.' },
  { title: 'Skrzynie z zapasami pasującymi do miejsca', text: '5–8 różnych stosów w skrzyni: narzędzia i żelazo u kowala, książki w bibliotece, jedzenie w piekarni, składniki w alchemii. Kopalnie, kratery, świątynie i portale mają własne pule łupów; opróżnione skrzynie nie odnawiają zawartości.' },
  { title: 'Kopalnie, kratery i więcej portali', text: 'Opuszczone kopalnie ze schodami, torami, podporami i rudami. Suche i gorące kratery z bazaltem, żwirem, magmą i lawą. Częściej spotykane ruiny portali są nieaktywne. Komenda /locate kopalnia, krater lub portal podaje współrzędne bez teleportowania.' },
  { title: 'Drzwi bez blokującego progu', text: 'Wejście ze ścieżki do domu nie wymaga skakania: kolizja sprawdza rzeczywistą wysokość progu. Przytrzymany przycisk użycia nie zamknie drzwi ponownie.' },
  { title: 'Skrzynie otwierane tylko na żądanie', text: 'Wieko podnosi się po kliknięciu lub tapnięciu skrzyni i zamyka po wyjściu z jej okna. Samo podejście nie otwiera już skrzyń.' },
  { title: 'Osady dopasowane do terenu', text: 'Każdy dom ma własny poziom fundamentu. Ścieżki idą po pagórkach, bez wielkiej płaskiej platformy. Dachy ze schodów i okapami, kominy kuźni oraz piaskowcowe tarasy na pustyni.' },
  { title: 'Cztery nowe struktury', text: 'Pustynne świątynie ze skarbcem, zamszone ruiny w dżungli, chatki na palach na bagnach i zniszczone portale. Szukaj ich w nowym świecie; zapisane zmiany bloków nadal mają pierwszeństwo.' },
  {
    title: 'Skrzynia 1:1 z Minecrafta',
    text: 'Skrzynia nie jest już bryłą z trzech rozciągniętych kafelków 16 × 16. Ma prawdziwy model `ChestModel` z paczki 26.2: korpus 14 × 10 × 14 px od (1,0,1), wieko 5 px zawieszone na y = 9 i zamku wystający 1 px przed front, a wszystko czyta piksele wprost z `entity/chest/normal.png` (UV liczone jak w waniliowym `ModelPart.Cube`). Skrzynia staje przodem do gracza, łączy się w podwójną (lewa i prawa połówka z `normal_left/right.png`, wspólna klamra na środku, bez szczeliny), a wieko podnosi się, gdy podejdziesz, i opada po odejściu.',
  },
  {
    title: 'Gramy na „ziemniaku” – 30 FPS i więcej',
    text: 'Automat jakości dostał czwarty stopień („minimalny”). Gdy klatki są wolne, gra nie tylko buduje chunki rzadziej, ale przede wszystkim zmniejsza zasięg rysowania (bez kasowania świata w pamięci), obniża limit rozdzielczości i tnie cząsteczki – a mgła kończy się tam, gdzie kończą się siatki, więc horyzont nie wygląda na urwany. Nowy preset „Ziemniak” (3 chunki, rozdzielczość 0,75) jest dla sprzętu, na którym „Niskie” to za dużo. Sam mesher też przyspieszył: specjalne bryły liczy raz na typ bloku, a UV czyta z gotowej tabeli.',
  },
  {
    title: 'Klawiatura i mysz na tablecie',
    text: 'Tablet z klawiaturą albo myszką Bluetooth (albo USB) zgłasza się jako urządzenie dotykowe, więc wcześniej gra pokazywała drążek i ignorowała sprzęt. Teraz pierwszy realny ruch myszy lub klawisz gry przełącza sterowanie na komputerowe w locie, bez restartu świata – mysz działa nawet tam, gdzie przeglądarka nie pozwala przechwycić kursora (iPad), bo kamera obraca się różnicą pozycji wskaźnika. Po 15 s bez sprzętu i trzech dotknięciach ekranu gra sama wraca do drążka, a klawiatura ekranowa nigdy nie przełącza sterowania.',
  },
  {
    title: 'Owca z runem na właściwej stronie',
    text: 'Runo było doklejone pod korzeń modelu, który sam obraca się o 180°, a miało jeszcze własny obrót – razem pełne 360°. Efekt: wełniana bryła stała tyłem i zasłaniała pysk, a wełniane nogi wyrastały z tyłu głowy. Teraz wełna dziedziczy wyłącznie obrót korzenia: runo otacza tułów (spuchnięte o 1,75 px z każdej strony), głowa ma własną czapkę z wełny, a pysk jest widoczny. Model zgadza się co do piksela z waniliowym `sheep.json` z 26.1.2.',
  },
  {
    title: 'Głosy mobów 1:1 z grą',
    text: 'Każdy z 14 mobów ma własny, syntezowany głos: świnia chrząka szybkim wibratem, owca beczy wolno (9 Hz), krowa ma długie, niskie „muu”, szkielet klika kośćmi, creeper syczy szumem bez tonu, a enderman „vwuuup” z powolnym atakiem. Do tego trzy warianty – bezczynność, trafienie i śmierć – oraz własny rodzaj stąpania (miękkie łapy, twarde, kości, metal, szlam). Moby wreszcie stawiają słyszalne kroki liczone z przebytej drogi, więc stojący mob nie stuka.',
  },
  {
    title: 'Dźwięk w przestrzeni, skrzynia i metal',
    text: 'Każdy dźwięk liczy teraz odległość od uszu gracza, cichnie do zera na 16–24 blokach, przesuwa się w panoramie zależnie od obrotu kamery i ciemnieje filtrem dolnoprzepustowym, gdy źródło jest daleko – dokładnie jak waniliowe `attenuation_distance`. Skrzynia skrzypi przy otwarciu i trzaśnie przy zamknięciu (i tylko wtedy – nie przy każdym innym oknie), a żelazo, złoto, kowadło, dzwon, latarnia i tory dzwonią jak `block.metal`. Limiter na wyjściu chroni miks przed przesterowaniem, gdy kilkanaście mobów gra naraz.',
  },
  {
    title: 'Koniec podskoków na ścieżce',
    text: 'Auto-skok sprawdzał `floor(stopa + 0,05)`. Odkąd fizyka stawia stopy dokładnie na 15/16 ścieżki, ten `floor` trafiał w blok POD nogami – gracz widział przeszkodę w każdej klatce i podskakiwał bez przerwy. Nowa sonda (`autoJumpAhead`) patrzy wyłącznie na powierzchnie wyższe od stóp, pomija wszystko w zasięgu kroku 0,6 (ścieżka, grządka, płyta, łóżko, schody) i sprawdza, czy nad przeszkodą jest miejsce na głowę. Skok włącza się tylko przy prawdziwym bloku – jak w wanilii.',
  },
  {
    title: 'Koniec trzęsienia na ścieżce',
    text: 'Postać ląduje teraz na rzeczywistej powierzchni bryły, a nie na górnej krawędzi całej kratki. Ścieżka i grządka mają 15/16 bloku, więc wcześniej gracz i moby były co klatkę podnoszone o 1/16 i opadały – kamera dosłownie drgała. Teraz stopa staje dokładnie na 15/16, a wejście na płytę kończy się na 0,5 (wcześniej było 0,55 w górę i pół bloku spadania).',
  },
  {
    title: 'Golem oddaje po strzale i wybuchu',
    text: 'Każde źródło obrażeń mówi teraz, kto je zadał: strzała gracza, strzała szkieletu, TNT podpalone ogniwem i creeper. Dzięki temu żelazny golem bierze napastnika na cel także wtedy, gdy oberwie z łuku albo wybuchem, ściga go z 32 bloków i w pościgu omija drzewa i płoty, zamiast wbijać się w nie bez końca.',
  },
  {
    title: 'Płynni gracze w multiplayerze',
    text: 'Zdalny gracz nie „dogania” już ostatniego pakietu – pozycje trafiają do bufora migawek, a awatar jest rysowany w środku przedziału między dwiema z nich. Przy 4 pakietach na sekundę (serwer publiczny) ruch jest ciągły jak w Minecrafcie, obrót także jest interpolowany po krótszej drodze, a nogi i ręce animują się z faktycznej prędkości.',
  },
  {
    title: 'Żywszy ruch głowy',
    text: 'Mob patrzy na gracza nie tylko w poziomie, ale i w pionie – golem stojący nad tobą zadziera łeb, a krowa obok patrzy ci w oczy. Głowa odwraca się do 75° od tułowia (jak w wanilii), a gdy nikt nie jest blisko, mob co kilka sekund rozgląda się na boki. Naprawiony został też znak przy wypasie: owca skubiąca trawę patrzy w dół, a nie w niebo.',
  },
  {
    title: 'Drzwi z prawdziwym zawiasem',
    text: 'Drzwi mają teraz dwa modele z paczki – zawias z lewej i z prawej – i stoją po przeciwnej stronie kratki niż patrzył gracz, dokładnie jak w `DoorBlock`. Zamknięte to płyta 3/16 przy ościeżnicy, otwarte obracają się o 90° wokół zawiasu, a krawędzie dostają własne 3-pikselowe wycinki tekstury, więc nie widać już ściśniętych drzwi na boku. Otwarte skrzydło wreszcie blokuje ruch, a nie jest dziurą w ścianie.',
  },
  {
    title: 'Łóżko z dwóch bloków',
    text: 'Łóżko to stopa i wezgłowie – dwa bloki w czterech kierunkach, jak w 26.2. Materac ma 6 px grubości i wisi 3 px nad podłogą na czterech nogach 3×3 px, a każda ściana bierze własną teksturę z paczki (`red_bed_head_east`, `red_bed_foot_up`…). Stawiasz je jednym kliknięciem, głowa ląduje dalej od ciebie, a punkt odrodzenia ustawia się przy stopie.',
  },
  {
    title: 'Dźwięki jak w grze',
    text: 'Każdy efekt przechodzi teraz przez proceduralny pogłos małego pomieszczenia, a materiały mają własne barwy: rezonans i niskie „korpus” pod dłonią. Drzwi skrzypią i kłapią, łóżko szeleści po przespanej nocy, woda pluska bąbelkami, ból to dwa opadające tony, jedzenie chrupie trzy razy, a wybuch ma niski „bum” i spadający gruz. Wszystko syntezowane na bieżąco – zero plików z gry.',
  },
  {
    title: 'Skrzynia jak w Minecrafcie',
    text: 'Ostatnie duże okno bez waniliowego wyglądu: skrzynia ma teraz prawdziwy panel z `generic_54.png`, sklejony dokładnie tak, jak robi to `GenericContainerScreen` – górna część 176 × 71 i pasek ekwipunku 176 × 96. Siatka 9 × 3 leży na (8, 18), ekwipunek wraca na (8, 84), a pasek skrótów na (8, 142).',
  },
  {
    title: 'Teren za horyzontem',
    text: 'Za pełnymi chunkami rysujemy teraz tanie pasmo terenu (LOD): siatka próbkuje generator świata co 4–16 bloków i dostaje kolory biomów, cieniowanie zboczy i śnieg na szczytach. Z góry widać góry i morza setki bloków dalej – zasięg to cztery razy zasięg renderowania, a koszt to kilkanaście tysięcy trójkątów. To odpowiednik moda Distant Horizons, włączany w opcjach („Teren w oddali”).',
  },
  {
    title: 'Chunki budują się tam, gdzie patrzysz',
    text: 'Kolejka budowy sortuje chunki po odległości i kierunku patrzenia – to, co jest przed graczem, powstaje pierwsze, a to, co za plecami, poczeka. Sortowanie przelicza się dopiero po obrocie o ~0,4 rad albo co pół sekundy, więc nie zjada klatek. Efekt jest taki jak w Sodium: nowy teren pojawia się w polu widzenia, zamiast losowo wokół gracza.',
  },
  {
    title: 'Automat jakości i culling mobów',
    text: 'Automat mierzy czas klatki i po 1,5 s zwolnień sam zmniejsza budżet budowania oraz zasięg LOD, a po 3 s płynnej gry wraca do pełnej jakości – bez skoków obrazu. Moby dalej niż 48 bloków aktualizują się co 2–6 klatek (Entity Culling), z ruchem liczonym z pełnym czasem, więc nic nie zwalnia – po prostu rzadziej próbkujemy. Razem: więcej FPS przy tym samym zasięgu.',
  },
  {
    title: 'Kowadło jak w Minecrafcie',
    text: 'Prawdziwy panel `anvil.png` 176 × 166, dwa sloty wejściowe i wynik na waniliowych współrzędnych, pole nazwy na tle `text_field` (110 × 16) i koszt w poziomach pod wynikiem – zielony, gdy stać, czerwony, gdy brakuje. Zniknęły duże opisy i etykiety – zostaje to, co w grze.',
  },
  {
    title: 'Stół zaklęć, statyw i piec 1:1',
    text: 'Stół zaklęć ma trzy przyciski ofert (108 × 19) na wysokościach 13 / 32 / 51, slot przedmiotu i lazurytu. Statyw alchemiczny rysuje pęcherzyki (12 × 29) rosnące od dołu, pionowy postęp warzenia (9 × 28) i pasek paliwa (18 × 4). Piec dostał płomień (14 × 14) i strzałkę postępu (24 × 16) prosto z paczki, a wszystkie cztery okna dzielą waniliową siatkę ekwipunku 9 × 3 + pasek skrótów.',
  },
  {
    title: 'Testy i build',
    text: 'Nowa sekcja testów 2.28 sprawdza budżet klatki, kolejność budowy chunków, interwały ticków mobów, progi automatu jakości, siatkę i pierścień LOD oraz każdą współrzędną nowych okien (sloty, pole nazwy, oferty, pącherzyki, płomień). `npx tsc --noEmit`, `npm test` i `npm run build` przechodzą w całości.',
  },
  {
    title: 'Mieszkańcy przestali drżeć',
    text: 'Mieszkaniec podskakiwał przy płocie i ścianie, bo skok dokładał się w każdej klatce — teraz ma własny czas odnowienia, a sonda przeszkody sięga od krawędzi ciała (wcześniej 0,8 bloku od środka przeskakiwało płot i kod „widział” powietrze). Jak w wanilii mieszkaniec i golem w ogóle nie skaczą: po prostu zawracają, i to najwyżej raz na 0,7 s.',
  },
  {
    title: 'Koniec trzęsienia w panice',
    text: 'Po ciosie mieszkaniec dodawał losowy obrót w każdej klatce, więc model dosłownie dygotał w miejscu. Teraz kierunek ucieczki jest zapamiętany przy trafieniu, a tylko lekko faluje (sinus ±0,35 rad). Losowe obroty przy wodzie i klifie też mają czas odnowienia, a moby stojące w sobie delikatnie się rozsuwają — zamiast przenikać się modelami.',
  },
  {
    title: 'Okno handlu jak w Minecrafcie',
    text: 'Zamiast listy zielonych przycisków jest prawdziwy `MerchantScreen`: panel 276 × 166 z paczki, lista ofert 88 × 140 (7 wierszy po 20 px) z przewijaniem `scroller`, dwa sloty towaru i duży slot wyniku, strzałka i znaczek „brak towaru” (`out_of_stock`) z paczki, pasek doświadczenia mieszkańca i ekwipunek 9 × 3 + pasek skrótów na waniliowych współrzędnych.',
  },
  {
    title: 'Handel jak w grze',
    text: 'Klikasz wiersz, żeby wybrać ofertę, a dopiero slot wyniku (albo dwuklik na wierszu) wykonuje wymianę — dokładnie jak w Minecrafcie. Zostało widać zapas oferty, brak towaru zaznacza czerwony krzyżyk, a wyczerpana oferta dostaje szarą strzałkę. Panel skaluje się do 2× i zawsze mieści się na telefonie.',
  },
  {
    title: 'Koniec prześwitów w wioskach',
    text: 'Ściana sąsiada znika teraz tylko wtedy, gdy ten sąsiad naprawdę wypełnia całą kratkę. Wcześniej siatka patrzyła na samą flagę „nieprzezroczysty”, więc ścieżka i grządka o wysokości 15/16 chowały sąsiadowi pełną ścianę – nad ich krawędzią zostawała 1-pikselowa szpara i przez podłogę wioski było widać świat. Nowa tablica `CULLS` liczy faktyczny kształt bryły, a kowadło (pełna kolizja, model 12/16) też przestało zasłaniać ściany.',
  },
  {
    title: 'Grządka wie, gdzie jest woda',
    text: 'Grządka ma teraz dwa warianty jak `moisture` w Minecrafcie: suchy i nawodniony. Wystarczy woda w promieniu czterech bloków – także na skos i o poziom wyżej – żeby blok zrobił się ciemniejszy, a rośliny rosły dwa razy szybciej (9 s zamiast 18 s). Po zabraniu wody grządka wraca do suchej wersji, dokładnie jak w waniliowym `FarmBlock`.',
  },
  {
    title: 'Cios naprawdę odrzuca',
    text: 'Zombie po trafieniu odlatuje o jakieś półtora bloku i dopiero po pół sekundy wraca do pościgu – wcześniej cios tylko ujmował mu zdrowie, a mob biegł dalej, jakby nic się nie stało. Prędkość pościgu zombie spadła do 2,15 bloku/s (wanilia ~2,1–2,3), więc nie dogania gracza w pół kroku, a odrzut ma własny czas, w którym AI nie steruje ruchem.',
  },
  {
    title: 'Golem staje w obronie wioski',
    text: 'Żelazny golem reaguje teraz na potwory, które atakują mieszkańca, nawet jeśli same są od niego daleko: leci do napastnika (do 32 bloków), a nie do najbliższego zombie. Gdy ktoś go uderzy, zapamiętuje napastnika i oddaje mu ciosy. Gracz, który go sprowokuje, dostaje kontratak, a odrzucić go nie można – tak jak w wanilii (odporność na odrzut 100%).',
  },
  {
    title: 'Koniec z rękami do tyłu',
    text: 'Animacja kończyn dokłada się teraz do pozy zapisanej w modelu, a nie ją nadpisuje. Zombie znów trzyma ręce wyciągnięte do przodu: waniliowa poza zostaje, a chód tylko lekko ją kołysze. Wcześniej wpis −90° z animacji kasował ją w pierwszej klatce i ręce wędrowały za plecy.',
  },
  {
    title: 'Audyt wszystkich mobów',
    text: 'Test przechodzi po wszystkich 19 modelach i sprawdza, że głowa każdego moba patrzy w stronę ruchu, a animacja nie psuje pozy z modelu: mieszkaniec nie opuszcza złożonych rąk, pająk nie prostuje nóg, kura nie chowa skrzydeł, a golem i enderman nie dostają pozy zombie.',
  },
  {
    title: 'Piasek naprawdę spada',
    text: 'Piasek i żwir spadają całą kolumną naraz, z przyspieszeniem, chmurą kurzu i dźwiękiem. Blisko gracza widać lecące klocki, dalej materiał osiada od razu, żeby nie marnować klatek – wcześniej blok potrafił zniknąć albo przeskoczyć o kilka kratek.',
  },
  {
    title: 'Fizyka, która sprząta po sobie',
    text: 'Spadający blok niszczy po drodze pochodnie, rośliny, szyny i lilie (wypadają jako przedmioty), wypiera wodę i rani, jeśli spadnie na głowę. Wybuch uruchamia osypywanie się piasku nad wyrwą, a kolumna nad wybitym blokiem spada razem.',
  },
  {
    title: 'Przedmioty toną powoli',
    text: 'W wodzie przedmioty wyhamowują i opadają wolniej zamiast spadać jak kamień – łatwiej je złapać, gdy wpadną do jeziora albo rzeki.',
  },
  {
    title: 'Klasyczne menu wraca',
    text: 'Po 2.24 pierwszym ekranem znów jest stare, dobre menu gry: tło z paczki, poprzednie logo gry, podpis wersji i te same przyciski co wcześniej. Nic nie zostało przeprojektowane – wrócił dokładnie poprzedni wygląd.',
  },
  {
    title: 'Launcher bez przeszkadzania',
    text: 'Klient z 2.24 nie zniknął: profile, instancje światów, paczki, skórki i konsola czekają pod adresem z dopiskiem #launcher. Domyślnie się nie pokazuje, więc nie zmienia pierwszego wrażenia ani nie zabiera miejsca na telefonie.',
  },
  {
    title: 'Światy jako instancje',
    text: 'Zakładka „Światy” to menedżer instancji: tworzysz świat z własnym seedem, trybem (przetrwanie/kreatywny) i typem (normalny/płaski), a potem grasz, zmieniasz nazwę, duplikujesz, przypinasz do ulubionych lub usuwasz. Ostatni świat wraca jednym kliknięciem z ekranu Start.',
  },
  {
    title: 'Paczki, wydajność i skórki',
    text: 'Zakładka „Paczki i mody” pokazuje wbudowaną paczkę 26.2 (168 kafelków, 100 ikon, 25 skórek) i pozwala przełączać presety graficzne oraz suwaki cząsteczek i zasięgu. W „Skórkach” wybierasz jedną z 9 postaci z paczki i ustawiasz nick, a profil pamięta liczbę uruchomień.',
  },
  {
    title: 'Serwer i konsola',
    text: 'Publiczny serwer ma własną kartę z jednoklikowym dołączeniem, a konsola pokazuje dziennik launchera: etapy uruchamiania, wykryty sprzęt, zmiany ustawień i zdarzenia świata. Wszystko po polsku i czytelnie – także na telefonie.',
  },
  {
    title: 'Uczciwie o oryginale',
    text: 'Launcher uruchamia własny silnik przeglądarkowy, nie oryginalny klient Java. Nie loguje do konta Microsoft/Mojang i nie łączy się z serwerami Minecraft Java/Bedrock. Materiały są wbudowane w grę.',
  },
  {
    title: 'Moby z modeli Minecrafta 26.2',
    text: 'Modele zwierząt pochodzą teraz z waniliowej geometrii wersji 26.2: krowa ma wystający pysk i rogi w miejscu z gry, nogi krowy, świni i owcy mają lustrzane UV, zombie nosi zewnętrzną warstwę głowy, mieszkaniec dostał rond kapelusza, a ghast – dziewięć macek o prawdziwych długościach. Dzięki temu każdy piksel tekstury z paczki trafia dokładnie tam, gdzie w grze.',
  },
  {
    title: 'Warianty biomowe zwierząt',
    text: 'Krowa, świnia i kura mają po trzy wersje – umiarkowaną, ciepłą i zimną – i dostają ją przy narodzinach z biomu, jak w Minecrafcie: zimna krowa z kudłatym futrem i grubymi rogami w tundrze i górach, ciepła w sawannie, dżungli i na pustyni, a zimowa świnia i kura mają dodatkowe warstwy futra i piór.',
  },
  {
    title: 'Tarcza i wszystkie 100 ikon',
    text: 'W paczce nie ma osobnego obrazka tarczy, więc ikona powstała z przedniej ściany prawdziwej tekstury tarczy (12 × 22 px) – teraz każdy przedmiot w grze ma ikonę z paczki (100/100), a nie tylko 99.',
  },
  {
    title: 'Kolory dokładnie jak w paczce',
    text: 'Barwienie biomem dostają tylko tekstury szare, tak jak w wanilii. Kolorowe pliki – trzcina cukrowa, kwiaty i inne – pokazują teraz oryginalne barwy z paczki zamiast przyciemnionej zieleni biomu.',
  },
  {
    title: 'Testy i build',
    text: 'Nowa sekcja testów 2.23 sprawdza pysk i rogi krowy, lustrzane UV nóg, warstwy głów, rond kapelusza, dziewięć macek ghasta, warianty biomowe (model i tekstura) oraz 25 skórek mobów. `npx tsc --noEmit`, `npm test` (1859 kontroli silnika + 222 UI) i `npm run build` przechodzą w całości.',
  },
  {
    title: 'Owca wygląda jak w grze',
    text: 'Owca stała na 6-pikselowych nóżkach, a w wanilii ma 12-pikselowe (`QuadrupedEntityModel.getModelData(12)`) – teraz tułów jest na właściwej wysokości, a runo układa się w znany „puchaty” kształt z krótkimi skarpetkami na nogach. Owca co kilkanaście sekund opuszcza głowę i skubie trawę, a ostrzyżona po wypasie odrasta, zamieniając klocek trawy w ziemię, dokładnie jak `SheepEntity.eatGrass`.',
  },
  {
    title: 'Pełna paleta 16 kolorów wełny',
    text: 'Doszło 10 brakujących kolorów wełny (pomarańczowa, karmazynowa, jasnoniebieska, jasnozielona, różowa, szara, jasnoszara, turkusowa, fioletowa i brązowa) – teraz owca strzyżona i zabita oddaje wełnę dokładnie swojego koloru, a nie zawsze białą. Rozkład kolorów runa jest jak w wanilii: 83,6% białych, po 5% czarnych, szarych i jasnoszarych, 3% brązowych i 2% różowych.',
  },
  {
    title: 'Pudełka kolizji mobów 1:1',
    text: 'Każdy mob ma wymiary z waniliowych `EntityDimensions`: szkielet 0,6 × 1,99 bloku (wcześniej 0,9 × 0,9 – nie dało się trafić go w głowę), krowa 0,9 × 1,4, golem 1,4 × 2,7, pająk 1,4 × 0,9, ghast 4 × 4, a creeper ma 20 punktów zdrowia jak w grze.',
  },
  {
    title: 'Poprawione modele: pająk, szkielet, kura',
    text: 'Pająk ma odwłok na własnym zawiasie (`body1` z = 9), więc tułów siedzi z przodu, a nie w środku. Szkielet trzyma ręce wzdłuż tułowia zamiast uniesionych jak zombie, a kura ma obie nogi z prawdziwej tekstury zamiast jednej żółtej kostki.',
  },
  {
    title: 'Koniec billboardów: latarnia, dzwon i statyw',
    text: 'Latarnia to teraz waniliowy model z paczki: korpus 6×7 px, czapka 4×2 px i uchwyt z prętów (wcześniej dwie skrzyżowane ikony). Dzwon dostał kamienne słupki i drewnianą belkę z `bell_floor.json`, a samo serce dzwonu – trzy zwężające się bryły z tekstury `entity/bell/bell_body`. Statyw alchemiczny ma słupek 2×14 px i trzy ramiona podstawy z `brewing_stand.json`. Wszystkie trzy trzymają w ręce ten sam kształt co w świecie.',
  },
  {
    title: 'Bryły bloków 1:1 z Minecraftem',
    text: 'Płot ma słupek 4×16 px i dwa szczeble w stronę sąsiadów, pochodnia to dokładnie 2×10 px patyczka (na ziemi i na ścianie), skrzynia dostała prawdziwą teksturę encji z korpusem 14/16 i wiekiem, kowadło – cztery waniliowe elementy z własnym UV każdej ściany, ognisko – cztery bale w dwóch warstwach, ścieżka i grządka – 15/16 wysokości z przyciętym bokiem, a lilia to płaski liść tuż nad wodą. Szyna leży płasko na 1/16, rośliny sięgają pełnej wysokości kratki, a drabina to deska 0,3 px od ściany.',
  },
  {
    title: 'Kolizje i wchodzenie na bloki',
    text: 'Fizyka zna teraz prawdziwe pudełka: płyta to pół bloku (górna i dolna), schody – dwie bryły, płot ma 1,5 bloku wysokości, kaktus i skrzynia są węższe od kratki, łóżko ma 9/16, właz 3/16, a ścieżka 15/16. Gracz wchodzi na płytę i schodek bez skoku (krok 0,55 bloku), ale pełny blok nadal zatrzymuje – tak jak w grze.',
  },
  {
    title: 'Narzędzia, trwałości i obrażenia z wanilii',
    text: 'Drewno ma 59 użyć, kamień 131, żelazo 250, diament 1561; miecze zadają 4–7, topory 7–9, kilofy 2–5, łopaty 2,5–5,5, pięść 1. Czas kopania to 1,5 × twardość z właściwym narzędziem i 5 × bez niego (obsydian diamentowym kilofem 9,4 s). Poziomy kilofów są jak w grze: złoto, diament, szmaragd i czerwony kamień wymagają żelaza, kwarcowi wystarczy drewno.',
  },
  {
    title: 'Dropy, jedzenie i stosy',
    text: 'Bez wymaganego poziomu kilofa blok znika bez dropu (kamień gołą ręką, złoto kamiennym kilofem). Trawa daje tylko ziemię, półka – trzy książki, liście – 5% sadzonki i 0,5% jabłka, żwir – 10% krzemienia, dojrzała pszenica – 1–3 nasion. Chleb i pieczona ryba dają po 5 punktów głodu, miód 6. Puste wiadro stackuje się do 16, pełne i mikstury zajmują slot, a skórny, żelazny, złoty i diamentowy pancerz mają punkty i trwałość jak w oryginale.',
  },
  {
    title: 'Rośliny i sadzenie',
    text: 'Kaktus rośnie tylko na piasku, nie lubi sąsiadów i wyrasta do trzech bloków; lilię kładzie się wyłącznie na wodzie; pochodnia, sadzonka i lilia tracą podparcie razem z blokiem, na którym stały. Kaktus nadal rani za dotknięcie, a trzcina potrzebuje wody przy podstawie.',
  },
  {
    title: 'Testy i build',
    text: 'Nowa sekcja testów 2.21 sprawdza typy renderu, pudełka kolizji (płyty, schody, płot, ścieżka, skrzynia, kaktus, łóżko, właz), step-up na płytę, zatrzymanie przez płot i pełny blok, pełną wysokość roślin, płaską szynę, trwałości i obrażenia narzędzi, poziomy kilofów, dropy, jedzenie oraz stackowanie wiader i mikstur. `npx tsc --noEmit`, `npm test` i `npm run build` przechodzą w całości.',
  },
  {
    title: 'Słońce i księżyc bez czarnych kwadratów',
    text: 'Tekstury ciał niebieskich w paczce nie mają kanału alfa – tło jest po prostu czarne, więc w grze rysował się czarny kwadrat wokół tarczy. Teraz czerń jest kluczowana na przezroczystość przy kompilacji atlasu, a słońce i księżyc świecą addytywnie, jak w oryginale: poświata rozjaśnia niebo, a czarne piksele znikają całkowicie.',
  },
  {
    title: 'Latarnie, dzwon i drzwi przestały być czarne',
    text: 'Latarnia i dzwon były pełnymi sześcianami z tekstury, która w paczce jest atlasem UV modelu – na ścianach zostawały czarne piksele. Teraz to sprite’y z ikon przedmiotów na warstwie z wycinaniem alfa. Drzwi są cienką płytą 3/16 przy ościeżnicy (zamiast sześcianu z drzwiami na każdej ścianie), a górna połowa ma prawdziwe szyby zamiast czarnych kwadratów.',
  },
  {
    title: 'Kaktusy i łóżka z własną bryłą',
    text: 'Kaktus to teraz bryła 14/16 z kafelkiem przyciętym o przezroczysty margines – wcześniej pełny sześcian z wycinaną alfą wyglądał jak cztery krzyżujące się billboardy. Łóżko ma wysokość 9/16 i kołdrę tylko na górze, więc nie przypomina już skrzyni z czerwonym wiekiem.',
  },
  {
    title: 'Domy w wioskach jak w Minecrafcie',
    text: 'Dachy są dwuspadowe i składają się ze stopniowanych schodów z okapem, kalenicą i szczytami z desek – zamiast płaskiej płyty nad ścianami. Domy dostały podmurówkę z bruku, słupki z bali w narożnikach i przy drzwiach, okna z prawdziwego szkła, lampkę pod sufitem i latarnię na słupku przy wejściu. Studnia ma piramidalny daszek, a wnętrza są umeblowane (łóżko, skrzynia, stół, piec, kowadło).',
  },
  {
    title: 'Golem nie chodzi już jak zombie',
    text: 'Ręce wyciągnięte do przodu dostawał każdy mob z dwiema rękami – teraz tylko zombie. Żelazny golem i enderman trzymają ręce opuszczone i kołyszą nimi w chodzie. Blok trzymany w dłoni jest mniejszy (ok. 1/4 wysokości ekranu) i nie ucina się o krawędź, a woda ma waniliowy błękit oceanu zamiast szarej mgły.',
  },
  {
    title: 'Testy i build',
    text: 'Nowa sekcja testów 2.20 sprawdza przezroczyste tło słońca i księżyca, niebieski kafelek wody, warstwy i kształty latarni, dzwonu, kaktusa, łóżka i drzwi (grubość płyty 3/16, bryła kaktusa 14/16), dwuspadowy dach domu w prawdziwej wiosce oraz opuszczone ręce golema. `npx tsc --noEmit`, `npm test` i `npm run build` przechodzą w całości.',
  },
  {
    title: 'Twoja własna, niewidzialna sesja konta',
    text: 'Gracz nie jest już tylko nickiem przy wejściu: przeglądarka dostaje losowy identyfikator, zapisany lokalnie i wysyłany razem z postępem. Dzięki temu serwer pamięta, gdzie skończyłeś i co miałeś w ekwipunku – nawet jeśli zmienisz nick albo skórkę. Po powrocie wracasz dokładnie tam, gdzie wyszedłeś, z blokami, zbroją i doświadczeniem; zapis w chmurze leci co kilka sekund i jeszcze raz przy wyjściu.',
  },
  {
    title: 'Teleportacja za zgodą – /tpa',
    text: 'Gdy ktoś się zgubi, wystarczy /tpa nick. Zaproszony dostaje prośbę z dużymi przyciskami „Przyjmij” i „Odmów” (działa też dotykiem na telefonie), a po zgodzie teleportujesz się do niego – nawet do Netheru. Prośba wygasa po minucie, więc nikt nie wciągnie cię na drugi koniec świata bez twojej wiedzy.',
  },
  {
    title: 'Nowe biomy: kontynenty, góry i rzeki',
    text: 'Generowanie świata zostało przepisane od zera: kontynenty mają teraz tysiące bloków, w środku rosną góry z grzbietami, a klimat i lasy zmieniają się falami – obok siebie leżą duże, spójne krainy, a nie pojedyncze łatki. Między nimi płyną rzeki na poziomie morza, jaskinie nie otwierają już dziur na powierzchni, a każdy świat startuje z innego zakątka mapy.',
  },
  {
    title: 'Wioski jak w Minecrafcie – bez dziur i platform',
    text: 'Osady powstają tam, gdzie w oryginale: na równinach, sawannie, pustyni i tundrze, na w miarę płaskim terenie. Środek placu jest równy, a na obrzeżach grunt łagodnie wraca do naturalnego – bez wiszących platform, pionowych ścian i dziur pod domami. Wioska ma drogi, studnię, dzwon, latarnie, farmy, kuźnię, bibliotekę i pełne wyposażenie wnętrz.',
  },
  {
    title: '9 skórek gracza 1:1 jak w Minecrafcie',
    text: 'Steve, Alex, Ari, Efe, Kai, Makena, Noor, Sunny i Zuri mają prawdziwe skórki 64×64 rozłożone na ciało według waniliowego układu UV. Alex i Efe mają smukłe ręce, każda postać dostała twarz i portret do wyboru skórki, a w grze widzisz te same piksele, co w oryginale – przodem, z czapką i rękawami na swoim miejscu.',
  },
  {
    title: 'Każdy zaczyna w innym miejscu świata',
    text: 'Nowy gracz nie rodzi się na plecach kolegi: start jest losowy, ale zawsze na suchym lądzie – w promieniu od 320 do 2600 bloków od środka mapy. Świat jest duży, więc każdy może znaleźć własny kąt, a gdy ktoś się zgubi, jest /tpa i wspólne budowanie.',
  },
  {
    title: 'Moby 1:1, tekstury, bloki i ekwipunek jak w grze',
    text: 'Krowa ma łaty i różowy ryjek, owca runo, świnia plamy, creeper grymas, a 15 modeli używa waniliowych pudełek, zawiasów i układu UV – w tym golem, któremu głowa patrzy teraz tam, gdzie powinna. Serca, hotbar i głód to grafiki z paczki, chmury i deszcz mają kształty z tekstur, a kopany blok pęka w dziesięciu prawdziwych fazach pękania. Postacie graczy noszą pikselowe ubrania: tkaninę, jeans i skórę.',
  },
  {
    title: 'Serwer publiczny, pełny ekran i poziom na telefonie',
    text: 'Jeden wspólny świat z zapisem bloków w chmurze i listą komend w czacie (od /help po /tpa) – bez kodów pokoi i bez „wrong state”. Pochodnia w dłoni oświetla okolicę, pełny ekran nie przybliża kamery ani nie zasłania przycisków, panele ekwipunku i czatu przewijają się palcem (scroll), a dotykowy drążek, przyciski i auto-skok na każdy schodek działają też w poziomie. Auto-bicie wrogich mobów, ekwipunek jak w Minecrafcie (siatka 2×2, stół 3×3, 155 przepisów ze schodami, płytami, latarniami), jeden pień daje cztery deski, a cztery deski – stół rzemieślniczy.',
  },
];
