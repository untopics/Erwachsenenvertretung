# Erwachsenenvertretung

App für Eltern, die als gerichtliche Erwachsenenvertreter ihrer Tochter in Österreich handeln. Fahrten, Ausgaben, Kontakte, Angelegenheiten und Dokumente werden einmal erfasst. Daraus entstehen der jährliche Lebenssituationsbericht ans Gericht, ein Steuerblatt je Elternteil für die Arbeitnehmerveranlagung und Einreichpakete für die ÖGK.

**Quelle der Wahrheit für Anforderungen und Planung ist das App-Plan-Dokument** („Erwachsenenvertretung Tracker – Requirements & App Plan“, als Claude Doc geteilt). Fallbezogene Angaben und Gesundheitsdaten stehen nur dort und in der Datenbank, nie in diesem Repository.

## Grundregel

Jeder Euro hält fest, wessen Geld es war. Jede Buchung hängt an einem Konto, und der Besitzer des Kontos entscheidet:

- Konto der Tochter: gehört ins gerichtliche Ledger, erscheint nie in einem Steuerblatt.
- Konto eines Elternteils (oder beider): zählt für das Steuerblatt dieses Elternteils.

Ein Konto darf nicht gleichzeitig der Tochter und einem Elternteil gehören (Prüfung in `pb_hooks`).

## Aufbau

| Pfad | Inhalt |
|---|---|
| `web/` | PWA (React + Vite), wird nach `pb_public/` gebaut |
| `pb_migrations/` | Datenbankschema und Regeltabelle 2026, als Migrationen |
| `pb_hooks/` | Geschäftsregeln und eigene API-Routen (JavaScript) |
| `deploy/` | systemd-Unit, Caddyfile, Server-Anleitung |
| `scripts/` | Hilfsskripte, z. B. Download der fest eingestellten PocketBase-Version |
| `.github/workflows/deploy.yml` | Build, Smoke-Test, Deploy per rsync/SSH |

`pb_data/` (Datenbank und Belege) kommt nie ins Repository.

PocketBase ist auf die Version in `.pocketbase-version` festgelegt (derzeit 0.40.6), weil PocketBase noch vor 1.0 ist und sich zwischen Versionen ändern kann.

## Lokal entwickeln

Voraussetzung: Node.js 22.

```sh
scripts/fetch-pocketbase.sh          # lädt ./pocketbase
./pocketbase serve                   # Migrationen laufen beim Start, Dashboard unter http://127.0.0.1:8090/_/
cd web && npm install && npm run dev # PWA unter http://localhost:5173, API wird an PocketBase weitergeleitet
```

Beim ersten Start einen Superuser anlegen (Link steht in der Ausgabe), dann im Dashboard:

1. unter „users“ einen Benutzer pro Elternteil anlegen (Selbstregistrierung ist abgeschaltet),
2. unter „persons“ die Tochter (`represented`) und beide Elternteile (`representative`, mit verknüpftem Benutzer),
3. unter „accounts“ die Konten mit ihrem Besitzer.

Schemaänderungen im Dashboard schreibt PocketBase automatisch als neue Datei nach `pb_migrations/`. Diese Dateien mitcommitten.

Zum Testen nur erfundene Daten verwenden.

## API

- `GET /api/ev/tax-sheet/{jahr}/{personId}`: Kosten, die ein Elternteil im Jahr getragen hat, nach Kategorie, abzüglich Erstattungen, mit den verwendeten Buchungen. Gemeinsame Konten werden getrennt ausgewiesen. Fahrten werden zur Information mit dem Kilometergeld aus der Regeltabelle bewertet. Arbeitsunterlage, keine Steuerberatung.

## Betrieb

Siehe [`deploy/README.md`](deploy/README.md). Das Ausrollen ist abgeschaltet, bis der VPS eingerichtet ist und die Repository-Variable `DEPLOY_ENABLED` auf `true` steht. Bis dahin baut und testet der Workflow nur.

## Stand

Grundgerüst für das MVP:

- [x] Schema: Personen, Konten, Fahrten, Buchungen mit Belegen, Ereignisse (Kontakte, Angelegenheiten, Termine), Dokumente, Regeltabelle
- [x] Erfassung in der PWA: Fahrt, Ausgabe mit Belegfoto, Kontakt und Angelegenheit, letzte Einträge
- [x] Steuerblatt-Route mit der Regel „Geld der Tochter nie im Steuerblatt“
- [ ] Entwurf des Lebenssituationsberichts aus Kontakten und Angelegenheiten, mit editierbarer Vorlage
- [ ] Jahresexport als CSV/PDF
- [ ] Offline-Erfassung (Warteschlange, wenn kein Netz)
- [ ] ÖGK-Einreichpakete, Erinnerungen, Änderungsüberwachung (spätere Phasen laut Plan)
