# Regelwerk

Stand: Phase 1. Es gibt noch keine echten Spielregeln. Dieses Dokument beschreibt das Datenmodell, das
Platzhalterspiel und alles, was bereits umgesetzt ist. Jede Regelentscheidung steht als nummerierte Frage in
Abschnitt 15. Es wird nichts erfunden: Beträge, Zahlenwerte und Sonderregeln fehlen absichtlich.

Kennzeichnung: **[umgesetzt]** ist gebaut. **[Platzhalter Phase 1]** ist eine vorläufige Annahme, die nur das
Grundgerüst trägt und durch die Antwort auf die genannte Frage ersetzt wird.

## 1. Überblick

Rundenbasiertes Wirtschaftsspiel für 2–6 Spieler auf einem Rundbrett. Man würfelt, zieht eine Spielfigur über
das Brett und führt reihum Züge aus.

- Ziel: offen, siehe Frage 10.
- Ende: offen, siehe Frage 10.

## 2. Spielbrett

Das Brett ist Daten (eine Datei pro Brett, mit Validierung). Feldarten:

| Art        | Bedeutung                                          |
| ---------- | -------------------------------------------------- |
| `start`    | Startfeld, immer Index 0, genau eines pro Brett    |
| `property` | Grundstück, gehört zu genau einer Gruppe           |
| `card`     | Kartenfeld, verweist auf einen Kartenstapel (Deck) |
| `blank`    | Leeres Feld ohne Wirkung (Ruhefeld)                |

Ein Brett hat mindestens 4 Felder, eindeutige Feld-IDs, nicht leere Namen, Gruppen (jede wird benutzt) und
Kartenstapel (jedes Kartenfeld verweist auf einen bekannten Stapel). Preise und Mieten sind nicht Teil des
Modells, weil die Regeln offen sind.

Das Platzhalterbrett `testbrett` hat 16 Felder mit den Namen „Start“ und „Feld N“, vier Gruppen und einen
leeren Kartenstapel. Es dient nur Tests und dem Grundgerüst. Thema, Feldnamen und Feldanzahl: Frage 5.

## 3. Spielablauf [Platzhalter Phase 1]

Gilt nur, bis die Fragen 1–4 und 11 entschieden sind.

- Reihenfolge: Sitzreihenfolge der Lobby. Der Platz 0 (der Host) beginnt. Keine Auslosung (Frage 2).
- Alle Figuren stehen am Anfang auf Feld 0, „Start“ (Frage 3).
- `rollDice`: zwei Würfel mit je 1–6, Summe `sum`. Neue Position `to = (from + sum) mod Feldanzahl`.
  Der Wurf wird gespeichert (`lastRoll`, fortlaufende `seq`).
- `endTurn` ist nur nach dem Wurf erlaubt, pro Zug gibt es genau einen Wurf (Frage 4).
- Danach ist der nächste nicht entfernte Spieler in der Reihenfolge dran; die Zugnummer steigt um 1.
- Keine Pasch-Regel (Frage 11), kein Geld (Frage 8), keine Wirkung der Felder.

Fehlercodes: `NOT_YOUR_TURN`, `WRONG_PHASE`, `GAME_OVER`, `UNKNOWN_ACTION`, `UNKNOWN_BOARD`.

## 4. Geld

Offen, siehe Fragen 8 und 14.

## 5. Grundstücke und Miete

Offen, siehe Fragen 5, 12 und 9.

## 6. Gefängnis

Offen, siehe Frage 13.

## 7. Karten

Das Datenmodell existiert (Stapel mit Karten, Karteneffekte `moveTo` und `moveBy`). Die Effekte werden nicht
ausgeführt. Offen, siehe Fragen 5 und 13.

Datenprüfung (Format, keine Spielregel): Stapel haben eindeutige IDs und nicht leere Namen, Karten-IDs sind
eindeutig. `moveTo` braucht ein vorhandenes Zielfeld; bei `moveBy` ist `steps` eine ganze Zahl ungleich 0 mit
|steps| kleiner als die Feldanzahl.

## 8. Häuser, Hypotheken, Auktionen

Offen, siehe Frage 9.

## 9. Handel

Offen, siehe Frage 7.

## 10. Bankrott und Spielende

Offen, siehe Fragen 7 und 10.

## 11. Host im Spiel [umgesetzt: Phase 1]

Der Host hat im laufenden Spiel Zusatzfunktionen:

- **Zug überspringen:** `skipTurn` mit der aktuellen Zugnummer `turn`. Ist sie veraltet, kommt `STALE_TURN`.
  Der Zug endet, egal ob schon gewürfelt wurde; der nächste Spieler folgt.
- **Spieler entfernen:** `removePlayer`, dauerhaft. War der entfernte Spieler am Zug, geht der Zug weiter. Bleiben
  weniger als 2 nicht entfernte Spieler, endet das Spiel: der verbleibende Spieler steht in `winnerIds`
  **[Platzhalter Phase 1, Frage 1]**. Fehler: `UNKNOWN_PLAYER`, `PLAYER_REMOVED`, `GAME_OVER`.
- **Host übergeben:** der Host-Status geht an einen anwesenden anderen Spieler.
- **Zurück zur Lobby:** nur nach Spielende; eine neue Partie kann gestartet werden.

### Testspezifikation §3 und §11

