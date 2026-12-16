# Protokoll

Schemas (zod) liegen in `packages/shared/src` (`http.ts`, `ws.ts`, `view.ts`) und sind die maßgebliche Quelle.
Alle Antworten tragen den Header `X-Robots-Tag: noindex`. Der Server sendet nie den rohen Spielzustand,
nur `RoomView`-Snapshots, gebaut mit `viewFor`.

## Raum-ID

6 Zeichen aus `ABCDEFGHJKMNPQRSTUVWXYZ23456789`. Eingaben werden normalisiert (trimmen, Großbuchstaben,
`-` und Leerzeichen entfernen). Anzeige als `K7M-2XQ`, URL `/r/K7M2XQ`.

## HTTP

Fehlerformat: `{ "error": { "code": "BAD_CREATE_CODE", "message": "Wrong create code." } }`.
Codes: `VALIDATION` 400, `BAD_CREATE_CODE` 403, `ROOM_NOT_FOUND` 404, `NOT_FOUND` 404,
`ROOM_NOT_JOINABLE` 409, `ROOM_FULL` 409, `NAME_TAKEN` 409, `RATE_LIMITED` 429, `INTERNAL` 500.

Rate-Limit-Schlüssel gelten pro IPv4-Adresse; IPv6-Adressen werden pro `/64`-Präfix zusammengefasst.
IPv4-mapped-IPv6-Adressen zählen als die entsprechende IPv4-Adresse.

HTTP-Antworten enthalten eine Content-Security-Policy mit Same-Origin-Quellen, `frame-ancestors 'none'` und
`base-uri 'none'` (Inline-Styles und `data:`-Bilder sind erlaubt), `X-Frame-Options: DENY`,
`X-Content-Type-Options: nosniff` und `Referrer-Policy: no-referrer`.

### `GET /healthz`

```json
{ "ok": true }
```

### `POST /api/rooms`

```json
{ "createCode": "<KAPITALIST_CREATE_CODE>", "hostName": "Anna" }
```

`201`:

```json
{ "roomId": "K7M2XQ", "playerId": "6f1c…", "playerToken": "q3b…(43 Zeichen base64url)" }
```

Der Erstell-Code wird per SHA-256 + `timingSafeEqual` geprüft. Nur falsche Codes zählen für das Rate-Limit
(5 in 10 Minuten pro Rate-Limit-Schlüssel).

### `POST /api/rooms/:id/join`

```json
{ "name": "Ben" }
```

`200`: `{ "playerId": "…", "playerToken": "…" }`. Nur im Status `lobby`, höchstens 6 Spieler, Name 1–16
Unicode-Codepunkte (nach Trimmen und NFC-Normalisierung), im Raum eindeutig (Groß-/Kleinschreibung egal).
Steuerzeichen und Formatzeichen (`Cc`/`Cf`) sind nicht erlaubt, außer U+200D (ZWJ) für zusammengesetzte Emoji;
Variation-Selectoren sind nur in Emoji-Sequenzen erlaubt. Nur unbekannte Räume zählen für das Rate-Limit
(30 Fehlversuche in 10 Minuten pro Rate-Limit-Schlüssel, gemeinsam mit fehlgeschlagenem `hello`; Timeouts zählen nicht).

### Sonstige GET-Anfragen

Nicht-API-Pfade ohne Dateiendung liefern `index.html` (SPA-Fallback), z. B. `/r/K7M2XQ`.

## WebSocket `/ws`

JSON-Nachrichten, höchstens 16 KB. Das Token steht nie in der URL.

### Client → Server

