# Regelwerk

Stand: Phase 3 umgesetzt (Gebäude, Hypotheken, Schulden, Bankrott, Karten, Auktionen, Ereignisprotokoll); Handel folgt in Phase 4. Dieses Dokument ist die maßgebliche Regelquelle für die Engine. Entschiedene Fragen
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

Datenprüfung (Format): mindestens 4 Felder, eindeutige Feld-IDs, nicht leere Namen, Feld 0 ist der Start, genau
ein Start und genau ein Gefängnis, jede Gruppe wird benutzt, jedes Kartenfeld verweist auf einen bekannten Stapel.
Kaufpreis und Grundmiete sind positive ganze Zahlen. Jede Gruppe hat positive, ganzzahlige Baukosten
(`houseCost`); jedes Grundstück hat eine Mietleiter `buildRents` mit 5 positiven, streng steigenden ganzen
Zahlen, deren erster Wert über der Grundmiete liegt.

### 2.1 Standardbrett „Lindenhafen“

Eigenes Thema: die fiktive Hafenstadt Lindenhafen. 36 Felder, vier Seiten zu je 9 Feldern. Jede Seite beginnt mit
einer Ecke, dann folgen eine Dreiergruppe, ein Kartenfeld und eine Vierergruppe.

| Ecke | Index | Name           | Art        |
| ---- | ----- | -------------- | ---------- |
| 1    | 0     | Start          | `start`    |
| 2    | 9     | Stadtgefängnis | `jail`     |
| 3    | 18    | Stadtpark      | `blank`    |
| 4    | 27    | Festgenommen!  | `goToJail` |

Kartenfelder: 4 und 22 „Stadtanzeiger“, 13 und 31 „Fundbüro“ (je ein Stapel mit 16 Karten, Abschnitt 7.2).

| Gruppe (Viertel)    | Felder | Namen                                                    |
| ------------------- | ------ | -------------------------------------------------------- |
| Altstadt            | 1–3    | Gerbergasse, Kantorweg, Brunnenhof                       |
| Hafenviertel        | 5–8    | Kranufer, Speicherzeile, Lotsenplatz, Fischmarkt         |
| Gartenstadt         | 10–12  | Fliederweg, Rosenbogen, Am Gewächshaus                   |
| Universitätsviertel | 14–17  | Hörsaalgasse, Bibliotheksplatz, Mensaweg, Laborstraße    |
| Messeviertel        | 19–21  | Hallenring, Ausstellerweg, Messeturm                     |
| Bergviertel         | 23–26  | Seilbahnweg, Aussichtsplatz, Gipfelstraße, Sternwarte    |
| Bankenviertel       | 28–30  | Börsenplatz, Tresorgasse, Kontorhaus                     |
| Villenviertel       | 32–35  | Ahornhöhe, Zedernhang, Weinbergterrasse, Palais am Teich |

**Preisformel:** Die Grundstücke werden in Brettreihenfolge von 0 bis 27 durchgezählt (`k`).
Kaufpreis = 60 + 20 · k (60 bis 600 K$), Grundmiete = Kaufpreis / 10 + 4 (10 bis 64 K$). Die Formel steht
dokumentiert in der Brettdatei; die Zahlen werden daraus erzeugt. Baukosten und Mietleiter stehen in
Abschnitt 8.1.

### 2.2 Testbrett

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
- **Grundmiete:** Landet ein Spieler auf dem Grundstück eines anderen, zahlt er dem Besitzer die Miete. Ohne
  Gebäude ist das die Grundmiete; gehören dem Besitzer alle Grundstücke der Gruppe und ist keines davon mit einer
  Hypothek belastet, verdoppelt sie sich (R4). Auf eigenen Grundstücken passiert nichts.
- **Mit Gebäuden:** Die Miete steht auf der Mietleiter des Grundstücks, siehe Abschnitt 8.1.
- **Hypothek:** Ein Grundstück mit Hypothek kassiert keine Miete (Ereignis `rentWaived`).
- Wer im Gefängnis sitzt, kassiert weiter Miete.
- Kann der Spieler die Miete nicht sofort zahlen, gerät er in Schulden (Abschnitt 10).
- **Ruhefeld** (Stadtpark): keine Wirkung. Eine Topf-Variante kommt frühestens in Phase 5.
- **Kartenfelder:** der Spieler zieht eine Karte, ihre Wirkung tritt sofort ein (Abschnitt 7).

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

