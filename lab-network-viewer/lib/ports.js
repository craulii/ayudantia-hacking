// Catálogo de puertos comunes a escanear, con su categoría educativa.
const CATEGORIES = {
  FILE_SHARING: 'Compartición de archivos',
  REMOTE_ADMIN: 'Administración remota',
  DATABASE:     'Bases de datos',
  WEB:          'Web',
  PRINTING:     'Impresión',
  OTHER:        'Otros',
};

const SCAN_PORTS = [
  { port: 21,   name: 'FTP',        category: CATEGORIES.FILE_SHARING },
  { port: 22,   name: 'SSH',        category: CATEGORIES.REMOTE_ADMIN },
  { port: 23,   name: 'Telnet',     category: CATEGORIES.REMOTE_ADMIN },
  { port: 25,   name: 'SMTP',       category: CATEGORIES.OTHER },
  { port: 53,   name: 'DNS',        category: CATEGORIES.OTHER },
  { port: 80,   name: 'HTTP',       category: CATEGORIES.WEB },
  { port: 110,  name: 'POP3',       category: CATEGORIES.OTHER },
  { port: 135,  name: 'MSRPC',      category: CATEGORIES.OTHER },
  { port: 139,  name: 'NetBIOS',    category: CATEGORIES.FILE_SHARING },
  { port: 143,  name: 'IMAP',       category: CATEGORIES.OTHER },
  { port: 443,  name: 'HTTPS',      category: CATEGORIES.WEB },
  { port: 445,  name: 'SMB',        category: CATEGORIES.FILE_SHARING },
  { port: 993,  name: 'IMAPS',      category: CATEGORIES.OTHER },
  { port: 995,  name: 'POP3S',      category: CATEGORIES.OTHER },
  { port: 1433, name: 'MSSQL',      category: CATEGORIES.DATABASE },
  { port: 3306, name: 'MySQL',      category: CATEGORIES.DATABASE },
  { port: 3389, name: 'RDP',        category: CATEGORIES.REMOTE_ADMIN },
  { port: 5432, name: 'PostgreSQL', category: CATEGORIES.DATABASE },
  { port: 5900, name: 'VNC',        category: CATEGORIES.REMOTE_ADMIN },
  { port: 8080, name: 'HTTP-alt',   category: CATEGORIES.WEB },
  { port: 8443, name: 'HTTPS-alt',  category: CATEGORIES.WEB },
  { port: 9100, name: 'Printer',    category: CATEGORIES.PRINTING },
];
const HTTP_PORTS = new Set([80, 8080]);
const HTTPS_PORTS = new Set([443, 8443]);

function categorize(port) {
  const def = SCAN_PORTS.find(p => p.port === port);
  return def ? def.category : CATEGORIES.OTHER;
}

module.exports = { CATEGORIES, SCAN_PORTS, HTTP_PORTS, HTTPS_PORTS, categorize };
