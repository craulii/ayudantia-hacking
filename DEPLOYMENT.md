# 🚀 Guía de Despliegue

Cómo poner el **Casino Demo** en internet para que tus alumnos entren desde el celular, y por qué el **Lab Network Viewer** se queda en local.

---

## ¿Qué se despliega y qué no?

| App | Despliegue | Por qué |
|-----|-----------|---------|
| **Casino Demo** | ☁️ Nube (Render) | Es una web normal; funciona perfecto en un servidor remoto. Los alumnos entran desde el celular. |
| **Lab Network Viewer** | 💻 Local (tu laptop) | **No puede ir a la nube**: un servidor remoto está en un datacenter, no en la red WiFi del laboratorio. Desde la nube escanearía la nada. Corre en tu laptop y lo proyectas. |

---

## Parte 1 — Casino Demo en Render (gratis)

Render corre servidores Node persistentes en su plan free. Ideal para esto.

### Requisitos
- Una cuenta en [render.com](https://render.com) (gratis, con GitHub).
- El proyecto subido a un repositorio de GitHub.

### Paso 1: Subir el proyecto a GitHub

```bash
cd ayudantia_hacking
git init
git add .
git commit -m "Laboratorio de ciberseguridad"
# crea un repo vacío en github.com y luego:
git remote add origin https://github.com/TU_USUARIO/ayudantia-hacking.git
git branch -M main
git push -u origin main
```

### Paso 2: Desplegar con el Blueprint

El repo ya incluye `render.yaml`. En Render:

1. **New +** → **Blueprint**
2. Conecta tu repositorio de GitHub
3. Render lee `render.yaml` y configura el servicio `neon-spin-casino` automáticamente
4. **Apply** → espera ~2-3 min al primer build

Tu casino queda en: `https://neon-spin-casino.onrender.com` (o el nombre que Render asigne).

### Paso 3: Compartir con los alumnos

- Pásales la URL o un **QR** (genera uno gratis en cualquier web con la URL).
- Entran desde el celular — la interfaz es responsive.

### Alternar modo vulnerable / seguro

En el dashboard de Render → tu servicio → **Environment** → cambia `VULNERABLE`:
- `true` → modo vulnerable (para los ataques)
- `false` → modo seguro (para las mitigaciones)

Guarda y Render reinicia el servicio (~30s). La base de datos se reinicia limpia.

### ⚠️ Cold start del plan free

El servicio free **se duerme tras 15 min sin tráfico**. El primer acceso después tarda ~50s en despertar. En clase: ábrelo tú 1 minuto antes, o que un alumno entre primero. Una vez despierto responde normal.

---

## Parte 2 — Lab Network Viewer en local

Se ejecuta en la laptop del ayudante y se proyecta. Los alumnos lo ven en pantalla; no necesitan acceder ellos.

### Opción A: Node directo (recomendado en Windows)

```bash
cd lab-network-viewer
npm install
npm start
```
Abre http://localhost:3001. El escáner auto-detecta tu red y sugiere el rango.

> **En Windows el banner grabbing y el ping funcionan nativos.** Docker Desktop en Windows aísla la red y el escáner vería la red del contenedor, no la WiFi del lab — por eso se recomienda Node directo.

### Opción B: Docker en Linux

En Linux, para que el contenedor vea la red física, descomenta en `docker-compose.yml`:
```yaml
lab-network-viewer:
  network_mode: host
```
y luego `docker compose up lab-network-viewer`.

---

## Alternativa a Render: Railway

[Railway](https://railway.app) no duerme los servicios (mejor para clases largas), con horas gratis limitadas al mes.

1. **New Project** → **Deploy from GitHub repo**
2. Settings → **Root Directory**: `casino-demo`
3. Variables → añade `VULNERABLE=true` y `NODE_VERSION=22`
4. Railway detecta Node y despliega. Genera el dominio en Settings → **Networking** → **Generate Domain**.

---

## ⚠️ Seguridad al exponer una app vulnerable en internet

El Casino es **deliberadamente inseguro**. Al ponerlo público ten en cuenta:

- **Datos ficticios únicamente.** No hay información real. La BD en memoria se borra en cada reinicio.
- **`noindex`**: la página pide a los buscadores no indexarla (no aparecerá en Google).
- **Efímero por diseño.** Apágalo o reinícialo (`POST /api/reset` o redeploy) después de la clase.
- **No reutilices contraseñas reales** al registrarte en la demo.
- El XSS almacenado es compartido entre quienes entren — esperado para la demo, irrelevante con datos falsos.

Para una capa extra, puedes mantenerlo apagado y solo encenderlo durante la ayudantía.

---

## Resumen de comandos

```bash
# Local — ambas apps con Docker
docker compose up --build

# Local — Casino sin Docker
cd casino-demo && npm install && npm start

# Local — Escáner (la que se proyecta)
cd lab-network-viewer && npm install && npm start

# Nube — Casino: push a GitHub y Blueprint en Render
git push   # Render redespliega automáticamente en cada push
```
