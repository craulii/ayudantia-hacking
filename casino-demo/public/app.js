// NEON SPIN CASINO — Frontend

let MODE = { vulnerable: true };
let SESSION = { loggedIn: false };
let chatTimer = null;

// ─── Init ────────────────────────────────────────────────────────────────────
async function init() {
  MODE = await fetch('/api/mode').then(r => r.json());
  const banner = document.getElementById('mode-banner');
  if (MODE.vulnerable) { banner.textContent = '⚠️ MODO VULNERABLE — vulnerabilidades activas para demostración'; banner.className = 'vulnerable'; }
  else { banner.textContent = '✅ MODO SEGURO — mitigaciones activas'; banner.className = 'safe'; }

  await refreshSession();
  showView('home');
  loadJackpot();
  loadWinners();
  setInterval(loadJackpot, 4000);
  setInterval(loadWinners, 8000);
}

async function refreshSession() {
  SESSION = await fetch('/api/session').then(r => r.json());
  document.getElementById('nav-public').style.display  = SESSION.loggedIn ? 'none' : 'flex';
  document.getElementById('nav-private').style.display = SESSION.loggedIn ? 'flex' : 'none';
  if (SESSION.loggedIn) document.getElementById('nav-balance').textContent = `💰 $${SESSION.balance.toLocaleString()}`;
}

// ─── Navegación ──────────────────────────────────────────────────────────────
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.style.display = 'none');
  const el = document.getElementById(`view-${name}`);
  if (el) el.style.display = 'block';

  // Gate: vistas privadas requieren login
  const priv = ['games','wallet','social','profile','vuln-demo'];
  if (priv.includes(name) && !SESSION.loggedIn) { openAuth(); return; }

  if (name === 'wallet')   { loadWallet(); }
  if (name === 'social')   { loadChat(); loadComments(); startChatPolling(); }
  else stopChatPolling();
  if (name === 'ranking')  loadRanking();
  if (name === 'profile')  loadProfile();
  if (name === 'vuln-demo') document.getElementById('demo-output').style.display = 'none';
}

function openAuth()  { document.getElementById('auth-overlay').style.display = 'flex'; }
function closeAuth() { document.getElementById('auth-overlay').style.display = 'none'; }
function switchTab(formId, btn) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('login-form').style.display = formId === 'login-form' ? 'block' : 'none';
  document.getElementById('register-form').style.display = formId === 'register-form' ? 'block' : 'none';
}

// ─── Auth ────────────────────────────────────────────────────────────────────
async function login(e) {
  e.preventDefault();
  const username = document.getElementById('login-user').value.trim();
  const password = document.getElementById('login-pass').value;
  const res = await fetch('/api/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({username,password}) });
  const data = await res.json();
  if (res.ok) { closeAuth(); await refreshSession(); showView('games'); toast(`¡Bienvenido, ${data.username}! 🎰`); }
  else { document.getElementById('login-error').textContent = data.error || 'Error'; }
}

async function register(e) {
  e.preventDefault();
  const username = document.getElementById('reg-user').value.trim();
  const password = document.getElementById('reg-pass').value;
  const res = await fetch('/api/register', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({username,password}) });
  const data = await res.json();
  if (res.ok) { closeAuth(); await refreshSession(); showView('games'); toast('¡Cuenta creada! +$1,000 fichas 🎁'); }
  else { document.getElementById('reg-error').textContent = data.error; }
}

async function logout() { await fetch('/api/logout', {method:'POST'}); await refreshSession(); showView('home'); }

// ─── Home: jackpot + ganadores ────────────────────────────────────────────────
async function loadJackpot() {
  const { jackpot } = await fetch('/api/jackpot').then(r => r.json());
  document.getElementById('jackpot').textContent = '$' + jackpot.toLocaleString();
}
async function loadWinners() {
  const winners = await fetch('/api/winners').then(r => r.json());
  const feed = document.getElementById('winners-feed');
  if (!feed) return;
  feed.innerHTML = winners.slice(0, 8).map(w => `
    <div class="winner-row"><span>${esc(w.username)} · ${esc(w.game)}</span><span class="amt">+$${w.payout.toLocaleString()}</span></div>
  `).join('');
}

