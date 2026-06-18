# Flujo de Demostración en Clase (30–40 min)

> Ayudantía de Ingeniería Civil Telemática — Hacking Ético y Seguridad Informática
> **Entorno de laboratorio cerrado. Todos los participantes han dado su consentimiento.**

## Preparación previa

- **Escáner**: `cd lab-network-viewer && npm start` → http://localhost:3001 (lo proyectas).
- **Casino**: desplegado en Render (los alumnos entran desde el celular con la URL/QR) **o** local en http://localhost:3000. Arranca en modo VULNERABLE.
- **Presentación**: abre `presentation/slides.html`.
- Ten listas las pestañas y, si usas Render, **despierta el casino 1 min antes** (cold start).

> 💡 Si los alumnos entran desde su celular, pueden **seguir los ataques en su propio dispositivo** — mucho más participativo.

---

## 1. Introducción al hacking ético (5 min) — Slides 1–3

- **¿Qué es?** Encontrar vulnerabilidades *antes* que los atacantes, con autorización.
- **Marco legal y consentimiento**: la diferencia entre un pentester y un delincuente es el *permiso por escrito*. Ley 21.459 (delitos informáticos, Chile).
- **Reglas de hoy**: red cerrada, datos ficticios, nada sale de aquí.
- **Fases**: Reconocimiento → Escaneo → Explotación → Reporte → Mitigación.

> 💬 "¿Por qué una empresa pagaría a alguien para que la 'hackee'?"

---

## 2. Descubrimiento de activos (8 min) — Slide 6 + Lab Network Viewer

1. Abre http://localhost:3001 — señala el panel **"Tu equipo"** (IP, subred, gateway auto-detectados).
2. Pulsa **📍 Mi red** y **Escanear**.
3. Mientras escanea, explica qué hace por debajo: ping (ICMP) → hosts vivos; tabla ARP → MAC; OUI → fabricante; TTL → SO.
4. Observa los resultados en vivo: IP, hostname, MAC, fabricante, tipo de dispositivo, puertos.
5. Abre el **detalle de un host** (clic en la fila) → muestra los banners capturados.
6. Cambia a la pestaña **🗺️ Mapa de red**.

> 💬 "¿Por qué un atacante haría esto primero? No puedes atacar lo que no sabes que existe."

---

## 3. Puertos y servicios (5 min) — Slides 4–5 + escáner

1. Señala la columna **Puertos** y los colores (rojo = sensible: RDP, SMB, Telnet).
2. Analogía: **IP = edificio, Puerto = puerta, Servicio = lo que hay detrás**.
3. Explica el **banner**: el servicio anuncia su versión al conectar (ej. `MySQL 8.0.37`). Reconocimiento pasivo.
4. Usa los **filtros por servicio** y la **búsqueda**.

> 💬 "Si ves un MySQL (3306) abierto, hay una base de datos escuchando. ¿Debería estar expuesta?"

---

## 4. SQL Injection (5 min) — Slides 8–9 + Casino

1. Abre el Casino — banner rojo **VULNERABLE**.
2. **Login bypass**: usuario `' OR '1'='1' --`, contraseña cualquiera → entras como **admin**.
3. Explica en la slide por qué (la consulta se vuelve siempre verdadera).
4. **Extracción**: ve a **🏆 Ranking** → busca:
   ```
   ' UNION SELECT id, password, role, balance, '' FROM users--
   ```
   → aparecen las contraseñas de todos.
5. Muestra `GET /api/debug/users` → texto plano.

> 💬 "El servidor confió en lo que escribió el usuario. Esa es la raíz de casi todo."

---

## 5. XSS (5 min) — Slides 10–11 + Casino

1. Ve a **💬 Social** → chat. Envía:
   ```html
   <img src=x onerror="alert('XSS Almacenado!')">
   ```
2. Se ejecuta. Si los alumnos están en el chat desde su celular, **les salta a ellos también** — impacto visible.
3. Segunda superficie: **👤 Perfil** → bio con el mismo payload → "ver perfil público" lo dispara.
4. Diferencia **reflejado** (en la URL, una víctima) vs **almacenado** (en la BD, todas las víctimas).

> 💬 "Un mensaje de chat se convirtió en código corriendo en el navegador de todos."

---

## 6. Control de acceso + Mitigaciones (5 min) — Slides 12–13

1. **Acceso roto**: en **🔍 Demos** prueba "Panel Admin" (`/api/admin/users`) sin ser admin → responde igual.
2. Cambia a **modo seguro** (`VULNERABLE=false`, reinicia / o ten una segunda instancia lista).
3. Banner verde **SEGURO**. **Repite los mismos ataques** — ahora fallan:
   - Login `' OR '1'='1' --` → "Credenciales inválidas"
   - UNION → 0 resultados
   - Chat/bio con `<img onerror>` → texto inofensivo
   - `/api/admin/users` → 403 · `/api/debug/users` → 403
4. Muestra el código antes/después: consultas parametrizadas, `textContent`, bcrypt, `requireAdmin`.

> 💬 "El mismo ataque, el mismo input. La diferencia está en cómo el servidor trata los datos."

---

## 7. Buenas prácticas (7 min) — Slides 14–15

- **Mínimo privilegio**: cada componente accede solo a lo necesario.
- **Defensa en profundidad**: varias capas; si una falla, otra protege.
- **Nunca confiar en el input**: validar y sanitizar en el servidor.
- **Cifrado**: HTTPS, contraseñas hasheadas.
- **Actualizar**: la mayoría de ataques explotan fallas ya conocidas y parcheadas.

**Cierre**: reporte responsable (bug bounty), recursos (OWASP Top 10, TryHackMe, Hack The Box).
> 💬 "El objetivo no es romper sistemas, sino entender cómo se rompen para construirlos mejor."

---

## Checklist del ayudante
- [ ] Escáner corriendo y proyectado
- [ ] Casino desplegado/despierto; URL o QR listo para los alumnos
- [ ] (Opcional) Segunda instancia del Casino en modo seguro
- [ ] Pestañas abiertas: Casino, Escáner, Slides
- [ ] Encuadre ético al inicio
