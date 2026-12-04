# Roadmap

| Phase | Inhalt                                                                                                               | Stand                                              |
| ----- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1     | Grundgerüst: Monorepo, Räume, Lobby, WebSocket, Persistenz, Deploy, Platzhalter-Spiel (würfeln, ziehen, Zug beenden) | gemergt (PR #1); „erledigt“ erst nach iPad-Prüfung |
| 2     | Kernspiel (Kaufen, Miete, Los-Geld, Pasch, Gefängnis, Bankrott, Spielende), Brett „Lindenhafen“                      | gemergt (PR #2); „erledigt“ erst nach iPad-Prüfung |
| 3     | Häuser/Hotels, Hypotheken, Schuldenphase, Karten, Auktionen, Ereignismeldungen                                       | gemergt (PR #3); „erledigt“ erst nach iPad-Prüfung |
| 3b    | Brett mit 40 Feldern: Fähranleger, Werke, Steuerfelder, Nächstes-Feld-Karten, Lindenhafen mit 40 Feldern             | gemergt (PR #4); „erledigt“ erst nach iPad-Prüfung |
| 4     | Handeln (Angebote mit Geld, Feldern, Freibriefen; auch in der Schuldenphase), Hotelverkauf in der Schuldenphase      | PR offen; „erledigt“ erst nach iPad-Prüfung        |
| 5     | Modi und Feinschliff                                                                                                 | offen                                              |

## Offene Punkte

- Offene Regelfragen: siehe [docs/rules.md](docs/rules.md), Abschnitt „Offene Fragen“.
- Phase 2 und 3b am iPad prüfen: Lesbarkeit des 40-Felder-Rings (Namen, Preise, Besitz- und Hypothekenmarken auf Anlegern
  und Werken, Steuerbeträge), Kauf-Dialog und Grundstücks-Ansicht für Anleger und Werke, Gefängnis-Knöpfe. Der Ring wurde
  in einem Headless-Browser bei 768 px Breite ohne horizontalen Überlauf geprüft; die Prüfung am echten iPad fehlt.
- Phase 3 am iPad prüfen: Grundstücks-Ansicht (Bauen, Verkaufen, Hypothek), Schuldenphase, Auktionsdialog (Zahlenfeld,
  Bieten-Knöpfe), Kartenanzeige, Ereignisliste, Haus- und Hypothekenmarken auf dem Brett.
- Phase 4 am iPad prüfen: Handelsdialog (Partnerwahl, Feld-Knöpfe, Geld-Zahlenfeld, Freibrief-Zähler), Anzeige des
  offenen Angebots, Annehmen/Ablehnen/Zurückziehen. Geprüft ist der Ablauf in einem Headless-Browser bei 768 px Breite
  (Knöpfe ≥ 44 px, kein Überlauf); die Prüfung am echten iPad fehlt.
- Kein Test schickt alle Engine-Events durch das Wire-Schema; so blieb `buildingSold` mit Stufe 0 (letztes Haus verkauft)
  bis Phase 4 unbemerkt, und der Server hätte die Snapshots still verworfen. Ein Test, der die Events der Bot-Partien
  gegen `gameViewSchema` prüft, fehlt noch.
- Der Smoke-Test prüft Kartenziehen nur, wenn zufällig eine Karte gezogen wird; abgedeckt ist es sicher durch die
  Server-Tests mit festem Rng.
- Erstes Deployment: manuelle Schritte (GHCR-Paket öffentlich, Secret, `deploy/k8s/local.env`, cloudflared-Eintrag), siehe
  [docs/betrieb.md](docs/betrieb.md).
- Spieler-Farbkontrast: Die farbenblind-sicheren Spielerfarben erreichen auf hellen Feldern nicht alle 3:1; Figuren haben
  deshalb eine dunkle Kontur (`--token-outline`). Am iPad prüfen.

## Bekannte Probleme

- Komplette Gruppen ohne Handel (neu bewertet in Phase 4): Mit Handel entstehen Gruppen durch Tausch. Die Test-Bots
  handeln (Gruppen vervollständigen, in der Schuldenphase Felder verkaufen) und kaufen weiter gruppenbewusst; Bot-Partien
  auf „Lindenhafen“ enden mit 2, 3 und 4 Spielern je 10 von 10 innerhalb von 2000 Zügen. Ein Gegenversuch mit wahllos
  kaufenden Bots (80 % Kaufquote) endete ebenfalls 10 von 10; das Problem ist damit für Bots behoben, ob echte Runden
  genug handeln, zeigt erst das Spiel.
- Engine-Tests dauern wegen der Bot-Partien auf „Lindenhafen“ rund 30 s.

- Ein Host, der nie zurückkehrt, bleibt Host, bis der 48-Stunden-Aufräumlauf den Raum löscht.
- Ein verlorener Token verliert den Platz im Raum.
- Der Leerlauf-Timeout von Cloudflare für WebSockets ist nicht gemessen.
- Die Ressourcen des Raspberry Pi sind nicht gemessen.
- Ändert sich das DB-Schema (`PRAGMA user_version`), startet der Server nicht; dann die DB-Datei löschen (Spiele
  überleben Updates nicht).
