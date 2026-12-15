# Betrieb: Kapitalist lokal starten, spielen und auf k3s betreiben

Gilt für den Mac als Entwicklungs- und Spielrechner im Heimnetz und für den Betrieb auf einem Raspberry Pi 5 mit k3s. Alle Adressen und Namen in
spitzen Klammern sind Platzhalter, die du selbst ersetzt (`<server-ip>`, `<pi-benutzer>`, `<pi-host>`, `<sicherungsordner>`). Als Beispieladresse dient
`https://kapitalist.example.org`. Echte Domains, Zugangsdaten, Erstell-Codes und Heimnetz-Adressen gehören nie ins Repo.

## Voraussetzungen

- Node in der Version aus `.node-version` (derzeit 24.18.0) und npm.
- Im Repo-Root einmalig `npm ci --ignore-scripts` (exakt die Versionen aus `package-lock.json`). In einem frischen Checkout danach `npm run build`,
  sonst schlagen Client-Tests fehl.
- Nichts global installieren, kein sudo.

## Konfiguration: `.env`

`.env.example` nach `.env` kopieren und ausfüllen. `.env` und `data/` sind nicht im Repo (`.gitignore`). Nie committen, nie in Logs oder Chats einfügen.

| Variable                 | Pflicht | Wirkung                                                                                                                                                                                                                                           |
| ------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                   | nein    | Port des Servers. Standard `3000`. Im Dev-Betrieb leitet Vite `/api`, `/healthz` und `/ws` an diesen Port weiter.                                                                                                                                 |
| `KAPITALIST_CREATE_CODE` | **ja**  | Erstell-Code, mindestens 8 Zeichen (empfohlen mindestens 16 zufällige). Wer ihn kennt, darf Räume anlegen. Ohne gültigen Wert startet der Server nicht.                                                                                           |
| `KAPITALIST_DB_PATH`     | nein    | Pfad der SQLite-Datei. Standard `./data/kapitalist.db` (relativ zum Startverzeichnis). Das Verzeichnis wird beim Start angelegt.                                                                                                                  |
| `TRUST_PROXY_HEADER`     | nein    | Header mit der echten Client-IP hinter einem Proxy (z. B. `cf-connecting-ip`), für das Rate-Limit. Nur hinter einem vertrauenswürdigen Proxy setzen, sonst fälschbar. Es zählt der erste Wert; fehlt der Header, gilt die Socket-Adresse.         |
| `KAPITALIST_PUBLIC_URL`  | nein    | Adresse, unter der andere Geräte den Server erreichen; der QR-Code in der Lobby zeigt dorthin (plus `/r/<Raumcode>`). Nur der Ursprung: `http(s)://Host[:Port]`, kein Pfad, keine Zugangsdaten, keine Query. Beispiel: `http://<server-ip>:3000`. |

Ein ungültiger Wert für `KAPITALIST_PUBLIC_URL` oder `PORT` oder ein zu kurzer Erstell-Code beendet den Start mit einer Meldung ohne den Wert.

## Entwickeln und spielen: `npm run dev`

```
npm run dev
```

- Startet den Server (tsx) und den Vite-Dev-Server (`--host`) gemeinsam und beendet beide bei Strg-C. Ohne `.env` gibt es einen Hinweis und Exit 1.
- Der Server lauscht auf `0.0.0.0` (Port aus `PORT`), Vite auf seinem Standardport (Anzeige im Terminal) und leitet die Schnittstellen an den Server weiter.
  Im Browser (oder auf dem iPad) die **Vite-Adresse** öffnen.
- **iPad:** Mac und iPad im selben WLAN, auf dem iPad `http://<mac-adresse>:<vite-port>` öffnen. Alternativ über ein VPN mit dem Namen oder der Adresse des Macs.
- Der Vite-Dev-Server erlaubt dafür beliebige Host-Namen. Das gilt **nur für Dev**; der Produktivserver kennt das nicht.
- Safari auf dem iPad: Hoch- oder Querformat, keine Hover-Bedienung nötig.

## Ein-Prozess-Betrieb: `npm run build` und `npm start`

```
npm run build
npm start
```

