# Roadmap

| Phase | Inhalt                                                                                                                       | Stand                                                                                            |
| ----- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1     | Grundgerüst: Monorepo, Räume, Lobby, WebSocket, Persistenz, Deploy, Platzhalter-Spiel (würfeln, ziehen, Zug beenden)         | gemergt (PR #1); „erledigt“ erst nach iPad-Prüfung                                               |
| 2     | Kernspiel (Kaufen, Miete, Los-Geld, Pasch, Gefängnis, Bankrott, Spielende), Brett „Lindenhafen“                              | gemergt (PR #2); „erledigt“ erst nach iPad-Prüfung                                               |
| 3     | Häuser/Hotels, Hypotheken, Schuldenphase, Karten, Auktionen, Ereignismeldungen                                               | gemergt (PR #3); „erledigt“ erst nach iPad-Prüfung                                               |
| 3b    | Brett mit 40 Feldern: Fähranleger, Werke, Steuerfelder, Nächstes-Feld-Karten, Lindenhafen mit 40 Feldern                     | gemergt (PR #4); „erledigt“ erst nach iPad-Prüfung                                               |
| 4     | Handeln (Angebote mit Geld, Feldern, Freibriefen; auch in der Schuldenphase), Hotelverkauf in der Schuldenphase              | gemergt (PR #5); „erledigt“ erst nach iPad-Prüfung                                               |
| 5a    | Feinschliff: Schema-Test aller Events, Layout für Handy und iPad (zoombarer Ring, Aktionsleiste, Bottom-Sheets), Animationen | PR offen; „erledigt“ erst nach Prüfung am iPad UND am Handy                                      |
| 5b    | Spielmodi (Rundenlimit, Topf)                                                                                                | Topf gebaut (PR offen); Rundenlimit offen                                                        |
| 5c    | Server als Einzelprogramm (Node SEA) für Linux, macOS, Windows in GitHub Releases; `node:sqlite` statt better-sqlite3        | PR offen; „erledigt“ erst nach erstem Release-Lauf auf allen 5 Runnern und Start auf Mac/Windows |

## Offene Punkte

- Offene Regelfragen: siehe [docs/rules.md](docs/rules.md), Abschnitt „Offene Fragen“.
- Seit Phase 5a ist das Handy (ab 375 px, Hochformat) Zielgerät neben dem iPad. Die Geräteprüfungen der Phasen 1–4
  gelten deshalb für iPad UND Handy:
  - Phase 2 und 3b: Lesbarkeit des 40-Felder-Rings (Namen, Preise, Besitz-, Häuser- und Hypothekenmarken auf Anlegern
    und Werken, Steuerbeträge), Kauf-Dialog und Grundstücks-Ansicht für Anleger und Werke, Gefängnis-Knöpfe.
  - Phase 3: Grundstücks-Ansicht (Bauen, Verkaufen, Hypothek), Schuldenphase, Auktionsdialog (Zahlenfeld,
    Bieten-Knöpfe), Kartenanzeige, Ereignisliste, Haus- und Hypothekenmarken auf dem Brett.
  - Phase 4: Handelsdialog (Partnerwahl, Feld-Knöpfe, Geld-Zahlenfeld, Freibrief-Zähler), Anzeige des offenen
    Angebots, Annehmen/Ablehnen/Zurückziehen.
  - Phase 5a: zoombarer Ring auf dem Handy (Umschalter „Ganzes Brett“/„Heranzoomen“, Scrollen im Ausschnitt, Sprung zur
    eigenen Figur), Aktionsleiste unten (Hochformat) bzw. rechts oben (Querformat), Bottom-Sheets mit offener Tastatur
    (Auktion, Handel, Raum erstellen/beitreten; `visualViewport` lässt sich headless nicht prüfen), Safe-Area auf
    Geräten mit Home-Indikator, Animationen (Würfel, Figurenlauf, Geldzähler, Karten, Sheets) flüssig auf iPhone und
    älterem iPad, „Bewegung reduzieren“ in iOS schaltet sie ab. Figuren überdecken auf kleinen Feldern (iPad quer)
    teils Text; prüfen, ob das stört.
  - Headless geprüft (`npm run layout`, Chromium bei 375×667, 390×844, 667×375, 768×1024, 1024×768, 1366×1024):
    kein horizontaler Überlauf, Tippflächen ≥ 44 px, Dialoge im Viewport. Die Prüfung an echten Geräten fehlt.
- Der Smoke-Test prüft Kartenziehen nur, wenn zufällig eine Karte gezogen wird; abgedeckt ist es sicher durch die
  Server-Tests mit festem Rng.
- Erstes Deployment: manuelle Schritte (GHCR-Paket öffentlich, Secret, `deploy/k8s/local.env`, cloudflared-Eintrag), siehe
  [docs/betrieb.md](docs/betrieb.md).
- Einzelprogramme (5c): erster Tag- bzw. PR-Lauf auf allen fünf Runnern prüfen (macOS-`codesign`; Windows nur in CI
  getestet). Gatekeeper/SmartScreen sind nur von Hand testbar. Fallback, falls GitHub `macos-15-intel` abschaltet: den
  plattformunabhängigen Blob in ein heruntergeladenes darwin-x64-Node auf einem arm64-Runner injizieren und dort signieren.
- Nix-Prüfung (`nix.yml`): ersten Lauf in GitHub Actions prüfen. nixpkgs liefert die neueste Node-24-Version, nicht
  exakt `.node-version`; `flake.lock` wird nicht von Dependabot erneuert.
- Spieler-Farbkontrast: Die farbenblind-sicheren Spielerfarben erreichen auf hellen Feldern nicht alle 3:1; Figuren haben
  deshalb eine dunkle Kontur (`--token-outline`). Am iPad prüfen.

- Variante „Topf“ (Phase 5b): Lobby-Wahl, Topfanzeige und Topf-Ereignisse an iPad und Handy prüfen. Bei einer
  Steuer- oder Gefängnisgebühr-Schuld zeigt das Protokoll beim Eintritt noch „schuldet der Bank“, erst die Zahlung
  nennt den Topf.

## Bekannte Probleme

- Komplette Gruppen ohne Handel (neu bewertet in Phase 4): Mit Handel entstehen Gruppen durch Tausch. Die Test-Bots
  handeln (Gruppen vervollständigen, in der Schuldenphase Felder verkaufen) und kaufen weiter gruppenbewusst; Bot-Partien
  auf „Lindenhafen“ enden mit 2, 3 und 4 Spielern je 10 von 10 innerhalb von 2000 Zügen. Ein Gegenversuch mit wahllos
  kaufenden Bots (80 % Kaufquote) endete ebenfalls 10 von 10; das Problem ist damit für Bots behoben, ob echte Runden
  genug handeln, zeigt erst das Spiel.
- Das Einzelprogramm ist rund 121 MB groß (Archiv rund 42 MB), weil die Node-Laufzeit enthalten ist; die Programme sind
  unsigniert (Warnungen beim ersten Start).
- Engine-Tests dauern wegen der Bot-Partien auf „Lindenhafen“ rund 30–40 s.
- Ältere Safari-Versionen ohne Container Queries (vor iOS 16) zeigen den Ring auch auf dem Handy in voller Breite
  ohne Zoom-Umschalter.

- Ein Host, der nie zurückkehrt, bleibt Host, bis der 48-Stunden-Aufräumlauf den Raum löscht.
- Ein verlorener Token verliert den Platz im Raum.
- Der Leerlauf-Timeout von Cloudflare für WebSockets ist nicht gemessen.
- Die Ressourcen des Raspberry Pi sind nicht gemessen.
- Ändert sich das DB-Schema (`PRAGMA user_version`), startet der Server nicht; dann die DB-Datei löschen (Spiele
  überleben Updates nicht).
