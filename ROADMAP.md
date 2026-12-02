# Roadmap

| Phase | Inhalt                                                   | Stand     |
| ----- | -------------------------------------------------------- | --------- |
| 1     | Grundgerüst                                              | in Arbeit |
| 2     | Kernspiel (Kaufen, Miete, Los-Geld, Gefängnis, Bankrott) | offen     |
| 3     | Häuser/Hotels, Hypotheken, Karten, Auktionen             | offen     |
| 4     | Handeln                                                  | offen     |
| 5     | Modi und Feinschliff                                     | offen     |

## Offene Punkte

- Offene Regelfragen: siehe [docs/rules.md](docs/rules.md), Abschnitt „Offene Fragen“.
- Das echte Brett-Thema samt Feldnamen und Feldanzahl ist noch nicht festgelegt (Frage 5).

## Bekannte Probleme

- Ein Host, der nie zurückkehrt, bleibt Host, bis der 48-Stunden-Aufräumlauf den Raum löscht.
- Ein verlorener Token verliert den Platz im Raum.
- Der Leerlauf-Timeout von Cloudflare für WebSockets ist nicht gemessen.
- Die Ressourcen des Raspberry Pi sind nicht gemessen.
