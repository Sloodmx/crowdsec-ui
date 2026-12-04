1. Sur le Pi5 : docker exec crowdsec cscli machines add webui -p 'change-moi'
2. Édite docker-compose.yml (LAPI_URL, mots de passe, METRICS_URLS)
3. Métriques : dans config.yaml de chaque CrowdSec, prometheus.listen_addr: 0.0.0.0 (port 6060), puis restart
4. docker compose up -d --build  ->  http://IP:3000
Allowlists : écriture via `docker exec crowdsec cscli allowlists ...` (socket Docker). Doit tourner sur la même machine que le LAPI.
