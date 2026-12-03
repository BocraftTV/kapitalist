# Roadmap

| Phase | Inhalt                                                                                                               | Stand                                              |
| ----- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1     | Grundgerüst: Monorepo, Räume, Lobby, WebSocket, Persistenz, Deploy, Platzhalter-Spiel (würfeln, ziehen, Zug beenden) | gemergt (PR #1); „erledigt“ erst nach iPad-Prüfung |
| 2     | Kernspiel (Kaufen, Miete, Los-Geld, Pasch, Gefängnis, Bankrott, Spielende), Brett „Lindenhafen“                      | gemergt (PR #2); „erledigt“ erst nach iPad-Prüfung |
| 3     | Häuser/Hotels, Hypotheken, Schuldenphase, Karten, Auktionen, Ereignismeldungen                                       | gemergt (PR #3); „erledigt“ erst nach iPad-Prüfung |
| 3b    | Brett mit 40 Feldern: Fähranleger, Werke, Steuerfelder, Nächstes-Feld-Karten, Lindenhafen mit 40 Feldern             | PR offen; „erledigt“ erst nach iPad-Prüfung        |
| 4     | Handeln                                                                                                              | offen                                              |
| 5     | Modi und Feinschliff                                                                                                 | offen                                              |

## Offene Punkte

- Offene Regelfragen: siehe [docs/rules.md](docs/rules.md), Abschnitt „Offene Fragen“.
- Phase 2 und 3b am iPad prüfen: Lesbarkeit des 40-Felder-Rings (Namen, Preise, Besitz- und Hypothekenmarken auf Anlegern
  und Werken, Steuerbeträge), Kauf-Dialog und Grundstücks-Ansicht für Anleger und Werke, Gefängnis-Knöpfe. Der Ring wurde
  in einem Headless-Browser bei 768 px Breite ohne horizontalen Überlauf geprüft; die Prüfung am echten iPad fehlt.
- Phase 3 am iPad prüfen: Grundstücks-Ansicht (Bauen, Verkaufen, Hypothek), Schuldenphase, Auktionsdialog (Zahlenfeld,
  Bieten-Knöpfe), Kartenanzeige, Ereignisliste, Haus- und Hypothekenmarken auf dem Brett.
- Ein Schuldner mit Hotel kann bei leerem Häuservorrat das Hotel nicht verkaufen (kein Abbau ohne 4 Häuser) und wegen
  der Gruppensperre keine Hypothek aufnehmen; ihm bleibt nur der Bankrott, obwohl sein Liquidationswert reicht. Regelfrage
  26 in [docs/rules.md](docs/rules.md).
- Der Smoke-Test prüft Kartenziehen nur, wenn zufällig eine Karte gezogen wird; abgedeckt ist es sicher durch die
  Server-Tests mit festem Rng.
- Erstes Deployment: manuelle Schritte (GHCR-Paket öffentlich, Secret, `deploy/k8s/local.env`, cloudflared-Eintrag), siehe
  [docs/betrieb.md](docs/betrieb.md).
- Spieler-Farbkontrast: Die farbenblind-sicheren Spielerfarben erreichen auf hellen Feldern nicht alle 3:1; Figuren haben
  deshalb eine dunkle Kontur (`--token-outline`). Am iPad prüfen.

## Bekannte Probleme

- Ohne Handel (Phase 4) kommen auf „Lindenhafen“ komplette Gruppen selten zustande, wenn alle wahllos kaufen; dann wird
  nicht gebaut und Partien ziehen sich. Der Test-Bot kauft deshalb gruppenbewusst; damit enden Bot-Partien auf dem
  40-Felder-Brett mit 2, 3 und 4 Spielern (je 10 von 10) innerhalb von 2000 Zügen.
- Engine-Tests dauern wegen der Bot-Partien auf „Lindenhafen“ rund 20 s.

- Ein Host, der nie zurückkehrt, bleibt Host, bis der 48-Stunden-Aufräumlauf den Raum löscht.
- Ein verlorener Token verliert den Platz im Raum.
- Der Leerlauf-Timeout von Cloudflare für WebSockets ist nicht gemessen.
- Die Ressourcen des Raspberry Pi sind nicht gemessen.
- Ändert sich das DB-Schema (`PRAGMA user_version`), startet der Server nicht; dann die DB-Datei löschen (Spiele
  überleben Updates nicht).
