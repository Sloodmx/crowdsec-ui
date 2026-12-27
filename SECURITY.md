# Security

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's private reporting instead: *Security* tab → *Report a vulnerability*. Include the version (shown under the logo), the steps to reproduce and the impact. You can expect an answer within a few days.

## Threat model

CrowdSec Web UI is an **administration tool**. Anyone with the admin account can ban or unban any IP, edit allowlists and, through the Docker socket, run `cscli` inside the CrowdSec container. It is designed for a **trusted LAN or a VPN**, optionally behind a TLS reverse proxy. It is **not** designed to be exposed directly to the Internet.

| Asset | Protected by |
|---|---|
| Ban / unban / allowlist actions | Login sessions (or HTTP Basic for scripts), CSRF header, read-only role, audit log |
| LAPI machine credentials, bouncer key | Environment variables only, never sent to the browser |
| Notification tokens and custom headers | Masked in every API response, log and error message; `notif.json` written with mode `0600` |
| Host (via the Docker socket) | Same host as the LAPI only; only the containers in `CROWDSEC_CONTAINER`, `DB_CONTAINER` and `ALLOWED_CONTAINERS`; `cscli` is executed with an argument array, never through a shell |

## Follow-up review (v3.12.0, December 2026)

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | High | Changing the LAPI URL in *Settings* (or a notification channel URL) reused the stored machine password, bouncer key, notification token and custom headers against the new origin. | Changing the LAPI origin requires re-entering the machine password and disables the previous bouncer key; changing a channel origin clears its token/headers unless explicitly re-entered. Masked values are never accepted as new secrets. Origin changes are audited. |
| 2 | High | `READ_ONLY=true` still ran background SQL purges, notifications and weekly reports. | `dbflush`, `notify.tick` and `report.tick` are no-ops in read-only mode. |
| 3 | High | `next` after login could redirect outside the UI through a normalized `//host` path. | `next` is validated on the normalized URL client- and server-side. |
| 4 | Medium | `METRICS_URLS` could smuggle a second URL through `;`, and metadata hostnames with a trailing dot bypassed `isMetadataUrl`. | Sources are revalidated after serialization; hostnames are normalized and extra metadata aliases are refused. |
| 5 | Medium | IPv4-mapped or expanded IPv6 forms bypassed private/broad checks and `covers()`; outbound URLs with `user:pass@` failed in `fetch`. | Canonical IPv4/IPv6 checks via `net.BlockList`, mapped `/128 → /32` handling, and Basic credentials extracted from URLs into an `Authorization` header. |
| 6 | Medium | Read-only responses exposed URL paths/queries with secrets (notifications, metrics, LAPI, custom feeds). | `maskUrl` hides credentials, query values and opaque path segments; `redact()` covers more patterns and no longer breaks JSON. |
| 7 | Medium | Blocklist feeds: ThreatFox returned HTTP 410, Binary Defense redirected, Avastel threshold skipped 0.95 rows. | ThreatFox uses the current keyed export (`THREATFOX_API_KEY`, disabled without it), Binary Defense uses its final URL, Avastel imports confidence ≥ 0.95. |
| 8 | Medium | Account lockout was a global DoS and Basic failures did not feed the account counter. | Per-IP lockout plus per-account throttling (including in-flight attempts) that never blocks a correct password; Basic failures count too. |
| 9 | Low | Store write failures were swallowed; audit log writes were not awaited or mode 600; logs were not masked. | Store rejects on failure, audit writes are serialized/flushed on shutdown with mode `0600`, logs and health errors pass through `redact()`. |
| 10 | Low | CTI quota could be exceeded concurrently or consumed by 5xx; statistics cursor/backfill edge cases; state files with wrong JSON types could crash. | Synchronous quota reservation with rollback and per-IP single-flight; validated statistics/state files; corrected backfill and retention. |

## Security audit (v3.11.0)

The server core, the Docker and outbound integrations and the frontend were reviewed again in December 2026. No critical finding; the fixes below ship in v3.11.0.

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | High | **The Docker socket could target any container.** The CrowdSec and database container names set in *Settings* only had to match a name pattern, so an admin session (stolen cookie, XSS) could run the purge `psql` in another container, read its full environment (secrets) or restart it. | Exec, inspect and restart are limited to `CROWDSEC_CONTAINER` and `DB_CONTAINER` from the environment plus `ALLOWED_CONTAINERS`. Checked when saving and again before every Docker call, so values saved by older versions are refused too, with a startup warning. |
| 2 | Medium | **Outbound requests followed redirects** (LAPI, metrics, blocklist feeds, connection test). A URL could redirect to an internal host, and a `307`/`308` on the connection test resent the machine password to the new target. | Every outbound request uses `redirect: 'error'`, as CTI and AbuseIPDB already did. |
| 3 | Medium | **The login lockout could be bypassed.** A successful login with any account (for example the read-only one) reset the IP counter used against the admin password, and parallel requests all passed the check before the first failure was recorded. | Separate counters per IP and per account, in-flight attempts count toward the limit, and a success only clears the counter of that account. |
| 4 | Medium | **The cloud metadata check missed IPv4-mapped IPv6** (`[::ffff:a9fe:a9fe]`). | Mapped forms are converted to IPv4 before the check. |
| 5 | Low | **A malformed cookie** set by another app on the same domain turned every request into HTTP 500. | Cookies that cannot be decoded are ignored. |
| 6 | Low | **Secret masking missed some forms** (`password: x`, `apiKey`, `X-Api-Key`). | Wider patterns in `redact()`. |
| 7 | Low | **The Secure cookie flag depended on `TRUST_PROXY`** behind an HTTPS proxy. | New `COOKIE_SECURE=true` option. `TRUST_PROXY=true` now prints a startup warning reminding that the port must only be reachable through the proxy. |
| 8 | Info | One hub label reached `innerHTML` without escaping (blocked by the CSP anyway). | Escaped. |

