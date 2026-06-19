// Lab Network Viewer — Frontend (SOC dashboard)

let allHosts = [];
let eventSource = null;
let autoRefreshTimer = null;
let localInfo = null;
let sortKey = 'ip';

const DANGER_PORTS = new Set([23, 3389, 445, 139, 5900, 1433]); // exposición sensible
const WARN_PORTS   = new Set([21, 3306, 5432, 8080, 9100]);
const RISK_COLOR   = { alto: 'var(--red)', medio: 'var(--yellow)', bajo: 'var(--cyan)', ninguno: 'var(--dim)' };

// ─── Init ────────────────────────────────────────────────────────────────────
async function init() {
  try {
    localInfo = await fetch('/api/local').then(r => r.json());
    document.getElementById('li-host').textContent     = localInfo.hostname || '—';
    document.getElementById('li-platform').textContent = localInfo.platform || '—';
    document.getElementById('li-gw').textContent       = localInfo.gateway || '—';
    if (localInfo.interfaces[0]) {
      document.getElementById('li-ip').textContent     = localInfo.interfaces[0].ip;
      document.getElementById('li-subnet').textContent = localInfo.interfaces[0].cidr;
    }
    document.getElementById('range-input').value = localInfo.suggestedRange || '192.168.1.0/24';
  } catch { /* sin red detectable */ }
}

function useLocalRange() {
  if (localInfo && localInfo.suggestedRange) setRange(localInfo.suggestedRange);
}

// ─── Scan ─────────────────────────────────────────────────────────────────────
function startScan() {
  const range = document.getElementById('range-input').value.trim();
  if (!range) return;
  const prefix = +(range.split('/')[1] ?? 32);
  if (prefix < 24) { alert('Rango muy grande: usa /24 o más específico (máx. 254 hosts).'); return; }

  allHosts = [];
  updateMetrics();
  document.getElementById('results-body').innerHTML = '';
  document.getElementById('results-table').style.display = 'none';
  document.getElementById('empty-state').style.display = 'none';
  document.getElementById('filter-bar').style.display = 'flex';
  document.getElementById('view-tabs').style.display = 'flex';

  const pbWrap = document.getElementById('progress-bar-wrap');
  const pb = document.getElementById('progress-bar');
  const pt = document.getElementById('progress-text');
  pbWrap.style.display = 'flex';
  setProgress(pb, 0);
  pt.textContent = 'Iniciando scan...';

  document.getElementById('scan-btn').disabled = true;
  document.getElementById('stop-btn').style.display = 'inline-block';

  if (eventSource) eventSource.close();
  eventSource = new EventSource(`/api/scan?range=${encodeURIComponent(range)}`);

  eventSource.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'start') pt.textContent = `Escaneando ${msg.total} IPs en ${msg.range}...`;
    if (msg.type === 'host') {
      allHosts.push(msg.host);
      renderTable();
      updateMetrics();
      document.getElementById('results-table').style.display = 'table';
    }
    if (msg.type === 'progress') {
      const pct = Math.round((msg.scanned / msg.total) * 100);
      setProgress(pb, pct);
      pt.textContent = `${msg.scanned} / ${msg.total} IPs escaneadas · ${allHosts.length} hosts`;
      document.getElementById('m-scanned').textContent = msg.scanned;
    }
    // ponytail: cerramos explícitamente el EventSource al terminar — si no, el navegador
    // reintenta la conexión solo (comportamiento por defecto de EventSource) y dispara un
    // scan nuevo sin pasar por startScan(), duplicando hosts porque allHosts nunca se limpia.
    if (msg.type === 'done') { eventSource.close(); eventSource = null; scanDone(`Completado — ${msg.total} host(s) encontrado(s)`); }
  };
  eventSource.onerror = () => {
    if (eventSource) { eventSource.close(); eventSource = null; }
    scanDone('Conexión cerrada / scan finalizado');
  };
}

function stopScan() {
  if (eventSource) { eventSource.close(); eventSource = null; }
  scanDone('Scan detenido por el usuario');
}

function scanDone(msg) {
  setProgress(document.getElementById('progress-bar'), 100);
  document.getElementById('progress-text').textContent = msg;
  document.getElementById('scan-btn').disabled = false;
  document.getElementById('stop-btn').style.display = 'none';
  if (allHosts.length) renderMap();
  else {
    document.getElementById('results-table').style.display = 'none';
    document.getElementById('empty-state').style.display = 'block';
    document.getElementById('empty-state').querySelector('p').textContent = 'No se encontraron hosts activos en el rango.';
  }
  clearTimeout(autoRefreshTimer);
  autoRefreshTimer = setTimeout(() => { if (!eventSource) startScan(); }, 30000);
}

