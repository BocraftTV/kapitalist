# Roadmap

| Phase | Inhalt                                                                                                               | Stand                                              |
| ----- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1     | Grundgerüst: Monorepo, Räume, Lobby, WebSocket, Persistenz, Deploy, Platzhalter-Spiel (würfeln, ziehen, Zug beenden) | gemergt (PR #1); „erledigt“ erst nach iPad-Prüfung |
| 2     | Kernspiel (Kaufen, Miete, Los-Geld, Pasch, Gefängnis, Bankrott, Spielende), Brett „Lindenhafen“                      | PR offen; „erledigt“ erst nach iPad-Prüfung        |
| 3     | Häuser/Hotels, Hypotheken, Karten, Auktionen                                                                         | offen                                              |
| 4     | Handeln                                                                                                              | offen                                              |
| 5     | Modi und Feinschliff                                                                                                 | offen                                              |

## Offene Punkte

- Offene Regelfragen: siehe [docs/rules.md](docs/rules.md), Abschnitt „Offene Fragen“.
- Vorläufige Regeln: Besitz eines entfernten Spielers wird frei (Frage 15); Überspringen im Gefängnis zählt nicht als
  Fehlversuch (Frage 17). Häuservorrat (Frage 16) wird in Phase 3 festgelegt.
- Phase 2 am iPad prüfen: Lesbarkeit des 36-Felder-Rings (Namen, Preise, Besitzmarken), Kauf-Dialog, Gefängnis-Knöpfe.
- Der Client zeigt keine Ereignismeldungen („X zahlt Y Miete“): Snapshots tragen keine Events. Nur Kontostände und
  Besitz ändern sich sichtbar.
- `createDiceRng` (Test-RNG, wirft bei leerer Folge) wird aus dem Haupt-Export der Engine exportiert; besser in ein
  Test-Modul verschieben.
- Erstes Deployment: manuelle Schritte (GHCR-Paket öffentlich, Secret, `deploy/k8s/local.env`, cloudflared-Eintrag), siehe
  [docs/betrieb.md](docs/betrieb.md).
- Spieler-Farbkontrast: Die farbenblind-sicheren Spielerfarben erreichen auf hellen Feldern nicht alle 3:1; Figuren haben
  deshalb eine dunkle Kontur (`--token-outline`). Am iPad prüfen.

## Bekannte Probleme

- Phase 2: Wer eine Zahlung nicht leisten kann, ist sofort bankrott. Hypotheken und Verkauf zur Schuldentilgung kommen
  erst in Phase 3.
- Ohne Häuser kommt auf „Lindenhafen“ mehr Geld herein (200 K$ pro Runde) als über Mieten abfließt; Partien enden dort
  in Phase 2 kaum. Bot-Tests bis zum Spielende laufen deshalb auf `testbrett` mit absichtlich hohen Testmieten.
- Kartenfelder haben in Phase 2 keine Wirkung, die Stapel sind leer (Phase 3).

- Ein Host, der nie zurückkehrt, bleibt Host, bis der 48-Stunden-Aufräumlauf den Raum löscht.
- Ein verlorener Token verliert den Platz im Raum.
- Der Leerlauf-Timeout von Cloudflare für WebSockets ist nicht gemessen.
- Die Ressourcen des Raspberry Pi sind nicht gemessen.
- Ändert sich das DB-Schema (`PRAGMA user_version`), startet der Server nicht; dann die DB-Datei löschen (Spiele
  überleben Updates nicht).
