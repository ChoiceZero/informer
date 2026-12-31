# Datenschutz

Informer läuft auf einem Server, den du oder deine Organisation ausgesucht hat. Der Entwickler von Informer bekommt davon nichts: keine Analyse, keine Werbung, keine automatischen Absturzberichte. Die Person, die den Server betreibt, entscheidet, wer Zugang hat, und ist für die Daten darauf verantwortlich.

## Was auf dem Server liegt

| Was | Wo | Wie lange |
| --- | --- | --- |
| Dokumente, Bilder, Einstellungen und ihr Verlauf | `docs.git` | Bis alles gelöscht wird. Wer ein Dokument entfernt, entfernt nicht seine älteren Versionen. |
| Der Name, den du beim Anmelden eingegeben hast, an jeder deiner Änderungen | `docs.git` | So lange wie der Verlauf |
| Kommentare in Prüfungen mit dem Namen der Person | `comments.json` | Bis der Branch in der App gelöscht wird. Beim Übernehmen dort geschieht das auch, außer jemand hat ihn inzwischen ergänzt. |
| Personen: Name, Rolle, ein verschlüsseltes Passwort, das niemand zurücklesen kann, und die Nummer jedes verbundenen Kontos | `auth.json` | Bis ein Admin die Person entfernt |
| Wer einen Branch angelegt hat | `owners.json` | Bis der Branch in der App gelöscht wird. Beim Übernehmen dort geschieht das auch, außer jemand hat ihn inzwischen ergänzt. |
| Agenten: Name, Grenzen, wer sie verbunden hat, wann sie zuletzt genutzt wurden, und ein Fingerabdruck ihrer Geheimnisse | `auth.json` | Bis der Agent getrennt wird |
| Was Agenten getan haben: Zeit, Name des Agenten, Dokument, Branch, die Wörter, nach denen er gesucht hat, und warum er abgelehnt wurde, mit seiner Netzwerkadresse, wenn sie der Grund war | `activity` | 30 Tage und bis zu 2 weitere, bis die Datei dieses Tages gelöscht wird |
| Wohin die statische Website übertragen wird, mit dem Zugriffstoken dafür | `deploy.json` | Bis ein Admin **Vergessen** wählt oder alles gelöscht wird |
| Die Netzwerkadresse und der Name, die zu einem falschen Passwort gehören | Nur im Arbeitsspeicher | 15 Minuten, oder bis der Server neu startet |

Neben deinem Namen braucht git eine Adresse. Informer erfindet eine aus dem Namen, die auf `informer.local` endet. Nach deiner echten fragt es nie.

Hat der Server kein Passwort, nimmt er den Namen des Computerkontos, unter dem er läuft.

## Was in deinem Browser liegt

- Ein Cookie, das dich sieben Tage angemeldet hält. Es enthält deinen Namen oder deine Nummer in der Personenliste und das Enddatum, signiert, damit niemand sie ändern kann.
- Layout, Sprache, Farben und zugeklappte Ordner. Sie bleiben in diesem Browser.

Während du dich mit einem Konto von anderswo anmeldest, zum Beispiel Google, gibt es zehn Minuten lang ein zweites Cookie. Es stellt sicher, dass die Antwort zu dir gehört.

Wer die veröffentlichte Website liest, bekommt kein Cookie. Nur die Wahl zwischen hell und dunkel bleibt im eigenen Browser gespeichert.

## Was den Server verlässt

- **Nach Updates suchen** fragt bei GitHub die Liste der Releases ab. Das ist aus, bis du den Knopf drückst oder die tägliche Suche einschaltest. GitHub sieht die Adresse des Servers.
- **Änderungsprotokoll** holt dieselbe Liste, wenn jemand die Seite öffnet.
- Die Anmeldung mit GitHub, Google, Microsoft, GitLab, Discord oder einem anderen Anbieter öffnet dessen Seite in deinem Browser, wenn ein Admin das eingeschaltet hat. Danach fragt der Server dort, welches Konto sich angemeldet hat, und behält nur dessen Nummer. Bei GitHub liest er auch den öffentlichen Namen. Er fragt nicht nach deiner Adresse oder deinen Kontakten und behält kein Token.
- **Fehler melden** öffnet GitHub in deinem Browser. Version, Browser und Art des letzten Fehlers sind schon eingetragen. Gesendet wird erst, wenn du es sendest, und der Bericht ist öffentlich.
- **Statische Website bereitstellen** sendet alles, was Besucher lesen können, an das Git-Repository, das ein Admin eingetragen hat, mit dem Zugriffstoken dafür. Das geschieht nur, wenn ein Admin die Schaltfläche drückt. Was der Host dieses Repositorys behält, liegt bei ihm.
- Ein Agent, den du verbindest, kann alle Dokumente und Branches lesen, außer du beschränkst ihn auf einzelne Ordner. Was sein Anbieter mit dem Text macht, liegt bei diesem Anbieter.
- Ein Bild, das ein Dokument von einer anderen Website lädt, verrät dieser Website die Adresse aller, die es lesen.

Ist `main` öffentlich, kann jeder, der den Server erreicht, die Dokumente darauf lesen. Dasselbe gilt für jeden anderen Branch, den ein Admin öffentlich gemacht hat.

## Daten ansehen, mitnehmen oder löschen

**Einstellungen**, **Daten** exportiert Dokumente und Einstellungen und kann alle Dokumente, ihren Verlauf, Branches, Kommentare, Agenten und ihre Aktivität löschen. Personen und Anmeldearten bleiben: Entferne sie unter **Einstellungen**, **Sicherheit**. Nur Admins sehen beide Seiten. Eine Kopie von `docs.git` enthält den ganzen Verlauf. Um einen einzelnen Namen oder Text aus dem Verlauf zu entfernen, muss ihn die Person, die den Server betreibt, mit git umschreiben.
