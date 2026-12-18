# QRCR: QR-Code Creator

Webseite zum Erstellen von QR-Codes: **https://qrcr.zinit.ch**

Alles läuft lokal im Browser, es werden keine Daten an einen Server geschickt.

## Funktionen

- **Inhaltstypen:** Link, Text, E-Mail, Telefon, SMS, WLAN, Kontakt (vCard), Standort, Termin (Kalender)
- **Rahmen:** ohne, Linie, gestrichelt, rund, gefüllt, Sprechblase, mit Text oben und Untertitel
- **Farben:** Vorder- und Hintergrund, Farbverlauf, eigene Farbe für die Ecken, transparenter Hintergrund, Farbvorlagen
- **Stil:** Module als Quadrate, abgerundet, Punkte oder Rauten; Ecken eckig, abgerundet, Blatt oder Kreis
- **Logo** in der Mitte (mit automatisch hoher Fehlerkorrektur)
- **Grössen** von 64 bis 8192 px Breite, Export als PNG, JPG, SVG oder WEBP, Kopieren in die Zwischenablage
- **Konfig-Export/-Import** als JSON-Datei, um einen Code später weiterzubearbeiten (auch per Drag & Drop)
- Einstellungen werden automatisch im Browser gespeichert
- Versionsnummer in Kopf- und Fusszeile

## Entwicklung

Reines HTML/CSS/JavaScript ohne Build-Schritt. Lokal starten:

```sh
npx http-server . -p 8080
```

| Datei | Zweck |
| --- | --- |
| `index.html` | Seite |
| `css/style.css` | Gestaltung (hell/dunkel) |
| `js/version.js` | **Versionsnummer** – bei jeder Änderung erhöhen und in `CHANGELOG.md` eintragen |
| `js/types.js` | Inhaltstypen und deren Formate |
| `js/render.js` | Erzeugt das Bild als SVG (Vorschau und Export) |
| `js/app.js` | Bedienung, Speichern, Import/Export |
| `js/vendor/qrcode.js` | [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 von Kazuhiko Arase (MIT) |
| `assets/logo.svg` | Logo |

## Veröffentlichung

GitHub Pages aus dem Branch `main` (Ordner `/`), eigene Domain über die Datei `CNAME`.
DNS: `CNAME`-Eintrag `qrcr` → `zinit-ch.github.io`.

„QR Code“ ist eine eingetragene Marke der DENSO WAVE INCORPORATED.
