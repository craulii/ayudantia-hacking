# 🔐 Laboratorio Educativo de Ciberseguridad

Material práctico para una ayudantía de **Ingeniería Civil Telemática**. Dos aplicaciones: un casino online deliberadamente vulnerable (con su versión corregida) y un escáner de red educativo. Para un **entorno de laboratorio cerrado y autorizado**.

> ## ⚠️ Advertencia ética
> - **Uso exclusivo educativo**, en red de laboratorio cerrada con consentimiento de todos los participantes.
> - **NO** ejecutar contra sistemas, redes o personas sin autorización explícita por escrito.
> - El Casino es **intencionalmente inseguro**: sus datos son ficticios y su BD es efímera.
> - El escáner es **solo lectura**: descubre, no explota, no se autentica ni modifica.
> - En Chile, el acceso no autorizado a sistemas informáticos es delito (Ley 21.459).

---

## 📦 Componentes

| Componente | Descripción | Puerto | Despliegue |
|---|---|---|---|
| **NEON SPIN CASINO** | Casino online con juegos reales (slots, ruleta, blackjack), social y vulnerabilidades + sus mitigaciones | 3000 | ☁️ Nube (alumnos por celular) |
| **Lab Network Viewer** | Escáner de red tipo dashboard SOC: hosts, puertos, banners, fingerprinting | 3001 | 💻 Local (proyectado) |
| **Presentación** | 15 diapositivas con diagramas (`presentation/slides.html`) | — | Navegador |
| **Demo Flow** | Guión de clase de 30–40 min (`demo-flow.md`) | — | — |

---

## ✅ Requisitos previos

- [Git](https://git-scm.com/)
- [Node.js 22+](https://nodejs.org/) (o [Docker](https://www.docker.com/) + Docker Compose)

## 📥 Clonar

```bash
git clone https://github.com/craulii/ayudantia-hacking.git
cd ayudantia-hacking
```

## 🚀 Inicio rápido (local, un comando)

```bash
docker compose up --build
```
- Casino → http://localhost:3000
- Escáner → http://localhost:3001
- Presentación → abrir `presentation/slides.html`

> **Windows**: para que el escáner vea tu red WiFi real, córrelo nativo (`cd lab-network-viewer && npm start`) en vez de Docker. El Casino funciona en Docker en cualquier sistema.

### Sin Docker (Node.js 22+)

```bash
# Casino
cd casino-demo && npm install && npm start

# Escáner (la app que se proyecta en clase)
cd lab-network-viewer && npm install && npm start
```

Modo seguro del Casino:
```bash
# Linux/Mac:  VULNERABLE=false npm start
# Windows PS: $env:VULNERABLE='false'; npm start
```

---

## 📱 Para que los alumnos entren desde el celular

El Casino se despliega en **Render** (gratis) y los alumnos acceden a la URL pública desde su teléfono. El escáner se queda local (un servidor en la nube no puede ver la red WiFi del laboratorio).

👉 Pasos completos en **[DEPLOYMENT.md](DEPLOYMENT.md)**. Resumen:

```bash
git init && git add . && git commit -m "lab ciberseguridad"
git remote add origin https://github.com/TU_USUARIO/ayudantia-hacking.git
git push -u origin main
# Luego en render.com: New + → Blueprint → selecciona el repo (lee render.yaml)
```

---

## 🎰 NEON SPIN CASINO

App web responsive (funciona en celular) con un banner que indica el modo:
- 🔴 **VULNERABLE** — vulnerabilidades activas
- 🟢 **SEGURO** — mitigaciones activas

### Funcionalidades
- **Juegos reales**: Slots (animados), Ruleta (apuesta a color/número), Blackjack (hit/stand vs dealer). RNG en el servidor.
- **Cartera**: saldo, depósitos/retiros ficticios, historial de transacciones y apuestas.
- **Social**: chat en vivo, foro de comentarios, perfiles públicos, niveles VIP.
- **Datos en vivo**: jackpot progresivo, feed de ganadores.
- **Panel de demos**: botones que ejecutan cada ataque para la clase.

### Usuarios de prueba
| Usuario | Contraseña | Rol | Saldo |
|---|---|---|---|
| admin | admin123 | admin | $99,999 |
| alice | password123 | user | $5,000 |
| bob | qwerty | user | $2,500 |
| (y charlie, diana, erika, frank) | — | user | varios |

> BD **en memoria**: se reinicia limpia en cada arranque. `POST /api/reset` la limpia entre clases.

### Vulnerabilidades (con versión corregida cada una)
1. **SQL Injection** — login y búsqueda de jugadores
2. **XSS reflejado** — búsqueda
3. **XSS almacenado** — chat, biografía y comentarios (3 superficies)
4. **Control de acceso roto** — perfiles (IDOR) y panel admin
5. **Contraseñas en texto plano**

Guías: [explotación](casino-demo/docs/exploitation-guide.md) · [mitigación](casino-demo/docs/mitigation-guide.md)

---

## 🔭 Lab Network Viewer

Dashboard de descubrimiento de red. Auto-detecta tu red local y sugiere el rango.

Captura por host: **IP, hostname, MAC, fabricante (OUI), RTT, TTL→SO estimado, tipo de dispositivo y puertos abiertos con sus banners**. Escanea ~22 puertos comunes.

Funciones: métricas en vivo, tabla ordenable + filtros, detalle por host, mapa de red, exportar JSON/CSV, auto-refresh.

👉 Guía completa: [lab-network-viewer/docs/usage.md](lab-network-viewer/docs/usage.md)

---

## 🗂️ Estructura

```
ayudantia_hacking/
├── docker-compose.yml          # ambas apps en local
├── render.yaml                 # despliegue del Casino en Render
├── README.md  ·  DEPLOYMENT.md  ·  demo-flow.md
├── casino-demo/
│   ├── server.js               # backend (modo vulnerable + seguro)
│   ├── public/                 # frontend responsive (juegos, social, wallet)
│   └── docs/                   # guías de explotación y mitigación
├── lab-network-viewer/
│   ├── server.js               # escáner (ping, puertos, banners, fingerprint)
│   ├── oui.js                  # ~110 fabricantes (lookup offline)
│   ├── public/                 # dashboard SOC
│   └── docs/usage.md           # guía del escáner
└── presentation/slides.html    # presentación autocontenida
```

---

## 🛠️ Stack

- **Node.js 22 + Express** — ambas apps
- **node:sqlite** (SQLite integrado en Node 22, sin compilar nativo) + **bcryptjs** — Casino
- **Módulos nativos** (`net`, `os`, `dns`, `child_process`) — el escáner no usa librerías de red externas
- **Vanilla HTML/CSS/JS** — sin frameworks de frontend
- **Server-Sent Events** — resultados de escaneo y juegos en tiempo real

Prioriza **simplicidad y valor educativo** sobre complejidad técnica.
