# Guía de Uso — Lab Network Viewer

Herramienta educativa de **descubrimiento de red** (reconocimiento). Muestra qué hay en una red: hosts, puertos, servicios y metadatos.

> ## ⚠️ Ética y alcance
> - **Solo lectura.** Descubre y lee información que los servicios anuncian. **No** explota, **no** se autentica, **no** modifica nada.
> - Úsala **únicamente** en redes para las que tengas autorización explícita (la red del laboratorio).
> - Escanear redes ajenas sin permiso es ilegal en muchas jurisdicciones (en Chile, Ley 21.459).

---

## Arranque

```bash
cd lab-network-viewer
npm install
npm start
```
Abre http://localhost:3001

Al cargar, la herramienta **auto-detecta tu red**: muestra tu hostname, IP local, subred, gateway y plataforma, y rellena el rango sugerido. Pulsa **📍 Mi red** para usarlo, o escribe otro rango CIDR.

---

## Qué captura de cada host

| Dato | Cómo se obtiene | Qué enseña |
|------|-----------------|------------|
| **IP** | Barrido de ping (ICMP) en el rango | Direccionamiento, qué hosts están activos |
| **Hostname** | DNS inverso (PTR) | Resolución de nombres |
| **MAC** | Tabla ARP del sistema (`/proc/net/arp` o `arp -a`) | Direccionamiento de capa 2 |
| **Fabricante** | Los primeros 3 bytes de la MAC (OUI) buscados en tabla local | Identificación de dispositivos |
| **RTT** | Tiempo de respuesta del ping | Latencia de red |
| **TTL → SO** | TTL de la respuesta ICMP (~64 Linux, ~128 Windows, ~255 red) | Fingerprinting de sistema operativo |
| **Tipo de dispositivo** | Heurística según puertos abiertos | Inferencia: impresora, router, servidor, etc. |
| **Puertos abiertos** | Intento de conexión TCP a ~22 puertos comunes | Servicios expuestos |
| **Banner** | El saludo que el servicio envía al conectar (o el header `Server` en HTTP) | Identificación de servicio y versión |
| **Categoría de servicio** | Cada puerto se clasifica en: Compartición de archivos, Administración remota, Bases de datos, Web, Impresión u Otros | Agrupar servicios por función, no solo por número de puerto |
| **SO + confianza** | Igual que TTL→SO, pero ahora se etiqueta con confianza alta/media/baja según qué tan cerca está el TTL del valor "de fábrica" | Que el fingerprinting heurístico no se presente como un hecho certero |
| **Resuelto vía** | Si el DNS inverso no responde, se intenta una consulta NetBIOS (NBSTAT, UDP/137) — estándar de enumeración básica, no requiere credenciales | Mecanismos alternativos de resolución de nombres en redes sin DNS interno |
| **Observaciones de exposición** | Reglas deterministas sobre los puertos/categorías abiertos (ej. "SMB expuesto", "RDP habilitado") | Traducir puertos crudos en hallazgos legibles para la clase |
| **Riesgo** | Puntaje heurístico simple (ver sección siguiente) | Priorizar qué hosts revisar primero |
| **Título de página (HTTP)** | El `<title>` de la respuesta a un `GET /` estándar (mismo request que hace cualquier navegador) | Identificar a simple vista qué panel/dispositivo hay detrás de un puerto web |
| **Certificado TLS (HTTPS)** | El propio certificado que el servidor envía sin cifrar durante el handshake — se lee, no se valida (`rejectUnauthorized:false`) | Mostrar certificados autofirmados o vencidos, un hallazgo real y muy común en dispositivos de red |

### Puertos escaneados
21 FTP · 22 SSH · 23 Telnet · 25 SMTP · 53 DNS · 80 HTTP · 110 POP3 · 135 MSRPC · 139 NetBIOS · 143 IMAP · 443 HTTPS · 445 SMB · 993 IMAPS · 995 POP3S · 1433 MSSQL · 3306 MySQL · 3389 RDP · 5432 PostgreSQL · 5900 VNC · 8080 HTTP-alt · 8443 HTTPS-alt · 9100 Printer

