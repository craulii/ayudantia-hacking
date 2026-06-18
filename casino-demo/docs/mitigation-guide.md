# Guía de Mitigaciones — Casino Demo

Activa el modo seguro cambiando en `docker-compose.yml`:
```
VULNERABLE=false
```
y reiniciando: `docker compose restart casino-demo`

---

## 1. Mitigación: SQL Injection

### Problema
La concatenación de strings en consultas SQL permite que el input del usuario modifique la estructura de la consulta.

### Solución: Consultas Parametrizadas (Prepared Statements)

**Código vulnerable:**
```js
// El input del usuario se pega directamente en el SQL
db.prepare(`SELECT * FROM users WHERE username = '${username}'`).get();
```

**Código corregido:**
```js
// El '?' es un placeholder — el driver lo trata como DATO, nunca como código
db.prepare('SELECT * FROM users WHERE username = ?').get(username);
```

### ¿Por qué funciona?
- El motor de BD compila la consulta **antes** de recibir los datos
- Los datos del usuario se tratan estrictamente como valores literales
- Aunque el usuario ingrese `' OR '1'='1'`, eso se busca literalmente como nombre de usuario

### Prueba en modo seguro
1. Intenta el login con `' OR '1'='1' --` → error "Credenciales inválidas"
2. Intenta el UNION en búsqueda → retorna 0 resultados (busca el texto literal)

---

## 2. Mitigación: XSS (Cross-Site Scripting)

### Problema
Renderizar datos externos como HTML permite ejecutar código arbitrario en el navegador.

### Solución A: Escapar en el servidor (sanitización de input)

**Código vulnerable:**
```js
// Se guarda HTML crudo en la BD
db.prepare('INSERT INTO comments (content) VALUES (?)').run(content);
```

**Código corregido:**
```js
// Se eliminan etiquetas HTML antes de guardar
function stripTags(str) {
  return String(str).replace(/<[^>]*>/g, '');
}
content = stripTags(content);
db.prepare('INSERT INTO comments (content) VALUES (?)').run(content);
```

### Solución B: Escapar en el frontend (codificación de output)

**Código vulnerable:**
```js
// Renderiza HTML → ejecuta scripts
commentEl.innerHTML = comment.content;
```

**Código corregido:**
```js
// Trata como texto → scripts inofensivos
commentEl.textContent = comment.content;
```

### Aplica a TODA entrada de usuario
El Casino tiene tres superficies de XSS almacenado — **chat, biografía y comentarios** — y una reflejada (búsqueda). La misma regla cubre las cuatro: sanitizar al guardar (`stripTags`) **y** escapar al renderizar (`textContent`). No basta con una sola capa; en modo seguro se aplican ambas.

### Regla de oro
**Nunca confíes en datos externos.** Escapa siempre en el punto de renderizado. `textContent` es la opción segura por defecto; `innerHTML` solo cuando el HTML viene de una fuente de confianza y está debidamente sanitizado.

### Herramientas adicionales (producción)
- **Content Security Policy (CSP)**: header HTTP que restringe qué scripts pueden ejecutarse
- **Librerías de sanitización**: `DOMPurify` (frontend), `sanitize-html` (Node.js)

---

## 3. Mitigación: Control de Acceso Roto

### Problema
Las rutas no verifican que el usuario autenticado tenga permiso para acceder al recurso solicitado.

### Solución: Middleware de autenticación + verificación de propietario

**Código vulnerable:**
```js
// Cualquiera puede acceder al perfil de cualquier ID
app.get('/api/profile/:id', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  res.json(user);
});
```

**Código corregido:**
```js
function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  next();
}

app.get('/api/profile/:id', requireAuth, (req, res) => {
  // Solo el dueño del perfil o un admin puede verlo
  const isOwner = req.session.userId === parseInt(req.params.id);
  const isAdmin  = req.session.role === 'admin';
  if (!isOwner && !isAdmin) return res.status(403).json({ error: 'Acceso denegado' });

  const user = db.prepare('SELECT id, username, role, balance FROM users WHERE id = ?').get(req.params.id);
  res.json(user);
});
```

### Panel de administración
El mismo problema afecta al panel admin (`/api/admin/*`), que en modo vulnerable responde a cualquiera. La corrección es un middleware que exige rol admin:
```js
function requireAdmin(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'No autenticado' });
  if (req.session.role !== 'admin') return res.status(403).json({ error: 'Requiere rol admin' });
  next();
}
app.get('/api/admin/users', requireAdmin, (req, res) => { /* ... */ });
```
**Regla**: la autorización se verifica **en el servidor, en cada endpoint**. Ocultar un botón en el frontend no es control de acceso.

### Principios OWASP
- **Denegar por defecto**: si no hay regla que permita, se deniega
- **Principio de mínimo privilegio**: cada usuario accede solo a lo estrictamente necesario
- **Verificar siempre en el servidor**: nunca confiar en validaciones del frontend

---

## 4. Mitigación: Contraseñas en Texto Plano

### Problema
Guardar contraseñas en texto plano expone todas las credenciales ante cualquier compromiso de la BD.

### Solución: Hash con bcrypt

**Código vulnerable (registro):**
```js
// Guarda la contraseña directamente
db.prepare('INSERT INTO users (password) VALUES (?)').run(password);
```

**Código corregido (registro):**
```js
const bcrypt = require('bcryptjs');
// hashSync(password, saltRounds) — con 10 rounds es suficiente
const hash = bcrypt.hashSync(password, 10);
db.prepare('INSERT INTO users (password) VALUES (?)').run(hash);
```

**Código vulnerable (login):**
```js
// Compara strings directamente
WHERE username = '${username}' AND password = '${password}'
```

**Código corregido (login):**
```js
const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
if (!user || !bcrypt.compareSync(password, user.hash)) {
  return res.status(401).json({ error: 'Credenciales inválidas' });
}
```

### ¿Por qué bcrypt?
- Es una función de hash **lenta por diseño** (trabajo computacional ajustable)
- Genera un **salt aleatorio** automáticamente → mismo password produce hashes distintos
- Resiste ataques de diccionario y rainbow tables
- No es reversible: `hash → password` no es computacionalmente factible

### Verificar en modo seguro
1. Endpoint `/api/debug/users` responde 403
2. Los hashes en la BD se ven como: `$2b$10$...` (imposibles de revertir sin fuerza bruta)

---

## 5. Defensa en Profundidad — Resumen

| Capa | Mitigación |
|---|---|
| Input validation | Reject mal-formateado antes de procesar |
| Consultas SQL | Prepared statements siempre |
| Contraseñas | bcrypt con ≥10 rounds |
| Sesiones | `httpOnly`, `secure`, timeout corto |
| Output encoding | `textContent` por defecto, nunca `innerHTML` con datos externos |
| Access control | Verificar permisos en cada endpoint del servidor |
| Headers HTTP | `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options` |
| Errores | No exponer stack traces ni mensajes SQL al cliente |

---

## Recursos adicionales

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [OWASP SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)
- [OWASP XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
- [Have I Been Pwned](https://haveibeenpwned.com/) — verificar si tu email fue comprometido
