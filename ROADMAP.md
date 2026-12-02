# Roadmap

| Phase | Inhalt                                                                                                               | Stand                                                |
| ----- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 1     | Grundgerüst: Monorepo, Räume, Lobby, WebSocket, Persistenz, Deploy, Platzhalter-Spiel (würfeln, ziehen, Zug beenden) | gebaut (PR offen); „erledigt“ erst nach iPad-Prüfung |
| 2     | Kernspiel (Kaufen, Miete, Los-Geld, Gefängnis, Bankrott)                                                             | offen                                                |
| 3     | Häuser/Hotels, Hypotheken, Karten, Auktionen                                                                         | offen                                                |
| 4     | Handeln                                                                                                              | offen                                                |
| 5     | Modi und Feinschliff                                                                                                 | offen                                                |

## Offene Punkte

- Offene Regelfragen: siehe [docs/rules.md](docs/rules.md), Abschnitt „Offene Fragen“.
- Das echte Brett-Thema samt Feldnamen und Feldanzahl ist noch nicht festgelegt (Frage 5). Bis dahin gibt es nur das
  Platzhalter-Brett `testbrett` (16 Felder, „Feld N“).
- Phase-1-Platzhalter (Fragen 1–4: Spielende nach Entfernen, Startspieler, Startfeld, ein Wurf pro Zug) werden mit dem
  Kernspiel in Phase 2 durch echte Regeln ersetzt.
- Erstes Deployment: manuelle Schritte (GHCR-Paket öffentlich, Secret, `deploy/k8s/local.env`, cloudflared-Eintrag), siehe
  [docs/betrieb.md](docs/betrieb.md).
- Spieler-Farbkontrast: Die farbenblind-sicheren Spielerfarben erreichen auf hellen Feldern nicht alle 3:1; Figuren haben
  deshalb eine dunkle Kontur (`--token-outline`). Am iPad prüfen.

## Bekannte Probleme

- Ein Host, der nie zurückkehrt, bleibt Host, bis der 48-Stunden-Aufräumlauf den Raum löscht.
- Ein verlorener Token verliert den Platz im Raum.
- Der Leerlauf-Timeout von Cloudflare für WebSockets ist nicht gemessen.
- Die Ressourcen des Raspberry Pi sind nicht gemessen.
- Ändert sich das DB-Schema (`PRAGMA user_version`), startet der Server nicht; dann die DB-Datei löschen (Spiele
  überleben Updates nicht).