Es gibt keine Karten wie „nächster Bahnhof“.

### 7.2 Stapel und Ziehen

- Je Brett zwei Stapel zu 16 Karten (Lindenhafen: Stadtanzeiger und Fundbüro, Texte in eigenen Worten), in jedem
  genau ein Freibrief. Das Testbrett hat einen Stapel mit je einer Karte pro Wirkung.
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
Zielfeld, das weder ein Kartenfeld noch das Feld „Festgenommen!“ (`goToJail`) ist. `moveBy` hat eine ganze Zahl
ungleich 0 mit |steps| kleiner als die Feldanzahl, und von keinem Kartenfeld darf der Zug auf ein Kartenfeld
führen (Lindenhafen: ±9, ±18, ±27 sind verboten), damit Karten sich nie verketten. Beträge (`receive`, `pay`,
`payPerBuilding`, `payEachPlayer`, `collectFromEachPlayer`) sind positive ganze Zahlen.

## 8. Gebäude, Hypotheken, Auktionen [umgesetzt]

### 8.1 Gebäude

- **Stufen:** Stufe 1 bis 4 sind Häuser, Stufe 5 ist das Hotel. Ein Hotel kostet einen weiteren Baukostenbetrag
  und gibt die 4 Häuser an den Vorrat zurück (entschieden, Frage 18).
- **Baukosten** je Gruppe nach der Brettseite ihres ersten Feldes: Seite 1 (Felder 0–8) 50 K$, Seite 2 (9–17)
  100 K$, Seite 3 (18–26) 150 K$, Seite 4 (27–35) 200 K$. Formel: `houseCost = 50 · (⌊erstes Feld / 9⌋ + 1)`.
  Damit kosten Altstadt und Hafenviertel 50, Gartenstadt und Universitätsviertel 100, Messeviertel und Bergviertel
  150, Bankenviertel und Villenviertel 200 K$.
- **Mietleiter:** Mit Grundmiete `r = Kaufpreis / 10 + 4` zahlen die Stufen 1 bis 5 jeweils `r · 5`, `r · 15`,
  `r · 45`, `r · 62` und `r · 75`, gerundet auf volle 5 K$ (ab 2,5 aufwärts: `round5(x) = 5 · ⌊(x + 2,5) / 5⌋`).
  Beispiele: Gerbergasse (r = 10) 50 / 150 / 450 / 620 / 750; Kranufer (r = 16) 80 / 240 / 720 / 990 / 1200;
  Palais am Teich (r = 64) 320 / 960 / 2880 / 3970 / 4800 K$. Die Formel steht in der Brettdatei, die Zahlen
  werden erzeugt (entschieden, Frage 18).
- **Bauen** (`build`): Dem Spieler gehört die ganze Gruppe, kein Grundstück der Gruppe hat eine Hypothek, die
  Stufe ist unter 5, das Geld reicht für die Baukosten, und der Vorrat hat ein Haus (Stufen 0 bis 3) bzw. ein
  Hotel (Stufe 4).
- **Gleichmäßig bauen:** Gebaut wird nur auf einem Grundstück mit der niedrigsten Stufe der Gruppe, verkauft nur
  von einem mit der höchsten Stufe (Standard-Annahme zu Frage 18; änderbar).
- **Verkaufen** (`sellBuilding`): Die Bank zahlt 50 % der Baukosten je Stufe zurück (Frage 18). Aus einem Hotel
  wieder 4 Häuser zu machen braucht 4 Häuser im Vorrat, sonst `NO_SUPPLY`; ein teilweiser Rückbau ist nicht
  möglich.
- **Vorrat:** wird nicht gespeichert, sondern abgeleitet: 32 minus stehende Häuser, 12 minus stehende Hotels.
- **Wann:** Der Spieler am Zug darf in den Phasen `roll` und `end` bauen und verkaufen, auch im Gefängnis und
  zwischen Pasch-Würfen. In der Schuldenphase darf der aktuelle Schuldner nur Gebäude verkaufen und Hypotheken
  aufnehmen, auch wenn er nicht am Zug ist.

