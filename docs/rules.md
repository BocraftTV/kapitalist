# Regelwerk

Stand: Phase 5b (Variante „Topf“) umgesetzt; davor beschrieben: Phase 4 (Handel, Hotelverkauf in der Schuldenphase); davor umgesetzt: Gebäude, Hypotheken, Schulden, Bankrott, Karten, Auktionen, Ereignisprotokoll, Brett mit 40 Feldern, Fähranleger, Werke, Steuerfelder. Dieses Dokument ist die maßgebliche Regelquelle für die Engine. Entschiedene Fragen
stehen in den Kapiteln; was noch offen ist, steht nummeriert in Abschnitt 15.

Kennzeichnung: **[umgesetzt]** ist gebaut. **[vorläufig]** ist eine Annahme, die gebaut ist, aber noch auf eine
Entscheidung wartet (Verweis auf die Frage). **[Phase N]** ist entschieden oder geplant, aber noch nicht gebaut.

## 1. Überblick [umgesetzt]

Rundenbasiertes Wirtschaftsspiel für 2–6 Spieler auf einem Rundbrett. Wer am Zug ist, würfelt mit zwei Würfeln,
zieht seine Figur, kauft freie Grundstücke oder zahlt Miete an deren Besitzer.

- **Ziel:** als Letzter zahlungsfähig bleiben.
- **Ende:** Sobald weniger als 2 Spieler übrig sind (weder bankrott noch vom Host entfernt), endet die Partie. Der
  verbleibende Spieler gewinnt. Ein Rundenlimit kommt erst als Variante in Phase 5.

## 2. Spielbrett [umgesetzt]

Ein Brett ist Daten (eine Datei pro Brett, mit Validierung). Feldarten:

| Art        | Bedeutung                                                                   |
| ---------- | --------------------------------------------------------------------------- |
| `start`    | Startfeld, immer Index 0, genau eines pro Brett                             |
| `property` | Grundstück mit Gruppe, Kaufpreis und Grundmiete                             |
| `card`     | Kartenfeld, verweist auf einen Kartenstapel; zieht eine Karte (Abschnitt 7) |
| `blank`    | Ruhefeld ohne Wirkung                                                       |
| `jail`     | Gefängnis; wer nur darauf zieht, ist zu Besuch; genau eines pro Brett       |
| `goToJail` | Wer hier landet, kommt sofort ins Gefängnis                                 |
| `ferry`    | Fähranleger mit Kaufpreis; Miete nach Anzahl der Anleger des Besitzers      |
| `utility`  | Werk mit Kaufpreis; Miete nach dem Wurf des Zuges                           |
| `tax`      | Steuerfeld mit festem Betrag, der an die Bank geht                          |

Datenprüfung (Format): mindestens 4 Felder, eindeutige Feld-IDs, nicht leere Namen, Feld 0 ist der Start, genau
ein Start und genau ein Gefängnis, jede Gruppe wird benutzt, jedes Kartenfeld verweist auf einen bekannten Stapel.
Preise von Fähranlegern und Werken sowie der Betrag eines Steuerfeldes sind positive ganze Zahlen; es gibt höchstens
4 Fähranleger und höchstens 2 Werke; eine Karte `moveToNearest` braucht ein Feld der genannten Art auf dem Brett.
Kaufpreis und Grundmiete sind positive ganze Zahlen. Jede Gruppe hat positive, ganzzahlige Baukosten
(`houseCost`); jedes Grundstück hat eine Mietleiter `buildRents` mit 5 positiven, streng steigenden ganzen
Zahlen, deren erster Wert über der Grundmiete liegt.

### 2.1 Standardbrett „Lindenhafen“

Eigenes Thema: die fiktive Hafenstadt Lindenhafen. 40 Felder, vier Seiten zu je 10 Feldern, mit der klassischen
Aufteilung (Entscheidung des Projektinhabers, Frage 27): Ecken auf 0, 10, 20 und 30, acht Gruppen aus 22
Grundstücken, vier Fähranleger, zwei Werke, zwei Steuerfelder und sechs Kartenfelder. Namen, Preise und Texte
sind eigene Inhalte.

| Ecke | Index | Name           | Art        |
| ---- | ----- | -------------- | ---------- |
| 1    | 0     | Start          | `start`    |
| 2    | 10    | Stadtgefängnis | `jail`     |
| 3    | 20    | Stadtpark      | `blank`    |
| 4    | 30    | Festgenommen!  | `goToJail` |

Kartenfelder: 7, 22 und 36 „Stadtanzeiger“, 2, 17 und 33 „Fundbüro“ (je ein Stapel mit 16 Karten, Abschnitt 7.2).

| Index | Name             | Art / Gruppe        | Preis K$     | Grundmiete K$ |
| ----- | ---------------- | ------------------- | ------------ | ------------- |
| 1     | Gerbergasse      | Altstadt            | 60           | 10            |
| 2     | Fundbüro         | Karte               |              |               |
| 3     | Brunnenhof       | Altstadt            | 80           | 12            |
| 4     | Hafengebühr      | Steuer              | 200 (Steuer) |               |
| 5     | Anleger Süd      | Fähranleger         | 200          | nach Anzahl   |
| 6     | Kranufer         | Hafenviertel        | 90           | 13            |
| 7     | Stadtanzeiger    | Karte               |              |               |
| 8     | Lotsenplatz      | Hafenviertel        | 110          | 15            |
| 9     | Fischmarkt       | Hafenviertel        | 120          | 16            |
| 10    | Stadtgefängnis   | Ecke                |              |               |
| 11    | Fliederweg       | Gartenstadt         | 140          | 18            |
| 12    | Kraftwerk am Kai | Werk                | 150          | nach Wurf     |
| 13    | Rosenbogen       | Gartenstadt         | 160          | 20            |
| 14    | Am Gewächshaus   | Gartenstadt         | 170          | 21            |
| 15    | Anleger West     | Fähranleger         | 200          | nach Anzahl   |
| 16    | Hörsaalgasse     | Universitätsviertel | 190          | 23            |
| 17    | Fundbüro         | Karte               |              |               |
| 18    | Bibliotheksplatz | Universitätsviertel | 210          | 25            |
| 19    | Laborstraße      | Universitätsviertel | 220          | 26            |
| 20    | Stadtpark        | Ecke                |              |               |
| 21    | Hallenring       | Messeviertel        | 240          | 28            |
| 22    | Stadtanzeiger    | Karte               |              |               |
| 23    | Ausstellerweg    | Messeviertel        | 250          | 29            |
| 24    | Messeturm        | Messeviertel        | 270          | 31            |
| 25    | Anleger Nord     | Fähranleger         | 200          | nach Anzahl   |
| 26    | Seilbahnweg      | Bergviertel         | 290          | 33            |
| 27    | Aussichtsplatz   | Bergviertel         | 300          | 34            |
| 28    | Wasserturm       | Werk                | 150          | nach Wurf     |
| 29    | Sternwarte       | Bergviertel         | 320          | 36            |
| 30    | Festgenommen!    | Ecke                |              |               |
| 31    | Börsenplatz      | Bankenviertel       | 340          | 38            |
| 32    | Tresorgasse      | Bankenviertel       | 350          | 39            |
| 33    | Fundbüro         | Karte               |              |               |
| 34    | Kontorhaus       | Bankenviertel       | 370          | 41            |
| 35    | Anleger Ost      | Fähranleger         | 200          | nach Anzahl   |
| 36    | Stadtanzeiger    | Karte               |              |               |
| 37    | Zedernhang       | Villenviertel       | 380          | 42            |
| 38    | Kurtaxe          | Steuer              | 100 (Steuer) |               |
| 39    | Palais am Teich  | Villenviertel       | 400          | 44            |

Gruppen: Altstadt (2 Grundstücke), Hafenviertel, Gartenstadt, Universitätsviertel, Messeviertel, Bergviertel und
Bankenviertel (je 3), Villenviertel (2). Die Hafengebühr (Feld 4) kostet 200 K$, die Kurtaxe (Feld 38) 100 K$.

**Preisformel:** Die 22 Grundstücke werden in Brettreihenfolge von 0 bis 21 durchgezählt (`k`).
Kaufpreis = 60 + 10 · round(34 · k / 21) (60 bis 400 K$, streng steigend), Grundmiete = Kaufpreis / 10 + 4
(10 bis 44 K$). Fähranleger kosten 200 K$, Werke 150 K$. Die Formel steht dokumentiert in der Brettdatei; die
Zahlen werden daraus erzeugt (Fragen 27 bis 33). Baukosten und Mietleiter stehen in Abschnitt 8.1.

### 2.2 Testbretter

`testhafen` (16 Felder, eine Gruppe mit zwei Grundstücken, vier Fähranleger auf 2, 5, 8 und 13, zwei Werke auf 6 und 10,
Steuerfelder auf 3 (100 K$) und 11 (3000 K$), Kartenfelder auf 7 und 15 mit einem Stapel aus je einer
Nächster-Anleger- und Nächstes-Werk-Karte) prüft Fähranleger, Werke, Steuern und Nächstes-Feld-Karten.

`testbrett` (16 Felder, „Start“, „Feld N“, Gefängnis, „Geh ins Gefängnis“, Ruhefelder, vier Gruppen, ein leerer
Stapel) bleibt für Tests. Seine Preise, Mieten und Baukosten sind von Hand gesetzt und absichtlich hart, damit Bot-Partien schnell enden;
Gruppe 2 hat bewusst günstige Häuser und eine mäßige Mietleiter, damit in Bot-Partien Schuldenphasen vorkommen.

