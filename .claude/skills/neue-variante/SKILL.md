---
name: neue-variante
description: Adds a new rule variant (lobby option) to Kapitalist following the RuleConfig pattern, end to end from engine to lobby, docs and smoke test. Use when a new game option or variant is requested.
---

# Neue Variante hinzufügen (RuleConfig-Muster)

Varianten leben in `GameState.rules` (`RuleConfig`). Es gibt **keine DB-Spalten und keine Migrationen**:
Lobby-Einstellungen stehen in `rooms.settings_json`. Ist die Regel unklar, zuerst als offene Frage in
`docs/rules.md` eintragen und fragen.

Schritte (jeweils mit Tests, danach typecheck, test, build):

1. **Regeltext:** neuer Abschnitt in `docs/rules.md` mit Werten, Standard, Verhalten und Testspezifikation.
   Markierung erst nach Umsetzung auf **[umgesetzt]** setzen.
2. **Engine-Typ und Default:** Feld in `RuleConfig` (`packages/engine/src/types.ts`) als geschlossene
   Literal-Union oder Boolean; Standardwert in `packages/engine/src/rules/defaults.ts`. Engine liest
   `state.rules.<feld>` am passenden Hook. `STATE_VERSION` erhöhen, wenn sich die Form von `GameState` ändert
   (alte Spiele werden dann sauber beendet, keine Migration).
3. **zod:** Feld im `settings`-Schema (`packages/shared/src/ws.ts`, mindestens ein Feld weiterhin Pflicht) und im
   `roomViewSchema` (`packages/shared/src/view.ts`). Server übernimmt es über `settings_json` und kopiert es beim
   Start in `rules`.
4. **Lobby:** eine `ChoiceGroup` in der Lobby (eigene kleine Komponente, falls die Lobby wächst), nur der Host darf
   ändern; deutsche Texte.
5. **Tests:**
   - Engine-Unit-Tests mit Seed-`Rng` und festen Erwartungswerten.
   - Kombination mit **allen anderen Varianten**: Bot-Spiele (`playbot`) über das Kreuzprodukt der Varianten,
     Invarianten prüfen, kein `INTERNAL`.
   - Server-Test: Einstellung setzen, Start, Wert in `rules`, nur Host darf.
6. **Smoke:** eigener Abschnitt in `scripts/smoke/` (Variante setzen, Spiel starten, Wirkung prüfen).
7. **Doku:** `docs/protocol.md` (neues Feld), `ROADMAP.md` (Status). `rules.md`-Abschnitt auf **[umgesetzt]**.