- `npm run build` baut Engine, Shared, Server (`tsc`) und Client (`vite build`).
- `npm start` führt `node apps/server/dist/index.js` aus (kein tsx, kein Build zur Laufzeit) und liest `.env`, falls vorhanden. Ein einziger Prozess
  liefert den gebauten Client, die HTTP-Schnittstelle und den WebSocket auf `PORT`; im Browser `http://<server-ip>:3000` öffnen.
- Beim Start legt der Server die Datenbank an und der Aufräumer läuft einmal. `GET /healthz` antwortet mit `{ "ok": true }` und prüft nur, dass der
  Prozess Anfragen annimmt.

## Ohne Container: Server-Programm (Release)

Für Freunde ohne Node und ohne Docker gibt es den Server als einzelnes Programm. Es enthält Server, Client und Node; die Datenbank ist SQLite über
`node:sqlite`. Dasselbe Programm läuft auf dem eigenen Rechner im Heimnetz.

**Download:** Auf der Release-Seite des Repos (Git-Tag `v*`) liegen fünf Archive und eine Prüfsummendatei:

| Datei                           | Für                              |
| ------------------------------- | -------------------------------- |
| `kapitalist-linux-amd64.tar.gz` | Linux, Intel/AMD                 |
| `kapitalist-linux-arm64.tar.gz` | Linux, ARM (z. B. Raspberry Pi)  |
| `kapitalist-macos-arm64.tar.gz` | Mac mit Apple-Chip               |
| `kapitalist-macos-amd64.tar.gz` | Mac mit Intel-Prozessor          |
| `kapitalist-windows-amd64.zip`  | Windows, Intel/AMD               |
| `SHA256SUMS`                    | SHA-256-Prüfsummen aller Archive |

Jedes Archiv enthält einen Ordner `kapitalist-<os>-<arch>/` mit dem Programm `kapitalist` (Windows: `kapitalist.exe`) und
`THIRD-PARTY-NOTICES.txt` (Lizenzhinweise). Das Programm ist rund 121 MB groß, das Archiv rund 42 MB.

**Prüfsumme prüfen** (optional, Archiv und `SHA256SUMS` im selben Ordner):

```
shasum -a 256 -c SHA256SUMS --ignore-missing      # macOS
sha256sum -c --ignore-missing SHA256SUMS          # Linux
Get-FileHash .\kapitalist-windows-amd64.zip -Algorithm SHA256   # PowerShell, Wert mit der Zeile in SHA256SUMS vergleichen
```

**Entpacken:** `tar -xzf kapitalist-<os>-<arch>.tar.gz` (Linux, macOS) bzw. im Explorer Rechtsklick → „Alle extrahieren“ (Windows). Den Ordner an einen
Ort legen, in dem du schreiben darfst (Benutzerordner, nicht `Programme`).

**Starten:** Am besten im Terminal (`./kapitalist` im Ordner; Windows: `.\kapitalist.exe`), damit die Meldungen sichtbar sind; ein Doppelklick
funktioniert auch. Die Konsole zeigt nur Warnungen und die Startzeile „Kapitalist läuft auf Port …“. Beenden mit Strg-C.

- **Erster Start:** Das Programm legt `kapitalist.env` neben sich an, mit einem zufälligen Erstell-Code. Der Code wird **nicht ausgegeben**: aus der Datei
  lesen (Rechte `0600`; unter Windows gelten die Rechte des Ordners, deshalb das Programm in einem eigenen Benutzerordner ablegen). Eine vorhandene Datei wird nie verändert.
- **Konfiguration:** `kapitalist.env` kennt dieselben Schlüssel wie `.env` (siehe Tabelle oben). Echte Umgebungsvariablen haben Vorrang; leere Werte zählen
  als nicht gesetzt. Ein relativer `KAPITALIST_DB_PATH` gilt ab dem Programmordner.
- **Daten:** `data/` neben dem Programm enthält die Datenbank (`data/kapitalist.db`) und den entpackten Client (`data/kapitalist-client`, wird bei jedem Start neu
  geschrieben).
- **Mitspieler im selben WLAN:** `http://<IP-des-Rechners>:3000` öffnen (Port aus `PORT`). Für den QR-Code in der Lobby `KAPITALIST_PUBLIC_URL`
  in `kapitalist.env` setzen. Die Firewall des Systems fragt beim ersten Start evtl. nach Erlaubnis für eingehende Verbindungen: erlauben.

