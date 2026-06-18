// Lab Network Viewer — Laboratorio Educativo de Ciberseguridad
// Descubre hosts, puertos, servicios y metadatos en una red de laboratorio autorizada.
// SOLO LECTURA: descubrimiento + banner grabbing pasivo. NO explota, NO autentica, NO modifica.

const express = require('express');
const { exec }  = require('child_process');
const net       = require('net');
const os        = require('os');
const dns       = require('dns').promises;
const fs        = require('fs');
const path      = require('path');
const oui       = require('./oui');

const app  = express();
const PORT = process.env.PORT || 3001;
const IS_WIN = process.platform === 'win32';

// Puertos comunes con su servicio. HTTP_PORTS reciben un HEAD para leer el header Server.
const SCAN_PORTS = [
  { port: 21,   name: 'FTP'        }, { port: 22,   name: 'SSH'        },
  { port: 23,   name: 'Telnet'     }, { port: 25,   name: 'SMTP'       },
  { port: 53,   name: 'DNS'        }, { port: 80,   name: 'HTTP'       },
  { port: 110,  name: 'POP3'       }, { port: 135,  name: 'MSRPC'      },
  { port: 139,  name: 'NetBIOS'    }, { port: 143,  name: 'IMAP'       },
  { port: 443,  name: 'HTTPS'      }, { port: 445,  name: 'SMB'        },
  { port: 993,  name: 'IMAPS'      }, { port: 995,  name: 'POP3S'      },
  { port: 1433, name: 'MSSQL'      }, { port: 3306, name: 'MySQL'      },
  { port: 3389, name: 'RDP'        }, { port: 5432, name: 'PostgreSQL' },
  { port: 5900, name: 'VNC'        }, { port: 8080, name: 'HTTP-alt'   },
  { port: 8443, name: 'HTTPS-alt'  }, { port: 9100, name: 'Printer'    },
];
const HTTP_PORTS = new Set([80, 8080]);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Información de la red local del propio equipo ───────────────────────────
function maskToBits(mask) {
  return mask.split('.').map(Number).reduce((acc, o) => acc + (o.toString(2).match(/1/g) || []).length, 0);
}
function ipToCidr(ip, mask) {
  const bits = maskToBits(mask);
  const ipInt = ip.split('.').map(Number).reduce((a, o) => ((a << 8) + o) >>> 0, 0);
  const maskInt = bits === 0 ? 0 : (0xFFFFFFFF << (32 - bits)) >>> 0;
  const net = (ipInt & maskInt) >>> 0;
  const netIp = [(net >>> 24) & 255, (net >>> 16) & 255, (net >>> 8) & 255, net & 255].join('.');
  return `${netIp}/${bits}`;
}
// Adaptadores virtuales típicos a despriorizar al sugerir un rango.
const VIRTUAL_IFACE = /virtual|vethernet|wsl|vbox|host-only|loopback|hyper-v|docker|vmnet/i;
function isVirtualIp(ip) { return ip.startsWith('192.168.56.') || ip.startsWith('172.'); }

function getLocalInterfaces() {
  const out = [];
  for (const [iface, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs) {
      if (a.family === 'IPv4' && !a.internal) {
        out.push({ iface, ip: a.address, netmask: a.netmask, mac: a.mac.toUpperCase(), cidr: ipToCidr(a.address, a.netmask) });
      }
    }
  }
  // Ordena: interfaces reales (Wi-Fi/Ethernet físico) antes que las virtuales
  return out.sort((a, b) => score(a) - score(b));
}
function score(i) {
  let s = 0;
  if (VIRTUAL_IFACE.test(i.iface)) s += 2;
  if (isVirtualIp(i.ip)) s += 1;
  return s;
}

function getGateway() {
  return new Promise((resolve) => {
    if (!IS_WIN) {
      exec('ip route', { timeout: 3000 }, (err, out) => {
        const m = !err && out ? out.match(/default via ([\d.]+)/) : null;
        resolve(m ? m[1] : null);
      });
      return;
    }
    // Windows: 'route print 0.0.0.0' es numérico → independiente del idioma del SO.
    exec('route print -4 0.0.0.0', { timeout: 3000 }, (err, out) => {
      if (err || !out) return resolve(null);
      const m = out.match(/^\s*0\.0\.0\.0\s+0\.0\.0\.0\s+([\d.]+)/m);
      resolve(m ? m[1] : null);
    });
  });
}

app.get('/api/local', async (_req, res) => {
  const interfaces = getLocalInterfaces();
  const gateway = await getGateway();
  res.json({
    hostname: os.hostname(),
    platform: `${os.type()} ${os.release()}`,
    interfaces,
    gateway,
    suggestedRange: interfaces[0] ? interfaces[0].cidr : '192.168.1.0/24',
  });
});