## 3. Spielablauf [umgesetzt]

- **Startgeld:** Jeder Spieler beginnt mit 1500 K$.
- **Reihenfolge:** Beim Spielstart lost der Server die Zugreihenfolge zufällig aus (über das injizierte `Rng`).
  Der Erste der ausgelosten Reihenfolge beginnt.
- **Startfeld:** Alle Figuren beginnen auf Feld 0.
- **Würfeln ist Pflicht:** Ein Zug beginnt mit `rollDice`. `endTurn` ist erst erlaubt, wenn alle Würfe des Zuges
  gemacht und alle Entscheidungen (Kauf) getroffen sind.
- **Ziehen:** zwei Würfel mit je 1–6, neue Position `(alt + Summe) mod Feldanzahl`. Danach wirkt das Zielfeld
  (Abschnitt 5, 6).
- **Pasch** (beide Würfel gleich): Nach dem Ziehen und der Feldwirkung würfelt derselbe Spieler noch einmal. Beim
  dritten Pasch in Folge im selben Zug zieht die Figur nicht, sondern kommt direkt ins Gefängnis, und der Zug
  endet (nur noch `endTurn`). Wer durch einen Pasch aus dem Gefängnis kommt, würfelt nicht noch einmal.
- **Zugende:** `endTurn` gibt an den nächsten Spieler in der Reihenfolge weiter, der weder bankrott noch entfernt
  ist. Die Zugnummer steigt um 1.

Phasen des Zuges (`turnPhase`): `roll` (würfeln, im Gefängnis auch zahlen), `buy` (Kaufangebot offen), `end`
(nur noch Zug beenden).

## 4. Geld [umgesetzt]

- Währung „Kapital$“, abgekürzt „K$“. Nur ganze Beträge, keine Nachkommastellen. Die Anzeige stellt den Betrag
  vor das Kürzel und trennt Tausender mit Punkt: „1.500 K$“.
- **Start passieren oder betreten:** 200 K$ von der Bank. Kein Bonus fürs genaue Betreten. Wer ins Gefängnis
  geschickt wird, bekommt kein Geld, auch wenn er dabei am Start vorbeikäme.
- Geld, Besitz und Gefängnisstatus aller Spieler sind für alle sichtbar.
- Kontostände werden nie negativ. Wer eine Pflichtzahlung nicht sofort leisten kann, gerät in Schulden und muss
  Gebäude verkaufen oder Hypotheken aufnehmen; reicht auch das nicht, ist er bankrott (Abschnitt 10).

## 5. Grundstücke und Miete [umgesetzt]

- **Kauf:** Landet ein Spieler auf einem freien Grundstück, bekommt er ein Kaufangebot zum Kaufpreis. Er nimmt an
  (`buyProperty`, nur wenn sein Geld reicht) oder lehnt ab (`declineProperty`). Nach einer Ablehnung wird das
  Grundstück versteigert (Abschnitt 8.3).
- **Grundmiete:** Landet ein Spieler auf dem Grundstück eines anderen, zahlt er dem Besitzer die Miete. Auf einem
  unbebauten Grundstück ist das die Grundmiete; gehören dem Besitzer alle Grundstücke der Gruppe und ist keines davon
  mit einer Hypothek belastet, verdoppelt sie sich (R4). Das gilt auch, wenn andere Grundstücke der Gruppe bebaut sind.
  Auf eigenen Grundstücken passiert nichts.
- **Mit Gebäuden:** Die Miete steht auf der Mietleiter des Grundstücks, siehe Abschnitt 8.1.
- **Hypothek:** Ein Grundstück mit Hypothek kassiert keine Miete (Ereignis `rentWaived`).
- Wer im Gefängnis sitzt, kassiert weiter Miete.
- Kann der Spieler die Miete nicht sofort zahlen, gerät er in Schulden (Abschnitt 10).
- **Fähranleger:** Kauf, Ablehnen und Auktion wie bei Grundstücken. Die Miete richtet sich nach der Zahl der Anleger,
  die der Besitzer hält: 25 / 50 / 100 / 200 K$ für einen bis vier. Ein Anleger mit Hypothek zählt mit, kassiert aber
  nichts (Standard-Annahme, Frage 28). Es gibt keine doppelte Grundmiete und keine Gebäude.
- **Werke:** Kauf wie bei Grundstücken. Die Miete ist die Augensumme des Wurfs im laufenden Zug mal 4 (Besitzer hält
  ein Werk) oder mal 10 (beide Werke); ein Werk mit Hypothek zählt mit, kassiert aber nichts (Frage 29). Keine
  doppelte Grundmiete, keine Gebäude.
- **Steuerfelder:** Wer hier landet, zahlt den Betrag des Feldes an die Bank (Ereignis `taxPaid`). Kann er nicht
  sofort zahlen, wird eine Schuld mit Grund `tax` daraus (Abschnitt 10.1, Frage 30).
- **Ruhefeld** (Stadtpark): keine Wirkung; mit der Variante „Topf“ zahlt es den Topf aus (Abschnitt 5.1).
- **Kartenfelder:** der Spieler zieht eine Karte, ihre Wirkung tritt sofort ein (Abschnitt 7).

### 5.1 Variante „Topf“ [umgesetzt]

Lobby-Wahl des Hosts, Standard **aus** (`rules.pot`, Fragen 45 bis 48).

- **Einzahlungen** (Frage 45): Mit der Variante gehen Steuerfelder (`tax`) und die Gefängnisgebühr in den Topf statt
  an die Bank. Das gilt für die freiwillige (`payJailFee`) und die erzwungene Gebühr nach dem dritten Fehlversuch, und
  auch, wenn eine solche Schuld später in der Schuldenphase mit `payDebt` bezahlt wird. Alle anderen Zahlungen an die
  Bank (Karten, Kauf, Bauen, Zinsen, Auktionen) gehen weiter an die Bank.
- **Startbetrag** (Frage 46): Der Topf beginnt mit 0 K$ und ist nach dem Auszahlen wieder leer; die Bank legt nichts
  dazu.
- **Auszahlung** (Frage 47): Wer auf einem Ruhefeld (`blank`; Lindenhafen: Stadtpark) zum Stehen kommt, durch einen
  Wurf oder eine Karte, bekommt den ganzen Topf (Ereignis `potWon`). Passieren zählt nicht. Ist der Topf leer,
  passiert nichts und es gibt kein Ereignis.
- **Bankrott und Entfernen** (Frage 48): Geld, das dabei an die Bank geht, geht nie in den Topf, auch nicht bei einer
  Steuer- oder Gefängnisgebühr-Schuld. Der Topf bleibt unberührt.
- **Sichtbarkeit:** Der Topfbetrag steht im View aller Spieler (`pot`, ohne Variante `null`).
- Ohne Variante ändert sich nichts.
- **Ereignisse:** `taxPaid`, `jailFeePaid` und `debtPaid` tragen `toPot` (true, wenn der Bankanteil in den Topf
  ging); `potWon` (`playerId`, `square`, `amount`) meldet die Auszahlung.
- **Tests** (`pot.test.ts`): Steuer geht mit Variante in den Topf, ohne an die Bank; Auszahlung des ganzen Topfs auf
  dem Ruhefeld (Wurf und Karte), nicht beim Passieren, bei leerem Topf kein Ereignis; freiwillige und erzwungene
  Gefängnisgebühr zahlen ein; Steuerschuld in der Schuldenphase zahlt ein, Mietschuld nicht; Bankrott und
  `removePlayer` lassen den Topf unberührt; Kartenzahlungen speisen ihn nicht; `viewFor` zeigt `pot` nur mit
  Variante.

## 6. Gefängnis [umgesetzt]

- **Hinein:** Landen auf „Festgenommen!“ (`goToJail`) oder dritter Pasch in Folge. Die Figur steht dann auf dem
  Gefängnisfeld, der Zug endet. Auch die Karte „Gehe ins Gefängnis“ führt hinein (Abschnitt 7.1).
- **Nur zu Besuch:** Wer mit einem normalen Wurf auf dem Gefängnisfeld landet, sitzt nicht ein.
- **Heraus:** Wer zu Beginn seines Zuges einsitzt, hat zwei Wege:
  - **Zahlen** (`payJailFee`, nur vor dem Wurf und nur, wenn das Geld reicht): 50 K$ an die Bank, er ist frei und
    würfelt danach ganz normal (mit Pasch-Regel).
  - **Würfeln** (`rollDice`): Bei einem Pasch ist er frei und zieht mit diesem Wurf, ohne Extrawurf. Ohne Pasch
    bleibt er sitzen (ein Fehlversuch), der Zug endet. Nach dem dritten Fehlversuch muss er 50 K$ zahlen und zieht
    mit diesem Wurf. Kann er nicht zahlen, ist er bankrott gegenüber der Bank.
- Die Zahl der Fehlversuche ist sichtbar und wird beim Verlassen des Gefängnisses zurückgesetzt.

## 7. Karten [umgesetzt]

