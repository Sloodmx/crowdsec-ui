# Running crowdsec-ui in Kubernetes (no Docker socket)

Recap of the Kubernetes backend added on branch `feat/kubernetes-backend`
(commit `162065f`, based on `main` @ `3281b94`, v3.10.3), why it exists, how it
was deployed and verified on a real k3s cluster (2026-12-09).

## Background

Upstream, `cscli` is executed inside the CrowdSec container through the Docker
socket (`src/docker.js`). That works under Docker Compose but not in
Kubernetes: k3s (containerd) has no Docker API, so pages that shell out to
`cscli` (Security Engines, Hub, Scenarios, Simulation & Console, allowlists,
DDNS sync, bouncer effectiveness, *Restart CrowdSec*, the LAPI-403 delete
fallback) were unavailable.

Constraints kept from upstream:

- **No new npm dependency** — Node standard library only.
- **No external binary** — no `kubectl` in the image.
- **No behaviour change outside Kubernetes** — the Docker backend is untouched.

## Architecture

```
Browser ──HTTPS──> Traefik ingress ──> crowdsec-ui pod ──LAPI HTTP (machine)──> crowdsec-lapi pod
                                            │
                                            └── Kubernetes API (pods/exec over WebSocket,
                                                pod service account) ──> cscli in crowdsec-lapi pod
```

`cscli` runs in the CrowdSec pod through the API server's `pods/exec` endpoint
(WebSocket subprotocol `v5.channel.k8s.io`), authenticated with the UI pod's
service-account token. The CrowdSec pod is found by label selector, so its pod
name can change when it is recreated.

## Code changes

10 files, +423/−40. `src/docker.js` is unchanged.

| File | Change |
|---|---|
| `src/k8s.js` (new) | Kubernetes backend implementing the exact `src/docker.js` interface (see mapping below). |
| `src/runtime.js` (new) | Dispatcher: exports `k8s.js` when `C.K8S` is set, otherwise `docker.js`. |
| `src/config.js` | New env vars: `K8S`, `K8S_NAMESPACE`, `CROWDSEC_POD`, `CROWDSEC_LABEL_SELECTOR`, `CROWDSEC_K8S_CONTAINER`, `K8S_TIMEOUT`. |
| `server.js`, `src/engine.js`, `src/conn.js`, `src/allowlists.js`, `src/dbflush.js`, `src/lapi.js` | `require('./docker')` → `require('./runtime')` (`docker.*` → `runtime.*`). `/api/health` additionally reports `docker.backend` (`kubernetes` \| `docker`). |
| `README.md` | *Kubernetes (in-cluster)* section: RBAC example, env table, restart/trusted-IP notes. |

### Interface mapping (`src/docker.js` → `src/k8s.js`)

| Docker backend | Kubernetes backend |
|---|---|
| `cscli` / `cscliJson` (Docker exec API, TTY/non-TTY) | `pods/exec` WebSocket; stdout = channel 1, stderr = channel 2, exit code from the channel-3 status frame. Same error semantics (502 on non-zero for `cscli`, `{stdout, stderr, exitCode}` for `cscliJson`). |
| `readFile` (Docker archive API / tar) | `cat` via exec. |
| `reload` (Docker restart + wait) | **Delete the pod** and wait for a new ready pod (different UID) — the Deployment/StatefulSet recreates it. |
| `check` / `probe` (inspect container) | Pod `get`/`list` by name or label selector. |
| `socketExists` / `needSocket` | API reachable + service-account token present. |

Details worth knowing:

- Kubernetes mode is **auto-detected**: enabled when `KUBERNETES_SERVICE_HOST`
  is present. `K8S=true` forces it, `K8S=false` forces Docker.
- Pod resolution: `CROWDSEC_POD` (explicit name) → pod whose name equals the
  *CrowdSec container* setting → first ready pod matching
  `CROWDSEC_LABEL_SELECTOR` (default `k8s-app=crowdsec,type=lapi`). Resolution
  is cached for 10 s. Container inside the pod: `CROWDSEC_K8S_CONTAINER`, else
  `crowdsec` / `crowdsec-lapi` / `lapi` if present, else the first container.
- Auth/TLS: token from `/var/run/secrets/kubernetes.io/serviceaccount/token`;
  the service-account CA is added to the process trust store
  (`tls.setDefaultCACertificates`), which the native `WebSocket` (undici)
  needs to verify the API server. Node ≥ 22 is required (image is Node 26).
- At most 3 concurrent execs, same as the Docker backend. Output capped at
  32 MiB, same as Docker.