function setProgress(el, pct) { el.style.setProperty('--progress', pct + '%'); }

// ─── Tabla ──────────────────────────────────────────────────────────────────
function sortBy(key) { sortKey = key; renderTable(); }

function ipNum(ip) { return ip.split('.').reduce((a, o) => (a << 8) + (+o), 0) >>> 0; }

function renderTable() {
  const sorted = [...allHosts].sort((a, b) =>
    sortKey === 'rtt' ? (a.rtt || 9999) - (b.rtt || 9999) : ipNum(a.ip) - ipNum(b.ip)
  );
  const tbody = document.getElementById('results-body');
  tbody.innerHTML = sorted.map((h, idx) => {
    const rttClass = h.rtt > 50 ? 'slow' : '';
    const tags = h.openPorts.map(p => {
      const cls = DANGER_PORTS.has(p.port) ? 'danger' : WARN_PORTS.has(p.port) ? 'warn' : '';
      return `<span class="port-tag ${cls}">${p.port}/${p.name}</span>`;
    }).join('') || '<span style="color:var(--dim);font-size:12px">—</span>';
    const osLabel = h.os && h.os.hint ? `${esc(h.os.hint)} <span style="color:var(--dim)">(${esc(h.os.confidence)})</span>` : '—';
    const cats = [...new Set(h.openPorts.map(p => p.category))].join('|');
    return `<tr data-ip="${esc(h.ip)}" data-host="${esc(h.hostname||'')}" data-vendor="${esc(h.vendor)}" data-device="${esc(h.deviceType)}" data-ports="${h.openPorts.map(p=>p.port).join(',')}" data-risk="${esc(h.risk.level)}" data-cats="${esc(cats)}" onclick="openDrawer('${esc(h.ip)}')">
      <td class="ip-cell">${esc(h.ip)}</td>
      <td>${esc(h.hostname || '—')}</td>
      <td class="mac-cell">${esc(h.mac || '—')}</td>
      <td class="vendor-cell">${esc(h.vendor)}</td>
      <td class="device-cell">${esc(h.deviceType)}</td>
      <td class="os-cell">${osLabel}${h.ttl ? ` <span style="color:var(--dim)">(ttl ${h.ttl})</span>` : ''}</td>
      <td class="rtt-cell ${rttClass}">${h.rtt != null ? h.rtt + ' ms' : '—'}</td>
      <td>${tags}</td>
      <td><span class="risk-badge ${h.risk.level}">${esc(h.risk.level)}</span></td>
    </tr>`;
  }).join('');
  applyFilters();
}

// ─── Filtros ──────────────────────────────────────────────────────────────────
function applyFilters() {
  const text = document.getElementById('search-filter').value.toLowerCase();
  const ports = [...document.querySelectorAll('#service-filters input:checked')].map(cb => cb.value);
  const risks = [...document.querySelectorAll('#risk-filters input:checked')].map(cb => cb.value);
  const cats  = [...document.querySelectorAll('#category-filters input:checked')].map(cb => cb.value);
  document.querySelectorAll('#results-body tr').forEach(tr => {
    const matchText = !text ||
      tr.dataset.ip.includes(text) ||
      tr.dataset.host.toLowerCase().includes(text) ||
      tr.dataset.vendor.toLowerCase().includes(text) ||
      tr.dataset.device.toLowerCase().includes(text);
    const trPorts = tr.dataset.ports.split(',');
    const matchPort = ports.length === 0 || ports.some(p => trPorts.includes(p));
    const matchRisk = risks.length === 0 || risks.includes(tr.dataset.risk);
    const trCats = tr.dataset.cats.split('|');
    const matchCat = cats.length === 0 || cats.some(c => trCats.includes(c));
    tr.style.display = matchText && matchPort && matchRisk && matchCat ? '' : 'none';
  });
}

// ─── Métricas ─────────────────────────────────────────────────────────────────
function updateMetrics() {
  const services = new Set();
  const vendors = new Set();
  let ports = 0;
  for (const h of allHosts) {
    ports += h.openPorts.length;
    h.openPorts.forEach(p => services.add(p.name));
    if (h.vendor && h.vendor !== 'Desconocido') vendors.add(h.vendor);
  }
  document.getElementById('m-hosts').textContent    = allHosts.length;
  document.getElementById('m-ports').textContent    = ports;
  document.getElementById('m-services').textContent = services.size;
  document.getElementById('m-vendors').textContent  = vendors.size;
}