**Warnungen beim ersten Öffnen** (die Programme sind nicht signiert):

- **macOS:** Gatekeeper blockiert das Programm. Ein Control-Klick-Umweg gibt es ab macOS 15 nicht mehr. Stattdessen einmal starten (wird abgelehnt), dann
  Systemeinstellungen → Datenschutz & Sicherheit → „Dennoch öffnen“; oder im Terminal `xattr -d com.apple.quarantine kapitalist`.
- **Windows:** SmartScreen meldet „Der Computer wurde durch Windows geschützt“: „Weitere Informationen“ → „Trotzdem ausführen“.

**Aktualisieren:** Neues Archiv entpacken, das Programm im alten Ordner ersetzen; `kapitalist.env` und `data/` bleiben. Wie im Container kann die
Datenbank bei einer unverträglichen Version zurückgesetzt werden (siehe „Aktualisieren und Zurückrollen“).

**Selbst bauen** (Node in der Version aus `.node-version`):

```
npm run build && npm run sea && npm run sea:smoke
```

Das Ergebnis liegt unter `.sea/dist/` (Archiv für das eigene System); `sea:smoke` startet das gebaute Programm kurz und prüft es.

## Raum, QR-Code und Mitspieler

1. Auf der Startseite Name und **Erstell-Code** eingeben, „Raum erstellen“. Wer ihn erstellt, ist Host.
2. Mitspieler (2 bis 6 insgesamt) öffnen dieselbe Adresse, geben den **Raumcode** (6 Zeichen) ein und wählen ihren Namen.
3. In der Lobby steht der Raumcode und ein **QR-Code**. Er kodiert die Adresse der Seite samt Raumcode (`…/r/<Raumcode>`), nie ein Token.
   - Ist `KAPITALIST_PUBLIC_URL` gesetzt, zeigt der Code diese Adresse, sonst die Adresse, mit der der Host die Seite geöffnet hat.
   - Öffnet der Host die Seite über `localhost` oder `127.0.0.1`, zeigt die Lobby statt des Codes einen Hinweis: Dann die Netzwerkadresse öffnen oder
     `KAPITALIST_PUBLIC_URL` setzen.
4. Der Host startet die Partie, sobald mindestens zwei Spieler da sind.

Das Token eines Spielers liegt im Browser (localStorage). Wer es verliert (anderer Browser, gelöschte Daten), verliert den Platz; der Host kann den
Spieler in der Lobby entfernen, dann kann er neu beitreten.

## Installieren auf dem iPad („Zum Home-Bildschirm“)

Safari → Teilen → „Zum Home-Bildschirm“. Die App startet dann ohne Safari-Leiste und mit eigenem Symbol. Es gibt **keinen Offline-Betrieb** und keinen
Service Worker: Ohne Verbindung zeigt die App nichts Spielbares.

- **Pro Partie nur eine Form benutzen:** entweder alles in Safari oder alles in der installierten App. Die installierte App hat unter iOS einen
  **eigenen Speicher**; das Token aus Safari ist dort nicht vorhanden (und umgekehrt).
- **Vor der ersten Partie installieren** und die App einmal öffnen, nicht mitten im Spiel.
- **Beitreten in der installierten App:** den Raumcode im Startformular eintippen. Ein QR-Code oder ein angetippter Link öffnet die Adresse in Safari.
- Die App startet immer auf dem Startformular, nicht im zuletzt gespielten Raum.

## Host-Funktionen

Alle über das Menü „⋯“ in der Spielerliste bzw. Lobby, mit Bestätigung bei Folgenreichem:

- **Überspringen:** Der Host beendet den Zug eines abwesenden Spielers.
- **Entfernen:** In der Lobby wird der Sitz frei; im Spiel bleibt die Zeile als „entfernt“ und das Token ist wertlos. Der Host kann sich nicht selbst
  entfernen.
- **Übergabe:** Der Host gibt die Host-Rolle an einen anderen, verbundenen Spieler.
- **Zurück zur Lobby:** Nach Spielende (Status beendet) bringt der Host alle in die Lobby; Sitze, Namen und Host bleiben, Entfernte fallen weg.

Ein Zug-Timer existiert nicht. Ist der Host selbst nicht mehr erreichbar, kann bis zum Aufräumen niemand diese Funktionen nutzen.

