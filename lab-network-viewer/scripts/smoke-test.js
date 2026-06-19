// Smoke test sin red: valida la lógica pura (categorización, exposición, riesgo, SO).
// node scripts/smoke-test.js
const assert = require('assert');
const { categorize, CATEGORIES } = require('../lib/ports');
const { buildExposureNotes } = require('../lib/exposure');
const { scoreHost } = require('../lib/risk');
const { osHint } = require('../lib/fingerprint');

const port = (port, name, category) => ({ port, name, category });
const SMB = port(445, 'SMB', CATEGORIES.FILE_SHARING);
const RDP = port(3389, 'RDP', CATEGORIES.REMOTE_ADMIN);
const TELNET = port(23, 'Telnet', CATEGORIES.REMOTE_ADMIN);
const SSH = port(22, 'SSH', CATEGORIES.REMOTE_ADMIN);

// categorize
assert.strictEqual(categorize(445), CATEGORIES.FILE_SHARING);
assert.strictEqual(categorize(25), CATEGORIES.OTHER);

// buildExposureNotes
const notes = buildExposureNotes([SMB, RDP]);
assert.ok(notes.includes('SMB expuesto'));
assert.ok(notes.includes('RDP habilitado'));
assert.ok(notes.includes('Servicios administrativos detectados'));
assert.deepStrictEqual(buildExposureNotes([]), ['Sin servicios comunes expuestos']);

// scoreHost
assert.strictEqual(scoreHost([]).score, 0);
assert.strictEqual(scoreHost([]).level, 'ninguno');
assert.strictEqual(scoreHost([SMB, RDP, TELNET]).level, 'alto');
const base = scoreHost([SSH]).score;
const withMore = scoreHost([SSH, RDP]).score;
assert.ok(withMore > base, 'agregar un servicio admin nunca debe bajar el score');

// osHint
assert.strictEqual(osHint(64).confidence, 'alta');
assert.deepStrictEqual(osHint(null), { hint: null, confidence: null });

// TLS débil (cert autofirmado/vencido) sube el riesgo y genera observación
const weakTlsPort = port(443, 'HTTPS', CATEGORIES.WEB);
weakTlsPort.tls = { subjectCN: 'x', issuerCN: 'x', validTo: '2020-01-01', selfSigned: true, expired: true, daysUntilExpiry: -10 };
assert.ok(scoreHost([weakTlsPort]).score > scoreHost([port(443, 'HTTPS', CATEGORIES.WEB)]).score);
const tlsNotes = buildExposureNotes([weakTlsPort]);
assert.ok(tlsNotes.includes('Certificado TLS expirado'));
assert.ok(tlsNotes.includes('Certificado TLS autofirmado'));

console.log('OK — smoke test pasó (categorize, buildExposureNotes, scoreHost, osHint)');
