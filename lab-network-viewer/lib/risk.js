// Puntuación de riesgo: heurística aditiva simple y transparente, NO es un CVSS real.
// Sirve para comparar hosts entre sí dentro de la misma red de laboratorio, nada más.
const { CATEGORIES } = require('./ports');

const WEIGHTS = {
  perExposedService: 1,    // cada puerto abierto suma un poco
  perAdminService: 3,      // SSH/Telnet/RDP/VNC: control remoto del equipo
  fileSharingPresent: 4,   // bonus fijo si hay SMB/FTP/NetBIOS
  legacyServicePresent: 5, // bonus fijo si hay un servicio "innecesario"/legado visible
  weakTlsPresent: 2,       // bonus fijo si algún HTTPS muestra cert autofirmado o vencido
};
const LEGACY_PORTS = new Set([23, 139, 9100]); // Telnet, NetBIOS, impresora sin auth

function scoreHost(openPorts) {
  const adminCount = openPorts.filter(p => p.category === CATEGORIES.REMOTE_ADMIN).length;
  const hasFileSharing = openPorts.some(p => p.category === CATEGORIES.FILE_SHARING);
  const hasLegacy = openPorts.some(p => LEGACY_PORTS.has(p.port));
  const hasWeakTls = openPorts.some(p => p.tls && (p.tls.expired || p.tls.selfSigned));

  const score =
    openPorts.length * WEIGHTS.perExposedService +
    adminCount * WEIGHTS.perAdminService +
    (hasFileSharing ? WEIGHTS.fileSharingPresent : 0) +
    (hasLegacy ? WEIGHTS.legacyServicePresent : 0) +
    (hasWeakTls ? WEIGHTS.weakTlsPresent : 0);

  const level = score === 0 ? 'ninguno' : score < 6 ? 'bajo' : score < 14 ? 'medio' : 'alto';
  return {
    score,
    level,
    factors: { exposedServices: openPorts.length, adminServices: adminCount, fileSharing: hasFileSharing, legacyServices: hasLegacy, weakTls: hasWeakTls },
  };
}

function aggregateRisk(hosts) {
  const distribution = { ninguno: 0, bajo: 0, medio: 0, alto: 0 };
  const servicesByCategory = {};
  for (const h of hosts) {
    distribution[h.risk.level]++;
    for (const p of h.openPorts) servicesByCategory[p.category] = (servicesByCategory[p.category] || 0) + 1;
  }
  return { distribution, servicesByCategory, totalHosts: hosts.length };
}

module.exports = { WEIGHTS, LEGACY_PORTS, scoreHost, aggregateRisk };
