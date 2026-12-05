# Server einrichten (IONOS VPS XS)

Einmalige Schritte auf dem VPS (Debian oder Ubuntu). Danach rollt GitHub Actions jede Änderung auf `main` aus.

## 1. Grundlagen und Firewall

```sh
apt update && apt upgrade -y
apt install -y caddy rsync unzip ufw unattended-upgrades
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable
```

In `/etc/ssh/sshd_config` `PasswordAuthentication no` setzen und `systemctl reload ssh`.

## 2. Benutzer und Ordner

```sh
useradd --system --home /opt/ev --shell /usr/sbin/nologin ev
useradd --create-home --shell /bin/bash deploy
mkdir -p /opt/ev/pb_data /etc/ev
chown deploy:ev /opt/ev && chmod 2750 /opt/ev   # setgid: neue Dateien gehören zur Gruppe ev
chown ev:ev /opt/ev/pb_data && chmod 700 /opt/ev/pb_data
```

- `ev` führt PocketBase aus und darf nur in `pb_data` schreiben.
- `deploy` ist der Benutzer für GitHub Actions. Er legt Programm, `pb_public`, `pb_hooks` und `pb_migrations` ab, aber nie `pb_data`.

## 3. Verschlüsselungsschlüssel

```sh
umask 077
echo "PB_ENCRYPTION_KEY=$(openssl rand -hex 16)" > /etc/ev/pocketbase.env
chown root:ev /etc/ev/pocketbase.env && chmod 640 /etc/ev/pocketbase.env
```

Den Schlüssel zusätzlich an einem sicheren Ort (Passwortmanager) aufbewahren. Ohne ihn sind gespeicherte SMTP- und S3-Zugangsdaten nach einer Wiederherstellung nicht lesbar.

## 4. Dienste

```sh
cp pocketbase.service /etc/systemd/system/
cp sudoers-deploy /etc/sudoers.d/ev-deploy && chmod 440 /etc/sudoers.d/ev-deploy
cp Caddyfile /etc/caddy/Caddyfile   # vorher die Domain eintragen
systemctl daemon-reload
systemctl enable pocketbase
systemctl reload caddy
```

Der erste Start erfolgt mit dem ersten Deploy, weil vorher noch kein Programm in `/opt/ev` liegt.

## 5. Deploy-Schlüssel für GitHub

Auf dem eigenen Rechner:

```sh
ssh-keygen -t ed25519 -f ev-deploy -C "github-actions deploy" -N ""
```

- Inhalt von `ev-deploy.pub` auf dem VPS in `/home/deploy/.ssh/authorized_keys` eintragen.
- Im GitHub-Repo unter Settings → Secrets and variables → Actions anlegen:
  - Secret `DEPLOY_SSH_KEY`: Inhalt von `ev-deploy` (privater Schlüssel)
  - Secret `DEPLOY_KNOWN_HOSTS`: Ausgabe von `ssh-keyscan -t ed25519 <server>`
  - Variable `DEPLOY_HOST`: Hostname oder IP des VPS
  - Variable `DEPLOY_URL`: z. B. `https://ev.example.at`
  - Variable `DEPLOY_ENABLED`: `true`, erst wenn alles oben erledigt ist

Solange `DEPLOY_ENABLED` nicht `true` ist, baut der Workflow nur und rollt nichts aus.

## 6. Nach dem ersten Deploy

1. Über einen SSH-Tunnel (`ssh -L 8090:127.0.0.1:8090 deploy@<server>`) `http://127.0.0.1:8090/_/` öffnen und den Superuser anlegen. Den Link dafür zeigt `journalctl -u pocketbase` beim ersten Start.
2. Im Dashboard unter Settings:
   - MFA für Superuser einschalten
   - Rate limiting einschalten
   - SMTP für Passwort-Zurücksetzen eintragen
   - Backups: täglich, Ziel S3 = Cloudflare R2 (eigener Bucket nur für Backups)
3. Unter „users“ die beiden Elternteile anlegen, unter „persons“ die Tochter und beide Elternteile (jeweils mit verknüpftem Benutzer), unter „accounts“ die Konten.
4. Einmal im Monat ein Backup testweise wiederherstellen.
