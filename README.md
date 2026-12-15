# Kapitalist

[![test](https://github.com/bocrafttv/kapitalist/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/bocrafttv/kapitalist/actions/workflows/test.yml)

Rundenbasiertes Wirtschafts-Brettspiel als Web-App für Freunde. 2–6 Spieler würfeln live, jeder auf seinem eigenen
Gerät (Safari zuerst, iPad). Der Server entscheidet, die Clients zeigen nur an.

Projektstatus und offene Punkte: [ROADMAP.md](ROADMAP.md). Die Spielregeln stehen in [docs/rules.md](docs/rules.md).

## Lokal starten

Voraussetzung: Node 24.18.0 (siehe `.node-version`).

```sh
npm ci --ignore-scripts
cp .env.example .env   # KAPITALIST_CREATE_CODE setzen
npm run dev
```

Produktionsstart aus dem Build:

```sh
npm run build && npm start
```

## Docker

```sh
printf 'Erstell-Code: '; read -rs KAPITALIST_CREATE_CODE; echo
docker run -p 3000:3000 -v kapitalist-data:/data \
  -e KAPITALIST_CREATE_CODE \
  ghcr.io/bocrafttv/kapitalist:main
unset KAPITALIST_CREATE_CODE
```

Der Code landet so nicht in der Shell-Historie. In `docker inspect` ist er weiterhin sichtbar.

| Tag       | Bedeutung                       |
| --------- | ------------------------------- |
| `main`    | aktueller Stand des Hauptzweigs |
| `sha-<7>` | festes Image zu einem Commit    |

Betrieb, Deploy und Backup: [docs/betrieb.md](docs/betrieb.md).

## Ohne Container

Einzelprogramme für Linux, macOS und Windows gibt es in den GitHub Releases. Download und Start: [docs/betrieb.md](docs/betrieb.md#ohne-container-server-programm-release).

## Lizenz

MIT, siehe [LICENSE](LICENSE).