Still open, tracked for a later release:

- `TRUST_PROXY` is a boolean. A list of trusted proxy addresses would stop spoofed `X-Forwarded-For` headers when the port is also reachable directly.
- Host names are not resolved before outbound requests, so a name that resolves to an internal address is not blocked (metadata IPs written as IPs are).
- The CSP still allows jsDelivr and unpkg in `connect-src` for the world map data.

## Security audit (v2.2.0)

The whole code base (`server.js`, `src/`, `public/`, `Dockerfile`, `docker-compose.yml`) was reviewed in December 2026, and every finding below was fixed in v2.2.0.

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | High | **Third-party scripts loaded from a CDN** (D3 and topojson-client from jsDelivr, floating major versions, no Subresource Integrity). A compromised CDN or package could run arbitrary JavaScript with admin rights. | D3 7.9.0 is bundled (`public/d3.min.js`) and topojson-client is replaced by a small audited decoder (`public/topo.js`). The CSP is now `script-src 'self'`. Only the world map *data* (JSON) is still fetched from a CDN. |
| 2 | High | **A manual ban could cover the whole Internet or lock the admin out**: `0.0.0.0/0`, `::/0`, or a range containing the admin's own IP were accepted. | Ranges broader than /8 (IPv4) or /32 (IPv6) are refused. A ban that covers the requester's IP returns `409` and needs an explicit confirmation in the UI (`force`). |
| 3 | Medium | **Blocklist feeds could push huge IPv6 ranges** (e.g. `2000::/3`), and **IPv6 allowlist ranges were ignored** during imports, so allowlisted IPv6 hosts could be banned. | Feeds: IPv6 prefixes shorter than /32 and special ranges (link-local, ULA, multicast, documentation, IPv4-mapped) are rejected. Allowlists are matched with `net.BlockList` for IPv4 and IPv6, addresses and ranges, in both directions. |
| 4 | Medium | **Login rate limiting was bypassable or abusable behind a reverse proxy.** Every client shared the proxy IP, so one attacker could lock everyone out. The table of failed attempts was also unbounded. | New `TRUST_PROXY` option reads the client IP from the last `X-Forwarded-For` hop, which the client cannot spoof. The table is capped at 10,000 entries. Failed logins and lockouts are written to the audit log. |
| 5 | Medium | **DNS rebinding** when authentication is disabled: a malicious site could make the browser talk to the UI as a same-origin page. | New `ALLOWED_HOSTS` option rejects unknown `Host` headers with `421`. A startup warning is printed when authentication is disabled. |
| 6 | Medium | **SSRF to cloud metadata services**: notification URLs and custom feed URLs could target `169.254.169.254` and similar, e.g. on an Oracle Cloud VPS. Webhooks also followed redirects. | Link-local and known metadata hosts are rejected for channels and feeds, and webhook redirects are no longer followed. |
| 7 | Low | **CSV formula injection**: exported cells starting with `=`, `+`, `-` or `@` (scenario names, AS names) could run as formulas in Excel or LibreOffice. | Such cells are prefixed with `'`. |
| 8 | Low | **Option injection in `cscli` arguments**: a free-text description starting with `-` could be parsed as a `cscli` flag. | Leading dashes are stripped from every free-text argument. |
| 9 | Low | **Slow-client denial of service**: Node's default timeouts are generous. | Header timeout 20 s, request timeout 60 s, keep-alive 5 s, at most 100 headers. |
| 10 | Low | **Weak or default credentials were accepted silently.** | A warning is printed at startup for an empty `AUTH_USER`, short or default passwords (`change-me`, `admin`…) and a default `MACHINE_PASSWORD`. |
| 11 | Low | **Privacy**: unknown IPs were always sent to `ipwho.is` for country / AS lookup. | New `GEOIP_LOOKUP=false` option disables it. |
| 12 | Info | Missing defense-in-depth headers and a hardened container profile. | Added `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, a stricter `Permissions-Policy`, HSTS when TLS is terminated by a trusted proxy, and `Cache-Control: no-store` on `401`. `docker-compose.yml` now uses a read-only root filesystem, `no-new-privileges` and `cap_drop: ALL`. IDs coming from the LAPI are now escaped in every HTML template. |

## Login page (v2.3.0)

v2.3.0 replaces the browser's HTTP Basic pop-up with a real sign-in page:

- Each session gets a random 256-bit token, sent in a cookie with `HttpOnly`, `SameSite=Strict` and `Path=/`, plus `Secure` over HTTPS. The server keeps only its SHA-256 hash, in memory, so restarting the container signs everyone out.
- A session ends after 12 h of inactivity or 24 h. With *Remember me* it lasts up to 30 days. At most 1,000 sessions exist at once; beyond that, the oldest is evicted.
- `POST /api/login` requires the `X-Requested-With` header (no login CSRF). Failed attempts count toward the IP lockout and are slowed down by a random 400–700 ms delay. Responses never say whether the username or the password was wrong.
- The `next` parameter after login only accepts local paths (no open redirect).
- `LOGIN`, `LOGOUT`, `AUTH FAIL` and `AUTH LOCKOUT` events are written to the audit log.
- HTTP Basic remains accepted for scripts, but the server never sends `WWW-Authenticate`, so the browser pop-up no longer appears.

## Security Engine management (v3.0.0)

v3 adds pages that run `cscli` inside the CrowdSec container: machines, bouncers, Hub, simulation and console options. They are the most powerful actions in the UI, so:

- Every one of them is a write route: admin role only, `X-Requested-With` header required, recorded in the audit log.
- Inputs are whitelisted: operation names, hub types, console options, and machine, bouncer and hub item names (strict patterns, no value may start with `-`). Arguments are passed to the Docker API as an array, never through a shell, and mutating calls are serialized with a lock.
- The UI refuses to delete its own machine (`MACHINE_ID`).
- A new bouncer's API key is returned only in the response to the request that created it and shown once. It is never written to the audit log or to the server logs.
- Hub YAML is read from the container through the Docker archive API, only for `.yaml` / `.yml` files under `/etc/crowdsec/` with no `..`, and is capped at 64 KB.
- Read-only users can trigger `cscli` reads, so at most 3 `cscli` processes run at once, and machine, bouncer, simulation and console reads are cached for 5 seconds.
- Saved-view options are limited to a flat object of at most 20 keys (no `__proto__`), with short string, number or boolean values. There are at most 50 saved views per page.

### Already in place before this audit

- Strict HTTP Basic parsing, constant-time credential comparison (SHA-256 + `timingSafeEqual`), and a lockout after 20 failures in 10 minutes.
- CSRF protection: every write request needs `X-Requested-With: crowdsec-ui`, which forces a CORS preflight that no other origin can pass.
- A read-only role, enforced on the server for every write route.
- CSP without inline scripts, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`.
- Validation of IPs, CIDR ranges, durations, list names, URLs (`http` / `https` only), HTTP header names and values, and numeric ranges. JSON bodies are capped at 1 MB.
- Downloaded blocklists are capped in size (`FEED_MAX_BYTES`) and concurrency (`FEED_CONCURRENCY`).
- Atomic, serialized writes of the state files; background jobs never overlap.
- Secrets redacted from errors and logs; an audit log of every change.

