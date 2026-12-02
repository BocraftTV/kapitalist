# Regelwerk

Stand: Phase 2 (Kernspiel). Dieses Dokument ist die maßgebliche Regelquelle für die Engine. Entschiedene Fragen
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

| Art        | Bedeutung                                                             |
| ---------- | --------------------------------------------------------------------- |
| `start`    | Startfeld, immer Index 0, genau eines pro Brett                       |
| `property` | Grundstück mit Gruppe, Kaufpreis und Grundmiete                       |
| `card`     | Kartenfeld, verweist auf einen Kartenstapel; in Phase 2 ohne Wirkung  |
| `blank`    | Ruhefeld ohne Wirkung                                                 |
| `jail`     | Gefängnis; wer nur darauf zieht, ist zu Besuch; genau eines pro Brett |
| `goToJail` | Wer hier landet, kommt sofort ins Gefängnis                           |

Datenprüfung (Format): mindestens 4 Felder, eindeutige Feld-IDs, nicht leere Namen, Feld 0 ist der Start, genau
ein Start und genau ein Gefängnis, jede Gruppe wird benutzt, jedes Kartenfeld verweist auf einen bekannten Stapel.
Kaufpreis und Grundmiete sind positive ganze Zahlen.

### 2.1 Standardbrett „Lindenhafen“

Eigenes Thema: die fiktive Hafenstadt Lindenhafen. 36 Felder, vier Seiten zu je 9 Feldern. Jede Seite beginnt mit
einer Ecke, dann folgen eine Dreiergruppe, ein Kartenfeld und eine Vierergruppe.

| Ecke | Index | Name           | Art        |
| ---- | ----- | -------------- | ---------- |
| 1    | 0     | Start          | `start`    |
| 2    | 9     | Stadtgefängnis | `jail`     |
| 3    | 18    | Stadtpark      | `blank`    |
| 4    | 27    | Festgenommen!  | `goToJail` |

Kartenfelder: 4 und 22 „Stadtanzeiger“, 13 und 31 „Fundbüro“ (beide Stapel in Phase 2 leer).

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
dokumentiert in der Brettdatei; die Zahlen werden daraus erzeugt.

### 2.2 Testbrett

`testbrett` (16 Felder, „Start“, „Feld N“, Gefängnis, „Geh ins Gefängnis“, Ruhefelder, vier Gruppen, ein leerer
Stapel) bleibt für Tests. Seine Preise und Mieten sind absichtlich hoch, damit Bot-Partien schnell enden.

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
- Kontostände werden nie negativ: wer nicht zahlen kann, ist bankrott (Abschnitt 10).

## 5. Grundstücke und Miete [umgesetzt]

- **Kauf:** Landet ein Spieler auf einem freien Grundstück, bekommt er ein Kaufangebot zum Kaufpreis. Er nimmt an
  (`buyProperty`, nur wenn sein Geld reicht) oder lehnt ab (`declineProperty`). Abgelehnt bleibt das Grundstück
  frei; eine Auktion gibt es erst in Phase 3.
- **Miete:** Landet ein Spieler auf dem Grundstück eines anderen, zahlt er dem Besitzer die Grundmiete. Gehören
  dem Besitzer alle Grundstücke der Gruppe, verdoppelt sich die Miete. Auf eigenen Grundstücken passiert nichts.
- Wer im Gefängnis sitzt, kassiert weiter Miete.
- Kann der Spieler die Miete nicht zahlen, ist er sofort bankrott gegenüber dem Besitzer (Abschnitt 10).
- **Ruhefeld** (Stadtpark): keine Wirkung. Eine Topf-Variante kommt frühestens in Phase 5.
- **Kartenfelder:** in Phase 2 ohne Wirkung; Karteneffekte kommen in Phase 3.

## 6. Gefängnis [umgesetzt]

- **Hinein:** Landen auf „Festgenommen!“ (`goToJail`) oder dritter Pasch in Folge. Die Figur steht dann auf dem
  Gefängnisfeld, der Zug endet. Karten, die ins Gefängnis schicken, kommen in Phase 3.
- **Nur zu Besuch:** Wer mit einem normalen Wurf auf dem Gefängnisfeld landet, sitzt nicht ein.
- **Heraus:** Wer zu Beginn seines Zuges einsitzt, hat zwei Wege:
  - **Zahlen** (`payJailFee`, nur vor dem Wurf und nur, wenn das Geld reicht): 50 K$ an die Bank, er ist frei und
    würfelt danach ganz normal (mit Pasch-Regel).
  - **Würfeln** (`rollDice`): Bei einem Pasch ist er frei und zieht mit diesem Wurf, ohne Extrawurf. Ohne Pasch
    bleibt er sitzen (ein Fehlversuch), der Zug endet. Nach dem dritten Fehlversuch muss er 50 K$ zahlen und zieht
    mit diesem Wurf. Kann er nicht zahlen, ist er bankrott gegenüber der Bank.
- Die Zahl der Fehlversuche ist sichtbar und wird beim Verlassen des Gefängnisses zurückgesetzt.

## 7. Karten [Phase 3]

Das Datenmodell existiert (Stapel mit Karten, Karteneffekte `moveTo` und `moveBy`). Die Effekte werden noch nicht
ausgeführt; die Stapel der Bretter sind leer.

Datenprüfung (Format): Stapel haben eindeutige IDs und nicht leere Namen, Karten-IDs sind eindeutig. `moveTo`
braucht ein vorhandenes Zielfeld; bei `moveBy` ist `steps` eine ganze Zahl ungleich 0 mit |steps| kleiner als
die Feldanzahl.

## 8. Häuser, Hypotheken, Auktionen [Phase 3]