```json
{ "type": "hello", "roomId": "K7M2XQ", "token": "<playerToken>" }
{ "type": "start" }
{ "type": "host", "reqId": "h1", "action": { "type": "skipTurn", "turn": 12 } }
{ "type": "host", "reqId": "h2", "action": { "type": "removePlayer", "playerId": "9a2e…" } }
{ "type": "host", "reqId": "h3", "action": { "type": "transferHost", "playerId": "9a2e…" } }
{ "type": "backToLobby" }
{ "type": "action", "reqId": "c1", "action": { "type": "rollDice" } }
{ "type": "action", "reqId": "c2", "action": { "type": "endTurn" } }
{ "type": "action", "reqId": "c3", "action": { "type": "buyProperty" } }
{ "type": "action", "reqId": "c4", "action": { "type": "declineProperty" } }
{ "type": "action", "reqId": "c5", "action": { "type": "payJailFee" } }
{ "type": "action", "reqId": "c6", "action": { "type": "build", "squareId": "kranufer" } }
{ "type": "action", "reqId": "c7", "action": { "type": "sellBuilding", "squareId": "kranufer" } }
{ "type": "action", "reqId": "c8", "action": { "type": "mortgage", "squareId": "kranufer" } }
{ "type": "action", "reqId": "c9", "action": { "type": "redeem", "squareId": "kranufer" } }
{ "type": "action", "reqId": "c10", "action": { "type": "payDebt" } }
{ "type": "action", "reqId": "c11", "action": { "type": "declareBankruptcy" } }
{ "type": "action", "reqId": "c12", "action": { "type": "bid", "amount": 120 } }
{ "type": "action", "reqId": "c13", "action": { "type": "passAuction" } }
{ "type": "action", "reqId": "c14", "action": { "type": "useJailCard" } }
{ "type": "action", "reqId": "c15", "action": { "type": "proposeTrade", "partnerId": "9a2e…",
  "offer": { "money": 100, "squares": ["kranufer"], "jailCards": 0 },
  "request": { "money": 0, "squares": ["hafenstrasse"], "jailCards": 1 } } }
{ "type": "action", "reqId": "c16", "action": { "type": "acceptTrade", "tradeId": 4 } }
{ "type": "action", "reqId": "c17", "action": { "type": "declineTrade", "tradeId": 4 } }
{ "type": "action", "reqId": "c18", "action": { "type": "withdrawTrade" } }
```

- `hello` muss die erste Nachricht sein und binnen 5 s eintreffen. Bei Timeout oder ungültiger erster Nachricht
  schließt der Server mit Code 4005; bei falschem Token/Raum mit Code 4001. Fehler im Server während der Anmeldung
  schließen mit Code 1011.
- Nach erfolgreichem `hello` gilt pro authentifizierter Verbindung ein Token-Bucket-Limit von 20 Nachrichten pro
  Sekunde mit einem Burst von 20 Nachrichten. Bei Überschreitung sendet der Server `RATE_LIMITED` und schließt
  mit Code 4003.
- `start`: nur Host, nur in der Lobby, ab 2 Spielern (`NOT_HOST`, `NOT_IN_LOBBY`, `NOT_ENOUGH_PLAYERS`,
  `START_FAILED`).
- `settings`: nur Host, nur in der Lobby, mindestens ein Einstellungsfeld. Die Felder stehen direkt in
  der Nachricht (`{ "type": "settings", "pot": true }`); aktuell gibt es `pot` (Boolean, Variante „Topf“, Standard
  `false`). Eine `settings`-Nachricht ohne Feld oder mit unbekanntem Feld ist `BAD_MESSAGE`. Der Server kopiert die
  Wahl beim Start in `rules` des Spiels.