## Aufräumen

Der Server prüft beim Start und danach stündlich. Ein Raum ohne Aktivität und ohne bestehende Verbindung seit **48 Stunden** wird endgültig gelöscht
(Lobby, laufend, beendet), ohne Vorwarnung. Zeit, in der der Server nicht lief, zählt als Leerlauf. Die 48 Stunden sind fest im Server. Ein Raum, in dem
noch jemand verbunden ist, bleibt immer.

## Tests und Prüfungen

Im Repo-Root, nie im Watch-Modus:

| Befehl                 | Zweck                                                                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `npm test`             | `vitest run` in allen Paketen                                                                                              |
| `npm run typecheck`    | `tsc --noEmit` pro Paket, im Client `svelte-check`                                                                         |
| `npm run format:check` | Prettier (`npm run format` schreibt; `.svelte`-Dateien formatiert Prettier nicht)                                          |
| `npm run smoke`        | End-to-End-Rauchtest gegen den gebauten Server (braucht vorher `npm run build`)                                            |
| `npm run layout`       | Layout-Prüfung mit Playwright gegen den gebauten Server (nach `npm run build`; einmalig `npx playwright install chromium`) |
| `npm run sea`          | baut das Server-Programm und das Archiv unter `.sea/dist/` (nach `npm run build`)                                          |
| `npm run sea:smoke`    | Rauchtest gegen das gebaute Server-Programm (nach `npm run sea`)                                                           |

Der Rauchtest startet einen Server mit temporärer Datenbank und beendet ihn wieder. Nach jedem Test darf kein gestarteter Prozess weiterlaufen.

## Image und Deployment auf k3s

Das Image baut GitHub Actions (`.github/workflows/image.yml`): erst die Prüfung aus `.github/workflows/test.yml` (Build, Typprüfung, Tests,
Formatprüfung, Rauchtest und Layout-Prüfung), dann je ein Image für
`linux/amd64` und `linux/arm64` auf nativen Runnern und ein Multi-Arch-Index unter `ghcr.io/bocrafttv/kapitalist`. Das Image wird nie auf dem Pi gebaut. Bei Pull Requests auf `main` läuft `test.yml` als eigener,
sichtbarer Workflow und `image.yml` baut die Images nur zur Probe, ohne die Prüfung zu wiederholen.

Der Workflow `.github/workflows/release.yml` baut die Server-Programme (Abschnitt „Ohne Container“) auf nativen Runnern für Linux, macOS und Windows
und prüft sie mit `sea:smoke`. Er läuft auch bei Pull Requests (nur bauen und prüfen, nichts veröffentlichen); bei einem Git-Tag `v*` lädt er die
Archive plus `SHA256SUMS` als Release hoch.

| Tag                          | Bedeutung                                                |
| ---------------------------- | -------------------------------------------------------- |
| `sha-<7 Zeichen>`            | fest, die ersten 7 Zeichen des Commits; für das Manifest |
| `main`                       | wandert mit `main`; nie ins Manifest                     |
| `<tag>-arm64`, `<tag>-amd64` | nur eine Architektur                                     |
| `<version>`, `latest`        | nur bei einem Git-Tag `v*`; `latest` nie ins Manifest    |

Fakten zum Container: Bind-Adresse fest `0.0.0.0`, Port `3000`, Start `node apps/server/dist/index.js`, Benutzer `node` (UID 1000), Datenbank
`/data/kapitalist.db` (Volume), `/tmp` beschreibbar, `readOnlyRootFilesystem` möglich. **Genau ein Replikat** (`strategy: Recreate`): Zustand und
Verbindungen liegen im Prozess, die Spielstände in einer SQLite-Datei. Die Ressourcen im Manifest sind Startwerte und nicht gemessen
(`kubectl top pod` während einer Partie).

### Erstes Deployment

1. Voraussetzungen: `kubectl` mit Zugriff auf den Cluster (Kontext prüfen: `kubectl config current-context`), der Pi erreicht `ghcr.io` über HTTPS,
   der Image-Workflow für den gewünschten Commit ist grün.
2. Namespace anlegen:

   ```
   kubectl apply -f deploy/k8s/namespace.yaml
   ```