Ziel ein Kartenfeld (Feldart `card`), zieht der Spieler die oberste Karte des Stapels dieses Feldes und die Wirkung
tritt sofort ein (Frage 25). Karten sind Daten: Stapel mit je einer Karten-ID und einer Wirkung. Die deutschen
Kartentexte sind reine Anzeigedaten auf der Brettdatenseite (`<brett>.card-texts.ts`, abrufbar über
`getCardText(brettId, kartenId)`); die Regelmodule kennen sie nicht. Das Ereignis `cardDrawn` trägt die Wirkung,
der Client schreibt die Wirkungszeile selbst, Beträge stehen nur an einer Stelle.

### 7.1 Wirkungen

- `moveTo`: zieht immer vorwärts zum Zielfeld; bei Passieren oder Erreichen des Starts gibt es das Startgeld. Das
  Zielfeld wird normal behandelt (Kauf, Miete, Gebühr).
- `moveBy`: Felder vor (positiv) oder zurück (negativ). Rückwärts gibt es nie Startgeld. Das Zielfeld wird normal
  behandelt.
- `receive`: der Spieler bekommt den Betrag von der Bank.
- `pay`: der Spieler zahlt den Betrag an die Bank. Reicht das Geld nicht, entsteht eine Schuld (Abschnitt 10.1).
- `payPerBuilding`: je Haus `perHouse`, je Hotel `perHotel` an die Bank; ein Hotel zählt nur als Hotel (Standard-
  Annahme). Ohne Gebäude kostet es nichts.
- `goToJail`: der Spieler geht ins Gefängnis, ohne Startgeld (Ereignis `sentToJail`, Grund `card`).
- `jailFree` (Freibrief): bleibt beim Spieler und fehlt im Stapel, solange er ihn hält. Es gibt höchstens einen
  Freibrief je Stapel.
- `payEachPlayer`: der Spieler zahlt jedem Mitspieler den Betrag; Gläubiger sind mehrere Spieler (Abschnitt 10.2).
- `collectFromEachPlayer`: jeder Mitspieler zahlt dem Spieler den Betrag; jeder Zahler schuldet nur ihm.

- `moveToNearest`: zieht vorwärts zum nächsten Feld der Art `ferry` oder `utility`; bei Passieren des Starts gibt es das
  Startgeld (Frage 32). Beim nächsten Fähranleger zahlt der Spieler das Doppelte der Anlegermiete, sofern das Feld
  einem anderen gehört. Beim nächsten Werk würfelt er neu und zahlt das 10-Fache der neuen Augensumme (Ereignis
  `utilityDiceRolled`). Ein freies Feld darf er kaufen oder es wird versteigert; gehört es ihm selbst, passiert
  nichts.

### 7.2 Stapel und Ziehen

- Je Brett zwei Stapel zu 16 Karten (Lindenhafen: Stadtanzeiger und Fundbüro, Texte in eigenen Worten), in jedem
  genau ein Freibrief. Im Stadtanzeiger sind drei frühere Karten durch Nächstes-Feld-Karten ersetzt: zweimal „nächster
  Fähranleger“ (`sa-faehrfahrt`, `sa-hafenrundfahrt`) und einmal „nächstes Werk“ (`sa-stromausfall`); `sa-umleitung`
  geht jetzt 4 Felder zurück (Frage 32). Das Testbrett hat einen Stapel mit je einer Karte pro Wirkung.
- Gezogen wird die oberste Karte. Eine normale Karte kommt auf den Ablagestapel (im `secret`). Ist der
  Nachziehstapel leer, wird der Ablagestapel mit dem injizierten Rng gemischt (Ereignis `deckShuffled`).
- Ein gezogener Freibrief bleibt beim Spieler (Ereignis `jailCardKept`). Nach dem Einsatz kommt er unter den
  Nachziehstapel (`jailCardUsed`). `deckCounts` im View ist die Größe des Nachziehstapels; wer welche Freibriefe
  hält, ist öffentlich (Anzahl je Spieler).
- Einen Freibrief setzt der Spieler vor dem Würfeln im Gefängnis ein (Phase `roll`, Aktion `useJailCard`, Standard-
  Annahme): er ist frei und würfelt ganz normal. Falsche Phase liefert `WRONG_PHASE`; ohne Freibrief oder außerhalb des Gefängnisses `NO_JAIL_CARD`. Pro Kartenstapel darf höchstens eine Freibrief-Karte vorkommen (`validateDecks`).
- Verlässt ein Spieler das Spiel, gehen seine Freibriefe an den Gläubiger (Bankrott an einen Spieler) oder unter
  den Nachziehstapel (Bank, mehrere Gläubiger, Entfernung durch den Host).

### 7.3 Datenprüfung

Stapel haben eindeutige IDs und nicht leere Namen, Karten-IDs sind eindeutig. `moveTo` braucht ein vorhandenes
Zielfeld, das weder ein Kartenfeld noch das Feld „Festgenommen!“ (`goToJail`) ist. `moveToNearest` braucht ein Feld der genannten Art (`ferry` oder `utility`) auf dem Brett. `moveBy` hat eine ganze Zahl
ungleich 0 mit |steps| kleiner als die Feldanzahl, und von keinem Kartenfeld darf der Zug auf ein Kartenfeld
führen (Lindenhafen: verboten sind alle Schritte mit n mod 40 ∈ {3, 5, 6, 9, 10, 11, 14, 15, 16, 19, 20, 21, 24, 25, 26, 29, 30, 31, 34, 35, 37}), damit Karten sich nie verketten. Beträge (`receive`, `pay`,
`payPerBuilding`, `payEachPlayer`, `collectFromEachPlayer`) sind positive ganze Zahlen.

## 8. Gebäude, Hypotheken, Auktionen [umgesetzt]

### 8.1 Gebäude

- **Stufen:** Stufe 1 bis 4 sind Häuser, Stufe 5 ist das Hotel. Ein Hotel kostet einen weiteren Baukostenbetrag
  und gibt die 4 Häuser an den Vorrat zurück (entschieden, Frage 18).
- **Baukosten** je Gruppe nach der Brettseite ihres ersten Feldes: Seite 1 (Felder 0–9) 50 K$, Seite 2 (10–19)
  100 K$, Seite 3 (20–29) 150 K$, Seite 4 (30–39) 200 K$. Formel: `houseCost = 50 · (⌊erstes Feld / 10⌋ + 1)`.
  Damit kosten Altstadt und Hafenviertel 50, Gartenstadt und Universitätsviertel 100, Messeviertel und Bergviertel
  150, Bankenviertel und Villenviertel 200 K$.
- **Mietleiter:** Mit Grundmiete `r = Kaufpreis / 10 + 4` zahlen die Stufen 1 bis 5 jeweils `r · 5`, `r · 15`,
  `r · 45`, `r · 62` und `r · 75`, gerundet auf volle 5 K$ (ab 2,5 aufwärts: `round5(x) = 5 · ⌊(x + 2,5) / 5⌋`).
  Beispiele: Gerbergasse (r = 10) 50 / 150 / 450 / 620 / 750; Kranufer (r = 13) 65 / 195 / 585 / 805 / 975;
  Palais am Teich (r = 44) 220 / 660 / 1980 / 2730 / 3300 K$. Die Formel steht in der Brettdatei, die Zahlen
  werden erzeugt (entschieden, Frage 18).
- **Bauen** (`build`): Dem Spieler gehört die ganze Gruppe, kein Grundstück der Gruppe hat eine Hypothek, die
  Stufe ist unter 5, das Geld reicht für die Baukosten, und der Vorrat hat ein Haus (Stufen 0 bis 3) bzw. ein
  Hotel (Stufe 4).
- **Gleichmäßig bauen:** Gebaut wird nur auf einem Grundstück mit der niedrigsten Stufe der Gruppe, verkauft nur
  von einem mit der höchsten Stufe (Standard-Annahme zu Frage 18; änderbar).
- **Verkaufen** (`sellBuilding`): Die Bank zahlt 50 % der Baukosten je Stufe zurück (Frage 18). Aus einem Hotel
  wieder 4 Häuser zu machen braucht 4 Häuser im Vorrat, sonst `NO_SUPPLY`; ein teilweiser Rückbau ist nicht
  möglich.
- **Hotel in der Schuldenphase** (Frage 26, 41): Liegen dort weniger als 4 Häuser im Vorrat, wird das Hotel ganz an
  die Bank verkauft: alle 5 Stufen zu je 50 % der Baukosten (`5 · Verkaufswert`), keine Häuser zurück in den
  Vorrat, das Hotel kehrt in den Hotelvorrat zurück, die Stufe ist danach 0 (`buildingSold` mit `from` 5 und
  `level` 0). Mit mindestens 4 Häusern im Vorrat gilt der normale Rückbau auf 4 Häuser. Außerhalb der
  Schuldenphase bleibt es bei `NO_SUPPLY`. Gleichmäßiges Verkaufen gilt weiter (`UNEVEN_BUILDING`). `buildingSold`
  trägt immer `from` (Stufe vorher, 1 bis 5) und `level` (Stufe nachher, 0 bis 4).
- **Vorrat:** wird nicht gespeichert, sondern abgeleitet: 32 minus stehende Häuser, 12 minus stehende Hotels.
- **Wann:** Der Spieler am Zug darf in den Phasen `roll` und `end` bauen und verkaufen, auch im Gefängnis und
  zwischen Pasch-Würfen. In der Schuldenphase darf der aktuelle Schuldner nur Gebäude verkaufen und Hypotheken
  aufnehmen, auch wenn er nicht am Zug ist.

### 8.2 Hypotheken