- Würfe `[3,4]` von Feld 0 ergeben Feld 7; von Feld 14 mit `[1,2]` ergibt sich Feld 1 (Umlauf).
- `seq` des Wurfs steigt je Wurf um 1; `lastRoll` bleibt über den Zugwechsel erhalten.
- Falscher Spieler: `NOT_YOUR_TURN`. Zweiter Wurf: `WRONG_PHASE`. `endTurn` vor dem Wurf: `WRONG_PHASE`.
- `endTurn` gibt an den nächsten nicht entfernten Spieler weiter und überspringt entfernte.
- Nach Spielende: `GAME_OVER`. Unbekannte Action: `UNKNOWN_ACTION`. Der Eingabezustand wird nie verändert.
- Überspringen mit veralteter Zugnummer: `STALE_TURN`; vor und nach dem Wurf möglich.
- Entfernen eines inaktiven und des aktiven Spielers; Entfernen bis auf einen: `winnerIds` gesetzt.
- Bot-Spiele (Seed-RNG, 2–6 Spieler): jede Action angenommen, Positionen im Bereich, aktiver Spieler nie
  entfernt, gleiche Seeds ergeben gleiche Endzustände.

## 12. Gespeicherte Spielstände [umgesetzt]

Jeder Spielstand trägt `stateVersion`. Passt sie nicht zu `STATE_VERSION` der laufenden Version, wird der Stand
nicht geladen, der Raum wird beendet (`STATE_UNSUPPORTED`) und im UI erscheint ein Hinweis. Es gibt keine
Migration; die Datenbank darf zurückgesetzt werden.

## 13. Sichtbarkeit [umgesetzt]

Der Server sendet nie den rohen Zustand, nur `viewFor(state, playerId)`. Die Reihenfolge der Kartenstapel
(`secret.decks`) verlässt den Server nie; Clients sehen nur die Anzahl (`deckCounts`). `allowed` im View sagt
dem Betrachter, welche Actions er gerade ausführen darf.

## 14. Raum, Lobby, Aufräumen [umgesetzt]

Ein Raum hat einen Code, einen Host und 2–6 Plätze. Beitritt per Code oder Link, auch per QR-Code. Die Lobby
zeigt die Spieler und lässt den Host starten (ab 2 Spielern). Spieloptionen gibt es noch nicht. Räume ohne
Aktivität werden nach 48 Stunden gelöscht, außer es ist noch jemand verbunden.

## 15. Offene Fragen

Nichts davon blockiert Phase 1. Die Fragen 1–4 sind Platzhalter, die das Grundgerüst vorläufig festlegt.

1. **Spielende nach Entfernen von Spielern** [Platzhalter Phase 1]: Mit weniger als 2 nicht entfernten Spielern
   endet das Spiel, der Rest gewinnt. Soll das so bleiben? Blockiert: Host-Funktion „Entfernen“ (Abschnitt 11).
2. **Reihenfolge und Startspieler** [Platzhalter Phase 1]: Sitzreihenfolge, Platz 0 beginnt, keine Auslosung.
   Oder ausgewürfelt? Blockiert: Spielstart.
3. **Startposition** [Platzhalter Phase 1]: Alle Figuren beginnen auf Feld 0. Blockiert: Spielstart.
4. **Würfeln vor Zugende** [Platzhalter Phase 1]: Ein Wurf pro Zug, `endTurn` nur danach. Blockiert: Zugablauf.
5. **Brett-Thema, Feldnamen, Feldanzahl und Straßen-/Platznamen:** Welches Thema hat das Brett (eigene Inhalte,
   nichts aus bestehenden Spielen), wie heißen Felder, Gruppen und Kartenstapel, wie viele Felder gibt es?
   Blockiert: echtes Brett, Phase 2.
6. **Verhalten des Ruhefelds in der Ecke** (kostenlose Pause): Passiert dort nichts, oder gibt es einen Bonus
   oder eine Sammlung? Blockiert: Feldwirkungen, Phase 2.
7. **Bankrott:** Gehen die Werte an den Gläubiger-Spieler oder an die Bank? Wie wird bei mehreren Gläubigern
   verfahren? Blockiert: Bankrott, Phase 2.
8. **Startgeld:** Wie viel Geld hat jeder Spieler am Anfang? Blockiert: Geld, Phase 2.
9. **Knappheit von Häusern und Hotels:** Gibt es einen begrenzten Vorrat? Wie viele? Blockiert: Bauen, Phase 3.
10. **Spielende:** Letzter zahlungsfähiger Spieler, Zeit- oder Rundenlimit oder etwas anderes? Blockiert:
    Siegbedingung, Phase 2.
11. **Pasch:** Noch einmal würfeln? Was passiert bei drei Paschs hintereinander? Blockiert: Zugablauf, Phase 2.
12. **Start passieren oder betreten:** Welcher Betrag, gibt es beim Betreten mehr? Blockiert: Geld, Phase 2.
13. **Gefängnis:** Wie kommt man hinein und heraus, kann man zahlen, gibt es Karten, wie wird gewürfelt?
    Blockiert: Gefängnis, Phase 2.
14. **Geldeinheit und Währungsname:** Wie heißt die Währung, in welchen Einheiten wird gerechnet? Blockiert:
    Geld und UI-Texte, Phase 2.
