// Lab Network Viewer — Laboratorio Educativo de Ciberseguridad
// Descubre hosts, puertos, servicios y metadatos en una red de laboratorio autorizada.
// SOLO LECTURA: descubrimiento + banner grabbing pasivo + enumeración básica (NetBIOS).
// NO explota, NO fuerza bruta, NO evade, NO extrae credenciales.

const express = require('express');
const path = require('path');
const os = require('os');
const { SCAN_PORTS, HTTPS_PORTS } = require('./lib/ports');
const { getLocalInterfaces, getGateway, getArpTable, cidrToIPs, pingHost, IS_WIN, maskToBits, ipToCidr } = require('./lib/network');
const { scanPort, grabBanner, inspectCert } = require('./lib/scan');
const { resolveHostname } = require('./lib/resolve');
const { lookupVendor, osHint, guessDevice } = require('./lib/fingerprint');
const { buildExposureNotes } = require('./lib/exposure');
const { scoreHost, aggregateRisk } = require('./lib/risk');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/local', async (_req, res) => {
  const interfaces = getLocalInterfaces();
  const gateway = await getGateway();
  res.json({
    hostname: os.hostname(),
    platform: `${os.type()} ${os.release()}`,
    interfaces,
    gateway,
    // ponytail: el scan solo acepta hasta /24; si la red real es más grande (ej. /19),
    // sugerimos el /24 que contiene al host en vez del CIDR real para que el botón "scan" funcione.
    suggestedRange: interfaces[0]
      ? (maskToBits(interfaces[0].netmask) < 24 ? ipToCidr(interfaces[0].ip, '255.255.255.0') : interfaces[0].cidr)
      : '192.168.1.0/24',
  });
});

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

      // Puertos abiertos + banner de cada uno, y resolución de nombre, todo en paralelo:
      // resolveHostname ya intenta NetBIOS solo si el DNS falla, así que no añade latencia
      // cuando el DNS funciona, y no serializa el escaneo de puertos del mismo host.
      const [portResults, { hostname, resolvedVia }] = await Promise.all([
        Promise.all(SCAN_PORTS.map(async (portDef) => {
          if (!(await scanPort(ip, portDef.port))) return null;
          const [{ banner, title }, tlsInfo] = await Promise.all([
            grabBanner(ip, portDef.port),
            HTTPS_PORTS.has(portDef.port) ? inspectCert(ip, portDef.port) : Promise.resolve(null),
          ]);
          return { ...portDef, banner, title, tls: tlsInfo };
        })),
        resolveHostname(ip),
      ]);
      const openPorts = portResults.filter(Boolean);
      const mac = arpTable[ip] || null;
      const risk = scoreHost(openPorts);

      const host = {
        ip, hostname, resolvedVia, mac,
        vendor: lookupVendor(mac),
        rtt, ttl,
        os: osHint(ttl),
        deviceType: guessDevice(openPorts),
        openPorts,
        exposureNotes: buildExposureNotes(openPorts),
        risk,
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

// Reporte para clase: deriva del último escaneo, no vuelve a escanear.
app.get('/api/report', (_req, res) => {
  const { distribution, servicesByCategory } = aggregateRisk(lastResult);
  const noteCounts = {};
  for (const h of lastResult) for (const note of h.exposureNotes) noteCounts[note] = (noteCounts[note] || 0) + 1;
  const topExposureNotes = Object.entries(noteCounts).sort((a, b) => b[1] - a[1]);

  res.json({
    generatedAt: new Date().toISOString(),
    hostCount: lastResult.length,
    servicesByCategory,
    riskDistribution: distribution,
    topExposureNotes,
  });
});

app.listen(PORT, () => {
  console.log(`\n🔭 Lab Network Viewer`);
  console.log(`   http://localhost:${PORT}`);
  console.log(`   Plataforma: ${IS_WIN ? 'Windows' : 'Linux/Mac'}`);
  const ifs = getLocalInterfaces();
  if (ifs[0]) console.log(`   Red detectada: ${ifs[0].ip} → rango sugerido ${ifs[0].cidr}\n`);
});
