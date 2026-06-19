// Heurísticas de inferencia: fabricante por MAC, SO por TTL, tipo de dispositivo por puertos.
const oui = require('../oui');

function lookupVendor(mac) {
  if (!mac) return 'Desconocido';
  return oui[mac.replace(/:/g, '').substring(0, 6).toUpperCase()] || 'Desconocido';
}

// ponytail: el TTL solo da una pista — no hay forma de saber cuántos saltos hubo sin
// traceroute, así que la confianza baja cuanto más lejos está el valor del "de fábrica"
// (64 Linux/Unix, 128 Windows). No es determinístico, se documenta así en toda la UI.
function osHint(ttl) {
  if (ttl == null) return { hint: null, confidence: null };
  if (ttl >= 60 && ttl <= 64) return { hint: 'Linux/Unix', confidence: 'alta' };
  if (ttl > 0 && ttl < 60) return { hint: 'Linux/Unix', confidence: 'media' };
  if (ttl > 64 && ttl <= 128) return { hint: 'Windows', confidence: ttl >= 120 ? 'alta' : 'media' };
  if (ttl > 128 && ttl <= 255) return { hint: 'Equipo de red', confidence: 'media' };
  return { hint: 'Desconocido', confidence: 'baja' };
}

function guessDevice(openPorts) {
  const p = new Set(openPorts.map(o => o.port));
  if (p.has(9100)) return 'Impresora';
  if (p.has(3389)) return 'Windows (RDP)';
  if (p.has(445) || p.has(139)) return 'Windows / SMB';
  if (p.has(53) && p.size <= 2) return 'Router / DNS';
  if (p.has(22) && (p.has(80) || p.has(443))) return 'Servidor Linux';
  if (p.has(3306) || p.has(5432) || p.has(1433)) return 'Servidor de BD';
  if (p.has(80) || p.has(443) || p.has(8080) || p.has(8443)) return 'Servidor web';
  if (p.has(22)) return 'Host SSH';
  if (openPorts.length === 0) return 'Host (sin puertos comunes)';
  return 'Genérico';
}

module.exports = { lookupVendor, osHint, guessDevice };
