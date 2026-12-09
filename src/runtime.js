'use strict';
/*
 * Sélection du backend qui exécute cscli et inspecte CrowdSec :
 * - Kubernetes (par défaut dans un pod : KUBERNETES_SERVICE_HOST est présent) : `k8s.js` ;
 * - Docker (hors cluster, ou K8S=false) : `docker.js`, inchangé.
 *
 * Les deux modules exposent la même interface : cscli, cscliJson, execIn, containerEnv,
 * reload, readFile, socketExists, needSocket, check, probe, health.
 */
const C = require('./config');
module.exports = C.K8S ? require('./k8s') : require('./docker');