Los puertos sensibles se marcan en color:
- 🔴 **Rojo** (Telnet, RDP, SMB, NetBIOS, VNC, MSSQL): exposición de riesgo alto
- 🟡 **Amarillo** (FTP, MySQL, PostgreSQL, HTTP-alt, impresora): revisar
- 🟢 **Verde**: resto

---

## Funciones de la interfaz

- **Dashboard de métricas**: hosts activos, puertos abiertos, servicios únicos, fabricantes, IPs escaneadas.
- **Tabla en vivo**: los hosts aparecen en tiempo real mientras escanea (Server-Sent Events). Ordena por IP o RTT haciendo clic en la cabecera.
- **Filtros**: búsqueda por texto (IP, hostname, fabricante, dispositivo) y por servicio.
- **Detalle por host**: haz clic en una fila para abrir el panel lateral con todos los puertos y sus banners.
- **Mapa de red**: vista gráfica con el gateway al centro y los hosts alrededor (rojo = puerto sensible abierto).
- **Exportar**: descarga los resultados en **JSON** o **CSV**.
- **Auto-actualización**: re-escanea cada 30 s tras terminar.

---

## Cómo se calcula el riesgo (heurística simple, no CVSS)

Es una suma ponderada y transparente, solo para comparar hosts **dentro de la misma red de laboratorio** — no es una evaluación de vulnerabilidades real:

- **+1** por cada puerto/servicio abierto.
- **+3** por cada servicio de administración remota abierto (SSH, Telnet, RDP, VNC).
- **+4** fijo si hay algún servicio de compartición de archivos (SMB, FTP, NetBIOS).
- **+5** fijo si hay algún servicio "innecesario"/legado visible (Telnet, NetBIOS, impresora sin auth).

Niveles: `0` → ninguno · `1–5` → bajo · `6–13` → medio · `14+` → alto.

El reporte de clase (`/api/report` y la pestaña 📑 Reporte) agrega esto a nivel de red: distribución de hosts por nivel de riesgo y servicios por categoría, derivado del último escaneo (no vuelve a escanear).

---

## Restricciones de diseño (qué NO hace esta herramienta)

- **No explota** ninguna vulnerabilidad ni envía payloads.
- **No hace fuerza bruta** ni intenta autenticarse en ningún servicio.
- **No evade** detección (sin fragmentación, spoofing ni timing tricks).
- **No extrae credenciales** ni datos de aplicación — todo lo leído es lo que el servicio anuncia voluntariamente (banner) o responde a una consulta estándar de enumeración (NBSTAT).
- La consulta NetBIOS es una solicitud unicast de solo lectura ("node status") — no registra ni libera nombres, no modifica nada en el host consultado.
- **mDNS pasivo** (escuchar anuncios espontáneos en UDP/5353 sin enviar consultas) quedó identificado como una tercera vía de resolución de nombres genuinamente pasiva, pero no implementada en esta versión: requeriría parsear paquetes DNS a mano (sin librerías externas) para un resultado oportunista — queda como mejora futura.

---

## Ejemplo de salida (red de laboratorio simulada)

Cuatro hosts típicos de una sala de laboratorio, para ilustrar los campos nuevos:

