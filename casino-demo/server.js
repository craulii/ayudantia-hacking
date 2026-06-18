// NEON SPIN CASINO — Laboratorio Educativo de Ciberseguridad
// VULNERABLE=true  → modo inseguro para demostrar ataques
// VULNERABLE=false → modo corregido para demostrar mitigaciones

const express = require('express');
const session = require('express-session');
const { DatabaseSync } = require('node:sqlite'); // SQLite integrado en Node 22+ (sin compilar nativo)
const bcrypt = require('bcryptjs');
const path = require('path');

const VULN = process.env.VULNERABLE !== 'false';
const PORT = process.env.PORT || 3000;

const app = express();

// ─── Base de datos (en memoria: se reinicia limpia en cada arranque) ─────────
const db = new DatabaseSync(':memory:');

function buildSchema() {
  db.exec(`
    CREATE TABLE users (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      username   TEXT    UNIQUE NOT NULL,
      password   TEXT    NOT NULL,
      role       TEXT    DEFAULT 'user',
      balance    INTEGER DEFAULT 1000,
      bio        TEXT    DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE bets (
      id         INTEGER  PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER  NOT NULL,
      amount     INTEGER  NOT NULL,
      game       TEXT     DEFAULT 'slots',
      result     TEXT     NOT NULL,
      payout     INTEGER  DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE comments (
      id         INTEGER  PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER  NOT NULL,
      content    TEXT     NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE chat (
      id         INTEGER  PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER  NOT NULL,
      message    TEXT     NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE transactions (
      id         INTEGER  PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER  NOT NULL,
      type       TEXT     NOT NULL,
      amount     INTEGER  NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

// Datos de ejemplo (dataset de prueba)
function seed() {
  const seedUsers = [
    ['admin',   'admin123',    'admin', 99999, 'Administrador del sistema. No tocar.'],
    ['alice',   'password123', 'user',   5000, '¡Hola! Me encanta el blackjack 🃏'],
    ['bob',     'qwerty',      'user',   2500, 'Apostador casual de fin de semana'],
    ['charlie', 'letmein',     'user',    750, 'Nuevo por aquí, dando mis primeros giros'],
    ['diana',   'hunter2',     'user',   3200, 'VIP desde 2021 💎'],
    ['erika',   'sunshine',    'user',   8400, 'La suerte está de mi lado 🍀'],
    ['frank',   'dragon',      'user',   1200, ''],
  ];
  const insertUser = db.prepare(
    'INSERT INTO users (username, password, role, balance, bio) VALUES (?, ?, ?, ?, ?)'
  );
  for (const [username, pw, role, balance, bio] of seedUsers) {
    // VULNERABLE: guarda la contraseña tal cual · SEGURO: guarda el hash bcrypt
    insertUser.run(username, VULN ? pw : bcrypt.hashSync(pw, 10), role, balance, bio);
  }

  const insertBet = db.prepare('INSERT INTO bets (user_id, amount, game, result, payout) VALUES (?, ?, ?, ?, ?)');
  const sampleBets = [
    [2, 100, 'blackjack', 'win',  200], [2, 200, 'slots', 'loss', 0],
    [3,  50, 'roulette',  'win',  350], [4, 300, 'blackjack', 'loss', 0],
    [6, 500, 'slots',     'win', 2500], [5, 150, 'roulette',  'win', 300],
    [6, 400, 'blackjack', 'win',  800], [2,  80, 'slots',     'win', 400],
  ];
  for (const b of sampleBets) insertBet.run(...b);

  db.prepare('INSERT INTO comments (user_id, content) VALUES (?, ?)').run(2, '¡Acabo de ganar en blackjack! 🎉');
  db.prepare('INSERT INTO comments (user_id, content) VALUES (?, ?)').run(3, 'Los slots están increíbles hoy 🎰');
  db.prepare('INSERT INTO comments (user_id, content) VALUES (?, ?)').run(6, '¿Alguien más jugando la ruleta?');

  db.prepare('INSERT INTO chat (user_id, message) VALUES (?, ?)').run(5, 'Buenas a todos 👋');
  db.prepare('INSERT INTO chat (user_id, message) VALUES (?, ?)').run(2, 'Suerte gente!');
  db.prepare('INSERT INTO chat (user_id, message) VALUES (?, ?)').run(6, 'Voy por el jackpot 💰');
}

buildSchema();
seed();

// Jackpot compartido — sube solo y con cada apuesta (ponytail: variable en memoria, no necesita tabla)
let jackpot = 1_482_390;
setInterval(() => { jackpot += Math.floor(Math.random() * 40) + 10; }, 3000).unref();

// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: 'casino-demo-educativo',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 3600000 }
}));

// Middleware de autenticación — solo activo en modo SEGURO
function requireAuth(req, res, next) {
  if (VULN) return next(); // ponytail: sin auth check en modo vulnerable — intencional para demo
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  next();
}

// Solo admins (modo seguro). En vulnerable deja pasar a cualquiera → control de acceso roto.
function requireAdmin(req, res, next) {
  if (VULN) return next(); // ponytail: panel admin sin protección en modo vulnerable — intencional
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  if (req.session.role !== 'admin') return res.status(403).json({ error: 'Requiere rol admin' });
  next();
}

// Elimina etiquetas HTML (sanitización básica para XSS)
function stripTags(str) {
  return String(str).replace(/<[^>]*>/g, '');
}

function vipLevel(balance) {
  if (balance >= 50000) return 'Diamante 💎';
  if (balance >= 10000) return 'Oro 🥇';
  if (balance >= 3000)  return 'Plata 🥈';
  return 'Bronce 🥉';
}

// ─── API: meta ────────────────────────────────────────────────────────────────
app.get('/api/mode',    (_req, res) => res.json({ vulnerable: VULN }));
app.get('/api/jackpot', (_req, res) => res.json({ jackpot }));

app.get('/api/session', (req, res) => {
  if (req.session.userId) {
    const u = db.prepare('SELECT id, username, role, balance FROM users WHERE id = ?').get(req.session.userId);
    if (u) return res.json({ loggedIn: true, userId: u.id, username: u.username, role: u.role, balance: u.balance, vip: vipLevel(u.balance) });
  }
  res.json({ loggedIn: false });
});

// ── Registro ──────────────────────────────────────────────────────────────────
app.post('/api/register', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Faltan campos' });

  if (db.prepare('SELECT id FROM users WHERE username = ?').get(username)) {
    return res.status(409).json({ error: 'Usuario ya existe' });
  }

  const stored = VULN ? password : bcrypt.hashSync(password, 10);
  const { lastInsertRowid } = db.prepare(
    'INSERT INTO users (username, password, role, balance, bio) VALUES (?, ?, ?, ?, ?)'
  ).run(username, stored, 'user', 1000, '');

  req.session.userId = lastInsertRowid;
  req.session.username = username;
  req.session.role = 'user';
  res.json({ ok: true, username });
});

// ── Login — SQL Injection ─────────────────────────────────────────────────────
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  let user;

  if (VULN) {
    // VULNERABLE: interpolación de string → permite SQL Injection
    // Payload: username = ' OR '1'='1' --
    try {
      user = db.prepare(
        `SELECT * FROM users WHERE username = '${username}' AND password = '${password}'`
      ).get();
    } catch (e) {
      return res.status(500).json({ error: `SQL Error: ${e.message}` });
    }
    if (!user) return res.status(401).json({ error: 'Credenciales inválidas' });
  } else {
    // SEGURO: consulta parametrizada + bcrypt
    user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }
  }

  req.session.userId = user.id;
  req.session.username = user.username;
  req.session.role = user.role;
  res.json({ ok: true, username: user.username, role: user.role });
});

app.post('/api/logout', (req, res) => { req.session.destroy(() => {}); res.json({ ok: true }); });

// ── Perfil propio — Control de acceso roto ───────────────────────────────────
app.get('/api/profile/:id', (req, res) => {
  if (!VULN) {
    if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
    if (req.session.userId !== parseInt(req.params.id) && req.session.role !== 'admin') {
      return res.status(403).json({ error: 'Acceso denegado' });
    }
  }
  // VULNERABLE: cualquiera accede a cualquier perfil
  const user = db.prepare('SELECT id, username, role, balance, bio FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
  res.json({ ...user, vip: vipLevel(user.balance) });
});

// ── Perfil público por username — XSS almacenado vía bio ─────────────────────
app.get('/api/user/:username', (req, res) => {
  const user = db.prepare('SELECT id, username, role, balance, bio, created_at FROM users WHERE username = ?').get(req.params.username);
  if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
  const bets = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(payout),0) won FROM bets WHERE user_id = ?').get(user.id);
  res.json({ ...user, vip: vipLevel(user.balance), totalBets: bets.n, totalWon: bets.won });
});

// ── Editar bio — entrada de XSS almacenado ────────────────────────────────────
app.post('/api/profile/bio', requireAuth, (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  let { bio } = req.body;
  if (bio == null) return res.status(400).json({ error: 'Falta bio' });
  // SEGURO: sanitiza · VULNERABLE: guarda HTML crudo
  if (!VULN) bio = stripTags(bio);
  db.prepare('UPDATE users SET bio = ? WHERE id = ?').run(String(bio).slice(0, 500), req.session.userId);
  res.json({ ok: true });
});

// ── Búsqueda de jugadores — SQL Injection + XSS reflejado ────────────────────
app.get('/api/search', (req, res) => {
  const q = req.query.q || '';
  let users;

  if (VULN) {
    // VULNERABLE: interpolación → SQLi + XSS reflejado
    // Payload UNION: ' UNION SELECT id, password, role, balance, '' FROM users--
    try {
      users = db.prepare(
        `SELECT id, username, role, balance, bio FROM users WHERE username LIKE '%${q}%'`
      ).all();
    } catch (e) {
      return res.status(500).json({ error: `SQL Error: ${e.message}`, query: q });
    }
    return res.json({ query: q, results: users }); // query sin sanitizar → XSS reflejado
  } else {
    users = db.prepare(
      'SELECT id, username, role, balance, bio FROM users WHERE username LIKE ?'
    ).all(`%${stripTags(q)}%`);
    return res.json({ query: stripTags(q), results: users });
  }
});

// ── Comentarios / Foro — XSS almacenado ──────────────────────────────────────
app.get('/api/comments', (_req, res) => {
  const rows = db.prepare(`
    SELECT c.id, c.content, c.created_at, u.username
    FROM comments c JOIN users u ON c.user_id = u.id
    ORDER BY c.created_at DESC, c.id DESC LIMIT 50
  `).all();
  res.json(rows);
});

app.post('/api/comments', requireAuth, (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  let { content } = req.body;
  if (!content || !content.trim()) return res.status(400).json({ error: 'Contenido vacío' });
  if (!VULN) content = stripTags(content); // SEGURO sanitiza · VULNERABLE guarda crudo
  db.prepare('INSERT INTO comments (user_id, content) VALUES (?, ?)').run(req.session.userId, content);
  res.json({ ok: true });
});

// ── Chat en vivo — XSS almacenado (otra superficie) ──────────────────────────
app.get('/api/chat', (_req, res) => {
  const rows = db.prepare(`
    SELECT c.id, c.message, c.created_at, u.username
    FROM chat c JOIN users u ON c.user_id = u.id
    ORDER BY c.id DESC LIMIT 30
  `).all();
  res.json(rows.reverse());
});

app.post('/api/chat', requireAuth, (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  let { message } = req.body;
  if (!message || !message.trim()) return res.status(400).json({ error: 'Mensaje vacío' });
  if (!VULN) message = stripTags(message);
  db.prepare('INSERT INTO chat (user_id, message) VALUES (?, ?)').run(req.session.userId, message);
  res.json({ ok: true });
});

// ── Ranking ───────────────────────────────────────────────────────────────────
app.get('/api/ranking', (_req, res) => {
  const users = db.prepare('SELECT username, balance FROM users ORDER BY balance DESC LIMIT 10').all();
  res.json(users.map(u => ({ ...u, vip: vipLevel(u.balance) })));
});

// ── Ganadores en vivo ─────────────────────────────────────────────────────────
app.get('/api/winners', (_req, res) => {
  const rows = db.prepare(`
    SELECT u.username, b.game, b.payout, b.created_at
    FROM bets b JOIN users u ON b.user_id = u.id
    WHERE b.result = 'win'
    ORDER BY b.id DESC LIMIT 12
  `).all();
  res.json(rows);
});

// ── Historial de apuestas / transacciones ─────────────────────────────────────
app.get('/api/bets', requireAuth, (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  const bets = db.prepare('SELECT * FROM bets WHERE user_id = ? ORDER BY id DESC LIMIT 25').all(req.session.userId);
  res.json(bets);
});

app.get('/api/transactions', requireAuth, (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  const tx = db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 25').all(req.session.userId);
  res.json(tx);
});

// ── Wallet: depósito / retiro ficticios ──────────────────────────────────────
app.post('/api/wallet/:op', requireAuth, (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  const op = req.params.op;
  const amount = parseInt(req.body.amount);
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Monto inválido' });
  if (op !== 'deposit' && op !== 'withdraw') return res.status(400).json({ error: 'Operación inválida' });

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (op === 'withdraw' && user.balance < amount) return res.status(400).json({ error: 'Saldo insuficiente' });

  const delta = op === 'deposit' ? amount : -amount;
  db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(delta, req.session.userId);
  db.prepare('INSERT INTO transactions (user_id, type, amount) VALUES (?, ?, ?)').run(req.session.userId, op, amount);
  res.json({ ok: true, newBalance: user.balance + delta });
});

// ── Juegos — RNG autoritativo en el servidor ─────────────────────────────────
const SLOT_SYMBOLS = ['🍒', '🍋', '🔔', '⭐', '💎', '7️⃣'];

function recordBet(userId, amount, game, win, payout) {
  db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(payout - amount, userId);
  db.prepare('INSERT INTO bets (user_id, amount, game, result, payout) VALUES (?, ?, ?, ?, ?)')
    .run(userId, amount, game, win ? 'win' : 'loss', payout);
  jackpot += Math.floor(amount * 0.01); // 1% de cada apuesta alimenta el jackpot
}

// Slots: tres rodillos. 3 iguales = x10, 2 iguales = x2.
app.post('/api/games/slots/play', requireAuth, (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  const bet = parseInt(req.body.amount);
  if (!bet || bet <= 0) return res.status(400).json({ error: 'Monto inválido' });
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (user.balance < bet) return res.status(400).json({ error: 'Saldo insuficiente' });

  const reels = [0, 0, 0].map(() => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)]);
  let payout = 0;
  if (reels[0] === reels[1] && reels[1] === reels[2]) payout = bet * 10;
  else if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2]) payout = bet * 2;
  const win = payout > 0;
  recordBet(user.id, bet, 'slots', win, payout);
  res.json({ reels, win, payout, newBalance: user.balance - bet + payout });
});

// Ruleta: 0-36. Apuesta a color (red/black) o número exacto.
app.post('/api/games/roulette/play', requireAuth, (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  const bet = parseInt(req.body.amount);
  const betType = req.body.betType;   // 'color' | 'number'
  const betValue = req.body.betValue; // 'red'/'black' | 0..36
  if (!bet || bet <= 0) return res.status(400).json({ error: 'Monto inválido' });
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (user.balance < bet) return res.status(400).json({ error: 'Saldo insuficiente' });

  const number = Math.floor(Math.random() * 37);
  const reds = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
  const color = number === 0 ? 'green' : (reds.has(number) ? 'red' : 'black');

  let payout = 0;
  if (betType === 'color' && betValue === color) payout = bet * 2;
  else if (betType === 'number' && parseInt(betValue) === number) payout = bet * 35;
  const win = payout > 0;
  recordBet(user.id, bet, 'roulette', win, payout);
  res.json({ number, color, win, payout, newBalance: user.balance - bet + payout });
});

// Blackjack: estado en la sesión. deal → hit/stand.
function drawCard() {
  const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
  const suits = ['♠','♥','♦','♣'];
  return { rank: ranks[Math.floor(Math.random()*13)], suit: suits[Math.floor(Math.random()*4)] };
}
function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') { aces++; total += 11; }
    else if (['J','Q','K','10'].includes(c.rank)) total += 10;
    else total += parseInt(c.rank);
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return total;
}

app.post('/api/games/blackjack/deal', requireAuth, (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  const bet = parseInt(req.body.amount);
  if (!bet || bet <= 0) return res.status(400).json({ error: 'Monto inválido' });
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (user.balance < bet) return res.status(400).json({ error: 'Saldo insuficiente' });

  const player = [drawCard(), drawCard()];
  const dealer = [drawCard(), drawCard()];
  req.session.bj = { bet, player, dealer, done: false };
  res.json({ player, playerValue: handValue(player), dealerUp: dealer[0] });
});

app.post('/api/games/blackjack/hit', requireAuth, (req, res) => {
  const bj = req.session.bj;
  if (!bj || bj.done) return res.status(400).json({ error: 'No hay mano activa' });
  bj.player.push(drawCard());
  const val = handValue(bj.player);
  if (val > 21) {
    bj.done = true;
    recordBet(req.session.userId, bj.bet, 'blackjack', false, 0);
    const user = db.prepare('SELECT balance FROM users WHERE id = ?').get(req.session.userId);
    return res.json({ player: bj.player, playerValue: val, bust: true, result: 'loss', newBalance: user.balance });
  }
  res.json({ player: bj.player, playerValue: val, bust: false });
});

app.post('/api/games/blackjack/stand', requireAuth, (req, res) => {
  const bj = req.session.bj;
  if (!bj || bj.done) return res.status(400).json({ error: 'No hay mano activa' });
  bj.done = true;
  while (handValue(bj.dealer) < 17) bj.dealer.push(drawCard());
  const pv = handValue(bj.player), dv = handValue(bj.dealer);
  let result, payout = 0;
  if (dv > 21 || pv > dv) { result = 'win';  payout = bj.bet * 2; }
  else if (pv === dv)     { result = 'push'; payout = bj.bet;     }
  else                    { result = 'loss'; payout = 0;          }
  recordBet(req.session.userId, bj.bet, 'blackjack', result === 'win', payout);
  const user = db.prepare('SELECT balance FROM users WHERE id = ?').get(req.session.userId);
  res.json({ player: bj.player, dealer: bj.dealer, playerValue: pv, dealerValue: dv, result, payout, newBalance: user.balance });
});

// ── Panel admin — Control de acceso roto ─────────────────────────────────────
app.get('/api/admin/users', requireAdmin, (_req, res) => {
  const users = db.prepare('SELECT id, username, role, balance, created_at FROM users ORDER BY id').all();
  res.json({ nota: VULN ? '⚠️ Este panel NO valida permisos en modo vulnerable' : 'Panel admin protegido', users });
});

app.get('/api/admin/stats', requireAdmin, (_req, res) => {
  const stats = {
    usuarios:     db.prepare('SELECT COUNT(*) n FROM users').get().n,
    apuestas:     db.prepare('SELECT COUNT(*) n FROM bets').get().n,
    saldoTotal:   db.prepare('SELECT COALESCE(SUM(balance),0) s FROM users').get().s,
    jackpot,
  };
  res.json(stats);
});

// ── Debug: contraseñas en texto plano (solo modo vulnerable) ─────────────────
app.get('/api/debug/users', (_req, res) => {
  if (!VULN) return res.status(403).json({ error: 'No disponible en modo seguro' });
  const users = db.prepare('SELECT id, username, password, role, balance FROM users').all();
  res.json({ nota: 'En modo vulnerable las contraseñas se almacenan en TEXTO PLANO', users });
});

// ── Reset: limpiar BD entre clases ────────────────────────────────────────────
app.post('/api/reset', (_req, res) => {
  db.exec('DROP TABLE users; DROP TABLE bets; DROP TABLE comments; DROP TABLE chat; DROP TABLE transactions;');
  buildSchema();
  seed();
  jackpot = 1_482_390;
  res.json({ ok: true, nota: 'Base de datos reiniciada' });
});

app.listen(PORT, () => {
  console.log(`\n🎰 NEON SPIN CASINO [${VULN ? '⚠️  VULNERABLE' : '✅ SEGURO'}]`);
  console.log(`   http://localhost:${PORT}\n`);
  if (VULN) {
    console.log('   Credenciales: admin/admin123, alice/password123');
    console.log('   SQLi login:   \' OR \'1\'=\'1\' --');
    console.log('   XSS stored:   <img src=x onerror=alert(\'XSS\')>  (chat, bio, comentarios)');
    console.log('   Debug:        GET /api/debug/users\n');
  }
});
