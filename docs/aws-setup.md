# AWS einrichten (einmalig)

Die App hat keinen eigenen Server. Ein S3-Bucket in Frankfurt ist Sync-Punkt und Backup. Er sieht nur verschlüsselte Daten.

Ersetze unten `ev-familie-daten` durch deinen Bucket-Namen, `123456789012` durch deine AWS-Kontonummer und `https://untopics.github.io` durch die Adresse, unter der die App läuft (nur Schema und Host, ohne Pfad).

## 1. Bucket anlegen

In der S3-Konsole:

- Name: z. B. `ev-familie-daten`, Region **eu-central-1 (Frankfurt)**
- **Block Public Access**: alles an (Standard)
- **Bucket Versioning**: Enable
- Verschlüsselung: Standard (SSE-S3) reicht; die App verschlüsselt zusätzlich selbst

## 2. IAM-Benutzer für die App

IAM → Users → Create user `ev-app`, **ohne** Konsolenzugang. Inline-Policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "List",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::ev-familie-daten"
    },
    {
      "Sid": "ReadWrite",
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject"],
      "Resource": "arn:aws:s3:::ev-familie-daten/*"
    }
  ]
}
```

Kein `s3:DeleteObject`: Die App kann nichts löschen. Danach unter „Security credentials“ einen **Access Key** anlegen (Typ „Application running outside AWS“). Key ID und Secret braucht das erste Gerät.

## 3. Bucket-Policy: nur Erstanlage, nie überschreiben

Bucket → Permissions → Bucket policy. Diese Policy lehnt jeden Upload ohne `If-None-Match` ab. Damit kann ein bestehender Event-Batch auch mit gestohlenem Schlüssel nicht ersetzt werden.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyPutWithoutIfNoneMatch",
      "Effect": "Deny",
      "Principal": { "AWS": "arn:aws:iam::123456789012:user/ev-app" },
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::ev-familie-daten/*",
      "Condition": { "Null": { "s3:if-none-match": "true" } }
    }
  ]
}
```

Quelle: [Amazon S3 – enforce conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes-enforce.html).

## 4. CORS

Bucket → Permissions → Cross-origin resource sharing (CORS):

```json
[
  {
    "AllowedOrigins": ["https://untopics.github.io"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

## 5. Erstes Gerät

1. App öffnen, auf dem Handy **zum Home-Bildschirm hinzufügen** (wichtig auf dem iPhone, sonst kann Safari die Daten nach 7 Tagen löschen).
2. „Neuen Haushalt anlegen“: Bucket, Region, Access Key ID, Secret, PIN (mindestens 6 Ziffern).
3. Unter „Mehr“: Tochter, beide Elternteile und die Konten anlegen, „Ich bin“ wählen.
4. „Setup-QR anzeigen“ → **drucken** und bei den Gerichtsunterlagen aufbewahren. Die PIN getrennt davon notieren.

## 6. Weitere Geräte

App öffnen → „Mit Setup-QR beitreten“ → QR scannen → PIN. Danach unter „Mehr“ „Ich bin“ wählen.

## Notfälle

- **Handy verloren**: In IAM den Access Key von `ev-app` deaktivieren und einen neuen anlegen. Auf jedem verbliebenen Gerät unter „Mehr → Zugangsschlüssel ersetzen“ eintragen, dann einen neuen Setup-QR drucken und den alten vernichten. Das verlorene Handy kommt ohne gültigen Schlüssel nicht mehr an den Bucket; seine lokalen Daten schützt nur die Gerätesperre.
- **Alle Geräte weg**: Gedruckten QR scannen, PIN eingeben. Alle Daten kommen aus dem Bucket zurück.

## Kosten

Einige hundert MB Belege und Events: wenige Cent pro Monat.