// ─── Juegos ────────────────────────────────────────────────────────────────────
async function playSlots() {
  const amount = +document.getElementById('slots-bet').value;
  const reels = document.getElementById('reels');
  const btn = document.getElementById('slots-btn');
  btn.disabled = true; reels.classList.add('spinning');
  const res = await fetch('/api/games/slots/play', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({amount}) });
  const data = await res.json();
  setTimeout(() => {
    reels.classList.remove('spinning'); btn.disabled = false;
    if (!res.ok) { showResult('slots-result', data.error, false); return; }
    reels.innerHTML = data.reels.map(s => `<span>${s}</span>`).join('');
    finishGame('slots-result', data);
  }, 700);
}

function toggleRouletteInput() {
  const t = document.getElementById('roulette-type').value;
  document.getElementById('roulette-color').style.display  = t === 'color'  ? 'block' : 'none';
  document.getElementById('roulette-number').style.display = t === 'number' ? 'block' : 'none';
}

async function playRoulette() {
  const amount = +document.getElementById('roulette-bet').value;
  const betType = document.getElementById('roulette-type').value;
  const betValue = betType === 'color' ? document.getElementById('roulette-color').value : document.getElementById('roulette-number').value;
  const wheel = document.getElementById('wheel');
  const btn = document.getElementById('roulette-btn');
  btn.disabled = true;
  wheel.style.transform = `rotate(${720 + Math.random()*360}deg)`;
  const res = await fetch('/api/games/roulette/play', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({amount, betType, betValue}) });
  const data = await res.json();
  setTimeout(() => {
    btn.disabled = false;
    if (!res.ok) { showResult('roulette-result', data.error, false); return; }
    wheel.textContent = data.number;
    wheel.className = 'wheel ' + data.color;
    finishGame('roulette-result', data, `Salió ${data.number} (${data.color}). `);
  }, 1200);
}

function renderCards(el, cards) {
  document.getElementById(el).innerHTML = cards.map(c =>
    `<span class="playing-card ${(c.suit==='♥'||c.suit==='♦')?'red':''}">${c.rank}${c.suit}</span>`).join('');
}

async function bjDeal() {
  const amount = +document.getElementById('bj-bet').value;
  const res = await fetch('/api/games/blackjack/deal', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({amount}) });
  const data = await res.json();
  if (!res.ok) { showResult('bj-result', data.error, false); return; }
  renderCards('bj-player', data.player);
  renderCards('bj-dealer', [data.dealerUp, {rank:'?',suit:''}]);
  document.getElementById('bj-deal-controls').style.display = 'none';
  document.getElementById('bj-play-controls').style.display = 'flex';
  document.getElementById('bj-result').textContent = `Tu mano: ${data.playerValue}`;
  document.getElementById('bj-result').className = 'game-result';
}

async function bjHit() {
  const data = await fetch('/api/games/blackjack/hit', {method:'POST'}).then(r => r.json());
  renderCards('bj-player', data.player);
  if (data.bust) { showResult('bj-result', `¡Te pasaste con ${data.playerValue}! Perdiste.`, false); bjEnd(); await refreshSession(); }
  else document.getElementById('bj-result').textContent = `Tu mano: ${data.playerValue}`;
}

async function bjStand() {
  const data = await fetch('/api/games/blackjack/stand', {method:'POST'}).then(r => r.json());
  renderCards('bj-dealer', data.dealer);
  const msg = data.result === 'win' ? `¡Ganaste! Tú ${data.playerValue} vs Dealer ${data.dealerValue} (+$${data.payout})`
            : data.result === 'push' ? `Empate (${data.playerValue}). Recuperas tu apuesta.`
            : `Perdiste. Tú ${data.playerValue} vs Dealer ${data.dealerValue}`;
  showResult('bj-result', msg, data.result === 'win');
  bjEnd(); await refreshSession();
}