- `action`: `rollDice` (würfeln und ziehen), `buyProperty` und `declineProperty` (Angebot für das Feld, auf dem
  man steht, annehmen oder ablehnen; nur in Phase `buy`), `payJailFee` (Gefängnisgebühr vor dem Wurf zahlen; nur
  im Gefängnis in Phase `roll`) und `endTurn` (Zug beenden, nur in Phase `end`). `reqId` ist optional
  und wird in Fehlern zurückgegeben. Die Spieler-Identität kommt aus der Verbindung, nie aus der Nachricht. Der
  Server würfelt; das Ergebnis steht im Snapshot (`game.lastRoll`).
  Neu: `build`, `sellBuilding`, `mortgage`, `redeem` tragen `squareId` (Grundstücks-ID, 1–64 Zeichen); `payDebt`
  (die ganze Schuld zahlen) und `declareBankruptcy` haben kein Feld. Alle anderen Actions sind strikt ohne
  Zusatzfelder.
  Auktion und Karten: `bid` trägt `amount` (ganzzahlig 1–1.000.000; die Engine prüft Mindesthöhe `minBid`, sonst
  `BID_TOO_LOW`, und das eigene Geld, sonst `NOT_ENOUGH_MONEY`; jeder ganzzahlige Betrag dazwischen ist gültig), `passAuction` (aussteigen) und `useJailCard` (Freibrief einsetzen, sonst `NO_JAIL_CARD`) haben
  kein weiteres Feld.
  Handel: `proposeTrade` trägt `partnerId` (1–64 Zeichen) sowie `offer` (was der Anbieter gibt) und `request` (was er
  vom Partner möchte). Jede Seite ist strikt `{ money, squares, jailCards }`: `money` ganzzahlig 0–1.000.000,
  `squares` höchstens 40 Grundstücks-IDs (1–64 Zeichen), `jailCards` ganzzahlig 0–16 (Freibriefe nur als Anzahl, nie
  als Karten-IDs). `acceptTrade` und `declineTrade` tragen `tradeId` (ganzzahlig ≥ 1; eine veraltete ID ergibt
  `STALE_TRADE`); `withdrawTrade` hat kein Feld. Die Engine prüft alles Weitere (`docs/rules.md` §9).
- `host`: nur Host. `skipTurn` (`turn` ganzzahlig ≥ 1, muss die aktuelle `game.turn` sein, sonst `STALE_TURN`; der
  Zug des aktiven Spielers endet; bei offenem Handelsangebot erlischt nur das Angebot) oder `removePlayer` (`playerId`, 1–64 Zeichen; in der Lobby wird der Sitz
  freigegeben, im Spiel scheidet der Spieler dauerhaft aus). Der Host kann sich nicht selbst entfernen
  (`CANNOT_REMOVE_SELF`). `transferHost` (`playerId`) gilt in Lobby, laufender und beendeter Partie und wird vom
  Server ohne Engine ausgeführt: nur an einen anderen, nicht entfernten, gerade verbundenen Spieler
  (`UNKNOWN_PLAYER`, `PLAYER_REMOVED`, `ALREADY_HOST`, `NOT_PRESENT`).
- `backToLobby`: nur Host, nur im Status `finished` (sonst `NOT_FINISHED`). Alle Spieler bleiben, entfernte
  Spieler verlieren ihren Platz; der Raum ist wieder `lobby`, `game` ist `null`, `endReason` ist `null`, `gameNo`
  steigt um 1, `version` zählt weiter.
- Prüfreihenfolge der Host-Nachrichten: gültige Nachricht (`BAD_MESSAGE`), Host (`NOT_HOST`), Raumstatus
  (`settings`: `NOT_IN_LOBBY`; `host`: `NOT_IN_GAME`, beim Entfernen auch in der Lobby erlaubt; `backToLobby`:
  `NOT_FINISHED`), dann Ziel und Engine.

### Server → Client

