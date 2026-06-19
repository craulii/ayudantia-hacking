// Resolución de nombre de host por dos vías pasivas/de enumeración básica:
// 1) DNS inverso (PTR) — el caso más común y barato.
// 2) NetBIOS Node Status (NBSTAT, UDP/137) — consulta unicast de solo lectura que la mayoría
//    de hosts Windows responde con su propio nombre, útil cuando el DNS inverso no existe
//    (lo normal en redes de laboratorio sin DNS interno configurado).
const dns = require('dns').promises;
const dgram = require('dgram');

async function viaDns(ip) {
  try { const names = await dns.reverse(ip); return names[0] || null; } catch { return null; }
}

// Codificación NetBIOS "half-ascii": cada nibble de cada byte del nombre (16 bytes, con
// padding NUL) se mapea a una letra A-P. El nombre comodín '*' + NULs pide el "node status".
function encodeNbName(name) {
  const raw = Buffer.alloc(16, 0x00);
  Buffer.from(name, 'ascii').copy(raw);
  const encoded = Buffer.alloc(32);
  for (let i = 0; i < 16; i++) {
    encoded[i * 2] = 0x41 + ((raw[i] >> 4) & 0x0f);
    encoded[i * 2 + 1] = 0x41 + (raw[i] & 0x0f);
  }
  return encoded;
}

// ponytail: el paquete de consulta es siempre el mismo (nombre comodín "*"), se precomputa
// una sola vez a nivel de módulo en vez de reconstruirlo en cada llamada.
const NBSTAT_QUERY = Buffer.concat([
  Buffer.from([0x29, 0x29]),                         // transaction id (fijo, no nos importa correlacionar)
  Buffer.from([0x00, 0x00]),                         // flags: standard query
  Buffer.from([0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]), // QDCOUNT=1, resto 0
  Buffer.from([0x20]),                               // longitud del nombre codificado (32)
  encodeNbName('*'),
  Buffer.from([0x00]),                               // terminador de nombre (root)
  Buffer.from([0x00, 0x21]),                         // QTYPE = NBSTAT
  Buffer.from([0x00, 0x01]),                         // QCLASS = IN
]);

// Extrae el primer nombre NetBIOS "único" (no de grupo) con sufijo 0x00 (estación de trabajo),
// que en la práctica es el hostname del equipo.
function parseNbstatResponse(buf) {
  try {
    let offset = 12; // header
    offset += 1 + buf[offset] + 1; // longitud + nombre de la pregunta + terminador
    offset += 4; // QTYPE + QCLASS

    const rrNameLen = buf[offset];
    offset += (rrNameLen & 0xc0) === 0xc0 ? 2 : 1 + rrNameLen + 1; // puntero de compresión o nombre literal
    offset += 2 + 2 + 4; // TYPE + CLASS + TTL
    const rdlength = buf.readUInt16BE(offset); offset += 2;
    void rdlength;

    const numNames = buf[offset]; offset += 1;
    for (let i = 0; i < numNames; i++) {
      const name = buf.slice(offset, offset + 15).toString('ascii').trim();
      const suffix = buf[offset + 15];
      const flags = buf.readUInt16BE(offset + 16);
      offset += 18;
      const isGroup = (flags & 0x8000) !== 0;
      if (!isGroup && suffix === 0x00 && name) return name;
    }
    return null;
  } catch { return null; }
}

function viaNetbios(ip) {
  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4');
    let settled = false;
    const finish = (name) => {
      if (settled) return;
      settled = true;
      try { socket.close(); } catch { /* ya cerrado */ }
      resolve(name);
    };
    const timer = setTimeout(() => finish(null), 500);
    socket.once('error', () => { clearTimeout(timer); finish(null); });
    socket.once('message', (msg) => { clearTimeout(timer); finish(parseNbstatResponse(msg)); });
    socket.send(NBSTAT_QUERY, 137, ip, (err) => { if (err) { clearTimeout(timer); finish(null); } });
  });
}

// Intenta DNS primero (barato, universal); si no resuelve, prueba NetBIOS (solo responden
// equipos Windows con el servicio habilitado). mDNS pasivo queda como mejora futura — ver docs/usage.md.
async function resolveHostname(ip) {
  const dnsName = await viaDns(ip);
  if (dnsName) return { hostname: dnsName, resolvedVia: 'dns' };
  const nbName = await viaNetbios(ip);
  if (nbName) return { hostname: nbName, resolvedVia: 'netbios' };
  return { hostname: null, resolvedVia: null };
}

module.exports = { viaDns, viaNetbios, resolveHostname };
