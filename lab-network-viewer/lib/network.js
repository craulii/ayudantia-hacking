// Información de la red local del propio equipo + utilidades de rango/ping.
const { exec } = require('child_process');
const os = require('os');
const IS_WIN = process.platform === 'win32';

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

function getArpTable() {
  return new Promise((resolve) => {
    const fs = require('fs');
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

module.exports = {
  IS_WIN, maskToBits, ipToCidr, getLocalInterfaces, getGateway, getArpTable,
  cidrToIPs, intToIP, pingHost,
};