### 8.2 Hypotheken

- Eine Hypothek zahlt 50 % des Kaufpreises (`mortgage`). Der Zins beträgt `i = ⌈Wert / 10⌉`; Auslösen
  (`redeem`) kostet Wert + `i` (entschieden, Frage 19). Beispiel: Wert 30 K$, Auslösen 33 K$.
- **Offene Zinsen nach einer Übernahme** (Abschnitt 10): Das Grundstück ist in `interestDue` vermerkt. Auslösen
  kostet dann Wert + 2 · `i`; bei Lindenhafen-Werten sind das 20 %. Der Vermerk summiert sich nicht, es bleibt bei
  höchstens +20 %. Beim Auslösen verschwindet der Vermerk.
- **Gruppensperre:** Keine Hypothek, solange ein Grundstück der Gruppe Gebäude hat. Kein Bauen, solange ein
  Grundstück der Gruppe eine Hypothek hat. In der Schuldenphase kann nicht ausgelöst werden.
- Ein Grundstück mit Hypothek kassiert keine Miete.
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

## 9. Handel [Phase 4]

Noch nicht gebaut.

## 10. Schulden, Bankrott und Spielende [umgesetzt]

### 10.1 Schulden

- **Ursachen** (Frage 20): Miete (Gläubiger ist der Besitzer), die erzwungene Gefängnisgebühr (Bank), die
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
  Teilzahlung) und `declareBankruptcy` jederzeit.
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
  Zug endet in jeder Phase; ein offenes Kaufangebot verfällt (das Grundstück bleibt frei, keine Auktion), der
  nächste Spieler folgt. In der Schuldenphase geht der aktuelle Schuldner bankrott (Abschnitt 10.2, Frage 24). Bei einem Spieler im Gefängnis zählt das Überspringen nicht als Fehlversuch (entschieden, Frage 17).
- **Spieler entfernen:** `removePlayer`, dauerhaft. Sein Geld geht an die Bank, seine Grundstücke werden frei,
  Gebäude, Hypotheken und Zinsvermerke verschwinden, seine Schulden verfallen (entschieden, Frage 15; Details
  Abschnitt 10.2). War der entfernte Spieler am Zug, geht der Zug weiter. Bleiben weniger als 2 Spieler
  übrig (weder bankrott noch entfernt), endet das Spiel und der Rest gewinnt. Fehler: `UNKNOWN_PLAYER`,
  `PLAYER_REMOVED` (auch für bankrotte Spieler), `GAME_OVER`.
- **Host übergeben:** der Host-Status geht an einen anwesenden anderen Spieler.
- **Zurück zur Lobby:** nur nach Spielende; eine neue Partie kann gestartet werden.

### Fehlercodes der Engine

`NOT_YOUR_TURN`, `WRONG_PHASE` (Action passt nicht zur Zugphase oder zum Gefängnisstatus), `NOT_ENOUGH_MONEY`
(Kauf oder Gefängnisgebühr ohne genug Geld), `GAME_OVER`, `UNKNOWN_ACTION`, `UNKNOWN_BOARD`, `STALE_TURN`,
`UNKNOWN_PLAYER`, `PLAYER_REMOVED`. Neu in Phase 3: `UNKNOWN_SQUARE`, `NOT_OWNER`, `GROUP_INCOMPLETE`,
`GROUP_MORTGAGED`, `UNEVEN_BUILDING`, `MAX_LEVEL`, `NO_SUPPLY`, `NO_BUILDING`, `HAS_BUILDINGS`,
`ALREADY_MORTGAGED`, `NOT_MORTGAGED`, `BID_TOO_LOW`, `NO_JAIL_CARD`.