```json
{
  "type": "snapshot",
  "view": {
    "roomId": "K7M2XQ",
    "status": "playing",
    "version": 3,
    "you": { "playerId": "6f1c…", "isHost": true },
    "players": [
      { "id": "6f1c…", "name": "Anna", "seat": 0, "isHost": true, "connected": true, "removed": false },
      { "id": "9a2e…", "name": "Ben", "seat": 1, "isHost": false, "connected": false, "removed": false }
    ],
    "settings": { "pot": false },
    "gameNo": 1,
    "publicUrl": null,
    "endReason": null,
    "game": {
      "boardId": "lindenhafen",
      "playerOrder": ["6f1c…", "9a2e…"],
      "activePlayerId": "6f1c…",
      "turnPhase": "buy",
      "turn": 3,
      "pot": null,
      "positions": { "6f1c…": 8, "9a2e…": 10 },
      "lastRoll": { "seq": 5, "playerId": "6f1c…", "dice": [3, 5], "total": 8, "from": 0, "to": 8 },
      "winnerIds": [],
      "removedPlayerIds": [],
      "bankruptPlayerIds": [],
      "money": { "6f1c…": 1700, "9a2e…": 1440 },
      "owners": { "kranufer": "9a2e…" },
      "jail": { "9a2e…": 1 },
      "doublesInTurn": 0,
      "offerSquare": 8,
      "jailFee": 50,
      "deckCounts": { "stadtanzeiger": 0, "fundbuero": 0 },
      "buildings": { "kranufer": 2 },
      "mortgaged": [],
      "interestDue": [],
      "supply": { "houses": 30, "hotels": 12 },
      "debts": [],
      "auction": null,
      "auctionQueue": [],
      "trade": null,
      "tradeable": ["kranufer"],
      "jailCards": {},
      "rents": { "kranufer": 195 },
      "ferryRents": [25, 50, 100, 200],
      "utilityMultipliers": [4, 10],
      "utilityFactors": {},
      "terms": { "kranufer": { "mortgage": 45, "redeem": 50, "sell": 25 } },
      "log": [
        { "seq": 41, "event": { "type": "diceRolled", "playerId": "6f1c…", "dice": [3, 5], "total": 8, "from": 0, "to": 8 } }
      ],
      "allowed": {
        "rollDice": false,
        "endTurn": false,
        "buyProperty": true,
        "declineProperty": true,
        "payJailFee": false,
        "build": [],
        "sellBuilding": [],
        "mortgage": [],
        "redeem": [],
        "payDebt": false,
        "declareBankruptcy": false,
        "bid": false,
        "passAuction": false,
        "useJailCard": false,
        "proposeTrade": [],
        "acceptTrade": false,
        "declineTrade": false,
        "withdrawTrade": false
      }
    }
  }
}
{ "type": "error", "code": "NOT_YOUR_TURN", "reqId": "c1" }
{ "type": "error", "code": "STATE_UNSUPPORTED" }
```

- Nach jeder angenommenen Action und jeder Raumänderung bekommt jeder verbundene Spieler einen vollständigen
  Snapshot; `version` zählt nur gespeicherte Änderungen (Präsenzwechsel behalten sie). Keine Diffs.
- `game.allowed` gilt nur für den Empfänger. Alle Werte sind nur `true` bzw. gefüllt, wenn der Empfänger handeln darf (am Zug, in Phase `debt` der Schuldner,
  in Phase `auction` der Bieter), nicht entfernt oder bankrott ist und die Partie läuft. Dazu: `rollDice` in Phase `roll`; `endTurn` in Phase `end`;
  `declineProperty` in Phase `buy`; `buyProperty` in Phase `buy` und genug Geld für den Preis; `payJailFee` in
  Phase `roll`, im Gefängnis und mit genug Geld. Der Client rechnet keine Regeln nach. Die Felder `build`,
  `sellBuilding`, `mortgage` und `redeem` sind Listen von Grundstücks-IDs, auf die die Action jetzt erlaubt ist;
  `payDebt` und `declareBankruptcy` sind nur in Phase `debt` für den aktuellen Schuldner `true`.
- Akteur: In Phase `debt` ist nicht der aktive Spieler, sondern der aktuelle Schuldner (`game.debts[0].debtorId`)
  am Zug und darf Actions senden, auch wenn er nicht aktiv ist; alle anderen bekommen `NOT_YOUR_TURN`. In Phase
  `debt` sind nur `sellBuilding`, `mortgage`, `payDebt` und `declareBankruptcy` erlaubt (sonst `WRONG_PHASE`).
- Gebäude und Hypotheken: `game.buildings` (Grundstücks-ID → Stufe 1–5, 5 = Hotel; kein Schlüssel = leer),
  `game.mortgaged` und `game.interestDue` (Grundstücks-IDs), `game.supply` (`houses`, `hotels` im Vorrat der
  Bank), `game.rents` (aktuelle Miete je Grundstück und Fähranleger in Besitz, 0 bei Hypothek; Werke fehlen dort) und
  `game.terms` (je besitzbarem Feld in Besitz `mortgage`, `redeem`, `sell` in K$; `sell` ist bei Anlegern und Werken 0).
  `game.ferryRents` ist die Mietstaffel der Anleger nach Anzahl des Besitzers (Index 0 = ein Anleger),
  `game.utilityMultipliers` die Faktorstaffel der Werke (Index 0 = ein Werk) und `game.utilityFactors` der aktuelle
  Faktor je Werk in Besitz (0 bei Hypothek); Werkmiete = Augensumme × Faktor. Die Beträge kommen vom Server; der
  Client rechnet nicht nach.