- Eine Hypothek zahlt 50 % des Kaufpreises (`mortgage`). Das gilt auch für Fähranleger (Wert 100, Auslösen 110 K$) und
  Werke (Wert 75, Auslösen 83 K$; Zins aufgerundet). Der Zins beträgt `i = ⌈Wert / 10⌉`; Auslösen
  (`redeem`) kostet Wert + `i` (entschieden, Frage 19). Beispiel: Wert 30 K$, Auslösen 33 K$.
- **Offene Zinsen nach einer Übernahme** (Abschnitt 10): Das Grundstück ist in `interestDue` vermerkt. Auslösen
  kostet dann Wert + 2 · `i`; bei Lindenhafen-Werten sind das 20 %. Der Vermerk summiert sich nicht, es bleibt bei
  höchstens +20 %. Beim Auslösen verschwindet der Vermerk.
- **Gruppensperre:** Keine Hypothek, solange ein Grundstück der Gruppe Gebäude hat. Kein Bauen, solange ein
  Grundstück der Gruppe eine Hypothek hat. In der Schuldenphase kann nicht ausgelöst werden.
- Ein Grundstück mit Hypothek kassiert keine Miete. Fähranleger und Werke werden bei Bankrott, Entfernung und in der
  Auktionsschlange (8.3) wie Grundstücke behandelt (Frage 31).
- Aufnehmen darf, wer am Zug ist (Phasen `roll`, `end`) sowie der aktuelle Schuldner in der Schuldenphase; in
  `buy` und `auction` ist es `WRONG_PHASE`. Auslösen und Bauen nur in `roll` und `end`; Gebäude verkaufen in `roll`,
  `end` und `debt`, nie in `buy` oder `auction`.

### 8.3 Auktionen

Auktionen laufen rundenbasiert, ohne Zeitgrenze (Fragen 22 bis 25).

- **Start:** Lehnt der Spieler eine Kaufoption ab (`declineProperty`), wird das Feld versteigert. Ein Bankrott an
  die Bank oder an mehrere Gläubiger legt alle Grundstücke des Bankrotten in die Auktionsschlange
  (`auctionQueue`, Brettreihenfolge); sie werden nacheinander versteigert (Abschnitt 10.2). Verfällt ein Angebot
  durch Überspringen des Hosts oder durch Entfernen, startet keine Auktion.
- **Teilnehmer und Reihenfolge:** Alle verbleibenden Spieler, auch der Ablehnende und Spieler im Gefängnis. Es wird
  in Sitzreihenfolge geboten, beginnend nach dem aktiven Spieler (Standard-Annahme).
- **Gebote:** Mindestgebot 10 K$. Ein Gebot ist jede ganze Zahl ab dem Mindestgebot `max(10, Höchstgebot + 10)`
  (`minBid` im View) und höchstens das eigene Geld; zu niedrig ist `BID_TOO_LOW`, zu hoch `NOT_ENOUGH_MONEY`.
  Die 10 K$ sind der Mindestschritt, keine feste Stufung (Umsetzung zu Frage 25: der Beschluss nannte „Schritt
  10 K$“; der Spieler darf auch krumme Beträge über dem Minimum bieten). Ein Passen (`passAuction`) ist endgültig.
  Wer das nächste Mindestgebot nicht zahlen kann (Geld unter `minBid`), passt automatisch (`auctionPassed` mit
  `auto`; Standard-Annahme). Während einer Auktion
  kann niemand verkaufen oder beleihen. Am Zug ist nur der aktuelle Bieter (Phase `auction`).
- **Ende:** Bleibt einer mit dem Höchstgebot übrig, gewinnt er und zahlt an die Bank. Passen alle ohne Gebot, bleibt
  das Feld frei (`auctionEnded`, Grund `noBids`). Ist der letzte Verbleibende noch ohne Gebot, ist er am Zug (Standard-Annahme).
- **Host:** `skipTurn` lässt den aktuellen Bieter passen. Wird ein Spieler mit dem Höchstgebot entfernt, wird die
  Auktion abgebrochen (`auctionEnded`, Grund `cancelled`) und das Feld bleibt frei; war ein anderer entfernter Spieler Bieter, gilt er als gepasst.
- **Reihenfolge der Arbeit:** erst die Schuldenschlange, dann die Auktionsschlange, dann der Fortgang des Zuges des
  aktiven Spielers (Standard-Annahme).
- Fehler: `WRONG_PHASE` (keine Auktion), `NOT_YOUR_TURN` (nicht der Bieter), `BID_TOO_LOW`, `NOT_ENOUGH_MONEY`.
- Ereignisse: `auctionStarted`, `bidPlaced`, `auctionPassed`, `auctionWon`, `auctionEnded`.

## 9. Handel [umgesetzt]

Spieler tauschen untereinander Geld, Grundstücke, Anleger, Werke und Freibriefe (Fragen 34 bis 44). Handel ist eine
eigene Zugphase `trade`; Schulden, Auktionen und Zugfolge bleiben unberührt.

- **Wer und wann** (Frage 34): Anbieten darf nur der Spieler, den `actorOf(state)` liefert, in den Phasen `roll` und
  `end` sowie in der Schuldenphase (dort der aktuelle Schuldner, auch wenn er nicht am Zug ist). In `buy` und
  `auction` ist es `WRONG_PHASE`. Höchstens ein Angebot ist offen. Das Angebot merkt sich die vorherige Phase
  (`resumePhase`: `roll`, `end` oder `debt`); nach dem Schließen kehrt das Spiel dorthin zurück, alles andere
  (`doublesInTurn`, `resume`, `debts`, `auctionQueue`) bleibt unverändert.
- **Partner** (Frage 35): `partnerId` ist ein anderer Spieler, weder entfernt noch bankrott (sonst `INVALID_PARTNER`).
- **Inhalt** (Frage 36): `offer` (Anbieter an Empfänger) und `request` (Empfänger an Anbieter) bestehen je aus
  `money` (ganze K$, mindestens 0), `squares` (Feld-IDs) und `jailCards` (Anzahl der Freibriefe, ganz, mindestens 0).
  Mindestens eine Seite ist nicht leer. Ungleiche Deals und Geschenke sind erlaubt. Ein Feld darf nicht doppelt
  vorkommen und nicht auf beiden Seiten stehen. Gebäude sind nicht handelbar: Ein Grundstück ist nur handelbar, wenn
  in seiner ganzen Gruppe kein Gebäude steht; Anleger und Werke sind immer handelbar.
- **Prüfreihenfolge von `proposeTrade`:** (1) Phase, `WRONG_PHASE`; (2) Partner, `INVALID_PARTNER`; (3) Beträge,
  Doppelungen, `INVALID_TRADE`; (4) beide Seiten leer, `EMPTY_TRADE`; (5) je Feld, erst die Angebotsseite:
  kein Grundstück `UNKNOWN_SQUARE`, nicht im Besitz des Gebers `NOT_OWNER`, Gebäude in der Gruppe `HAS_BUILDINGS`;
  (6) Geld über dem eigenen Geld des Gebers, `NOT_ENOUGH_MONEY`; (7) mehr Freibriefe als gehalten, `NO_JAIL_CARD`;
  (8) Zinsen nach dem Tausch nicht zahlbar, `NOT_ENOUGH_MONEY` (Frage 43). Ein gültiges Angebot setzt `trade` mit
  fortlaufender `id` (`tradeSeq + 1`), `resumePhase` und `turnPhase = trade`.
- **Hypotheken** (Frage 37): Die Hypothek bleibt auf dem Feld. Wer ein belastetes Feld erhält, zahlt bei der Annahme
  je Feld sofort `⌈Wert · TRADE_INTEREST_PERCENT / 100⌉` an die Bank (`TRADE_INTEREST_PERCENT` = 10, in
  `rules/constants.ts`; ein Ereignis `mortgageInterestPaid` je Feld, in Brettreihenfolge). Ein vorhandener Vermerk
  `interestDue` auf einem getauschten Feld entfällt; Auslösen kostet danach den normalen Wert + 10 % (8.2). Der
  View nennt die Zinsen je Seite (`trade.interest`).
- **Freibriefe:** Sie werden nur als Anzahl gehandelt; es wandern die ersten N Karten der Liste des Gebers an die
  Liste des Empfängers.
- **Ablauf** (Frage 38): `proposeTrade` (`partnerId`, `offer`, `request`), dann `acceptTrade` oder `declineTrade`
  (jeweils mit `tradeId`) durch den Empfänger, oder `withdrawTrade` durch den Anbieter. Keine Gegenangebote. Bei
  offenem Angebot: der Anbieter darf nur `withdrawTrade`, der Empfänger nur Annehmen oder Ablehnen, jede andere
  Action der beiden ist `TRADE_PENDING`, Dritte bekommen `NOT_YOUR_TURN`. Ohne offenes Angebot sind `acceptTrade`,
  `declineTrade` und `withdrawTrade` für den Akteur `WRONG_PHASE`; Nicht-Akteure bekommen `NOT_YOUR_TURN` (die
  Akteurprüfung kommt zuerst). Passt `tradeId` nicht, ist es `STALE_TRADE`. `actorOf` liefert
  in der Phase `trade` den Empfänger.
