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