- Anleger und Werke: `buyProperty` und `declineProperty` gelten auch für sie; `build` und `sellBuilding` darauf
  liefern `UNKNOWN_SQUARE`. Steuerfelder ziehen einen festen Betrag ein (Ereignis `taxPaid`).
- Topf (Variante, `settings.pot`): `game.pot` ist der Topfbetrag in K$, ohne Variante `null`. Mit Variante tragen
  `taxPaid`, `jailFeePaid` und `debtPaid` das Feld `toPot` (Boolean: ging der Bankanteil in den Topf); `potWon`
  (`playerId`, `square`, `amount`) meldet die Auszahlung beim Landen auf einem Ruhefeld. Details: `docs/rules.md` §5.1.
- Schulden: `game.debts` ist die Schuldenwarteschlange, `[0]` ist die aktuelle Schuld; nicht leer nur in Phase
  `debt`. Eine Schuld hat `debtorId`, `reason` (`rent`, `jailFee`, `card`, `tax`) und `creditors` (Liste aus `playerId`
  und `amount`; `playerId: null` ist die Bank).
- Auktion: In Phase `auction` ist nicht der aktive Spieler, sondern `game.auction.bidderId` am Zug; alle anderen
  bekommen `NOT_YOUR_TURN`. Erlaubt sind nur `bid` und `passAuction`
  (sonst `WRONG_PHASE`). `game.auction` hat `square` (Feldindex), `highBid` (0 = noch kein Gebot),
  `highBidderId`, `bidderId`, `passedIds` und `minBid` (kleinstes erlaubtes Gebot, vom Server berechnet).
  `game.auctionQueue` sind die Feldindizes weiterer Auktionen (nach einem Bankrott), in Reihenfolge; sonst `null`
  bzw. leer. `allowed.bid` und `allowed.passAuction` gelten nur für den Bieter.
- Karten: `game.jailCards` zählt die behaltenen Freibriefe je Spieler (nur Anzahl, keine Karten-IDs).
  `allowed.useJailCard` ist `true`, wenn der Empfänger im Gefängnis ist, einen Freibrief hat und die Action jetzt
  erlaubt ist. Kartentexte stehen nicht im Snapshot: Ereignis `cardDrawn` trägt `deckId`, `cardId` und `effect`
  (`moveTo`, `moveBy` mit auch negativen `steps`, `receive`, `pay`, `payPerBuilding`, `goToJail`, `jailFree`,
  `payEachPlayer`, `collectFromEachPlayer`, `moveToNearest` mit `kind` `ferry` oder `utility`); den deutschen Text liefert der Client aus den Brettdaten. Die
  Ablagestapel (`secret.discards`) verlassen den Server nie.
- Handel: In Phase `trade` (ein Angebot ist offen) ist der Empfänger (`game.trade.toId`) am Zug, nicht der aktive
  Spieler; der Anbieter darf nur `withdrawTrade` senden, der Empfänger nur `acceptTrade`/`declineTrade`. Jede andere
  Action der beiden ergibt `TRADE_PENDING`, jeder Dritte `NOT_YOUR_TURN`. `game.trade` ist `null` ohne offenes Angebot,
  sonst `{ id, fromId, toId, offer, request, interest }` (für alle Spieler sichtbar; Seiten wie in der Action).
  `interest` ist `{ from, to }`: der Betrag in K$, den der Anbieter (`from`) bzw. der Empfänger (`to`) bei Annahme als
  Zins für erhaltene beliehene Felder zahlt (vom Server berechnet). `game.tradeable` sind die handelbaren Felder aller
  Besitzer (besessene Felder in Brettreihenfolge; Gruppe ohne Gebäude, Anleger und Werke immer); der Client zeigt
  sie je Besitzer an. `allowed.proposeTrade` ist eine Liste von Partner-IDs (leer = nicht erlaubt; möglich
  in den Phasen `roll`, `end` und `debt`, nur für den Akteur, ohne offenes Angebot), `allowed.acceptTrade` ist
  nur `true`, wenn die Annahme den Tausch wirklich ausführen würde (erneute Prüfung besteht, Zins zahlbar), sonst
  `false` bei weiterhin `true` für `declineTrade` (`acceptTrade` auf einem ungültigen Angebot wird trotzdem
  angenommen und lässt es verfallen, `tradeLapsed` mit Grund `invalid`), `allowed.declineTrade` für den
  Empfänger und `allowed.withdrawTrade` nur für den Anbieter. Nach Abschluss kehrt `game.turnPhase` in die vorherige
  Phase zurück (`roll`, `end` oder `debt`).