- **Annahme** (Frage 39): Alles wird erneut geprüft (Partner, Besitz, Gebäudefreiheit, Geld, Freibriefe). Schlägt
  das fehl, ist die Action trotzdem angenommen: Das Angebot verfällt (`tradeLapsed`, Grund `invalid`), nichts wird
  bewegt, die Phase kehrt zurück. Sind nur die Zinsen nicht zahlbar, kommt `NOT_ENOUGH_MONEY` und das Angebot
  bleibt offen. Sonst werden Geld, Besitzer und Freibriefe getauscht, die Zinsen gezahlt und die Phase
  wiederhergestellt.
- **Host** (Frage 42): `skipTurn` mit offenem Angebot beendet nur das Angebot (`tradeLapsed`, Grund `skipped`); die
  Phase kehrt zurück, `turn` bleibt gleich. Entfernt der Host einen beteiligten Spieler, verfällt das Angebot zuerst
  (Grund `removed`), dann läuft das Entfernen wie gewohnt. Wird ein Unbeteiligter entfernt, bleibt das Angebot und
  die Phase `trade` offen; war er am Zug, geht der Zug nach dem Schließen weiter. Endet das Spiel, ist `trade`
  leer.
- **Bankrott** (Frage 38): Geht ein Beteiligter bankrott, verfällt das Angebot (Grund `bankrupt`). In der
  Schuldenphase löst ein angenommener Handel keine neue Prüfung aus (Frage 44).
- **Sichtbarkeit** (Frage 40): Der View enthält `trade` (`id`, `fromId`, `toId`, `offer`, `request`, `interest` mit
  den Zinsen `from` und `to`) für alle Spieler, `tradeable` (die handelbaren Felder aller Besitzer: besessene Felder in Brettreihenfolge, deren Gruppe
  gebäudefrei ist; Anleger und Werke immer) und in `allowed`: `proposeTrade` (Liste möglicher Partner, leer heißt
  nicht erlaubt), `acceptTrade`, `declineTrade` (nur Empfänger) und `withdrawTrade` (nur Anbieter).
  `allowed.acceptTrade` ist nur dann `true`, wenn die Annahme den Tausch wirklich ausführen würde (erneute Prüfung
  besteht und die Zinsen sind zahlbar); sonst `false`, während `declineTrade` `true` bleibt. `applyAction` nimmt
  `acceptTrade` auf einem ungültigen Angebot trotzdem an und lässt es verfallen (`tradeLapsed`, Grund `invalid`).
- **Ereignisse:** `tradeProposed`, `tradeAccepted`, `tradeDeclined`, `tradeWithdrawn`, `tradeLapsed` (Gründe
  `invalid`, `skipped`, `removed`, `bankrupt`), dazu `mortgageInterestPaid` für die Zinsen. Die Texte schreibt der
  Client.

## 10. Schulden, Bankrott und Spielende [umgesetzt]

### 10.1 Schulden

- **Ursachen** (Frage 20, 30): Steuerfelder (Bank, Grund `tax`), Miete (Gläubiger ist der Besitzer), die erzwungene Gefängnisgebühr (Bank), die
  Karteneffekte `pay` und `payPerBuilding` (Bank), `payEachPlayer` (jeder andere verbleibende Spieler bekommt den
  Betrag) und `collectFromEachPlayer` (jeder andere verbleibende Spieler schuldet dem aktiven Spieler den Betrag).
- **Warteschlange:** Schulden, die nicht sofort bezahlt werden können, warten in einer Schlange (`debts`, der erste
  Eintrag ist die aktuelle Schuld). Zahlen mehrere Spieler an eine Person, kommen die Zahler in Sitzreihenfolge
  nach dem aktiven Spieler dran. Wer zahlen kann, zahlt sofort. Der aktuelle Schuldner handelt auch dann, wenn er
  nicht am Zug ist (wie der Bietende in einer Auktion).
- **Eintritt:** Wird eine Schuld aktuell, vergleicht die Engine Geld plus Liquidationswert (alle Gebäude zum
  Verkaufspreis, ohne Rücksicht auf den Vorrat, plus die Hypothekenwerte der unbelasteten Grundstücke) mit dem
  Gesamtbetrag. Ist die Summe kleiner, ist der Spieler sofort bankrott. Sonst beginnt die Schuldenphase (`debt`).
- **In der Schuldenphase** (Frage 21): `sellBuilding`, `mortgage`, `payDebt` (nur der volle Gesamtbetrag, keine
  Teilzahlung) und `declareBankruptcy` jederzeit. Seit Phase 4 kann der Schuldner außerdem Handel anbieten
  (`proposeTrade`, `withdrawTrade`) und als Empfänger antworten (Abschnitt 9, Frage 44). Ein angenommener Handel
  löst keine neue Sofort-Bankrott-Prüfung aus; der Schuldner bleibt in der Schuldenphase.
- **Liquidationswert und Hotels** (Frage 26, 41): Der Liquidationswert entspricht jetzt dem, was tatsächlich
  verkauft werden kann, auch bei leerem Vorrat, weil ein Hotel in der Schuldenphase ganz an die Bank gehen darf
  (8.1).
- **Danach:** Der Zug des aktiven Spielers geht weiter. Nach Miete oder Karte würfelt er nach einem Pasch noch
  einmal, sonst folgt `end`. Nach der erzwungenen Gefängnisgebühr ist er frei und zieht mit seinem Wurf
  (Standard-Annahme).

### 10.2 Bankrott

- **An einen Spieler** (Frage 22): (1) Alle Gebäude gehen zum Verkaufspreis an die Bank, die Häuser kehren in den
  Vorrat zurück. (2) Das Geld des Schuldners plus der Verkaufserlös geht an den Gläubiger. (3) Alle Grundstücke
  gehen an den Gläubiger; Hypotheken bleiben bestehen. (4) Für jede übernommene Hypothek zahlt der Gläubiger sofort
  10 % Zins an die Bank: so viele Hypotheken wie möglich, in Brettreihenfolge; ist eine nicht bezahlbar, wird sie
  übersprungen und die folgenden werden geprüft. Für jede nicht bezahlte Hypothek wird der Zins fällig
  (`interestDue`, Abschnitt 8.2). Das erzeugt nie eine neue Schuld. (5) Freibriefkarten gehen an den Gläubiger.
- **An die Bank** (Frage 23): Das Geld geht an die Bank, Gebäude kehren in den Vorrat zurück, Hypotheken und
  `interestDue` werden gelöscht. Alle Grundstücke werden nacheinander in Brettreihenfolge versteigert; alle
  verbleibenden Spieler nehmen teil (Abschnitt 8.3). Freibriefkarten kommen unter den
  Nachziehstapel.
- **Mehrere Gläubiger** (`payEachPlayer`): Das Geld wird gleichmäßig auf die Spieler-Gläubiger verteilt (abgerundet),
  der Rest geht an die Bank. Gebäude kehren ohne Auszahlung in den Vorrat zurück, die Grundstücke werden wie bei der
  Bank versteigert. Sind die Gläubiger die Bank und genau ein Spieler (etwa weil der andere Gläubiger entfernt wurde), gilt
  dieselbe Teilungsregel: Geld an den Spieler (abgerundet, Rest an die Bank), Gebäude ohne Auszahlung in den
  Vorrat, Grundstücke in die Auktionsschlange. Ein Bankrott, bei dem das Spiel endet, löscht `resume`.
- **`collectFromEachPlayer`:** Jeder Zahler schuldet nur dem aktiven Spieler; es ist ein gewöhnlicher Bankrott an
  diesen Spieler.
- **Host entfernt einen Spieler** (Frage 15): Grundstücke werden frei, Gebäude kehren in den Vorrat zurück,
  Hypotheken und `interestDue` werden gelöscht, es gibt keine Auktion. Seine Schulden verfallen. Ist er Gläubiger,
  geht sein Anteil an die Bank. Freibriefkarten kommen unter den Nachziehstapel.
- **`skipTurn` in der Schuldenphase** (Frage 24): Der aktuelle Schuldner geht gegenüber seinen Gläubigern bankrott,
  die Schlange läuft weiter.
- **Reihenfolge der Arbeit:** erst die Schuldenschlange, dann die Auktionsschlange, dann der Fortgang des Zuges.
- **Zug nach dem Bankrott:** War der Bankrotte am Zug, beginnt der nächste Spieler; seine Auktionen laufen zuerst,
  dann würfelt er. War er nicht am Zug, laufen Schlange und Auktionen weiter, danach geht der aktive Spieler
  weiter. Bleiben weniger als 2 Spieler, endet das Spiel und nichts wird versteigert.
- Der bankrotte Spieler scheidet aus, sein Kontostand ist 0, seine Figur verschwindet vom Brett.
- Bleibt nur noch ein Spieler übrig, endet die Partie und er gewinnt (`winnerIds`, Ereignis `gameEnded`). Beim Ende
  steht `turnPhase` auf `end`; Schuldenschlange, Auktion und Auktionsschlange sind geleert, offene Fortsetzungen
  entfallen.

## 11. Host im Spiel [umgesetzt]

Der Host hat im laufenden Spiel Zusatzfunktionen:

- **Zug überspringen:** `skipTurn` mit der aktuellen Zugnummer `turn`. Ist sie veraltet, kommt `STALE_TURN`. Der
  Zug endet in jeder Phase; ein offenes Handelsangebot wird dagegen nur beendet (Abschnitt 9, Frage 42, der Zug
  bleibt); ein offenes Kaufangebot verfällt (das Grundstück bleibt frei, keine Auktion), der
  nächste Spieler folgt. In der Schuldenphase geht der aktuelle Schuldner bankrott (Abschnitt 10.2, Frage 24). Bei einem Spieler im Gefängnis zählt das Überspringen nicht als Fehlversuch (entschieden, Frage 17).
