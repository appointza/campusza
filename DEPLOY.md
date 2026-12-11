# Deploy Campusza on Linux (campusza.com)

One ASP.NET Core 8 process (Kestrel on `127.0.0.1:5052`) serves the API **and** the built React app.
nginx terminates TLS for `campusza.com` and proxies to it. PostgreSQL holds the data.

Sample files are in [`deploy/`](deploy/):

| File | Goes to |
| --- | --- |
| `deploy/campusza.service` | `/etc/systemd/system/campusza.service` |
| `deploy/nginx-campusza.conf` | `/etc/nginx/sites-available/campusza.conf` |
| `deploy/campusza.env.example` | `/etc/campusza/campusza.env` (fill in, `chmod 600`) |
| `backend/Campusza/appsettings.Example.json` | reference for every setting (placeholders only) |

> **Secrets:** never put real secrets in the repo. Every setting can come from an environment variable
> (standard ASP.NET Core binding: `Section__Key`), and environment variables override `appsettings.json`.
> The committed `appsettings.json` currently contains real credentials: rotate them and keep production
> values only in `/etc/campusza/campusza.env`.

## 1. Server prerequisites (Ubuntu 22.04 / 24.04)

```bash
sudo apt update
sudo apt install -y nginx postgresql-client fonts-dejavu-core certbot python3-certbot-nginx
# ASP.NET Core 8 runtime (Ubuntu 24.04 has it in the archive; on 22.04 add the Microsoft feed first)
sudo apt install -y aspnetcore-runtime-8.0
sudo useradd --system --home /opt/campusza --shell /usr/sbin/nologin campusza
sudo mkdir -p /opt/campusza/app/Logs /etc/campusza
sudo chown -R campusza:campusza /opt/campusza
```

PDF fee receipts use the DejaVu Sans font embedded in the app; `fonts-dejavu-core` is only a fallback.

## 2. Build (on your PC or a build box)

Needs the .NET 8 SDK and Node 20+.

```bash
OUT=$PWD/build-linux/campusza
rm -rf "$OUT"
dotnet publish backend/Campusza/Campusza.csproj -c Release -o "$OUT" --nologo
rm -rf "$OUT/wwwroot"                       # the SPA build replaces it (same as build-campusza.ps1)
cd frontend && npm ci && CAMPUSZA_BUILD_OUT="$OUT" npx vite build --mode production && cd ..
test -f "$OUT/wwwroot/index.html" && echo "build ok"
```

`campusza-urls.json` in the output should be:

```json
{ "backendListen": "http://127.0.0.1:5052", "frontendApiBaseUrl": "" }
```

(`""` = the UI calls the API on the same origin, `https://campusza.com/api`.) `ASPNETCORE_URLS` in the
service file takes precedence over `backendListen` anyway.

## 3. Copy to the server

```bash
rsync -az --delete --exclude Logs/ build-linux/campusza/ user@SERVER:/tmp/campusza-new/
ssh user@SERVER 'sudo rsync -a --delete --exclude Logs/ /tmp/campusza-new/ /opt/campusza/app/ && sudo chown -R campusza:campusza /opt/campusza/app'
```

Do not ship the repo's `appsettings.json` with real secrets; an `appsettings.json` with empty values plus
the environment file is enough.

## 4. Configure secrets (environment variables)

