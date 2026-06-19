// Probes TCP de bajo nivel: ¿puerto abierto? + banner grabbing pasivo.
const net = require('net');
const tls = require('tls');
const { HTTP_PORTS } = require('./ports');

function scanPort(ip, port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let done = false;
    const finish = (open) => { if (!done) { done = true; socket.destroy(); resolve(open); } };
    socket.setTimeout(700);
    socket.on('connect', () => finish(true));
    socket.on('timeout', () => finish(false));
    socket.on('error', () => finish(false));
    socket.connect(port, ip);
  });
}

// Banner grabbing PASIVO: lee lo que el servicio anuncia al conectar.
// Para HTTP envía un GET mínimo (igual que cualquier navegador) para leer el header Server
// y el <title> de la página — sin credenciales, sin payloads, sin seguir enlaces.
function grabBanner(ip, port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const isHttp = HTTP_PORTS.has(port);
    const cap = isHttp ? 4096 : 1024; // las páginas web traen más texto antes del <title>
    let data = '';
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true; socket.destroy();
      resolve({ banner: parseBanner(port, data), title: isHttp ? extractTitle(data) : null });
    };
    socket.setTimeout(1200);
    socket.on('connect', () => { if (isHttp) socket.write(`GET / HTTP/1.0\r\nHost: ${ip}\r\n\r\n`); });
    socket.on('data', (chunk) => { data += chunk.toString('utf8'); if (data.length > cap) done(); });
    socket.on('timeout', done);
    socket.on('error', () => { settled = true; resolve({ banner: null, title: null }); });
    socket.on('close', done);
    socket.connect(port, ip);
  });
}
function parseBanner(port, raw) {
  if (!raw || !raw.trim()) return null;
  if (HTTP_PORTS.has(port)) {
    const m = raw.match(/server:\s*(.+)/i);
    if (m) return m[1].trim().slice(0, 80);
    const status = raw.split('\r\n')[0];
    return status ? status.trim().slice(0, 80) : null;
  }
  // Protocolos de texto (SSH/FTP/SMTP) traen banner legible; binarios (MySQL) traen la
  // versión incrustada. Limpiamos no imprimibles y, si hay un patrón de versión, lo priorizamos.
  const clean = raw.replace(/[^\x20-\x7e]+/g, ' ').trim();
  const ver = clean.match(/[\w.\-+]*\d+\.\d+[\w.\-+]*/);
  const firstLine = clean.split(/\s{2,}/)[0];
  return (ver && ver[0].length >= 3 ? `${firstLine.slice(0, 40)} (${ver[0]})` : firstLine).slice(0, 80) || null;
}
function extractTitle(raw) {
  const m = raw && raw.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = m && m[1].trim();
  return title ? title.slice(0, 100) : null;
}

// Inspección de certificado TLS: el certificado se envía sin cifrar como parte del propio
// handshake, a cualquier cliente que se conecte — leerlo no es distinto de abrir la página
// en un navegador y mirar el candado. rejectUnauthorized:false porque queremos VER certificados
// inválidos/autofirmados/vencidos, no rechazarlos.
function inspectCert(ip, port) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => { if (!settled) { settled = true; resolve(result); } };
    const socket = tls.connect({ host: ip, port, servername: ip, rejectUnauthorized: false, timeout: 1500 }, () => {
      const cert = socket.getPeerCertificate();
      socket.destroy();
      if (!cert || !cert.subject) return finish(null);
      const subjectCN = cert.subject.CN || null;
      const issuerCN = (cert.issuer && cert.issuer.CN) || null;
      const validTo = cert.valid_to ? new Date(cert.valid_to) : null;
      const daysUntilExpiry = validTo ? Math.round((validTo - Date.now()) / 86400000) : null;
      finish({
        subjectCN, issuerCN,
        validTo: cert.valid_to || null,
        selfSigned: !!(subjectCN && issuerCN && subjectCN === issuerCN),
        expired: daysUntilExpiry != null ? daysUntilExpiry < 0 : null,
        daysUntilExpiry,
      });
    });
    socket.on('timeout', () => { socket.destroy(); finish(null); });
    socket.on('error', () => finish(null));
  });
}

module.exports = { scanPort, grabBanner, parseBanner, inspectCert };