3. Secret von Hand anlegen, ohne dass der Code in Shell-Historie oder Prozessliste steht (Code mindestens 16 zufällige Zeichen, z. B. mit
   `openssl rand -hex 12` erzeugen und im Passwortmanager speichern):

   ```
   printf 'Erstell-Code: '; read -rs CODE; echo
   printf '%s' "$CODE" | kubectl -n kapitalist create secret generic kapitalist-secret --from-file=KAPITALIST_CREATE_CODE=/dev/stdin
   unset CODE
   kubectl -n kapitalist get secret kapitalist-secret
   ```

   `printf '%s'` ohne Zeilenumbruch ist wichtig: Ein Zeilenumbruch würde Teil des Codes. Den Wert nie ausgeben (`get secret -o yaml` vermeiden).
   `deploy/k8s/secret.example.yaml` ist nur eine Vorlage mit ungültigem Platzhalter und gehört nicht zum Satz.

4. `deploy/k8s/local.env.example` nach `deploy/k8s/local.env` kopieren und `KAPITALIST_PUBLIC_URL` auf die echte Adresse setzen. `local.env` ist nicht
   im Repo.
5. Tag ermitteln: die ersten 7 Zeichen des Commits, der als Image gebaut wurde (nach einem Merge der Merge-Commit auf `main`), z. B. `git rev-parse --short=7 HEAD`.
   Vorher prüfen, dass der Workflow „image“ für diesen Commit grün ist. Ob das Image da ist:
   `docker buildx imagetools inspect ghcr.io/bocrafttv/kapitalist:sha-<7 Zeichen>` zeigt `linux/amd64` und `linux/arm64`.
6. In `deploy/k8s/kustomization.yaml` `newTag` auf `sha-<7 Zeichen>` setzen (die einzige Stelle für den Tag). Kontrolle:
   `kubectl kustomize deploy/k8s | grep image:`.
7. Anwenden und warten:

   ```
   kubectl apply -k deploy/k8s
   kubectl -n kapitalist rollout status deployment/kapitalist
   ```

   Dank `configMapGenerator` bekommt die ConfigMap bei jeder Änderung einen neuen Hash-Namen; `kubectl apply -k` startet den Pod dann von selbst neu. `kubectl -n kapitalist rollout restart deployment/kapitalist` ist nur nötig, wenn sich im Manifest nichts geändert hat.

8. Prüfen:

   ```
   kubectl -n kapitalist get pods,pvc,svc
   kubectl -n kapitalist logs deployment/kapitalist --tail=30
   kubectl -n kapitalist port-forward service/kapitalist 3000:3000
   ```

   Pod `1/1 Running`, PVC `Bound`, keine Neustarts. Im zweiten Terminal `curl http://localhost:3000/healthz` (erwartet `{"ok":true}`).

### Cloudflare-Tunnel (außerhalb des Repos)

Das Repo legt keine Tunnel-Konfiguration an. Eine Zeile in der bestehenden Ingress-Liste, **vor** dem Auffangeintrag (`http_status:404`):

```yaml
- hostname: kapitalist.example.org
  service: http://kapitalist.kapitalist.svc.cluster.local:3000
```

Im Dashboard („Public Hostname“): Hostname `kapitalist.example.org`, Typ HTTP, URL `kapitalist.kapitalist.svc.cluster.local:3000`. In Cloudflare prüfen:
WebSockets an, Rocket Loader und Auto Minify aus. `TRUST_PROXY_HEADER=cf-connecting-ip` steht schon in der ConfigMap; der Dienst darf nur über den
Tunnel erreichbar sein (ClusterIP-Service, kein Ingress, NodePort oder LoadBalancer), sonst lässt sich das Rate-Limit mit einem erfundenen Header umgehen.
Der WebSocket-Leerlauf-Timeout von Cloudflare ist nicht gemessen: Einen Raum 5 Minuten unberührt offen lassen; erscheint „Verbindung wird
wiederhergestellt“, melden.

### Aktualisieren und Zurückrollen

1. Änderung per PR auf `main` mergen; der Image-Workflow läuft von selbst.
2. Tag ermitteln und den grünen Lauf prüfen (Schritt 5 oben).
3. Datenbank sichern (nächster Abschnitt).
4. `newTag` ändern, `kubectl apply -k deploy/k8s`, `kubectl -n kapitalist rollout status deployment/kapitalist`. Die Änderung an `newTag` per PR
   festhalten, damit das Repo zeigt, was läuft.