### Accepted risks

- **The Docker socket gives root-equivalent access to the host.** It is required to edit allowlists with `cscli`. If you do not need allowlist editing, remove the socket mount: the UI keeps working, and allowlists become read-only.
- **Without HTTPS, the password (at sign-in) and the session cookie travel in clear text.** Use HTTPS (a reverse proxy) or a VPN when you are not on a trusted LAN.
- **`style-src 'unsafe-inline'`** remains because the UI uses inline styles. Every dynamic value is HTML-escaped, so this does not allow script execution.
- **The last displayed data is cached in the browser's `localStorage`** so pages appear instantly. Avoid using the UI from a shared computer.
- **Admins can still point notification channels or feeds at internal hosts.** This is a feature, for example a webhook on your LAN; only cloud metadata endpoints are blocked, and redirects are never followed.

## Hardening checklist

1. Set `AUTH_USER` and a random `AUTH_PASS` of 12 characters or more. Use `READONLY_USER` / `READONLY_PASS` for people who only need to look.
2. Register the LAPI machine with a random password, not `change-me`.
3. Keep the UI on your LAN or VPN. If you expose it, put it behind a TLS reverse proxy, set `TRUST_PROXY=true` (only if the port is not reachable directly), `COOKIE_SECURE=true` and `ALLOWED_HOSTS`, and add an extra layer such as SSO, mTLS or an IP allowlist on the proxy.
4. Keep `read_only`, `no-new-privileges` and `cap_drop: ALL` from the provided `docker-compose.yml`.
5. Set `AUDIT_FILE=/data/audit.log` and review it, including `AUTH FAIL` and `AUTH LOCKOUT` entries.
6. The Docker socket is needed for allowlist editing and for the Security Engines, Hub, Scenarios and Simulation & Console pages. If you use none of them, remove the mount: the rest of the UI keeps working.
7. List only the containers the UI really needs in `ALLOWED_CONTAINERS` (usually just the database container, if any).
8. Watch the container logs for `SECURITY WARNING` lines at startup.
