---
name: umsetzen
description: Implements a phase or a larger task in Kapitalist with the planner → parallel implementer waves → review workflow. Use when a ROADMAP phase or a larger change is to be built.
---

# Umsetzen (Workflow für Phasen und größere Aufgaben)

Gilt für die Hauptsession. Schritte der Reihe nach; nur bei offenen Regelfragen oder „Nicht tun“-Punkten anhalten.

## 1. Sitzungsstart

1. `CLAUDE.md`, `ROADMAP.md` und `docs/rules.md` lesen und dem Nutzer in wenigen Sätzen zusammenfassen
   (aktuelle Phase, Status, offene Fragen).
2. Eigenen Branch prüfen (nie `main`). `git status` muss sauber sein.
3. Abhängigkeiten installieren, falls `node_modules` fehlt: `npm ci`, danach `npm run build`
   (der Client löst `@kapitalist/shared` über `dist` auf).

## 2. Planen

1. Agent `planner` starten. Im Prompt: Phase/Aufgabe aus `ROADMAP.md`, Wünsche des Nutzers, Referenzdateien.
2. Den zurückgegebenen Plan unverändert nach `.work/plan.md` schreiben (gitignored, nur für diese Session).
3. Plan prüfen: Dateilisten innerhalb einer Welle überschneiden sich nicht, `npm install` nur in einer Aufgabe
   pro Welle, jede Aufgabe hat Akzeptanzkriterien und Tests. Sonst `planner` nachbessern lassen.
4. **Stopp nur**, wenn der Plan offene Regelfragen voraussetzt oder etwas aus „Nicht tun“ berührt:
   Frage nummeriert in `docs/rules.md` (Abschnitt „Offene Fragen“) eintragen und den Nutzer fragen.
   Sonst ohne OK weiter.

## 3. Ausführen (pro Welle)

1. Alle Aufgaben der Welle **in einer Nachricht parallel** als `implementer`-Agents starten, je Agent genau eine
   Aufgaben-ID. Implementer committen nicht.
2. Nach der Welle in der Hauptsession, Ausgabe zeigen:
   ```
   npm run typecheck
   npm test
   npm run build
   npm run format:check   # sobald vorhanden
   ```
   (`npm run smoke`, sobald vorhanden, mindestens nach der letzten Welle.)
3. Grün: Änderungen prüfen (`git status`, nur erwartete Dateien), einen Commit pro Welle
   („Phase N, wave M: …“), pushen.
4. Rot: den zuständigen `implementer` mit der Fehlerausgabe reparieren lassen. Höchstens **2 Versuche** pro
   Welle; danach anhalten und dem Nutzer berichten (Fehler, Vermutung, Stand).
5. Erst wenn alles grün ist, die nächste Welle.

## 4. Abschluss

1. `rules-reviewer` und `leak-auditor` parallel starten.
2. Befunde fixen (selbst oder per `implementer`), danach erneut typecheck, test, build, smoke.
3. `CLAUDE.md` (nur Regeln, Architektur, Konventionen; schlank, kein Verlauf), `ROADMAP.md` (Status, offene Punkte,
   bekannte Probleme) und `docs/rules.md` aktualisieren. Keine Plan-Dateien und kein HANDOFF ins Repo.
4. Commit, Push, ein PR pro Phase gegen `main`. Gemergt wird nur mit OK des Nutzers.
5. Bericht an den Nutzer: was gebaut ist, Prüfergebnisse, offene Fragen, manuelle Schritte.