`Recreate` bedeutet eine kurze Unterbrechung (am besten zwischen zwei Runden); Clients verbinden sich wieder.

**Spielstände überleben Updates nicht zwingend:** Passt die `stateVersion` eines gespeicherten Spiels nicht zur Version des Servers, wird der Raum
beendet (`STATE_UNSUPPORTED`, Hinweis im UI); es gibt keine Migration. Die Datenbank darf zurückgesetzt werden. Ein anderes Datenbankschema
lehnt der Server beim Start ab („unsupported database schema“); dann die Datei löschen.

**Zurückrollen:**

1. `kubectl -n kapitalist scale deployment/kapitalist --replicas=0`
2. `newTag` auf den alten Tag setzen (alte `sha-…`-Tags bleiben in `ghcr.io`).
3. Nur wenn ein alter Stand gebraucht wird: die gesicherte Datei an die Stelle von `kapitalist.db` im Volume legen, `kapitalist.db-wal` und
   `kapitalist.db-shm` vorher löschen, Besitzer `1000:1000`. Pfad des Volumes:
   `kubectl get pv $(kubectl -n kapitalist get pvc kapitalist-data -o jsonpath='{.spec.volumeName}') -o yaml`. Sonst genügt es, die Datei zu löschen
   und neu zu starten.
4. `kubectl apply -k deploy/k8s`, dann `kubectl -n kapitalist scale deployment/kapitalist --replicas=1`.

Der Aufräumer löscht beim Start Räume mit mehr als 48 Stunden Leerlauf (Zeit ohne Server zählt mit): Eine mehr als zwei Tage alte Sicherung ist nach
dem Einspielen sofort leer.

## Datenbank und Sicherung

- Alle Räume, Spieler und Spielstände liegen in einer SQLite-Datei (`KAPITALIST_DB_PATH`, Standard `./data/kapitalist.db`, WAL-Modus; daneben `-wal`
  und `-shm`, alle drei gehören zusammen). `data/` ist nicht im Repo.
- Server-Programm: bei gestopptem Programm `data/kapitalist.db` samt `-wal` und `-shm` kopieren.
- Lokal: am besten bei gestopptem Server die Datei samt `-wal` und `-shm` kopieren.
- Im Cluster ohne Unterbrechung, WAL-sicher über die SQLite-Sicherungsfunktion im laufenden Container:

  ```
  kubectl -n kapitalist exec deployment/kapitalist -- node -e "const {DatabaseSync}=require('node:sqlite'); const d=new DatabaseSync('/data/kapitalist.db'); d.exec(\"VACUUM INTO '/tmp/backup.db'\"); d.close()"
  kubectl -n kapitalist exec deployment/kapitalist -- cat /tmp/backup.db > <sicherungsordner>/kapitalist-$(date +%Y%m%d-%H%M).db
  kubectl -n kapitalist exec deployment/kapitalist -- rm /tmp/backup.db
  chmod 600 <sicherungsordner>/kapitalist-*.db
  ```

  Die Sicherung enthält Spielstände (auch Kartenstapel-Reihenfolgen) und Token-Hashes: privater Ort außerhalb des Repos.

- **Nie** `kubectl delete namespace kapitalist` oder `kubectl delete -k deploy/k8s` ohne Sicherung: `local-path` löscht das Verzeichnis mit dem PVC.
  Zum Abbau Deployment, Service und ConfigMap einzeln löschen, das PVC bewusst zuletzt.

## Fehlersuche

- **„Keine .env gefunden“ / Server startet nicht:** `.env.example` nach `.env` kopieren, `KAPITALIST_CREATE_CODE` mit mindestens 8 Zeichen setzen. Die
  Fehlermeldung nennt nur die Variable, nie den Wert.