```bash
sudo cp deploy/campusza.env.example /etc/campusza/campusza.env
sudo nano /etc/campusza/campusza.env
sudo chown root:root /etc/campusza/campusza.env && sudo chmod 600 /etc/campusza/campusza.env
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `ASPNETCORE_ENVIRONMENT` | yes (`Production`) | Turns off Swagger and developer pages (set in the service file) |
| `ASPNETCORE_URLS` | yes (`http://127.0.0.1:5052`) | Kestrel listen address, only reachable through nginx (service file) |
| `ConnectionStrings__Campusza` | yes | PostgreSQL connection string (preferred name) |
| `CAMPUSZA_DB_CONNECTION` | alt. | Same, legacy name (used if the one above is empty) |
| `ApplicationSettings__postgresqlconnection` | alt. | Same, appsettings name (lowest priority) |
| `ApplicationSettings__frontendBaseUrl` | yes | `https://campusza.com`, used in emailed links |
| `CAMPUSZA_PUBLIC_BASE_URL` | recommended | Public base URL for email links (overrides the one above in emails) |
| `ApplicationSettings__baseUrl` | no | API base URL; computed from `campusza-urls.json` when unset |
| `ApplicationSettings__jwtsecret` | recommended | Token signing secret (long random string) |
| `CAMPUSZA_SMTP_HOST` / `CAMPUSZA_SMTP_PORT` / `CAMPUSZA_SMTP_ENABLE_SSL` | yes for email | SMTP server (defaults: smtp.gmail.com / 587 / true) |
| `CAMPUSZA_SMTP_USERNAME` / `CAMPUSZA_SMTP_APP_PASSWORD` | yes for email | SMTP login (Gmail: an app password) |
| `CAMPUSZA_SMTP_FROM_EMAIL` / `CAMPUSZA_SMTP_FROM_NAME` | yes for email | Sender |
| `Mail__Host`, `Mail__Port`, `Mail__User`, `Mail__Password`, `Mail__From`, `Mail__FromName`, `Mail__EnableSsl` | alt. | Same SMTP settings under the appsettings `Mail` section |
| `ApplicationSettings__whatsapp__api_key`, `__phone_number_id`, `__api_version`, `__base_url` | optional | WhatsApp OTP sign-in (without them OTP returns "not available", never a 500) |
| `ApplicationSettings__whatsapp__notify_base_url`, `__notify_client_id`, `__notify_auth_key` | optional | WhatsApp notification gateway (previously hard-coded; rotate the old key) |
| `ApplicationSettings__awss3config__iss3enabled`, `__endpoint`, `__accesskey`, `__secretaccesskey`, `__bucketname`, `__path` | optional | S3-compatible file storage |
| `ApplicationSettings__razorpay__key_id`, `__key_secret`, `__is_test_mode` | optional | Razorpay |
| `ApplicationSettings__firebase__server_key`, `__sender_id`, `__project_id` | optional | Push notifications |
| `ApplicationSettings__redis__connection_string`, `__instance_name` | optional | Redis cache; when unset an in-memory cache is used and `/health` does not check Redis |
| `ApplicationSettings__knownProxies` | optional | Extra proxy IPs (comma separated) trusted for `X-Forwarded-*`; loopback is always trusted |

## 5. Database

```bash
sudo -u postgres createuser --pwprompt campusza
sudo -u postgres createdb -O campusza campusza
```

Run the SQL files in `backend/Campusza/Database/migrations/` that your database has not had yet (all of
them are idempotent: `IF NOT EXISTS` / guarded `DO` blocks, safe to re-run), for example:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/Campusza/Database/migrations/20261211_widen_school_notices_audience_parent.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/Campusza/Database/migrations/20261211_add_launch_performance_indexes.sql
```

The app works before these two are applied; they enable guardian-only notices and speed up queries.

## 6. systemd

```bash
sudo cp deploy/campusza.service /etc/systemd/system/campusza.service
sudo systemctl daemon-reload
sudo systemctl enable --now campusza
sudo systemctl status campusza
journalctl -u campusza -f              # console log; files also go to /opt/campusza/app/Logs/
```

## 7. nginx + TLS

```bash
sudo cp deploy/nginx-campusza.conf /etc/nginx/sites-available/campusza.conf
sudo ln -sf /etc/nginx/sites-available/campusza.conf /etc/nginx/sites-enabled/campusza.conf
sudo certbot --nginx -d campusza.com -d www.campusza.com     # first time (or certbot certonly, then reload)
sudo nginx -t && sudo systemctl reload nginx
```

The config sets `client_max_body_size 32m`, proxies `/api/` (and the rest of the site) to
`http://127.0.0.1:5052`, and passes `X-Forwarded-For` / `X-Forwarded-Proto`, which the app reads
(`UseForwardedHeaders`).

## 8. Verify

```bash
curl -s http://127.0.0.1:5052/health            # on the server: Healthy
curl -sI https://campusza.com/ | head -5        # 200, X-Frame-Options: SAMEORIGIN
curl -sI https://campusza.com/swagger           # 404 in Production (Swagger is Development-only)
```

Then sign in as admin, staff, student and guardian, open a fee receipt PDF, and send a test email.

## Updating

Build again (step 2), copy (step 3), run any new migration (step 5), then `sudo systemctl restart campusza`.