function bjEnd() {
  document.getElementById('bj-deal-controls').style.display = 'flex';
  document.getElementById('bj-play-controls').style.display = 'none';
}

async function finishGame(elId, data, prefix = '') {
  if (data.win) { showResult(elId, `${prefix}¡Ganaste $${data.payout}! 🎉`, true); toast(`¡Ganaste $${data.payout}! 🎉`, 'win'); }
  else { showResult(elId, `${prefix}No hubo suerte esta vez. 😞`, false); }
  await refreshSession();
}
function showResult(elId, msg, win) {
  const el = document.getElementById(elId);
  el.textContent = msg; el.className = 'game-result ' + (win ? 'win' : 'loss');
}

// ─── Wallet ────────────────────────────────────────────────────────────────────
async function loadWallet() {
  document.getElementById('wallet-balance').textContent = '$' + (SESSION.balance||0).toLocaleString();
  document.getElementById('wallet-vip').textContent = SESSION.vip || '';
  const bets = await fetch('/api/bets').then(r => r.json());
  document.getElementById('bets-list').innerHTML = bets.length ? `<table>
    <thead><tr><th>Juego</th><th>Apuesta</th><th>Pago</th><th>Resultado</th></tr></thead><tbody>
    ${bets.map(b => `<tr><td>${esc(b.game)}</td><td>$${b.amount}</td><td>$${b.payout}</td><td><span class="badge ${b.result}">${b.result}</span></td></tr>`).join('')}
    </tbody></table>` : '<p style="color:var(--dim);font-size:13px">Sin apuestas aún</p>';
  const tx = await fetch('/api/transactions').then(r => r.json());
  document.getElementById('tx-list').innerHTML = tx.length ? `<table>
    <thead><tr><th>Tipo</th><th>Monto</th><th>Fecha</th></tr></thead><tbody>
    ${tx.map(t => `<tr><td>${t.type==='deposit'?'⬇️ Depósito':'⬆️ Retiro'}</td><td>$${t.amount}</td><td style="color:var(--dim);font-size:12px">${t.created_at}</td></tr>`).join('')}
    </tbody></table>` : '<p style="color:var(--dim);font-size:13px">Sin movimientos</p>';
}

async function wallet(op) {
  const amount = +document.getElementById(op === 'deposit' ? 'deposit-amount' : 'withdraw-amount').value;
  const res = await fetch(`/api/wallet/${op}`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({amount}) });
  const data = await res.json();
  if (res.ok) { toast(`${op==='deposit'?'Depósito':'Retiro'} de $${amount} ok`); await refreshSession(); loadWallet(); }
  else toast(data.error, 'loss');
}

// ─── Social: chat + foro ──────────────────────────────────────────────────────
function startChatPolling() { stopChatPolling(); chatTimer = setInterval(loadChat, 4000); }
function stopChatPolling()  { if (chatTimer) { clearInterval(chatTimer); chatTimer = null; } }

async function loadChat() {
  document.getElementById('xss-chat-note').style.display = MODE.vulnerable ? 'block' : 'none';
  const msgs = await fetch('/api/chat').then(r => r.json());
  const box = document.getElementById('chat-box');
  if (!box) return;
  box.innerHTML = msgs.map(m => {
    const who = `<span class="who">${esc(m.username)}:</span> `;
    // VULNERABLE: renderiza el mensaje como HTML · SEGURO: como texto
    const body = MODE.vulnerable ? m.message : escNode(m.message);
    return `<div class="chat-msg">${who}${body}</div>`;
  }).join('');
  box.scrollTop = box.scrollHeight;
}