- `game.log`: die letzten 30 Ereignisse, älteste zuerst, je `{ seq, event }` mit streng steigendem `seq`. Alle
  Ereignisse sind öffentlich; die deutschen Texte schreibt der Client. Der Ereignistyp steht in `event.type`
  (u. a. `bankrupt` mit `creditorIds`, `heirId` (Spieler-ID oder `null`), `money`, `buildingSale`, `toBank`; Grundstücke gehen nur bei nicht-null `heirId` an diesen Spieler, sonst werden sie versteigert; `buildingBought`, `buildingSold` (mit `from` = Stufe vorher 1–5 und `level` = Stufe nachher 0–4;
  `from` 5 und `level` 0 ist der Ganzverkauf eines Hotels in der Schuldenphase), `mortgageTaken`, `mortgageRedeemed`, `mortgageInterestPaid`, `mortgageInterestDeferred`, `rentWaived`,
  `debtStarted`, `debtPaid`; `taxPaid`, `potWon`, `ferryRent` (mit `owned`, `baseRent`, `multiplier`, `amount`),
  `utilityRent` (mit `total`, `multiplier`, `amount`), `utilityDiceRolled` (Würfe für die Werkmiete nach einer Karte); Karten: `cardDrawn`, `deckShuffled`, `cardReceived`, `cardPaid`, `jailCardKept`,
  `jailCardUsed`; Handel: `tradeProposed`, `tradeAccepted` (je mit `tradeId`, `playerId`, `partnerId`, `offer`,
  `request`; `playerId` ist bei `tradeProposed` der Anbieter, bei `tradeAccepted` der Empfänger), `tradeDeclined`
  (`playerId` = Empfänger), `tradeWithdrawn` (`playerId` = Anbieter), `tradeLapsed` (`playerId` = Anbieter, `reason`
  `invalid`, `skipped`, `removed` oder `bankrupt`); Auktion: `auctionStarted`, `bidPlaced`, `auctionPassed`, `auctionWon`, `auctionEnded`;
  `sentToJail` hat auch den Grund `card`).
- `game.turnPhase`: `roll` (der aktive Spieler muss würfeln), `buy` (er steht auf einem freien Grundstück und
  muss kaufen oder ablehnen; `game.offerSquare` ist der Feldindex) oder `end` (der Zug kann enden) oder `debt` (ein Schuldner muss zahlen oder aufgeben) oder `auction` (ein Feld wird versteigert) oder `trade` (ein Handelsangebot ist offen). Nach einem
  Pasch folgt statt `end` wieder `roll`.
- `game.money`, `game.owners` (Grundstücks-ID → Besitzer; freie Felder fehlen), `game.jail` (Schlüssel vorhanden =
  im Gefängnis, Wert = Fehlversuche 0–2), `game.bankruptPlayerIds`, `game.doublesInTurn` und `game.jailFee`
  (Betrag in K$) sind öffentlich. Bankrotte Spieler bleiben verbunden und schauen zu; sie sind nicht
  `removed` (das bleibt dem Host-Entfernen vorbehalten).