- **Spieler entfernen:** `removePlayer`, dauerhaft. Sein Geld geht an die Bank, seine Grundstücke werden frei,
  Gebäude, Hypotheken und Zinsvermerke verschwinden, seine Schulden verfallen (entschieden, Frage 15; Details
  Abschnitt 10.2). War der entfernte Spieler am Zug, geht der Zug weiter. Ein Handelsangebot, an dem er beteiligt
  ist, verfällt (Abschnitt 9); ein fremdes Angebot bleibt offen. Bleiben weniger als 2 Spieler
  übrig (weder bankrott noch entfernt), endet das Spiel und der Rest gewinnt. Fehler: `UNKNOWN_PLAYER`,
  `PLAYER_REMOVED` (auch für bankrotte Spieler), `GAME_OVER`.
- **Host übergeben:** der Host-Status geht an einen anwesenden anderen Spieler.
- **Zurück zur Lobby:** nur nach Spielende; eine neue Partie kann gestartet werden.

### Fehlercodes der Engine

`NOT_YOUR_TURN`, `WRONG_PHASE` (Action passt nicht zur Zugphase oder zum Gefängnisstatus), `NOT_ENOUGH_MONEY`
(Kauf oder Gefängnisgebühr ohne genug Geld), `GAME_OVER`, `UNKNOWN_ACTION`, `UNKNOWN_BOARD`, `STALE_TURN`,
`UNKNOWN_PLAYER`, `PLAYER_REMOVED`. Neu in Phase 3: `UNKNOWN_SQUARE`, `NOT_OWNER`, `GROUP_INCOMPLETE`,
`GROUP_MORTGAGED`, `UNEVEN_BUILDING`, `MAX_LEVEL`, `NO_SUPPLY`, `NO_BUILDING`, `HAS_BUILDINGS`,
`ALREADY_MORTGAGED`, `NOT_MORTGAGED`, `BID_TOO_LOW`, `NO_JAIL_CARD`. Phase 3b führt keine neuen Codes ein.

Bedeutung der neuen Codes: `UNKNOWN_SQUARE` (Feld unbekannt oder kein Grundstück; auch Bauen oder Verkaufen auf Fähranlegern und Werken), `NOT_OWNER` (Grundstück gehört
dem Spieler nicht), `GROUP_INCOMPLETE` (Bauen ohne ganze Gruppe), `GROUP_MORTGAGED` (Bauen bei Hypothek in der
Gruppe), `UNEVEN_BUILDING` (nicht gleichmäßig), `MAX_LEVEL` (schon Hotel), `NO_SUPPLY` (Vorrat leer),
`NO_BUILDING` (nichts zu verkaufen), `HAS_BUILDINGS` (Hypothek bei Gebäuden in der Gruppe), `ALREADY_MORTGAGED`,
`NOT_MORTGAGED`, `BID_TOO_LOW` (Gebot unter `minBid`), `NO_JAIL_CARD` (kein Freibrief gehalten oder nicht im
Gefängnis). `NOT_ENOUGH_MONEY` gilt auch für Bauen, Auslösen, `payDebt` und Gebote.

Neu in Phase 4: `TRADE_PENDING` (ein Angebot ist offen und die Action ist für diesen Beteiligten nicht erlaubt),
`INVALID_PARTNER` (Partner ist man selbst, unbekannt, entfernt oder bankrott), `INVALID_TRADE` (Betrag oder
Freibriefzahl nicht ganz und mindestens 0, Feld doppelt aufgeführt oder auf beiden Seiten), `EMPTY_TRADE` (beide
Seiten leer), `STALE_TRADE` (`tradeId` passt nicht zum offenen Angebot). `NOT_ENOUGH_MONEY`, `HAS_BUILDINGS`,
`NOT_OWNER`, `UNKNOWN_SQUARE` und `NO_JAIL_CARD` gelten auch für Angebote (Abschnitt 9).

### Testspezifikation

- Start: jeder hat 1500 K$, alle auf Feld 0, Reihenfolge ist eine Permutation der Spieler und hängt nur vom Seed
  ab.
- Start passieren: +200 K$; über „Festgenommen!“ ins Gefängnis: keine 200 K$.
- Kauf: Angebot auf freiem Grundstück, Annehmen zieht den Preis ab und setzt den Besitzer, Ablehnen lässt es frei;
  ohne genug Geld `NOT_ENOUGH_MONEY`.
- Miete: Grundmiete; volle Gruppe doppelt; eigenes Feld nichts; Besitzer im Gefängnis kassiert.
- Pasch: Extrawurf; dritter Pasch in Folge ins Gefängnis ohne Ziehen.
- Gefängnis: Zahlen vor dem Wurf; Pasch befreit ohne Extrawurf; dritter Fehlversuch zahlt und zieht; ohne Geld
  bankrott.
- Bankrott an Spieler (Geld und Besitz wandern), an die Bank (Besitz frei); Spielende mit genau einem Gewinner.
- Bot-Spiele (Seed-RNG, 2–6 Spieler, Testbrett): laufen bis zum Spielende mit genau einem Gewinner, kein
  Kontostand wird negativ, gleiche Seeds ergeben gleiche Endzustände. Auf Lindenhafen laufen Bot-Spiele mit
  Aktionsgrenze und prüfen dieselben Invarianten.
- Der Eingabezustand wird nie verändert.
- Gebäude: Bauen nur mit ganzer, unbelasteter Gruppe (`GROUP_INCOMPLETE`, `GROUP_MORTGAGED`), gleichmäßig
  (`UNEVEN_BUILDING`), Hotel nach Stufe 4 und `MAX_LEVEL` danach; Hotel gibt 4 Häuser zurück; leerer Vorrat
  `NO_SUPPLY` (Bau und Rückbau eines Hotels); Verkauf zahlt 50 % der Baukosten und nur von der höchsten Stufe;
  Vorrat bleibt 32 minus Häuser und 12 minus Hotels. Mietleiter und Baukosten der Brettdaten (Rundung auf 5 K$).
- Hypotheken: Aufnehmen zahlt 50 % des Kaufpreises, Auslösen Wert + 10 % (aufgerundet); mit Zinsvermerk Wert +
  20 %, ohne Aufsummieren; Gruppensperre in beide Richtungen (`HAS_BUILDINGS`, `GROUP_MORTGAGED`); belastete
  Grundstücke kassieren nichts (`rentWaived`) und verhindern die doppelte Grundmiete; in der Schuldenphase kein
  Auslösen.
- Zinsen nach Übernahme: der Gläubiger zahlt in Brettreihenfolge, soweit das Geld reicht; Rest wird
  `interestDue`; nie eine neue Schuld.
- Schulden: Zahlen sofort, wenn möglich; sonst Schuldenphase; Geld plus Liquidationswert zu klein ist sofort
  bankrott; nur der aktuelle Schuldner handelt, andere `NOT_YOUR_TURN`; erlaubt sind nur `sellBuilding`,
  `mortgage`, `payDebt`, `declareBankruptcy` (sonst `WRONG_PHASE`); `payDebt` nur voll (`NOT_ENOUGH_MONEY`);
  mehrere Schuldner in Sitzreihenfolge; Fortgang des Zuges nach der Schlange (nach Pasch erneut würfeln).
- Bankrott: an einen Spieler (Gebäude verkauft, Geld und Grundstücke wandern, Hypothekenzins, Freibriefe);
  an die Bank (Hypotheken gelöscht, Versteigerung aller Grundstücke in Brettreihenfolge); bei mehreren
  Gläubigern gleiche Teile abgerundet, Rest an die Bank; `collectFromEachPlayer` als Bankrott an den Aktiven;
  Bankrott eines Nicht-Aktiven lässt den Zug des Aktiven weiterlaufen; Bankrott des Aktiven gibt den Zug
  weiter; Spielende räumt Schlange und Auktionen; Host entfernt (kein Auktionsstart, Schulden verfallen).
- Karten: jede Wirkung einzeln (`moveTo` mit und ohne Start passieren, `moveBy` rückwärts ohne Startgeld,
  `receive`, `pay` mit Schuld, `payPerBuilding` mit Hotel als Hotel, `goToJail` ohne Startgeld, `payEachPlayer`
  und `collectFromEachPlayer` mit mehreren Beteiligten); Ziehen nimmt die oberste Karte, Ablage wird bei leerem
  Stapel gemischt (`deckShuffled`); Freibrief bleibt beim Spieler, fehlt im Stapel, kommt nach `useJailCard` unter
  den Stapel; Weitergabe der Freibriefe beim Bankrott; Datenprüfung (`moveBy` nie auf ein Kartenfeld); die
  Kartentexte enthalten kein `Date`, `process`, `console`; der View enthält nie `secret`.
- Auktionen: Ablehnen startet eine Auktion mit Bieter nach dem aktiven Spieler; Gebote ab `minBid`, jeder
  ganzzahlige Betrag, `BID_TOO_LOW`, `NOT_ENOUGH_MONEY`; Auto-Passen bei Geld unter `minBid`; Passen ist
  endgültig; höchster Bieter gewinnt und zahlt; alle passen ohne Gebot: Feld frei; Sieger ist der letzte
  Verbleibende; Host-Überspringen lässt den Bieter passen; Entfernen des Höchstbietenden bricht ab; nur der
  Bieter handelt; Auktionsschlange nach Bankrott läuft nacheinander, dann der Zug.