async function sendChat(e) {
  e.preventDefault();
  const input = document.getElementById('chat-input');
  const message = input.value.trim();
  if (!message) return;
  const res = await fetch('/api/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({message}) });
  if (res.ok) { input.value = ''; loadChat(); } else toast('Inicia sesión para chatear', 'loss');
}

async function loadComments() {
  const comments = await fetch('/api/comments').then(r => r.json());
  document.getElementById('comments-list').innerHTML = comments.map(c => {
    const body = MODE.vulnerable ? c.content : escNode(c.content);
    return `<div class="comment-item"><div class="comment-meta">${esc(c.username)} · ${c.created_at}</div><div class="comment-content">${body}</div></div>`;
  }).join('');
}

async function postComment(e) {
  e.preventDefault();
  const content = document.getElementById('comment-input').value.trim();
  if (!content) return;
  const res = await fetch('/api/comments', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({content}) });
  if (res.ok) { document.getElementById('comment-input').value=''; loadComments(); } else toast('Inicia sesión para comentar', 'loss');
}

// ─── Ranking + búsqueda ────────────────────────────────────────────────────────
async function loadRanking() {
  const users = await fetch('/api/ranking').then(r => r.json());
  document.querySelector('#ranking-table tbody').innerHTML = users.map((u,i) => `
    <tr><td>${i===0?'🥇':i===1?'🥈':i===2?'🥉':i+1}</td><td>${esc(u.username)}</td><td>${esc(u.vip)}</td><td style="color:var(--gold);font-weight:700">$${u.balance.toLocaleString()}</td></tr>`).join('');
}

async function searchUsers() {
  const q = document.getElementById('search-input').value;
  document.getElementById('sqli-demo-note').style.display = MODE.vulnerable ? 'block' : 'none';
  const data = await fetch(`/api/search?q=${encodeURIComponent(q)}`).then(r => r.json());
  const echo = document.getElementById('search-query-echo');
  echo.style.display = 'block';
  // VULNERABLE: query como HTML → XSS reflejado · SEGURO: texto
  if (MODE.vulnerable) echo.innerHTML = `🔍 Resultados para: ${data.query}`;
  else echo.textContent = `🔍 Resultados para: ${data.query}`;

  const el = document.getElementById('search-results');
  if (data.error) { el.innerHTML = `<div class="vuln-note">⚠️ ${esc(data.error)}</div>`; return; }
  if (!data.results || !data.results.length) { el.innerHTML = '<p style="color:var(--dim);font-size:13px">Sin resultados</p>'; return; }
  el.innerHTML = `<table><thead><tr><th>ID</th><th>Usuario / Dato</th><th>Rol</th><th>Saldo</th></tr></thead><tbody>
    ${data.results.map(u => `<tr><td>${esc(String(u.id??''))}</td><td>${esc(String(u.username??''))}</td><td>${esc(String(u.role??''))}</td><td>${esc(String(u.balance??''))}</td></tr>`).join('')}
    </tbody></table>`;
}

// ─── Perfil ────────────────────────────────────────────────────────────────────
async function loadProfile() {
  document.getElementById('xss-bio-note').style.display = MODE.vulnerable ? 'block' : 'none';
  const u = await fetch(`/api/profile/${SESSION.userId}`).then(r => r.json());
  document.getElementById('profile-data').innerHTML = `
    <div class="stat"><span>Usuario</span><span class="value">${esc(u.username)}</span></div>
    <div class="stat"><span>Nivel VIP</span><span class="value">${esc(u.vip)}</span></div>
    <div class="stat"><span>Rol</span><span class="value">${esc(u.role)}</span></div>
    <div class="stat"><span>Saldo</span><span class="value">💰 $${u.balance.toLocaleString()}</span></div>`;
  document.getElementById('bio-input').value = u.bio || '';
  document.getElementById('public-profile-link').textContent = `/u/${SESSION.username}`;
  document.getElementById('public-profile-view').innerHTML = '';
}

async function saveBio(e) {
  e.preventDefault();
  const bio = document.getElementById('bio-input').value;
  const res = await fetch('/api/profile/bio', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({bio}) });
  if (res.ok) toast('Bio guardada'); else toast('Error al guardar', 'loss');
}