- Namespace defaults to the service account's namespace
  (`.../serviceaccount/namespace`), override with `K8S_NAMESPACE`.

### Exec broker (hardening)

`pods/exec` is effectively a shell in the CrowdSec pod, and that Role as written
covers **every pod in the namespace** (LAPI + agents — RBAC cannot scope by
label, and LAPI pod names change per rollout). To keep that power out of the UI
container, a broker variant was added and is what runs in production:

- Same image, second container in the UI pod, entrypoint `node src/broker.js`:
  HTTP server bound to `127.0.0.1:3100`, authenticated by a shared
  `BROKER_TOKEN`, audit-logging every call as subcommand + exit code (arguments
  never logged — `machines add` carries a password).
- The pod's service account (`crowdsec-ui-broker`) holds the exec/delete Role;
  **only the broker container mounts its projected token**, the pod sets
  `automountServiceAccountToken: false`, and the UI container mounts no token
  at all — it cannot call the Kubernetes API. Kubernetes SAs are pod-scoped,
  so separation is per-container token mounting + a different broker
  `runAsUser` (1001) with all capabilities dropped, plus `readOnlyRootFilesystem`.
  Broker `httpGet` probes can't work against a loopback-only bind, so the
  probes are `exec` probes hitting `127.0.0.1` from inside the container.
- Allowlist enforced by the broker: `cscli` argv[0] limited to the families the
  UI uses (`machines`, `bouncers`, `hub`, `collections`, `parsers`, `scenarios`,
  `postoverflows`, `contexts`, `appsec-configs`, `appsec-rules`, `simulation`,
  `console`, `capi`, `metrics`, `decisions`, `allowlists`, `version`);
  `--config`/`-c`/`--dsn` refused anywhere; file reads restricted to
  `/etc/crowdsec/…` with no `..`; target pod for `cscli` is always the CrowdSec
  pod resolved by the k8s backend.
- Database decisions purge: the client (`psql` or `mysql`/`mariadb`) runs locally
  in the UI or broker container over TCP to `DB_HOST`/`DB_PORT` (the image ships
  `postgresql-client` and `mariadb-client`); no database pod/container exec or
  `DB_CONTAINER` is involved. In broker mode the broker validates the exact local
  client argv (host/port/user/database must match its own
  `DB_HOST`/`DB_PORT`/`DB_USER`/`DB_NAME`), reads `DB_PASSWORD_FILE` itself and
  sets `PGPASSWORD` or `MYSQL_PWD` in the child process environment (never argv).
  Request-supplied `stdin`/password data is refused.
- UI side: `src/broker-client.js` implements the same backend interface over
  HTTP to `BROKER_URL`; `src/runtime.js` picks it first when `BROKER_URL` is
  set. Health reports backend `kubernetes-broker`.

Verified against the live cluster (direct broker+client test, then in
production): positives (`cscli version`, decisions JSON, `readFile`,
`probe`, `reload` ~11 s) all work; negatives return
`401` (no/wrong token) / `403` (`sh`, `cscli config`, `decisions --config`,
`exec sh`, `read-file /etc/passwd`). The old UI service account/Role/RoleBinding
were deleted from the cluster; only `crowdsec-ui-broker` retains
`pods/exec` + pod `delete`.

### RBAC gotcha

A WebSocket `pods/exec` upgrade is a **GET** request, so the Role needs
`get` in addition to `create` on `pods/exec` — `create` alone yields
`403 … cannot get resource "pods/exec"`.

```yaml
rules:
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get", "list", "delete"]      # delete only for "Restart CrowdSec"
  - apiGroups: [""]
    resources: ["pods/exec"]
    verbs: ["get", "create"]
```

## Reference deployment (ifson.lan k3s)

The UI is deployed in the `crowdsec` namespace at
`https://crowdsec.ifson.lan`, managed from Ansible
(`kubernetes/manifests/crowdsec-ui/`, deployed with
`./deploy-manifest.sh crowdsec-ui`):

- `rbac.yml.j2` — ServiceAccount/Role/RoleBinding `crowdsec-ui-broker` (rules
  above; only the broker sidecar may use them — see *Exec broker*). MySQL/MariaDB
  does not need `pods/exec` or RBAC on the database namespace.