- Häuser und Hotels haben einen begrenzten Vorrat; die Zahl wird in Phase 3 festgelegt.
- Hypotheken und der Verkauf von Besitz zur Schuldentilgung kommen in Phase 3. Bis dahin ist ein Spieler, der eine
  Zahlung nicht leisten kann, sofort bankrott.

## 9. Handel [Phase 4]

Noch nicht gebaut.

## 10. Bankrott und Spielende [umgesetzt]

- Ein Spieler ist bankrott, sobald er eine Pflichtzahlung (Miete, Gefängnisgebühr nach dem dritten Fehlversuch)
  nicht voll leisten kann.
- **Schulden bei einem Spieler (Miete):** Sein gesamtes Restgeld und alle seine Grundstücke gehen an diesen
  Spieler.
- **Schulden bei der Bank:** Sein Restgeld geht an die Bank, seine Grundstücke werden wieder frei (eine Auktion
  gibt es erst in Phase 3).
- Der bankrotte Spieler scheidet aus, sein Kontostand ist 0, seine Figur verschwindet vom Brett. War er am Zug,
  ist der nächste Spieler dran.
- Bleibt danach nur noch ein Spieler übrig, endet die Partie und er gewinnt (`winnerIds`).

## 11. Host im Spiel [umgesetzt]

Der Host hat im laufenden Spiel Zusatzfunktionen:

- **Zug überspringen:** `skipTurn` mit der aktuellen Zugnummer `turn`. Ist sie veraltet, kommt `STALE_TURN`. Der
  Zug endet in jeder Phase; ein offenes Kaufangebot verfällt (das Grundstück bleibt frei), der nächste Spieler
  folgt. Bei einem Spieler im Gefängnis zählt das Überspringen nicht als Fehlversuch **[vorläufig, Frage 17]**.
- **Spieler entfernen:** `removePlayer`, dauerhaft. Sein Geld geht an die Bank, seine Grundstücke werden frei
  **[vorläufig, Frage 15]**. War der entfernte Spieler am Zug, geht der Zug weiter. Bleiben weniger als 2 Spieler
  übrig (weder bankrott noch entfernt), endet das Spiel und der Rest gewinnt. Fehler: `UNKNOWN_PLAYER`,
  `PLAYER_REMOVED` (auch für bankrotte Spieler), `GAME_OVER`.
- **Host übergeben:** der Host-Status geht an einen anwesenden anderen Spieler.
- **Zurück zur Lobby:** nur nach Spielende; eine neue Partie kann gestartet werden.

### Fehlercodes der Engine

`NOT_YOUR_TURN`, `WRONG_PHASE` (Action passt nicht zur Zugphase oder zum Gefängnisstatus), `NOT_ENOUGH_MONEY`
(Kauf oder Gefängnisgebühr ohne genug Geld), `GAME_OVER`, `UNKNOWN_ACTION`, `UNKNOWN_BOARD`, `STALE_TURN`,
`UNKNOWN_PLAYER`, `PLAYER_REMOVED`.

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

## 12. Gespeicherte Spielstände [umgesetzt]

Jeder Spielstand trägt `stateVersion`. Passt sie nicht zu `STATE_VERSION` der laufenden Version, wird der Stand
nicht geladen, der Raum wird beendet (`STATE_UNSUPPORTED`) und im UI erscheint ein Hinweis. Es gibt keine
Migration; die Datenbank darf zurückgesetzt werden.

## 13. Sichtbarkeit [umgesetzt]

Der Server sendet nie den rohen Zustand, nur `viewFor(state, playerId)`. Die Reihenfolge der Kartenstapel
(`secret.decks`) verlässt den Server nie; Clients sehen nur die Anzahl (`deckCounts`). Geld, Besitz,
Gefängnisstatus und Bankrott sind öffentlich. `allowed` im View sagt dem Betrachter, welche Actions er gerade
ausführen darf.

## 14. Raum, Lobby, Aufräumen [umgesetzt]

Ein Raum hat einen Code, einen Host und 2–6 Plätze. Beitritt per Code oder Link, auch per QR-Code. Die Lobby
zeigt die Spieler und lässt den Host starten (ab 2 Spielern). Spieloptionen gibt es noch nicht. Räume ohne
Aktivität werden nach 48 Stunden gelöscht, außer es ist noch jemand verbunden.

## 15. Offene Fragen

Entschieden und in die Kapitel übernommen (Stand Phase 2): 1 Spielende nach Entfernen (Abschnitt 1, 11),
2 Reihenfolge ausgelost (3), 3 Startfeld 0 (3), 4 Würfeln ist Pflicht (3), 5 Brett Lindenhafen (2.1), 6 Ruhefeld
ohne Wirkung (5), 7 Bankrott (10), 8 Startgeld 1500 K$ (3), 9 begrenzter Häuservorrat, Zahl in Phase 3 (8),
10 Spielende (1), 11 Pasch (3), 12 Start 200 K$ (4), 13 Gefängnis (6), 14 Währung K$ (4).

Offen:

15. **Besitz eines vom Host entfernten Spielers** [vorläufig]: Sein Geld geht an die Bank, seine Grundstücke
    werden frei (wie ein Bankrott gegenüber der Bank). Soll das so bleiben? Blockiert nichts.
16. **Zahl der Häuser und Hotels im Vorrat** (Frage 9, Teil 2): Blockiert: Bauen, Phase 3.
17. **Überspringen eines Spielers im Gefängnis** [vorläufig]: Ein `skipTurn` des Hosts lässt die Zahl der
    Fehlversuche unverändert. Ein ständig übersprungener Spieler käme so nie heraus. Soll das Überspringen als
    Fehlversuch zählen? Blockiert nichts.