async function viewPublicProfile() {
  const u = await fetch(`/api/user/${encodeURIComponent(SESSION.username)}`).then(r => r.json());
  // VULNERABLE: bio como HTML → XSS almacenado · SEGURO: texto
  const bio = MODE.vulnerable ? (u.bio||'<i>Sin biografía</i>') : escNode(u.bio||'Sin biografía');
  document.getElementById('public-profile-view').innerHTML = `
    <div class="public-profile-box">
      <h3>${esc(u.username)} ${esc(u.vip)}</h3>
      <p style="color:var(--dim);font-size:13px;margin:6px 0">${u.totalBets} apuestas · $${u.totalWon.toLocaleString()} ganados</p>
      <div style="margin-top:8px">${bio}</div>
    </div>`;
}

// ─── Demos ─────────────────────────────────────────────────────────────────────
function demoOut(text) { const el = document.getElementById('demo-output'); el.style.display='block'; el.textContent = text; }

async function demoSQLiLogin() {
  const res = await fetch('/api/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({username:"' OR '1'='1' --", password:'x'}) });
  const data = await res.json();
  if (res.ok) { await refreshSession(); demoOut(`✅ SQLi LOGIN EXITOSO\nEntramos como: ${data.username} (${data.role})\n\nConsulta: SELECT * FROM users WHERE username = '' OR '1'='1' --' AND password = 'x'\n'1'='1' siempre verdadero, -- comenta el resto.`); }
  else demoOut(`❌ Modo SEGURO: ${data.error}\nLa consulta parametrizada trata el input como literal.`);
}
async function demoSQLiSearch() {
  const payload = "' UNION SELECT id, password, role, balance, '' FROM users--";
  const data = await fetch(`/api/search?q=${encodeURIComponent(payload)}`).then(r => r.json());
  demoOut(`🎯 SQLi UNION — extracción de contraseñas\nPayload: ${payload}\n\n${JSON.stringify(data, null, 2)}`);
}
async function demoXSSChat() {
  if (!SESSION.loggedIn) return demoOut('⚠️ Inicia sesión primero (usa Demo 1).');
  const payload = "<img src=x onerror=\"alert('XSS en el chat — afecta a todos')\">";
  await fetch('/api/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({message: payload}) });
  demoOut(`✅ Payload XSS enviado al chat:\n${payload}\n\nVe a 💬 Social → el script se ejecuta para todos los que vean el chat (modo vulnerable).`);
}
async function demoXSSBio() {
  if (!SESSION.loggedIn) return demoOut('⚠️ Inicia sesión primero (usa Demo 1).');
  const payload = "<img src=x onerror=\"alert('XSS en bio')\">";
  await fetch('/api/profile/bio', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({bio: payload}) });
  demoOut(`✅ Bio con XSS guardada:\n${payload}\n\nVe a 👤 Perfil → "ver perfil público" para disparar el payload (modo vulnerable).`);
}
async function demoAccess() {
  const res = await fetch('/api/profile/1');
  const data = await res.json();
  demoOut(res.ok ? `⚠️ CONTROL DE ACCESO ROTO\nPerfil ID=1 sin ser ese usuario:\n${JSON.stringify(data,null,2)}` : `✅ Modo SEGURO HTTP ${res.status}: ${data.error}`);
}
async function demoAdmin() {
  const res = await fetch('/api/admin/users');
  const data = await res.json();
  demoOut(res.ok ? `⚠️ PANEL ADMIN SIN AUTH\n${JSON.stringify(data,null,2)}` : `✅ Modo SEGURO HTTP ${res.status}: ${data.error}`);
}
async function demoPasswords() {
  const res = await fetch('/api/debug/users');
  const data = await res.json();
  demoOut(res.ok ? `⚠️ CONTRASEÑAS EN TEXTO PLANO\n${JSON.stringify(data,null,2)}` : `✅ Modo SEGURO HTTP 403: ${data.error}`);
}

// ─── Utilidades ────────────────────────────────────────────────────────────────
function toast(msg, kind='') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = msg;
  document.getElementById('toast-container').appendChild(t);
  setTimeout(() => t.remove(), 3500);
}
function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function escNode(s) { const d = document.createElement('div'); d.textContent = String(s); return d.innerHTML; }

init();
