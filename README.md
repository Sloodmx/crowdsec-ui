# CrowdSec Web UI

[![Trivy scan](https://github.com/Sloodmx/crowdsec-ui/actions/workflows/trivy.yml/badge.svg?branch=main)](https://github.com/Sloodmx/crowdsec-ui/actions/workflows/trivy.yml)

A lightweight, self-hosted web dashboard for [CrowdSec](https://www.crowdsec.net/), laid out like the CrowdSec Console.

It shows your alerts and active decisions, replays attacks on a world map, breaks attacks down per targeted site, keeps a long-term history, sends weekly reports, enriches IPs with CrowdSec CTI reputation, manages your Security Engines (machines, bouncers, Hub, scenarios, simulation, console options), allowlists and dynamic-DNS entries, imports public blocklists, sends notifications, and aggregates Prometheus metrics from several CrowdSec agents.

- **No build step, no dependencies.** The server is plain Node.js (standard library only) and the frontend is vanilla JavaScript.
- **Single container.** It talks to your CrowdSec Local API (LAPI) as a machine, and to `cscli` through the Docker socket (or, inside Kubernetes, through the API server's `pods/exec`).
- **Multi-architecture image.** `linux/amd64` and `linux/arm64` (Raspberry Pi), published to GitHub Container Registry.
- **Bilingual.** English by default, French available, switchable live from *Settings*. Dark, light and system themes.

---

## Table of contents

- [Features](#features)
  - [Interface](#interface)
  - [Overview](#overview)
  - [Threats](#threats)
  - [Security Engine](#security-engine)
  - [Response](#response)
  - [Automation](#automation)
  - [Operations](#operations)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Prebuilt Docker image](#prebuilt-docker-image)
- [Configuration](#configuration)
- [Metrics from multiple agents](#metrics-from-multiple-agents)
- [CrowdSec CTI reputation](#crowdsec-cti-reputation)
- [Weekly report](#weekly-report)
- [External blocklists](#external-blocklists)
- [Performance and caching](#performance-and-caching)
- [Security](#security)
- [API](#api)
- [Project structure](#project-structure)
- [Data and persistence](#data-and-persistence)
- [Troubleshooting](#troubleshooting)
- [Version history](#version-history)
- [License and third-party software](#license-and-third-party-software)

---

## Features

### Interface

- **Console-like layout:** a sidebar grouped by area (Overview, Threats, Security Engine, Configuration), a breadcrumb top bar with a global search (an IP opens its details, any other text searches alerts; press `/` to focus it), a user menu, and a page header with a description and actions on every page.
- **Themes:** neutral graphite dark theme with an indigo accent; the light theme uses a soft grey-blue background with clearly bordered cards instead of pure white. *System* follows the OS setting.
- **Login page:** a real sign-in page (no browser pop-up), with *Remember me* and a sign-out button.
- **Saved views everywhere:** on Alerts, Decisions, World map and Statistics, save the current filters and options under a name, apply, rename or delete them, and mark one as the default view of the page.
- **Shareable links:** the current filters are kept in the URL (e.g. `#alr?q=country%3DUS&g=1`), so a copied link opens the same view, even after signing in.
- **Click to filter:** clicking a country, scenario, IP, AS, category or target opens the matching Alerts, Decisions or Sites view, already filtered.
- **Toasts and confirmation dialogs** instead of browser alerts; every destructive action shows the exact target before it runs.
- **Responsive:** usable down to a 360 px wide phone.

### Overview

- **Dashboard**
  - KPIs: alerts, unique IPs, countries, scenarios, **banned IPs across all origins** (with the local / external blocklists / CAPI split), coverage (alerts that led to a decision) and events.
  - A Console-style activity chart: tabs for alerts, prevented attacks, unique IPs and events with their totals; bars stacked by attack category (CVE exploit, brute force, reconnaissance, vulnerability scan, other), hourly or daily; a legend with each category's total and share.
  - Top rankings: scenarios, targets, categories, countries, banned countries, AS / hosting providers, IPs (with a *Banned* pill or a *ban* button), and active bans by type and origin.
  - Periods: 1 h, 24 h, 48 h, 7 d, 30 d or **All** (everything the LAPI still keeps).
- **World map** (vector, no tiles, no API key), laid out like the CrowdSec Console attack map:
  - **Replay** mode draws an arc from each alert's source to your server at the moment it happened; **Volume** mode shows bubbles sized by the number of alerts per country. Countries are shaded from light red (few alerts) to very dark red (most alerts).
  - Overlay panels for top scenarios, malevolent IPs and top attack origins, plus alert / unique IP / scenario / country counters, all accumulated up to the timeline cursor.
  - A **timeline** with a smooth activity curve, date ticks and a hover readout. *Live* mode draws an arc when an attack arrives and fades it out after 5 min, 30 min or 2 h (data is refreshed every 15 s while the map is live). Press play to replay the selected period at 0.5x to 4x, or drag the cursor anywhere on the curve.
  - Period chips (1H to 7D, All), adjustable arc trail, fullscreen and copy-link buttons; respects *reduced motion*.
  - Hover an arc for details (IP, country, AS, scenario, category, alert and decision counts, last seen), or click it to pin the details with *Inspect* and *Ban* actions.
  - A table of the attacks in the selected window under the map, filterable by clicking a country.
- **Statistics (long-term history)**
  - Daily aggregates collected every hour and kept **12 months** by default (`STATS_DAYS`), so history goes beyond the LAPI retention.
  - Periods of 7 days to 12 months, with comparison to the previous period, plus fixed *last 7 days*, *last 30 days* and *this month* comparisons.
  - Activity per day (or per week beyond 90 days) stacked by category, activity by hour of day (local time), and a monthly summary table.
  - Top IPs, repeat offenders (seen on 3 days or more), new IPs, top targets and paths, top scenarios, countries, AS and machines, and machines that went silent.
- **Reports:** the weekly report page (see [Weekly report](#weekly-report)).

### Threats

- **Alerts**
  - A *Visualizer* panel with facets (source IP, AS, country, scenario, target, service, machine, origin): one click includes a value, `−` excludes it.
  - A query language: `scenario:ssh AND country:CN OR as:ovh`, `target=example.com`, `status=404 AND uri:.env`, `kind:waf`, `date>=2026-12-01`. Fields: `ip`, `scenario`, `country`, `as`, `machine`, `origin`, `decision`, `simulated`, `category`, `target`, `uri`, `ua`, `verb`, `status`, `service`, `kind`, `id`, `events`, `date`. Operators: `:` (contains), `=`, `<>`, `>=`, `<=`, `>`, `<`, `AND`, `OR`, quotes.
  - **Targets and request details:** each alert shows the attacked domain (`target_fqdn` / `target_host` from the alert context or the events, otherwise the service), and optionally the URI, user-agent, HTTP method and status, service, type (logs or WAF), event count, machine and origin. Pick the columns in the *Columns* menu; the choice is kept per browser.
  - Time-range chips, removable active-filter chips, group by IP, column sorting, pagination, and CSV / JSON export.
  - **Bulk actions:** select alerts and delete them (with their decisions) in one go; ban an IP or delete an alert straight from its row.
  - **Alert details:** scenario (with a link to the Hub), location (OpenStreetMap link), IP / range with a CTI link, AS and cached CTI reputation, target, machine, the decisions taken with their status, the alert context, and an events table (timestamp, domain, method, path, status, user-agent…).
- **Sites:** one card per targeted domain (from `target_fqdn`, otherwise the service) with alerts, unique IPs, countries, the share of banned IPs and a sparkline. Each site page adds an activity chart, targeted paths, user-agents, HTTP statuses, scenarios, countries, IPs, AS and a 12-month weekly history.
- **Decisions:** facets (type, origin, scenario, country, AS), ban date, human-readable remaining time, sorting, de-duplication, pagination, and CSV / JSON export.

### Security Engine

These pages run `cscli` inside the CrowdSec container, so they need the Docker socket (or `pods/exec` access in Kubernetes).

- **Metrics:** Prometheus metrics from one or several CrowdSec agents, shown per source or combined, for the period selected at the top (1 h, 24 h, 48 h, 7 d, 30 d; *All* = cumulative since CrowdSec started). Counters such as log lines read and parsed, bouncer and machine calls, AppSec requests and scenario overflows are snapshotted every 5 minutes (kept every 5 min for 2 h, hourly for 50 h, daily for 32 days) and the page shows the difference over the period; a CrowdSec restart is handled. Gauges (active decisions, current buckets) always show the current state:
  - summary cards: bouncer API calls, alerts posted by machines (with API calls and heartbeats), AppSec requests and blocks, whitelist hits, log lines read and unparsed, parse success rate and average parsing time, active decisions, alerts;
  - a card per **remediation component**: decision API mode (live, stream or mixed), total requests, empty vs non-empty responses, routes called;
  - a card per **log processor**: alert posts, heartbeats, other API calls, routes;
  - **log lines read / parsed / unparsed** per server and per file, with a parse-rate bar;
  - scenario buckets, LAPI latency and parsing time tables (grouped by server in the combined view).
- **Security Engines:** log processors (machines) and remediation components (bouncers) as cards or tables, with online / stale / offline / pending status, versions (outdated agents are flagged) and last heartbeat or pull.
  - Add, validate or delete machines (a new machine's credentials are shown once, ready to paste into `local_api_credentials.yaml`); add or delete bouncers (a new bouncer's API key is shown once).
  - Machines that never send a heartbeat (scripts, dashboards, this UI) are shown as *API client* instead of offline.
  - **Bouncer effectiveness:** what each bouncer actually blocked, from the usage metrics bouncers send to the LAPI (`cscli metrics show bouncers`, CrowdSec 1.6+): blocked requests, packets and volume, processed traffic, active decisions, and a breakdown by origin (local detection, community, manual, blocklists).
- **Hub:** collections, parsers, scenarios, post-overflows, contexts, AppSec configs and rules, with search and status filters (installed, updates, tainted, local, available). Install, upgrade or remove items, update the hub index or upgrade everything. A detail drawer shows the description, labels (behaviour, MITRE ATT&CK, CVE, confidence), references, dependencies and the YAML source.
- **Scenarios:** installed scenarios with their alert count, recent activity, last alert and simulation switch, including scenarios that only run on remote agents. Each scenario has a sheet with its recent alerts, top countries and IPs.
- **Simulation & Console:** simulation mode globally or per scenario, and the data shared with the CrowdSec Console (custom, manual, tainted, context, console management).
- **Restart CrowdSec:** a banner appears when a change needs a restart, and restarts the CrowdSec container in one click through the Docker API (in Kubernetes, the pod is deleted and recreated by its controller). The UI waits until it is running again; a stopped container can be started from the same place.

### Response

- **Quick ban:** from any IP, choose a preset duration (1h, 24h, 7d, 30d) or a custom one, a type (`ban`, `captcha`, `throttle`) and a reason. A ban shows up immediately.
- **IP details:** active decisions covering the IP, recent alerts, country, AS and range, CrowdSec CTI reputation, and a copy button that also works over plain HTTP.
- **One-click unban** and decision / alert deletion, always behind a confirmation. If the LAPI refuses a deletion from the UI's IP (`403 access forbidden`), the same action runs with `cscli` inside the CrowdSec container.
- **Allowlists:** create or delete lists, add or remove IPs and CIDR ranges with an optional expiry, and check whether an IP is allowlisted. Adding an IP also lifts its existing bans; deleting a list also stops the DDNS tracking that fed it.
- **Dynamic DNS:** add a domain name; its A and AAAA records are re-resolved on a schedule and the allowlist is kept in sync (handy for a home IP that changes).

### Automation

- **Blocklist import:** 37 built-in public feeds (Spamhaus DROP IPv4 and IPv6, Firehol, IPsum, Blocklist.de, AbuseIPDB, Emerging Threats, ThreatFox, C2 Intel Feeds, HaGeZi Threat Intelligence…) plus custom feeds and the optional AbuseIPDB direct API.
  - **Protection levels:** *Minimal* (7 feeds: known criminal networks, botnets and C2 servers, almost no false positives), *Standard* (18 feeds, recommended: adds active attackers reported by several sources), *Strong* (24 feeds: adds AbuseIPDB, scanners, spam and HaGeZi Threat Intelligence) and *Maximum* (every feed, including the very large aggregations, Firehol level3 and Tor exit nodes; asks for confirmation). Feeds fully contained in another one (the Blocklist.de sub-lists, IPsum level4) and the stale Shodan list are left out of the levels but stay available. Each level shows its feed count, its false-positive risk and an estimate of its **unique** IPs (duplicates across lists removed) and of how many are not already banned by CrowdSec; the estimate downloads every list without importing anything, at most every 12 hours or on demand. Feeds can then be ticked or unticked one by one. The legacy presets (embedded, server, max) keep working.
  - **AbuseIPDB direct API:** add a free AbuseIPDB key (in the Blocklists page or `ABUSEIPDB_API_KEY`) to import AbuseIPDB's official blacklist, filtered by minimum confidence (default 90 %) and limited to 10,000 IPs on the free plan. The list is cached and downloaded every 6 hours by default (the free plan allows 5 downloads per day); on error the previous list is reused.
  - Feeds are de-duplicated, allowlists are respected, overly broad ranges are refused, and a dry-run mode is available.
  - Live progress, plus per-feed status: last run, IPs read, new, skipped, pushed, full error message.
- **Notifications:**
  - Channels: ntfy, Gotify, generic webhooks and Apprise (which can also send email), with custom HTTP headers.
  - Rules: alert threshold, alert spike, new alert, new ban, new CVE, LAPI availability.
  - Delivery history can be searched and cleared.
- **Weekly report:** generated and sent automatically (see [Weekly report](#weekly-report)).

### Operations

- **Connection settings:** LAPI URL, machine ID and password, LAPI bouncer key, CrowdSec container name, DDNS interval, history retention and Prometheus metrics URLs can be edited in *Settings*. Values saved there override the environment variables and apply without a restart. The LAPI login is tested before saving, and *Test* checks the LAPI, the CrowdSec container, every metrics URL and the database target (TCP). Lowering the retention asks for confirmation (older history is deleted). The decisions-purge on/off toggle, interval and database target can also be edited there (the database password still comes only from `DB_PASSWORD_FILE`). Secrets are never sent back to the browser.
- **Health panel:** LAPI connectivity and response time, Docker or Kubernetes / `cscli` access, last statistics collection, DDNS status and blocklist import status.
- **Read-only mode:** for the whole instance (`READ_ONLY=true`), or for a dedicated viewer account.
- **Audit log** of every change, in JSON Lines format.

---

## Requirements

- Docker and Docker Compose.
- A running CrowdSec instance whose LAPI is reachable from the container.
- For allowlists, DDNS, Security Engines, Hub, Scenarios, Simulation & Console, bouncer effectiveness, *Restart CrowdSec* and the 403 fallback: the UI must run **on the same host as the CrowdSec LAPI container**, with access to the Docker socket (it runs `cscli` through the Docker API). Inside Kubernetes, no Docker socket is needed: the UI runs `cscli` in the CrowdSec pod through the API server (see [Kubernetes](#kubernetes-in-cluster)).
- From the browser: Internet access to load the world map data from jsDelivr / unpkg and flag images from flagcdn.com. All JavaScript, including D3, is bundled and served locally.
- From the server: Internet access to geolocate itself (`ipwho.is`), download blocklists, and query CrowdSec CTI if you use it.

---

## Quick start

**1. Register a machine for the UI** on the host running the LAPI:

```bash
docker exec crowdsec cscli machines add webui -p 'a-long-random-password'
```

**2. Edit `docker-compose.yml`.** At minimum set `LAPI_URL`, `MACHINE_PASSWORD`, `AUTH_PASS` and, optionally, `METRICS_URLS`:

```yaml
services:
  crowdsec-ui:
    image: ghcr.io/sloodmx/crowdsec-ui:latest   # or "build: ." to build locally
    container_name: crowdsec-ui
    restart: unless-stopped
    ports:
      - "3000:3000"
    volumes:
      - ./data:/data                                  # persistent state
      - /var/run/docker.sock:/var/run/docker.sock     # cscli (allowlists, Security Engines, Hub…)
    read_only: true
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - ALL
    environment:
      LAPI_URL: "http://192.168.0.10:8080"
      MACHINE_ID: "webui"
      MACHINE_PASSWORD: "a-long-random-password"
      AUTH_USER: "admin"
      AUTH_PASS: "a-strong-password"
      CROWDSEC_CONTAINER: "crowdsec"
      AUDIT_FILE: "/data/audit.log"
      TZ: "America/Toronto"                          # weekly report schedule
      METRICS_URLS: "Pi5=http://192.168.0.10:6060/metrics;VPS=http://10.0.0.2:6060/metrics"
      # DB_TYPE: "postgres"                            # postgres (default) or mysql (MariaDB too)
      # DB_HOST: "crowdsec-db"                         # database host: Docker service/container name or Kubernetes Service DNS
      # DB_PORT: "5432"                                # default: 5432 for postgres, 3306 for mysql/mariadb
      # DB_USER: "postgres"
      # DB_NAME: "postgres"
      # DB_PASSWORD_FILE: "/run/secrets/crowdsec-db"   # mounted secret file, never the password itself
      # ALLOWED_CONTAINERS: ""                         # other containers the UI may exec into (required if picked in Settings)
      # COOKIE_SECURE: "true"                         # only if the UI is opened over HTTPS
```

**3. Start it:**

```bash
docker compose up -d
```

**4. Open** `http://<host>:3000` and sign in with `AUTH_USER` / `AUTH_PASS`.

The connection values (LAPI URL, machine, bouncer key, metrics URLs, and the decisions-purge toggle/database target) can also be changed later from **Settings → CrowdSec connection**. In broker mode the database target is pinned by the broker's environment variables and the target fields are read-only in Settings.

> Put the UI behind a reverse proxy with TLS if it is reachable from outside your LAN: without HTTPS, the password and the session cookie travel in clear text. Set `TRUST_PROXY=true` and `ALLOWED_HOSTS` in that case.

> **Upgrading to 3.11:** the UI now only acts on allowed containers. `CROWDSEC_CONTAINER` from the environment is allowed automatically. If you picked a container in **Settings → CrowdSec connection**, add it to `ALLOWED_CONTAINERS`, otherwise Docker actions on it are refused. The decisions purge no longer uses container/pod exec: configure `DB_HOST`/`DB_PORT`/`DB_USER`/`DB_NAME` and `DB_PASSWORD_FILE` instead of `DB_CONTAINER`.

---

## Kubernetes (in-cluster)

The UI also runs inside a Kubernetes cluster (tested on k3s), where there is no Docker socket. `cscli` is then executed in the CrowdSec pod through the API server (`pods/exec`, WebSocket `v5.channel.k8s.io`): no extra binary, no npm dependency, and no `kubectl` in the image. Kubernetes mode is detected automatically (`KUBERNETES_SERVICE_HOST`); set `K8S=true` to force it or `K8S=false` to keep Docker.

The UI pod needs a ServiceAccount allowed to read pods, exec into them, and delete the CrowdSec pod for *Restart CrowdSec*:

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: crowdsec-ui
  namespace: crowdsec
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: crowdsec-ui
  namespace: crowdsec
rules:
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get", "list", "delete"]
  - apiGroups: [""]
    resources: ["pods/exec"]
    verbs: ["get", "create"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: crowdsec-ui
  namespace: crowdsec
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: crowdsec-ui
subjects:
  - kind: ServiceAccount
    name: crowdsec-ui
    namespace: crowdsec
```

Set `serviceAccountName: crowdsec-ui` on the UI pod. The CrowdSec pod is found by label (`CROWDSEC_LABEL_SELECTOR`, default `k8s-app=crowdsec,type=lapi`), so the name can change when the pod is recreated.

**Recommended: cscli broker sidecar.** `pods/exec` is effectively a shell in the CrowdSec pod, so a softer option is to keep those rights out of the UI container entirely: run the same image as a second container in the pod (`command: ["node", "src/broker.js"]`), mount the service-account token **only in that container** (projected volume; `automountServiceAccountToken: false` on the pod, nothing mounted in the UI container), and point the UI at it with `BROKER_URL=http://127.0.0.1:3100` and a shared `BROKER_TOKEN` secret. The broker binds localhost only, authenticates with the token, and enforces a strict allowlist — only the `cscli` families the UI uses (`machines`, `bouncers`, `hub`, `collections`, `parsers`, `scenarios`, `postoverflows`, `contexts`, `appsec-configs`, `appsec-rules`, `simulation`, `console`, `capi`, `metrics`, `decisions`, `allowlists`, `version`), no `--config`/`--dsn` redirection, file reads only under `/etc/crowdsec/`, pod execs only for `cscli` (plus `cat` for hub YAML); and the decisions purge runs locally in the broker container against `DB_HOST` with an exact allowlisted `psql` or `mysql`/`mariadb` argv — and audit-logs every call (subcommand and exit code, never arguments). The image ships `postgresql-client` and `mariadb-client`; the broker reads `DB_PASSWORD_FILE` itself and passes it via `PGPASSWORD` or `MYSQL_PWD` in the local client environment, so the password never enters the UI container, argv or logs. A compromised UI can then only request those allowlisted operations on the CrowdSec pod: no arbitrary command, no access to other pods, and the Health panel shows `kubernetes-broker` as backend. The broker shares the pod's service account (Kubernetes service accounts are pod-scoped), so container-level separation relies on the token volume being mounted only in the broker container, plus a different `runAsUser` and dropped capabilities there.

- `cscli` runs in the first ready matching pod, in container `crowdsec`, `crowdsec-lapi` or `lapi` (detected automatically; `CROWDSEC_K8S_CONTAINER` overrides it, `CROWDSEC_POD` pins a pod name).
- *Restart CrowdSec* deletes the pod: its Deployment or StatefulSet recreates it, and the UI waits until a new pod is ready.
- The decisions purge is uniform for PostgreSQL and MySQL/MariaDB in both Docker and Kubernetes: the image ships `psql` and `mariadb-client`/`mysql`, and the local client runs in the UI or broker container and connects over TCP to `DB_HOST` / `DB_PORT`, for example `DB_HOST=crowdsec-db` in Docker Compose or `DB_HOST=mariadb.infrastructure` (the `<service>.<namespace>` Service DNS name) in Kubernetes. No container/pod exec, `DB_CONTAINER`, database RBAC or `pods/exec` is involved.
- With the broker, set the same database settings on the **broker** container too: `DB_TYPE`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_NAME` and `DB_PASSWORD_FILE` (the broker runs the client locally and reads the mounted secret itself). The broker pins the target in its allowlist, so in broker mode the target fields are read-only in Settings; once the target is complete, the purge toggle and interval remain editable. The Settings probe tests `DB_HOST:DB_PORT` by TCP.
- The LAPI must accept deletions from the pod network: add the pod CIDR to `api.server.trusted_ips` (for k3s, `10.42.0.0/16`), otherwise the 403 fallback runs `cscli` in the pod.

---

## Prebuilt Docker image

A GitHub Actions workflow (`.github/workflows/docker.yml`) builds and publishes a multi-architecture image (`linux/amd64` and `linux/arm64`) to GitHub Container Registry.

| Event | Published tags |
|---|---|
| Push to `main` | `latest`, `main`, `sha-<commit>` |
| Git tag `v3.6.2` | `3.6.2`, `3.6`, `3` |
| Pull request | built only, nothing published |

Use it in `docker-compose.yml`:

```yaml
services:
  crowdsec-ui:
    image: ghcr.io/sloodmx/crowdsec-ui:latest   # or a fixed version, e.g. :3.6.2
```

Update with:

```bash
docker compose pull && docker compose up -d
```

To publish a versioned release, push a tag: `git tag v3.6.2 && git push origin v3.6.2`.

Images carry an SBOM and build provenance attestations. Dependabot keeps the GitHub Actions and the Node base image up to date.

---

## Configuration

All settings are environment variables. Only the LAPI credentials are mandatory. The values marked ⚙ can also be set in **Settings → CrowdSec connection**; a value saved there takes priority over the environment variable (*Revert to environment variables* clears it).

| Variable | Default | Description |
|---|---|---|
| `LAPI_URL` ⚙ | `http://crowdsec:8080` | CrowdSec Local API URL. |
| `MACHINE_ID` ⚙ | (required) | Machine name registered with `cscli machines add`. |
| `MACHINE_PASSWORD` ⚙ | (required) | Password of that machine. |
| `LAPI_BOUNCER_KEY` ⚙ | (none) | Optional bouncer key (`cscli bouncers add blocklist-import`). Used to skip IPs that are already banned during blocklist imports. |
| `METRICS_URLS` ⚙ | (none) | `Name=URL;Name=URL` list of Prometheus endpoints. |
| `LAPI_USER_AGENT` | `curl/8.23.0` | User-Agent sent to the LAPI (some proxies filter it). |
| `AUTH_USER` / `AUTH_PASS` | (none) | Admin account for the login page (and HTTP Basic for scripts). If `AUTH_USER` is empty, the UI is unauthenticated. |
| `READONLY_USER` / `READONLY_PASS` | (none) | Optional read-only account. |
| `READ_ONLY` | `false` | `true` disables every write action for everyone. |
| `CROWDSEC_CONTAINER` ⚙ | `crowdsec` | Name of the CrowdSec (LAPI) container used for `cscli`. In Kubernetes, a pod name (otherwise the label selector is used). |
| `DOCKER_SOCKET` | `/var/run/docker.sock` | Path of the Docker socket inside the container. |
| `K8S` | auto | `true` forces the Kubernetes backend (`pods/exec`), `false` forces Docker. Enabled automatically when `KUBERNETES_SERVICE_HOST` is set. |
| `K8S_NAMESPACE` | service account namespace | Namespace of the CrowdSec pod. |
| `CROWDSEC_POD` | (none) | Pin the CrowdSec pod name instead of resolving it through the label selector. |
| `CROWDSEC_LABEL_SELECTOR` | `k8s-app=crowdsec,type=lapi` | Label selector of the CrowdSec pod. |
| `CROWDSEC_K8S_CONTAINER` | (auto) | Container inside the pod; `crowdsec`, `crowdsec-lapi` and `lapi` are detected automatically. |
| `K8S_TIMEOUT` | `60000` | Timeout in milliseconds for `cscli` commands in Kubernetes. |
| `BROKER_URL` | (none) | URL of the cscli broker sidecar (e.g. `http://127.0.0.1:3100`). When set, the UI holds no Kubernetes credentials and every `cscli` call goes through the broker's allowlist. |
| `BROKER_TOKEN` | (none) | Shared secret authenticating the UI to the broker (min. 16 characters). Also required by the broker itself. |
| `DATA_DIR` | `/data` | Where state files are stored. |
| `AUDIT_FILE` | (none) | Path of the audit log, e.g. `/data/audit.log`. |
| `STATS_DAYS` ⚙ | `365` | Days of daily statistics to keep (long-term history, site history, weekly reports). |
| `CTI_API_KEY` | (none) | CrowdSec CTI API key (can also be set in *Settings*). |
| `ABUSEIPDB_API_KEY` | (none) | AbuseIPDB key for the direct blacklist API (can also be set in *Blocklists*). `ABUSEIPDB_API_KEY_FILE` reads it from a file (Docker secrets). |
| `CTI_MONTHLY_LIMIT` | `120` | Maximum CTI lookups per month (Community key quota). |
| `CTI_CACHE_DAYS` | `7` | How long a CTI result is reused without a new lookup. |
| `TZ` | (UTC) | Time zone of the server, used for the weekly report schedule. |
| `DDNS_INTERVAL` ⚙ | `300` | Seconds between DNS re-resolutions (minimum 30). |
| `DB_TYPE` ⚙ | `postgres` | Database engine for the purge: `postgres` or `mysql` (`mariadb` and `postgresql` are accepted aliases). Editable in Settings outside broker mode. |
| `DB_HOST` / `DB_PORT` ⚙ | *(none)* / `5432` or `3306` | Database host and TCP port used by the local `psql` or `mysql`/`mariadb` client in the UI or broker container, in both Docker and Kubernetes. Setting `DB_HOST` is one of the required pieces (`DB_HOST`, `DB_USER`, and the password source `DB_PASSWORD_FILE` or broker secret); the purge stays disabled and its toggle cannot be enabled until they are all configured (leave `DB_HOST` empty if CrowdSec uses SQLite). Examples: `DB_HOST=crowdsec-db` (Docker Compose service/container name, reachable on the same Docker network) or `DB_HOST=mariadb.infrastructure` / `DB_HOST=crowdsec-db.crowdsec` (Kubernetes `<service>.<namespace>` Service DNS). `DB_PORT` defaults to `5432` for PostgreSQL and `3306` for MySQL/MariaDB. Editable in Settings outside broker mode; the broker pins these values from its own environment. |
| `DB_USER` / `DB_NAME` ⚙ | *(none)* / `postgres` (PostgreSQL), `crowdsec` (MySQL) | Database user and name used by the purge client. `DB_USER` is required for the purge to be available; without it the purge stays disabled. `DB_NAME` defaults to `DB_USER` for PostgreSQL and `crowdsec` for MySQL/MariaDB. Editable in Settings outside broker mode. |
| `DB_PASSWORD_FILE` | *(none)* | Path to a mounted secret file containing the database password (for example a Docker secret or a Kubernetes secret key), read on each purge. Required in direct Docker/Kubernetes modes for the purge to be available. Never set the password in Settings, in an environment variable value, in argv or in logs. The password is passed to the local client through `PGPASSWORD` (PostgreSQL) or `MYSQL_PWD` (MySQL/MariaDB) in its process environment, never argv. With the broker, mount the file in the **broker** container (it reads the secret itself). |
| `DB_FLUSH_ENABLED` ⚙ | *(auto)* | Purge on/off toggle; defaults to enabled once the database target is fully configured, and can be turned off/on in Settings (saved override in `connection.json`). Set to `false` or `0` in the environment to start disabled. When the target is incomplete the purge is disabled and cannot be enabled. |
| `ALLOWED_CONTAINERS` | *(empty)* | Extra container names (comma-separated) the UI may exec into, inspect or restart through the Docker socket. `CROWDSEC_CONTAINER` from the environment is always allowed. A container chosen in Settings must be in this list, so a stolen admin session cannot target unrelated containers. **Upgrade note:** if you set the CrowdSec container only in Settings, add it here. |
| `DB_FLUSH_INTERVAL` ⚙ | `3600` | Seconds between purges (300 to 86400). One hour is recommended: frequent enough to keep the table small, rare enough to cost nothing. |
| `DB_FLUSH_GRACE_HOURS` | `1` | Only decisions expired for more than this many hours are removed. |
| `DB_FLUSH_KEEP_ORIGINS` | `crowdsec,cscli` | Decision origins never purged (local detections and manual bans keep their full history). |
| `MAP_SERVER_LAT` / `MAP_SERVER_LON` | auto | Force the server position on the map. |
| `MAP_SERVER_NAME` | auto | Server name shown in the map tooltip. |
| `TRUST_PROXY` | `false` | Set to `true` behind a reverse proxy: the client IP (rate limiting, audit, self-ban protection) is read from the last `X-Forwarded-For` hop. |
| `COOKIE_SECURE` | `false` | Always set the `Secure` flag on the session cookie (use it behind an HTTPS proxy when `TRUST_PROXY` is not set). **Do not enable it if you open the UI over plain HTTP:** the browser would drop the session cookie and you could not sign in. |
| `ALLOWED_HOSTS` | (any) | Comma-separated list of accepted `Host` headers, e.g. `crowdsec.example.com,192.168.0.10`. Blocks DNS-rebinding attacks. |
| `GEOIP_LOOKUP` | `true` | Set to `false` to never send unknown IPs to `ipwho.is` for country / AS lookup. |
| `FEED_MAX_BYTES` | `26214400` | Maximum size of a downloaded blocklist (25 MB). |
| `FEED_CONCURRENCY` | `3` | Blocklist feeds downloaded in parallel (1 to 8). |
| `PORT` | `3000` | HTTP port inside the container. |

**Decisions purge (PostgreSQL / MySQL / MariaDB):** set `DB_TYPE` (`postgres` by default, or `mysql`/`mariadb`), `DB_HOST`, `DB_USER`, optionally `DB_PORT`/`DB_NAME`, and mount the password as a file (`DB_PASSWORD_FILE`). The purge stays disabled and its toggle cannot be enabled until `DB_HOST`, `DB_USER` and the password source are configured; once configured, the toggle decides whether it runs. These values (except the password file path) and the on/off toggle can also be edited in **Settings → CrowdSec connection** in Docker and direct Kubernetes modes; in broker mode the broker's environment pins the database target while the toggle and interval remain editable. In both Docker and Kubernetes/broker mode, the image ships `postgresql-client` and `mariadb-client`; the client (`psql` or `mariadb`/`mysql`) runs locally in the UI (or broker) container and connects over TCP to `DB_HOST`/`DB_PORT` (e.g. `crowdsec-db` in Docker Compose or `mariadb.infrastructure` in Kubernetes). No container/pod exec or database container name is involved. The password is passed via `PGPASSWORD` or `MYSQL_PWD` in the client process environment, never argv. Each engine runs its own statement for expired rows (`now() - interval` for PostgreSQL, `UTC_TIMESTAMP() - INTERVAL` for MySQL/MariaDB) and still keeps `DB_FLUSH_KEEP_ORIGINS`.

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

Restart CrowdSec, then list every endpoint in `METRICS_URLS` or in **Settings → CrowdSec connection** (one line per agent; *Test* checks each URL). The **Metrics** page shows one source at a time or all of them combined; in the combined view every table is grouped by server, so a busy agent never hides the others.

Remediation-component and log-processor cards come from the LAPI's own metrics, so they appear on the source that runs the LAPI. *Bouncer effectiveness* (blocked traffic) is on the **Security Engines** page.

---

## CrowdSec CTI reputation

1. Create a free key in the CrowdSec Console (**Settings → CTI API Keys**).
2. Set `CTI_API_KEY`, or paste the key in **Settings → CrowdSec CTI reputation**.
3. Open any IP sheet and click **Look up reputation**.

The panel shows the reputation (malicious, suspicious, known, safe, benign, unknown), confidence, background noise score, behaviors, known attacks, classifications and known false positives, CVEs, targeted countries, first and last seen, and the aggressiveness / threat / trust / anomaly scores, with a link to the full page on app.crowdsec.net.

- Lookups happen **only on demand**, never automatically: the free Community key has a small monthly quota.
- Results are cached on disk for `CTI_CACHE_DAYS` (7 days); reopening a sheet uses no token. The alert details show the cached reputation badge.
- A local monthly counter stops lookups at `CTI_MONTHLY_LIMIT` (120 by default); the limit can be changed in *Settings*.
- Read-only users only see cached results.

---

## Weekly report

The **Reports** page builds a summary of the past week (Monday to Sunday) from the long-term history, compared with the previous week:

- alerts (with the change in %), unique IPs, countries, scenarios, coverage;
- alerts per day;
- top countries, most targeted sites, top scenarios, paths, AS and IPs;
- new recurring IPs (seen on 3 days or more and not in the previous 4 weeks) and new countries.

Turn on **Automatic sending**, choose the day, the hour (server time, set `TZ`), the message language (French or English) and one or more notification channels. Add the channels first in **Notifications**: ntfy, Gotify, a webhook, or Apprise (which can also send email). Reports are kept for 26 weeks and can be generated on demand, sent again, deleted, or printed / saved as PDF.

---

## External blocklists

Bulk imports can add tens of thousands of decisions and drown out real attacks. They are therefore **hidden by default** in lists and charts: dashboard rankings, map, alerts, decisions and statistics. A toggle in the top bar, **Include external blocklists**, shows them again. A badge next to it shows how many decisions are hidden and breaks them down by origin on hover. The dashboard *Banned IPs* KPI always counts every origin.

A decision is treated as an external blocklist when **any** of these is true:

- its origin is `blocklist-import` (this UI), `cscli-import` (`cscli decisions import`) or `lists` (CrowdSec Console blocklists);
- its scenario or reason mentions a blocklist or an import (`external/blocklist (…)`, `external_blocklist`, `import …`, `lists:…`);
- it belongs to an alert with 50 or more decisions, or to an alert whose source is `0.0.0.0`. CrowdSec agents create one decision per alert; only bulk imports create hundreds at once.

Community decisions from CAPI are not listed (they are counted in the *Banned IPs* KPI).

---

## Performance and caching

The LAPI returns every alert with *all* of its decisions, and there is no way to exclude imports in the query, so large imports make each LAPI call slow (especially on a Raspberry Pi). The UI keeps an always-warm server cache:

- **Alerts** are loaded once at startup for everything the LAPI keeps. Every period (1 h to 30 d, or *All*) is a date filter on that copy, so switching periods is instant. New alerts are fetched incrementally every 10 s, and the whole set is reloaded every 10 minutes to pick up deletions.
- **Active decisions** have their own cache, refreshed in the background every 30 s; a request never waits for it once it has been loaded.
- **After an action** (ban, unban, deletion), the cache is patched immediately and resynchronized in the background instead of being wiped.
- The page refreshes its data every 60 s (every 15 s while the world map is live). When nobody uses the UI for 30 minutes, background refreshes stop.
- JSON responses are gzip-compressed, and static assets are served from memory.

The sidebar health panel shows how long the last full LAPI load took.

---

## Security

A full security audit was done for v2.2.0 and every major release since, the latest one for v3.11.0. See **[SECURITY.md](SECURITY.md)** for the threat model, the findings and their fixes, the accepted risks, a hardening checklist and how to report a vulnerability.

In short:

- **Authentication:** the login page creates a session stored in an `HttpOnly`, `SameSite=Strict` cookie (`Secure` over HTTPS). Sessions end after 12 h of inactivity or 24 h, or last up to 30 days with *Remember me*. Credentials are compared in constant time. Login attempts are limited per client IP **and** per account: 20 failures lock them for 10 minutes, attempts still in progress count toward the limit, and a successful login only clears the counter of that account. Logins, logouts and failures are written to the audit log.
- **Roles:** admin, or read-only (viewer account or `READ_ONLY=true`). Read-only users cannot change anything, cannot use CTI tokens, and never see secrets.
- **Scripts:** API calls can authenticate with HTTP Basic (`curl -u user:pass`); the browser never shows the native login pop-up.
- **CSRF protection:** every write request must carry the header `X-Requested-With: crowdsec-ui`. The UI sends it automatically. For scripts:
  ```bash
  curl -u admin:pass -H 'X-Requested-With: crowdsec-ui' -H 'Content-Type: application/json' \
       -X POST http://host:3000/api/ban -d '{"ip":"203.0.113.7","duration":"24h","type":"ban"}'
  ```
- **Safe bans:** ranges broader than /8 (IPv4) or /32 (IPv6) are refused, and banning a range that contains your own IP needs an explicit confirmation (`"force": true` through the API).
- **No third-party scripts:** D3 is bundled and TopoJSON is decoded by a small local module, so the Content-Security-Policy allows scripts from `'self'` only, with no inline handlers.
- **Secrets:** the machine password, bouncer key, CTI key, notification tokens, custom header values and credentials inside metrics URLs are never returned to the browser, and are masked in logs and errors (`password: x`, `apiKey`, `X-Api-Key` and similar forms included). State files are written with mode `600`.
- **Docker socket scope:** the UI only execs into, inspects or restarts the containers named in `CROWDSEC_CONTAINER` and `ALLOWED_CONTAINERS`. A container picked in *Settings* must be in that list, so a stolen admin session cannot use the socket against unrelated containers.
- **Outbound requests:** the LAPI, metrics, blocklist feeds, notifications and the connection test never follow HTTP redirects, and cloud metadata addresses (including IPv4-mapped IPv6 forms) are refused.
- **Container:** the provided `docker-compose.yml` runs with a read-only filesystem, `no-new-privileges` and no Linux capabilities.

> Mounting the Docker socket gives the container root-equivalent access to the host. Only expose the UI to trusted users, and use `READ_ONLY=true` or a read-only account where writes are not needed.

---

## API

All endpoints are under `/api` and require authentication: a session cookie (from the login page) or HTTP Basic credentials. Write endpoints (marked ✎) require the admin role and the `X-Requested-With: crowdsec-ui` header, and are written to the audit log.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/login` | `{user, pass, remember}`. Creates a session cookie (requires the `X-Requested-With` header). |
| POST | `/api/logout` | Ends the current session. |
| GET | `/api/me` | Current user, role (`admin` / `ro`) and authentication method. |
| GET | `/api/health` | Status of LAPI, Docker, statistics, DDNS and blocklists. |
| GET | `/api/data?hours=48&ext=0` | Alerts, active decisions and ban totals for a period (`hours=0` = all; `ext=1` includes external blocklists). |
| GET | `/api/config[?refresh]` | Server position for the map. |
| GET | `/api/ipinfo?ip=` | Active decisions and recent alerts for an IP or range. |
| POST ✎ | `/api/ban` | `{ip, duration, type, reason}` |
| DELETE ✎ | `/api/unban?ip=` | Remove all decisions for an IP or range. |
| DELETE ✎ | `/api/decision/:id` | Remove one decision. |
| GET / DELETE ✎ | `/api/alert/:id` | Alert details (context, events, decisions), or delete the alert. |
| GET | `/api/allowlists` | Lists, items and tracked DDNS domains. |
| POST ✎ | `/api/allowlists/add` · `/remove` · `/create` · `/delete` | Manage allowlists (`/delete` removes a whole list and its DDNS tracking). |
| GET | `/api/allowlists/check?ip=` | Check whether an IP is allowlisted. |
| POST ✎ / DELETE ✎ | `/api/ddns/sync` · `/api/ddns?list=&domain=` | Resync, or stop tracking a domain. |
| GET | `/api/history` | Daily statistics (long-term history). |
| GET | `/api/reports` · `/api/reports/<YYYY-Www>` | Weekly reports settings, list and detail. |
| POST ✎ | `/api/reports` | `op`: `config`, `generate`, `send`, `delete`. |
| GET | `/api/cti?ip=` · `/api/cti/cached?ips=` | Cached CTI result(s), no token used. |
| POST ✎ | `/api/cti/lookup` | `{ip, refresh}`: CTI lookup (one token unless cached). |
| GET / POST ✎ | `/api/cti/status` · `/api/cti/config` | CTI quota and cache; set the key, monthly limit or clear the cache. |
| GET / POST ✎ | `/api/connection` | Connection settings (no secrets); `op`: `test` or `save` (`null` reverts a field to its environment variable). |
| GET / POST ✎ / DELETE ✎ | `/api/filters[?view=]` | Saved views `{name, view, q, opts, isDefault}` for `alr`, `dec`, `map` and `hs`. |
| GET / POST ✎ | `/api/engine/machines` | Log processors; operations `validate`, `delete`. |
| GET / POST ✎ | `/api/engine/bouncers` | Remediation components; operations `add` (returns the API key once), `delete`. |
| GET | `/api/engine/bouncers/usage` | Bouncer usage metrics (blocked / processed per origin). |
| POST ✎ | `/api/engine/reload` | Restarts the CrowdSec container (also starts it if stopped) and waits until it is running. |
| GET | `/api/hub[?refresh=1]` | All hub items with their status (cached 60 s). |
| GET | `/api/hub/item?type=&name=` | Item details: labels, references, dependencies, YAML. |
| POST ✎ | `/api/hub` | Operations `update`, `upgrade`, `install`, `remove`. |
| GET / POST ✎ | `/api/simulation` | Global and per-scenario simulation mode. |
| GET / POST ✎ | `/api/console` | Console enrolment status and sharing options. |
| GET / POST ✎ | `/api/notif` | Channels, rules and log; operations `addChannel`, `updateChannel`, `delChannel`, `addRule`, `delRule`, `toggle`, `test`, `clearLog`. |
| GET / POST ✎ | `/api/blocklists` | Configuration and feed status; operations `cfg`, `toggle`, `addCustom`, `delCustom`, `run`, `purge`. |
| GET | `/api/metrics?hours=24` | Parsed Prometheus metrics from every metrics source; with `hours`, counters cover that period (`win.since` gives the snapshot used). |

JSON responses are gzip-compressed when the client accepts it.

---

## Project structure

```
server.js            HTTP server: auth, security headers, routing, static files
src/
  config.js          environment variables and live connection overrides
  conn.js            connection settings (LAPI, machine, bouncer key, metrics URLs)
  sessions.js        login sessions (hashed random tokens, cookie)
  util.js            validation, locks, size-capped reads, secret redaction
  store.js           atomic JSON persistence (temp file + fsync + rename, per-file queue)
  lapi.js            LAPI client, alert context extraction, blocklist classification, cache
  runtime.js         selects the cscli backend (Docker or Kubernetes)
  docker.js          cscli and container restart through the Docker socket
  k8s.js             cscli, file reads and pod restart through the Kubernetes API (pods/exec)
  engine.js          machines, bouncers (incl. usage metrics), hub, simulation, console
  allowlists.js      allowlists and DDNS
  stats.js           hourly collection of daily statistics (long-term history)
  report.js          weekly reports (build, schedule, delivery)
  cti.js             CrowdSec CTI lookups, cache and quota
  notify.js          notification channels, rules and log
  blocklists.js      blocklist import
  geo.js             server geolocation
  metrics.js         Prometheus scraping
  settings.js        saved views (per page, default view)
  audit.js           audit log
public/
  index.html         markup
  login.html         sign-in page (login.js)
  app.css            design tokens and components (dark / light)
  i18n.js            English / French strings
  app.js             core pages, saved views, extension API (window.CSUI)
  engine.js          Security Engines, Hub, Scenarios, Simulation & Console pages
  engine.css         styles of those pages
  insights.js        Sites and Reports pages
  topo.js            minimal TopoJSON decoder
  d3.min.js          D3 v7.9.0 (bundled, ISC license)
```

---

## Data and persistence

Everything is stored in `DATA_DIR` (`./data` on the host by default):

| File | Content |
|---|---|
| `stats.json` | Daily aggregated statistics (long-term history) |
| `metrics-history.json` | Prometheus counter snapshots used for per-period metrics (32 days max) |
| `reports.json` | Weekly report settings and the last 26 reports |
| `cti.json` | CTI key (if set in the UI), monthly usage and cached results |
| `connection.json` | Connection values saved in *Settings* (including the machine password and bouncer key) |
| `ddns.json` | Tracked DDNS domains and their resolved IPs |
| `notif.json` | Notification channels (including secrets), rules and log |
| `blocklists.json` | Blocklist configuration and per-feed status |
| `blocklist-state.json` | Imported IPs and their expiry |
| `settings.json` | Saved views |
| `audit.log` | Audit trail (if `AUDIT_FILE` is set) |

Writes are atomic and serialized per file (mode `600`), and background jobs never overlap. On `SIGTERM` (for example `docker compose down`), pending writes are flushed before the process exits. Back up this folder to keep your history and settings.

---

## Troubleshooting

### "LAPI login refused (401)"
The LAPI was reached, but it rejected the credentials. Check, in order:

1. The UI logs show the URL, the `MACHINE_ID` and the LAPI response: `docker compose logs crowdsec-ui`
2. The machine exists: `docker exec crowdsec cscli machines list`
3. Use the credentials CrowdSec generated itself: `docker exec crowdsec cat /etc/crowdsec/local_api_credentials.yaml`, then set its `login` as `MACHINE_ID` and its `password` as `MACHINE_PASSWORD` (or enter them in **Settings → CrowdSec connection**, which tests them before saving).
4. Recreate the machine (this resets its password): `docker exec crowdsec cscli machines add webui -p 'change-me' --force`
5. Test the LAPI directly:
   ```bash
   curl -s -X POST http://LAPI_HOST:8080/v1/watchers/login \
     -H 'Content-Type: application/json' \
     -d '{"machine_id":"webui","password":"change-me","scenarios":[]}'
   ```
6. If the LAPI is behind a reverse proxy, the 401 may come from the proxy, not from CrowdSec.

### Allowlist actions or Security Engine pages fail / "Docker socket not found"
Mount `/var/run/docker.sock`, make sure `CROWDSEC_CONTAINER` matches the actual container name, and run the UI on the same host as the LAPI. In Kubernetes, check that the UI's ServiceAccount may `create` `pods/exec` and `get`/`list` pods, and that `CROWDSEC_LABEL_SELECTOR` matches the CrowdSec pod.

### "Container not allowed (ALLOWED_CONTAINERS)" after upgrading to 3.11

Since v3.11.0 the UI only acts on allowed containers. If you chose the CrowdSec or database container in *Settings* instead of the environment, add it to `ALLOWED_CONTAINERS` (for example `ALLOWED_CONTAINERS=crowdsec-db`) and restart the UI. The startup log prints a `SECURITY WARNING` naming the container that is refused.

### Unban or delete fails with `LAPI 403: access forbidden from this IP`
CrowdSec only lets a machine delete decisions and alerts from `127.0.0.1` or an address listed in `api.server.trusted_ips`. The UI runs in its own container, so the LAPI sees it with the Docker gateway IP (for example `172.20.0.1`).

Since v3.4.2 the UI handles this on its own: on a 403, the same deletion runs with `cscli` inside the CrowdSec container. Without the Docker socket, add the UI's network to `/etc/crowdsec/config.yaml` and restart CrowdSec (inside Kubernetes, add the pod CIDR instead, for example `10.42.0.0/16` on k3s):

```yaml
api:
  server:
    trusted_ips:
      - 127.0.0.1
      - ::1
      - 172.16.0.0/12   # Docker networks; use the narrowest range that contains the UI container
```

### "Restart CrowdSec" takes a few seconds
The button restarts the CrowdSec container through the Docker API (since v3.1.0; earlier versions sent `SIGHUP`, which could stop the container). The restart takes about 10 to 30 seconds; decisions and alerts are kept, and the UI reports the LAPI as unavailable until it is back. If the container is stopped, the Security Engines page offers *Start CrowdSec*.

### The Sites page or the Target column only shows `http` or `ssh`
The attacked domain comes from the alert context. Add it to CrowdSec's context and restart CrowdSec:

```bash
docker exec crowdsec cscli lapi context add --key target_fqdn --value evt.Meta.target_fqdn
```

### Metrics: log lines are read but 0 % are parsed
*Unparsed* means no parser matched the line. That is normal for uninteresting lines, but if a file shows 0 parsed lines, the parser for that log probably never runs: check the `labels: type:` of that file in the agent's acquisition config and that the matching collection is installed (Hub).

### Metrics show only one server
Every agent must expose Prometheus metrics (see [Metrics from multiple agents](#metrics-from-multiple-agents)) and be listed in `METRICS_URLS` or in **Settings → CrowdSec connection**. The badges at the top of the Metrics page list the sources that answered; *Test* in Settings checks each URL.

### Bouncer effectiveness is empty
Usage metrics need CrowdSec 1.6+ on the LAPI and up-to-date bouncers, which push their metrics to the LAPI periodically. Check with `docker exec crowdsec cscli metrics show bouncers`.

### CTI lookups fail
*Key rejected* means the key is wrong or revoked; *quota reached* means the monthly budget (local or on the CrowdSec side) is used up. Cached results stay available.

### External blocklists are still visible
Check which origins your decisions use:
```bash
docker exec crowdsec cscli decisions list -o json | grep -o '"origin":"[^"]*"' | sort | uniq -c
```
Then open an issue with the output so the detection can be extended.

### The page is slow to load
Look at the LAPI time in the sidebar health panel. A high value, several seconds or more, usually means very large imported blocklists. Reduce overlapping feeds, or lower their volume with the *Max IPs* setting. After a restart of the UI, the first full load can take a while on a Raspberry Pi; later period switches are instant.

### The world map does not load
The browser must be able to reach `cdn.jsdelivr.net` or `unpkg.com` to download the world-atlas map data.

### "EACCES" or "permission denied" on /data
The container runs with `cap_drop: ALL`, so it can only write to a `./data` folder owned by root, which is the default when Docker creates it. Fix an existing folder with `sudo chown -R root:root ./data`.

---

## Version history

| Version | Highlights |
|---|---|
| 3.11.0 | Security hardening: Docker actions limited to `ALLOWED_CONTAINERS`, outbound requests no longer follow redirects, per-account login lockout that also counts in-flight attempts, IPv4-mapped metadata URLs blocked, wider secret masking, `COOKIE_SECURE` option; uniform PostgreSQL/MySQL/MariaDB decisions purge with local TCP clients (`DB_HOST`/`DB_PORT`/`DB_USER`/`DB_NAME` and `DB_PASSWORD_FILE`) |
| 3.10.3 | The refresh button waits for fresh LAPI data instead of returning the server cache |
| 3.10 | Optional hourly purge of expired decisions in an external PostgreSQL database (`DB_CONTAINER`, toggle in Settings → CrowdSec connection) |
| 3.9 | Metrics follow the selected period (counter snapshots every 5 minutes) |
| 3.8 | Unique-IP estimate per level, revised levels, ThreatFox feed, AbuseIPDB direct API |
| 3.7 | Blocklist protection levels (Minimal, Standard, Strong, Maximum) |
| 3.6 | *All* period, total banned IPs KPI, connection settings in the UI (LAPI, machine, bouncer key, container, DDNS interval, retention, metrics URLs), softer light theme, new Metrics page, allowlist deletion |
| 3.5 | Long-term history (12 months), Sites page, CrowdSec CTI reputation, bouncer effectiveness, weekly reports |
| 3.4 | More blocklist feeds, light-to-dark red map scale, per-server metrics, live map with real-time trail, `cscli` fallback for LAPI 403 |
| 3.3 | Instant period switching (30-day cache, incremental refresh), *Banned* state in rankings, new map timeline |
| 3.2 | Alert targets and request details, configurable columns, bulk delete, new alert details, Console-style chart and attack map |
| 3.1 | Map timeline (live and replay), container restart instead of `SIGHUP` |
| 3.0 | Console-style UI, Security Engines, Hub, Scenarios, Simulation & Console pages, saved views everywhere |
| 2.3 | Login page replacing the HTTP Basic pop-up |
| 2.2 | English by default, full security audit, multi-arch Docker image on GHCR |
| 2.0 | Full-stack refactor: modules, atomic writes, toasts and dialogs, live language switch |

---

## License and third-party software

Released under the [MIT License](LICENSE).

- [D3](https://d3js.org) v7.9.0, © 2010-2023 Mike Bostock, ISC license, bundled as `public/d3.min.js`.
- Map data from [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth, public domain), loaded at runtime.
- Flag images from [flagcdn.com](https://flagcdn.com).
- Not affiliated with CrowdSec. CrowdSec is a trademark of its respective owner.
