# Tutorials

## Ein Dokument ändern und prüfen lassen

1. Öffne ein Dokument und wähle **Bearbeiten**. Mitwirkende sehen stattdessen **Änderung vorschlagen**. Links steht der Text, rechts das Ergebnis.
2. Ändere einen Satz und wähle **Speichern**.
3. Beschreibe, was du geändert hast. Wähle unter **Art des Speicherns** den Eintrag **Zur Prüfung senden**. Auf `main` haben Mitwirkende keine Wahl: Ihre Änderungen gehen immer in eine Prüfung.
4. Wähle unten **Zur Prüfung senden**. Du bist jetzt in der Prüfung: Grüne Zeilen sind neu, rote sind weg. Dein Team findet sie unter [Prüfungen](#/reviews).
5. Ein Editor wählt **In main übernehmen**. Der [Versionsbaum](#/tree) öffnet sich und zeigt, wie dein Branch in `main` mündet.

## Jemanden einladen

1. Geh als Admin zu [Einstellungen, Sicherheit](#/settings/security).
2. Gib unter **Personen** einen Namen ein, wähle eine Rolle und dann **Person hinzufügen**. **Mitwirkender** passt für die meisten: Sie schlagen vor, ein Editor übernimmt.
3. Kopiere den Link und schicke ihn nur dieser Person. Wer ihn zuerst benutzt, wählt ein Passwort oder verbindet ein Konto wie Google, wenn du das eingeschaltet hast.
4. Um zu ändern, was jemand darf, wähle in der Liste eine andere Rolle. Sie gilt sofort.

## Einen Agenten eine Änderung vorschlagen lassen

1. Geh zu [Einstellungen, Agenten](#/settings/agents) und kopiere den Befehl für Claude Code oder den Text für andere Clients. Das können Mitwirkende, Redakteure und Admins.
2. Starte den Agenten und melde dich von dort bei Informer an. In Claude Code gibst du `/mcp` ein. Hier öffnet sich eine Seite: Prüfe, wer fragt, und wähle **Zulassen**. Ohne `https` oder ohne Browser nimmst du **Token erstellen**.
3. Bitte den Agenten: „Lies das Dokument Welcome in Informer und schlage einen klareren ersten Absatz vor.“
4. Neben **Prüfungen** erscheint eine Zahl. Öffne die Prüfung, um die Änderung zu sehen. Ein eckiges Zeichen steht für einen Agenten, ein rundes für einen Menschen.
5. Noch nicht richtig? Schreib unter **Kommentare**, was du möchtest, und bitte den Agenten, sie zu lesen. Wenn alles stimmt, wähle **In main übernehmen**.

## Eine Website veröffentlichen und eine Version behalten

1. Geh zu [Einstellungen, Website](#/settings/site), schalte **Öffentlich** neben `main` ein und wähle **Veröffentlichen**. Alle, die den Server erreichen, können `main` jetzt ohne Anmeldung lesen.
2. Öffne die Adresse, die auf `/docs` endet, um die Website zu sehen.
3. Zurück in den Einstellungen gibst du unter **Versionen** `1.0` ein und wählst **main als Version speichern**.
4. Ändere ein Dokument auf `main`. Die Website zeigt den neuen Text, `/docs/@1.0` weiterhin den alten.
5. Um die Website abzuschalten, schalte **Öffentlich** neben `main` und allen anderen öffentlichen Branches aus.
6. Um einen Branch zu zeigen, der noch nicht übernommen ist, schalte **Öffentlich** neben ihm ein. **Vorschau** zeigt vorher seine Seiten.
7. Um die Website ohne Informer zu hosten, gib unter **Statische Website** ihre Adresse ein. **Statische Website exportieren** lädt die Dateien herunter, und **Statische Website bereitstellen** überträgt sie in einen Git-Branch, den GitHub Pages anzeigen kann.

## Der veröffentlichten Website dein Aussehen geben

1. Geh als Admin zu [Einstellungen, Vorschau](#/settings/preview). Das Beispiel oben zeigt, wie die Website aussehen würde.
2. Wähle unter **Logo und Name** neben **Logo** die Schaltfläche **Datei wählen** und nimm ein Bild.
3. Wähle unter **Farben** ein **Farbschema**. Mit **Dunkel** unter dem Beispiel siehst du den anderen Modus.
4. Stell unter **Leisten** die **Obere Leiste** auf das ganze Fenster und ergänze unter **Links in der oberen Leiste** eine Zeile wie `Blog https://example.com/blog`.
5. Wähle **Speichern** und dann **Vorschau öffnen**. Ist die Website veröffentlicht, sehen Besucher das neue Aussehen sofort.

## Die Seitenleiste ändern

1. Geh als Admin zu [Einstellungen, Seitenleiste](#/settings/sidebar). Die Seitenleiste neben der Seite ändert sich, während du ausprobierst.
2. Wähle unter **Farben** einen **Hintergrund**. Text und Linien passen sich an, damit alles lesbar bleibt. **Zurücksetzen** stellt eine Farbe wieder her.
3. Schalte unter **Einträge** ab, was du nicht brauchst, und verschiebe den Rest mit den Pfeilen.
4. Ergänze Adressen, die dein Team oft braucht, unter **Eigene Links**, eine pro Zeile.
5. Wähle **Speichern**. Alle bekommen die neue Seitenleiste.