```json
[
  {
    "ip": "192.168.1.10",
    "hostname": "lab-srv01.local",
    "resolvedVia": "dns",
    "mac": "00:1D:98:AA:BB:CC",
    "vendor": "Cisco",
    "os": { "hint": "Linux/Unix", "confidence": "alta" },
    "deviceType": "Servidor Linux",
    "openPorts": [
      { "port": 22, "name": "SSH", "category": "Administración remota", "banner": "SSH-2.0-OpenSSH_9.6" },
      { "port": 80, "name": "HTTP", "category": "Web", "banner": "nginx/1.24.0" }
    ],
    "exposureNotes": ["Servicio web accesible", "Servicios administrativos detectados"],
    "risk": { "score": 5, "level": "bajo", "factors": { "exposedServices": 2, "adminServices": 1, "fileSharing": false, "legacyServices": false } }
  },
  {
    "ip": "192.168.1.23",
    "hostname": "DESKTOP-LAB03",
    "resolvedVia": "netbios",
    "mac": "B0:52:16:B9:DB:77",
    "vendor": "Desconocido",
    "os": { "hint": "Windows", "confidence": "media" },
    "deviceType": "Windows / SMB",
    "openPorts": [
      { "port": 139, "name": "NetBIOS", "category": "Compartición de archivos", "banner": null },
      { "port": 445, "name": "SMB", "category": "Compartición de archivos", "banner": null },
      { "port": 3389, "name": "RDP", "category": "Administración remota", "banner": null }
    ],
    "exposureNotes": ["SMB expuesto", "NetBIOS expuesto", "RDP habilitado", "Servicios administrativos detectados"],
    "risk": { "score": 15, "level": "alto", "factors": { "exposedServices": 3, "adminServices": 1, "fileSharing": true, "legacyServices": true } }
  },
  {
    "ip": "192.168.1.50",
    "hostname": null,
    "resolvedVia": null,
    "mac": "00:1B:21:11:22:33",
    "vendor": "Intel",
    "os": { "hint": null, "confidence": null },
    "deviceType": "Impresora",
    "openPorts": [
      { "port": 9100, "name": "Printer", "category": "Impresión", "banner": null }
    ],
    "exposureNotes": ["Servicio de impresión accesible"],
    "risk": { "score": 6, "level": "medio", "factors": { "exposedServices": 1, "adminServices": 0, "fileSharing": false, "legacyServices": true } }
  },
  {
    "ip": "192.168.1.77",
    "hostname": null,
    "resolvedVia": null,
    "mac": null,
    "vendor": "Desconocido",
    "os": { "hint": "Linux/Unix", "confidence": "media" },
    "deviceType": "Host (sin puertos comunes)",
    "openPorts": [],
    "exposureNotes": ["Sin servicios comunes expuestos"],
    "risk": { "score": 0, "level": "ninguno", "factors": { "exposedServices": 0, "adminServices": 0, "fileSharing": false, "legacyServices": false } }
  }
]
```

El reporte agregado (`GET /api/report`) para esta red de ejemplo:

```json
{
  "hostCount": 4,
  "servicesByCategory": { "Administración remota": 2, "Web": 1, "Compartición de archivos": 2, "Impresión": 1 },
  "riskDistribution": { "ninguno": 1, "bajo": 1, "medio": 1, "alto": 1 },
  "topExposureNotes": [["Servicios administrativos detectados", 2], ["SMB expuesto", 1], ["NetBIOS expuesto", 1], ["RDP habilitado", 1], ["Servicio web accesible", 1], ["Servicio de impresión accesible", 1], ["Sin servicios comunes expuestos", 1]]
}
```

---

## ¿Qué es el banner grabbing?

Cuando te conectas a un servicio, muchos **anuncian quiénes son** sin que preguntes:
- SSH responde `SSH-2.0-OpenSSH_8.9`
- Un servidor web devuelve el header `Server: nginx/1.24.0`
- MySQL envía su versión en el saludo inicial

Leer eso es **reconocimiento pasivo**: solo escuchamos lo que el servicio dice voluntariamente. No enviamos contraseñas ni exploits. Es el primer paso de cualquier auditoría: saber **qué** software corre (y si tiene versiones con vulnerabilidades conocidas).

---

## Límites de diseño (intencionales)

- **Máximo /24** (254 hosts) por escaneo, para no saturar la red.
- Timeouts cortos (puerto 700 ms, banner 1200 ms): rápido pero puede perder servicios muy lentos.
- HTTPS (443/8443) no hace handshake TLS — se detecta el puerto pero no se lee banner cifrado.
- El fingerprinting de SO por TTL es una **pista**, no una certeza (el TTL puede estar modificado).

Para auditorías profesionales reales se usan herramientas como **nmap**, que hacen esto y mucho más.