- Ereignisprotokoll: höchstens 30 Einträge, streng steigendes `seq`, jedes Ereignis besteht die Wire-Schema-
  Prüfung; `viewFor` zeigt Gebäude, Hypotheken, Vorrat, Schulden, Auktion, `jailCards` (Anzahl), Mieten,
  Konditionen und `allowed` je Betrachter.
- Fähranleger und Werke (Testbrett `testhafen`): Miete 25 / 50 / 100 / 200 nach Anzahl; Hypothek zählt mit, kassiert
  nichts; Werk 4 · bzw. 10 · Augensumme des Zuges; keine doppelte Grundmiete, kein Bauen (`UNKNOWN_SQUARE`); Kauf,
  Ablehnen, Auktion, Hypothek, Bankrott und Entfernen wie bei Grundstücken; Steuerfeld zahlt an die Bank, ohne Geld
  Schuld mit Grund `tax`; Datenprüfung (Preise, Betrag, höchstens 4 Anleger und 2 Werke, `moveToNearest` braucht ein
  Feld der Art).
- Nächstes-Feld-Karten: nächster Anleger (doppelte Miete, frei: kaufen oder versteigern, Startgeld beim Passieren des
  Starts), nächstes Werk (Neuwurf, 10-fache Augensumme, `utilityDiceRolled`); `moveBy` verkettet nie Kartenfelder auf
  Lindenhafen; Brettformat Lindenhafen (40 Felder, Preisformel, Baukosten nach Seite).
- Invarianten in Bot-Spielen (Testbrett, Lindenhafen, 2–6 Spieler): Geld nie negativ; Summe der Häuser und
  Hotels plus Vorrat konstant; Gebäude nur auf vollständigen Gruppen und nie auf belasteten Gruppen; Spielende
  mit genau einem Gewinner, leere Schuldenschlange und Auktion; jede Aktion des Bots ist regelkonform.
- Handel: jede Prüfstufe von `proposeTrade` erreicht ihren Fehlercode (`WRONG_PHASE`, `INVALID_PARTNER`,
  `INVALID_TRADE`, `EMPTY_TRADE`, `UNKNOWN_SQUARE`, `NOT_OWNER`, `HAS_BUILDINGS`, `NOT_ENOUGH_MONEY`,
  `NO_JAIL_CARD`); Geschenke, ungleiche Deals, nur Geld, nur Freibrief, Anleger und Werke; `TRADE_PENDING` für
  Anbieter und Empfänger, `NOT_YOUR_TURN` für Dritte; `STALE_TRADE` bei Annahme und Ablehnung; nach Annahme,
  Ablehnung und Zurückziehen ist die Phase wieder die vorherige und `doublesInTurn`, `resume`, `debts` und
  `auctionQueue` sind unverändert; belastete Felder zahlen `ceil(Wert · 10 %)` je Feld (`mortgageInterestPaid`),
  Hypothek bleibt, `interestDue` verschwindet, Auslösen kostet danach Wert + 10 %; nicht zahlbarer Zins bei
  Annahme `NOT_ENOUGH_MONEY` und das Angebot bleibt offen; ungültig bei Annahme verfällt mit `tradeLapsed`
  (`invalid`) ohne Bewegung; Handel in der Schuldenphase kehrt in `debt` zurück; Host `skipTurn` (Frage 42) und
  `removePlayer` (Angebot verfällt oder bleibt offen); Spielende leert `trade`; `viewFor` zeigt `trade` mit Zinsen,
  `tradeable` und `allowed` je Betrachter, nie `secret`.
- Variante „Topf“ (Fragen 45 bis 48, Abschnitt 5.1): Einzahlung durch Steuer und Gefängnisgebühr, Auszahlung auf dem
  Ruhefeld, Bankrott und Entfernen lassen den Topf unberührt, Sichtbarkeit im View.
- Hotelverkauf in der Schuldenphase (Frage 26, 41): bei weniger als 4 Häusern im Vorrat geht das Hotel ganz an die
  Bank (5 · 50 % der Baukosten, keine Häuser zurück, Hotel zurück in den Vorrat); ab 4 Häusern normaler Rückbau;
  außerhalb der Schuldenphase `NO_SUPPLY`; gleichmäßiges Verkaufen gilt; Liquidationswert und tatsächlich Verkaufbares
  stimmen überein; `buildingSold` trägt `from` (Stufe vorher) und `level` (Stufe nachher, 0 bis 4).

## 12. Gespeicherte Spielstände [umgesetzt]

Jeder Spielstand trägt `stateVersion` (aktuell `STATE_VERSION` 7). Passt sie nicht zu `STATE_VERSION` der laufenden Version, wird der Stand
nicht geladen, der Raum wird beendet (`STATE_UNSUPPORTED`) und im UI erscheint ein Hinweis. Es gibt keine
Migration; die Datenbank darf zurückgesetzt werden.

## 13. Sichtbarkeit [umgesetzt]

Neu in Phase 5b: der Topfbetrag (`pot`) ist für alle öffentlich (ohne Variante `null`).

Neu in Phase 4: `trade` (das offene Angebot samt Zinsen) und `tradeable` (Abschnitt 9) sind für alle öffentlich.

Der Server sendet nie den rohen Zustand, nur `viewFor(state, playerId)`. Die Reihenfolge der Kartenstapel
(`secret.decks`) verlässt den Server nie; Clients sehen nur die Anzahl (`deckCounts`). Geld, Besitz,
Gefängnisstatus und Bankrott sind öffentlich. `allowed` im View sagt dem Betrachter, welche Actions er gerade
ausführen darf.

**Ereignisprotokoll:** Der Zustand hält die letzten 30 Ereignisse mit fortlaufender Nummer (`seq`); der View
kopiert sie. Alle Ereignisse sind öffentlich. Die Engine erzeugt nur strukturierte Ereignisse, die deutschen Texte
schreibt der Client; er zeigt etwa 8 davon. Der View enthält außerdem Gebäude, Hypotheken, `interestDue`, den
Vorrat, die Schuldenschlange, aktuelle Mieten und die Hypotheken- und Verkaufswerte je Grundstück. Neu in Phase 3b: `rents` enthält
Grundstücke und Fähranleger (0 bei Hypothek), `ferryRents` die Staffel 25 / 50 / 100 / 200, `utilityMultipliers` die
Faktoren 4 / 10 und `utilityFactors` den aktuellen Faktor je Werk (0 bei Hypothek; Miete = Augensumme · Faktor);
`terms` gilt für alle kaufbaren Felder, mit Verkaufswert 0 bei Anlegern und Werken.

## 14. Raum, Lobby, Aufräumen [umgesetzt]

Ein Raum hat einen Code, einen Host und 2–6 Plätze. Beitritt per Code oder Link, auch per QR-Code. Die Lobby
zeigt die Spieler und lässt den Host starten (ab 2 Spielern). Der Host kann die Option „Topf“ (Abschnitt 5.1) ein- oder ausschalten; Standard ist aus. Räume ohne
Aktivität werden nach 48 Stunden gelöscht, außer es ist noch jemand verbunden.

## 15. Offene Fragen

Entschieden und in die Kapitel übernommen (Stand Phase 2): 1 Spielende nach Entfernen (Abschnitt 1, 11),
2 Reihenfolge ausgelost (3), 3 Startfeld 0 (3), 4 Würfeln ist Pflicht (3), 5 Brett Lindenhafen (2.1), 6 Ruhefeld
ohne Wirkung (5), 7 Bankrott (10), 8 Startgeld 1500 K$ (3), 9 begrenzter Häuservorrat, Zahl in Phase 3 (8),
10 Spielende (1), 11 Pasch (3), 12 Start 200 K$ (4), 13 Gefängnis (6), 14 Währung K$ (4).

Entschieden zu Beginn von Phase 3: 15 Besitz eines entfernten Spielers wird frei, sein Geld geht an die Bank (11),
16 Vorrat 32 Häuser und 12 Hotels (8), 17 Überspringen im Gefängnis zählt nicht als Fehlversuch (11).

Entschieden zu Phase 3 (Antworten des Projektinhabers, Frage 18 bis 25):

- **18 Gebäude:** Stufen 1 bis 4 Häuser, Stufe 5 Hotel (kostet einen weiteren Baukostenbetrag und gibt 4 Häuser
  zurück). Baukosten nach Brettseite 50 / 100 / 150 / 200 K$ (8.1). Mietleiter `r · 5 / 15 / 45 / 62 / 75`,
  gerundet auf 5 K$ (8.1). Ein unbebautes Grundstück zahlt doppelte Grundmiete, wenn sein Besitzer die ganze Gruppe
  besitzt und keines davon mit einer Hypothek belastet ist, auch wenn andere Grundstücke der Gruppe bebaut sind (5).
  Verkauf an die Bank zu 50 % der Baukosten; ein Hotel wird nur zu 4 Häusern zurückgebaut, wenn der Vorrat sie
  hat, sonst `NO_SUPPLY`. Gleichmäßiges Bauen und Verkaufen ist die Standard-Annahme.
- **19 Hypotheken:** 50 % des Kaufpreises, Auslösen mit 10 % Zins, aufgerundet (8.2). Offene Zinsen nach einer
  Übernahme erhöhen das Auslösen auf Wert + 2 · Zins, ohne sich aufzusummieren. Gruppensperre (8.2).