// ─── Utilidades de escaneo ────────────────────────────────────────────────────
function cidrToIPs(cidr) {
  if (!cidr.includes('/')) cidr += '/32';
  const [base, bits] = cidr.split('/');
  const prefix = parseInt(bits, 10);
  if (isNaN(prefix) || prefix < 16 || prefix > 32) throw new Error('Rango inválido. Usa CIDR /16 a /32 (ej. 192.168.1.0/24)');
  const parts = base.split('.').map(Number);
  if (parts.length !== 4 || parts.some(p => isNaN(p) || p < 0 || p > 255)) throw new Error('IP base inválida');
  const baseInt = (parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3];
  const count = Math.pow(2, 32 - prefix);
  if (prefix === 32) return [base];
  if (prefix === 31) return [0, 1].map(i => intToIP(baseInt + i));
  const ips = [];
  for (let i = 1; i < count - 1; i++) ips.push(intToIP(baseInt + i));
  return ips;
}
function intToIP(n) { return [(n >> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255].join('.'); }

function pingHost(ip) {
  return new Promise((resolve) => {
    const cmd = IS_WIN ? `ping -n 1 -w 600 ${ip}` : `ping -c 1 -W 1 ${ip}`;
    const start = Date.now();
    exec(cmd, { timeout: 2000 }, (err, stdout) => {
      if (err) return resolve({ alive: false });
      // Algunos "host unreachable" salen con código 0; exigir respuesta con TTL/bytes
      if (IS_WIN && /unreachable|tiempo de espera agotado|request timed out/i.test(stdout || '')) return resolve({ alive: false });
      const ttlMatch = (stdout || '').match(/ttl[=:]\s*(\d+)/i);
      resolve({ alive: true, rtt: Date.now() - start, ttl: ttlMatch ? parseInt(ttlMatch[1]) : null });
    });
  });
}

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

// Banner grabbing PASIVO: lee solo el saludo que el servicio anuncia al conectar.
// Para HTTP envía un HEAD mínimo para obtener el header Server. Sin credenciales, sin payloads.
function grabBanner(ip, port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let data = '';
    let settled = false;
    const done = () => { if (!settled) { settled = true; socket.destroy(); resolve(parseBanner(port, data)); } };
    socket.setTimeout(1200);
    socket.on('connect', () => { if (HTTP_PORTS.has(port)) socket.write(`HEAD / HTTP/1.0\r\nHost: ${ip}\r\n\r\n`); });
    socket.on('data', (chunk) => { data += chunk.toString('utf8'); if (data.length > 1024) done(); });
    socket.on('timeout', done);
    socket.on('error', () => { settled = true; resolve(null); });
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

async function getHostname(ip) {
  try { const names = await dns.reverse(ip); return names[0] || null; } catch { return null; }
}

function getArpTable() {
  return new Promise((resolve) => {
    if (!IS_WIN && fs.existsSync('/proc/net/arp')) {
      fs.readFile('/proc/net/arp', 'utf8', (err, data) => {
        if (err) return resolve({});
        const table = {};
        for (const line of data.split('\n').slice(1)) {
          const c = line.trim().split(/\s+/);
          if (c.length >= 4 && c[3] !== '00:00:00:00:00:00') table[c[0]] = c[3].toUpperCase();
        }
        resolve(table);
      });
    } else {
      exec('arp -a', { timeout: 3000 }, (err, stdout) => {
        if (err) return resolve({});
        const table = {};
        for (const line of stdout.split('\n')) {
          const m = line.match(/(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2})/);
          if (m) table[m[1]] = m[2].replace(/-/g, ':').toUpperCase();
        }
        resolve(table);
      });
    }
  });
}

function lookupVendor(mac) {
  if (!mac) return 'Desconocido';
  return oui[mac.replace(/:/g, '').substring(0, 6).toUpperCase()] || 'Desconocido';
}
function osHint(ttl) {
  if (ttl == null) return null;
  if (ttl <= 64) return 'Linux/Unix';
  if (ttl <= 128) return 'Windows';
  return 'Equipo de red';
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

// ─── Estado del scan ──────────────────────────────────────────────────────────
let scanning = false;
let lastResult = [];

app.get('/api/scan', async (req, res) => {
  if (scanning) return res.status(409).json({ error: 'Hay un scan en progreso.' });
  const range = req.query.range;
  if (!range) return res.status(400).json({ error: 'Falta ?range=' });

  let ips;
  try { ips = cidrToIPs(range); }
  catch (e) { return res.status(400).json({ error: e.message }); }
  if (ips.length > 254) return res.status(400).json({ error: 'Máximo /24 (254 hosts) por escaneo.' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  scanning = true; lastResult = [];
  let aborted = false;
  res.on('close', () => { aborted = true; });
  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  send({ type: 'start', total: ips.length, range });
  const arpTable = await getArpTable();

  const BATCH = 16;
  for (let i = 0; i < ips.length && !aborted; i += BATCH) {
    await Promise.all(ips.slice(i, i + BATCH).map(async (ip) => {
      if (aborted) return;
      const { alive, rtt, ttl } = await pingHost(ip);
      if (!alive) return;

      // Puertos abiertos + banner de cada uno, y hostname, en paralelo
      const [portResults, hostname] = await Promise.all([
        Promise.all(SCAN_PORTS.map(async ({ port, name }) => {
          if (!(await scanPort(ip, port))) return null;
          const banner = await grabBanner(ip, port);
          return { port, name, banner };
        })),
        getHostname(ip),
      ]);
      const openPorts = portResults.filter(Boolean);
      const mac = arpTable[ip] || null;

      const host = {
        ip, hostname, mac,
        vendor: lookupVendor(mac),
        rtt, ttl,
        osHint: osHint(ttl),
        deviceType: guessDevice(openPorts),
        openPorts,
      };
      lastResult.push(host);
      send({ type: 'host', host });
    }));
    send({ type: 'progress', scanned: Math.min(i + BATCH, ips.length), total: ips.length });
  }

  send({ type: 'done', total: lastResult.length });
  res.end();
  scanning = false;
});

app.get('/api/result', (_req, res) => res.json(lastResult));
app.get('/api/status', (_req, res) => res.json({ scanning, hosts: lastResult.length }));

app.listen(PORT, () => {
  console.log(`\n🔭 Lab Network Viewer`);
  console.log(`   http://localhost:${PORT}`);
  console.log(`   Plataforma: ${IS_WIN ? 'Windows' : 'Linux/Mac'}`);
  const ifs = getLocalInterfaces();
  if (ifs[0]) console.log(`   Red detectada: ${ifs[0].ip} → rango sugerido ${ifs[0].cidr}\n`);
});
