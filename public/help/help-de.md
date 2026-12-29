# Hilfe

Neu hier? Die [Tutorials](#/tutorials) dauern jeweils ein paar Minuten.

## Tastenkürzel

| Taste | Was sie tut |
| --- | --- |
| `Ctrl K` | Dokumente suchen oder einen Befehl ausführen. Auf dem Mac `⌘` statt `Ctrl`. |
| `E` | Das geöffnete Dokument bearbeiten |
| `Ctrl S` | Beim Bearbeiten speichern |
| `[` und `]` | Die Bereiche links und rechts ein- oder ausblenden |
| `/` | Auf der veröffentlichten Website suchen |

## Häufige Aufgaben

- **Bearbeiten** ändert das geöffnete Dokument. Beim Speichern wählst du den aktuellen Branch oder **Neuer Branch**.
- Füge ein Bild in den Editor ein oder ziehe es hinein, um es hochzuladen.
- **Umbenennen oder verschieben** steht im Menü mit den drei Punkten. Auf einer veröffentlichten Website funktioniert die alte Adresse weiter.
- Um einen älteren Text zurückzuholen, öffne **Versionsbaum**, wähle die Version und dann **Wiederherstellen**.
- Ziehe einen Bereich an seinem Titel, um ihn zu verschieben. **Einstellungen**, **Layout** bietet dasselbe als Listen.
- **Einstellungen**, **Darstellung** ändert Name, Logo und Farben für alle.
- **Einstellungen**, **Daten** speichert alles auf main in einer Datei, liest so eine Datei wieder ein oder löscht alles.
- **Statistik** im Menü mit deinem Namen zeigt Änderungen pro Woche und die Dokumente, die am längsten niemand angefasst hat.
- **Nach Updates suchen** unter [Über Informer](#/about) fragt bei GitHub nach einer neueren Version. **Einstellungen**, **Website** kann das täglich tun.

## Wenn etwas schiefgeht

### Jemand anderes hat das Dokument zuerst gespeichert

Dein Text steht noch im Editor. Speichere erneut, wähle **Neuer Branch** und führe beide Versionen in der Prüfung zusammen.

### Ein Branch steht in Konflikt mit main

Öffne seine Prüfung und wähle **Aus main aktualisieren**. Das Dokument zeigt dann beide Texte zwischen `<<<<<<<` und `>>>>>>>`. Behalte, was du möchtest, lösche die Markierungen, speichere und übernimm den Branch.

### Deine Sitzung ist abgelaufen

Eine Anmeldung gilt sieben Tage. Melde dich in einem anderen Tab an, geh zurück und speichere.

### Ich kenne das Passwort nicht

Alle nutzen dasselbe Passwort. Wer den Server betreibt, legt es als `INFORMER_PASSWORD` fest. Eine Änderung meldet alle ab.

### Ein Agent kann sich nicht verbinden

Vielleicht wurde sein Token entfernt. Erstelle ein neues unter **Einstellungen**, **Agenten**. Agenten schreiben in alle Branches außer `main`. Ein abgelehnter Schreibversuch auf `main` ist also normal.

### Der Server ist nicht erreichbar

Dein offener Text geht nicht verloren. Lass den Tab offen und speichere erneut, sobald der Server wieder da ist.

## Wo deine Daten liegen

Alles liegt auf dem Server, auf dem Informer läuft, in seinem Datenordner: Dokumente und ihr Verlauf in `docs.git`, Kommentare in `comments.json`, Agenten-Tokens in `auth.json`. Layout, Sprache und Farben werden in diesem Browser gespeichert.

[Datenschutz](#/privacy) zeigt, was gespeichert wird, wie lange, und was den Server verlässt.

## Fehler melden

Unter [Über Informer](#/about) öffnet eine Schaltfläche einen Fehlerbericht, in dem deine Version schon steht.