- **20 Schulden:** Ursachen Miete, Gefängnisgebühr und Karten; nicht sofort zahlbare Schulden warten in einer
  Schlange, in der Schuldenphase kann der Schuldner verkaufen, beleihen, bezahlen oder aufgeben (10.1).
- **21 Schuldenphase:** `sellBuilding`, `mortgage`, `payDebt` (nur voll) und `declareBankruptcy`; kein Auslösen.
  Ist Geld plus Liquidationswert zu klein, ist der Spieler sofort bankrott (10.1).
- **22 Bankrott an einen Spieler:** Gebäude werden verkauft, Geld und Grundstücke gehen an den Gläubiger,
  Hypotheken bleiben, der Gläubiger zahlt 10 % Zins je Hypothek, soweit sein Geld reicht, der Rest wird als
  Zinsvermerk fällig (10.2).
- **23 Bankrott an die Bank:** Gebäude zurück in den Vorrat, Hypotheken gelöscht, alle Grundstücke werden an
  alle Verbleibenden versteigert (10.2).
- **24 Host überspringt in der Schuldenphase:** Der Schuldner geht bankrott, die Schlange läuft weiter (10.2).
- **25 Mehrere Gläubiger und Karten:** Kartenwirkungen `moveTo`, `moveBy`, `receive`, `pay`, `payPerBuilding`,
  `goToJail`, `jailFree`, `payEachPlayer`, `collectFromEachPlayer`; bei mehreren Gläubigern wird das Geld gleich
  verteilt, der Rest geht an die Bank; zwei Stapel zu je 16 Karten mit je einem Freibrief; Auktionen rundenbasiert
  mit Mindestgebot 10 K$ und Schritt 10 K$. Karten stehen in Abschnitt 7, Auktionen in 8.3.

Entschieden zu Phase 3b (Brett mit 40 Feldern, Fragen 27 bis 33):

- **27 Brett:** 40 Felder mit der klassischen Aufteilung (vier Seiten zu 10, Gruppengrößen sowie Positionen von
  Anlegern, Werken, Steuern und Karten); Namen, Preise, Texte und Gestaltung bleiben eigene Inhalte (2.1).
- **28 Fähranleger:** 200 K$; Miete 25 / 50 / 100 / 200 nach Anzahl; ein Anleger mit Hypothek zählt mit und kassiert
  nichts (Standard-Annahme) (5).
- **29 Werke:** 150 K$; Faktor 4 (ein Werk) oder 10 (beide) mal die Augensumme des Wurfs im laufenden Zug (5).
- **30 Steuerfelder:** Betrag an die Bank (Hafengebühr 200, Kurtaxe 100 K$); ohne Geld Schuld mit Grund `tax` (5, 10.1).
- **31 Kauf und Besitz:** Anleger und Werke werden gekauft, versteigert, beliehen und bei Bankrott oder Entfernung
  wie Grundstücke behandelt; nie bebaubar, keine doppelte Grundmiete, keine Miete bei Hypothek (5, 8.2).
- **32 Nächstes-Feld-Karten:** `moveToNearest` mit Startgeld beim Passieren; Anleger doppelte Miete, Werk Neuwurf mit
  10-facher Augensumme; drei Stadtanzeiger-Karten ersetzt, `sa-umleitung` jetzt 4 Felder zurück (7.1, 7.2).
- **33 Preise:** Grundstücke 60 bis 400 K$ nach der Formel in 2.1; Baukosten und Mietleiter-Faktoren, Startgeld,
  Startbonus und Vorrat unverändert.

Als Standard-Annahmen (Umsetzungsentscheidungen, vom Projektinhaber änderbar) gelten: gleichmäßiges Bauen, Vorrat
nur abgeleitet, Bau und Verkauf in den Phasen `roll` und `end`, Fortgang des Zuges nach den Schulden (10.1), kein
Zinsvermerk-Aufsummieren, Teilungsregel im gemischten Fall und Größe des Ereignisprotokolls (30 Einträge).

Entschieden zu Phase 4 (Handel und Hotelverkauf, Fragen 26 sowie 34 bis 44):

- **26 Hotel in der Schuldenphase:** Ein Hotel darf in der Schuldenphase auch bei knappem Häuservorrat verkauft
  werden (präzisiert durch 41). Es geht ganz an die Bank: alle 5 Stufen zu je 50 % der Baukosten, keine Häuser
  zurück, das Hotel kehrt in den Hotelvorrat zurück. Außerhalb der Schuldenphase bleibt `NO_SUPPLY`. Gleichmäßiges
  Verkaufen gilt weiter (8.1).
- **34 Anbieten:** Nur der Spieler, den `actorOf(state)` liefert, in den Phasen `roll` und `end` sowie in der
  Schuldenphase (dort der aktuelle Schuldner). Während einer Auktion gibt es keinen Handel. Höchstens ein offenes
  Angebot im Spiel (9).
- **35 Partner:** Genau ein anderer, noch nicht ausgeschiedener Spieler (9).
- **36 Inhalt:** Auf beiden Seiten beliebig Geld (ganze K$, mindestens 0, höchstens das eigene Geld), Grundstücke,
  Anleger, Werke und Freibriefe; mindestens eine Seite ist nicht leer. Ungleiche Deals und Geschenke sind erlaubt.
  Gebäude sind nicht handelbar: Ein Grundstück ist nur handelbar, wenn seine ganze Gruppe gebäudefrei ist (9).
- **37 Hypotheken im Handel:** Wer ein belastetes Feld erhält, zahlt bei der Annahme sofort 10 % Zins (aufgerundet
  wie in 8.2) an die Bank. Danach gilt fürs Auslösen der normale Wert + 10 %, ohne Zinsvermerk. Kann eine Seite die
  Zinsen nach dem Tausch nicht zahlen, wird die Annahme mit `NOT_ENOUGH_MONEY` abgelehnt (9).
- **38 Ablauf:** `proposeTrade`, dann `acceptTrade` oder `declineTrade` des Empfängers; der Anbieter kann
  `withdrawTrade`. Keine Gegenangebote. Solange das Angebot offen ist, antwortet nur der Empfänger und der Anbieter
  darf nur zurückziehen; andere Actions der beiden ergeben `TRADE_PENDING`. `skipTurn` des Hosts bricht ein offenes
  Angebot ab. Wird ein beteiligter Spieler entfernt oder geht bankrott, verfällt das Angebot (9, 11).
- **39 Gültigkeit:** Bei der Annahme wird alles erneut geprüft (Besitz, Geld, Gebäudefreiheit); ist etwas ungültig,
  verfällt das Angebot mit einem Ereignis (9).
- **40 Sichtbarkeit:** Ein offenes Angebot steht im View aller Spieler; Angebot, Annahme, Ablehnung, Zurückziehen und
  Verfall erscheinen als Ereignisse im Protokoll, die Texte schreibt der Client (9, 13).
- **41 Wann das ganze Hotel verkauft wird:** In der Schuldenphase gilt der Verkauf des ganzen Hotels immer dann, wenn
  im Häuservorrat weniger als 4 Häuser liegen. Liegen mindestens 4 im Vorrat, gilt der normale Rückbau auf 4 Häuser
  (8.1).
- **42 Host überspringt bei offenem Angebot:** `skipTurn` beendet nur das Angebot (`tradeLapsed`, Grund `skipped`),
  die Phase kehrt zurück, der Zug wird nicht übersprungen und `turn` bleibt gleich. Erst ein zweites `skipTurn`
  wirkt wie gewohnt (9, 11).
- **43 Zinsprüfung beim Anbieten:** Schon `proposeTrade` prüft, ob die Zinsen nach dem Tausch bezahlbar wären, und
  lehnt sonst mit `NOT_ENOUGH_MONEY` ab; die Annahme prüft erneut (9).
- **44 Handel in der Schuldenphase:** Handel ist dort erlaubt, auch Geschenke. Nach einem angenommenen Handel gibt es
  keine neue Sofort-Bankrott-Prüfung; der Schuldner bleibt in der Schuldenphase. Das erlaubt, vor einem Bankrott
  Werte zu verschenken (9, 10.1).

Entschieden zu Phase 5b (Variante „Topf“, Fragen 45 bis 48, Abschnitt 5.1):

- **45 Einzahlungen:** Steuerfelder und Gefängnisgebühr (freiwillig, erzwungen, auch als später bezahlte Schuld) gehen
  in den Topf; alle anderen Zahlungen an die Bank nicht.
- **46 Startbetrag:** 0 K$, kein Sockel, auch nicht nach dem Auszahlen.
- **47 Auszahlung:** nur beim Landen auf dem Ruhefeld (Wurf oder Karte) der ganze Topf; Passieren zählt nicht.
- **48 Bankrott und Entfernen:** Geld an die Bank bleibt bei der Bank, der Topf bleibt unberührt.

Als Standard-Annahmen gelten: jedes Ruhefeld (`blank`) zahlt aus, bei leerem Topf kein Ereignis.

Entschieden nach Phase 5b (Grundmiete, Frage 49):

- **49 Doppelte Grundmiete:** Ein unbebautes Grundstück zahlt doppelte Grundmiete, wenn sein Besitzer die ganze Gruppe
  besitzt und keines der Grundstücke dieser Gruppe mit einer Hypothek belastet ist. Gebäude auf anderen Grundstücken
  derselben Gruppe ändern daran nichts (5).

Offen: keine.