Bedeutung der neuen Codes: `UNKNOWN_SQUARE` (Feld unbekannt oder kein Grundstück), `NOT_OWNER` (Grundstück gehört
dem Spieler nicht), `GROUP_INCOMPLETE` (Bauen ohne ganze Gruppe), `GROUP_MORTGAGED` (Bauen bei Hypothek in der
Gruppe), `UNEVEN_BUILDING` (nicht gleichmäßig), `MAX_LEVEL` (schon Hotel), `NO_SUPPLY` (Vorrat leer),
`NO_BUILDING` (nichts zu verkaufen), `HAS_BUILDINGS` (Hypothek bei Gebäuden in der Gruppe), `ALREADY_MORTGAGED`,
`NOT_MORTGAGED`, `BID_TOO_LOW` (Gebot unter `minBid`), `NO_JAIL_CARD` (kein Freibrief gehalten oder nicht im
Gefängnis). `NOT_ENOUGH_MONEY` gilt auch für Bauen, Auslösen, `payDebt` und Gebote.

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
- Invarianten in Bot-Spielen (Testbrett, Lindenhafen, 2–6 Spieler): Geld nie negativ; Summe der Häuser und
  Hotels plus Vorrat konstant; Gebäude nur auf vollständigen Gruppen und nie auf belasteten Gruppen; Spielende
  mit genau einem Gewinner, leere Schuldenschlange und Auktion; jede Aktion des Bots ist regelkonform.

## 12. Gespeicherte Spielstände [umgesetzt]

Jeder Spielstand trägt `stateVersion`. Passt sie nicht zu `STATE_VERSION` der laufenden Version, wird der Stand
nicht geladen, der Raum wird beendet (`STATE_UNSUPPORTED`) und im UI erscheint ein Hinweis. Es gibt keine
Migration; die Datenbank darf zurückgesetzt werden.

## 13. Sichtbarkeit [umgesetzt]

Der Server sendet nie den rohen Zustand, nur `viewFor(state, playerId)`. Die Reihenfolge der Kartenstapel
(`secret.decks`) verlässt den Server nie; Clients sehen nur die Anzahl (`deckCounts`). Geld, Besitz,
Gefängnisstatus und Bankrott sind öffentlich. `allowed` im View sagt dem Betrachter, welche Actions er gerade
ausführen darf.

**Ereignisprotokoll:** Der Zustand hält die letzten 30 Ereignisse mit fortlaufender Nummer (`seq`); der View
kopiert sie. Alle Ereignisse sind öffentlich. Die Engine erzeugt nur strukturierte Ereignisse, die deutschen Texte
schreibt der Client; er zeigt etwa 8 davon. Der View enthält außerdem Gebäude, Hypotheken, `interestDue`, den
Vorrat, die Schuldenschlange, aktuelle Mieten und die Hypotheken- und Verkaufswerte je Grundstück.

## 14. Raum, Lobby, Aufräumen [umgesetzt]

Ein Raum hat einen Code, einen Host und 2–6 Plätze. Beitritt per Code oder Link, auch per QR-Code. Die Lobby
zeigt die Spieler und lässt den Host starten (ab 2 Spielern). Spieloptionen gibt es noch nicht. Räume ohne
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
  gerundet auf 5 K$ (8.1). Eine ganze Gruppe ohne Gebäude und ohne Hypothek zahlt doppelte Grundmiete (5).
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

Als Standard-Annahmen (Umsetzungsentscheidungen, vom Projektinhaber änderbar) gelten: gleichmäßiges Bauen, Vorrat
nur abgeleitet, Bau und Verkauf in den Phasen `roll` und `end`, Fortgang des Zuges nach den Schulden (10.1), kein
Zinsvermerk-Aufsummieren, Teilungsregel im gemischten Fall und Größe des Ereignisprotokolls (30 Einträge).

Offen:

26. **Hotel bei leerem Häuservorrat in der Schuldenphase**: Ein Hotel lässt sich nur verkaufen, wenn 4 Häuser im
    Vorrat liegen (kein Teilabbau, Frage 18). Hat ein Schuldner nur Hotels in einer Gruppe und der Vorrat ist leer,
    kann er weder verkaufen noch (wegen der Gruppensperre) eine Hypothek aufnehmen. Für die Prüfung auf sofortigen
    Bankrott zählt der Verkaufswert aber ohne Rücksicht auf den Vorrat; ihm bleibt dann nur `declareBankruptcy`. Soll
    das so bleiben, oder soll ein Hotel in der Schuldenphase auch ohne Häuser im Vorrat ganz an die Bank gehen (alle
    5 Stufen zum Verkaufswert)? Blockiert nichts.
