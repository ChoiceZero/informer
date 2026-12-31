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

- **Bearbeiten** ändert das geöffnete Dokument. Beim Speichern wählen Editoren **In main committen** oder **Zur Prüfung senden**. Mitwirkende sehen stattdessen **Änderung vorschlagen**, und was sie speichern, geht immer in eine Prüfung.
- **Vorschau** links zeigt die Dokumente so, wie andere sie lesen. **Diese Seite bearbeiten** unten in der Liste führt zurück.
- Füge ein Bild in den Editor ein oder ziehe es hinein. Es wird zusammen mit dem Text gespeichert.
- **Umbenennen oder verschieben** steht im Menü mit den drei Punkten. Auf einer veröffentlichten Website funktioniert die alte Adresse weiter.
- Um einen älteren Text zurückzuholen, öffne **Versionsbaum**, wähle die Version und dann **Wiederherstellen**.
- Ziehe einen Bereich an seinem Titel, um ihn zu verschieben. **Einstellungen**, **Layout** bietet dasselbe als Listen.
- **Einstellungen**, **Darstellung** ändert Name, Logo und Farben für alle.
- **Einstellungen**, **Seitenleiste** ändert Farben, Größen, Einträge und Links der Seitenleiste.
- **Einstellungen**, **Vorschau** ändert die veröffentlichte Website: Logo, Farbschema, Leisten, Bereiche, Links und das HTML der Seite. Ein Beispiel zeigt das Ergebnis vor dem Speichern.
- **Einstellungen**, **Sicherheit** fügt Personen hinzu, legt fest, was sie dürfen, und wählt die Anmeldearten. Nur Admins sehen das.
- **Einstellungen**, **Agenten** verbindet KI-Agenten, legt fest, was jeder lesen und ändern darf, hält sie an und zeigt, was sie getan haben. Mitwirkende und Redakteure sehen ihre eigenen Agenten, Admins alle.
- **Einstellungen**, **Daten** speichert alles auf main in einer Datei, liest so eine Datei wieder ein oder löscht alles.
- **Statistik** im Menü mit deinem Namen zeigt Änderungen pro Woche und die Dokumente, die am längsten niemand angefasst hat.
- **Nach Updates suchen** unter [Über Informer](#/about) fragt bei GitHub nach einer neueren Version. **Einstellungen**, **Website** kann das täglich tun.

## Wenn etwas schiefgeht

### Jemand anderes hat das Dokument zuerst gespeichert

Dein Text steht noch im Editor. Speichere erneut, wähle **Zur Prüfung senden** und führe beide Versionen in der Prüfung zusammen.

### Ein Branch steht in Konflikt mit main

Öffne seine Prüfung und wähle **Aus main aktualisieren**. Das Dokument zeigt dann beide Texte zwischen `<<<<<<<` und `>>>>>>>`. Behalte, was du möchtest, lösche die Markierungen, speichere und übernimm den Branch.

### Deine Sitzung ist abgelaufen

Eine Anmeldung gilt sieben Tage. Melde dich in einem anderen Tab an, geh zurück und speichere.

### Ich kann ein Dokument nicht ändern

Deine Rolle steht unten links neben deinem Namen. Leser lesen, Mitwirkende schlagen Änderungen vor, Editoren committen in `main` und übernehmen Prüfungen, Admins verwalten zusätzlich den Arbeitsbereich. Ein Admin kann deine Rolle ändern.

### Ich habe mein Passwort vergessen

Ein Admin kann dir unter **Sicherheit** mit **Neuer Link** einen Link schicken. Damit wählst du ein anderes Passwort. Er gilt eine Woche. Admins ohne anderen Zugang nutzen `INFORMER_PASSWORD`, das festlegt, wer den Server betreibt, zusammen mit einem Namen, den niemand auf der Liste hat. Eine Änderung meldet alle ab, die es benutzt haben.

### Ein Agent kann sich nicht verbinden

Öffne ihn unter **Einstellungen**, **Agenten**. Die Seite zeigt, ob er angehalten ist, ob seine Zeit abgelaufen ist und unter **Aktivität**, warum er abgelehnt wurde. **Fortsetzen** startet einen angehaltenen Agenten wieder. Ist seine Zeit abgelaufen, bringt ihn **Neues Token** oder ein erneutes Verbinden mit seinen Grenzen zurück. Kein Agent kann in `main` schreiben, eine Ablehnung dort ist also normal.

### Der Server ist nicht erreichbar

Dein offener Text geht nicht verloren. Lass den Tab offen und speichere erneut, sobald der Server wieder da ist.

## Wo deine Daten liegen

Alles liegt auf dem Server, auf dem Informer läuft, in seinem Datenordner: Dokumente und ihr Verlauf in `docs.git`, Kommentare in `comments.json`, wer welchen Branch angelegt hat in `owners.json`, Personen und Agenten-Tokens in `auth.json` und was Agenten in den letzten 30 Tagen getan haben im Ordner `activity`. Layout, Sprache und Farben werden in diesem Browser gespeichert.

[Datenschutz](#/privacy) zeigt, was gespeichert wird, wie lange, und was den Server verlässt.

## Fehler melden

Unter [Über Informer](#/about) öffnet eine Schaltfläche einen Fehlerbericht, in dem deine Version schon steht.
