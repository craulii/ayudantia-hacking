// Observaciones educativas y descriptivas sobre lo que un host expone — solo lectura,
// nada de explotación. Función pura: mismos puertos de entrada -> mismas notas de salida.
const { CATEGORIES } = require('./ports');

function buildExposureNotes(openPorts) {
  const ports = new Set(openPorts.map(p => p.port));
  const categories = new Set(openPorts.map(p => p.category));
  const notes = [];

  if (ports.has(445)) notes.push('SMB expuesto');
  if (ports.has(139)) notes.push('NetBIOS expuesto');
  if (ports.has(21)) notes.push('FTP expuesto');
  if (ports.has(3389)) notes.push('RDP habilitado');
  if (ports.has(23)) notes.push('Telnet habilitado (protocolo sin cifrar)');
  if (ports.has(5900)) notes.push('VNC habilitado');
  if (categories.has(CATEGORIES.WEB)) notes.push('Servicio web accesible');
  if (categories.has(CATEGORIES.DATABASE)) notes.push('Base de datos accesible desde la red local');
  if (categories.has(CATEGORIES.REMOTE_ADMIN)) notes.push('Servicios administrativos detectados');
  if (categories.has(CATEGORIES.PRINTING)) notes.push('Servicio de impresión accesible');
  if (openPorts.some(p => p.tls && p.tls.expired)) notes.push('Certificado TLS expirado');
  if (openPorts.some(p => p.tls && p.tls.selfSigned)) notes.push('Certificado TLS autofirmado');

  if (notes.length === 0) notes.push('Sin servicios comunes expuestos');
  return notes;
}

module.exports = { buildExposureNotes };
