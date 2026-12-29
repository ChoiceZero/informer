# Tutorials

## Ein Dokument ändern und prüfen lassen

1. Öffne ein Dokument und wähle **Bearbeiten**. Links steht der Text, rechts das Ergebnis.
2. Ändere einen Satz und wähle **Speichern**.
3. Beschreibe, was du geändert hast. Wähle unter **Art des Speicherns** den Eintrag **Zur Prüfung senden**. Mitwirkende haben keine Wahl: Ihre Änderungen gehen immer in eine Prüfung.
4. Wähle unten **Zur Prüfung senden**. Du bist jetzt in der Prüfung: Grüne Zeilen sind neu, rote sind weg. Dein Team findet sie unter [Prüfungen](#/reviews).
5. Ein Editor wählt **In main übernehmen**. Der [Versionsbaum](#/tree) öffnet sich und zeigt, wie dein Branch in `main` mündet.

## Jemanden einladen

1. Geh als Admin zu [Einstellungen, Sicherheit](#/settings/security).
2. Gib unter **Personen** einen Namen ein, wähle eine Rolle und dann **Person hinzufügen**. **Mitwirkender** passt für die meisten: Sie schlagen vor, ein Editor übernimmt.
3. Kopiere den Link und schicke ihn nur dieser Person. Wer ihn zuerst benutzt, wählt ein Passwort oder verbindet ein Konto wie Google, wenn du das eingeschaltet hast.
4. Um zu ändern, was jemand darf, wähle in der Liste eine andere Rolle. Sie gilt sofort.

## Einen Agenten eine Änderung vorschlagen lassen

1. Geh zu [Einstellungen, Agenten](#/settings/agents), gib einen Namen wie `Claude` ein und wähle **Token erstellen**.
2. Kopiere den Befehl für Claude Code und führe ihn in einem Terminal aus. Für andere Clients kopierst du den zweiten Text in deren MCP-Einstellungen. Das Token wird nur einmal angezeigt.
3. Bitte den Agenten: „Lies das Dokument Welcome in Informer und schlage einen klareren ersten Absatz vor.“
4. Neben **Prüfungen** erscheint eine Zahl. Öffne die Prüfung, um die Änderung zu sehen. Ein eckiges Zeichen steht für einen Agenten, ein rundes für einen Menschen.
5. Noch nicht richtig? Schreib unter **Kommentare**, was du möchtest, und bitte den Agenten, sie zu lesen. Wenn alles stimmt, wähle **In main übernehmen**.

## Eine Website veröffentlichen und eine Version behalten

1. Geh zu [Einstellungen, Website](#/settings/site) und wähle **Veröffentlichen**. Alle, die den Server erreichen, können `main` jetzt ohne Anmeldung lesen.
2. Öffne die Adresse, die auf `/docs` endet, um die Website zu sehen.
3. Zurück in den Einstellungen gibst du unter **Versionen** `1.0` ein und wählst **main als Version speichern**.
4. Ändere ein Dokument auf `main`. Die Website zeigt den neuen Text, `/docs/@1.0` weiterhin den alten.
5. Um die Website abzuschalten, wähle **Veröffentlichung beenden**.