- `game.lastRoll` bleibt über den Zugwechsel erhalten; `seq` zählt ohne Reset.
  Nach dem dritten Fehlwurf im Gefängnis bleiben `lastRoll.to` und `diceRolled.to` auf dem Gefängnisfeld,
  solange die Gebühr offen ist. Wird die Schuld bezahlt und die Figur zieht, setzt der Server `lastRoll.to`
  auf das Ziel; `seq` bleibt gleich (kein neuer Wurf). Bei Bankrott bleibt `to` auf dem Gefängnisfeld.
- `game.deckCounts`: nur die Größe der Kartenstapel. Die Reihenfolge (`secret.decks`) verlässt den Server nie.
- `endReason`: `null` im Normalfall. `"stateUnsupported"`: Der gespeicherte Spielstand hat eine andere
  `stateVersion` und wurde nicht geladen. Der Raum ist dann `finished`, `game` ist `null`; der Host kann mit
  `backToLobby` zurück in die Lobby. Es gibt keine Migration.
- `publicUrl` ist nur in der Lobby gesetzt (Ursprung für den QR-Code, aus `KAPITALIST_PUBLIC_URL`), sonst `null`.
- Fehlercodes: Protokoll `BAD_MESSAGE`, `NOT_AUTHENTICATED`, `RATE_LIMITED`, `NOT_HOST`, `NOT_IN_LOBBY`,
  `NOT_IN_GAME`, `NOT_ENOUGH_PLAYERS`, `START_FAILED`, `INTERNAL`, `STATE_UNSUPPORTED` (Raum beendet),
  `NOT_FINISHED`, `CANNOT_REMOVE_SELF`, `ALREADY_HOST`, `NOT_PRESENT`; Engine `NOT_YOUR_TURN`, `WRONG_PHASE`,
  `GAME_OVER`, `UNKNOWN_ACTION`, `UNKNOWN_BOARD`, `STALE_TURN`, `UNKNOWN_PLAYER`, `PLAYER_REMOVED`, `NOT_ENOUGH_MONEY` (Kauf, Bau oder
  Gefängnisgebühr ohne genug Geld), `UNKNOWN_SQUARE`, `NOT_OWNER`, `GROUP_INCOMPLETE`, `GROUP_MORTGAGED`,
  `UNEVEN_BUILDING`, `MAX_LEVEL`, `NO_SUPPLY`, `NO_BUILDING`, `HAS_BUILDINGS`, `ALREADY_MORTGAGED`,
  `NOT_MORTGAGED`, `BID_TOO_LOW` (Gebot unter dem Mindestgebot), `NO_JAIL_CARD`,
  Handel: `TRADE_PENDING`, `INVALID_PARTNER`, `INVALID_TRADE`, `EMPTY_TRADE`, `STALE_TRADE` (dazu gelten
  `NOT_ENOUGH_MONEY`, `HAS_BUILDINGS`, `NOT_OWNER`, `UNKNOWN_SQUARE`, `NO_JAIL_CARD` auch für Angebote)
  (Bedeutung: `docs/rules.md`; `GAME_OVER` ist die Engine-Absicherung, der Server meldet nach Spielende vorher
  `NOT_IN_GAME`).

### Close-Codes

| Code  | Bedeutung                                                   | Client                                       |
| ----- | ----------------------------------------------------------- | -------------------------------------------- |
| 4001  | Token oder Raum bei `hello` ungültig                        | Token verwerfen, kein Reconnect              |
| 4002  | Von einer neueren Verbindung derselben Identität ersetzt    | kein Reconnect, Button „Hier fortsetzen“     |
| 4003  | Rate-Limit bei `hello` oder Nachrichtenlimit der Verbindung | weiter mit Backoff                           |
| 4004  | Vom Host entfernt                                           | Token verwerfen, kein Reconnect, Hinweis     |
| 4005  | `hello` fehlt, ungültig oder Timeout                        | Reconnect mit Backoff                        |
| 1011  | Interner Serverfehler während `hello`                       | Reconnect mit Backoff                        |
| sonst | Verbindung verloren                                         | Reconnect, Backoff 0,5 s bis 5 s, unbegrenzt |

### Heartbeat

Der Server schickt alle 25 s ein Ping. Bleiben zwei Pongs aus, wird die Verbindung beendet und der Spieler
gilt als getrennt.
