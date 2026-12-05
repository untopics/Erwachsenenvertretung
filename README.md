# Erwachsenenvertretung

App für Eltern, die als gerichtliche Erwachsenenvertreter ihrer Tochter in Österreich handeln. Fahrten, Ausgaben, Kontakte, Angelegenheiten und Dokumente werden einmal erfasst. Daraus entstehen der jährliche Lebenssituationsbericht ans Gericht, ein Steuerblatt je Elternteil für die Arbeitnehmerveranlagung und Einreichpakete für die ÖGK.

**Quelle der Wahrheit für Anforderungen und Planung ist das App-Plan-Dokument** („Erwachsenenvertretung Tracker – Requirements & App Plan“, als Claude Doc geteilt). Fallbezogene Angaben und Gesundheitsdaten stehen nur dort und verschlüsselt auf den Geräten und in S3, nie in diesem Repository.

## Architektur

- **Offline-first PWA** (React, Vite, TypeScript) auf GitHub Pages, ohne eigenen Server. Installierbar auf iPhone, Android und PC.
- **Append-only Event-Log** in IndexedDB. Jede Änderung ist ein Event (Zufalls-ID, Geräte-ID, HLC-Zeitstempel, Record-Typ, Record-ID, Operation, Payload, Schemaversion). Der aktuelle Stand wird aus den Events berechnet. Gelöscht wird nur durch ein Lösch-Event; der Verlauf bleibt.
- **Sync und Backup über AWS S3** (eu-central-1). Jedes Gerät lädt seine neuen Events als verschlüsselten Batch `events/<geräte-id>/<nummer>` hoch, mit `If-None-Match: *`, also nie überschreibend. Belege liegen verschlüsselt unter `files/<schlüssel-hash>`. Sync beim Start, kurz nach dem Speichern, bei Netz-Rückkehr, beim Zurückholen der App und per Knopf.
- **Konflikte**: Pro Datensatz gewinnt der neueste Zeitstempel, bei Gleichstand die Geräte-ID. Beide Versionen bleiben im Log, die App markiert „auf zwei Geräten geändert“ und kann die andere Version wiederherstellen.
- **Verschlüsselung** im Gerät mit AES-GCM 256 (Web Crypto). Der S3-Objektname ist als Zusatzdaten gebunden. Dateinamen sind HMAC-Werte, sie verraten nichts über den Inhalt.
- **Geräte-Beitritt** per Setup-QR (Bucket, Region, Access Key, Datenschlüssel, Haushalts-ID), verschlüsselt mit einer PIN (PBKDF2, 600 000 Runden). Ein gedruckter QR ist die Notfall-Wiederherstellung.

## Grundregel: wessen Geld?

Jede Buchung hängt an einem Konto, und der Besitzer des Kontos entscheidet:

- Konto der Tochter: gehört ins gerichtliche Ledger, erscheint nie in einem Steuerblatt.
- Konto eines Elternteils (oder beider): zählt für das Steuerblatt dieses Elternteils.

Ein Konto darf nicht gleichzeitig der Tochter und einem Elternteil gehören.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/core/` | Event-Log, HLC, Zustand und Konflikte, Verschlüsselung, S3, Sync (ohne UI, mit Tests) |
| `src/app/` | Sitzung, automatische Synchronisation, React-Hooks, Beschriftungen |
| `src/ui/` | Bildschirme: Einrichtung, Erfassung, Verlauf, Mehr |
| `scripts/s3-mock.mjs` | Kleiner S3-Ersatz für lokale Tests, nie für echte Daten |
| `docs/aws-setup.md` | Einmalige AWS-Einrichtung: Bucket, IAM, Bucket-Policy, CORS |
| `.github/workflows/pages.yml` | Typprüfung, Tests, Build und Deploy auf GitHub Pages |

## Entwickeln

Voraussetzung: Node.js 22.

```sh
npm install
npm test               # Unit-Tests (Event-Log, Sync, Krypto)
npm run dev            # App unter http://localhost:5173
node scripts/s3-mock.mjs 9000   # optional: lokaler S3-Ersatz
```

Mit dem S3-Ersatz: „Neuen Haushalt anlegen“, unter „Erweitert“ den Endpunkt `http://127.0.0.1:9000` eintragen, Bucket und Schlüssel beliebig. Nur erfundene Daten verwenden.

## Betrieb

1. AWS einrichten nach [`docs/aws-setup.md`](docs/aws-setup.md).
2. GitHub: Settings → Pages → Source „GitHub Actions“. Jeder Push auf `main` veröffentlicht die App unter `https://untopics.github.io/Erwachsenenvertretung/`. Für ein privates Repository braucht GitHub Pages einen kostenpflichtigen GitHub-Plan; das Repository enthält keine Daten und kann auch öffentlich sein.

## Stand

- [x] Event-Log, Sync, Verschlüsselung, Konfliktregel
- [x] Setup-QR mit PIN, Beitritt per Kamera oder Text, Druck, Schlüsselwechsel nach Geräteverlust
- [x] Erfassung: Fahrt, Ausgabe mit Belegfoto und „bezahlt von“, Kontakt, Angelegenheit, Termin
- [x] Verlauf mit Konfliktmarkierung, Löschen, Belege öffnen
- [x] Personen und Konten verwalten
- [x] Lebenssituationsbericht-Entwurf aus Kontakten, Wohnsituation, Terminen und Angelegenheiten, mit editierbarer Vorlage, Druck als PDF
- [x] Jahresexport CSV (Fahrten, Ausgaben, Kontakte und Angelegenheiten)
- [x] Bearbeiten bestehender Einträge
- [x] Steuerblatt je Elternteil mit Belegliste, Regeltabelle 2026, Einnahmen und Erstattungen
- [x] ÖGK-Pakete mit Prüfung (Strecke, Befreiung, Bestätigung), Einreichung und Zahlungsstatus
- [x] Dokumente mit Datei, Frist und Gültigkeit; Erinnerungen (Fristen, Ablauf, Bestellungsende, Bericht, offene Erstattungen)
- [ ] Änderungsüberwachung Familienbeihilfe/Pflegegeld, Komplett-Export, Belegerkennung (spätere Phasen)