- **Seite lädt, aber nichts geht (Dev):** Die Vite-Adresse öffnen, nicht den Serverport. Stimmt `PORT` in `.env`? Port belegt: anderen Port wählen.
- **`npm start` zeigt eine leere Seite oder 404:** `npm run build` fehlt oder ist veraltet (der Server liefert `apps/client/dist`).
- **iPad erreicht den Mac nicht:** gleiches WLAN? Firewall? Mit `http://<adresse>:<port>/healthz` testen.
- **QR-Code fehlt, stattdessen ein Hinweis:** Die Seite wurde über `localhost` geöffnet. Über die Netzwerkadresse öffnen oder `KAPITALIST_PUBLIC_URL`
  setzen (Server neu starten). Auch eine zu lange Adresse zeigt einen Hinweis statt Code.
- **QR-Code führt auf eine falsche Adresse:** `KAPITALIST_PUBLIC_URL` prüfen (Ursprung, richtiger Port), in k3s in `local.env`, danach `kubectl apply -k deploy/k8s` (startet den Pod neu).
- **„Zu viele Fehlversuche“ (429):** Zu viele falsche Eingaben (z. B. Erstell-Code) von derselben IP. Hinter einem Proxy zählt sonst die Proxy-IP: dafür
  `TRUST_PROXY_HEADER` setzen. 429 für alle bedeutet, dass die Variable fehlt oder der Header falsch ist.
- **Verbindung wird „entfernt“ beendet (Code 4004):** Der Host hat den Spieler entfernt; neu beitreten (Lobby) oder Host fragen.
- **Raum plötzlich beendet, Hinweis zur Version:** `STATE_UNSUPPORTED` nach einem Update; der Host kann zurück zur Lobby und neu starten.
- **Räume sind weg:** Der Aufräumer löscht nach 48 Stunden Leerlauf, auch Zeiten, in denen der Server aus war. Auch die Uhrzeit des Pi prüfen (NTP).
- **Server-Programm: „Der Ordner neben dem Programm ist nicht beschreibbar“:** Das Programm braucht Schreibrechte für `kapitalist.env` und `data/`.
  In einen Benutzerordner verschieben (nicht `Programme`, nicht ein schreibgeschütztes Laufwerk).
- **Server-Programm: Erstell-Code vergessen:** in `kapitalist.env` neben dem Programm nachlesen.
- **Server-Programm: „Der Port ist bereits belegt“:** `PORT` in `kapitalist.env` ändern oder das andere Programm beenden.
- **macOS: „kann nicht geöffnet werden“ / Windows: SmartScreen:** siehe „Warnungen beim ersten Öffnen“.
- **Server-Programm: Mitspieler erreichen den Rechner nicht:** gleiches WLAN, Firewall-Abfrage erlaubt, richtige Adresse und Port; Test mit
  `http://<IP-des-Rechners>:3000/healthz`.
- **Frischer Worktree, Tests rot:** `npm ci --ignore-scripts` und `npm run build` vergessen.
- **`ErrImagePull` / `ImagePullBackOff`:** Der Tag existiert nicht (Workflow noch nicht fertig oder rot, Tippfehler in `newTag`) oder der Pi erreicht
  `ghcr.io` nicht (`kubectl -n kapitalist describe pod`). Bei `denied` ist das Paket nicht öffentlich.
- **`exec format error`:** Image für die falsche Architektur; die veröffentlichten Images sind Multi-Arch, beim Selbstbauen `--platform linux/arm64`.
- **`CreateContainerConfigError`:** Das Secret fehlt (Schritt 3). Log `KAPITALIST_CREATE_CODE must be set and at least 8 characters long`: Secret leer,
  zu kurz oder die Vorlage `<TBD>` wurde angewendet.
- **Erstell-Code wird nie akzeptiert:** Zeilenumbruch im Secret (`printf '%s'` nutzen) oder falscher Eintrag.
- **PVC `Pending`:** `local-path` ist nicht Standard-StorageClass (`kubectl get storageclass`).
- **Schreibfehler in `/data` („readonly database“, `EACCES`):** Rechte des Volumes für Benutzer 1000; nach einer Wiederherstellung `chown`.
- **`kubectl kustomize` meldet fehlende `local.env`:** Schritt 4 fehlt.
- **Cloudflare 502/1033:** cloudflared erreicht den Dienst nicht (Name und Port prüfen); 404 von cloudflared: Der Auffangeintrag steht vor der
  Kapitalist-Zeile. `/ws` verbindet nicht: WebSockets in Cloudflare aus, cloudflared zu alt oder Pod nicht bereit.