// ─── Drawer de detalle ────────────────────────────────────────────────────────
function openDrawer(ip) {
  const h = allHosts.find(x => x.ip === ip);
  if (!h) return;
  const ports = h.openPorts.length ? h.openPorts.map(p => {
    const tlsLine = p.tls ? `<div class="pbanner">🔒 ${esc(p.tls.subjectCN || '?')} — emitido por ${esc(p.tls.issuerCN || '?')}, vence ${esc(p.tls.validTo || '?')}
      ${p.tls.selfSigned ? ' <span style="color:var(--red)">(autofirmado)</span>' : ''}${p.tls.expired ? ' <span style="color:var(--red)">(vencido)</span>' : ''}</div>` : '';
    return `
    <div class="drawer-port">
      <div class="pname">${p.port} · ${esc(p.name)} <span style="color:var(--dim);font-weight:normal">— ${esc(p.category)}</span></div>
      ${p.title ? `<div class="pbanner">🏷️ ${esc(p.title)}</div>` : ''}
      ${p.banner ? `<div class="pbanner">📄 ${esc(p.banner)}</div>` : '<div class="pbanner">sin banner</div>'}
      ${tlsLine}
    </div>`;
  }).join('') : '<p style="color:var(--dim)">Sin puertos comunes abiertos.</p>';

  const osLabel = h.os && h.os.hint ? `${esc(h.os.hint)} (confianza: ${esc(h.os.confidence)})` : '—';
  const notes = h.exposureNotes.map(n => `<li>${esc(n)}</li>`).join('');
  document.getElementById('drawer-content').innerHTML = `
    <h2>${esc(h.ip)}</h2>
    <div class="drawer-field"><span class="k">Hostname</span><span>${esc(h.hostname || '—')}</span></div>
    <div class="drawer-field"><span class="k">Resuelto vía</span><span>${esc(h.resolvedVia || '—')}</span></div>
    <div class="drawer-field"><span class="k">MAC</span><span>${esc(h.mac || '—')}</span></div>
    <div class="drawer-field"><span class="k">Fabricante</span><span>${esc(h.vendor)}</span></div>
    <div class="drawer-field"><span class="k">Tipo de dispositivo</span><span>${esc(h.deviceType)}</span></div>
    <div class="drawer-field"><span class="k">SO estimado (heurístico)</span><span>${osLabel} ${h.ttl ? `(TTL ${h.ttl})` : ''}</span></div>
    <div class="drawer-field"><span class="k">RTT</span><span>${h.rtt != null ? h.rtt + ' ms' : '—'}</span></div>
    <div class="drawer-field"><span class="k">Riesgo</span><span><span class="risk-badge ${h.risk.level}">${esc(h.risk.level)} (${h.risk.score})</span></span></div>
    <h3 style="margin:18px 0 4px;color:var(--cyan);font-size:14px">Observaciones de exposición</h3>
    <ul class="exposure-list">${notes}</ul>
    <h3 style="margin:18px 0 4px;color:var(--cyan);font-size:14px">Puertos abiertos (${h.openPorts.length})</h3>
    ${ports}`;
  document.getElementById('host-drawer').classList.add('open');
  document.getElementById('drawer-backdrop').classList.add('open');
}
function closeDrawer() {
  document.getElementById('host-drawer').classList.remove('open');
  document.getElementById('drawer-backdrop').classList.remove('open');
}

