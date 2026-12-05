# CrowdSec Web UI

A lightweight, self-hosted web dashboard for [CrowdSec](https://www.crowdsec.net/), laid out like the CrowdSec Console. It shows your alerts and active decisions, maps attacks on a world map, manages your Security Engines (machines, bouncers, Hub, simulation, console options), allowlists and dynamic-DNS entries, imports public blocklists, sends notifications and aggregates Prometheus metrics from several CrowdSec agents.

- **No build step, no dependencies.** The server is plain Node.js and the frontend is vanilla JavaScript.
- **Single container.** It talks to your CrowdSec Local API (LAPI) as a machine, and to `cscli` through the Docker socket.
- **Bilingual.** English by default, French available, switchable live from *Settings*. Dark, light and system themes.

---

## Table of contents

- [Features](#features)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Prebuilt Docker image](#prebuilt-docker-image)
- [Configuration](#configuration)
- [Metrics from multiple agents](#metrics-from-multiple-agents)
- [External blocklists](#external-blocklists)
- [Security](#security)
- [API](#api)
- [Project structure](#project-structure)
- [Data and persistence](#data-and-persistence)
- [Troubleshooting](#troubleshooting)

---

## Features

### Interface
- **Console-like layout:** sidebar grouped by area (Overview, Threats, Security Engine, Configuration), breadcrumb top bar with a global search (an IP opens its details, any other text searches alerts; press `/` to focus it), a user menu, and a page header with a description and actions on every page. Neutral graphite theme with a restrained indigo accent and AA contrast, in dark, light or system mode.
- **Saved views everywhere:** on Alerts, Decisions, World map and Statistics, save the current filters and options under a name, apply, rename or delete them, and mark one as the default view of the page.
- **Shareable links:** the current filters are kept in the URL (e.g. `#alr?q=country%3DUS&g=1`), so a copied link opens the same view, even after signing in.

### Monitoring
- **Dashboard:** KPIs (alerts, unique IPs, countries, scenarios, banned IPs across all origins with the local / blocklist / CAPI split, coverage, events), a Console-style activity chart (tabs for alerts, prevented attacks, unique IPs and events with their totals; bars stacked by attack category, hourly or daily, with a legend showing each category's total and share), and top rankings (scenarios, targets, categories, countries, banned countries, AS / hosting providers, IPs, ban type and origin). Periods: 1 h, 24 h, 48 h, 7 d, 30 d or *All* (everything the LAPI still keeps).
- **Click to filter:** click a country, scenario, IP, AS or category on the dashboard to open the matching Alerts or Decisions view, already filtered.
- **Attack map** (vector, no tiles, no API key), laid out like the CrowdSec Console attack map:
  - *Replay* mode draws an arc from each alert's source to your server at the moment it happened; *Volume* mode shows bubbles sized by the number of alerts per country. Countries are shaded red by attack volume;
  - overlay panels for top scenarios, malevolent IPs and top attack origins, plus alert / unique IP / scenario / country counters, all accumulated up to the timeline cursor;
  - a **timeline** with a smooth activity curve, date ticks and a hover readout: *Live* mode draws an arc when an attack arrives and fades it out after 5 min, 30 min or 2 h (data is refreshed every 15 s while the map is live); press play to replay the selected period at 0.5x to 4x, or drag the cursor anywhere on the curve. Period chips (1H to 7D), adjustable arc trail, fullscreen and copy-link buttons;
  - hover an arc for details (IP, country, AS, scenario, category, alert and decision counts, last seen), or click it to pin the details with *Inspect* and *Ban* actions;
  - a table of attacks for the selected time window under the map, filterable by clicking a country.
- **Alerts:** a *Visualizer* panel with facets (source IP, source AS, country, scenario, target, service, machine, origin): one click includes a value, `−` excludes it. A query language is also available (`scenario:ssh AND country:CN OR as:ovh`, `target=example.com`, `status=404 AND uri:.env`, `date>=2026-12-01`), plus time-range chips, removable active-filter chips, group by IP, column sorting, pagination, and CSV / JSON export.
  - **Targets and request details:** each alert shows the attacked domain (`target_fqdn` / `target_host` from the alert context or the events, otherwise the service), and optionally the URI, user-agent, HTTP method and status, service, type (logs or WAF), event count, machine and origin. Pick the columns in the *Columns* menu; the choice is kept per browser.
  - **Bulk actions:** select alerts and delete them (with their decisions) in one go; ban an IP or delete an alert straight from its row.
  - **Alert details:** scenario (with a link to the Hub), location, IP / range with a CrowdSec CTI link and AS, target, machine, the decisions taken with their status, the alert context, and an events table (timestamp, domain, method, path, status, user-agent…).
- **Decisions:** facets (type, origin, scenario, country, AS), ban date, human-readable remaining time, sorting, de-duplication, pagination, and CSV / JSON export.
- **Statistics (long-term history):** daily aggregates kept 12 months by default (`STATS_DAYS`), so history goes beyond the LAPI retention. Periods of 7 days to 12 months, comparison with the previous period plus fixed *last 7 days*, *last 30 days* and *this month* comparisons, activity per day or per week stacked by category, activity by hour of day, a monthly summary, top IPs, repeat offenders, new IPs, top targets and paths, and machines that went silent.
- **Sites:** one page per targeted domain (from the alert context `target_fqdn`, otherwise the service). Each site card shows alerts, unique IPs, countries, the share of banned IPs and a sparkline; the site page adds the activity chart, targeted paths, user-agents, HTTP statuses, scenarios, countries, IPs, AS and a 12-month weekly history.
- **Weekly report:** a summary of the past week (alerts, unique IPs, coverage, alerts per day, top countries, sites, scenarios, paths, AS and IPs, new recurring IPs, new countries) compared with the previous week. Generated automatically on the chosen day and hour (server time, `TZ`), kept for 26 weeks, printable to PDF, and sent to the notification channels you pick (ntfy, Gotify, webhook, or Apprise for email), in French or English.
- **Metrics:** Prometheus metrics aggregated from several CrowdSec instances. Summary cards (bouncer API calls, alerts posted by machines, AppSec requests and blocks, whitelist hits, log lines read and unparsed, parse success rate and average parsing time), a card per remediation component (decision API mode live / stream / mixed, empty vs non-empty responses, routes) and per log processor (alert posts, heartbeats, other calls), log lines read / parsed / unparsed per server and file with a parse-rate bar, plus scenarios, LAPI latency and parsing time tables.

### Security Engine
These pages need the Docker socket: they run `cscli` inside the CrowdSec container.
- **Security Engines:** log processors (machines) and remediation components (bouncers) as cards or tables, with online / stale / offline / pending status, versions (outdated ones are flagged) and last heartbeat or pull. Add, validate or delete machines (a new machine's credentials are shown once, ready to paste into `local_api_credentials.yaml`), add or delete bouncers (a new bouncer's API key is shown once). Machines that never send a heartbeat (scripts, dashboards, this UI) are shown as *API client* instead of offline, and only CrowdSec agents are compared with the local engine version to flag outdated ones.
- **Hub:** collections, parsers, scenarios, post-overflows, contexts and AppSec configs and rules, with search and status filters (installed, updates, tainted, local, available). Install, upgrade or remove items, update the hub index or upgrade everything. A detail drawer shows the description, labels (behaviour, MITRE ATT&CK, CVE, confidence), references, dependencies and the YAML source.
- **Scenarios:** installed scenarios with their alert count, recent activity, last alert and simulation switch, including scenarios that only run on remote agents. Each scenario has a sheet with its recent alerts, top countries and IPs, and a link to all its alerts.
- **Simulation & Console:** turn simulation mode on globally or per scenario, and manage the data shared with the CrowdSec Console (custom, manual, tainted, context, console management).
- **Bouncer effectiveness:** what each bouncer actually blocked, from the usage metrics bouncers send to the LAPI (`cscli metrics show bouncers`, CrowdSec 1.6+): blocked requests, packets and volume, processed traffic, active decisions, and a breakdown by origin (local detection, community, manual, blocklists).
- **Restart CrowdSec:** a banner appears when a change needs a restart, and restarts the CrowdSec container in one click (Docker restart API; the UI waits until it is running again).

### Response
- **Quick ban:** from any IP, choose a preset duration (1h, 24h, 7d, 30d) or a custom one, a type (`ban`, `captcha`, `throttle`) and a reason.
- **IP details:** active decisions covering the IP, recent alerts, country, AS and range, plus a copy button that also works over plain HTTP.
- **CrowdSec CTI reputation:** with a free CTI API key (set `CTI_API_KEY` or paste it in *Settings*), the IP sheet shows the reputation (malicious, suspicious, known, safe), confidence, background noise score, behaviors, known attacks, classifications and false positives, CVEs, targeted countries, first and last seen, and the aggressiveness / threat / trust / anomaly scores. Lookups are made on demand only (one token each), cached for 7 days and counted against a monthly budget (120 by default, the Community key quota); read-only users only see cached results.
- **One-click unban** and allowlist removal, always behind a confirmation dialog that shows the exact target.
- **Allowlists:** create or delete lists, add or remove IPs and CIDR ranges with an optional expiry, and check whether an IP is allowlisted. Deleting a list also stops the DDNS tracking that fed it. Adding an IP also lifts its existing bans.
- **Dynamic DNS:** add a domain name; its A and AAAA records are re-resolved on a schedule and the allowlist is kept in sync.

### Automation
- **Blocklist import:** 36 built-in public feeds (Spamhaus DROP IPv4 and IPv6, Firehol, IPsum, Blocklist.de, AbuseIPDB, Emerging Threats, C2 Intel Feeds, HaGeZi Threat Intelligence…) plus custom feeds. The large aggregated lists (Data-Shield, Avastel, HaGeZi TIF, Romain Marcoux) are off by default.
  - Feeds are de-duplicated, allowlists are respected, and a dry-run mode is available.
  - Live progress, plus per-feed status: last run, IPs read, new, skipped, pushed, full error message.
- **Notifications:**
  - Channels: ntfy, Gotify, generic webhooks and Apprise, with custom HTTP headers.
  - Rules: alert threshold, alert spike, new alert, new ban, new CVE, LAPI availability.
  - Delivery history can be searched and cleared.

### Operations
- **Connection settings:** LAPI URL, machine ID and password, LAPI bouncer key and Prometheus metrics URLs can be edited in *Settings*. Values saved there override the environment variables, apply without a restart, and the LAPI login is tested before saving; *Test* checks the LAPI and every metrics URL. Secrets are never sent back to the browser.
- **Health panel:** LAPI connectivity and response time, Docker / `cscli` access, last statistics collection, DDNS status and blocklist import status.
- **Read-only mode:** for the whole instance, or for a dedicated viewer account.
- **Audit log** of every change, in JSON Lines format.

---

## Requirements

- Docker and Docker Compose.
- A running CrowdSec instance whose LAPI is reachable from the container.
- For allowlist and DDNS writes: the UI must run **on the same host as the CrowdSec LAPI container**, with access to the Docker socket (it runs `cscli` through `docker exec`).
- Outbound Internet access from the browser to load the world map data from jsDelivr / unpkg and flag images from flagcdn.com. All JavaScript, including D3, is bundled and served locally. The server needs Internet access to geolocate itself (`ipwho.is`) and to download blocklists.

---

## Quick start

**1. Register a machine for the UI** on the host running the LAPI:

```bash
docker exec crowdsec cscli machines add webui -p 'change-me'
```

**2. Edit `docker-compose.yml`.** At minimum set `LAPI_URL`, `MACHINE_PASSWORD`, `AUTH_PASS` and, optionally, `METRICS_URLS`:

```yaml
services:
  crowdsec-ui:
    build: .
    container_name: crowdsec-ui
    restart: unless-stopped
    ports:
      - "3000:3000"
    volumes:
      - ./data:/data                                  # persistent state
      - /var/run/docker.sock:/var/run/docker.sock     # required for allowlists (cscli)
    environment:
      LAPI_URL: "http://192.168.0.10:8080"
      MACHINE_ID: "webui"
      MACHINE_PASSWORD: "change-me"
      AUTH_USER: "admin"
      AUTH_PASS: "a-strong-password"
      CROWDSEC_CONTAINER: "crowdsec"
      METRICS_URLS: "Pi5=http://192.168.0.10:6060/metrics;VPS=http://10.0.0.2:6060/metrics"
```

**3. Start it:**

```bash
docker compose up -d --build
```

**4. Open** `http://<host>:3000` and sign in on the login page with `AUTH_USER` / `AUTH_PASS`.

> Put the UI behind a reverse proxy with TLS if it is reachable from outside your LAN: without HTTPS, the password and the session cookie travel in clear text.

---

## Prebuilt Docker image

A GitHub Actions workflow (`.github/workflows/docker.yml`) builds and publishes a multi-architecture image (`linux/amd64` and `linux/arm64`, so it runs on a Raspberry Pi) to GitHub Container Registry.

| Event | Published tags |
|---|---|
| Push to `main` | `latest`, `main`, `sha-<commit>` |
| Git tag `v2.2.0` | `2.2.0`, `2.2`, `2` |
| Pull request | built only, nothing published |

To use it instead of building locally, replace `build: .` with `image:` in `docker-compose.yml`:

```yaml
services:
  crowdsec-ui:
    image: ghcr.io/sloodmx/crowdsec-ui:latest   # or a fixed version, e.g. :2.2.0
```

Then update with:

```bash
docker compose pull && docker compose up -d
```

To publish a versioned release, push a tag:

```bash
git tag v2.2.0 && git push origin v2.2.0
```

Images carry an SBOM and build provenance attestations. Dependabot keeps the GitHub Actions and the Node base image up to date.

## Configuration

All settings are environment variables. Only the LAPI credentials are mandatory.

| Variable | Default | Description |
|---|---|---|
| `LAPI_URL` | `http://crowdsec:8080` | CrowdSec Local API URL. |
| `MACHINE_ID` | (none, required) | Machine name registered with `cscli machines add`. |
| `MACHINE_PASSWORD` | (none, required) | Password of that machine. |
| `LAPI_USER_AGENT` | `curl/8.23.0` | User-Agent sent to the LAPI (some proxies filter it). |
| `LAPI_BOUNCER_KEY` | (none) | Optional bouncer key (`cscli bouncers add blocklist-import`). Used to skip IPs that are already banned during blocklist imports. |
| `AUTH_USER` / `AUTH_PASS` | (none) | Admin account (HTTP Basic). If `AUTH_USER` is empty, the UI is unauthenticated. |
| `READONLY_USER` / `READONLY_PASS` | (none) | Optional read-only account. |
| `READ_ONLY` | `false` | `true` disables every write action for everyone. |
| `CROWDSEC_CONTAINER` | `crowdsec` | Name of the CrowdSec container used for `cscli`. |
| `DOCKER_SOCKET` | `/var/run/docker.sock` | Path of the Docker socket inside the container. |
| `DATA_DIR` | `/data` | Where state files are stored. |
| `AUDIT_FILE` | (none) | Path of the audit log, e.g. `/data/audit.log`. |
| `STATS_DAYS` | `365` | Days of daily statistics to keep (long-term history, sites history, weekly reports). |
| `CTI_API_KEY` | | CrowdSec CTI API key (can also be set in *Settings*). |
| `CTI_MONTHLY_LIMIT` | `120` | Maximum CTI lookups per month (Community key quota). |
| `CTI_CACHE_DAYS` | `7` | How long a CTI result is reused without a new lookup. |
| `DDNS_INTERVAL` | `300` | Seconds between DNS re-resolutions (minimum 30). |
| `METRICS_URLS` | (none) | `Name=URL;Name=URL` list of Prometheus endpoints. |
| `MAP_SERVER_LAT` / `MAP_SERVER_LON` | auto | Force the server position on the map. |
| `MAP_SERVER_NAME` | auto | Server name shown in the map tooltip. |
| `TRUST_PROXY` | `false` | Set to `true` behind a reverse proxy: the client IP (rate limiting, audit, self-ban protection) is read from the last `X-Forwarded-For` hop. |
| `ALLOWED_HOSTS` | (any) | Comma-separated list of accepted `Host` headers, e.g. `crowdsec.example.com,192.168.0.10`. Blocks DNS-rebinding attacks. |
| `GEOIP_LOOKUP` | `true` | Set to `false` to never send unknown IPs to `ipwho.is` for country / AS lookup. |
| `FEED_MAX_BYTES` | `26214400` | Maximum size of a downloaded blocklist (25 MB). |
| `FEED_CONCURRENCY` | `3` | Blocklist feeds downloaded in parallel (1 to 8). |
| `PORT` | `3000` | HTTP port inside the container. |

The server position is detected automatically from the public IP of the LAPI host, or from the container's own IP, via `ipwho.is` (no key required).

---

## Metrics from multiple agents

On each CrowdSec instance, expose Prometheus metrics in `config.yaml`:

```yaml
prometheus:
  enabled: true
  level: full
  listen_addr: 0.0.0.0
  listen_port: 6060
```

Restart CrowdSec, then list every endpoint in `METRICS_URLS`. The **Metrics** page can show one source at a time or all of them combined.

---

## External blocklists

Bulk imports can add tens of thousands of decisions and drown out real attacks. They are therefore **hidden by default** everywhere: dashboard, map, alerts, decisions and statistics. A toggle in the top bar, **Include external blocklists**, shows them again. A badge next to it shows how many decisions are hidden and breaks them down by origin on hover.

A decision is treated as an external blocklist when **any** of these is true:

- its origin is `blocklist-import` (this UI), `cscli-import` (`cscli decisions import`) or `lists` (CrowdSec Console blocklists);
- its scenario or reason mentions a blocklist or an import (`external/blocklist (…)`, `external_blocklist`, `import …`, `lists:…`);
- it belongs to an alert with 50 or more decisions, or to an alert whose source is `0.0.0.0`. CrowdSec agents create one decision per alert; only bulk imports create hundreds at once.

Community decisions from CAPI are always hidden.

> **Performance note.** The LAPI returns every alert with *all* of its decisions, and there is no way to exclude imports in the query. Large imports therefore make each LAPI call slow, which matters most on a Raspberry Pi. The UI works around this with an always-warm server cache. Alerts are loaded once for the last 30 days at startup; every period (1 h to 30 d) is a date filter on that copy, so switching periods is instant. New alerts are fetched incrementally every 20 s and the whole window is reloaded every 10 minutes. Active decisions are fetched separately in the background, and a ban, unban or deletion updates the cache immediately instead of forcing a full reload. The sidebar shows how long the last full LAPI load took.

---

## Security

A full security audit was done for v2.2.0. See **[SECURITY.md](SECURITY.md)** for the threat model, the findings and their fixes, the accepted risks, a hardening checklist and how to report a vulnerability.

In short:

- **Authentication:** a login page creates a session stored in an `HttpOnly`, `SameSite=Strict` cookie (`Secure` over HTTPS). Sessions end after 12 h of inactivity or 24 h, or last up to 30 days with *Remember me*, and the sidebar has a sign-out button. Credentials are compared in constant time. A client IP is blocked for 10 minutes after 20 failed attempts, and logins, logouts and failures are written to the audit log. Behind a reverse proxy, set `TRUST_PROXY=true`.
- **Scripts:** API calls can still authenticate with HTTP Basic (`curl -u user:pass`); the browser never shows the native login pop-up.
- **CSRF protection:** every write request must carry the header `X-Requested-With: crowdsec-ui`. The UI sends it automatically. For scripts:
  ```bash
  curl -u admin:pass -H 'X-Requested-With: crowdsec-ui' -H 'Content-Type: application/json' \
       -X POST http://host:3000/api/ban -d '{"ip":"203.0.113.7","duration":"24h","type":"ban"}'
  ```
- **Safe bans:** ranges broader than /8 (IPv4) or /32 (IPv6) are refused, and banning a range that contains your own IP needs an explicit confirmation (`"force": true` through the API).
- **No third-party scripts:** D3 is bundled and TopoJSON is decoded by a small local module, so the Content-Security-Policy allows scripts from `'self'` only.
- **Secrets:** notification tokens, custom header values and the CTI API key are never returned to the browser, and are masked in logs and errors.
- **Container:** the provided `docker-compose.yml` runs with a read-only filesystem, `no-new-privileges` and no Linux capabilities.

> Mounting the Docker socket gives the container root-equivalent access to the host. Only expose the UI to trusted users, and use `READ_ONLY=true` or a read-only account where writes are not needed.

## API

All endpoints are under `/api` and require authentication: a session cookie (from the login page) or HTTP Basic credentials for scripts. Write endpoints (marked ✎) also require the `X-Requested-With: crowdsec-ui` header.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/login` | `{user, pass, remember}`. Creates a session cookie (requires the `X-Requested-With` header). |
| POST | `/api/logout` | Ends the current session. |
| GET | `/api/me` | Current user, role (`admin` / `ro`) and authentication method. |
| GET | `/api/health` | Status of LAPI, Docker, statistics, DDNS and blocklists. |
| GET | `/api/data?hours=48&ext=0` | Alerts and active decisions for a period (`ext=1` includes external blocklists). |
| GET | `/api/config[?refresh]` | Server position for the map. |
| GET | `/api/ipinfo?ip=` | Active decisions and recent alerts for an IP or range. |
| POST ✎ | `/api/ban` | `{ip, duration, type, reason}` |
| DELETE ✎ | `/api/unban?ip=` | Remove all decisions for an IP or range. |
| DELETE ✎ | `/api/decision/:id` | Remove one decision. |
| GET / DELETE ✎ | `/api/alert/:id` | Alert details, or delete the alert. |
| GET | `/api/allowlists` | Lists, items and tracked DDNS domains. |
| POST ✎ | `/api/allowlists/add` · `/remove` · `/create` · `/delete` | Manage allowlists (`/delete` removes a whole list and its DDNS tracking). |
| GET | `/api/allowlists/check?ip=` | Check whether an IP is allowlisted. |
| POST ✎ / DELETE ✎ | `/api/ddns/sync` · `/api/ddns?list=&domain=` | Resync, or stop tracking a domain. |
| GET | `/api/history` | Daily statistics. |
| GET | `/api/cti?ip=` | Cached CTI result for an IP (no token used). |
| POST ✎ | `/api/cti/lookup` | CTI lookup `{ "ip": "…", "refresh": false }` (uses one token unless cached). |
| GET / POST ✎ | `/api/cti/status`, `/api/cti/config` | CTI quota and cache; set the key, monthly limit or clear the cache. |
| GET | `/api/engine/bouncers/usage` | Bouncer usage metrics (blocked / processed per origin). |
| GET | `/api/reports`, `/api/reports/<YYYY-Www>` | Weekly reports list and detail. |
| POST ✎ | `/api/reports` | `op`: `config`, `generate`, `send`, `delete`. |
| GET / POST ✎ / DELETE ✎ | `/api/filters[?view=]` | Saved views `{name, view, q, opts, isDefault}` for `alr`, `dec`, `map` and `hs` (no `view` = all). |
| GET / POST ✎ | `/api/engine/machines` | Log processors; operations `validate`, `delete`. |
| GET / POST ✎ | `/api/engine/bouncers` | Remediation components; operations `add` (returns the API key once), `delete`. |
| POST ✎ | `/api/engine/reload` | Restarts the CrowdSec container (Docker `restart`, also starts it if it is stopped) and waits until it is running. |
| GET | `/api/hub[?refresh=1]` | All hub items with their status (cached 60 s). |
| GET | `/api/hub/item?type=&name=` | Item details: labels, references, dependencies, YAML. |
| POST ✎ | `/api/hub` | Operations `update`, `upgrade`, `install`, `remove`. |
| GET / POST ✎ | `/api/simulation` | Global and per-scenario simulation mode. |
| GET / POST ✎ | `/api/console` | Console enrolment status and sharing options. |
| GET / POST ✎ | `/api/notif` | Channels, rules and log; operations `addChannel`, `updateChannel`, `delChannel`, `addRule`, `delRule`, `toggle`, `test`, `clearLog`. |
| GET / POST ✎ | `/api/blocklists` | Configuration and feed status; operations `cfg`, `toggle`, `addCustom`, `delCustom`, `run`, `purge`. |
| GET | `/api/metrics` | Parsed Prometheus metrics from every `METRICS_URLS` source. |

JSON responses are gzip-compressed when the client accepts it.

---

## Project structure

```
server.js            HTTP server: auth, security headers, routing, static files
src/
  config.js          environment variables
  sessions.js        login sessions (hashed random tokens, cookie)
  util.js            validation, locks, size-capped reads, secret redaction
  store.js           atomic JSON persistence (temp file + fsync + rename, per-file queue)
  lapi.js            LAPI client, external-blocklist classification, always-warm cache
  docker.js          cscli through the Docker socket
  allowlists.js      allowlists and DDNS
  stats.js           hourly statistics collection
  notify.js          notification channels, rules and log
  blocklists.js      blocklist import
  geo.js             server geolocation
  metrics.js         Prometheus scraping
  settings.js        saved views (per page, default view)
  engine.js          machines, bouncers, hub, simulation, console (cscli)
  audit.js           audit log
public/
  index.html         markup
  login.html         sign-in page (login.js)
  app.css            design tokens and components (dark / light)
  i18n.js            English / French strings
  app.js             application logic, saved views, extension API (window.CSUI)
  engine.js          Security Engines, Hub, Scenarios, Simulation & Console pages
  engine.css         styles of those pages
  topo.js            minimal TopoJSON decoder
  d3.min.js          D3 v7.9.0 (bundled, ISC license)
```

---

## Data and persistence

Everything is stored in `DATA_DIR` (`./data` on the host by default):

| File | Content |
|---|---|
| `stats.json` | Daily aggregated statistics |
| `ddns.json` | Tracked DDNS domains and their resolved IPs |
| `notif.json` | Notification channels (including secrets), rules and log |
| `blocklists.json` | Blocklist configuration and per-feed status |
| `blocklist-state.json` | Imported IPs and their expiry |
| `settings.json` | Saved alert filters |
| `audit.log` | Audit trail (if `AUDIT_FILE` is set) |

Writes are atomic and serialized per file, and background jobs never overlap. On `SIGTERM` (for example `docker compose down`), pending writes are flushed before the process exits.

---

## Troubleshooting

### "LAPI login refused (401)"

The LAPI was reached, but it rejected the credentials. Check, in order:

1. The UI logs show the URL, the `MACHINE_ID` and the LAPI response:
   `docker compose logs crowdsec-ui`
2. The machine exists:
   `docker exec crowdsec cscli machines list`
3. Use the credentials CrowdSec generated itself:
   `docker exec crowdsec cat /etc/crowdsec/local_api_credentials.yaml`
   Set its `login` as `MACHINE_ID` and its `password` as `MACHINE_PASSWORD`.
4. Recreate the machine (this resets its password):
   `docker exec crowdsec cscli machines add webui -p 'change-me' --force`
5. Test the LAPI directly:
   ```bash
   curl -s -X POST http://LAPI_HOST:8080/v1/watchers/login \
     -H 'Content-Type: application/json' \
     -d '{"machine_id":"webui","password":"change-me","scenarios":[]}'
   ```
6. If the LAPI is behind a reverse proxy, the 401 may come from the proxy, not from CrowdSec.

### Allowlist actions or Security Engine pages fail / "Docker socket not found"
Mount `/var/run/docker.sock`, make sure `CROWDSEC_CONTAINER` matches the actual container name, and run the UI on the same host as the LAPI.

### Unban or delete fails with `LAPI 403: access forbidden from this IP`
CrowdSec only lets a machine delete decisions and alerts from `127.0.0.1` or an address listed in `api.server.trusted_ips`. The UI runs in its own container, so the LAPI sees it with the Docker gateway IP (for example `172.20.0.1`).

Since v3.4.2 the UI handles this on its own: when the LAPI answers 403 to a deletion, the same action runs with `cscli` inside the CrowdSec container (through the Docker socket), where it is allowed. Nothing to configure if `/var/run/docker.sock` is mounted.

Without the Docker socket, add the UI's Docker network to `/etc/crowdsec/config.yaml` and restart CrowdSec:

```yaml
api:
  server:
    trusted_ips:
      - 127.0.0.1
      - ::1
      - 172.16.0.0/12   # Docker networks; use the narrowest range that contains the UI container
```

### "Restart CrowdSec" takes a few seconds
Since v3.1.0 the button restarts the CrowdSec container through the Docker API instead of sending `SIGHUP`. Earlier versions could stop the container when CrowdSec was not its main process (the image's entrypoint script received the signal). The restart takes about 10 to 30 seconds; decisions and alerts are kept, and the UI reports the LAPI as unavailable until it is back. If the container is stopped, the Security Engines page offers *Start CrowdSec*.

### External blocklists are still visible
Check which origins your decisions use:
```bash
docker exec crowdsec cscli decisions list -o json | grep -o '"origin":"[^"]*"' | sort | uniq -c
```
Then open an issue with the output so the detection can be extended.

### The page is slow to load
Look at the LAPI time in the sidebar health panel. A high value, several seconds or more, usually means very large imported blocklists. Reduce overlapping feeds, or lower their volume with the *Max IPs* setting.

### The world map does not load
The browser must be able to reach `cdn.jsdelivr.net` or `unpkg.com` to download the world-atlas map data.

### "EACCES" or "permission denied" on /data
The container runs with `cap_drop: ALL`, so it can only write to a `./data` folder owned by root, which is the default when Docker creates it. Fix an existing folder with `sudo chown -R root:root ./data`.

## Third-party software

- [D3](https://d3js.org) v7.9.0, © 2010-2023 Mike Bostock, ISC license. It is bundled as `public/d3.min.js`.
- Map data from [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth, public domain), loaded at runtime.