- `deployment.yml.j2` — two containers from the same image: the UI
  (`BROKER_URL=http://127.0.0.1:3100`, no SA token mounted) and the
  `cscli-broker` sidecar (`serviceAccountName: crowdsec-ui-broker`,
  `automountServiceAccountToken: false`, projected token mounted only in the
  sidecar, `runAsUser: 1001`). For the decisions purge, the `mysql-crowdsec` secret is
  mounted only in the `cscli-broker` container and `DB_PASSWORD_FILE` points at its
  password key; set `DB_TYPE=mysql`, `DB_HOST=mariadb.infrastructure` (the Service DNS
  name, `<service>.<namespace>`) and `DB_PORT` if needed on the broker and UI. No
  `DB_CONTAINER` is needed. The client runs locally in the image (ships
  `postgresql-client` and `mariadb-client`) over TCP to `DB_HOST`, so the MariaDB pod in
  `infrastructure` needs no extra Role/RoleBinding.
  LAPI at `http://crowdsec-service.crowdsec.svc.cluster.local:8080`.
- LAPI `trusted_ips` includes the pod CIDR `10.42.0.0/16`
  (`crowdsec_lapi_trusted_ips` → `config.yaml.local`), applied with
  `./deploy-chart.sh crowdsec`. Without it the LAPI `403`s admin deletes from
  pod IPs and the UI falls back to `cscli` in the pod (which now works via
  `pods/exec`, but the direct path is cleaner).

### Image

Built for `linux/amd64` (cluster nodes) from an arm64 laptop and pushed to the
local Gitea registry (Docker was already logged in there):

```bash
docker buildx build --platform linux/amd64 --load \
  -t gitea.mistrali.pw/registry/crowdsec-ui:feat-kubernetes-broker .
docker push gitea.mistrali.pw/registry/crowdsec-ui:feat-kubernetes-broker
# digest: sha256:1b0938971a7ceaf156e06ee47f4bd8dc71f3966484780591d7ffd8cc6ea24ea9
# (earlier direct-exec build: :feat-kubernetes-backend, digest sha256:419ea4c2…)
```

The Ansible host var `crowdsec_ui_image` points at this image for now; it
should switch back to a pinned upstream `ghcr.io/sloodmx/crowdsec-ui` digest
once the backend lands in a release. (Upstream CI builds on PRs but only
publishes on `main`/tags.)

## Verification performed (2026-12-09)

Backend exercised directly against the live cluster with a temporary
service account, then end-to-end with the built image in a scratch deployment,
then in production:

- `cscli version` → `v1.8.2-3d369d64`, exit 0; `cscliJson decisions list -o json` parses.
- Bad flag → exit 1, stderr preserved, `cscli` throws 502, health updated.
- `readFile` on existing file (1263 bytes) and missing file (`null`).
- `probe` by pod name and by workload name.
- `reload` → pod deleted and recreated (~11–12 s), new UID, cscli works after.
- In-cluster smoke test (scratch pod, then production pod):
  - `GET /api/health` → 200, `docker.backend: "kubernetes"`, `ok: true`, LAPI ok
  - `GET /api/engine/machines` → 200 (18 → 21 machines)
  - `GET /api/engine/bouncers` → 200 (9 bouncers)
  - `GET /api/hub` → 200 (1418 items, 7 types)
  - `GET /api/allowlists` → 200 (`docker: true`, lists readable)
  - `POST /api/engine/reload` → 200 `{"ok":1,"restarted":true,…}` (needs the
    `X-Requested-With: crowdsec-ui` CSRF header, as from the browser)
- Trusted IPs: decision created with `cscli`, deleted via LAPI admin API from
  the UI pod IP → `200 {"nbDeleted":"1"}` (was 403 before the whitelist).
  Test decisions removed afterwards.

## How to test it yourself

1. Deploy with a service account granted the RBAC above (see README section)
   and open the UI. The **Health** panel shows the `kubernetes` backend.
2. Pages to click through: **Security Engines** (machines/bouncers + bouncer
   effectiveness), **Hub**, **Scenarios**, **Simulation & Console**,
   **Allowlists** (create/add/remove, DDNS), and **Restart CrowdSec**.
3. Or from a shell, port-forward the UI pod and hit the API:

```bash
kubectl -n crowdsec port-forward svc/crowdsec-ui 3000:3000 &
curl -u admin:<password> -H 'Host: crowdsec.ifson.lan' http://127.0.0.1:3000/api/health
```

## Pending

- Open the PR from `feat/kubernetes-backend` to `sloodmx/crowdsec-ui:main`
  (branch is pushed to the fork; `gh pr create` needs collaborator rights on
  upstream, so it goes through the GitHub web UI).
- After merge/release: repin `crowdsec_ui_image` in Ansible to the upstream
  image and redeploy; no manifest changes needed (`K8S` auto-detection).