// ─── Mapa de red (SVG) ────────────────────────────────────────────────────────
function switchPanel(which, btn) {
  document.querySelectorAll('.vtab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('panel-table').style.display = which === 'table' ? 'block' : 'none';
  document.getElementById('panel-map').style.display = which === 'map' ? 'block' : 'none';
  document.getElementById('panel-report').style.display = which === 'report' ? 'block' : 'none';
  if (which === 'map') renderMap();
  if (which === 'report') renderReport();
}

// ─── Reporte para clase ───────────────────────────────────────────────────────
async function renderReport() {
  const el = document.getElementById('report-summary');
  const r = await fetch('/api/report').then(res => res.json());
  if (!r.hostCount) { el.innerHTML = '<p style="color:var(--dim)">Aún no hay datos — ejecuta un escaneo primero.</p>'; return; }

  const dist = r.riskDistribution;
  const distTotal = Math.max(dist.ninguno + dist.bajo + dist.medio + dist.alto, 1);
  const bar = ['alto', 'medio', 'bajo', 'ninguno'].map(level =>
    `<div class="risk-bar-seg" style="width:${(dist[level] / distTotal * 100)}%;background:${RISK_COLOR[level]}" title="${level}: ${dist[level]}"></div>`
  ).join('');

  const catTags = Object.entries(r.servicesByCategory).sort((a, b) => b[1] - a[1])
    .map(([cat, n]) => `<span class="port-tag">${esc(cat)}: ${n}</span>`).join('') || '<span style="color:var(--dim)">—</span>';
  const noteTags = r.topExposureNotes
    .map(([note, n]) => `<span class="port-tag warn">${esc(note)} (${n})</span>`).join('') || '<span style="color:var(--dim)">—</span>';

  el.innerHTML = `
    <div class="metrics" style="margin-bottom:16px">
      <div class="metric"><span class="metric-num">${r.hostCount}</span><span class="metric-label">Hosts en el último escaneo</span></div>
      <div class="metric"><span class="metric-num">${dist.alto}</span><span class="metric-label">Hosts en riesgo alto</span></div>
      <div class="metric"><span class="metric-num">${dist.medio}</span><span class="metric-label">Hosts en riesgo medio</span></div>
    </div>
    <h3 style="color:var(--cyan);font-size:14px;margin-bottom:8px">Distribución de riesgo</h3>
    <div class="risk-bar">${bar}</div>
    <h3 style="color:var(--cyan);font-size:14px;margin:16px 0 8px">Servicios por categoría</h3>
    <div>${catTags}</div>
    <h3 style="color:var(--cyan);font-size:14px;margin:16px 0 8px">Observaciones más frecuentes</h3>
    <div>${noteTags}</div>
  `;
}

function renderMap() {
  const svg = document.getElementById('net-map');
  const w = svg.clientWidth || 800, h = 460;
  const cx = w / 2, cy = h / 2;
  const gwLabel = (localInfo && localInfo.gateway) || 'Gateway';
  let s = `<line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy}" />`;
  // radios de los nodos alrededor del centro
  const R = Math.min(w, h) / 2 - 70;
  allHosts.forEach((host, i) => {
    const ang = (i / Math.max(allHosts.length, 1)) * Math.PI * 2 - Math.PI / 2;
    const x = cx + R * Math.cos(ang), y = cy + R * Math.sin(ang);
    const color = RISK_COLOR[host.risk.level] || 'var(--dim)';
    s += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="var(--bg4)" stroke-width="1"/>`;
    s += `<g class="map-node" onclick="openDrawer('${esc(host.ip)}')">
      <circle cx="${x}" cy="${y}" r="20" fill="${color}" opacity="0.85"/>
      <text class="map-ip" x="${x}" y="${y + 34}">${esc(host.ip)}</text>
    </g>`;
  });
  // gateway central
  s += `<circle cx="${cx}" cy="${cy}" r="30" fill="var(--yellow)"/>
        <text class="map-label" x="${cx}" y="${cy - 38}" style="fill:var(--yellow);font-size:12px">🌐 ${esc(gwLabel)}</text>`;
  svg.innerHTML = s;
}

// ─── Export ───────────────────────────────────────────────────────────────────
function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
function exportJSON() {
  if (!allHosts.length) return;
  download(`scan-${Date.now()}.json`, JSON.stringify(allHosts, null, 2), 'application/json');
}
function exportCSV() {
  if (!allHosts.length) return;
  const rows = [['IP','Hostname','Resuelto_via','MAC','Vendor','Dispositivo','SO','SO_confianza','TTL','RTT_ms','Puertos_abiertos','TLS','Riesgo_nivel','Riesgo_score','Observaciones']];
  for (const h of allHosts) {
    const certHit = h.openPorts.find(p => p.tls);
    const tlsSummary = certHit ? (certHit.tls.expired ? 'vencido' : certHit.tls.selfSigned ? 'autofirmado' : 'ok') : '';
    rows.push([h.ip, h.hostname||'', h.resolvedVia||'', h.mac||'', h.vendor, h.deviceType, (h.os&&h.os.hint)||'', (h.os&&h.os.confidence)||'', h.ttl||'', h.rtt||'',
      h.openPorts.map(p => `${p.port}/${p.name}`).join(' '), tlsSummary, h.risk.level, h.risk.score, h.exposureNotes.join('; ')]);
  }
  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n');
  download(`scan-${Date.now()}.csv`, csv, 'text/csv');
}

// ─── Utilidades ───────────────────────────────────────────────────────────────
function toggleEdu(card) { card.classList.toggle('open'); }
function setRange(r) { document.getElementById('range-input').value = r; }
function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

init();
