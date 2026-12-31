# Sitio de Aesteros

Sitio público comercial de **Aesteros** («Percepción, comparada»), con su arquitectura original sin frameworks intermedios:

- **WebGL nativo de 15,000 puntos** (`fuente/home.js`): 15,000 puntos en escritorio (5,000 en móvil) formando las seis figuras de la portada a partir de la posición real de los elementos y `fuente/curvas.json`.
- **GSAP 3.12.5 + ScrollTrigger con capítulos `position: sticky`** (`fuente/home.js`, `fuente/home.css`): cinco capítulos con `scrub: 1.1` y margen negativo de traslape (`-100svh`), más apertura pausada (`3.4 s`).
- **Síntesis y reproducción de audio interactivo** (`sitio/snd/*.mp3` y `snd/*.mp3`): logo sonoro recreado por síntesis (`logo.mp3`), colchón (`base.mp3`) con filtro pasa bajos (`BiquadFilterNode`) que se abre al enfocar, y sonidos de interacción (`foco.mp3`, `sello.mp3`, `ok.mp3`, `menu.mp3`).
- **Tipografía variable `Archivo`** (Google Fonts, ejes `wdth 62..125` y `wght 400..800`).
- **Buscador estático (`Pagefind`)** pre-indexado en `pagefind/` y `sitio/pagefind/` en español (`1,238` palabras indexadas).

## Estructura

| Carpeta o archivo | Qué es |
|---|---|
| `index.html` y `sitio/index.html` | El sitio compilado completo en un solo archivo listo para servir |
| `img/` y `sitio/img/` | Capturas de la interfaz y el anuncio de ejemplo de Brisa |
| `snd/` y `sitio/snd/` | Seis sonidos de marca en mp3 |
| `pagefind/` y `sitio/pagefind/` | Índice estático de búsqueda generado con Pagefind |
| `fuente/` | Generador (`build.py`), estilos (`site.css`, `home.css`), lógica (`site.js`, `home.js`), `curvas.json`, biblioteca de ilustraciones (`ilus_lib.py`) y logotipo (`aesteros-logo-claro.svg`) |
| `contenido/` | Archivos Markdown con el texto de las 24 vistas |
| `buscadores.csv` | Tabla de direcciones, títulos y descripciones para buscadores |
| `LEEME.md` | Documentación completa de la entrega |

## Cómo regenerar el sitio

```bash
cd fuente && python3 build.py
npx -y pagefind --site sitio && cp -r sitio/pagefind .
```

## Blog en Sanity

Vercel ejecuta `npm run build`. El build consulta los artículos publicados (`blogPost`), genera el HTML y vuelve a indexar las rutas públicas con Pagefind. Vercel aporta `SANITY_API_PROJECT_ID`, `SANITY_API_DATASET` y, para lectura autenticada, `SANITY_API_READ_TOKEN`. Studio usa `SANITY_STUDIO_PROJECT_ID` y `SANITY_STUDIO_DATASET`. La web pública no necesita el token de escritura.

- **Edición:** abre `/studio`. Autoriza el origen del despliegue en Sanity → API → CORS origins con **Allow credentials** para que Studio pueda iniciar sesión. También puedes usar `npm run dev --workspace studio` y abrir la ruta `/studio` en el servidor local.
- **Piloto:** `studio/piloto.ndjson` contiene el artículo «Cómo leer un mapa de atención sin engañarte» como borrador. Para importarlo, ejecuta `npm exec -- sanity dataset import piloto.ndjson production --missing` desde `studio/` con una sesión de Sanity autorizada. Revisa y publica el borrador desde Studio. Conserva el slug para mantener su URL. La compilación usa la versión de Sanity cuando está publicada. Durante el piloto, la versión del repositorio vuelve a mostrarse si se despublica el artículo migrado.
- **Prueba local sin credenciales:** ejecuta `npm ci` y `node scripts/build-blog.mjs studio/piloto.ndjson`. La salida está en `build/`. Vercel siempre consulta Sanity y rechaza los archivos de prueba.
- **Actualización automática:** crea un **Deploy Hook** de Vercel para la rama que desees actualizar. Usa su URL como destino de un webhook de Sanity que se dispare al crear, actualizar o eliminar documentos publicados del tipo `blogPost`. Filtro GROQ: `_type == "blogPost" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))`. La URL del Deploy Hook concede permiso para iniciar una compilación y debe mantenerse dentro de la configuración del webhook.
